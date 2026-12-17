# Mebel 3D -> Blender (Cycles). Renders the scene exported by the app to an MP4 video.
# Files next to this script: scene.glb (model + camera + animation), job.json (size, quality, light).
# Run:  blender -b --factory-startup -P render.py
# The app writes these files and runs Blender itself; this script can also be run by hand.
import bpy, json, os, math, glob, time
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
job = json.load(open(os.path.join(HERE, 'job.json'), encoding='utf-8'))
info = job.get('info', {})


def log(*a):
    print('MEBEL', *a, flush=True)


def lin(hexc):
    # '#rrggbb' (sRGB) -> linear RGBA for Blender
    h = hexc.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c] + [1.0]


def to_b(v):
    # app (three.js, y up) -> Blender (z up)
    return Vector((v[0], -v[2], v[1]))


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
fps = int(job.get('fps', 30))
sc.render.fps = fps
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'scene.glb'))

# camera and frame range from the imported animation
cam = next((o for o in sc.objects if o.type == 'CAMERA'), None)
if cam is None:
    raise SystemExit('MEBEL ERR no camera in scene.glb')
sc.camera = cam
cam.data.clip_start, cam.data.clip_end = 0.02, 300
keys = [k.co[0] for a in bpy.data.actions for fc in getattr(a, 'fcurves', []) for k in fc.keyframe_points]
if not keys:
    # Blender 4.4+: layered actions keep curves in channelbags
    for a in bpy.data.actions:
        for layer in getattr(a, 'layers', []):
            for strip in layer.strips:
                for bag in getattr(strip, 'channelbags', []):
                    keys += [k.co[0] for fc in bag.fcurves for k in fc.keyframe_points]
f0 = int(round(min(keys))) if keys else 1
f1 = int(round(max(keys))) if keys else f0
sc.frame_start, sc.frame_end = f0, f1
preview = job.get('preview')  # None = whole video, number = one test frame (0..1 of the length)

# ---- render settings ----
r = sc.render
r.resolution_x, r.resolution_y, r.resolution_percentage = int(job['w']), int(job['h']), 100
# keep the loaded scene (geometry, textures, shaders) between frames: only moved objects are updated
r.use_persistent_data = True
draft = bool(job.get('draft'))
samples = int(job.get('samples', 128))
eevee = job.get('engine') == 'eevee'
if eevee:
    # EEVEE: the fast real-time engine (GPU); 'BLENDER_EEVEE_NEXT' in Blender 4.2-4.5
    ids = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    r.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in ids else 'BLENDER_EEVEE'
    ee = sc.eevee
    for k, v in (('taa_render_samples', samples), ('use_raytracing', True), ('ray_tracing_method', 'SCREEN'),
                 ('use_shadows', True), ('shadow_ray_count', 2), ('shadow_step_count', 8), ('use_fast_gi', True),
                 # Blender before 4.2 (legacy EEVEE)
                 ('use_gtao', True), ('use_ssr', True), ('use_soft_shadows', True), ('shadow_cube_size', '2048'),
                 ('shadow_cascade_size', '4096')):
        if hasattr(ee, k):
            try:
                setattr(ee, k, v)
            except Exception:
                pass
else:
    r.engine = 'CYCLES'
cy = sc.cycles
cy.samples = samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.05 if draft else 0.02
cy.use_denoising = True
if hasattr(cy, 'denoising_use_gpu'):
    cy.denoising_use_gpu = True  # OpenImageDenoise on the graphics card (Blender 4.1+)
if draft:
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 6, 2, 2, 4
else:
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 10, 4, 4, 8
cy.caustics_reflective = cy.caustics_refractive = False
sc.view_settings.view_transform = 'AgX'
sc.view_settings.exposure = float(job.get('exposure', 0))


def use_gpu():
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
    except Exception:
        return 'CPU'
    for t in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try:
            prefs.compute_device_type = t
        except Exception:
            continue
        for fn in ('refresh_devices', 'get_devices'):
            if hasattr(prefs, fn):
                try:
                    getattr(prefs, fn)()
                    break
                except Exception:
                    pass
        devs = [d for d in prefs.devices if d.type == t]
        if devs:
            for d in prefs.devices:
                d.use = d.type == t
            cy.device = 'GPU'
            return t + ' ' + ', '.join(d.name for d in devs)
    cy.device = 'CPU'
    return 'CPU'


log('DEVICE', 'EEVEE' if eevee else (use_gpu() if not job.get('cpu') else 'CPU'))

# ---- light ----
light = info.get('light', 'studio')
room = bool(info.get('room'))
world = bpy.data.worlds.new('World')
sc.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
bg = nt.nodes.new('ShaderNodeBackground')
out = nt.nodes.new('ShaderNodeOutputWorld')
env = lin(info.get('bg', '#eef0f3'))
if room:
    sky = [0.75, 0.82, 0.95, 1] if light == 'day' else [0.6, 0.6, 0.62, 1]
    bg.inputs['Color'].default_value = sky
    bg.inputs['Strength'].default_value = 0.03 if light == 'evening' else (0.55 if light == 'day' else 0.45)
else:
    bg.inputs['Color'].default_value = env
    bg.inputs['Strength'].default_value = 0.04 if light == 'evening' else 0.55
# the camera sees the plain background colour (studio look); objects are lit by the light above
seen = nt.nodes.new('ShaderNodeBackground')
seen.inputs['Color'].default_value = env
seen.inputs['Strength'].default_value = 0.08 if light == 'evening' else 1.6  # AgX darkens plain colours; 1.6 keeps the app's light background
lp = nt.nodes.new('ShaderNodeLightPath')
mix = nt.nodes.new('ShaderNodeMixShader')
nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0])
nt.links.new(bg.outputs[0], mix.inputs[1])
nt.links.new(seen.outputs[0], mix.inputs[2])
nt.links.new(mix.outputs[0], out.inputs['Surface'])


def add_light(name, kind, loc, energy, color=(1, 1, 1), size=None, aim=None):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = color
    if size is not None:
        if kind == 'AREA':
            ld.size = size
        elif kind == 'SUN':
            ld.angle = size
        else:
            ld.shadow_soft_size = size
    for k, v in (('use_shadow_jitter', True), ('shadow_jitter_overblur', 10)):
        if hasattr(ld, k):
            setattr(ld, k, v)  # EEVEE: soft shadows like Cycles
    ob = bpy.data.objects.new(name, ld)
    sc.collection.objects.link(ob)
    ob.location = loc
    if aim is not None:
        ob.rotation_mode = 'QUATERNION'
        ob.rotation_quaternion = (Vector(loc) - Vector(aim)).to_track_quat('Z', 'Y')
    return ob


sz = info.get('size') or [1, 2, 0.6]
mid = Vector((0, 0, sz[1] * 0.5))
sun = info.get('sun')
if sun and light != 'evening':
    d = to_b(sun).normalized()
    ob = add_light('Sun', 'SUN', d * 10, 4.5 if light == 'day' else 2.2, (1, 0.95, 0.88) if light == 'day' else (1, 1, 1), math.radians(2 if light == 'day' else 6))
    ob.rotation_mode = 'QUATERNION'
    ob.rotation_quaternion = d.to_track_quat('Z', 'Y')
if not room and light == 'studio':
    # soft box in front-left above and a weak fill from the right: like a photo studio
    span = max(sz) + 1.5
    add_light('Key', 'AREA', (-span * 0.8, span * 1.3, sz[1] * 1.3 + 0.5), 260 * span, size=span, aim=mid)
    add_light('Fill', 'AREA', (span * 1.1, span * 0.9, sz[1] * 0.7), 90 * span, size=span, aim=mid)
for i, l in enumerate(info.get('lamps', [])):
    add_light('Lamp%d' % i, 'POINT', to_b(l['p']), 55 if room else 120, tuple(lin(l['c'])[:3]), size=0.05)
if room and light != 'evening':
    rw, rh, rd = sz[0], sz[1], sz[2]
    add_light('Ceiling', 'AREA', (0, 0, rh - 0.05), 45 * rw * rd if light == 'studio' else 18 * rw * rd, size=max(rw, rd) * 0.6, aim=(0, 0, 0))

# studio floor (the room has its own floor)
if not room:
    me = bpy.data.meshes.new('Floor')
    k = 60
    me.from_pydata([(-k, -k, 0), (k, -k, 0), (k, k, 0), (-k, k, 0)], [], [(0, 1, 2, 3)])
    fl = bpy.data.objects.new('Floor', me)
    sc.collection.objects.link(fl)
    mt = bpy.data.materials.new('Floor')
    mt.use_nodes = True
    bsdf = mt.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = lin(info.get('floor', '#f4f6f9'))
    bsdf.inputs['Roughness'].default_value = 0.9
    fl.data.materials.append(mt)

# ---- output ----
outdir = job.get('outdir') or HERE
os.makedirs(outdir, exist_ok=True)
name = job.get('name', 'video')
total = 1 if preview is not None else f1 - f0 + 1
done = [0]


def on_frame(scene, *a):
    done[0] += 1
    log('FRAME', done[0], total)


bpy.app.handlers.render_post.append(on_frame)
im = r.image_settings
t0 = time.time()
if preview is not None:
    if hasattr(im, 'media_type'):
        im.media_type = 'IMAGE'
    im.file_format = 'PNG'
    sc.frame_set(int(round(f0 + (f1 - f0) * float(preview))))
    path = os.path.join(outdir, name + '_kadr.png')
    r.filepath = path
    bpy.ops.render.render(write_still=True)
else:
    if hasattr(im, 'media_type'):
        im.media_type = 'VIDEO'
    im.file_format = 'FFMPEG'
    r.ffmpeg.format = 'MPEG4'
    r.ffmpeg.codec = 'H264'
    r.ffmpeg.constant_rate_factor = 'HIGH'
    r.ffmpeg.ffmpeg_preset = 'GOOD'
    stem = os.path.join(outdir, '_render_')
    r.filepath = stem
    bpy.ops.render.render(animation=True)
    made = sorted(glob.glob(stem + '*'), key=os.path.getmtime)
    if not made:
        raise SystemExit('MEBEL ERR no video written')
    path = os.path.join(outdir, name + '.mp4')
    if os.path.exists(path):
        os.remove(path)
    os.replace(made[-1], path)
log('DONE', path)
log('TIME', round(time.time() - t0))
