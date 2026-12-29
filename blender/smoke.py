import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
# a capsule-ish body from a subdivided cube + armature with automatic weights
bpy.ops.mesh.primitive_cube_add(size=1); body = bpy.context.object; body.name = 'Body'
body.scale = (0.2, 0.15, 0.4); bpy.ops.object.transform_apply(scale=True)
m = body.modifiers.new('Subd', 'SUBSURF'); m.levels = 2; m.render_levels = 2
bpy.ops.object.armature_add(location=(0, 0, -0.4)); arm = bpy.context.object; arm.name = 'Rig'
bpy.ops.object.mode_set(mode='EDIT'); b = arm.data.edit_bones[0]; b.name = 'spine'; b.head = (0, 0, -0.4); b.tail = (0, 0, 0.4); bpy.ops.object.mode_set(mode='OBJECT')
body.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
mat = bpy.data.materials.new('Skin'); mat.use_nodes = True; mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.8, 0.5, 0.4, 1); body.data.materials.append(mat)
# light + camera, render with EEVEE
bpy.ops.object.light_add(type='SUN', location=(2, -2, 4)); bpy.context.object.data.energy = 3
bpy.ops.object.camera_add(location=(1.6, -1.8, 0.8), rotation=(1.25, 0, 0.72)); sc.camera = bpy.context.object
sc.render.engine = sys.argv[-1] if sys.argv[-1] in ('CYCLES','BLENDER_EEVEE','BLENDER_WORKBENCH') else 'CYCLES'; sc.cycles.samples = 16; sc.cycles.device = 'CPU'; sc.render.resolution_x = 320; sc.render.resolution_y = 320
sc.render.filepath = '/home/sprite/app/blender/smoke.png'; bpy.ops.render.render(write_still=True)
bpy.ops.export_scene.gltf(filepath='/home/sprite/app/blender/smoke.glb', export_format='GLB', use_selection=False, export_skins=True, export_apply=True)
print('SMOKE OK', len(body.data.vertices))
