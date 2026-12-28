# MakeHuman's own clothes put on one of our people and written out as plain numbers, as export.py writes the person:
# blender -b pN.blend --python mhwear.py -- <out prefix> <path/of/one.mhclo> ...    -> <out prefix>__<name>.json/.bin
# The library fits each to the body's own points, so it lies on whoever wears it as it was cut to.
import bpy, sys, os, json, importlib, addon_utils
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; out = os.path.abspath(a[0]); addon_utils.enable('bl_ext.user_default.mpfb', default_set=True, persistent=True)
HS = importlib.import_module('bl_ext.user_default.mpfb.services.humanservice').HumanService
body = bpy.data.objects['Human']; rig = bpy.data.objects['Human.rig']; bones = [b.name for b in rig.data.bones]
def up(v): v = np.asarray(v, dtype=np.float64).reshape(-1, 3); return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
for f in a[1:]:
    name = os.path.basename(f)[:-6]; before = set(bpy.data.objects)
    try: HS.add_mhclo_asset(os.path.abspath(f), body, asset_type='Clothes', subdiv_levels=0, material_type='GAMEENGINE')
    except Exception as e: print('FAILED', name, repr(e)[:300]); continue
    new = [o for o in set(bpy.data.objects) - before if o.type == 'MESH']
    if not new: print('NOTHING', name); continue
    o = new[0]
    for m in o.modifiers:
        if m.type in ('ARMATURE', 'SUBSURF', 'MASK'): m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).data; W = np.array(o.matrix_world); parts = {}; blob = []
    def put(k, v, t):
        v = np.asarray(v, dtype=t); parts[k] = {'at': sum(len(b) for b in blob), 'n': int(v.size), 'type': 'f' if t == np.float32 else 'u'}; blob.append(v.tobytes())
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); put('pos', up((co @ W[:3, :3].T) + W[:3, 3]), np.float32)
    names = [g.name for g in o.vertex_groups]; keep = {names.index(b): k for k, b in enumerate(bones) if b in names}; wi, ww, wn = [], [], []
    for v in me.vertices:
        g = sorted(((x.weight, keep[x.group]) for x in v.groups if x.group in keep and x.weight > 0), reverse=True); wn.append(len(g)); wi += [k for _, k in g]; ww += [w for w, _ in g]
    put('wn', wn, np.uint32); put('wi', wi, np.uint32); put('ww', ww, np.float32); uv = me.uv_layers.active.data; fv, fu, fn = [], [], []
    for p in me.polygons: fn.append(len(p.vertices)); fv += list(p.vertices); fu += [c for l in p.loop_indices for c in uv[l].uv]
    put('fn', fn, np.uint32); put('fv', fv, np.uint32); put('fu', fu, np.float32)
    json.dump({'parts': parts, 'bones': bones}, open(f'{out}__{name}.json', 'w')); open(f'{out}__{name}.bin', 'wb').write(b''.join(blob)); print('EXPORTED', name, len(me.vertices), len(me.polygons), 'unweighted', sum(1 for n in wn if not n))
    bpy.data.objects.remove(o, do_unlink=True)
    for m in [m for m in body.modifiers if m.type == 'MASK' and name.lower() in (m.name + m.vertex_group).lower()]: body.modifiers.remove(m)
