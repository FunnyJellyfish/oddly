# Puts the trained voice into the released one-file format. python pack.py released.gguf inference.pt osiri.voices
import sys, struct, math, numpy as np, torch
b = bytearray(open(sys.argv[1], 'rb').read()); at = 0
def u32():
    global at; at += 4; return struct.unpack_from('<I', b, at - 4)[0]
def u64():
    global at; at += 8; return struct.unpack_from('<Q', b, at - 8)[0]
def text():
    global at; n = u64(); at += n; return b[at - n:at].decode('utf8')
SIZE = {0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8}
def value(t):
    global at
    if t == 8: return text()
    if t == 9:
        k, n = u32(), u64()
        if k in SIZE: at += SIZE[k]*n; return
        return [value(k) for _ in range(n)]
    s = at; at += SIZE[t]; return struct.unpack_from('<I', b, s)[0] if t == 4 else None
assert u32() == 0x46554747; u32(); tensors, keys = u64(), u64(); align = 32
for _ in range(keys):
    k = text(); v = value(u32()); align = v if k == 'general.alignment' else align
L = []
for _ in range(tensors):
    name = text(); shape = [u64() for _ in range(u32())][::-1]; t = u32(); L.append((name, shape, t, u64()))
start = math.ceil(at/align)*align; S = torch.load(sys.argv[2], map_location='cpu', weights_only=True)['model']; used = set()
for name, shape, t, off in L:
    if not name.startswith('model/'): continue
    w = S[name[6:]].float().numpy(); assert list(w.shape) == shape, (name, w.shape, shape); w = w.reshape(-1); used.add(name[6:])
    if t == 0: d = w.astype('<f4').tobytes()
    else:
        assert t == 8, t; w = np.pad(w, (0, -len(w) % 32)).reshape(-1, 32); s = (np.abs(w).max(1)/127).astype('<f2').astype(np.float32); q = np.clip(np.round(w/np.where(s > 0, s, 1)[:, None]), -127, 127).astype(np.int8)
        d = b''.join(np.float16(a).tobytes() + c.tobytes() for a, c in zip(s, q))
    b[start + off:start + off + len(d)] = d
print('tensors', len(used), 'left out', sorted(set(S) - used)); open(sys.argv[3], 'wb').write(b); print(sys.argv[3], len(b), 'bytes')
