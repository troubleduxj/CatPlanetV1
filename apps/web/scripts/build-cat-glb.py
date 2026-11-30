"""
Blender 5.2+ headless generator for Cat Planet's warm clay / needle-felt
figurine base cat (`apps/web/public/models/cat-base.glb`).

Usage:
  blender --background --python apps/web/scripts/build-cat-glb.py -- \
    --out apps/web/public/models/cat-base.glb \
    --preview C:/path/to/preview.png

Coordinate convention:
  - Blender: +X = cat's left, -Y = cat's front, +Z = up, ground at Z = 0.
  - Exported glTF (Y-up): +X = cat's left, +Z = cat's front, +Y = up, ground at Y = 0.
  - Unit height ~0.90 so it fits CatTurntable and PlanetScene (scale 2.2) seamlessly.
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 == edge0:
        return 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def make_material(name: str, base_color=(0.91, 0.58, 0.35, 1.0), roughness=0.88, use_vc=False):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Roughness"].default_value = roughness
        if use_vc:
            vc = mat.node_tree.nodes.new("ShaderNodeVertexColor")
            vc.layer_name = "Color"
            mix = mat.node_tree.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs[6].default_value = base_color
            mat.node_tree.links.new(vc.outputs["Color"], mix.inputs[7])
            mat.node_tree.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
        else:
            bsdf.inputs["Base Color"].default_value = base_color
    return mat


def set_smooth_shading(obj):
    if obj.type != "MESH":
        return
    mesh = obj.data
    n = len(mesh.polygons)
    if n > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * n)
    mesh.update()


def add_vertex_ao(mesh, ao_fn):
    """Store warm-tinted scalar AO in COLOR_0 (RGB = warm AO, A = 1) for soft figurine depth."""
    if "Color" in mesh.color_attributes:
        attr = mesh.color_attributes["Color"]
    else:
        attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    mesh.color_attributes.active_color = attr
    for i, v in enumerate(mesh.vertices):
        ao = max(0.70, min(1.0, ao_fn(v.co)))
        r = min(1.0, ao + (1.0 - ao) * 0.16)
        g = min(1.0, ao + (1.0 - ao) * 0.05)
        b = ao
        attr.data[i].color = (r, g, b, 1.0)


def assign_uvs(mesh, uv_fn, wrap_u=False):
    """
    Assign UVs per face loop. When wrap_u=True (cylindrical/spherical maps with seam
    at u=0/1), automatically unwrap faces crossing the u=0/1 seam by shifting loops
    with u < 0.5 up by +1.0 so RepeatWrapping interpolates seamlessly with ZERO seam!
    """
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        coords = [uv_fn(loop.vert.co) for loop in face.loops]
        if wrap_u:
            us = [c[0] for c in coords]
            if max(us) - min(us) > 0.5:
                coords = [(u + 1.0 if u < 0.5 else u, v) for (u, v) in coords]
        for loop, (u, v) in zip(face.loops, coords):
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()


# ---------------------------------------------------------------------------
# 1. TorsoPivot + CatBody — Cozy sitting torso that smoothly pitches into
#    a quadruped walking stance when TorsoPivot rotates forward!
# ---------------------------------------------------------------------------

TORSO_PIVOT_Z = 0.210


def build_body(root, mat_body):
    torso_pivot = bpy.data.objects.new("TorsoPivot", None)
    torso_pivot.empty_display_size = 0.12
    torso_pivot.location = (0.0, 0.0, TORSO_PIVOT_Z)
    bpy.context.collection.objects.link(torso_pivot)
    torso_pivot.parent = root

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=20, radius=1.0)

    def body_point(p: Vector, chubby=0.0, fluff=0.0) -> Vector:
        u = (p.z + 1.0) * 0.5
        z = u * 0.455
        if u < 0.09:
            z = smoothstep(0.0, 0.09, u) * 0.022

        arch = math.sin(math.pow(max(0.0, min(1.0, u)), 0.78) * math.pi)
        pear = 1.0 + 0.14 * (1.0 - smoothstep(0.25, 0.85, u))
        shoulder_fill = 0.032 * math.exp(-((u - 0.74) / 0.22) ** 2)
        r = max(0.0, arch * pear * 0.196 + shoulder_fill)

        horiz = math.hypot(p.x, p.y)
        nx = p.x / horiz if horiz > 1e-6 else 0.0
        ny = p.y / horiz if horiz > 1e-6 else 0.0

        rx = r * (1.02 + 0.18 * chubby)
        ry = r * (1.04 + 0.16 * chubby)

        x = nx * rx
        y = ny * ry
        y += -0.024 * smoothstep(0.40, 0.95, u)

        # Cozy tucked haunches on lower back-sides (+Y, ±X)
        haunch_z = math.exp(-((u - 0.28) / 0.19) ** 2)
        haunch_back = smoothstep(-0.15, 0.65, ny)
        haunch_side = 0.40 + 0.60 * (abs(nx) ** 1.15)
        haunch_bump = (0.024 + 0.018 * chubby) * haunch_z * haunch_back * haunch_side
        x += nx * haunch_bump * 1.05
        y += ny * haunch_bump * 0.95

        # Soft round tummy curve in front (-Y)
        belly_z = math.exp(-((u - 0.36) / 0.24) ** 2)
        belly_front = smoothstep(0.10, -0.85, ny)
        y -= (0.016 + 0.024 * chubby) * belly_z * belly_front

        # Soft rounded plush chest ruff for long-haired cats (gentle, never spiky)
        if fluff > 0.0:
            ruff_z = math.exp(-((u - 0.72) / 0.18) ** 2)
            ruff_front = smoothstep(0.15, -0.85, ny)
            ruff_amt = 0.038 * fluff * ruff_z * ruff_front
            y -= ruff_amt * 1.15
            x += nx * ruff_amt * 0.55

        return Vector((x, y, z))

    unit_coords = [v.co.copy() for v in bm.verts]
    for v, uc in zip(bm.verts, unit_coords):
        v.co = body_point(uc, 0.0, 0.0)

    mesh = bpy.data.meshes.new("CatBodyMesh")
    bm.to_mesh(mesh)
    bm.free()

    # Seamless cylindrical frontal-centered UV (front -Y -> u=0.5, back +Y wraps cleanly!)
    def body_uv(co: Vector):
        angle = math.atan2(co.x, -co.y)
        u = (0.5 + angle / (2.0 * math.pi)) % 1.0
        v = max(0.02, min(0.98, co.z / 0.46))
        return (u, v)

    assign_uvs(mesh, body_uv, wrap_u=True)

    def body_ao(co: Vector):
        ao = 1.0
        ao *= 0.82 + 0.18 * smoothstep(0.0, 0.075, co.z)
        ao *= 0.84 + 0.16 * (1.0 - smoothstep(0.35, 0.44, co.z))
        paw_dist = min(
            math.hypot(co.x - 0.092, co.y + 0.175),
            math.hypot(co.x + 0.092, co.y + 0.175),
        )
        if co.z < 0.18:
            ao *= 0.88 + 0.12 * smoothstep(0.02, 0.095, paw_dist)
        return ao

    add_vertex_ao(mesh, body_ao)

    obj = bpy.data.objects.new("CatBody", mesh)
    obj.location = (0.0, 0.0, -TORSO_PIVOT_Z)
    bpy.context.collection.objects.link(obj)
    obj.parent = torso_pivot
    obj.data.materials.append(mat_body)
    set_smooth_shading(obj)

    obj.shape_key_add(name="Basis", from_mix=False)
    sk_chubby = obj.shape_key_add(name="Chubby", from_mix=False)
    sk_fluff = obj.shape_key_add(name="FluffLong", from_mix=False)
    for i, uc in enumerate(unit_coords):
        sk_chubby.data[i].co = body_point(uc, chubby=1.0, fluff=0.0)
        sk_fluff.data[i].co = body_point(uc, chubby=0.0, fluff=1.0)
    sk_chubby.value = 0.0
    sk_fluff.value = 0.0
    obj.active_shape_key_index = 0

    return torso_pivot, obj


# ---------------------------------------------------------------------------
# 2. Articulated 4-Leg Quadruped Limbs (LegPivotFL/FR/BL/BR + Leg* + Paw*)
#    At rest (sitting): identical cute seated front paws + cozy tucked hind paws.
#    When walking: TorsoPivot pitches forward & all 4 legs animate in a true
#    4-beat feline lateral sequence gait with paws planting cleanly on Z = 0!
# ---------------------------------------------------------------------------

def build_four_legs_and_paws(torso_pivot, mat_body, mat_paw):
    # --- Front Legs (FL / FR) ---
    for side, suffix in ((1.0, "FL"), (-1.0, "FR")):
        pivot = bpy.data.objects.new(f"LegPivot{suffix}", None)
        pivot.empty_display_size = 0.045
        # Shoulder joint nestled inside chest: world (side*0.090, -0.118, 0.275)
        pivot.location = (side * 0.090, -0.118, 0.275 - TORSO_PIVOT_Z)
        bpy.context.collection.objects.link(pivot)
        pivot.parent = torso_pivot

        # Plump sculpted front leg extending cleanly from shoulder (0,0,+0.025) down to ankle
        bm_leg = bmesh.new()
        bmesh.ops.create_uvsphere(bm_leg, u_segments=14, v_segments=12, radius=1.0)
        leg_units = [v.co.copy() for v in bm_leg.verts]

        def front_leg_pt(p: Vector, chubby=0.0) -> Vector:
            rx = 0.052 * (1.0 + 0.10 * chubby)
            ry = 0.056 * (1.0 + 0.08 * chubby)
            rz = 0.132
            taper = 1.0 - 0.14 * smoothstep(0.3, -0.9, p.z)
            cx = side * 0.010 * chubby
            cy = -(0.016 + 0.014 * chubby) + (0.5 - p.z) * 0.012
            cz = -0.108
            return Vector((cx + p.x * rx * taper, cy + p.y * ry * taper, cz + p.z * rz))

        for v, uc in zip(bm_leg.verts, leg_units):
            v.co = front_leg_pt(uc, 0.0)

        leg_mesh = bpy.data.meshes.new(f"Leg{suffix}Mesh")
        bm_leg.to_mesh(leg_mesh)
        bm_leg.free()
        assign_uvs(leg_mesh, lambda co: (0.5 + (co.x + side * 0.090) * 1.4, max(0.05, min(0.95, (co.z + 0.275) / 0.45))))
        add_vertex_ao(leg_mesh, lambda co: 0.86 + 0.14 * smoothstep(-0.23, -0.04, co.z))

        leg_obj = bpy.data.objects.new(f"Leg{suffix}", leg_mesh)
        bpy.context.collection.objects.link(leg_obj)
        leg_obj.parent = pivot
        leg_obj.data.materials.append(mat_body)
        set_smooth_shading(leg_obj)

        leg_obj.shape_key_add(name="Basis", from_mix=False)
        sk_lc = leg_obj.shape_key_add(name="Chubby", from_mix=False)
        for i, uc in enumerate(leg_units):
            sk_lc.data[i].co = front_leg_pt(uc, chubby=1.0)
        sk_lc.value = 0.0
        leg_obj.active_shape_key_index = 0

        # Plump white-socked front mitten paw resting cleanly at local z = -0.275 (world Z = 0.0!)
        bm_paw = bmesh.new()
        bmesh.ops.create_uvsphere(bm_paw, u_segments=16, v_segments=12, radius=1.0)
        paw_units = [v.co.copy() for v in bm_paw.verts]

        def front_paw_pt(p: Vector, chubby=0.0) -> Vector:
            rx = 0.055 * (1.0 + 0.09 * chubby)
            ry = 0.072 * (1.0 + 0.08 * chubby)
            rz = 0.046
            x = p.x * rx
            y = p.y * ry
            z = p.z * rz
            if z < -0.020:
                z = -0.020 + (z + 0.020) * 0.35
            if p.y < -0.45 and abs(p.z) < 0.55:
                y -= math.cos(p.x * math.pi * 2.4) * 0.0030 * smoothstep(-0.45, -0.9, p.y)
            ang = side * 0.08
            rx_r = x * math.cos(ang) - y * math.sin(ang)
            ry_r = x * math.sin(ang) + y * math.cos(ang)
            cx = side * 0.010 * chubby
            cy = -(0.044 + 0.014 * chubby)
            cz = -0.233
            return Vector((cx + rx_r, cy + ry_r, max(-0.275, cz + z)))

        for v, uc in zip(bm_paw.verts, paw_units):
            v.co = front_paw_pt(uc, 0.0)

        paw_mesh = bpy.data.meshes.new(f"Paw{suffix}Mesh")
        bm_paw.to_mesh(paw_mesh)
        bm_paw.free()
        assign_uvs(paw_mesh, lambda co: (0.5 + co.x * 2.0, max(0.05, min(0.95, 0.5 - co.y * 1.5))))
        add_vertex_ao(paw_mesh, lambda co: 0.82 + 0.18 * smoothstep(-0.275, -0.225, co.z))

        paw_obj = bpy.data.objects.new(f"Paw{suffix}", paw_mesh)
        bpy.context.collection.objects.link(paw_obj)
        paw_obj.parent = pivot
        paw_obj.data.materials.append(mat_paw)
        set_smooth_shading(paw_obj)

        paw_obj.shape_key_add(name="Basis", from_mix=False)
        sk_pc = paw_obj.shape_key_add(name="Chubby", from_mix=False)
        for i, uc in enumerate(paw_units):
            sk_pc.data[i].co = front_paw_pt(uc, chubby=1.0)
        sk_pc.value = 0.0
        paw_obj.active_shape_key_index = 0

    # --- Hind Legs (BL / BR) ---
    for side, suffix in ((1.0, "BL"), (-1.0, "BR")):
        pivot = bpy.data.objects.new(f"LegPivot{suffix}", None)
        pivot.empty_display_size = 0.045
        # Hip joint nestled cleanly inside lower rear haunch: world (side*0.098, +0.052, 0.112)
        pivot.location = (side * 0.098, 0.052, 0.112 - TORSO_PIVOT_Z)
        # Rest sitting pose: neatly tucked inside haunches so sitting silhouette stays pure figurine
        pivot.rotation_euler = Euler((-1.34, 0.0, side * 0.24), "XYZ")
        pivot.scale = (0.76, 0.76, 0.62)
        bpy.context.collection.objects.link(pivot)
        pivot.parent = torso_pivot

        # Plump feline hind thigh + sleek lower leg (local z: +0.03 down to -0.235)
        bm_leg = bmesh.new()
        bmesh.ops.create_uvsphere(bm_leg, u_segments=14, v_segments=12, radius=1.0)
        leg_units = [v.co.copy() for v in bm_leg.verts]

        def hind_leg_pt(p: Vector, chubby=0.0) -> Vector:
            thigh = 1.0 + 0.26 * smoothstep(-0.2, 0.8, p.z)
            rx = 0.050 * thigh * (1.0 + 0.09 * chubby)
            ry = 0.058 * thigh * (1.0 + 0.09 * chubby)
            rz = 0.132
            hock_y = 0.020 * math.exp(-((p.z + 0.25) / 0.45) ** 2)
            cx = side * 0.010 * chubby
            cy = hock_y
            cz = -0.106
            return Vector((cx + p.x * rx, cy + p.y * ry, cz + p.z * rz))

        for v, uc in zip(bm_leg.verts, leg_units):
            v.co = hind_leg_pt(uc, 0.0)

        leg_mesh = bpy.data.meshes.new(f"Leg{suffix}Mesh")
        bm_leg.to_mesh(leg_mesh)
        bm_leg.free()
        assign_uvs(leg_mesh, lambda co: (0.5 + (co.x + side * 0.098) * 1.4, max(0.05, min(0.95, (co.z + 0.275) / 0.45))))
        add_vertex_ao(leg_mesh, lambda co: 0.85 + 0.15 * smoothstep(-0.23, -0.02, co.z))

        leg_obj = bpy.data.objects.new(f"Leg{suffix}", leg_mesh)
        bpy.context.collection.objects.link(leg_obj)
        leg_obj.parent = pivot
        leg_obj.data.materials.append(mat_body)
        set_smooth_shading(leg_obj)

        leg_obj.shape_key_add(name="Basis", from_mix=False)
        sk_lc = leg_obj.shape_key_add(name="Chubby", from_mix=False)
        for i, uc in enumerate(leg_units):
            sk_lc.data[i].co = hind_leg_pt(uc, chubby=1.0)
        sk_lc.value = 0.0
        leg_obj.active_shape_key_index = 0

        # Cute white-socked hind paw at bottom (z = -0.272)
        bm_paw = bmesh.new()
        bmesh.ops.create_uvsphere(bm_paw, u_segments=14, v_segments=10, radius=1.0)
        paw_units = [v.co.copy() for v in bm_paw.verts]

        def hind_paw_pt(p: Vector, chubby=0.0) -> Vector:
            rx = 0.050 * (1.0 + 0.08 * chubby)
            ry = 0.068 * (1.0 + 0.08 * chubby)
            rz = 0.044
            x = p.x * rx
            y = p.y * ry
            z = p.z * rz
            if z < -0.018:
                z = -0.018 + (z + 0.018) * 0.35
            cx = side * 0.010 * chubby
            cy = -0.022
            cz = -0.232
            return Vector((cx + x, cy + y, max(-0.272, cz + z)))

        for v, uc in zip(bm_paw.verts, paw_units):
            v.co = hind_paw_pt(uc, 0.0)

        paw_mesh = bpy.data.meshes.new(f"Paw{suffix}Mesh")
        bm_paw.to_mesh(paw_mesh)
        bm_paw.free()
        assign_uvs(paw_mesh, lambda co: (0.5 + co.x * 2.0, max(0.05, min(0.95, 0.5 - co.y * 1.5))))
        add_vertex_ao(paw_mesh, lambda co: 0.82 + 0.18 * smoothstep(-0.272, -0.225, co.z))

        paw_obj = bpy.data.objects.new(f"Paw{suffix}", paw_mesh)
        bpy.context.collection.objects.link(paw_obj)
        paw_obj.parent = pivot
        paw_obj.data.materials.append(mat_paw)
        set_smooth_shading(paw_obj)

        paw_obj.shape_key_add(name="Basis", from_mix=False)
        sk_pc = paw_obj.shape_key_add(name="Chubby", from_mix=False)
        for i, uc in enumerate(paw_units):
            sk_pc.data[i].co = hind_paw_pt(uc, chubby=1.0)
        sk_pc.value = 0.0
        paw_obj.active_shape_key_index = 0


# ---------------------------------------------------------------------------
# 3. CatHead — Cute soft squircle-bun head with smooth rounded FluffLong
#    (NEVER sharp bell/triangle!), soft eye dimples, and clean seamless UV
# ---------------------------------------------------------------------------

def head_surface_point(p: Vector, chubby=0.0, fluff=0.0) -> Vector:
    exp = 0.87
    sx = math.copysign(abs(p.x) ** exp, p.x)
    sy = math.copysign(abs(p.y) ** exp, p.y)
    sz = math.copysign(abs(p.z) ** exp, p.z)

    # Gentle bun fullness at cheeks (soft rounded oval, not triangular!)
    cheek_wide = 1.0 + 0.09 * smoothstep(0.35, -0.45, p.z)
    rx = 0.264 * cheek_wide * (1.0 + 0.075 * chubby + 0.055 * fluff)
    ry = 0.232 * (1.0 + 0.05 * chubby + 0.03 * fluff)
    rz = 0.226 * (1.0 + 0.03 * fluff)

    x = sx * rx
    y = sy * ry
    z = sz * rz

    # Soft rounded cheek puff (subtle & cozy — never flares out into a sharp wing!)
    cheek_mask = (
        math.exp(-((abs(p.x) - 0.84) / 0.34) ** 2)
        * math.exp(-((p.z + 0.16) / 0.38) ** 2)
        * smoothstep(0.35, -0.35, p.y)
    )
    x += math.copysign((0.014 + 0.016 * chubby + 0.016 * fluff) * cheek_mask, p.x)

    # Gentle rounded muzzle pillow + twin `:3` whisker pads
    if p.y < -0.3:
        front_w = smoothstep(-0.3, -0.92, p.y)
        muzzle_w = math.exp(-((p.x / 0.40) ** 2 + ((p.z + 0.25) / 0.26) ** 2))
        y -= 0.020 * muzzle_w * front_w

        for side in (-1.0, 1.0):
            pad_w = math.exp(-(((p.x - side * 0.15) / 0.15) ** 2 + ((p.z + 0.27) / 0.14) ** 2))
            y -= 0.010 * pad_w * front_w

        # Gentle shallow eye sockets aligned with kawaii closer-set eyes (±0.088, z=0.018)
        for side in (-1.0, 1.0):
            eye_d2 = ((p.x - side * 0.33) / 0.17) ** 2 + ((p.z - 0.08) / 0.16) ** 2
            eye_dimple = math.exp(-eye_d2)
            y += 0.016 * eye_dimple * front_w

    if p.z < -0.65:
        z += 0.014 * smoothstep(-0.65, -1.0, p.z)

    return Vector((x, y, z))


def build_head(parent, mat_head):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=30, v_segments=22, radius=1.0)

    unit_coords = [v.co.copy() for v in bm.verts]
    for v, uc in zip(bm.verts, unit_coords):
        v.co = head_surface_point(uc, 0.0, 0.0)

    mesh = bpy.data.meshes.new("CatHeadMesh")
    bm.to_mesh(mesh)
    bm.free()

    # Seamless frontal-centered spherical UV (front -Y -> u=0.5, back +Y wraps with ZERO seam!)
    def head_uv(co: Vector):
        n = co.normalized()
        az = math.atan2(n.x, -n.y)
        el = math.asin(max(-1.0, min(1.0, n.z)))
        u = (0.5 + az / (2.0 * math.pi)) % 1.0
        v = 0.5 + el / math.pi
        return (u, v)

    assign_uvs(mesh, head_uv, wrap_u=True)

    def head_ao(co: Vector):
        ao = 1.0
        ao *= 0.85 + 0.15 * smoothstep(-0.22, -0.08, co.z)
        if co.y < -0.12:
            d_eye = min(
                math.hypot(co.x - 0.088, co.z - 0.018),
                math.hypot(co.x + 0.088, co.z - 0.018),
            )
            ao *= 0.91 + 0.09 * smoothstep(0.01, 0.068, d_eye)
        return ao

    add_vertex_ao(mesh, head_ao)

    head_pivot = bpy.data.objects.new("HeadPivot", None)
    head_pivot.empty_display_size = 0.1
    head_pivot.location = (0.0, -0.040, 0.565 - TORSO_PIVOT_Z)
    bpy.context.collection.objects.link(head_pivot)
    head_pivot.parent = parent

    obj = bpy.data.objects.new("CatHead", mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = head_pivot
    obj.data.materials.append(mat_head)
    set_smooth_shading(obj)

    obj.shape_key_add(name="Basis", from_mix=False)
    sk_chubby = obj.shape_key_add(name="Chubby", from_mix=False)
    sk_fluff = obj.shape_key_add(name="FluffLong", from_mix=False)
    for i, uc in enumerate(unit_coords):
        sk_chubby.data[i].co = head_surface_point(uc, chubby=1.0, fluff=0.0)
        sk_fluff.data[i].co = head_surface_point(uc, chubby=0.0, fluff=1.0)
    sk_chubby.value = 0.0
    sk_fluff.value = 0.0
    obj.active_shape_key_index = 0

    return head_pivot, obj


# ---------------------------------------------------------------------------
# 4. Ears — Plump rounded cat ears + crisp separate inner ear cup
# ---------------------------------------------------------------------------

def build_ear(head_pivot, side: float, mat_outer, mat_inner):
    name_suffix = "L" if side > 0 else "R"

    ear_pivot = bpy.data.objects.new(f"EarPivot{name_suffix}", None)
    ear_pivot.empty_display_size = 0.06
    ear_pivot.location = (side * 0.162, 0.004, 0.172)
    ear_pivot.rotation_euler = Euler((0.08, side * 0.36, -side * 0.15), "XYZ")
    bpy.context.collection.objects.link(ear_pivot)
    ear_pivot.parent = head_pivot

    def ear_point(p: Vector, style="pointed", is_inner=False) -> Vector:
        u = (p.z + 1.0) * 0.5

        if style == "rounded":
            h = 0.145
            taper = (1.0 - 0.38 * (u ** 1.6)) * math.sin(max(0.06, min(0.98, u)) * math.pi * 0.82 + 0.18)
            width = 0.086 * taper
            depth = 0.056 * (1.0 - 0.32 * u)
        else:
            h = 0.195
            taper = 1.0 - 0.68 * (u ** 1.18)
            width = 0.092 * taper
            depth = 0.060 * (1.0 - 0.48 * u)

        if is_inner:
            width *= 0.62
            depth *= 0.38
            h *= 0.68

        x = p.x * width
        y = p.y * depth
        z = u * h - (0.015 if is_inner else 0.032)

        if is_inner:
            y -= 0.022 * (1.0 - 0.45 * u)
            z += 0.026
        else:
            if p.y < 0.0:
                cup = smoothstep(0.08, 0.32, u) * (1.0 - smoothstep(0.68, 0.94, u))
                center_x = math.exp(-((p.x / 0.62) ** 2))
                y += 0.026 * cup * center_x * (-p.y)

        y += 0.016 * (u ** 1.7)

        if style == "folded":
            fold_t = smoothstep(0.30, 0.95, u)
            angle = fold_t * 1.48
            pivot_z = 0.062
            dz = z - pivot_z
            dy = y
            ny = dy * math.cos(angle) - dz * math.sin(angle)
            nz = dy * math.sin(angle) + dz * math.cos(angle)
            y = ny - 0.016 * fold_t
            z = pivot_z + nz

        return Vector((x, y, z))

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=14, radius=1.0)
    outer_units = [v.co.copy() for v in bm.verts]
    for v, uc in zip(bm.verts, outer_units):
        v.co = ear_point(uc, "pointed", is_inner=False)

    mesh = bpy.data.meshes.new(f"CatEar{name_suffix}Mesh")
    bm.to_mesh(mesh)
    bm.free()
    assign_uvs(mesh, lambda co: (0.5 + co.x * 4.5, max(0.05, min(0.95, (co.z + 0.04) / 0.22))))
    add_vertex_ao(mesh, lambda co: 0.82 + 0.18 * smoothstep(-0.02, 0.03, co.y) if co.y < 0.005 else 1.0)

    obj = bpy.data.objects.new(f"Ear{name_suffix}", mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = ear_pivot
    obj.data.materials.append(mat_outer)
    set_smooth_shading(obj)

    obj.shape_key_add(name="Basis", from_mix=False)
    sk_round = obj.shape_key_add(name="EarRounded", from_mix=False)
    sk_fold = obj.shape_key_add(name="EarFolded", from_mix=False)
    for i, uc in enumerate(outer_units):
        sk_round.data[i].co = ear_point(uc, "rounded", is_inner=False)
        sk_fold.data[i].co = ear_point(uc, "folded", is_inner=False)
    sk_round.value = 0.0
    sk_fold.value = 0.0
    obj.active_shape_key_index = 0

    bm_in = bmesh.new()
    bmesh.ops.create_uvsphere(bm_in, u_segments=14, v_segments=10, radius=1.0)
    inner_units = [v.co.copy() for v in bm_in.verts]
    for v, uc in zip(bm_in.verts, inner_units):
        v.co = ear_point(uc, "pointed", is_inner=True)

    mesh_in = bpy.data.meshes.new(f"CatEarInner{name_suffix}Mesh")
    bm_in.to_mesh(mesh_in)
    bm_in.free()
    assign_uvs(mesh_in, lambda co: (0.5 + co.x * 6.0, max(0.05, min(0.95, co.z / 0.16))))
    add_vertex_ao(mesh_in, lambda co: 0.85 + 0.15 * smoothstep(0.01, 0.10, co.z))

    obj_in = bpy.data.objects.new(f"EarInner{name_suffix}", mesh_in)
    bpy.context.collection.objects.link(obj_in)
    obj_in.parent = ear_pivot
    obj_in.data.materials.append(mat_inner)
    set_smooth_shading(obj_in)

    obj_in.shape_key_add(name="Basis", from_mix=False)
    sk_in_round = obj_in.shape_key_add(name="EarRounded", from_mix=False)
    sk_in_fold = obj_in.shape_key_add(name="EarFolded", from_mix=False)
    for i, uc in enumerate(inner_units):
        sk_in_round.data[i].co = ear_point(uc, "rounded", is_inner=True)
        sk_in_fold.data[i].co = ear_point(uc, "folded", is_inner=True)
    sk_in_round.value = 0.0
    sk_in_fold.value = 0.0
    obj_in.active_shape_key_index = 0

    return ear_pivot, obj


# ---------------------------------------------------------------------------
# 5. Kawaii Golden-Triangle Face: Bigger Jewel Eyes, Cute Nose, True Happy
#    `ω` Smile (proud on surface!), and Always-Visible Whiskers
# ---------------------------------------------------------------------------

def build_face_features(head_pivot, mat_eye_l, mat_eye_r, mat_nose, mat_mouth):
    # Eyes — slightly larger & closer together for irresistible Pop Mart kawaii triangle!
    for side, suffix, mat in ((1.0, "L", mat_eye_l), (-1.0, "R", mat_eye_r)):
        eye_pivot = bpy.data.objects.new(f"EyePivot{suffix}", None)
        eye_pivot.empty_display_size = 0.03
        eye_pivot.location = (side * 0.088, -0.218, 0.018)
        eye_pivot.rotation_euler = Euler((0.0, 0.0, side * 0.18), "XYZ")
        bpy.context.collection.objects.link(eye_pivot)
        eye_pivot.parent = head_pivot

        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=1.0)
        for v in bm.verts:
            v.co.x *= 0.052
            v.co.y *= 0.026
            v.co.z *= 0.055
        mesh = bpy.data.meshes.new(f"Eye{suffix}Mesh")
        bm.to_mesh(mesh)
        bm.free()

        assign_uvs(
            mesh,
            lambda co: (
                max(0.0, min(1.0, 0.5 + co.x / 0.104)),
                max(0.0, min(1.0, 0.5 + co.z / 0.110)),
            ),
        )

        eye_obj = bpy.data.objects.new(f"Eye{suffix}", mesh)
        bpy.context.collection.objects.link(eye_obj)
        eye_obj.parent = eye_pivot
        eye_obj.data.materials.append(mat)
        set_smooth_shading(eye_obj)

    # Nose — cute plump inverted-triangle pink nose sitting warmly between eyes & smile
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=1.0)
    for v in bm.verts:
        w = 1.0 + 0.30 * v.co.z
        v.co.x *= 0.027 * w
        v.co.y *= 0.018
        v.co.z *= 0.019
    nose_mesh = bpy.data.meshes.new("CatNoseMesh")
    bm.to_mesh(nose_mesh)
    bm.free()
    nose_obj = bpy.data.objects.new("CatNose", nose_mesh)
    nose_obj.location = (0.0, -0.246, -0.028)
    bpy.context.collection.objects.link(nose_obj)
    nose_obj.parent = head_pivot
    nose_obj.data.materials.append(mat_nose)
    set_smooth_shading(nose_obj)

    # True Happy `:3` / `ω` Smiling Cat Mouth!
    # Every point is explicitly positioned slightly proud of the muzzle surface (never buried!)
    # with genuinely upturned outer smile tips (`╰─╮╭─╯` -> `ω`)!
    curve_data = bpy.data.curves.new("CatMouthCurve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.0046
    curve_data.bevel_resolution = 3
    curve_data.resolution_u = 10

    def muzzle_y_for(x: float, z: float) -> float:
        # Approximate front muzzle surface Y and add -0.008 proud offset
        # (ensures even at Chubby/FluffLong=1.0 the entire ω smile stays cleanly visible!)
        t_x = x / 0.255
        t_z = z / 0.220
        r2 = min(0.85, t_x * t_x + t_z * t_z)
        base_y = -0.240 * math.sqrt(max(0.05, 1.0 - r2))
        muzzle_extra = 0.022 * math.exp(-((x / 0.11) ** 2 + ((z + 0.055) / 0.065) ** 2))
        return base_y - muzzle_extra - 0.007

    # Left smile arc (outer tip UP -> happy round bottom dip -> center philtrum peak)
    left_pts = [
        (-0.044, -0.052),  # cheerful upturned outer corner!
        (-0.034, -0.064),  # bottom of smile U-loop
        (-0.018, -0.065),  # bottom inner of U-loop
        (-0.006, -0.056),  # rising to center
        (0.000, -0.048),   # center philtrum join
    ]
    right_pts = [
        (0.000, -0.048),
        (0.006, -0.056),
        (0.018, -0.065),
        (0.034, -0.064),
        (0.044, -0.052),   # cheerful upturned outer corner!
    ]

    for seg_pts in (left_pts, right_pts):
        sp = curve_data.splines.new("NURBS")
        sp.points.add(len(seg_pts) - 1)
        for i, (px, pz) in enumerate(seg_pts):
            sp.points[i].co = (px, muzzle_y_for(px, pz), pz, 1.0)
        sp.use_endpoint_u = True

    # Tiny vertical philtrum stem connecting nose bottom to center of `ω`
    phil = curve_data.splines.new("POLY")
    phil.points.add(1)
    phil.points[0].co = (0.0, muzzle_y_for(0.0, -0.036) + 0.002, -0.036, 1.0)
    phil.points[1].co = (0.0, muzzle_y_for(0.0, -0.049), -0.049, 1.0)

    mouth_tmp = bpy.data.objects.new("CatMouth", curve_data)
    bpy.context.collection.objects.link(mouth_tmp)
    bpy.context.view_layer.objects.active = mouth_tmp
    mouth_tmp.select_set(True)
    bpy.ops.object.convert(target="MESH")
    mouth_obj = bpy.context.active_object
    mouth_obj.select_set(False)
    mouth_obj.parent = head_pivot
    mouth_obj.data.materials.append(mat_mouth)
    set_smooth_shading(mouth_obj)

    # Whiskers — positioned cleanly proud of cheeks even at Chubby/FluffLong=1.0!
    w_curve = bpy.data.curves.new("CatWhiskersCurve", type="CURVE")
    w_curve.dimensions = "3D"
    w_curve.bevel_depth = 0.0028
    w_curve.bevel_resolution = 2
    w_curve.resolution_u = 4

    for side in (-1.0, 1.0):
        for z_off, z_tip, y_off in (
            (-0.034, -0.026, -0.192),
            (-0.052, -0.054, -0.194),
            (-0.070, -0.082, -0.188),
        ):
            sp = w_curve.splines.new("NURBS")
            sp.points.add(2)
            sp.points[0].co = (side * 0.195, y_off, z_off, 1.0)
            sp.points[1].co = (side * 0.258, y_off + 0.022, (z_off + z_tip) * 0.5 + 0.003, 1.0)
            sp.points[2].co = (side * 0.312, y_off + 0.048, z_tip, 1.0)
            sp.use_endpoint_u = True

    w_tmp = bpy.data.objects.new("CatWhiskers", w_curve)
    bpy.context.collection.objects.link(w_tmp)
    bpy.context.view_layer.objects.active = w_tmp
    w_tmp.select_set(True)
    bpy.ops.object.convert(target="MESH")
    w_obj = bpy.context.active_object
    w_obj.select_set(False)
    w_obj.parent = head_pivot
    w_obj.data.materials.append(mat_mouth)
    set_smooth_shading(w_obj)


# ---------------------------------------------------------------------------
# 6. Tails — 3 variants under TailPivot
# ---------------------------------------------------------------------------

def build_tube_tail(name, points_with_radius, parent, mat_tail):
    curve_data = bpy.data.curves.new(f"{name}Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 1.0
    curve_data.bevel_resolution = 4
    curve_data.resolution_u = 8
    curve_data.use_fill_caps = True

    sp = curve_data.splines.new("NURBS")
    sp.points.add(len(points_with_radius) - 1)
    for i, (px, py, pz, r) in enumerate(points_with_radius):
        sp.points[i].co = (px, py, pz, 1.0)
        sp.points[i].radius = r
    sp.use_endpoint_u = True

    tmp = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(tmp)
    bpy.context.view_layer.objects.active = tmp
    tmp.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.active_object
    obj.select_set(False)
    obj.parent = parent
    obj.data.materials.append(mat_tail)
    set_smooth_shading(obj)

    assign_uvs(obj.data, lambda co: (0.5 + co.x * 2.0, max(0.02, min(0.98, co.z * 1.8))))
    add_vertex_ao(obj.data, lambda co: 0.85 + 0.15 * smoothstep(0.0, 0.14, co.z))
    return obj


def build_tails(torso_pivot, mat_tail):
    tail_pivot = bpy.data.objects.new("TailPivot", None)
    tail_pivot.empty_display_size = 0.06
    tail_pivot.location = (0.0, 0.185, 0.110 - TORSO_PIVOT_Z)
    bpy.context.collection.objects.link(tail_pivot)
    tail_pivot.parent = torso_pivot

    build_tube_tail(
        "Tail_Curved",
        [
            (0.00, 0.00, 0.00, 0.042),
            (0.03, 0.10, 0.04, 0.044),
            (0.08, 0.15, 0.16, 0.042),
            (0.05, 0.12, 0.30, 0.039),
            (-0.02, 0.08, 0.39, 0.036),
            (-0.04, 0.07, 0.42, 0.026),
            (-0.05, 0.07, 0.43, 0.006),
        ],
        tail_pivot,
        mat_tail,
    )

    build_tube_tail(
        "Tail_Fluffy",
        [
            (0.00, 0.00, 0.00, 0.048),
            (0.03, 0.10, 0.06, 0.066),
            (0.07, 0.15, 0.19, 0.082),
            (0.04, 0.12, 0.33, 0.084),
            (-0.03, 0.08, 0.42, 0.066),
            (-0.05, 0.07, 0.45, 0.036),
            (-0.055, 0.07, 0.46, 0.008),
        ],
        tail_pivot,
        mat_tail,
    )

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=0.078)
    for v in bm.verts:
        v.co.y += 0.042
        v.co.z += 0.022
    bob_mesh = bpy.data.meshes.new("Tail_BobtailMesh")
    bm.to_mesh(bob_mesh)
    bm.free()
    assign_uvs(bob_mesh, lambda co: (0.5 + co.x * 3.0, 0.5 + co.z * 3.0))
    add_vertex_ao(bob_mesh, lambda co: 0.86 + 0.14 * smoothstep(-0.02, 0.08, co.y))
    bob_obj = bpy.data.objects.new("Tail_Bobtail", bob_mesh)
    bpy.context.collection.objects.link(bob_obj)
    bob_obj.parent = tail_pivot
    bob_obj.data.materials.append(mat_tail)
    set_smooth_shading(bob_obj)

    return tail_pivot


# ---------------------------------------------------------------------------
# 7. Accessory Sockets
# ---------------------------------------------------------------------------

def build_sockets(torso_pivot, head_pivot):
    sock_head = bpy.data.objects.new("Socket_Headwear", None)
    sock_head.empty_display_size = 0.05
    sock_head.location = (0.0, -0.015, 0.218)
    bpy.context.collection.objects.link(sock_head)
    sock_head.parent = head_pivot

    sock_neck = bpy.data.objects.new("Socket_Neck", None)
    sock_neck.empty_display_size = 0.05
    sock_neck.location = (0.0, -0.038, 0.405 - TORSO_PIVOT_Z)
    bpy.context.collection.objects.link(sock_neck)
    sock_neck.parent = torso_pivot


# ---------------------------------------------------------------------------
# Preview Renderer
# ---------------------------------------------------------------------------

def render_preview(output_path: str):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 480
    scene.render.resolution_y = 480
    scene.render.film_transparent = False

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.95, 0.92, 0.87, 1.0)
        bg.inputs["Strength"].default_value = 0.72

    def add_light(name, kind, loc, rot, energy, color, size=2.0):
        ldata = bpy.data.lights.new(name=name, type=kind)
        ldata.energy = energy
        ldata.color = color
        if kind == "AREA":
            ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        lobj.rotation_euler = rot
        bpy.context.collection.objects.link(lobj)
        return lobj

    add_light("Key", "AREA", (1.6, -2.2, 2.2), Euler((0.95, 0.0, 0.62)), 145, (1.0, 0.95, 0.88), 2.2)
    add_light("Fill", "AREA", (-2.0, -1.6, 1.4), Euler((1.1, 0.0, -0.85)), 55, (0.85, 0.92, 1.0), 2.6)
    add_light("Rim", "AREA", (-0.8, 2.2, 1.9), Euler((-0.95, 0.0, 2.8)), 95, (1.0, 0.92, 0.80), 1.8)

    for hide_name in ("Tail_Fluffy", "Tail_Bobtail"):
        o = bpy.data.objects.get(hide_name)
        if o:
            o.hide_render = True

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 58
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    target = Vector((0.0, 0.0, 0.44))
    views = [
        ("front", Vector((0.0, -1.75, 0.56))),
        ("three_quarter", Vector((1.22, -1.32, 0.62))),
        ("side", Vector((1.75, 0.0, 0.54))),
        ("back", Vector((-0.65, 1.62, 0.62))),
    ]

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    temp_paths = []
    for label, pos in views:
        cam_obj.location = pos
        direction = target - pos
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        p = output_path.replace(".png", f"_{label}.png")
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        temp_paths.append(p)

    imgs = [bpy.data.images.load(p) for p in temp_paths]
    w, h = imgs[0].size
    sheet = bpy.data.images.new("PreviewSheet", width=w * 2, height=h * 2, alpha=False)
    dst = [0.0] * (w * 2 * h * 2 * 4)

    offsets = [(0, h), (w, h), (0, 0), (w, 0)]
    for img, (ox, oy) in zip(imgs, offsets):
        src = list(img.pixels)
        for row in range(h):
            s_start = row * w * 4
            d_start = ((oy + row) * (w * 2) + ox) * 4
            dst[d_start : d_start + w * 4] = src[s_start : s_start + w * 4]

    sheet.pixels.foreach_set(dst)
    sheet.filepath_raw = output_path
    sheet.file_format = "PNG"
    sheet.save()

    for p in temp_paths:
        try:
            os.remove(p)
        except OSError:
            pass


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="apps/web/public/models/cat-base.glb")
    parser.add_argument("--preview", default="")
    parser.add_argument("--walk-preview", default="")
    args = parser.parse_args(argv)

    clear_scene()

    mat_fur = make_material("CatFur", (0.91, 0.58, 0.35, 1.0), roughness=0.88, use_vc=True)
    mat_paw = make_material("CatPaws", (0.96, 0.93, 0.88, 1.0), roughness=0.88, use_vc=True)
    mat_ear_in = make_material("CatEarInner", (0.86, 0.55, 0.58, 1.0), roughness=0.90, use_vc=True)
    mat_eye_l = make_material("CatEyeL", (0.18, 0.12, 0.08, 1.0), roughness=0.12, use_vc=False)
    mat_eye_r = make_material("CatEyeR", (0.18, 0.12, 0.08, 1.0), roughness=0.12, use_vc=False)
    mat_nose = make_material("CatNose", (0.88, 0.44, 0.50, 1.0), roughness=0.25, use_vc=False)
    mat_mouth = make_material("CatMouth", (0.28, 0.18, 0.15, 1.0), roughness=0.72, use_vc=False)

    root = bpy.data.objects.new("CatRoot", None)
    root.empty_display_size = 0.15
    bpy.context.collection.objects.link(root)

    torso_pivot, _body = build_body(root, mat_fur)
    build_four_legs_and_paws(torso_pivot, mat_fur, mat_paw)
    head_pivot, _head = build_head(torso_pivot, mat_fur)
    build_ear(head_pivot, +1.0, mat_fur, mat_ear_in)
    build_ear(head_pivot, -1.0, mat_fur, mat_ear_in)
    build_face_features(head_pivot, mat_eye_l, mat_eye_r, mat_nose, mat_mouth)
    build_tails(torso_pivot, mat_fur)
    build_sockets(torso_pivot, head_pivot)

    out_abs = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out_abs), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_abs,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_morph=True,
        export_morph_normal=False,
        export_materials="EXPORT",
    )
    size_kb = os.path.getsize(out_abs) / 1024.0
    print(f"[build-cat-glb] Exported {out_abs} ({size_kb:.1f} KB)")

    if args.preview:
        render_preview(os.path.abspath(args.preview))
        print(f"[build-cat-glb] Rendered 4-view sitting preview to {args.preview}")

    if args.walk_preview:
        # Pose cat in natural horizontal quadruped stride (after GLB export!) to verify anatomy
        pitch = 1.26  # ~72 deg horizontal feline spine!
        torso_pivot.location.z = 0.315
        torso_pivot.rotation_euler = Euler((pitch, 0.0, 0.0), "XYZ")
        _body.scale = (0.94, 0.94, 1.38)
        _body.location.z = -TORSO_PIVOT_Z - 0.075
        head_pivot.location.y = -0.040 + 0.085
        head_pivot.location.z = (0.565 - TORSO_PIVOT_Z) + 0.085
        head_pivot.rotation_euler = Euler((-pitch + 0.04, 0.0, 0.0), "XYZ")
        tail_piv = bpy.data.objects.get("TailPivot")
        if tail_piv:
            # Firmly embedded inside rear rump with ZERO gap!
            tail_piv.location.y = 0.185 - 0.078
            tail_piv.location.z = (0.110 - TORSO_PIVOT_Z) - 0.075
            tail_piv.rotation_euler = Euler((-pitch + 0.24, 0.0, 0.14), "XYZ")
        for suf, dy, dz, rx in (
            ("FL", 0.048, 0.095, -pitch + 0.38),
            ("FR", 0.048, 0.095, -pitch - 0.32),
            ("BL", -0.068, -0.075, -pitch - 0.36),
            ("BR", -0.068, -0.075, -pitch + 0.34),
        ):
            lp = bpy.data.objects.get(f"LegPivot{suf}")
            if lp:
                lp.location.y += dy
                lp.location.z += dz
                lp.rotation_euler = Euler((rx, 0.0, 0.0), "XYZ")
                lp.scale = (1.0, 1.0, 1.0)
        render_preview(os.path.abspath(args.walk_preview))
        print(f"[build-cat-glb] Rendered 4-view walking preview to {args.walk_preview}")


if __name__ == "__main__":
    main()
