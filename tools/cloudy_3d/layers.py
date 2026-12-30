"""Renders Cloudy's parts as layers. Usage: layers.py <textures> <out> <samples> [names...]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import *
import model
TEX, OUT, SAMPLES, ONLY = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
W, H = 1000, 920
OUTFITS = 'scarf sweater hoodie raincoat cape overalls sailor vest poncho astronaut apron rainbow wings robe tuxedo dino swimring'.split()
def light():
    world('#8c8f9a', .75); bpy.context.scene.view_settings.exposure = .35
    area((-6, -9, 10), (0, 0, 2), 5, 1100, '#fff1dc'); area((9, -8, 6), (0, 0, 2), 5, 420, '#dfe6ff'); area((-2, 4, 8), (0, 0, 2), 4, 520, '#ffd9a0')
def start():
    model.M.clear(); s = reset(); s.render.film_transparent = True; light()
    camera((0, -16, 2.9), (0, 0, 2.15), 66); return Figure()
def hat(fig, name):
    X, Z = P(49, 23); HATS[name](empty((X, 0, Z), fig.g, rot=(0, -.06, 0)))
JOBS = {}
for k in SKIN: JOBS['skin-' + k] = ('skin', k); JOBS['hands-' + k] = ('hands', k)
for k in OUTFITS: JOBS['outfit-' + k] = ('outfit', k)
for k in HATS: JOBS['hat-' + k] = ('hat', k); JOBS['thumb-hat-' + k] = ('thumbhat', k)
for k in ('eyes', 'pupils', 'mouth', 'closed', 'happy'): JOBS['face-' + k] = ('face', k)
for k in ('bow', 'glasses', 'moustache', 'balloon'): JOBS['extra-' + k] = ('extra', k)
for job, (kind, k) in JOBS.items():
    if ONLY and job not in ONLY: continue
    if os.path.exists(f'{OUT}/{job}.png') and not ONLY: continue
    if kind == 'thumbhat':
        model.M.clear(); s = reset(); s.render.film_transparent = True; light(); wide = k == 'headphones'; camera((0, -16, 2.6), (.5 if wide else 0, 0, -.4 if wide else .75), 84 if wide else 128); HATS[k](empty(rot=(0, 0, -.22))); render(f'{OUT}/{job}.png', 480, 440, SAMPLES); continue
    f = start()
    if kind == 'skin': finish(f.body, skinmat(k)); f.marks(k)
    else:
        # The body hides what is behind it without being drawn itself.
        f.body.data.materials.append(mat('hold')); f.body.is_holdout = True
        if kind == 'hands': f.hands(k)
        elif kind == 'outfit': outfit(f, k, TEX)
        elif kind == 'hat': hat(f, k)
        elif kind == 'extra': getattr(f, k)()
        elif k in ('eyes', 'pupils'): f.eyes(k)
        elif k == 'mouth': f.mouth()
        else: f.lids(k == 'closed')
    render(f'{OUT}/{job}.png', W, H, SAMPLES)
