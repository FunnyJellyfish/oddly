// Turns what the headset asks for into real clicks, scrolling and typing. Needs the Accessibility permission.
import Foundation
import AppKit
import CoreGraphics

final class Hands {
    private let q = DispatchQueue(label: "hands")
    private let src: CGEventSource? = { let s = CGEventSource(stateID: .combinedSessionState); s?.localEventsSuppressionInterval = 0; return s }()   // the Mac's own trackpad keeps working
    private var held: (CGPoint, Int)?
    private var lastClick = (at: 0.0, p: CGPoint.zero, b: 0, n: 0)
    var display: CGDirectDisplayID = CGMainDisplayID()

    static let codes: [String: CGKeyCode] = ["a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9, "b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17,
        "1": 18, "2": 19, "3": 20, "4": 21, "6": 22, "5": 23, "9": 25, "7": 26, "-": 27, "8": 28, "0": 29, "o": 31, "u": 32, "i": 34, "p": 35, "return": 36, "l": 37, "j": 38, "'": 39,
        "k": 40, ";": 41, ",": 43, "/": 44, "n": 45, "m": 46, ".": 47, "tab": 48, "space": 49, "delete": 51, "esc": 53, "left": 123, "right": 124, "down": 125, "up": 126]
    static let mods: [String: (CGKeyCode, CGEventFlags)] = ["cmd": (55, .maskCommand), "shift": (56, .maskShift), "opt": (58, .maskAlternate), "ctrl": (59, .maskControl)]

    private func point(_ m: [String: Any]) -> CGPoint? {
        guard let x = (m["x"] as? NSNumber)?.doubleValue, let y = (m["y"] as? NSNumber)?.doubleValue, x.isFinite, y.isFinite else { return nil }
        let b = CGDisplayBounds(display)
        return CGPoint(x: b.minX + min(max(x, 0), 1) * (b.width - 1), y: b.minY + min(max(y, 0), 1) * (b.height - 1))
    }
    private func mouse(_ t: CGEventType, _ p: CGPoint, _ b: Int, _ n: Int = 1) {
        guard let e = CGEvent(mouseEventSource: src, mouseType: t, mouseCursorPosition: p, mouseButton: b == 1 ? .right : .left) else { return }
        if t != .mouseMoved { e.setIntegerValueField(.mouseEventClickState, value: Int64(n)) }
        e.flags = []
        e.post(tap: .cghidEventTap)
    }
    private func press(_ k: CGKeyCode, _ down: Bool, _ f: CGEventFlags) {
        guard let e = CGEvent(keyboardEventSource: src, virtualKey: k, keyDown: down) else { return }
        e.flags = f
        e.post(tap: .cghidEventTap)
    }
    private func tap(_ k: CGKeyCode, _ names: [String]) {
        var f: CGEventFlags = []
        let ms = names.compactMap { Hands.mods[$0] }
        for m in ms { f.insert(m.1); press(m.0, true, f); usleep(8000) }
        let g = (123...126).contains(k) ? f.union([.maskSecondaryFn, .maskNumericPad]) : f
        press(k, true, g); usleep(12000); press(k, false, g); usleep(8000)
        for m in ms.reversed() { f.remove(m.1); press(m.0, false, f); usleep(4000) }
    }
    private func write(_ s: String) {
        for c in s {
            if c == "\n" { tap(36, []); continue }
            var u = Array(String(c).utf16)
            for down in [true, false] {
                guard let e = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: down) else { return }
                e.flags = []
                e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u)
                e.post(tap: .cghidEventTap)
            }
            usleep(3000)
        }
    }

    func act(_ m: [String: Any]) {
        guard AXIsProcessTrusted(), let t = m["t"] as? String else { return }
        q.async { [self] in
            let b = m["b"] as? Int == 1 ? 1 : 0
            switch t {
            case "click":
                guard var p = point(m) else { return }
                let now = CFAbsoluteTimeGetCurrent()
                var n = 1
                // two quick pinches near the same place are a double click, even if your head moved a little
                if b == lastClick.b, now - lastClick.at < 0.65, hypot(p.x - lastClick.p.x, p.y - lastClick.p.y) < 30 { n = min(3, lastClick.n + 1); p = lastClick.p }
                lastClick = (now, p, b, n)
                mouse(.mouseMoved, p, 0); usleep(14000)
                mouse(b == 1 ? .rightMouseDown : .leftMouseDown, p, b, n); usleep(28000)
                mouse(b == 1 ? .rightMouseUp : .leftMouseUp, p, b, n)
            case "down":
                guard let p = point(m), held == nil else { return }
                mouse(.mouseMoved, p, 0); usleep(14000)
                mouse(b == 1 ? .rightMouseDown : .leftMouseDown, p, b); held = (p, b)
            case "move":
                guard let p = point(m) else { return }
                guard let h = held else { mouse(.mouseMoved, p, 0); return }      // nothing held: the headset's arrow is just passing over
                mouse(h.1 == 1 ? .rightMouseDragged : .leftMouseDragged, p, h.1); held = (p, h.1)
            case "up":
                guard let h = held else { return }
                let p = point(m) ?? h.0
                if p != h.0 { mouse(h.1 == 1 ? .rightMouseDragged : .leftMouseDragged, p, h.1); usleep(14000) }
                mouse(h.1 == 1 ? .rightMouseUp : .leftMouseUp, p, h.1); held = nil
            case "scroll":
                guard let p = point(m), let dx = (m["dx"] as? NSNumber)?.doubleValue, let dy = (m["dy"] as? NSNumber)?.doubleValue else { return }
                if let c = CGEvent(source: nil)?.location, hypot(c.x - p.x, c.y - p.y) > 2 { mouse(.mouseMoved, p, 0); usleep(8000) }
                let lim = { (v: Double) in Int32(min(max(v, -1200), 1200)) }
                CGEvent(scrollWheelEvent2Source: src, units: .pixel, wheelCount: 2, wheel1: lim(dy), wheel2: lim(dx), wheel3: 0)?.post(tap: .cghidEventTap)
            case "text":
                if let s = m["s"] as? String { write(String(s.prefix(2000))) }
            case "key":
                if let k = m["k"] as? String, let c = Hands.codes[k] { tap(c, m["m"] as? [String] ?? []) }
            case "back":
                for _ in 0..<min(max(m["n"] as? Int ?? 0, 0), 2000) { tap(51, []) }
            default: break
            }
        }
    }
    /// Never leave a button held down when the headset goes away mid-drag.
    func letGo() { q.async { [self] in if let h = held { mouse(h.1 == 1 ? .rightMouseUp : .leftMouseUp, h.0, h.1); held = nil } } }
}
