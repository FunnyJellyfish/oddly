// The encrypted line to the headset. The other half is ../../mac-worker.js; the two have to match exactly.
//
//   headset -> Mac   {"v":1,"kid":…,"e":one-time public key,"n":16 random bytes}
//   Mac -> headset   {"v":1,"e":…,"n":…,"m":proof}            or {"err":"unknown"}
//
// Both sides mix the one-time keys with the secret only a paired headset knows (kid says which one) and get three keys:
// one per direction, and one for the Mac's proof that it knows the secret too. After that every message is AES-256-GCM
// with a counter, so nothing can be read, changed, repeated or reordered on the way.
import Foundation
import CryptoKit

let proto = "oVision Mac Mirror v1"

extension Data {
    init?(b64url s: String) {
        var t = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while t.count % 4 != 0 { t += "=" }
        self.init(base64Encoded: t)
    }
    var b64url: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    static func random(_ n: Int) -> Data { SymmetricKey(size: SymmetricKeySize(bitCount: n * 8)).withUnsafeBytes { Data($0) } }
    var hex: String { map { String(format: "%02x", $0) }.joined() }
}

final class Seal {
    private let kIn: SymmetricKey, kOut: SymmetricKey
    private var nIn: UInt64 = 0, nOut: UInt64 = 0
    let reply: Data

    /// Answers a headset's hello. `secret` looks up the key for a kid; nil means we don't know that headset.
    init?(hello: [String: Any], secret: (String) -> Data?) {
        guard hello["v"] as? Int == 1, let kid = hello["kid"] as? String, let psk = secret(kid), psk.count == 32,
              let es = hello["e"] as? String, let e = Data(b64url: es), e.count == 65,
              let ns = hello["n"] as? String, let n = Data(b64url: ns), n.count == 16,
              let theirs = try? P256.KeyAgreement.PublicKey(x963Representation: e) else { return nil }
        let mine = P256.KeyAgreement.PrivateKey()
        guard let shared = try? mine.sharedSecretFromKeyAgreement(with: theirs) else { return nil }
        let e2 = mine.publicKey.x963Representation, n2 = Data.random(16)
        var h = SHA256()
        for part in [Data(proto.utf8), Data(kid.utf8), e, n, e2, n2] { h.update(data: part) }
        let th = Data(h.finalize())
        var ikm = shared.withUnsafeBytes { Data($0) }
        ikm.append(psk)
        let okm = HKDF<SHA256>.deriveKey(inputKeyMaterial: SymmetricKey(data: ikm), salt: th, info: Data("keys".utf8), outputByteCount: 96).withUnsafeBytes { Data($0) }
        kIn = SymmetricKey(data: okm.subdata(in: 0..<32))
        kOut = SymmetricKey(data: okm.subdata(in: 32..<64))
        let proof = Data(HMAC<SHA256>.authenticationCode(for: Data("server".utf8), using: SymmetricKey(data: okm.subdata(in: 64..<96))))
        guard let r = try? JSONSerialization.data(withJSONObject: ["v": 1, "e": e2.b64url, "n": n2.b64url, "m": proof.b64url] as [String: Any]) else { return nil }
        reply = r
    }
    private static func nonce(_ c: UInt64) -> AES.GCM.Nonce {
        var d = Data(count: 4)
        withUnsafeBytes(of: c.bigEndian) { d.append(contentsOf: $0) }
        return try! AES.GCM.Nonce(data: d)
    }
    func open(_ d: Data) -> Data? {
        guard d.count >= 16 else { return nil }
        let cut = d.index(d.endIndex, offsetBy: -16)
        guard let box = try? AES.GCM.SealedBox(nonce: Seal.nonce(nIn), ciphertext: d[d.startIndex..<cut], tag: d[cut...]),
              let p = try? AES.GCM.open(box, using: kIn) else { return nil }
        nIn += 1
        return p
    }
    func seal(_ p: Data) -> Data? {
        guard let b = try? AES.GCM.seal(p, using: kOut, nonce: Seal.nonce(nOut)) else { return nil }
        nOut += 1
        var out = b.ciphertext
        out.append(b.tag)
        return out
    }
}
