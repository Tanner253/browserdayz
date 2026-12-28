# One person out of MakeHuman (CC0): blender -b --python make.py -- <spec.json> <out.glb> [picture.png]
import bpy, sys, os, json, math, addon_utils
a = sys.argv[sys.argv.index('--') + 1:]; spec = json.load(open(a[0])); out = a[1]; pic = a[2] if len(a) > 2 else None
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True, persistent=True)
import importlib
B = 'bl_ext.user_default.mpfb.services.'
HS = importlib.import_module(B + 'humanservice').HumanService; TS = importlib.import_module(B + 'targetservice').TargetService
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
X = os.path.abspath(spec['x'])
m = TS.get_default_macro_info_dict(); m.update({k: v for k, v in spec['macro'].items() if k != 'race'}); m['race'] = spec['macro'].get('race', {'asian': 0, 'caucasian': 1, 'african': 0})
body = HS.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=m)
root = os.path.join(os.path.dirname(importlib.import_module(B + 'humanservice').__file__), '..', 'data', 'targets')
for t, w in spec.get('targets', {}).items():
    p = os.path.join(root, t + '.target.gz')
    if not os.path.exists(p): print('NO TARGET', t); continue
    TS.load_target(body, p, weight=w, name=os.path.basename(t))
rig = HS.add_builtin_rig(body, 'game_engine')
for kind, f in spec['parts']: HS.add_mhclo_asset(os.path.join(X, f), body, asset_type=kind, subdiv_levels=0, material_type='GAMEENGINE' if kind != 'Eyes' else 'GAMEENGINE')
HS.set_character_skin(os.path.join(X, spec['skin']), body, skin_type='GAMEENGINE')
print('OBJECTS', [(o.name, o.type, len(o.data.vertices) if o.type == 'MESH' else 0) for o in bpy.data.objects])
print('HEIGHT', max((body.matrix_world @ v.co).z for v in body.data.vertices))
ss = body.modifiers.new('ss', 'SUBSURF'); ss.levels = 0; ss.render_levels = 1
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out).replace('.glb', '.blend'))
if pic:
    S = bpy.context.scene; S.render.engine = 'BLENDER_EEVEE'; S.render.film_transparent = False; S.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.25, .28, .32, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    def sun(rot, e):
        l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.angle = .1; o = bpy.data.objects.new('l', l); o.rotation_euler = rot; bpy.context.collection.objects.link(o)
    sun((math.radians(62), 0, math.radians(-25)), 1.5); sun((math.radians(62), 0, math.radians(35)), 1.0); sun((math.radians(60), 0, math.radians(150)), .8)
    # the head alone, found from its own joint
    hb = rig.data.bones['head']; hw = rig.matrix_world @ hb.head_local; tz = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    tz = max((rig.matrix_world @ hb.tail_local).z, hw.z + .2); mid = (hw.x, hw.y - .05, hw.z + .085)
    for i, (at, frm, lens, sz) in enumerate([(mid, (0, mid[1] - 1.05, mid[2]), 78, (1024, 1280)), (mid, (.66, mid[1] - .82, mid[2] + .02), 78, (1024, 1280)), (mid, (1.05, mid[1], mid[2]), 78, (1024, 1280))]):
        c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); o.location = frm; bpy.context.collection.objects.link(o)
        from mathutils import Vector
        o.rotation_euler = (Vector(at) - Vector(frm)).to_track_quat('-Z', 'Y').to_euler(); S.camera = o; S.render.resolution_x, S.render.resolution_y = sz; S.render.filepath = os.path.abspath(pic).replace('.png', f'_{i}.png'); bpy.ops.render.render(write_still=True)
