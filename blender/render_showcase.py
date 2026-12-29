"""
使用 Blender 4.0 Cycles 引擎离线渲染 12 类半导体晶圆厂 3D 资产陈列图
用法：blender --background blender/fab_master_assets.blend --python blender/render_showcase.py -- /path/to/out.png
"""
import math
import sys
import bpy

out_path = "/tmp/blender_fab_gallery.png"
if "--" in sys.argv:
    idx = sys.argv.index("--")
    if idx + 1 < len(sys.argv):
        out_path = sys.argv[idx + 1]

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 28
scene.cycles.use_denoising = False
scene.render.resolution_x = 1440
scene.render.resolution_y = 810
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = out_path

# 深色工业工作室背景
if not scene.world:
    scene.world = bpy.data.worlds.new("StudioWorld")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.02, 0.035, 0.065, 1.0)
    bg.inputs["Strength"].default_value = 0.7

# 金属磨砂陈列地坪
bpy.ops.mesh.primitive_plane_add(size=80.0, location=(0, 0, -0.005))
floor = bpy.context.active_object
fmat = bpy.data.materials.new("GalleryFloor")
fmat.use_nodes = True
bsdf = fmat.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Base Color"].default_value = (0.035, 0.055, 0.09, 1.0)
bsdf.inputs["Metallic"].default_value = 0.35
bsdf.inputs["Roughness"].default_value = 0.32
floor.data.materials.append(fmat)

# 三点工作室工业灯光（冷白主光 + 琥珀黄光补光 + 轮廓背光）
bpy.ops.object.light_add(type="AREA", location=(-14, -18, 16))
key = bpy.context.active_object
key.data.energy = 14000
key.data.size = 10.0
key.data.color = (0.85, 0.94, 1.0)
key.rotation_euler = (math.radians(48), 0, math.radians(-35))

bpy.ops.object.light_add(type="AREA", location=(15, -12, 12))
fill = bpy.context.active_object
fill.data.energy = 7500
fill.data.size = 8.0
fill.data.color = (1.0, 0.76, 0.42)
fill.rotation_euler = (math.radians(52), 0, math.radians(42))

bpy.ops.object.light_add(type="AREA", location=(0, 18, 14))
rim = bpy.context.active_object
rim.data.energy = 9000
rim.data.size = 14.0
rim.data.color = (0.55, 0.80, 1.0)
rim.rotation_euler = (math.radians(-48), 0, 0)

# 调整相机构图俯瞰全部 12 资产（4 列 × 3 行）
cam = scene.camera
if cam is None:
    bpy.ops.object.camera_add()
    cam = bpy.context.active_object
    scene.camera = cam
cam.location = (0.0, -21.5, 13.5)
cam.rotation_euler = (math.radians(57.5), 0.0, 0.0)
cam.data.lens = 36

bpy.ops.render.render(write_still=True)
print(f"[Cycles Rendered] {out_path}")
