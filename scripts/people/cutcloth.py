# A made person (image to 3D, laid on our body by fit3d.py) cut into the clothes they wear, each made light enough for the
# game with everything the heavy one showed kept in its pictures:
#   blender -b --python cutcloth.py -- <glb> <fit.json> <out dir> <recipe.json>
# recipe: { "classes": [{ "id", "colours": [[r,g,b]..], "lo", "hi", "x"?: [min,max], "tris", "keep": bool }...] }  (colours as seen, 0-255; heights in metres)
import bpy, bmesh, sys, os, math, json, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; f, fit, out, recipe = a[:4]; R = json.load(open(recipe)); os.makedirs(out, exist_ok=True); P = 'assets-src/incoming/photo-clothes/'; t0 = time.time()
def say(*x): print('>>', round(time.time() - t0), 's', *x, flush=True)
SIZE = R.get('size', 2048)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(f)); S = bpy.context.scene
o = [x for x in bpy.data.objects if x.type == 'MESH'][0]; bpy.context.view_layer.objects.active = o; me = o.data; mat = me.materials[0]
n = len(me.vertices); v = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); m = np.array(o.matrix_world); v = v @ m[:3, :3].T + m[:3, 3]
A = np.array(json.load(open(fit))['A']); g = v @ A[:3, :3].T + A[:3, 3]  # y up, on our body
# the sole of a boot is under a bare foot, not where it is: the shins and feet let down by as much as is wanted
low = g[:, 1].min(); want = R.get('sole', -.022); s = np.clip((.62 - g[:, 1]) / .5, 0, 1); s = s * s * (3 - 2 * s); g[:, 1] += (want - low) * s
z = np.stack([g[:, 0], -g[:, 2], g[:, 1]], 1)  # blender's own way up
o.parent = None; o.matrix_world.identity(); me.vertices.foreach_set('co', z.astype(np.float32).ravel()); me.update()
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free(); n = len(me.vertices); say('points', n, 'faces', len(me.polygons), 'let down by', round(float(want - low), 3))
v = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); y = v[:, 2]
nl = len(me.loops); uv = np.empty(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); li = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', li)
img = next(l.from_node.image for l in mat.node_tree.links if l.from_node.type == 'TEX_IMAGE' and l.to_socket.name in ('Base Color', 'A', 'B', 'Color1', 'Color2') and l.from_socket.name == 'Color')
W, H = img.size; px = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(H, W, 4)[:, :, :3]
c = np.zeros((n, 3), np.float32); k = np.bincount(li, minlength=n).clip(1); pc = px[np.clip((uv[:, 1] * H).astype(int), 0, H - 1), np.clip((uv[:, 0] * W).astype(int), 0, W - 1)]
for q in range(3): c[:, q] = np.bincount(li, pc[:, q], n) / k
if img.colorspace_settings.name != 'sRGB': c = np.where(c < .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - .055)
say('colours seen', c.min(0).round(2), c.max(0).round(2))
# what each point is: the nearest of the colours named for it, where that thing can be; then as its neighbours are
C = R['classes']; cost = np.full((n, len(C)), 9., np.float32)
def lab(rgb):  # (light counts for less than hue: a fold's shade is the same cloth)
    rgb = np.atleast_2d(rgb); L = rgb.mean(1); return np.stack([L * .6, (rgb[:, 0] - rgb[:, 1]) * 1.6, (rgb[:, 1] - rgb[:, 2]) * 1.6], 1)
lc = lab(c)
for i, K in enumerate(C):
    d = np.min([np.linalg.norm(lc - lab(np.array(q) / 255.), axis=1) for q in K['colours']], axis=0); ok = (y > K['lo']) & (y < K['hi'])
    if 'x' in K: ok &= (np.abs(v[:, 0]) >= K['x'][0]) & (np.abs(v[:, 0]) <= K['x'][1])
    if 'not_x' in K: ok &= ~((np.abs(v[:, 0]) >= K['not_x'][0]) & (np.abs(v[:, 0]) <= K['not_x'][1]) & (y > K['not_x'][2]) & (y < K['not_x'][3]))
    cost[:, i] = np.where(ok, d, 9.)
soft = np.exp(-cost * 14); soft /= soft.sum(1, keepdims=True).clip(1e-9); ne = len(me.edges); e = np.empty(ne * 2, np.int32); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); deg = np.bincount(e.ravel(), minlength=n).clip(1); own = soft.copy()
allow = cost < 8.9
for it in range(R.get('smooth', 60)):
    nb = np.stack([(np.bincount(e[:, 0], soft[e[:, 1], i], n) + np.bincount(e[:, 1], soft[e[:, 0], i], n)) / deg for i in range(len(C))], 1); soft = (nb * .85 + own * .15) * allow; soft /= soft.sum(1, keepdims=True).clip(1e-9)
label = soft.argmax(1)
def comps(mask):
    r = np.arange(n); E = e[mask[e[:, 0]] & mask[e[:, 1]]]
    while True:
        lo = np.minimum(r[E[:, 0]], r[E[:, 1]]); q = r.copy(); np.minimum.at(q, E[:, 0], lo); np.minimum.at(q, E[:, 1], lo); q = q[q]
        if (q == r).all(): return r
        r = q
for turn in range(3):  # (a speck of one thing in the middle of another is the other)
    for i in range(len(C)):
        mask = label == i
        if not mask.any(): continue
        r = comps(mask); ids, cnt = np.unique(r[mask], return_counts=True); big = cnt.max(); small = np.isin(r, ids[cnt < big * C[i].get('speck', .08)]) & mask
        if small.any(): s2 = soft.copy(); s2[:, i] = -1; label[small] = s2[small].argmax(1)
# (skin's colour left on an edge of cloth is skin: a collar's and a cuff's rim, taken in from the bare side)
bare = [i for i, K in enumerate(C) if K.get('bare')]
if bare:
    b_ = bare[0]; own_skin = (np.min([np.linalg.norm(lc - lab(np.array(q) / 255.), axis=1) for q in C[b_]['colours']], axis=0) + .02 < np.where(cost[:, [i for i in range(len(C)) if i != b_]] > 8, 9, cost[:, [i for i in range(len(C)) if i != b_]]).min(1)) & (y > .6)
    for it in range(R.get('rim', 14)):
        at = label == b_; nb = np.zeros(n, bool); nb[e[at[e[:, 0]], 1]] = True; nb[e[at[e[:, 1]], 0]] = True; more = nb & ~at & own_skin; label[more] = b_
        if not more.any(): break
    at = label == b_  # and two rows more, where the one runs into the other
    for it in range(R.get('rim_more', 2)): nb = np.zeros(n, bool); nb[e[at[e[:, 0]], 1]] = True; nb[e[at[e[:, 1]], 0]] = True; at |= nb & (y > .6)
    label[at] = b_
for i, K in enumerate(C): q = v[label == i]; say(K['id'], len(q), *(q.min(0).round(3), q.max(0).round(3)) if len(q) else '')
fv = np.empty(len(me.polygons) * 3, np.int32); me.loops.foreach_get('vertex_index', fv) if len(me.loops) == len(fv) else None; fv = fv.reshape(-1, 3)
fl = np.where(label[fv[:, 0]] == label[fv[:, 1]], label[fv[:, 0]], label[fv[:, 2]])
# what nobody can see (the makers build linings and crumbs inside a shirt): a point no straight line leads out from
seen_f = f"{out}/seen.npy"
if os.path.exists(seen_f) and len(np.load(seen_f)) == n: seen = np.load(seen_f)
else:
    skin_ = BVHTree.FromPolygons(v.tolist(), fv.tolist()); nr = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', nr); nr = nr.reshape(-1, 3); rng = np.random.default_rng(3); D = rng.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); seen = np.zeros(n, bool); dirs = [Vector(q) for q in D]
    for j in range(n):
        N_ = Vector(nr[j]); p0 = Vector(v[j]) + N_ * .0008
        if skin_.ray_cast(p0, N_, 2.5)[0] is None: seen[j] = True; continue
        for q in dirs:
            if q.dot(N_) > .12 and skin_.ray_cast(p0, q, 2.5)[0] is None: seen[j] = True; break
    np.save(seen_f, seen)
say('seen from outside', round(float(seen.mean()), 3))
es = seen.astype(np.float32)
for it in range(6): es = es * .5 + .5 * (np.bincount(e[:, 0], es[e[:, 1]], n) + np.bincount(e[:, 1], es[e[:, 0]], n)) / deg
sf = es[fv].mean(1) > R.get('seen', .35); fl = np.where(sf, fl, -1)
# (and what is left hanging by itself: crumbs)
for i in range(len(C)):
    mask = np.zeros(n, bool); mask[fv[fl == i].ravel()] = True
    if not mask.any(): continue
    r = comps(mask); ids, cnt = np.unique(r[mask], return_counts=True); bad = np.isin(r, ids[cnt < cnt.max() * C[i].get('crumb', .02)]) & mask; fl[(fl == i) & bad[fv].any(1)] = -1; say(C[i]['id'], 'pieces', len(ids), 'largest', np.sort(cnt)[::-1][:6], 'faces', int((fl == i).sum()))
# our body, for whose bones each point goes with
for x in list(bpy.data.objects):
    if x != o: bpy.data.objects.remove(x)
b0 = json.load(open(P + 'body0.json')); bp = np.fromfile(P + 'body0.pos', np.float32).reshape(-1, 3); bt = np.fromfile(P + 'body0.tri', np.uint32).reshape(-1, 3).astype(int); bw = np.fromfile(P + 'body0.w', np.float32).reshape(-1, 4, 2); bones = b0['bones']; full = np.zeros((len(bp), len(bones)), np.float32)
for q in range(4): i = bw[:, q, 0].astype(int); ok = i >= 0; full[np.where(ok)[0], i[ok]] += bw[ok, q, 1]
bvh = BVHTree.FromPolygons([Vector((p[0], -p[2], p[1])) for p in bp], bt.tolist()); bz = np.stack([bp[:, 0], -bp[:, 2], bp[:, 1]], 1)
def bary(p, tri):
    A_, B_, C_ = tri; v0, v1, v2 = B_ - A_, C_ - A_, p - A_; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; den = d00 * d11 - d01 * d01
    if abs(den) < 1e-14: return np.array([1., 0, 0])
    q = (d11 * d20 - d01 * d21) / den; w = (d00 * d21 - d01 * d20) / den; r = np.clip([1 - q - w, q, w], 0, 1); return r / r.sum()
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 1; S.render.bake.use_selected_to_active = True; S.render.bake.margin = 16
if S.world is None: S.world = bpy.data.worlds.new('w')
for i, K in enumerate(C):
    if not K.get('keep', True) or (len(a) > 4 and K['id'] not in a[4:]): continue
    hi_ = o.copy(); hi_.hide_render = False; hi_.data = me.copy(); hi_.name = 'hi'; S.collection.objects.link(hi_); bm = bmesh.new(); bm.from_mesh(hi_.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[j] for j in np.where(fl != i)[0]], context='FACES')
    # (the edge it was cut along, eased: a line of teeth is no hem)
    for it in range(12):
        mv = {}
        for q in bm.verts:
            bn = [x.other_vert(q) for x in q.link_edges if x.is_boundary]
            if len(bn) == 2: mv[q] = q.co * .5 + (bn[0].co + bn[1].co) * .25
        for q, co in mv.items(): q.co = co
    bm.to_mesh(hi_.data); bm.free()
    lo_ = hi_.copy(); lo_.data = hi_.data.copy(); lo_.name = 'lo'; S.collection.objects.link(lo_); bpy.ops.object.select_all(action='DESELECT'); lo_.select_set(True); bpy.context.view_layer.objects.active = lo_
    d = lo_.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, K['tris'] / len(lo_.data.polygons)); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    lo_.data.materials.clear(); M = bpy.data.materials.new(K['id']); M.use_nodes = True; lo_.data.materials.append(M);
    while len(lo_.data.uv_layers) > 1: lo_.data.uv_layers.remove(lo_.data.uv_layers[-1])
    for p_ in lo_.data.polygons: p_.use_smooth = True
    try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception as ex: say(ex)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(K.get('angle', 74)), island_margin=.004, area_weight=.4, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    # (its pieces joined until none is a crumb: each small one to the neighbour it shares most edge with; then laid flat again, cut only between them)
    bm = bmesh.new(); bm.from_mesh(lo_.data); ul_ = bm.loops.layers.uv.active; bm.faces.ensure_lookup_table(); isl_ = -np.ones(len(bm.faces), int); cur = 0
    for q in bm.faces:
        if isl_[q.index] >= 0: continue
        st = [q]; isl_[q.index] = cur
        while st:
            x = st.pop()
            for l in x.loops:
                l2 = l.link_loop_radial_next; j = l2.face.index
                if isl_[j] < 0 and (l[ul_].uv - l2.link_loop_next[ul_].uv).length < 1e-5 and (l.link_loop_next[ul_].uv - l2[ul_].uv).length < 1e-5: isl_[j] = cur; st.append(l2.face)
        cur += 1
    E_ = [(x.link_faces[0].index, x.link_faces[1].index, x.calc_length(), x.index) for x in bm.edges if len(x.link_faces) == 2]
    for it in range(200):
        cnt = np.bincount(isl_, minlength=cur); small = (cnt > 0) & (cnt < K.get('piece', 90)); 
        if not small.any(): break
        near = {}
        for f0, f1, ln, _ in E_:
            i0, i1 = isl_[f0], isl_[f1]
            if i0 != i1:
                if small[i0]: near.setdefault(i0, {}); near[i0][i1] = near[i0].get(i1, 0) + ln
                if small[i1]: near.setdefault(i1, {}); near[i1][i0] = near[i1].get(i0, 0) + ln
        if not near: break
        to = np.arange(cur); used_ = set()
        for i0 in sorted(near, key=lambda q: cnt[q]):
            if i0 in used_: continue
            j = max(near[i0], key=near[i0].get)
            if j in used_ and small[j]: continue
            to[i0] = j; used_.add(i0); used_.add(j)
        isl_ = to[isl_]
    bm.edges.ensure_lookup_table()
    for f0, f1, ln, x in E_: bm.edges[x].seam = bool(isl_[f0] != isl_[f1])
    bm.to_mesh(lo_.data); bm.free(); say(K['id'], 'pieces it is laid out in', len(np.unique(isl_)))
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=.004); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.004, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    bm = bmesh.new(); bm.from_mesh(lo_.data); ul_ = bm.loops.layers.uv.active; seenf = set(); isl = 0
    for q in bm.faces:
        if q in seenf: continue
        isl += 1; st = [q]; seenf.add(q)
        while st:
            x = st.pop()
            for l in x.loops:
                l2 = l.link_loop_radial_next
                if l2.face not in seenf and (l[ul_].uv - l2.link_loop_next[ul_].uv).length < 1e-5 and (l.link_loop_next[ul_].uv - l2[ul_].uv).length < 1e-5: seenf.add(l2.face); st.append(l2.face)
    bm.free(); say(K['id'], 'islands on its picture', isl)
    say(K['id'], 'light one', len(lo_.data.polygons), 'triangles')
    def bake(kind, name, linear, **kw):
        im = bpy.data.images.new(name, SIZE, SIZE, float_buffer=False); im.colorspace_settings.name = 'Non-Color' if linear else 'sRGB'; nd = M.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im
        for q in M.node_tree.nodes: q.select = False
        nd.select = True; M.node_tree.nodes.active = nd; bpy.ops.object.select_all(action='DESELECT'); hi_.select_set(True); lo_.select_set(True); bpy.context.view_layer.objects.active = lo_
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.012, max_ray_distance=.03, margin=16, **kw); im.filepath_raw = os.path.abspath(f"{out}/{K['id']}_{name}.png"); im.file_format = 'PNG'; im.save(); M.node_tree.nodes.remove(nd)
    for x in (o,): x.hide_render = True
    # (its colour alone: a metal's is black in a light's picture, so nothing is metal here)
    for q in mat.node_tree.nodes:
        if q.type == 'BSDF_PRINCIPLED':
            for l in [l for l in mat.node_tree.links if l.to_node == q and l.to_socket.name == 'Metallic']: mat.node_tree.links.remove(l)
            q.inputs['Metallic'].default_value = 0
    S.cycles.samples = 4; bake('DIFFUSE', 'colour', False, pass_filter={'COLOR'}); bake('NORMAL', 'normal', True, normal_space='TANGENT'); bake('ROUGHNESS', 'rough', True); S.cycles.samples = 48; bake('AO', 'ao', True); say('pictures')
    # whose bones: those of the skin nearest it, evened out over the cloth
    L = lo_.data; N = len(L.vertices); q = np.empty(N * 3, np.float32); L.vertices.foreach_get('co', q); q = q.reshape(-1, 3); w = np.zeros((N, len(bones)), np.float32); off = np.zeros(N)
    for j in range(N):
        wh, nn, fi, dd = bvh.find_nearest(Vector(q[j])); t = bt[fi]; w[j] = bary(np.array(wh), bz[t]) @ full[t]; off[j] = dd if (Vector(q[j]) - wh).dot(nn) > 0 else -dd
    le = np.empty(len(L.edges) * 2, np.int32); L.edges.foreach_get('vertices', le); le = le.reshape(-1, 2); dg = np.bincount(le.ravel(), minlength=N).clip(1)
    for it in range(K.get('even', 12)): w = w * .5 + .5 * np.stack([(np.bincount(le[:, 0], w[le[:, 1], x], N) + np.bincount(le[:, 1], w[le[:, 0], x], N)) / dg for x in range(len(bones))], 1)
    say('off the skin, cm', (np.percentile(off, [1, 5, 50, 95, 99]) * 100).round(1))
    ul = np.empty(len(L.loops) * 2, np.float32); L.uv_layers[0].data.foreach_get('uv', ul); fi = np.empty(len(L.loops), np.int32); L.loops.foreach_get('vertex_index', fi)
    top = np.argsort(-w, 1)[:, :6]; json.dump({'pos': np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1).round(5).ravel().tolist(), 'tri': fi.tolist(), 'uv': ul.round(6).tolist(), 'w': [[[bones[x], round(float(w[j, x]), 4)] for x in top[j] if w[j, x] > .004] for j in range(N)]}, open(f"{out}/{K['id']}.json", 'w'))
    bpy.data.objects.remove(hi_); bpy.data.objects.remove(lo_)
say('done')
