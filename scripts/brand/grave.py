# The grave cut out of its ground for the site: grave.png (cross, helmet, rifle, mound), board.png (the board alone), normal.png
# (which way each point of the grave faces, for the loading screen's lamp). blender -b -P cut.py -- <grave.glb> <out dir> <size>
import bpy, sys, math, mathutils
glb, out, size = sys.argv[sys.argv.index('--') + 1:][:3]
size = int(size)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
sc = bpy.context.scene
obs = [o for o in sc.objects if o.type == 'MESH']
def box(o):
    p = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
    return [min(v[i] for v in p) for i in range(3)], [max(v[i] for v in p) for i in range(3)]
for o in obs:
    if 'namaqua' in o.name or 'cartridge' in o.name: continue
    a, b = box(o); print('BOX', o.name, [round(v, 2) for v in a], [round(v, 2) for v in b])
name = next(o for o in obs if o.name.startswith('name'))
a, b = box(name); mid = [(a[i] + b[i]) / 2 for i in range(3)]
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.use_denoising = True
sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
bg.inputs[0].default_value = (0.55, 0.62, 0.78, 1); bg.inputs[1].default_value = 0.75
def sun(rot, e, c, ang=0.05):
    l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = c; l.angle = ang
    o = bpy.data.objects.new('s', l); o.rotation_euler = rot; sc.collection.objects.link(o)
# (looked at along +y: Blender's front) a warm key low from the left, a hot rim from behind on the right
sun((math.radians(62), 0, math.radians(-38)), 3.4, (1, 0.86, 0.7), 0.1)
sun((math.radians(-68), 0, math.radians(28)), 5.5, (1, 0.52, 0.2))
def look(x, z, wide, dist=9, up=0.12):
    cam.data.lens = 85; cam.data.sensor_width = 36
    cam.data.type = 'PERSP'; d = wide / (36 / 85)
    cam.location = (x, mid[1] - d, z + up * d * 0.4); t = mathutils.Vector((x, mid[1], z)) - cam.location
    cam.rotation_euler = t.to_track_quat('-Z', 'Y').to_euler()
def shoot(f, x, y):
    sc.render.resolution_x = x; sc.render.resolution_y = y; sc.render.resolution_percentage = 100
    sc.render.filepath = out + '/' + f; bpy.ops.render.render(write_still=True)
tall = max(box(o)[1][2] for o in obs)
low = -0.02
h = tall - low
look(mid[0] - 0.02, low + h * 0.47, h * 1.16)
shoot('grave.png', size, size)
from bpy_extras.object_utils import world_to_camera_view as wc
for n, q in (('name lo', (a[0], a[1], b[2])), ('name hi', (b[0], a[1], a[2]))):
    v = wc(sc, cam, mathutils.Vector(q)); print('AT', n, round(v.x, 4), round(1 - v.y, 4))
# the board alone, for the narrow places: straight on
if size > 700:
    keep = [o for o in obs if o.name.startswith('Cube.001') or o.name.startswith('name')]
    for o in obs: o.hide_render = o not in keep
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.965
    cam.location = (0.004, mid[1] - 5, 0.921); cam.rotation_euler = (math.radians(90), 0, 0)
    shoot('board.png', 1200, 336)
    for o in obs: o.hide_render = False
    cam.data.type = 'PERSP'; look(mid[0] - 0.02, low + h * 0.47, h * 1.16)
# which way it faces
m = bpy.data.materials.new('n'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
g = nt.nodes.new('ShaderNodeNewGeometry'); vt = nt.nodes.new('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'
mu = nt.nodes.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = (0.5, 0.5, -0.5); mu.inputs[2].default_value = (0.5, 0.5, 0.5)
e = nt.nodes.new('ShaderNodeEmission'); u = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(g.outputs['Normal'], vt.inputs[0]); nt.links.new(vt.outputs[0], mu.inputs[0]); nt.links.new(mu.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], u.inputs[0])
sc.view_layers[0].material_override = m; sc.view_settings.view_transform = 'Raw'; sc.cycles.samples = 16; sc.cycles.use_denoising = False
shoot('normal.png', size, size)
