"""Crops the renders and writes WebP files plus their places. Usage: pack.py <layers> <room> <dashboard>"""
import sys, os, json, glob
from PIL import Image
layers, room, dash = sys.argv[1:4]; out = dash + '/public/images/cloudy-wardrobe'; os.makedirs(out, exist_ok=True)
load = lambda name: Image.open(f'{layers}/{name}.png').convert('RGBA')
save = lambda image, name, q=82: image.save(f'{out}/{name}.webp', quality=q, method=6, alpha_quality=90)
def clean(image):
    a = image.getchannel('A').point(lambda v: 0 if v < 6 else v); image.putalpha(a); return image
for path in sorted(glob.glob(layers + '/*.png')):
    name = os.path.basename(path)[:-4]
    if not name.startswith('thumb-'): save(clean(load(name)), name)
def thumb(image, name, box=(300, 240)):
    image = image.crop(image.getbbox()); image.thumbnail((box[0], box[1]), Image.LANCZOS); save(image, 'thumb-' + name)
for path in glob.glob(layers + '/thumb-hat-*.png'): thumb(clean(Image.open(path).convert('RGBA')), os.path.basename(path)[6:-4])
def stack(*names):
    image = Image.new('RGBA', (1000, 920))
    for name in names: image.alpha_composite(clean(load(name)))
    return image
for path in glob.glob(layers + '/outfit-*.png'): name = os.path.basename(path)[:-4]; thumb(stack('skin-classic', name, 'hands-classic'), name)
for path in glob.glob(layers + '/skin-*.png'): name = os.path.basename(path)[5:-4]; thumb(stack('skin-' + name, 'hands-' + name, 'face-eyes', 'face-pupils', 'face-mouth'), 'skin-' + name)
for name in ('bow', 'glasses', 'moustache', 'balloon'): thumb(clean(load('extra-' + name)), 'extra-' + name, (240, 220))
places = json.load(open(room + '/places.json')); result = {}
for path in glob.glob(room + '/*.png'):
    name = os.path.basename(path)[:-4]; image = Image.open(path)
    if name == 'room': save(image.convert('RGB'), name, 80); continue
    image = clean(image.convert('RGBA')); W, H = image.size; l, t, r, b = image.getbbox(); save(image.crop((l, t, r, b)), name)
    pct = lambda v: round(v * 100, 2)
    result[name] = dict(left=pct(l / W), top=pct(t / H), width=pct((r - l) / W), height=pct((b - t) / H), points={k: [pct((x * W - l) / (r - l)), pct((y * H - t) / (b - t))] for k, (x, y) in places.get(name, {}).items()})
json.dump(result, open(dash + '/lib/cloudy-wardrobe-places.json', 'w'), indent=1, sort_keys=True); print(json.dumps(result))
print(sum(os.path.getsize(f) for f in glob.glob(out + '/*')) // 1024, 'KB', len(os.listdir(out)))
