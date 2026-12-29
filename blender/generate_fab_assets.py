"""
晶圆纪元：存储代工 (Fab Tycoon) — Blender 4.0+ 高精度程序化半导体晶圆厂建模与导出脚本

执行方式（命令行无头批处理导出 12 个 .glb + 1 个总览 .blend 源文件）：
  blender --background --python blender/generate_fab_assets.py

输出资产清单：
  public/models/litho.glb         — KrF/ArF 干式光刻机（双层腔体/内窥晶圆台/激光管/EFEM/HMI/信号塔）
  public/models/immersion.glb     — 20nm ArF-i 浸润式双工件台光刻机（Twinscan双卡盘/液浸供水柜/双激光源）
  public/models/etch.glb          — 六角集束四腔刻蚀机（中央传输腔/4反应腔/狭缝阀/RF匹配箱/气柜/EFEM）
  public/models/dep.glb           — 六角集束四腔薄膜沉积机（CVD/ALD反应腔/前驱体钢瓶/加热顶盖/双排风）
  public/models/metro.glb         — 电子束/光学缺陷量测机（空气弹簧隔振大理石台/电子束柱/双屏工作站）
  public/models/wet.glb           — 湿法清洗/CMP抛光机（3旋转抛光盘/机械臂摆头/研磨液管路/顶排风罩）
  public/models/foup_oht.glb      — AMHS 高架天车滑车 + 300mm FOUP 晶圆盒（防撞雷达/抓手/蘑菇头）
  public/models/stocker.glb       — 洁净室自动晶圆盒立库（多层货架/16个FOUP/立体堆垛机/氮气吹扫）
  public/models/power_cub.glb     — 220kV 变电站主变 + 动态飞轮 UPS 动力厂务模块
  public/models/water_cub.glb     — 超纯水 UPW 储罐群 + RO 反渗透膜组 + 管廊阀门
  public/models/gas_cub.glb       — 低温 N2/Ar 大宗特气储罐 + 翅片汽化器 + Local Scrubber 尾气洗涤塔
  public/models/hookup_crate.glb  — 洁净室机台搬入气垫滑橇/防尘包箱 + 二次配 Hook-up 管桩与围栏
  blender/fab_master_assets.blend — 全部 12 资产陈列在一个场景中的可编辑 Blender 源文件！
"""

import math
import os
import bpy


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "public", "models"))
MASTER_BLEND_PATH = os.path.join(SCRIPT_DIR, "fab_master_assets.blend")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth_with_bevel(obj, bevel_width=0.02, segments=2):
    if bevel_width > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel_width
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(30)
    # 平滑着色并保持硬边清晰（兼容 Blender 4.0）
    mesh = obj.data
    if hasattr(mesh, "polygons"):
        for poly in mesh.polygons:
            poly.use_smooth = True
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(35)


def make_pbr_mat(name, base_color, metallic=0.2, roughness=0.35, emission=None, emission_strength=0.0, alpha=1.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    if emission is not None and emission_strength > 0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def build_shared_mats():
    return {
        "shell_white": make_pbr_mat("CleanShell", (0.87, 0.90, 0.94), metallic=0.14, roughness=0.26),
        "shell_cream": make_pbr_mat("CleanPanel", (0.78, 0.82, 0.87), metallic=0.22, roughness=0.32),
        "shell_dark": make_pbr_mat("ChassisDark", (0.10, 0.14, 0.20), metallic=0.62, roughness=0.36),
        "granite": make_pbr_mat("GraniteBed", (0.07, 0.08, 0.10), metallic=0.15, roughness=0.22),
        "concrete": make_pbr_mat("ConcretePad", (0.28, 0.31, 0.35), metallic=0.05, roughness=0.78),
        "steel": make_pbr_mat("BrushedSteel", (0.68, 0.73, 0.78), metallic=0.90, roughness=0.22),
        "titanium": make_pbr_mat("VacuumTitanium", (0.46, 0.52, 0.60), metallic=0.88, roughness=0.28),
        "copper": make_pbr_mat("RF_Copper", (0.82, 0.45, 0.22), metallic=0.92, roughness=0.25),
        "accent_blue": make_pbr_mat("AccentBlue", (0.08, 0.54, 0.92), metallic=0.32, roughness=0.26),
        "accent_teal": make_pbr_mat("AccentTeal", (0.05, 0.70, 0.68), metallic=0.35, roughness=0.26),
        "accent_gold": make_pbr_mat("WaferGold", (0.95, 0.66, 0.10), metallic=0.75, roughness=0.18, emission=(0.95, 0.58, 0.06), emission_strength=0.6),
        "safety_yellow": make_pbr_mat("SafetyYellow", (0.96, 0.72, 0.05), metallic=0.15, roughness=0.38),
        "safety_orange": make_pbr_mat("SafetyOrange", (0.95, 0.42, 0.06), metallic=0.15, roughness=0.35),
        "glass_amber": make_pbr_mat("UVGlassAmber", (0.88, 0.50, 0.04), metallic=0.10, roughness=0.08, alpha=0.42),
        "glass_clear": make_pbr_mat("CleanGlass", (0.65, 0.85, 0.98), metallic=0.12, roughness=0.08, alpha=0.32),
        "foup": make_pbr_mat("FOUP_Shell", (0.16, 0.20, 0.26), metallic=0.28, roughness=0.32),
        "ceramic": make_pbr_mat("HV_Ceramic", (0.48, 0.22, 0.12), metallic=0.10, roughness=0.20),
        "pipe_blue": make_pbr_mat("UPW_PipeBlue", (0.12, 0.48, 0.88), metallic=0.40, roughness=0.30),
        "led_green": make_pbr_mat("LedGreen", (0.15, 0.95, 0.42), emission=(0.15, 0.95, 0.42), emission_strength=2.8),
        "led_amber": make_pbr_mat("LedAmber", (0.98, 0.68, 0.08), emission=(0.98, 0.68, 0.08), emission_strength=2.0),
        "led_red": make_pbr_mat("LedRed", (0.95, 0.18, 0.20), emission=(0.95, 0.18, 0.20), emission_strength=1.5),
        "led_cyan": make_pbr_mat("LedCyan", (0.12, 0.88, 1.00), emission=(0.12, 0.88, 1.00), emission_strength=2.4),
    }


def add_box(name, loc, scale, mat, bevel=0.02, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    set_smooth_with_bevel(obj, bevel_width=bevel, segments=2)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, loc, radius, depth, mat, vertices=24, rot=(0, 0, 0), bevel=0.012, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    set_smooth_with_bevel(obj, bevel_width=bevel, segments=2)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_sphere(name, loc, radius, mat, scale=(1, 1, 1), parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    set_smooth_with_bevel(obj, bevel_width=0.0)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_pipe(name, p1, p2, radius, mat, vertices=14, parent=None):
    dx, dy, dz = p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    if length < 1e-4:
        return None
    mid = ((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2)
    phi = math.atan2(dy, dx)
    theta = math.acos(max(-1.0, min(1.0, dz / length)))
    return add_cyl(name, mid, radius, length, mat, vertices=vertices, rot=(0, theta, phi), bevel=0.0, parent=parent)


def add_foup_pod(prefix, loc, m, scale=1.0, parent=None):
    x, y, z = loc
    add_box(f"{prefix}_Body", (x, y, z + 0.13 * scale), (0.24 * scale, 0.24 * scale, 0.24 * scale), m["foup"], bevel=0.015 * scale, parent=parent)
    add_box(f"{prefix}_Door", (x, y - 0.122 * scale, z + 0.13 * scale), (0.19 * scale, 0.015 * scale, 0.19 * scale), m["shell_cream"], bevel=0.005 * scale, parent=parent)
    # 顶部 OHT 天车抓取蘑菇头法兰 (SEMI E47.1 Top Flange)
    add_cyl(f"{prefix}_FlangeNeck", (x, y, z + 0.265 * scale), 0.032 * scale, 0.03 * scale, m["steel"], 12, bevel=0.0, parent=parent)
    add_box(f"{prefix}_FlangeCap", (x, y, z + 0.285 * scale), (0.095 * scale, 0.095 * scale, 0.018 * scale), m["steel"], bevel=0.004 * scale, parent=parent)
    # 侧把手
    add_box(f"{prefix}_HandleL", (x - 0.128 * scale, y, z + 0.14 * scale), (0.018 * scale, 0.08 * scale, 0.025 * scale), m["steel"], bevel=0.0, parent=parent)
    add_box(f"{prefix}_HandleR", (x + 0.128 * scale, y, z + 0.14 * scale), (0.018 * scale, 0.08 * scale, 0.025 * scale), m["steel"], bevel=0.0, parent=parent)


def add_load_ports(y_front, count, m, led_key="led_green", parent=None):
    spacing = 0.36
    start_x = -((count - 1) * spacing) / 2.0
    for i in range(count):
        x = start_x + i * spacing
        add_box(f"LP_Pedestal_{i}", (x, y_front, 0.44), (0.30, 0.32, 0.88), m["shell_white"], bevel=0.018, parent=parent)
        add_box(f"LP_Table_{i}", (x, y_front - 0.02, 0.90), (0.28, 0.28, 0.04), m["steel"], bevel=0.006, parent=parent)
        add_box(f"LP_Led_{i}", (x, y_front - 0.165, 0.82), (0.16, 0.018, 0.028), m[led_key], bevel=0.0, parent=parent)
        add_foup_pod(f"LP_FOUP_{i}", (x, y_front - 0.03, 0.92), m, scale=0.92, parent=parent)


def add_hmi_arm(loc, m, parent=None):
    x, y, z = loc
    add_cyl("HMI_Post", (x, y, z - 0.22), 0.022, 0.44, m["steel"], 12, bevel=0.0, parent=parent)
    add_box("HMI_Housing", (x + 0.10, y - 0.06, z), (0.34, 0.05, 0.24), m["shell_dark"], bevel=0.01, rot=(math.radians(-12), 0, math.radians(-15)), parent=parent)
    add_box("HMI_Screen", (x + 0.10, y - 0.088, z), (0.29, 0.015, 0.19), m["led_cyan"], bevel=0.0, rot=(math.radians(-12), 0, math.radians(-15)), parent=parent)


def add_signal_tower(loc_xy, base_z, m, parent=None):
    x, y = loc_xy
    add_cyl("TowerPole", (x, y, base_z + 0.16), 0.02, 0.32, m["steel"], 12, bevel=0.0, parent=parent)
    add_cyl("TowerBase", (x, y, base_z + 0.33), 0.052, 0.04, m["shell_dark"], 16, bevel=0.005, parent=parent)
    add_cyl("TowerGreen", (x, y, base_z + 0.39), 0.048, 0.075, m["led_green"], 16, bevel=0.004, parent=parent)
    add_cyl("TowerAmber", (x, y, base_z + 0.475), 0.048, 0.075, m["led_amber"], 16, bevel=0.004, parent=parent)
    add_cyl("TowerRed", (x, y, base_z + 0.56), 0.048, 0.075, m["led_red"], 16, bevel=0.004, parent=parent)
    add_cyl("TowerCap", (x, y, base_z + 0.61), 0.050, 0.025, m["shell_dark"], 16, bevel=0.004, parent=parent)


def add_air_spring_legs(half_x, half_y, m, parent=None):
    for sx in (-half_x, half_x):
        for sy in (-half_y, half_y):
            add_cyl(f"AirFoot_{sx}_{sy}", (sx, sy, 0.09), 0.09, 0.18, m["steel"], 16, bevel=0.008, parent=parent)
            add_cyl(f"AirBellow_{sx}_{sy}", (sx, sy, 0.11), 0.11, 0.07, m["shell_dark"], 16, bevel=0.008, parent=parent)


# ==================== 12 大半导体工厂资产建模函数 ====================

def build_litho(is_immersion=False, parent=None):
    m = build_shared_mats()
    w = 2.48 if is_immersion else 1.56
    h = 2.25 if is_immersion else 1.92

    # 主动隔振空气弹簧支腿 + 花岗岩基座
    add_air_spring_legs(w * 0.43, 0.68, m, parent)
    add_box("GraniteBase", (0, 0, 0.24), (w, 1.62, 0.20), m["granite"], bevel=0.02, parent=parent)

    # 主曝光机箱体（左右立柱 + 后背 + 顶部，中间留出内凹视窗展示晶圆台！）
    add_box("RearChassis", (0, 0.34, 0.34 + h / 2), (w * 0.94, 0.78, h), m["shell_white"], bevel=0.04, parent=parent)
    add_box("SidePillarL", (-w * 0.37, -0.26, 0.34 + h / 2), (w * 0.20, 0.46, h), m["shell_white"], bevel=0.03, parent=parent)
    add_box("SidePillarR", (w * 0.37, -0.26, 0.34 + h / 2), (w * 0.20, 0.46, h), m["shell_white"], bevel=0.03, parent=parent)
    add_box("LowerApron", (0, -0.26, 0.34 + h * 0.22), (w * 0.56, 0.44, h * 0.44), m["shell_cream"], bevel=0.02, parent=parent)
    add_box("UpperHeader", (0, -0.26, 0.34 + h * 0.87), (w * 0.56, 0.44, h * 0.26), m["shell_white"], bevel=0.025, parent=parent)

    # 顶部品牌色饰带 + HEPA ULPA 微环境过滤器顶棚
    add_box("BrandTrim", (0, 0.04, 0.34 + h + 0.05), (w * 0.96, 1.38, 0.10), m["accent_blue"], bevel=0.02, parent=parent)
    add_box("ULPA_Plenum", (0, 0.10, 0.34 + h + 0.20), (w * 0.82, 1.10, 0.20), m["shell_cream"], bevel=0.025, parent=parent)
    add_cyl("ExhaustRiser", (-w * 0.28, 0.42, 0.34 + h + 0.45), 0.11, 0.36, m["steel"], 18, parent=parent)

    # 内部精密投影物镜筒（居中垂下，带散热环）+ 300mm 晶圆卡盘！
    col_r = 0.32 if is_immersion else 0.22
    add_cyl("OpticsBarrel", (0, -0.14, 0.34 + h * 0.68), col_r, h * 0.36, m["steel"], 28, parent=parent)
    add_cyl("LensCollar", (0, -0.14, 0.34 + h * 0.52), col_r * 1.16, 0.08, m["copper"], 28, parent=parent)
    add_box("StageRail", (0, -0.16, 0.34 + h * 0.45), (w * 0.50, 0.34, 0.05), m["titanium"], bevel=0.008, parent=parent)

    if is_immersion:
        # 双工件台（Twinscan 标志性双晶圆卡盘）
        for sx in (-0.34, 0.34):
            add_cyl(f"WaferChuck_{sx}", (sx, -0.16, 0.34 + h * 0.485), 0.18, 0.03, m["steel"], 24, parent=parent)
            add_cyl(f"SiliconWafer_{sx}", (sx, -0.16, 0.34 + h * 0.502), 0.15, 0.008, m["accent_gold"], 24, bevel=0.0, parent=parent)
    else:
        add_cyl("WaferChuck", (0, -0.16, 0.34 + h * 0.485), 0.18, 0.03, m["steel"], 24, parent=parent)
        add_cyl("SiliconWafer", (0, -0.16, 0.34 + h * 0.502), 0.15, 0.008, m["accent_gold"], 24, bevel=0.0, parent=parent)

    # 防紫外琥珀玻璃观察窗
    add_box("UVViewport", (0, -0.475, 0.34 + h * 0.60), (w * 0.54, 0.025, h * 0.34), m["glass_amber"], bevel=0.004, parent=parent)

    # 后置 DUV 激光发生器 & 导光管（浸润式另加液浸超纯水柜与金色激光饰条）
    if is_immersion:
        add_box("ImmersionWaterCab", (-w * 0.34, 0.72, 1.05), (0.62, 0.42, 1.68), m["shell_dark"], bevel=0.025, parent=parent)
        add_box("ArF_LaserCab", (w * 0.34, 0.72, 1.05), (0.62, 0.42, 1.68), m["shell_dark"], bevel=0.025, parent=parent)
        add_pipe("LaserBeamTube", (w * 0.34, 0.68, 1.98), (0.18, 0.12, 1.98), 0.075, m["steel"], 16, parent=parent)
        add_pipe("WaterFeedPipe", (-w * 0.34, 0.68, 1.75), (-0.18, 0.12, 1.75), 0.05, m["pipe_blue"], 14, parent=parent)
        add_box("GoldRibbon", (0, -0.495, 0.34 + h * 0.87), (w * 0.88, 0.025, 0.06), m["accent_gold"], bevel=0.0, parent=parent)
    else:
        add_box("KrF_LaserCab", (0.28, 0.74, 0.85), (0.58, 0.36, 1.28), m["shell_dark"], bevel=0.025, parent=parent)
        add_pipe("BeamPipe", (0.28, 0.68, 1.56), (0.06, 0.18, 1.56), 0.06, m["steel"], 14, parent=parent)

    # EFEM 前端 Load Ports + HMI 操作臂 + 信号塔
    add_load_ports(-0.74, 4 if is_immersion else 3, m, "led_green", parent)
    add_hmi_arm((w * 0.46, -0.58, 1.38), m, parent)
    add_signal_tower((w * 0.40, -0.32), 0.34 + h + 0.10, m, parent)


def build_cluster_tool(is_dep=False, parent=None):
    """AMAT / LAM / 中微 / 拓荆 经典六角集束多腔体刻蚀/薄膜机台"""
    m = build_shared_mats()
    accent_key = "accent_teal" if is_dep else "accent_blue"
    led_key = "led_cyan" if is_dep else "led_green"

    # 机台底框与支撑脚
    add_box("BaseFrame", (0, 0.02, 0.11), (1.62, 1.76, 0.22), m["shell_dark"], bevel=0.02, parent=parent)

    # 中央六角真空传输腔 (Transfer Chamber) + 蓝宝石观察窗
    add_cyl("TransferPedestal", (0, 0.18, 0.45), 0.38, 0.46, m["shell_dark"], vertices=6, parent=parent)
    add_cyl("TransferChamber", (0, 0.18, 0.84), 0.45, 0.36, m["titanium"], vertices=6, parent=parent)
    add_cyl("TransferLid", (0, 0.18, 1.06), 0.38, 0.08, m[accent_key], vertices=6, parent=parent)
    add_cyl("SapphireWindow", (0, 0.18, 1.11), 0.16, 0.03, m["led_cyan"], vertices=18, bevel=0.0, parent=parent)

    # 环绕 4 个反应腔 + 狭缝阀连接颈 + 分子泵 + 顶部 RF 匹配箱 / 前驱体源瓶
    angles = [math.radians(a) for a in (38, 142, 218, 322)]
    for idx, ang in enumerate(angles):
        cx = math.cos(ang) * 0.57
        cy = 0.18 + math.sin(ang) * 0.53
        # 狭缝阀 (Slit Valve) 连接反应腔与中心腔
        add_pipe(f"SlitValve_{idx}", (0, 0.18, 0.84), (cx, cy, 0.84), 0.11, m["steel"], 12, parent=parent)
        # 底部涡轮分子泵 (Turbo Pump)
        add_cyl(f"TurboPump_{idx}", (cx, cy, 0.44), 0.17, 0.44, m["shell_dark"], 18, parent=parent)
        # 工艺腔本体
        ch_h = 0.46 if is_dep else 0.38
        add_cyl(f"ProcessChamber_{idx}", (cx, cy, 0.86), 0.25, ch_h, m["shell_white"], 22, parent=parent)
        add_cyl(f"ChamberFlange_{idx}", (cx, cy, 0.86 + ch_h / 2 + 0.03), 0.27, 0.05, m["steel"], 22, parent=parent)

        if is_dep:
            # 薄膜 CVD/ALD 专属：顶部加热喷淋盖 + 侧挂前驱体钢瓶 (Precursor Ampoule)
            add_cyl(f"Showerhead_{idx}", (cx, cy, 1.24), 0.16, 0.22, m["titanium"], 18, parent=parent)
            px = cx + math.cos(ang) * 0.24
            py = cy + math.sin(ang) * 0.24
            add_cyl(f"PrecursorCan_{idx}", (px, py, 0.72), 0.065, 0.36, m["steel"], 14, parent=parent)
            add_pipe(f"GasLine_{idx}", (px, py, 0.90), (cx, cy, 1.28), 0.02, m["copper"], 10, parent=parent)
        else:
            # 刻蚀 Etch 专属：顶部 RF 射频匹配箱 + 铜质射频波导管
            add_box(f"RFMatchBox_{idx}", (cx, cy, 1.28), (0.24, 0.22, 0.26), m["steel"], bevel=0.015, parent=parent)
            add_cyl(f"RF_Coil_{idx}", (cx, cy, 1.46), 0.055, 0.12, m["copper"], 14, parent=parent)
            add_pipe(f"ExhaustPipe_{idx}", (cx, cy, 0.65), (cx * 0.9, 0.78, 1.55), 0.035, m["titanium"], 10, parent=parent)

    # 双真空过渡腔 (Load Locks) 连接 EFEM 与中央腔
    for sx in (-0.22, 0.22):
        add_box(f"LoadLock_{sx}", (sx, -0.32, 0.84), (0.30, 0.34, 0.38), m["titanium"], bevel=0.018, parent=parent)

    # EFEM 前端大气机械手柜 + 侧气柜 + Load Ports + HMI + 信号塔
    add_box("EFEM_Cabinet", (0, -0.58, 0.92), (1.36, 0.34, 1.56), m["shell_white"], bevel=0.03, parent=parent)
    add_box("EFEM_Window", (0, -0.755, 1.18), (0.92, 0.02, 0.42), m["glass_clear"], bevel=0.0, parent=parent)
    add_box("EFEM_Accent", (0, -0.755, 1.54), (1.28, 0.03, 0.07), m[accent_key], bevel=0.0, parent=parent)
    add_load_ports(-0.84, 3, m, led_key, parent)
    add_hmi_arm((0.68, -0.66, 1.32), m, parent)
    add_signal_tower((0.58, -0.52), 1.70, m, parent)


def build_metrology(parent=None):
    m = build_shared_mats()
    # 4 角高精度空气弹簧隔振桌腿 + 黑色花岗岩防振平台
    add_air_spring_legs(0.60, 0.62, m, parent)
    add_box("GraniteBench", (0, 0.04, 0.28), (1.44, 1.52, 0.20), m["granite"], bevel=0.02, parent=parent)
    # 电磁屏蔽测量仓
    add_box("ShieldHood", (0, 0.14, 1.02), (1.26, 1.10, 1.28), m["shell_white"], bevel=0.05, parent=parent)
    add_box("InspectGlass", (0, -0.415, 1.12), (0.72, 0.025, 0.46), m["glass_clear"], bevel=0.0, parent=parent)
    add_box("AccentStripe", (0, -0.415, 1.52), (1.16, 0.03, 0.06), m["accent_blue"], bevel=0.0, parent=parent)

    # 电子束量测主柱（阶梯式磁透镜线圈 + 离子泵）
    add_cyl("EBeamBase", (0, 0.14, 1.74), 0.24, 0.22, m["titanium"], 24, parent=parent)
    add_cyl("EBeamMid", (0, 0.14, 2.02), 0.17, 0.36, m["steel"], 24, parent=parent)
    add_cyl("MagLensCoil1", (0, 0.14, 1.92), 0.21, 0.07, m["copper"], 24, parent=parent)
    add_cyl("MagLensCoil2", (0, 0.14, 2.10), 0.20, 0.07, m["copper"], 24, parent=parent)
    add_cyl("ElectronGun", (0, 0.14, 2.32), 0.10, 0.26, m["shell_dark"], 20, parent=parent)
    add_box("IonPumpBox", (0.28, 0.24, 1.94), (0.18, 0.16, 0.26), m["shell_dark"], bevel=0.015, parent=parent)

    # 侧装双屏缺陷分析工作站
    add_hmi_arm((0.66, -0.46, 1.26), m, parent)
    add_load_ports(-0.68, 2, m, "led_green", parent)
    add_signal_tower((-0.52, -0.34), 1.66, m, parent)


def build_wet_cmp(parent=None):
    m = build_shared_mats()
    # 耐酸碱防漏底座
    add_box("ChemicalSump", (0, 0.02, 0.12), (1.56, 1.74, 0.24), m["shell_dark"], bevel=0.02, parent=parent)
    add_box("BenchLower", (0, 0.08, 0.64), (1.46, 1.42, 0.80), m["shell_white"], bevel=0.035, parent=parent)

    # 3 个旋转 CMP 抛光盘 + 摆臂研磨头 + 研磨液喷嘴
    for idx, dy in enumerate((-0.34, 0.08, 0.50)):
        add_cyl(f"Platen_{idx}", (-0.18, dy, 1.08), 0.22, 0.08, m["titanium"], 24, parent=parent)
        add_cyl(f"PolishingPad_{idx}", (-0.18, dy, 1.13), 0.20, 0.02, m["accent_blue"], 24, bevel=0.0, parent=parent)
        add_cyl(f"CarrierHead_{idx}", (-0.06, dy, 1.26), 0.11, 0.14, m["steel"], 18, parent=parent)
        add_box(f"SwingArm_{idx}", (0.24, dy, 1.32), (0.62, 0.07, 0.06), m["steel"], bevel=0.008, parent=parent)

    # 透明耐酸观察罩
    add_box("PolyHood", (0, 0.08, 1.36), (1.40, 1.36, 0.64), m["glass_clear"], bevel=0.015, parent=parent)
    # 顶部排风集气罩 + 双不锈钢排风立管
    add_box("ExhaustPlenum", (0, 0.10, 1.82), (1.44, 1.38, 0.28), m["shell_dark"], bevel=0.025, parent=parent)
    add_cyl("ExhaustStackL", (-0.34, 0.42, 2.16), 0.13, 0.44, m["steel"], 18, parent=parent)
    add_cyl("ExhaustStackR", (0.34, 0.42, 2.16), 0.13, 0.44, m["steel"], 18, parent=parent)

    add_load_ports(-0.76, 3, m, "led_cyan", parent)
    add_hmi_arm((0.68, -0.60, 1.30), m, parent)
    add_signal_tower((0.58, -0.46), 1.96, m, parent)


def build_foup_oht(parent=None):
    m = build_shared_mats()
    # 高架 OHT 天车滑车与防撞 LiDAR 护杠
    add_box("OHT_Body", (0, 0, 0.38), (0.36, 0.50, 0.16), m["shell_white"], bevel=0.02, parent=parent)
    add_box("OHT_Stripe", (0, 0, 0.38), (0.38, 0.20, 0.06), m["accent_blue"], bevel=0.0, parent=parent)
    add_box("OHT_LidarFront", (0, -0.26, 0.36), (0.24, 0.04, 0.08), m["shell_dark"], bevel=0.008, parent=parent)
    add_box("OHT_LidarGlow", (0, -0.285, 0.36), (0.16, 0.015, 0.03), m["led_cyan"], bevel=0.0, parent=parent)
    # 吊装机械爪
    add_box("OHT_HoistCarriage", (0, 0, 0.24), (0.28, 0.28, 0.10), m["steel"], bevel=0.01, parent=parent)
    # 300mm FOUP 晶圆盒
    add_foup_pod("OHT_FOUP", (0, 0, -0.06), m, scale=1.0, parent=parent)


def build_stocker(parent=None):
    """洁净室全自动 FOUP 立库 (Automated Stocker)"""
    m = build_shared_mats()
    # 底座与高耸洁净立库外框架
    add_box("StockerBase", (0, 0, 0.14), (2.20, 1.56, 0.28), m["shell_dark"], bevel=0.02, parent=parent)
    add_box("StockerBack", (0, 0.56, 1.98), (2.16, 0.36, 3.40), m["shell_white"], bevel=0.03, parent=parent)
    add_box("StockerWallL", (-0.98, 0, 1.98), (0.20, 1.48, 3.40), m["shell_white"], bevel=0.025, parent=parent)
    add_box("StockerWallR", (0.98, 0, 1.98), (0.20, 1.48, 3.40), m["shell_white"], bevel=0.025, parent=parent)
    add_box("StockerRoof", (0, 0, 3.74), (2.20, 1.54, 0.22), m["shell_cream"], bevel=0.025, parent=parent)
    add_box("StockerBanner", (0, -0.78, 3.74), (1.96, 0.03, 0.10), m["accent_blue"], bevel=0.0, parent=parent)
    add_box("StockerStatusBar", (0, -0.79, 3.55), (1.60, 0.02, 0.05), m["led_cyan"], bevel=0.0, parent=parent)

    # 内部 4 层 × 4 列 FOUP 货架与 16 个晶圆盒 + 堆垛机立柱
    add_cyl("CraneMast", (0, -0.18, 1.98), 0.06, 3.30, m["steel"], 14, parent=parent)
    for row in range(4):
        rz = 0.72 + row * 0.68
        add_box(f"Shelf_{row}", (0, 0.18, rz), (1.76, 0.44, 0.04), m["steel"], bevel=0.0, parent=parent)
        for col in range(4):
            cx = -0.66 + col * 0.44
            add_foup_pod(f"StkFOUP_{row}_{col}", (cx, 0.18, rz + 0.02), m, scale=0.82, parent=parent)

    # 前部透明钢化玻璃观察窗 + 高位 OHT 自动接驳口
    add_box("StockerGlass", (0, -0.72, 1.98), (1.76, 0.03, 3.00), m["glass_clear"], bevel=0.0, parent=parent)
    add_box("OHT_PortShelf", (0, -0.88, 2.55), (0.64, 0.36, 0.08), m["steel"], bevel=0.01, parent=parent)
    add_foup_pod("PortFOUP", (0, -0.88, 2.59), m, scale=0.85, parent=parent)
    add_signal_tower((0.88, -0.62), 3.85, m, parent)


def build_power_cub(parent=None):
    """220kV 变电站主变 + 动态飞轮 UPS 厂务模块"""
    m = build_shared_mats()
    add_box("PowerPad", (0, 0, 0.12), (4.60, 3.10, 0.24), m["concrete"], bevel=0.02, parent=parent)
    add_box("SafetyCurb", (0, -1.52, 0.26), (4.56, 0.08, 0.06), m["safety_yellow"], bevel=0.0, parent=parent)

    # 主变压器油箱 + 散热翅片组 + 3 根高压陶瓷绝缘套管
    add_box("MainTransformer", (-1.15, 0.15, 1.12), (1.75, 1.50, 1.75), m["shell_dark"], bevel=0.04, parent=parent)
    for i in range(6):
        rx = -1.80 + i * 0.26
        add_box(f"RadFin_{i}", (rx, -0.68, 1.12), (0.06, 0.28, 1.40), m["titanium"], bevel=0.005, parent=parent)
    for idx, bx in enumerate((-1.65, -1.15, -0.65)):
        add_cyl(f"HVBushing_{idx}", (bx, 0.15, 2.38), 0.11, 0.78, m["ceramic"], 16, parent=parent)
        add_cyl(f"HVCap_{idx}", (bx, 0.15, 2.80), 0.14, 0.08, m["copper"], 16, parent=parent)
    # 母线桥架
    add_pipe("Busbar", (-1.75, 0.15, 2.82), (-0.55, 0.15, 2.82), 0.04, m["copper"], 12, parent=parent)

    # 右侧：动态飞轮 UPS 储能圆柱 + 高压开关柜
    for idx, fx in enumerate((0.45, 1.15)):
        add_cyl(f"FlywheelUPS_{idx}", (fx, 0.25, 1.12), 0.30, 1.72, m["steel"], 24, parent=parent)
        add_cyl(f"FlywheelBand_{idx}", (fx, 0.25, 1.65), 0.32, 0.10, m["led_amber"], 24, bevel=0.0, parent=parent)
    add_box("SwitchgearCab", (1.85, 0.15, 1.18), (0.72, 1.55, 1.88), m["shell_cream"], bevel=0.025, parent=parent)
    add_box("PowerStatusLed", (1.85, -0.635, 1.80), (0.42, 0.02, 0.08), m["led_green"], bevel=0.0, parent=parent)


def build_water_cub(parent=None):
    """超纯水 UPW 储罐群 + RO 反渗透膜组 + 管廊阀门"""
    m = build_shared_mats()
    add_box("WaterPad", (0, 0, 0.12), (4.60, 3.10, 0.24), m["concrete"], bevel=0.02, parent=parent)
    add_box("WaterCurb", (0, -1.52, 0.26), (4.56, 0.08, 0.06), m["pipe_blue"], bevel=0.0, parent=parent)

    # 3 座高耸不锈钢超纯水罐（圆顶 + 液位计 + 顶联管）
    for idx, tx in enumerate((-1.45, -0.25, 0.95)):
        add_cyl(f"UPW_Tank_{idx}", (tx, 0.28, 1.54), 0.52, 2.55, m["steel"], 28, parent=parent)
        add_sphere(f"UPW_Dome_{idx}", (tx, 0.28, 2.82), 0.52, m["steel"], scale=(1.0, 1.0, 0.42), parent=parent)
        add_cyl(f"UPW_Band_{idx}", (tx, 0.28, 2.15), 0.535, 0.14, m["pipe_blue"], 28, bevel=0.0, parent=parent)
        add_cyl(f"SightGlass_{idx}", (tx, -0.26, 1.50), 0.03, 1.90, m["led_cyan"], 12, bevel=0.0, parent=parent)

    # 顶层互联工艺管廊
    add_pipe("TopHeader", (-1.45, 0.28, 3.10), (0.95, 0.28, 3.10), 0.07, m["pipe_blue"], 14, parent=parent)
    # 前排 RO 反渗透膜压力容器管架（6 根卧式压力膜壳）
    add_box("RO_RackFrame", (0.10, -0.92, 0.72), (3.40, 0.55, 0.96), m["shell_dark"], bevel=0.015, parent=parent)
    for r in range(2):
        for c in range(3):
            rx = -1.00 + c * 1.10
            rz = 0.56 + r * 0.34
            add_cyl(f"RO_Vessel_{r}_{c}", (rx, -0.92, rz), 0.11, 0.96, m["shell_white"], 18, rot=(0, math.pi / 2, 0), parent=parent)
    add_box("UPW_ControlBox", (1.92, -0.45, 1.05), (0.58, 1.25, 1.62), m["shell_white"], bevel=0.025, parent=parent)
    add_box("UPW_HMI", (1.92, -1.08, 1.38), (0.36, 0.02, 0.24), m["led_cyan"], bevel=0.0, parent=parent)


def build_gas_cub(parent=None):
    """低温大宗特气储罐 (N2/Ar) + 翅片汽化器 + Local Scrubber 尾气洗涤塔"""
    m = build_shared_mats()
    add_box("GasPad", (0, 0, 0.12), (4.60, 3.10, 0.24), m["concrete"], bevel=0.02, parent=parent)
    add_box("GasCurb", (0, -1.52, 0.26), (4.56, 0.08, 0.06), m["safety_orange"], bevel=0.0, parent=parent)

    # 2 座白色低温液氮/液氩立式储罐（Cryo Silos）
    for idx, gx in enumerate((-1.55, -0.45)):
        add_cyl(f"CryoSilo_{idx}", (gx, 0.35, 1.88), 0.46, 3.20, m["shell_white"], 28, parent=parent)
        add_sphere(f"CryoCap_{idx}", (gx, 0.35, 3.48), 0.46, m["shell_white"], scale=(1.0, 1.0, 0.48), parent=parent)
        add_cyl(f"CryoStripe_{idx}", (gx, 0.35, 2.75), 0.475, 0.16, m["accent_teal"], 28, bevel=0.0, parent=parent)
    # 铝翅片环境汽化器组（Ambient Vaporizers）
    for i in range(5):
        vx = -1.75 + i * 0.34
        add_box(f"VaporizerFin_{i}", (vx, -0.82, 1.12), (0.14, 0.62, 1.75), m["steel"], bevel=0.01, parent=parent)

    # 右侧：2 座工业级 Local Scrubber 尾气洗涤燃烧塔
    for idx, sx in enumerate((0.88, 1.78)):
        add_box(f"ScrubBase_{idx}", (sx, 0.10, 0.85), (0.72, 1.05, 1.24), m["shell_dark"], bevel=0.025, parent=parent)
        add_cyl(f"ScrubTower_{idx}", (sx, 0.15, 2.15), 0.28, 1.55, m["titanium"], 22, parent=parent)
        add_cyl(f"ScrubStack_{idx}", (sx, 0.15, 3.20), 0.14, 0.68, m["steel"], 18, parent=parent)
        add_cyl(f"EHS_Beacon_{idx}", (sx, -0.43, 1.38), 0.055, 0.10, m["led_green"], 14, bevel=0.0, parent=parent)
    add_pipe("GasFeedBridge", (-0.45, 0.35, 1.45), (0.88, 0.15, 1.45), 0.055, m["safety_yellow"], 12, parent=parent)


def build_hookup_crate(parent=None):
    """洁净室机台搬入防尘木箱/气垫滑橇 + 二次配 Hook-up 水电气管桩与安全围栏"""
    m = build_shared_mats()
    # 气垫搬运底盘 + 防静电真空包装机箱
    add_box("SkidPallet", (0, 0, 0.08), (1.34, 1.42, 0.16), m["steel"], bevel=0.01, parent=parent)
    add_box("WrappedCrate", (0, 0.08, 0.72), (1.14, 1.06, 1.12), m["shell_cream"], bevel=0.025, parent=parent)
    add_box("Strap1", (-0.36, 0.08, 0.72), (0.06, 1.09, 1.15), m["safety_orange"], bevel=0.0, parent=parent)
    add_box("Strap2", (0.36, 0.08, 0.72), (0.06, 1.09, 1.15), m["safety_orange"], bevel=0.0, parent=parent)

    # 后侧二次配 Hook-up 管桩（超纯水管/特气管/排风管从地板穿出）
    add_cyl("HookupWater", (-0.32, -0.58, 0.56), 0.045, 1.12, m["pipe_blue"], 14, parent=parent)
    add_cyl("HookupGas", (0.0, -0.58, 0.62), 0.040, 1.24, m["safety_yellow"], 14, parent=parent)
    add_cyl("HookupPower", (0.32, -0.58, 0.52), 0.045, 1.04, m["safety_orange"], 14, parent=parent)

    # 四角橙色洁净室施工围栏桩与警示带
    corners = [(-0.72, -0.72), (0.72, -0.72), (0.72, 0.72), (-0.72, 0.72)]
    for i, (cx, cy) in enumerate(corners):
        add_cyl(f"Stanchion_{i}", (cx, cy, 0.48), 0.032, 0.96, m["safety_orange"], 12, parent=parent)
    for i in range(4):
        a, b = corners[i], corners[(i + 1) % 4]
        add_pipe(f"Tape_{i}", (a[0], a[1], 0.86), (b[0], b[1], 0.86), 0.015, m["safety_yellow"], 8, parent=parent)


# ==================== 批处理导出 12 GLB + 1 总览 .blend ====================

ASSET_BUILDERS = [
    ("litho.glb", "Litho_Dry_Scanner", lambda p=None: build_litho(False, p)),
    ("immersion.glb", "Immersion_ArFi_Twinscan", lambda p=None: build_litho(True, p)),
    ("etch.glb", "Cluster_Etch_4Chamber", lambda p=None: build_cluster_tool(False, p)),
    ("dep.glb", "Cluster_CVD_ALD_4Chamber", lambda p=None: build_cluster_tool(True, p)),
    ("metro.glb", "EBeam_Metrology_Station", lambda p=None: build_metrology(p)),
    ("wet.glb", "WetClean_CMP_Polisher", lambda p=None: build_wet_cmp(p)),
    ("foup_oht.glb", "AMHS_OHT_FOUP_Carrier", lambda p=None: build_foup_oht(p)),
    ("stocker.glb", "Cleanroom_FOUP_Stocker", lambda p=None: build_stocker(p)),
    ("power_cub.glb", "CUB_220kV_Power_FlywheelUPS", lambda p=None: build_power_cub(p)),
    ("water_cub.glb", "CUB_UPW_TankFarm_RO", lambda p=None: build_water_cub(p)),
    ("gas_cub.glb", "CUB_CryoGas_LocalScrubber", lambda p=None: build_gas_cub(p)),
    ("hookup_crate.glb", "MoveIn_Crate_Hookup", lambda p=None: build_hookup_crate(p)),
]


def export_single_glb(filename, builder_fn):
    clear_scene()
    builder_fn(None)
    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_apply=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[Blender 4.x Exported] {out_path} ({size_kb:.1f} KB)")


def save_master_blend_gallery():
    """将全部 12 个模型陈列在同一个 .blend 文件中，方便在 Blender GUI 中一站式精修"""
    clear_scene()
    cols = 4
    spacing_x = 6.2
    spacing_y = 5.5
    for idx, (_fname, label, builder_fn) in enumerate(ASSET_BUILDERS):
        root = bpy.data.objects.new(label, None)
        bpy.context.scene.collection.objects.link(root)
        r = idx // cols
        c = idx % cols
        root.location = ((c - 1.5) * spacing_x, (1 - r) * spacing_y, 0.0)
        builder_fn(root)

    # 添加工作室灯光与相机方便打开即预览
    bpy.ops.object.light_add(type="SUN", location=(10, -10, 18))
    bpy.context.active_object.data.energy = 3.0
    bpy.ops.object.camera_add(location=(0, -24, 15), rotation=(math.radians(58), 0, 0))
    bpy.context.scene.camera = bpy.context.active_object

    bpy.ops.wm.save_as_mainfile(filepath=MASTER_BLEND_PATH)
    size_kb = os.path.getsize(MASTER_BLEND_PATH) / 1024.0
    print(f"[Blender Master Saved] {MASTER_BLEND_PATH} ({size_kb:.1f} KB)")


def main():
    for filename, _label, builder_fn in ASSET_BUILDERS:
        export_single_glb(filename, builder_fn)
    save_master_blend_gallery()
    print("All 12 Blender 4.x semiconductor fab .glb models + master .blend library exported!")


if __name__ == "__main__":
    main()
