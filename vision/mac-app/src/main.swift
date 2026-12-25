// Mac Mirror: shows this Mac's screen in an oVision headset on the same WiFi, and lets the headset use it.
// It's off unless you open it, it shows a banner whenever the headset is in control, and one press stops it.
import AppKit
import Carbon.HIToolbox
import CoreImage.CIFilterBuiltins

@MainActor final class App: NSObject, NSApplicationDelegate, NSWindowDelegate {
    let hub = Hub()
    private var win: NSWindow!, item: NSStatusItem!, banner: NSPanel?
    private let title = label("", 21, .semibold), sub = label("", 13), qr = NSImageView(), foot = label("", 11.5)
    private let screenRow = NSStackView(), handsRow = NSStackView(), buttons = NSStackView()
    private var codeAt = Date.distantPast, codeFor = "", wasLive = false, askedReopen = false

    func applicationDidFinishLaunching(_ n: Notification) {
        // a second copy would fight over the network spot: show the first one instead
        let me = NSRunningApplication.current
        if let id = Bundle.main.bundleIdentifier, let other = NSRunningApplication.runningApplications(withBundleIdentifier: id).first(where: { $0 != me && !$0.isTerminated }) {
            other.activate(); NSApp.terminate(nil); return
        }
        menu(); window(); hotKey()
        hub.onChange = { [weak self] in self?.refresh() }
        let d = DistributedNotificationCenter.default()
        d.addObserver(self, selector: #selector(locked), name: .init("com.apple.screenIsLocked"), object: nil)
        d.addObserver(self, selector: #selector(unlocked), name: .init("com.apple.screenIsUnlocked"), object: nil)
        hub.turnOn()
        // permissions can change in System Settings at any moment, and codes run out
        Timer.scheduledTimer(timeInterval: 1.5, target: self, selector: #selector(refresh), userInfo: nil, repeats: true)
        refresh()
        NSApp.activate(ignoringOtherApps: true)
    }
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows v: Bool) -> Bool { show(); return true }
    func applicationWillTerminate(_ n: Notification) { hub.stopShowing(); _ = hub.status() }          // status waits for the stop to finish

    // MARK: window
    private func window() {
        win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 420, height: 600), styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
        win.title = "Mac Mirror"; win.isReleasedWhenClosed = false; win.delegate = self
        for l in [title, sub, foot] { l.alignment = .center; l.maximumNumberOfLines = 0; l.preferredMaxLayoutWidth = 360 }
        sub.textColor = .secondaryLabelColor; foot.textColor = .tertiaryLabelColor
        qr.wantsLayer = true; qr.layer?.backgroundColor = NSColor.white.cgColor; qr.layer?.cornerRadius = 14; qr.imageScaling = .scaleNone
        qr.widthAnchor.constraint(equalToConstant: 270).isActive = true; qr.heightAnchor.constraint(equalToConstant: 270).isActive = true
        for r in [screenRow, handsRow, buttons] { r.orientation = .horizontal; r.spacing = 10 }
        let all = NSStackView(views: [title, sub, screenRow, handsRow, qr, buttons, foot])
        all.orientation = .vertical; all.alignment = .centerX; all.spacing = 14; buttons.setHuggingPriority(.required, for: .horizontal); all.edgeInsets = NSEdgeInsets(top: 24, left: 28, bottom: 22, right: 28)
        all.translatesAutoresizingMaskIntoConstraints = false
        let v = NSView()
        v.addSubview(all)
        NSLayoutConstraint.activate([all.topAnchor.constraint(equalTo: v.topAnchor), all.bottomAnchor.constraint(equalTo: v.bottomAnchor), all.leadingAnchor.constraint(equalTo: v.leadingAnchor), all.trailingAnchor.constraint(equalTo: v.trailingAnchor), v.widthAnchor.constraint(equalToConstant: 420)])
        win.contentView = v
        win.center(); win.makeKeyAndOrderFront(nil)
    }
    private func fill(_ r: NSStackView, _ views: [NSView]) { r.arrangedSubviews.forEach { $0.removeFromSuperview() }; views.forEach { r.addArrangedSubview($0) }; r.isHidden = views.isEmpty }
    private func perm(_ r: NSStackView, _ name: String, _ why: String, _ ok: Bool, _ go: Selector) {
        let text = label(ok ? "✓  \(name)" : "\(name): \(why)", 13)
        text.preferredMaxLayoutWidth = 250; text.maximumNumberOfLines = 0
        text.textColor = ok ? .systemGreen : .labelColor
        text.setContentHuggingPriority(.required, for: .horizontal); r.setHuggingPriority(.required, for: .horizontal)
        fill(r, ok ? [text] : [text, NSButton(title: "Allow…", target: self, action: go)])
    }
    private var last = ""
    @objc func refresh() {
        let s = hub.status(), screenOK = CGPreflightScreenCaptureAccess(), handsOK = AXIsProcessTrusted()
        if s.live != wasLive { wasLive = s.live; s.live ? showBanner() : hideBanner() }
        let stale = Date().timeIntervalSince(codeAt) > 540
        let showCode = s.on && !s.live && screenOK && (s.paired == 0 || codeFor == "asked")
        let now = "\(s)\(screenOK)\(handsOK)\(showCode)\(stale)\(codeFor)\(askedReopen)"
        guard now != last else { return }
        last = now
        item.button?.title = s.live ? "● oVision" : ""
        item.button?.contentTintColor = s.live ? .systemRed : nil
        perm(screenRow, "Screen Recording", "so the headset can see this screen", screenOK, #selector(allowScreen))
        perm(handsRow, "Accessibility", "so the headset can click and type", handsOK, #selector(allowHands))
        var b: [NSView] = []
        if !s.error.isEmpty { title.stringValue = "Mac Mirror couldn’t start"; sub.stringValue = s.error; b = [button("Try again", #selector(turnOn))] }
        else if !s.on { title.stringValue = "Mac Mirror is off"; sub.stringValue = "Nothing can connect to this Mac."; b = [button("Turn on", #selector(turnOn), true)] }
        else if s.live { title.stringValue = "Your headset is controlling this Mac"; sub.stringValue = "Press Stop, or ⌃⌥⌘S from anywhere."; b = [button("Stop", #selector(stop), true)] }
        else if !screenOK { title.stringValue = "Two permissions first"; sub.stringValue = askedReopen ? "Switch on Mac Mirror in the list that opened. Then come back and press Reopen." : "Press Allow on each line. macOS will ask you to confirm."; b = askedReopen ? [button("Reopen Mac Mirror", #selector(reopen), true)] : [] }
        else if showCode { title.stringValue = "Scan this with your phone"; sub.stringValue = "Use the phone’s normal camera, on the same WiFi. It opens oVision, and you tap to connect. The code works once."; b = [button("New code", #selector(pair))] + (s.paired > 0 ? [button("Done", #selector(donePairing))] : []) }
        else { title.stringValue = s.nearby ? "Your headset is nearby" : "Ready for your headset"; sub.stringValue = "Put it on and look at this Mac. Connect floats above it."; b = [button("Pair another", #selector(pair)), button("Forget headsets", #selector(forget)), button("Turn off", #selector(turnOff))] }
        fill(buttons, b)
        if showCode { if stale || qr.image == nil { drawCode() } } else { qr.image = nil; codeAt = .distantPast }
        qr.isHidden = !showCode
        foot.stringValue = "Works only on your home network, only with headsets you pair, and only while Mac Mirror is open."
        win.setContentSize(win.contentView!.fittingSize)
    }
    private func drawCode() {
        codeAt = Date()
        guard let text = hub.newCode() else { qr.image = nil; sub.stringValue = "Connect this Mac to your home WiFi first, then press New code."; return }
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8); f.correctionLevel = "L"
        guard let out = f.outputImage else { return }
        let scale = 2 * 246 / out.extent.width
        let rep = NSCIImageRep(ciImage: out.samplingNearest().transformed(by: CGAffineTransform(scaleX: scale, y: scale)))
        let img = NSImage(size: NSSize(width: 246, height: 246))
        rep.size = img.size
        img.addRepresentation(rep)
        qr.image = img
    }
    private func button(_ t: String, _ a: Selector, _ main: Bool = false) -> NSButton { let b = NSButton(title: t, target: self, action: a); if main { b.keyEquivalent = "\r" }; return b }

    // MARK: buttons
    private func settings(_ pane: String) { if let u = URL(string: "x-apple.systempreferences:com.apple.preference.security?\(pane)") { NSWorkspace.shared.open(u) } }
    @objc func allowScreen() { if !CGRequestScreenCaptureAccess() { settings("Privacy_ScreenCapture") }; askedReopen = true; refresh() }
    @objc func allowHands() { _ = AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary) }
    @objc func reopen() {
        // macOS only hands over the screen to a freshly opened app
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "sleep 1; /usr/bin/open \"$0\"", Bundle.main.bundlePath]
        try? p.run()
        NSApp.terminate(nil)
    }
    @objc func locked() { hub.lock(true) }
    @objc func unlocked() { hub.lock(false) }
    @objc func turnOn() { hub.turnOn() }
    @objc func turnOff() { hub.turnOff() }
    @objc func stop() { hub.stopShowing() }
    @objc func pair() { codeFor = "asked"; codeAt = .distantPast; qr.image = nil; last = ""; show(); refresh() }
    @objc func donePairing() { codeFor = ""; refresh() }
    @objc func forget() {
        let a = NSAlert()
        a.messageText = "Forget every paired headset?"; a.informativeText = "They can’t connect again until you scan a new code."
        a.addButton(withTitle: "Forget"); a.addButton(withTitle: "Cancel")
        if a.runModal() == .alertFirstButtonReturn { hub.forgetAll() }
    }
    @objc func show() { NSApp.activate(ignoringOtherApps: true); win.makeKeyAndOrderFront(nil) }

    private func menu() {
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.button?.image = NSImage(systemSymbolName: "visionpro", accessibilityDescription: "Mac Mirror") ?? NSImage(systemSymbolName: "display", accessibilityDescription: "Mac Mirror")
        item.button?.imagePosition = .imageLeading
        let m = NSMenu()
        m.addItem(withTitle: "Open Mac Mirror", action: #selector(show), keyEquivalent: "").target = self
        m.addItem(withTitle: "Stop the headset (⌃⌥⌘S)", action: #selector(stop), keyEquivalent: "").target = self
        m.addItem(.separator())
        m.addItem(withTitle: "Quit Mac Mirror", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
        item.menu = m
        let bar = NSMenu(), top = NSMenuItem(), sub = NSMenu()
        sub.addItem(withTitle: "Quit Mac Mirror", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        top.submenu = sub; bar.addItem(top); NSApp.mainMenu = bar
    }

    // MARK: the banner, on top of everything while the headset is in control
    private func showBanner() {
        let text = label("Your headset is controlling this Mac", 13, .semibold), dot = label("●", 13)
        text.textColor = .white; dot.textColor = .systemRed
        let b = NSButton(title: "Stop", target: self, action: #selector(stop))
        b.bezelStyle = .rounded; b.bezelColor = .systemRed
        b.attributedTitle = NSAttributedString(string: "Stop", attributes: [.foregroundColor: NSColor.white, .font: NSFont.systemFont(ofSize: 13, weight: .semibold)])
        let row = NSStackView(views: [dot, text, b])
        row.edgeInsets = NSEdgeInsets(top: 7, left: 16, bottom: 7, right: 9); row.spacing = 9
        row.wantsLayer = true; row.layer?.backgroundColor = NSColor(white: 0.1, alpha: 0.94).cgColor; row.layer?.cornerRadius = 20
        let size = row.fittingSize
        let p = NSPanel(contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        p.level = .statusBar; p.isOpaque = false; p.backgroundColor = .clear; p.hasShadow = true; p.hidesOnDeactivate = false; p.isMovableByWindowBackground = true; p.isReleasedWhenClosed = false
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        p.appearance = NSAppearance(named: .darkAqua)
        p.contentView = row
        if let f = (NSScreen.screens.first ?? NSScreen.main)?.visibleFrame { p.setFrameOrigin(NSPoint(x: f.midX - size.width / 2, y: f.maxY - size.height - 8)) }
        p.orderFrontRegardless()
        banner = p
    }
    private func hideBanner() { banner?.orderOut(nil); banner = nil }

    // ⌃⌥⌘S stops it from anywhere, whatever app is in front
    private func hotKey() {
        var kind = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed)), ref: EventHotKeyRef?
        InstallEventHandler(GetApplicationEventTarget(), { _, _, me in
            if let me = me { Unmanaged<Hub>.fromOpaque(me).takeUnretainedValue().stopShowing() }
            return noErr
        }, 1, &kind, Unmanaged.passUnretained(hub).toOpaque(), nil)
        RegisterEventHotKey(UInt32(kVK_ANSI_S), UInt32(cmdKey | optionKey | controlKey), EventHotKeyID(signature: OSType(0x6f56_4d4d), id: 1), GetApplicationEventTarget(), 0, &ref)
    }
}
@MainActor func label(_ s: String, _ size: CGFloat, _ w: NSFont.Weight = .regular) -> NSTextField { let l = NSTextField(wrappingLabelWithString: s); l.font = .systemFont(ofSize: size, weight: w); l.isSelectable = false; return l }

MainActor.assumeIsolated {
    let app = NSApplication.shared, me = App()
    app.delegate = me
    app.setActivationPolicy(.regular)
    withExtendedLifetime(me) { app.run() }
}
