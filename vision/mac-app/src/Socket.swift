// A tiny WebSocket server end, just enough for one web page: Chrome's hello, whole messages, ping and close.
import Foundation
import Network
import CryptoKit

/// The only pages that may talk to this Mac. A browser always says which page is asking, and pages can't fake it.
let allowedOrigins: Set<String> = ["https://www.oddly-inc.com", "https://oddly-inc.com"]

/// Home networks only: 10.x, 172.16–31.x and 192.168.x. Anything from the internet is dropped before a byte is read.
func isHome(_ e: NWEndpoint) -> Bool {
    guard case .hostPort(let host, _) = e, case .ipv4(let a) = host else { return false }
    let b = [UInt8](a.rawValue)
    return b.count == 4 && (b[0] == 10 || (b[0] == 172 && (16...31).contains(b[1])) || (b[0] == 192 && b[1] == 168))
}

final class Socket {
    let conn: NWConnection
    private let q: DispatchQueue
    private var buf = Data(), up = false, over = false
    private var part = Data(), partOp: UInt8 = 0
    var onMessage: ((Data, Bool) -> Void)?      // the message, and whether it's text
    var onClose: (() -> Void)?
    private(set) var isOpen = false

    init(_ c: NWConnection, _ queue: DispatchQueue) { conn = c; q = queue }

    func start() {
        conn.stateUpdateHandler = { [weak self] s in
            switch s {
            case .failed, .cancelled: self?.end()
            default: break
            }
        }
        conn.start(queue: q)
        read()
        q.asyncAfter(deadline: .now() + 6) { [weak self] in if let s = self, !s.up { s.end() } }
    }
    private func read() {
        conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] d, _, done, err in
            guard let s = self, !s.over else { return }
            if let d = d, !d.isEmpty { s.buf.append(d); s.up ? s.frames() : s.greet() }
            if done || err != nil { s.end() } else if !s.over { s.read() }
        }
    }
    private func greet() {
        guard let r = buf.range(of: Data("\r\n\r\n".utf8)) else { if buf.count > 8192 { end() }; return }
        let head = String(decoding: buf[buf.startIndex..<r.lowerBound], as: UTF8.self)
        buf = Data(buf[r.upperBound...])
        var lines = head.components(separatedBy: "\r\n")
        let first = lines.removeFirst()
        var h: [String: String] = [:]
        for l in lines { if let i = l.firstIndex(of: ":") { h[l[..<i].lowercased()] = l[l.index(after: i)...].trimmingCharacters(in: .whitespaces) } }
        guard first.hasPrefix("GET /ovision "), h["upgrade"]?.lowercased() == "websocket", h["sec-websocket-version"] == "13",
              let key = h["sec-websocket-key"], let origin = h["origin"], allowedOrigins.contains(origin) else {
            conn.send(content: Data("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".utf8), completion: .contentProcessed { [weak self] _ in self?.end() })
            return
        }
        let accept = Data(Insecure.SHA1.hash(data: Data((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").utf8))).base64EncodedString()
        up = true
        isOpen = true
        conn.send(content: Data("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: \(accept)\r\n\r\n".utf8), completion: .contentProcessed { _ in })
        if !buf.isEmpty { frames() }
    }
    private func frames() {
        while !over {
            let b = [UInt8](buf.prefix(14))
            guard b.count >= 2 else { return }
            let fin = b[0] & 0x80 != 0, op = b[0] & 0x0f, masked = b[1] & 0x80 != 0
            var len = Int(b[1] & 0x7f), at = 2
            if len == 126 { guard b.count >= 4 else { return }; len = Int(b[2]) << 8 | Int(b[3]); at = 4 }
            else if len == 127 { end(); return }                         // a headset never says anything that long
            guard masked, len + part.count <= 65536 else { end(); return }
            guard buf.count >= at + 4 + len else { return }
            let mask = [UInt8](buf.dropFirst(at).prefix(4))
            var body = [UInt8](buf.dropFirst(at + 4).prefix(len))
            for i in 0..<body.count { body[i] ^= mask[i & 3] }
            buf = Data(buf.dropFirst(at + 4 + len))
            switch op {
            case 0, 1, 2:
                if op != 0 { part = Data(); partOp = op }
                part.append(contentsOf: body)
                if fin { let m = part; part = Data(); onMessage?(m, partOp == 1) }
            case 8: write(8, Data(body.prefix(2))); end(); return
            case 9: write(10, Data(body))
            default: break
            }
        }
    }
    /// Lengths have to be written in the shortest form that fits, or browsers hang up.
    private func write(_ op: UInt8, _ d: Data, _ done: (() -> Void)? = nil) {
        guard up, !over else { return }
        var f = Data([0x80 | op])
        if d.count < 126 { f.append(UInt8(d.count)) }
        else if d.count < 65536 { f.append(contentsOf: [126, UInt8(d.count >> 8), UInt8(d.count & 255)]) }
        else { f.append(127); withUnsafeBytes(of: UInt64(d.count).bigEndian) { f.append(contentsOf: $0) } }
        f.append(d)
        conn.send(content: f, completion: .contentProcessed { [weak self] e in if e != nil { self?.end() } else { done?() } })
    }
    func send(text d: Data, _ done: (() -> Void)? = nil) { write(1, d, done) }
    func send(_ d: Data) { write(2, d) }
    func end() {
        guard !over else { return }
        over = true; isOpen = false
        conn.cancel()
        let f = onClose
        onClose = nil; onMessage = nil
        f?()
    }
}
