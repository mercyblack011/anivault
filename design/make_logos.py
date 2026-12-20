"""Cuts the supplied AniVault logos into the files the app and the UI kit use.
usage: python make_logos.py <folder with 1.jpg 2.jpg 3.jpg 5.jpg>"""
import sys, pathlib
from PIL import Image, ImageChops, ImageDraw
src = pathlib.Path(sys.argv[1]); root = pathlib.Path(__file__).resolve().parent.parent
out = root/'src/assets/logo'; out.mkdir(parents=True, exist_ok=True)
INK = (19, 19, 21)

def clean(im, bg, tol=16):
    """Snap near-background noise to the exact background colour."""
    d = ImageChops.difference(im, Image.new('RGB', im.size, bg)).convert('RGB')
    r, g, b = d.split(); m = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v > tol else 0)
    return Image.composite(im, Image.new('RGB', im.size, bg), m), m

def crop(name, bg, box=None, pad=6, tol=16):
    im = Image.open(src/name).convert('RGB')
    if box: im = im.crop(box)
    im, m = clean(im, bg, tol)
    # ignore specks: bounding box from a shrunken mask
    k = 8; s = m.resize((im.width//k, im.height//k), Image.BOX).point(lambda v: 255 if v > 60 else 0).getbbox()
    b = (max(0, s[0]*k-pad), max(0, s[1]*k-pad), min(im.width, s[2]*k+pad), min(im.height, s[3]*k+pad))
    return im.crop(b)

mark_d = crop('2.jpg', INK, (100, 200, 800, 790))
word_d = crop('2.jpg', INK, (100, 792, 800, 940))
mark_l = crop('5.jpg', (255, 255, 255))
row_l = crop('1.jpg', (255, 255, 255))
stack_l = crop('3.jpg', (255, 255, 255))
stack_d = crop('2.jpg', INK, (100, 200, 800, 940))
# the dark horizontal version is the supplied dark mark and wordmark set side by side like 1.jpg
h = 350; w = round(word_d.width * (126/h) * h / word_d.height)
m = mark_d.resize((round(mark_d.width*h/mark_d.height), h), Image.LANCZOS)
t = word_d.resize((w, 126), Image.LANCZOS)
row_d = Image.new('RGB', (m.width+24+t.width, h), INK); row_d.paste(m, (0, 0)); row_d.paste(t, (m.width+24, 116))
for n, i in dict(mark_dark=mark_d, mark_light=mark_l, row_light=row_l, row_dark=row_d, stack_light=stack_l, stack_dark=stack_d).items():
    i.save(out/f'{n}.png', optimize=True); print(n, i.size)

def icon(size, frac):
    im = Image.new('RGB', (size, size), INK); k = size*frac/max(mark_d.size)
    g = mark_d.resize((round(mark_d.width*k), round(mark_d.height*k)), Image.LANCZOS)
    im.paste(g, ((size-g.width)//2, (size-g.height)//2)); return im
def rounded(im, r):
    S = 4; m = Image.new('L', (im.width*S, im.height*S), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width*S-1, im.height*S-1), int(im.width*S*r), fill=255)
    im = im.convert('RGBA'); im.putalpha(m.resize(im.size, Image.LANCZOS)); return im
b = root/'build'; b.mkdir(exist_ok=True)
tile = rounded(icon(1024, .84), .22)
tile.resize((256, 256), Image.LANCZOS).save(out/'tile.png'); tile.save(b/'icon.png')
tile.save(b/'icon.ico', sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
icon(1024, .60).save(b/'android-foreground.png')  # inside the 66% safe zone
