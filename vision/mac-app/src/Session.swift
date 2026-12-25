// Who may connect, and what each connection is allowed to do.
import Foundation
import Network
import AppKit
import SystemConfiguration

let port: UInt16 = 47814

/// The paired headsets' keys, in a file only this Mac account can read.
final class Store {
    private(set) var devices: [String: Data] = [:]
    private let url: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Mac Mirror", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        return d.appendingPathComponent("headsets.json")
    }()
    init() {
        guard let d = try? Data(contentsOf: url), let j = try? JSONSerialization.jsonObject(with: d) as? [String: String] else { return }
        for (k, v) in j { if let key = Data(b64url: v), key.count == 32 { devices[k] = key } }
    }
    private func save() {
        guard let d = try? JSONSerialization.data(withJSONObject: devices.mapValues { $0.b64url }) else { return }
        // made private before anything is written into it
        let tmp = url.appendingPathExtension("new")
        try? FileManager.default.removeItem(at: tmp)
        guard FileManager.default.createFile(atPath: tmp.path, contents: d, attributes: [.posixPermissions: 0o600]) else { return }
        rename(tmp.path, url.path)
    }
    func add(_ kid: String, _ key: Data) { devices[kid] = key; save() }
    func clear() { devices = [:]; save() }
}

/// This Mac's addresses on the home network, best guess first, and its .local name in case they change.
func homeAddresses() -> [String] {
    var out: [(String, String)] = []
    var list: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&list) == 0, let first = list else { return [] }
    defer { freeifaddrs(list) }
    for p in sequence(first: first, next: { $0.pointee.ifa_next }) {
        guard let sa = p.pointee.ifa_addr, sa.pointee.sa_family == UInt8(AF_INET), p.pointee.ifa_flags & UInt32(IFF_UP) != 0 else { continue }
        let name = String(cString: p.pointee.ifa_name)
        guard name.hasPrefix("en") else { continue }
        var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
        guard getnameinfo(sa, socklen_t(sa.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 else { continue }
        let ip = String(cString: host)
        if let a = IPv4Address(ip), isHome(.hostPort(host: .ipv4(a), port: 1)) { out.append((name, ip)) }
    }
    var hosts = out.sorted { $0.0 < $1.0 }.map { $0.1 }
    if let n = SCDynamicStoreCopyLocalHostName(nil) as String? { hosts.append(n + ".local") }
    return Array(hosts.prefix(6))
}
func macName() -> String { (SCDynamicStoreCopyComputerName(nil, nil) as String?) ?? "Mac" }
/// A laptop with its lid open looks like a laptop; anything else looks like a screen. The headset uses this to spot it.
func macKind() -> String {
    var ids = [CGDirectDisplayID](repeating: 0, count: 8), n: UInt32 = 0
    CGGetActiveDisplayList(8, &ids, &n)
    return ids.prefix(Int(n)).contains { CGDisplayIsBuiltin($0) != 0 } ? "laptop" : "desktop"
}

/// One headset on the line. Being connected shows nothing: the screen starts only when the headset asks for it.
final class Session {
    let sock: Socket
    private(set) var kid = ""
    private var seal: Seal?, fresh: (String, Data)?, heard = CFAbsoluteTimeGetCurrent()
    private unowned let hub: Hub
    var known = false, over = false

    init(_ s: Socket, _ h: Hub) { sock = s; hub = h }

    func start() {
        sock.onMessage = { [weak self] d, text in self?.take(d, text) }
        sock.onClose = { [weak self] in guard let s = self else { return }; s.over = true; s.hub.gone(s) }
        sock.start()
        check()
    }
    private func check() {
        hub.q.asyncAfter(deadline: .now() + 2) { [weak self] in
            guard let s = self, !s.over else { return }
            if CFAbsoluteTimeGetCurrent() - s.heard > 9 { s.sock.end() } else { s.check() }
        }
    }
    func say(_ m: [String: Any]) {
        guard let s = seal, let j = try? JSONSerialization.data(withJSONObject: m), let c = s.seal(Data([1]) + j) else { return }
        sock.send(c)
    }
    func picture(_ d: Data) { if let c = seal?.seal(d) { sock.send(c) } }

    private func take(_ d: Data, _ text: Bool) {
        guard let s = seal else {                                             // the hello
            guard text, let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let k = j["kid"] as? String, k.count <= 40, let made = Seal(hello: j, secret: hub.secret) else {
                sock.send(text: Data("{\"err\":\"unknown\"}".utf8)) { [weak self] in self?.sock.end() }
                return
            }
            kid = k; seal = made
            sock.send(text: made.reply)
            return
        }
        guard !text, let p = s.open(d), let m = try? JSONSerialization.jsonObject(with: p) as? [String: Any], let t = m["t"] as? String else { sock.end(); return }
        heard = CFAbsoluteTimeGetCurrent()
        if !known {                                                           // the first sealed message proves the headset has the secret
            guard t == "hi" else { sock.end(); return }
            known = true
            if kid.hasPrefix("p") {                                           // a code from the screen: swap it for a key of the headset's own
                let nk = "d" + Data.random(8).hex, key = Data.random(32)
                fresh = (nk, key)
                say(["t": "paired", "kid": nk, "key": key.b64url, "name": macName(), "kind": macKind(), "hosts": homeAddresses()])
            } else { info(); hub.changed() }
            return
        }
        if t == "ping" { say(["t": "pong"]); return }
        if let f = fresh {
            guard t == "saved" else { return }
            guard hub.finishPairing(kid, f.0, f.1) else { sock.end(); return }
            kid = f.0; fresh = nil
            info(); hub.changed()
            return
        }
        hub.ask(self, t, m)
    }
    func info() { say(["t": "info", "name": macName(), "kind": macKind(), "hosts": homeAddresses(), "screen": CGPreflightScreenCaptureAccess(), "control": AXIsProcessTrusted()]) }
}

/// Everything on one queue: the listener, the pairing code, and the one headset that can be showing the screen.
final class Hub {
    let q = DispatchQueue(label: "hub", qos: .userInteractive)
    let store = Store(), hands = Hands()
    private var listener: NWListener?, sessions: [ObjectIdentifier: Session] = [:], live: Session?, screen: Screen?
    private var code: (kid: String, key: Data, until: Date)?
    private var locked = false, awake: NSObjectProtocol?
    var onChange: (@MainActor () -> Void)?                 // on the main thread
    struct Status { var on = false, nearby = false, live = false, paired = 0, error = "" }
    private var error = ""

    func status() -> Status {
        q.sync { Status(on: listener != nil, nearby: sessions.values.contains { $0.known && $0.kid.hasPrefix("d") }, live: live != nil, paired: store.devices.count, error: error) }
    }
    func changed() { DispatchQueue.main.async { [weak self] in self?.onChange?() } }

    func turnOn() {
        q.async { [self] in
            guard listener == nil else { return }
            error = ""
            let tcp = NWProtocolTCP.Options()
            tcp.noDelay = true
            let p = NWParameters(tls: nil, tcp: tcp)
            p.allowLocalEndpointReuse = true
            p.includePeerToPeer = false
            p.prohibitedInterfaceTypes = [.cellular]
            if let ip = p.defaultProtocolStack.internetProtocol as? NWProtocolIP.Options { ip.version = .v4 }
            guard let l = try? NWListener(using: p, on: NWEndpoint.Port(rawValue: port)!) else { error = "Couldn’t start. Try reopening Mac Mirror."; changed(); return }
            l.newConnectionHandler = { [weak self] c in self?.arrive(c) }
            l.stateUpdateHandler = { [weak self] s in
                guard let h = self else { return }
                if case .failed(let e) = s { NSLog("Mac Mirror: listener \(e)"); h.listener?.cancel(); h.listener = nil; h.error = "Something else is using Mac Mirror’s spot on the network. Quit any other copy, then turn it on again."; h.changed() }
            }
            l.start(queue: q)
            listener = l
            changed()
        }
    }
    func turnOff() {
        q.async { [self] in
            halt("user")
            for s in Array(sessions.values) { s.sock.end() }
            listener?.cancel(); listener = nil; code = nil
            changed()
        }
    }
    private func arrive(_ c: NWConnection) {
        guard isHome(c.endpoint), sessions.count < 6 else { c.cancel(); return }
        let s = Session(Socket(c, q), self)
        sessions[ObjectIdentifier(s)] = s
        s.start()
    }
    func gone(_ s: Session) {
        sessions.removeValue(forKey: ObjectIdentifier(s))
        if live === s { halt(nil) }
        changed()
    }

    // MARK: pairing
    /// A fresh one-time code. It works once, for ten minutes, and only the newest one counts.
    func newCode() -> String? {
        q.sync {
            guard listener != nil else { return nil }
            let hosts = homeAddresses()
            guard hosts.contains(where: { !$0.hasSuffix(".local") }) else { return nil }
            let c = (kid: "p" + Data.random(8).hex, key: Data.random(32), until: Date().addingTimeInterval(600))
            code = c
            guard let j = try? JSONSerialization.data(withJSONObject: ["v": 1, "k": c.kid, "s": c.key.b64url, "h": hosts, "p": Int(port)] as [String: Any]) else { return nil }
            return "https://www.oddly-inc.com/vision/ovision.html#mac=" + j.b64url
        }
    }
    func secret(_ kid: String) -> Data? {
        if let c = code, c.kid == kid, c.until > Date() { return c.key }
        return store.devices[kid]
    }
    func finishPairing(_ used: String, _ kid: String, _ key: Data) -> Bool {
        guard let c = code, c.kid == used, c.until > Date() else { return false }
        code = nil
        store.add(kid, key)
        return true
    }
    func forgetAll() {
        q.async { [self] in
            halt("user"); store.clear()
            for s in Array(sessions.values) { s.sock.end() }
            changed()
        }
    }

    // MARK: showing the screen
    func ask(_ s: Session, _ t: String, _ m: [String: Any]) {
        switch t {
        case "start":
            if live !== s { halt("other") }
            s.info()
            guard CGPreflightScreenCaptureAccess() else { DispatchQueue.main.async { _ = CGRequestScreenCaptureAccess() }; return }
            screen?.stop()
            live = s
            let v = Screen(q)
            screen = v
            v.paused = locked
            v.onPicture = { [weak s] d in s?.picture(d) }
            v.onStop = { [weak self] why in self?.halt(why) }
            hands.display = CGMainDisplayID()
            v.start(max: m["max"] as? Int ?? 1920)
            if awake == nil { awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled, .latencyCritical], reason: "Your headset is using this Mac") }
            if locked { s.say(["t": "locked", "on": true]) }
            changed()
        case "stop": if live === s { halt(nil) }
        case "size": if live === s { screen?.resize(max: m["max"] as? Int ?? 1920) }
        case "whole": if live === s { screen?.key() }                         // the headset lost its place and needs a whole picture
        case "a": if live === s, let n = m["q"] as? Int, n >= 0, n <= Int(UInt32.max) { screen?.got(UInt32(n)) }
        default: if live === s, !locked { hands.act(m) }
        }
    }
    /// Stops showing the screen. `why` is told to the headset; nil when it already knows.
    private func halt(_ why: String?) {
        guard let s = live else { return }
        live = nil
        screen?.stop(); screen = nil
        hands.letGo()
        if let a = awake { ProcessInfo.processInfo.endActivity(a); awake = nil }
        if let w = why { s.say(["t": "stopped", "why": w]) }
        changed()
    }
    func stopShowing() { q.async { [self] in halt("user") } }
    func lock(_ on: Bool) {
        q.async { [self] in
            locked = on
            if on { hands.letGo() }
            screen?.paused = on
            live?.say(["t": "locked", "on": on])
        }
    }
}
