# our own person from four sides, straight on, for dressing in pictures: blender -b p0.blend --python bare.py -- <out prefix>
import bpy, sys, os, math, json
from mathutils import Vector
out = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); S = bpy.context.scene; w = bpy.data.worlds.new('v'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .76, .78, 1); S.view_settings.view_transform = 'Standard'
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 24; S.cycles.use_denoising = True
for rot, e in (((60, 0, -35), 1.4), ((60, 0, 35), .7), ((60, 0, 180), .7)):
    l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.angle = .5; o = bpy.data.objects.new('l', l); o.rotation_euler = [math.radians(r) for r in rot]; S.collection.objects.link(o)
body = bpy.data.objects['Human']; pts = [body.matrix_world @ v.co for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]; hi = max(p.z for p in pts); wide = max(p.x for p in pts) - min(p.x for p in pts); y = (max(p.y for p in pts) + min(p.y for p in pts)) / 2
# in a plain grey bodysuit from the neck to the wrists and the ankles
rig = bpy.data.objects['Human.rig']; J = {b.name: rig.matrix_world @ b.head_local for b in rig.data.bones}; m = bpy.data.materials.new('suit'); m.use_nodes = True; bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (.17, .18, .19, 1); bs.inputs['Roughness'].default_value = .9; body.data.materials.append(m); k = len(body.data.materials) - 1
g = {v.index: v.name for v in body.vertex_groups}; skinny = ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky', 'head', 'neck', 'foot', 'ball', 'toe', 'eye', 'jaw', 'tongue')
top = [max((x.weight, g[x.group]) for x in v.groups if g[x.group] in J)[1] if any(g[x.group] in J for x in v.groups) else 'head' for v in body.data.vertices]
for f in body.data.polygons:
    if not any(any(top[i].lower().startswith(q) for q in skinny) for i in f.vertices): f.material_index = k
size = hi * 1.08; W, H = 1152, 1536; S.render.resolution_x, S.render.resolution_y = W, H; at = Vector((0, y, hi / 2)); print('TALL', hi, 'WIDE', wide)
for n, (x, yy) in {'front': (0, -1), 'left': (1, 0), 'back': (0, 1), 'right': (-1, 0)}.items():
    cam = bpy.data.cameras.new(n); cam.type = 'ORTHO'; cam.ortho_scale = size; o = bpy.data.objects.new(n, cam); o.location = at + Vector((x, yy, 0)) * 4; o.rotation_euler = (at - o.location).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o); S.camera = o; S.render.filepath = f'{out}_{n}.png'; bpy.ops.render.render(write_still=True)
json.dump({'size': size, 'W': W, 'H': H, 'mid': hi / 2, 'y': y}, open(out + '.json', 'w'))
