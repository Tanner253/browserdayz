# lays a made person on ours by what is bare on both (head and hands): blender -b --python fit3d.py -- <glb> <front axis> <out .json>
import bpy, sys, os, math, json
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; f, front, out = a; P = 'assets-src/incoming/photo-clothes/'
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(f))
o = [x for x in bpy.data.objects if x.type == 'MESH'][0]; me = o.data; n = len(me.vertices); v = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); m = np.array(o.matrix_world); v = v @ m[:3, :3].T + m[:3, 3]
g = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)  # blender -> y up
t = {'+z': 0, '-z': math.pi, '+x': -math.pi / 2, '-x': math.pi / 2}[front]; R0 = np.array([[math.cos(t), 0, math.sin(t)], [0, 1, 0], [-math.sin(t), 0, math.cos(t)]]); g = g @ R0.T
# colour at the points
uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
img = [n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.outputs[0].links and any(l.to_socket.name == 'Base Color' or l.to_node.type in ('MIX', 'MIX_RGB') for l in n.outputs[0].links)][0]; W, H = img.size; px = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(H, W, 4)[:, :, :3]
vu = np.zeros((n, 2), np.float32); vu[li] = uv; c = px[np.clip((vu[:, 1] * H).astype(int), 0, H - 1), np.clip((vu[:, 0] * W).astype(int), 0, W - 1)]
b = np.fromfile(P + 'body0.pos', np.float32).reshape(-1, 3); tr = np.fromfile(P + 'body0.tri', np.uint32).reshape(-1, 3); used = np.unique(tr); bvh = BVHTree.FromPolygons([Vector(p) for p in b], tr.tolist())
hb = b[used].max(0)[1] - b[used].min(0)[1]; hg = g.max(0)[1] - g.min(0)[1]; print('ours', b[used].min(0).round(3), b[used].max(0).round(3), 'made', g.min(0).round(3), g.max(0).round(3))
s = hb / hg; g = g * s; g += [0, b[used].max(0)[1] - g.max(0)[1], 0]
lum = c.mean(1); skin = (c[:, 0] > .45) & (c[:, 0] > c[:, 1] * 1.12) & (c[:, 1] > c[:, 2] * .98) & (c[:, 1] > .3 * c[:, 0] + .1) & (c[:, 1] / np.maximum(c[:, 0], .01) > .5)
top = b[used].max(0)[1]; head = skin & (g[:, 1] > top - .22); hand = skin & (np.abs(g[:, 0]) > .55) & (g[:, 1] < top - .3); print('bare points: head', head.sum(), 'hands', hand.sum())
pick = np.concatenate([np.random.default_rng(1).choice(np.where(head)[0], 1500), np.random.default_rng(2).choice(np.where(hand)[0], 2500)])
M = np.eye(4)
# landmarks: the fingertips (how wide), the crown; then slid, never sized, onto our head and hands
def tips(P): return P[np.argmax(P[:, 0])], P[np.argmin(P[:, 0])]
gl, gr = tips(g); bl, br = tips(b[used]); k = np.linalg.norm(bl - br) / np.linalg.norm(gl - gr)
def level(P, y, w, near=0): q = P[(np.abs(P[:, 1] - y) < w) & (np.abs(P[:, 0]) < near)]; return q.mean(0)
M[:3, :3] *= k; M[:3, 3] = (bl + br) / 2 - k * (gl + gr) / 2
q = g[pick].astype(np.float64) @ M[:3, :3].T + M[:3, 3]
for it in range(40):
    near = np.array([bvh.find_nearest(Vector(p))[0] for p in q]); d = np.linalg.norm(near - q, axis=1); keep = d < max(np.percentile(d, 70), .004); t_ = (near[keep] - q[keep]).mean(0); q += t_; M[:3, 3] += t_
print('sized', round(float(k), 4), 'crown', round(float((g @ M[:3, :3].T + M[:3, 3])[:, 1].max()), 3))
full = np.eye(4); full[:3, :3] = s * R0; full[1, 3] = 0; g2 = g @ M[:3, :3].T + M[:3, 3]
def dist(sel):
    r = []
    for p in g2[sel][:: max(1, sel.sum() // 3000)]:
        w, nn, i, dd = bvh.find_nearest(Vector(p)); r.append(dd if (Vector(p) - w).dot(nn) > 0 else -dd)
    r = np.array(r) if len(r) else np.zeros(1); return [round(float(x) * 100, 1) for x in np.percentile(r, [2, 10, 50, 90, 98])]

def crotch(P):
    m = P[(np.abs(P[:, 0]) < .012) & (P[:, 1] > .5) & (P[:, 1] < 1.1)]; return round(float(m[:, 1].min()), 3)
def cut(P, x0, x1): m = P[(P[:, 0] > x0) & (P[:, 0] < x1) & (P[:, 1] > .7)]; return ((m.max(0) + m.min(0)) / 2).round(3)
def lev(P, y): m = P[(np.abs(P[:, 1] - y) < .01) & (P[:, 0] > .02) & (P[:, 0] < .45)]; return ((m.max(0) + m.min(0)) / 2).round(3), (m.max(0) - m.min(0)).round(3)
BB = b[used]; print('crotch: made', crotch(g2), 'ours', crotch(BB))
for x in (.25, .3, .35, .4, .45, .5): print('arm', x, 'made', cut(g2, x, x + .02), 'ours', cut(BB, x, x + .02))
for y_ in (.75, .6, .45, .3, .15, .08): print('leg', y_, 'made', *lev(g2, y_), 'ours', *lev(BB, y_))
print('scale', round(float(np.linalg.det(M[:3, :3]) ** (1 / 3)), 4), 'cm off ours: head', dist(head), 'left hand', dist(hand & (g[:, 0] > 0)), 'right hand', dist(hand & (g[:, 0] < 0)))
cloth = ~skin; y = g2[:, 1]
for nm, lo, hi, side in (('chest', 1.2, 1.4, .2), ('belly', 1.0, 1.15, .2), ('hips', .85, .95, .25), ('thigh', .55, .75, .3), ('shin', .2, .4, .4), ('foot', -.1, .08, .5)):
    print(nm, dist(cloth & (y > lo) & (y < hi) & (np.abs(g2[:, 0]) < side)))
print('sleeves', dist(cloth & (np.abs(g2[:, 0]) > .3) & (y > .9)), 'lowest', round(float(y.min()), 3), 'ours', round(float(b[used].min(0)[1]), 3))
T0 = np.eye(4); T0[:3, :3] = s * R0; shift = np.eye(4); shift[1, 3] = g[0, 1] - (s * (v @ np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]]).T)[0] @ R0.T)[1]
yup = np.eye(4); yup[:3, :3] = [[1, 0, 0], [0, 0, 1], [0, -1, 0]]; A = M @ shift @ T0 @ yup; chk = v[0] @ A[:3, :3].T + A[:3, 3]; print('check', np.abs(chk - g2[0]).max() < 1e-4); json.dump({'A': A.tolist()}, open(out, 'w'))
