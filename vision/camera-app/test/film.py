"""Makes the pretend camera's film: pictures with a moving scene and their own number drawn as black and white blocks."""
import io, math, struct, sys
from PIL import Image, ImageDraw
out, w, h, n = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); mixed = len(sys.argv) > 5; keep = False
base = Image.effect_noise((w, h), 26).convert('RGB'); grad = Image.linear_gradient('L').resize((w, h)); base = Image.blend(base, Image.merge('RGB', (grad, grad.rotate(180), Image.new('L', (w, h), 90))), .72)
frames = []
for i in range(n):
    im = base.copy(); d = ImageDraw.Draw(im); a = 2*math.pi*i/n
    for k in range(9): d.line([(w*k/8 + 40*math.sin(a), 0), (w*k/8 - 40*math.sin(a), h)], fill=(230, 200, 120), width=3)
    x, y = w/2 + w*.3*math.cos(a), h/2 + h*.25*math.sin(a); d.ellipse([x - 60, y - 60, x + 60, y + 60], fill=(255, 120, 40))
    s = w//20
    for b in range(10): d.rectangle([s*(b + 5), h//2 - s//2, s*(b + 6) - 1, h//2 + s//2], fill=(255,)*3 if i >> b & 1 else (0,)*3)
    d.rectangle([s*4, h//2 - s//2, s*5 - 1, h//2 + s//2], fill=(255, 0, 0)); d.rectangle([s*15, h//2 - s//2, s*16 - 1, h//2 + s//2], fill=(0, 0, 255))
    f = io.BytesIO(); im.save(f, 'JPEG', quality=(24 + 22*(i//10%3) if mixed else 82), subsampling=1); j = f.getvalue()     # 4:2:2 like most webcams
    if not keep:                                                                       # and without the decoding tables, also like most webcams
        o, i2 = b'\xff\xd8', 2
        while j[i2 + 1] != 0xda:
            L = struct.unpack('>H', j[i2 + 2:i2 + 4])[0] + 2
            if j[i2 + 1] != 0xc4: o += j[i2:i2 + L]
            i2 += L
        j = o + j[i2:]
    frames.append(j + bytes(i%7))
open(out, 'wb').write(struct.pack('<I', n) + b''.join(struct.pack('<I', len(f)) + f for f in frames)); print(n, 'pictures,', sum(map(len, frames))//n//1024, 'KB each')
