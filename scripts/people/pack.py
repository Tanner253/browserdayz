import bpy, json, os, sys
W = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); d = json.load(open(W + '/pack-in.json'))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
# (each corner its own point but for corners that share a place on the picture: a piece is what hangs together there)
at = {}; v = []; F = []; i = 0
for n in d['faces']:
    f = []
    for _ in range(n):
        k = (round(d['uv'][i], 5), round(d['uv'][i + 1], 5)); i += 2
        if k not in at: at[k] = len(v); v.append((k[0], k[1], 0))
        f.append(at[k])
    F.append(f)
me = bpy.data.meshes.new('m'); me.from_pydata(v, [], F); print('PACK faces', len(me.polygons), len(F)); l = me.uv_layers.new(name='u'); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
i = 0
for p in me.polygons:
    for q in p.loop_indices: l.data[q].uv = (d['uv'][i], d['uv'][i + 1]); i += 2
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=.004, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
l = me.uv_layers['u']; json.dump({'of': d['of'], 'uv': [c for p in me.polygons for q in p.loop_indices for c in l.data[q].uv]}, open(W + '/pack.json', 'w')); print('PACKED')
