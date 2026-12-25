// The Mac's screen as H.264 video, through the Mac's own video chip.
import Foundation
import ScreenCaptureKit
import VideoToolbox
import CoreMedia

final class Screen: NSObject, SCStreamOutput, SCStreamDelegate {
    private let q: DispatchQueue
    private var stream: SCStream?, enc: VTCompressionSession?
    private var latest: CVPixelBuffer?, fresh = false, busy = false, wantKey = true, polish = 0, lastAt = CFAbsoluteTime(0), started = false
    private var seq: UInt32 = 0, acked: UInt32 = 0, sentAt: [UInt32: CFAbsoluteTime] = [:]
    private var rate = 8_000_000, top = 12_000_000, slow = 0.0, rateAt = CFAbsoluteTime(0)
    private(set) var display: CGDirectDisplayID = CGMainDisplayID()
    private var encW = 0, encH = 0
    var paused = false { didSet { if !paused { wantKey = true; fresh = latest != nil; pump() } } }
    var onPicture: ((Data) -> Void)?
    var onStop: ((String) -> Void)?             // "user": stopped from the Mac's own menu; "error"; "permission"

    init(_ queue: DispatchQueue) { q = queue }

    /// Everything here runs on the session's queue.
    func start(max: Int) {
        started = true
        SCShareableContent.getExcludingDesktopWindows(false, onScreenWindowsOnly: true) { [weak self] content, err in
            guard let s = self else { return }
            s.q.async {
                guard s.started else { return }
                guard let content = content, let d = content.displays.first(where: { $0.displayID == CGMainDisplayID() }) ?? content.displays.first else {
                    NSLog("Mac Mirror: no screen: \(err?.localizedDescription ?? "none")")
                    s.onStop?(CGPreflightScreenCaptureAccess() ? "error" : "permission")
                    return
                }
                s.display = d.displayID
                // Mac Mirror's own windows (the code, the Stop banner) are never part of the picture
                let own = content.applications.filter { $0.processID == ProcessInfo.processInfo.processIdentifier }
                let filter = SCContentFilter(display: d, excludingApplications: own, exceptingWindows: [])
                let st = SCStream(filter: filter, configuration: s.config(max), delegate: s)
                do { try st.addStreamOutput(s, type: .screen, sampleHandlerQueue: s.q) } catch { s.onStop?("error"); return }
                s.stream = st
                st.startCapture { e in
                    if let e = e { NSLog("Mac Mirror: capture: \(e.localizedDescription)"); s.q.async { if s.started { s.onStop?("error") } } }
                }
            }
        }
    }
    func resize(max: Int) {
        guard let st = stream else { return }
        st.updateConfiguration(config(max)) { e in if let e = e { NSLog("Mac Mirror: resize: \(e.localizedDescription)") } }
    }
    func stop() {
        started = false
        stream?.stopCapture { _ in }
        stream = nil; latest = nil; fresh = false
        if let e = enc { VTCompressionSessionInvalidate(e) }
        enc = nil
    }
    private func config(_ max: Int) -> SCStreamConfiguration {
        let c = SCStreamConfiguration()
        var w = 1920.0, h = 1200.0
        if let m = CGDisplayCopyDisplayMode(display) { w = Double(m.pixelWidth); h = Double(m.pixelHeight) }
        let k = Swift.min(1, Double(Swift.max(640, Swift.min(max, 3200))) / Swift.max(w, h))
        c.width = Int((w * k / 2).rounded()) * 2
        c.height = Int((h * k / 2).rounded()) * 2
        c.minimumFrameInterval = CMTime(value: 1, timescale: 60)
        c.pixelFormat = kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
        c.showsCursor = true
        c.queueDepth = 6
        return c
    }

    // MARK: pictures in
    func stream(_ stream: SCStream, didOutputSampleBuffer sb: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, started, sb.isValid,
              let info = (CMSampleBufferGetSampleAttachmentsArray(sb, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first,
              let raw = info[.status] as? Int, raw == SCFrameStatus.complete.rawValue, let px = sb.imageBuffer else { return }
        latest = px; fresh = true; polish = 0; lastAt = CFAbsoluteTimeGetCurrent()
        pump()
    }
    func stream(_ stream: SCStream, didStopWithError error: Error) {
        let user = (error as NSError).code == SCStreamError.Code.userStopped.rawValue
        q.async { [weak self] in if let s = self, s.started { s.onStop?(user ? "user" : "error") } }
    }

    // MARK: pictures out: never more than three on their way, so a slow moment means fewer pictures and not a growing delay
    func got(_ n: UInt32) {
        guard n > acked, n <= seq else { return }
        let now = CFAbsoluteTimeGetCurrent()
        if let t = sentAt[n] { let took = now - t; slow = slow == 0 ? took : slow * 0.8 + took * 0.2 }
        for k in sentAt.keys where k <= n { sentAt.removeValue(forKey: k) }
        acked = n
        if now - rateAt > 0.5 {
            let r = slow > 0.16 ? Swift.max(1_500_000, rate * 7 / 10) : slow < 0.07 ? Swift.min(top, rate * 115 / 100) : rate
            rateAt = now
            if r != rate, let e = enc { rate = r; VTSessionSetProperty(e, key: kVTCompressionPropertyKey_AverageBitRate, value: r as CFNumber) }
        }
        pump()
    }
    func key() { wantKey = true; fresh = latest != nil; pump() }

    private func pump() {
        guard started, !paused, !busy, fresh, let px = latest, seq - acked < 3 else { return }
        let w = CVPixelBufferGetWidth(px), h = CVPixelBufferGetHeight(px)
        if enc == nil || w != encW || h != encH { makeEncoder(w, h) }
        guard let e = enc else { return }
        fresh = false; busy = true
        let force = wantKey
        wantKey = false
        let st = VTCompressionSessionEncodeFrame(e, imageBuffer: px, presentationTimeStamp: CMClockGetTime(CMClockGetHostTimeClock()), duration: .invalid,
            frameProperties: force ? [kVTEncodeFrameOptionKey_ForceKeyFrame: true] as CFDictionary : nil, infoFlagsOut: nil) { [weak self] status, _, sb in
            guard let s = self else { return }
            s.q.async {
                s.busy = false
                guard s.started, s.enc === e else { s.pump(); return }
                if status == noErr, let sb = sb, let (d, key) = annexB(sb) { s.ship(d, key) } else if force { s.wantKey = true; s.fresh = true }
                s.pump(); s.settle()
            }
        }
        if st != noErr { busy = false; NSLog("Mac Mirror: encode \(st)"); VTCompressionSessionInvalidate(e); enc = nil; wantKey = true }
    }
    private func ship(_ d: Data, _ key: Bool) {
        seq += 1
        var m = Data([2, key ? 1 : 0])
        withUnsafeBytes(of: seq.bigEndian) { m.append(contentsOf: $0) }
        m.append(d)
        sentAt[seq] = CFAbsoluteTimeGetCurrent()
        onPicture?(m)
    }
    /// A screen that has stopped changing sends nothing new, so its last picture is sent a few more times to let text sharpen.
    private func settle() {
        guard polish < 4 else { return }
        polish += 1
        q.asyncAfter(deadline: .now() + 0.14) { [weak self] in
            guard let s = self, s.started, !s.fresh, s.latest != nil, CFAbsoluteTimeGetCurrent() - s.lastAt > 0.12 else { return }
            s.fresh = true; s.pump()
        }
    }
    private func makeEncoder(_ w: Int, _ h: Int) {
        if let e = enc { VTCompressionSessionInvalidate(e) }
        enc = nil; encW = w; encH = h; wantKey = true
        var s: VTCompressionSession?
        let quick = [kVTVideoEncoderSpecification_EnableLowLatencyRateControl: true] as CFDictionary
        for spec in [quick, nil] as [CFDictionary?] {
            if VTCompressionSessionCreate(allocator: nil, width: Int32(w), height: Int32(h), codecType: kCMVideoCodecType_H264, encoderSpecification: spec, imageBufferAttributes: nil,
                                          compressedDataAllocator: nil, outputCallback: nil, refcon: nil, compressionSessionOut: &s) == noErr, s != nil { break }
        }
        guard let e = s else { NSLog("Mac Mirror: no video encoder"); onStop?("error"); return }
        top = Swift.max(6_000_000, Swift.min(24_000_000, w * h * 6)); rate = Swift.min(rate, top)
        let props: [(CFString, CFTypeRef)] = [
            (kVTCompressionPropertyKey_RealTime, kCFBooleanTrue!), (kVTCompressionPropertyKey_AllowFrameReordering, kCFBooleanFalse!),
            (kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_High_AutoLevel), (kVTCompressionPropertyKey_ExpectedFrameRate, 60 as CFNumber),
            (kVTCompressionPropertyKey_MaxKeyFrameInterval, 36000 as CFNumber), (kVTCompressionPropertyKey_AverageBitRate, rate as CFNumber)]
        for (k, v) in props { VTSessionSetProperty(e, key: k, value: v) }
        VTCompressionSessionPrepareToEncodeFrames(e)
        enc = e
    }
}

/// Apple's length-prefixed video in the start-code form browsers can join at any whole picture.
func annexB(_ sb: CMSampleBuffer) -> (Data, Bool)? {
    guard let block = CMSampleBufferGetDataBuffer(sb), let f = CMSampleBufferGetFormatDescription(sb) else { return nil }
    let a = (CMSampleBufferGetSampleAttachmentsArray(sb, createIfNecessary: false) as? [[CFString: Any]])?.first
    let key = !((a?[kCMSampleAttachmentKey_NotSync] as? Bool) ?? false)
    let mark: [UInt8] = [0, 0, 0, 1]
    var out = Data()
    if key {
        for i in 0..<2 {
            var at: UnsafePointer<UInt8>?, n = 0
            guard CMVideoFormatDescriptionGetH264ParameterSetAtIndex(f, parameterSetIndex: i, parameterSetPointerOut: &at, parameterSetSizeOut: &n, parameterSetCountOut: nil, nalUnitHeaderLengthOut: nil) == noErr, let p = at else { return nil }
            out.append(contentsOf: mark); out.append(p, count: n)
        }
    }
    let len = CMBlockBufferGetDataLength(block)
    var raw = [UInt8](repeating: 0, count: len)
    guard len > 0, CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: len, destination: &raw) == noErr else { return nil }
    var i = 0
    while i + 4 <= len {
        let n = Int(raw[i]) << 24 | Int(raw[i + 1]) << 16 | Int(raw[i + 2]) << 8 | Int(raw[i + 3])
        i += 4
        guard n > 0, i + n <= len else { return nil }
        out.append(contentsOf: mark); out.append(contentsOf: raw[i..<(i + n)])
        i += n
    }
    return (out, key)
}
