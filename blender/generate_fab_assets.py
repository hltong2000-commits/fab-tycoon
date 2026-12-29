"""
晶圆纪元：存储代工 (Fab Tycoon) — Blender 4.x 程序化半导体设备建模与 GLB 导出脚本

用法（在装有 Blender 3.6 / 4.x 的本机执行）：
  1. 命令行批量导出全部 7 个 .glb 模型到 public/models/：
     blender --background --python blender/generate_fab_assets.py
  2. 或在 Blender GUI 中打开 Scripting 标签页载入本脚本并点击 Run，
     即可在视口中直接精修材质、倒角、贴图后再手动 File -> Export -> glTF 2.0 (.glb)。

坐标规范（与游戏 Three.js Cleanroom3DCanvas.tsx 严格对齐）：
  - Y 轴朝上（glTF 自动转换 Blender Z-up -> glTF Y-up）
  - 机台底面齐平 Z = 0，居中于 X = 0, Y = 0
  - 单个标准机台占地约 1.6m x 1.8m（浸润式 ArF-i 占地 2.8m x 2.0m）
"""

import math
import os
import bpy


OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "public", "models")
)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, base_color, metallic=0.25, roughness=0.35, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and emission_strength > 0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(name, loc, scale, mat, bevel=0.03):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, loc, radius, depth, mat, vertices=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_load_ports(y_front, count, mat_body, mat_foup, mat_led):
    spacing = 0.38
    start_x = -((count - 1) * spacing) / 2.0
    for i in range(count):
        x = start_x + i * spacing
        add_box(f"LoadPort_{i}", (x, y_front, 0.45), (0.30, 0.32, 0.90), mat_body, bevel=0.02)
        add_box(f"FOUP_Pod_{i}", (x, y_front - 0.04, 1.02), (0.24, 0.24, 0.26), mat_foup, bevel=0.02)
        add_box(f"LP_Led_{i}", (x, y_front - 0.16, 0.82), (0.14, 0.02, 0.03), mat_led, bevel=0.0)


def add_signal_tower(loc_xy, base_z, mat_pole, mat_g, mat_y, mat_r):
    x, y = loc_xy
    add_cyl("TowerPole", (x, y, base_z + 0.18), 0.025, 0.36, mat_pole, 12)
    add_cyl("TowerGreen", (x, y, base_z + 0.40), 0.048, 0.08, mat_g, 16)
    add_cyl("TowerAmber", (x, y, base_z + 0.49), 0.048, 0.08, mat_y, 16)
    add_cyl("TowerRed", (x, y, base_z + 0.58), 0.048, 0.08, mat_r, 16)


def build_shared_mats():
    return {
        "shell_white": make_pbr_mat("CleanShell", (0.86, 0.90, 0.94), metallic=0.18, roughness=0.28),
        "shell_dark": make_pbr_mat("ChassisDark", (0.12, 0.16, 0.22), metallic=0.65, roughness=0.38),
        "steel": make_pbr_mat("BrushedSteel", (0.62, 0.68, 0.74), metallic=0.88, roughness=0.24),
        "accent_blue": make_pbr_mat("AccentBlue", (0.10, 0.55, 0.92), metallic=0.35, roughness=0.30),
        "accent_gold": make_pbr_mat("LithoAmber", (0.95, 0.65, 0.08), metallic=0.25, roughness=0.22, emission=(1.0, 0.62, 0.05), emission_strength=1.2),
        "glass_amber": make_pbr_mat("UVWindow", (0.85, 0.48, 0.04), metallic=0.1, roughness=0.1),
        "foup": make_pbr_mat("FOUP_Shell", (0.18, 0.22, 0.28), metallic=0.3, roughness=0.35),
        "led_green": make_pbr_mat("LedGreen", (0.15, 0.95, 0.42), emission=(0.15, 0.95, 0.42), emission_strength=2.5),
        "led_amber": make_pbr_mat("LedAmber", (0.98, 0.68, 0.10), emission=(0.98, 0.68, 0.10), emission_strength=1.6),
        "led_red": make_pbr_mat("LedRed", (0.95, 0.18, 0.20), emission=(0.95, 0.18, 0.20), emission_strength=1.2),
        "led_cyan": make_pbr_mat("LedCyan", (0.15, 0.85, 1.0), emission=(0.15, 0.85, 1.0), emission_strength=2.2),
    }


def export_glb(filename):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
    )
    print(f"[Exported] {path}")


def build_litho(is_immersion=False):
    clear_scene()
    m = build_shared_mats()
    w = 2.45 if is_immersion else 1.55
    h = 2.35 if is_immersion else 1.95

    # 防微振基座
    add_box("BasePlinth", (0, 0, 0.12), (w, 1.65, 0.24), m["shell_dark"], bevel=0.02)
    # 主曝光机箱体
    add_box("MainEnclosure", (0, 0.12, 0.24 + h / 2), (w * 0.94, 1.32, h), m["shell_white"], bevel=0.05)
    # 顶部品牌色饰带
    add_box("TopTrim", (0, 0.12, 0.24 + h + 0.05), (w * 0.96, 1.36, 0.10), m["accent_blue"], bevel=0.02)
    # 中心光学投影物镜筒（浸润式更大更醒目）
    add_cyl("OpticsColumn", (0, 0.05, 0.24 + h * 0.56), 0.36 if is_immersion else 0.26, h * 0.72, m["steel"], 28)
    # 防紫外黄光视窗
    add_box("AmberViewport", (0, -0.55, 0.24 + h * 0.58), (w * 0.45, 0.05, 0.58), m["glass_amber"], bevel=0.01)
    # 激光发生器后置柜（浸润式双激光/液浸供液单元）
    if is_immersion:
        add_box("ImmersionWaterCabinet", (-w * 0.36, 0.65, 0.95), (0.52, 0.45, 1.65), m["shell_dark"], bevel=0.03)
        add_box("LaserSourceUnit", (w * 0.36, 0.65, 0.95), (0.52, 0.45, 1.65), m["shell_dark"], bevel=0.03)
        add_box("LaserAccent", (0, -0.54, 0.24 + h - 0.12), (w * 0.85, 0.04, 0.06), m["accent_gold"], bevel=0.0)
    # EFEM 前端晶圆盒端口
    add_load_ports(-0.76, 4 if is_immersion else 3, m["shell_white"], m["foup"], m["led_green"])
    add_signal_tower((w * 0.42, -0.45), 0.24 + h + 0.10, m["steel"], m["led_green"], m["led_amber"], m["led_red"])
    export_glb("immersion.glb" if is_immersion else "litho.glb")


def build_cluster_tool(filename, accent_key):
    """AMAT / LAM 经典六角集束多腔体刻蚀/薄膜机台"""
    clear_scene()
    m = build_shared_mats()
    # 基座
    add_box("ClusterBase", (0, 0, 0.10), (1.58, 1.72, 0.20), m["shell_dark"], bevel=0.02)
    # 中央六角真空传输腔 (Transfer Chamber)
    add_cyl("TransferChamber", (0, 0.15, 0.78), 0.44, 0.52, m["steel"], vertices=6)
    add_cyl("TransferLid", (0, 0.15, 1.08), 0.36, 0.10, m[accent_key], vertices=6)
    # 环绕四周 4 个圆柱工艺反应腔 (Process Chambers)
    angles = [math.radians(a) for a in (38, 142, 218, 322)]
    for idx, ang in enumerate(angles):
        cx = math.cos(ang) * 0.54
        cy = 0.15 + math.sin(ang) * 0.52
        add_cyl(f"ChamberBase_{idx}", (cx, cy, 0.52), 0.24, 0.64, m["shell_dark"], 20)
        add_cyl(f"ChamberBody_{idx}", (cx, cy, 1.02), 0.25, 0.38, m["shell_white"], 20)
        add_cyl(f"RFMatch_{idx}", (cx, cy, 1.32), 0.11, 0.24, m["steel"], 16)
    # EFEM 前端大气机械手柜 + 3 个 Load Ports
    add_box("EFEM_Box", (0, -0.58, 0.85), (1.28, 0.38, 1.50), m["shell_white"], bevel=0.03)
    add_box("EFEM_Trim", (0, -0.77, 1.48), (1.20, 0.03, 0.06), m[accent_key], bevel=0.0)
    add_load_ports(-0.84, 3, m["shell_white"], m["foup"], m["led_cyan"])
    add_signal_tower((0.55, -0.55), 1.60, m["steel"], m["led_green"], m["led_amber"], m["led_red"])
    export_glb(filename)


def build_metrology():
    clear_scene()
    m = build_shared_mats()
    add_box("IsoTable", (0, 0, 0.15), (1.42, 1.50, 0.30), m["shell_dark"], bevel=0.02)
    add_box("OpticsHood", (0, 0.10, 0.98), (1.28, 1.15, 1.36), m["shell_white"], bevel=0.05)
    add_cyl("EBeamColumn", (0, 0.12, 1.82), 0.18, 0.55, m["steel"], 24)
    add_box("MonitorScreen", (0.58, -0.56, 1.25), (0.36, 0.05, 0.24), m["led_cyan"], bevel=0.01)
    add_load_ports(-0.68, 2, m["shell_white"], m["foup"], m["led_green"])
    add_signal_tower((-0.52, -0.40), 1.66, m["steel"], m["led_green"], m["led_amber"], m["led_red"])
    export_glb("metro.glb")


def build_wet_cmp():
    clear_scene()
    m = build_shared_mats()
    add_box("WetBase", (0, 0, 0.12), (1.52, 1.70, 0.24), m["shell_dark"], bevel=0.02)
    add_box("MainBench", (0, 0.06, 0.85), (1.44, 1.42, 1.24), m["shell_white"], bevel=0.04)
    # 3 个 CMP 抛光盘 / 湿法槽顶窗
    for i, dy in enumerate((-0.26, 0.12, 0.48)):
        add_cyl(f"PolishingPlaten_{i}", (0, dy, 1.50), 0.24, 0.08, m["steel"], 20)
    # 顶部排风罩与管道
    add_box("ExhaustPlenum", (0, 0.10, 1.78), (1.36, 1.30, 0.28), m["shell_dark"], bevel=0.03)
    add_cyl("ExhaustDuct", (0, 0.45, 2.08), 0.14, 0.36, m["steel"], 16)
    add_load_ports(-0.76, 3, m["shell_white"], m["foup"], m["led_cyan"])
    add_signal_tower((0.58, -0.52), 1.92, m["steel"], m["led_green"], m["led_amber"], m["led_red"])
    export_glb("wet.glb")


def build_foup_oht():
    clear_scene()
    m = build_shared_mats()
    # OHT 悬挂轨道滑车
    add_box("OHT_Bogie", (0, 0, 0.34), (0.34, 0.44, 0.14), m["shell_white"], bevel=0.02)
    add_box("OHT_Band", (0, 0, 0.34), (0.36, 0.18, 0.06), m["accent_blue"], bevel=0.0)
    # 吊装机械爪与 300mm FOUP 晶圆盒
    add_box("OHT_Gripper", (0, 0, 0.20), (0.28, 0.28, 0.12), m["shell_dark"], bevel=0.01)
    add_box("FOUP_Body", (0, 0, 0.0), (0.26, 0.26, 0.26), m["foup"], bevel=0.02)
    add_box("FOUP_Status", (0, -0.135, 0.02), (0.14, 0.02, 0.04), m["led_cyan"], bevel=0.0)
    export_glb("foup_oht.glb")


def main():
    build_litho(is_immersion=False)
    build_litho(is_immersion=True)
    build_cluster_tool("etch.glb", "accent_blue")
    build_cluster_tool("dep.glb", "led_cyan")
    build_metrology()
    build_wet_cmp()
    build_foup_oht()
    print("All 7 semiconductor fab .glb models exported successfully!")


if __name__ == "__main__":
    main()
