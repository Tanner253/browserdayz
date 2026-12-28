# One person's mesh as plain numbers, for skin.mjs and bind.mjs: blender -b pN.blend --python export.py -- <out prefix>
# out.json: what is where in out.bin (float32 / uint32, little end first). Game's axes: x to the left hand, y up, z ahead.
import bpy, sys, os, json
import numpy as np
out = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); parts = {}; blob = []
def put(k, a, t):
    a = np.asarray(a, dtype=t); parts[k] = {'at': sum(len(b) for b in blob), 'n': int(a.size), 'type': 'f' if t == np.float32 else 'u'}; blob.append(a.tobytes())
def up(v): v = np.asarray(v, dtype=np.float64).reshape(-1, 3); return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
body = bpy.data.objects['Human']; rig = bpy.data.objects['Human.rig']
for m in body.modifiers:
    if m.type in ('ARMATURE', 'SUBSURF'): m.show_viewport = False
dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); me = ev.data; W = np.array(body.matrix_world)
def world(co, M): return (co @ M[:3, :3].T) + M[:3, 3]
co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = up(world(co.reshape(-1, 3), W)); put('pos', co, np.float32)
names = [g.name for g in body.vertex_groups]; bones = [b.name for b in rig.data.bones]; keep = {names.index(b): k for k, b in enumerate(bones) if b in names}
wi, ww, wn = [], [], []
for v in me.vertices:
    g = sorted(((x.weight, keep[x.group]) for x in v.groups if x.group in keep and x.weight > 0), reverse=True); wn.append(len(g)); wi += [k for _, k in g]; ww += [w for w, _ in g]
put('wn', wn, np.uint32); put('wi', wi, np.uint32); put('ww', ww, np.float32)
uv = me.uv_layers.active.data; fv, fu, fn = [], [], []
for p in me.polygons:
    fn.append(len(p.vertices)); fv += list(p.vertices); fu += [c for l in p.loop_indices for c in uv[l].uv]
put('fn', fn, np.uint32); put('fv', fv, np.uint32); put('fu', fu, np.float32)
R = np.array(rig.matrix_world); joints = {b.name: {'head': up(world(np.array([b.head_local]), R))[0].tolist(), 'tail': up(world(np.array([b.tail_local]), R))[0].tolist(), 'parent': b.parent.name if b.parent else None} for b in rig.data.bones}
eyes = {}
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.endswith('-poly'):
        e = o.evaluated_get(dg).data; c = up(world(np.array([v.co for v in e.vertices]), np.array(o.matrix_world))); l, r = c[c[:, 0] > 0], c[c[:, 0] < 0]
        for k, q in (('l', l), ('r', r)): lo, hi = q.min(0), q.max(0); eyes[k] = {'lo': lo.tolist(), 'hi': hi.tolist()}
# which of MakeHuman's own points each is, so that a garment made on one body is found again on another
json.dump({'parts': parts, 'bones': bones, 'joints': joints, 'eyes': eyes, 'objects': [o.name for o in bpy.data.objects]}, open(out + '.json', 'w')); open(out + '.bin', 'wb').write(b''.join(blob)); print('EXPORTED', len(me.vertices), len(me.polygons), eyes)
