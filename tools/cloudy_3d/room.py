"""Renders the wardrobe room as movable layers. Usage: room.py <out> <samples> [names...]"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import *
import model
OUT, SAMPLES, ONLY = os.path.abspath(sys.argv[1]), int(sys.argv[2]), sys.argv[3:]
os.makedirs(OUT, exist_ok=True)
W, H = 2256, 1280
where = json.load(open(OUT + '/places.json')) if os.path.exists(OUT + '/places.json') else {}
for job in ('room', 'podium', 'closet-small', 'closet-large', 'arrow-head', 'arrow-body', 'arrow-extras'):
    if ONLY and job not in ONLY: continue
    model.M.clear(); s = reset(); s.render.film_transparent = job != 'room'
    world('#8c8f9a', .6); s.view_settings.exposure = .45
    wood = mat('wood', '#2b2b31', rough=.42, coat=.25); inner = mat('inner', '#4a4a55', rough=.7); led = mat('led', '#ffdca3', emit=9); gold = mat('gold', '#f3b63f', rough=.22, metal=1)
    area((-6, -9, 10), (-1, 0, 2), 5, 1100, '#fff1dc'); area((9, -8, 6), (3, 0, 2), 5, 420, '#dfe6ff')
    def cabinet(x0, x1, zs, cols=1, y=1.2, d=1.7):
        w = x1 - x0; cx = (x0 + x1) / 2; z0, z1 = zs[0], zs[-1]
        box((cx, y + d / 2, (z0 + z1) / 2), (w, .14, z1 - z0), inner, bevel=.02)
        for i in range(cols + 1): box((x0 + w * i / cols, y, (z0 + z1) / 2), (.16, d, z1 - z0 + .16), wood, bevel=.03)
        for z in zs: box((cx, y, z), (w + .16, d, .16), wood, bevel=.03)
        for z in zs[1:]:
            for i in range(cols):
                x = x0 + w * (i + .5) / cols; box((x, y - d / 2 + .3, z - .11), (w / cols - .4, .06, .04), led, bevel=0); area((x, y - .3, z - .18), (x, y, z - 2), 1.1, 34, '#ffdca3')
    camera((0, -16, 3.6), (0, 0, 2.35), 36); points = {}
    if job == 'room':
        area((-3, 3.5, 9), (-1, 0, 2), 4, 500, '#ffd9a0')
        box((0, 5, 4), (40, .3, 26), mat('wall', '#3a3a43', rough=.85), bevel=0); box((0, 0, -1.6), (40, 24, .3), mat('floor', '#27272c', rough=.18, coat=.5), bevel=0)
        torus((-6.6, 4.2, 3.3), 1.75, .13, gold, rot=(math.pi / 2, 0, 0)); cyl((-6.6, 4.3, 3.3), 1.72, .05, mat('mirror', '#dfe5ee', rough=.03, metal=1), rot=(math.pi / 2, 0, 0), bevel=0)
    elif job == 'podium':
        cyl((0, -.3, -1.42), 3.1, .07, mat('rug', '#8f8f99', rough=1, sheen=1), bevel=.03); cyl((0, 0, -.65), 2, .4, wood, bevel=.12); cyl((0, 0, -1.07), 2.36, .45, wood, bevel=.14); torus((0, 0, -.87), 2.06, .05, led)
    elif job == 'closet-small':
        cabinet(4.1, 7.7, [-1.4, .35, 3.55, 5.75])
        for x, h in ((4.85, 'crown'), (5.9, 'top'), (6.95, 'mushroom')): HATS[h](empty((x, .95, 3.68), scale=.38, rot=(0, 0, -.2)))
        tube([(4.2, 1.1, 3.05), (7.5, 1.1, 3.05)], .05, gold, bez=False)
        for x, c in ((4.85, '#7a5bd0'), (5.92, '#e8505b'), (6.99, '#3f7fd6')):
            shirt(empty((x, .75, 1.72), scale=.62, rot=(0, 0, .75)), c); tube([(x - .45, .8, 2.25), (x, .8, 2.55), (x + .45, .8, 2.25)], .035, gold, bez=False); tube([(x, .8, 2.55), (x, .9, 2.8), (x, 1.1, 3.08)], .03, gold)
        glasses(empty((4.95, .8, -.75), scale=.42)); bow(empty((6, .75, -.9), scale=.48)); sphere((7, .9, -.6), (.36, .36, .44), mat('ball', '#ef4a63', rough=.12, coat=1))
        points = dict(head=(5.9, .35, 4.6), body=(5.9, .35, 1.95), extras=(5.9, .35, -.55), top=(5.9, .35, 5.75), l1=(5.9, .35, 3.55), l2=(5.9, .35, .35), base=(5.9, .35, -1.4))
    elif job == 'closet-large':
        cabinet(-.5, 7.4, [-1.4, 2.05, 5.5], cols=3); plate = mat('plate', '#5b5b66', rough=.3, coat=.5)
        for i in range(6):
            x = -.5 + 7.9 / 3 * (i % 3 + .5); z = 2.13 if i < 3 else -1.32
            cyl((x, .9, z + .37), .92, .24, plate, bevel=.09); torus((x, .9, z + .37), .93, .035, gold); cyl((x, .9, z + .13), .25, .3, wood); points[f's{i}'] = (x, .8, z + .5)
            points[f'a{i}'] = (x - 1.24, .35, z + 3.3); points[f'b{i}'] = (x + 1.24, .35, z)
    else:
        am = mat('arrow', '#ffd35c', rough=.25, coat=.6, emit=.5)
        arrow({'arrow-head': [(1.1, -1.2, 3.7), (1.9, -1.2, 3.7), (2.35, -1.2, 4.4), (3.65, -1.2, 4.4)], 'arrow-body': [(2.45, -1.3, 1.95), (2.8, -1.3, 1.95), (3.05, -1.3, 2.35), (3.3, -1.3, 1.95), (3.75, -1.3, 1.95)], 'arrow-extras': [(2.0, -1.2, .45), (2.5, -1.2, .45), (2.9, -1.2, -.3), (3.7, -1.2, -.3)]}[job], am)
    s.render.resolution_x, s.render.resolution_y = W, H
    where[job] = project(points); render(f'{OUT}/{job}.png', W, H, SAMPLES); json.dump(where, open(OUT + '/places.json', 'w'))
