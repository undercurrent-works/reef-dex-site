"""Builds /assets/token-card.bin, the fixed parts of a token's share picture, for functions/token/draw.js:
the palette, the bottom of the picture (the reef photo and the wordmark, already compressed), the round frame for the
logo, and the letters. Everything is laid out ready to use, so the site only copies bytes when a picture is asked for.

  pip install pillow numpy fonttools brotli        (Pillow needs raqm for kerning)
  npm pack @fontsource/bricolage-grotesque @fontsource/instrument-sans      then unpack both next to each other
  python3 build.py <folder with the fonts> <site folder>
"""
import glob, io, json, struct, sys, zlib
import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont, features

FONTS, SITE = sys.argv[1], sys.argv[2]
assert features.check('raqm'), 'Pillow without raqm: no kerning'
W, H, SPLIT = 1200, 630, 440                       # the rows from SPLIT down never change
SEA, GRAD = 88, 44                                 # sea tones; the first GRAD are the gradient above the photo
R, DISC = 70, 142                                  # the logo: radius, and the side of the square around it
RAMPS = [('white', (243, 245, 247), 24), ('muted', (166, 196, 202), 12), ('coral', (236, 96, 120), 12),
         ('green', (74, 205, 146), 12), ('amber', (236, 180, 104), 12)]


def font(family, weight, size):
    f = TTFont(glob.glob(f'{FONTS}/**/{family}-latin-{weight}-normal.woff2', recursive=True)[0]); f.flavor = None
    b = io.BytesIO(); f.save(b); b.seek(0)
    return ImageFont.truetype(b, size)


# ---- the photo and the wordmark ----
n, deep, top = H - SPLIT, np.array([5, 17, 25.]), np.array([15, 62, 88.])
photo = Image.open(f'{SITE}/assets/reef-backdrop.webp').convert('RGB')
photo = photo.crop((0, photo.height - round(photo.width * n / W), photo.width, photo.height)).resize((W, n), Image.LANCZOS)
fade = np.clip((np.arange(n) - 2) / 44, 0, 1) ** 1.3
lay = deep + (np.asarray(photo).astype(float) * .92 - deep) * fade[:, None, None]
x, y = np.linspace(0, 1, W)[None, :], np.linspace(0, 1, n)[:, None]
lay *= (1 - .74 * np.clip(1 - x / .66, 0, 1) * np.clip((y - .2) / .4, 0, 1))[..., None]    # darker behind the words
lay = np.clip(lay, 0, 255)
fixed = Image.fromarray(lay.astype(np.uint8))
mark = Image.open(f'{SITE}/assets/reef-dex-wordmark.png').convert('RGBA'); mh, foot = 52, n - 44
mark = mark.resize((round(mark.width * mh / mark.height), mh), Image.LANCZOS)
fixed.paste(mark, (68, foot - mh), mark)
ImageDraw.Draw(fixed).text((68 + mark.width + 24, foot - 11), 'The DEX for BlockDAG', font=font('instrument-sans', 600, 25), fill=(166, 196, 202), anchor='ls')

# ---- 160 colours: the sea, then a run of steps from the background to each text colour ----
lum = np.asarray(fixed.convert('L')).ravel() * 0 + np.asarray(Image.fromarray(lay.astype(np.uint8)).convert('L')).ravel()
flat = lay.reshape(-1, 3)
tones = [deep + (top - deep) * i / (GRAD - 1) for i in range(GRAD)]
for q in np.quantile(lum[lum > 23], np.linspace(.02, .9985, SEA - GRAD)):
    m = np.abs(lum.astype(float) - q) <= 1.5
    tones.append(flat[m].mean(axis=0) if m.any() else np.array([q * .6, q, q * 1.2]))
under = deep + (top - deep) * .35                  # what the letters sit on, near enough
steps, at = {}, SEA
for name, c, k in RAMPS:
    steps[name] = [at, k]; at += k
    tones += [under + (np.array(c) - under) * (i + 1) / k for i in range(k)]
assert at == 160 == len(tones)
PAL = np.clip(np.round(np.array(tones)), 0, 255).astype(np.uint8)
p = Image.new('P', (1, 1)); p.putpalette(PAL.tobytes() + bytes(PAL[0]) * 96)
idx = np.asarray(fixed.quantize(palette=p, dither=Image.Dither.FLOYDSTEINBERG)).copy(); idx[idx >= 160] = 0; idx[:2] = 0
raw = b''.join(b'\0' + idx[r].tobytes() for r in range(n))
z = zlib.compressobj(9, zlib.DEFLATED, -15, 9); packed = z.compress(raw) + z.flush()

# ---- the round frame: a thin ring, and for each row where it starts and ends and where the logo shows inside it ----
yy, xx = np.mgrid[-R - 1:R + 1, -R - 1:R + 1]
dist = np.hypot(xx + .5, yy + .5); mf, mk = steps['muted']
ring = mf + np.maximum(0, np.round(np.minimum(1, R + .5 - dist) * mk * .55) - 1)
frame = np.where(dist > R + .5, 0, ring).astype(np.uint8)
ball = (160 + np.minimum(71, np.round(np.hypot(xx, yy + R * .56) / (R * 1.56) * 71))).astype(np.uint8)   # light from above
rows = []
for row in dist:
    o, i = np.nonzero(row <= R + .5)[0], np.nonzero(row <= R - 2)[0]
    rows += [o[0], o[-1] + 1, *((i[0], i[-1] + 1) if len(i) else (0, 0))] if len(o) else [0, 0, 0, 0]
chords = np.array(rows, dtype=np.uint8)

# ---- letters: how much of each pixel they cover, in 24 steps ----
ABC = ''.join(map(chr, range(33, 127))) + '…·–'
faces, blob = {}, b''


def face(name, f, size, chars):
    global blob
    g, k, bits = [], np.zeros((len(chars), len(chars)), np.int8), b''
    for ch in chars:
        l, t, r, b = f.getbbox(ch, anchor='ls'); w, h = max(1, r - l), max(1, b - t)
        m = Image.new('L', (w, h)); ImageDraw.Draw(m).text((-l, -t), ch, font=f, fill=255, anchor='ls')
        g.append([len(bits), w, h, l, t, round(f.getlength(ch) * 16)])
        bits += np.round(np.asarray(m) / 255 * 24).astype(np.uint8).tobytes()
    for i, a in enumerate(chars):
        for j, b in enumerate(chars):
            k[i, j] = np.clip(round((f.getlength(a + b) - f.getlength(a) - f.getlength(b)) * 8), -127, 127)
    table = np.array(g, dtype=np.int32).tobytes()
    faces[name] = {'size': size, 'space': round(f.getlength(' '), 2), 'chars': chars, 'glyphs': len(blob), 'kern': len(blob) + len(table), 'bits': len(blob) + len(table) + k.size}
    blob += table + k.tobytes() + bits
    blob += b'\0' * (-len(blob) % 4)


face('big', font('bricolage-grotesque', 800, 112), 112, ABC)
face('num', font('bricolage-grotesque', 800, 54), 54, '0123456789.,KMBTQ<%-')
face('mid', font('instrument-sans', 600, 38), 38, ABC)
face('txt', font('instrument-sans', 500, 27), 27, ABC)

parts = {'palette': PAL.tobytes(), 'photo': packed, 'frame': frame.tobytes(), 'ball': ball.tobytes(), 'chords': chords.tobytes(), 'letters': blob}
meta = {'w': W, 'h': H, 'split': SPLIT, 'grad': GRAD, 'disc': DISC, 'steps': steps, 'photoBytes': len(raw), 'photoAdler': zlib.adler32(raw), 'photoCrc': zlib.crc32(b'IDAT' + packed), 'faces': faces, 'parts': {}}
body = b''
for name, b in parts.items():
    body += b'\0' * (-len(body) % 4); meta['parts'][name] = [len(body), len(b)]; body += b
head = json.dumps(meta, separators=(',', ':'), ensure_ascii=False).encode(); head += b' ' * (-len(head) % 4)
out = b'RTC2' + struct.pack('<I', len(head)) + head + body
open(f'{SITE}/assets/token-card.bin', 'wb').write(out)
print('assets/token-card.bin', len(out), 'bytes:', {k: v[1] for k, v in meta['parts'].items()}, 'head', len(head))
