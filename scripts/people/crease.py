# A library garment's creases, made by the cloth settling on the body, and its shade in its own folds:
# blender -b p0.blend --python crease.py -- <out prefix> <file.mhclo> <top|legs> <fine points, thousands> <looseness> <bend> <frames> [quick]
# -> <out>__<name>.uv.bin (the garment's own faces laid out afresh, none over another), .fine.json/.bin (it finely divided:
# as it was cut, and as it settled) and .ao.png. The garment's shape stays the library's: the settling is used for its folds alone.
import bpy, sys, os, json, importlib, addon_utils, time
import numpy as np
from mathutils import Vector
t0 = time.time(); a = sys.argv[sys.argv.index('--') + 1:]; out, f, kind, fine, loose, bend, frames = os.path.abspath(a[0]), os.path.abspath(a[1]), a[2], float(a[3]) * 1000, float(a[4]), float(a[5]), int(a[6]); name = os.path.basename(f)[:-6]
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True, persistent=True); HS = importlib.import_module('bl_ext.user_default.mpfb.services.humanservice').HumanService
body = bpy.data.objects['Human']; before = set(bpy.data.objects); HS.add_mhclo_asset(f, body, asset_type='Clothes', subdiv_levels=0, material_type='GAMEENGINE')
o = [x for x in set(bpy.data.objects) - before if x.type == 'MESH'][0]
for m in [m for m in body.modifiers if m.type == 'MASK' and name.lower() in (m.name + m.vertex_group).lower()]: body.modifiers.remove(m)
for x in (o, body):
    for m in list(x.modifiers):
        if m.type in ('ARMATURE', 'SUBSURF'): x.modifiers.remove(m)
def freeze(x, nm):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(x.evaluated_get(dg)); me.transform(x.matrix_world); q = bpy.data.objects.new(nm, me); bpy.context.collection.objects.link(q); return q
skin = freeze(body, 'skin'); low = freeze(o, 'low'); low.vertex_groups.clear()
for x in (o, body): x.hide_viewport = True; x.hide_render = True
for x in bpy.data.objects:
    if x not in (skin, low): x.hide_render = True
# laid out afresh, each piece to one scale, the way up it was
bpy.context.view_layer.objects.active = low; [x.select_set(x is low) for x in bpy.context.view_layer.objects]; me = low.data; src = me.uv_layers.active; src.name = 'lib'; n = me.uv_layers.new(name='zona', do_init=True); me.uv_layers.active = n; n.active_render = True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.context.scene.tool_settings.use_uv_select_sync = False; bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=False, scale=True, margin=.004, margin_method='FRACTION'); bpy.ops.object.mode_set(mode='OBJECT')
me = low.data; uv = np.empty(len(me.loops) * 2); me.uv_layers['zona'].data.foreach_get('uv', uv); np.asarray(uv, np.float32).tofile(f'{out}__{name}.uv.bin'); print('LAID OUT', len(me.polygons), 'faces', uv.min().round(3), uv.max().round(3), round(time.time() - t0, 1))
# the pieces that hang free of the cloth (buttons, flaps, loops): not settled
nv = len(me.vertices); r = np.arange(nv)
def find(i):
    while r[i] != i: r[i] = r[r[i]]; i = r[i]
    return i
for e in me.edges: a_, b_ = find(e.vertices[0]), find(e.vertices[1]); r[a_] = b_
rt = np.array([find(i) for i in range(nv)]); area = {}
for p in me.polygons: k = rt[p.vertices[0]]; area[k] = area.get(k, 0) + p.area
big = max(area.values()); held = np.array([area.get(k, 0) < big * .12 for k in rt]); print('pieces', len(area), 'settled', sum(1 for v in area.values() if v >= big * .12))
co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); zs = co[:, 2]; top = zs[~held].max()
if kind == 'legs': w = np.clip(1 - (top - zs) / .07, 0, 1)
else: w = np.clip(1 - (top - .10 - zs) / .06, 0, 1) * (np.abs(co[:, 0]) < .13)
w[held] = 1; g = low.vertex_groups.new(name='pin')
for i in np.nonzero(w > 0)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
lv = max(1, int(round(np.log(fine / nv) / np.log(4)))); high = low.copy(); high.data = low.data.copy(); high.name = 'high'; bpy.context.collection.objects.link(high); low.hide_render = True; low.hide_viewport = True
s = high.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = lv; s.uv_smooth = 'NONE'; s.boundary_smooth = 'PRESERVE_CORNERS'
def points(x):
    ev = x.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; q = np.empty(len(ev.vertices) * 3); ev.vertices.foreach_get('co', q); return q.reshape(-1, 3)
cut = points(high); print('FINE', len(cut), 'levels', lv, round(time.time() - t0, 1)); set_ = cut
if len(a) < 8:
    skin.modifiers.new('c', 'COLLISION'); skin.collision.thickness_outer = .003; skin.collision.cloth_friction = 20
    c = high.modifiers.new('cloth', 'CLOTH'); k = c.settings; k.quality = 5; k.mass = .2; k.tension_stiffness = k.compression_stiffness = 12; k.shear_stiffness = 4; k.bending_stiffness = bend; k.tension_damping = k.compression_damping = 5; k.shear_damping = 5; k.air_damping = 2; k.vertex_group_mass = 'pin'; k.pin_stiffness = 1; k.shrink_min = -loose; k.effector_weights.gravity = .6
    c.collision_settings.collision_quality = 2; c.collision_settings.distance_min = .003; c.point_cache.frame_start = 1; c.point_cache.frame_end = frames; S = bpy.context.scene; S.frame_start = 1; S.frame_end = frames
    for fr in range(1, frames + 1):
        S.frame_set(fr)
        if fr in (2, 8, 20): print('frame', fr, round(time.time() - t0, 1), flush=True)
    set_ = points(high); d = np.linalg.norm(set_ - cut, axis=1); print('SETTLED mean', d.mean().round(4), 'most', d.max().round(3), round(time.time() - t0, 1)); high.modifiers.remove(c); skin.modifiers.clear()
ev = high.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; parts, blob = {}, []
def put(k, v, t): v = np.asarray(v, dtype=t).ravel(); parts[k] = {'at': sum(len(b) for b in blob), 'n': int(v.size), 'type': 'f' if t == np.float32 else 'u'}; blob.append(v.tobytes())
up = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); put('cut', up(cut), np.float32); put('set', up(set_), np.float32)
fv = np.empty(len(ev.loops), np.int32); ev.loops.foreach_get('vertex_index', fv); fn = np.empty(len(ev.polygons), np.int32); ev.polygons.foreach_get('loop_total', fn); assert (fn == 4).all(); put('fv', fv, np.uint32)
for k in ('lib', 'zona'): q = np.empty(len(ev.loops) * 2); ev.uv_layers[k].data.foreach_get('uv', q); put(k, q, np.float32)
json.dump({'parts': parts}, open(f'{out}__{name}.fine.json', 'w')); open(f'{out}__{name}.fine.bin', 'wb').write(b''.join(blob))
# its shade in its folds and against the body, as it settled
bm = bpy.data.meshes.new_from_object(high.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm.vertices.foreach_set('co', np.asarray(set_, np.float32).ravel()); bm.update(); sh = bpy.data.objects.new('sh', bm); bpy.context.collection.objects.link(sh); high.hide_render = True; bm.uv_layers.active = bm.uv_layers['zona']; bm.uv_layers['zona'].active_render = True; [setattr(p, 'use_smooth', True) for p in bm.polygons]
S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 24; w_ = S.world or bpy.data.worlds.new('w'); S.world = w_; w_.light_settings.distance = .12; im = bpy.data.images.new('ao', 1024, 1024); mt = bpy.data.materials.new('ao'); mt.use_nodes = True; nd = mt.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im; mt.node_tree.nodes.active = nd; bm.materials.clear(); bm.materials.append(mt)
[x.select_set(x is sh) for x in bpy.context.view_layer.objects]; bpy.context.view_layer.objects.active = sh; bpy.ops.object.bake(type='AO', margin=6, use_clear=True); im.filepath_raw = f'{out}__{name}.ao.png'; im.file_format = 'PNG'; im.save(); print('SHADED', round(time.time() - t0, 1))
