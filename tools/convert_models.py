"""Converts the Unity project's FBX models to compact GLB packs.
Usage: blender -b --factory-startup -P convert_models.py -- <Assets dir> <out dir> <village|nature|interior|characters>[:part/parts]
"""
import bpy, sys, os
from mathutils import Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
ASSETS, OUT, JOB = argv[0], argv[1], argv[2]

PACKS = {
    'village': ('City', 'House_1 House_2 House_3 House_4 Inn Blacksmith Mill Stable Sawmill Bell_Tower Well Gazebo MarketStand_1 MarketStand_2 Cart Barrel Crate Hay Bench_1 Bench_2 Bonfire_Lit Cauldron Bag Bags Bag_Open Package_1 Package_2 Rock_1 Rock_2 Rock_3'),
    'nature': ('Environment', 'Tree_1 Tree_2 Tree_3 Bush Flowers_1 Flowers_2 Grass_Big Grass_Small Plant_2 Plant_3 Rock1 Rock2 Mushroom Bamboo_Small Fence_Center Fence_Corner Fence_End'),
    'interior': ('Building', 'Table_RoundSmall Table_RoundSmall2 Table_RoundLarge Chair_1 Chair_2 Chair_3 Chair_4 Stool Couch_Small1 Couch_Small2 Couch_Medium1 Couch_Large1 Bookshelf Carpet_1 Carpet_2 Carpet_Round Curtains_Double Drawer_1 Drawer_3 Fireplace Houseplant_1 Houseplant_2 Houseplant_3 Houseplant_4 Houseplant_5 Houseplant_6 Houseplant_7 Houseplant_8 Kitchen_1Drawers Kitchen_2Drawers Kitchen_Cabinet1 Kitchen_Fridge Kitchen_Oven Kitchen_Oven_Large Kitchen_Sink Light_Ceiling1 Light_Chandelier Light_Desk Light_Floor1 Light_Floor3 Light_Stand1 NightStand_1 Plate_1 Shelf_Large Shelf_Small1 Trashcan_Small1 Window_Large1 Window_Small1 Window_Round1 Door_1 Door_4 Door_8 Door_Double'),
}
CHARS = ('Casual_Female Casual_Male Casual2_Female Casual2_Male Casual3_Female Casual3_Male Casual_Bald Chef_Female Chef_Male '
         'OldClassy_Female OldClassy_Male Doctor_Female_Young Worker_Male Pirate_Male Suit_Female Suit_Male Cowboy_Male Witch Wizard Elf Kimono_Female Viking_Male').split()
CLIPS = 'Idle Walk Walk_Carry Run Run_Carry SitDown PickUp Victory Punch'.split()

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def atlas_pixels():
    img = bpy.data.images.load(os.path.join(ASSETS, 'Environment', 'Atlas (1).png'), check_existing=True)
    if 'px' not in cache:
        cache['px'], cache['size'] = list(img.pixels), tuple(img.size)
    return cache['px'], cache['size']
cache = {}

def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

# The FBX files paint every skin black and every face white. Tones are sRGB hex, one per character.
SKIN = {
    'Casual_Female': 'e8b48c', 'Casual_Male': 'd99e73', 'Casual2_Female': 'f1c7a5', 'Casual2_Male': 'efc09a', 'Casual3_Female': 'b97a50', 'Casual3_Male': 'e6b189',
    'Casual_Bald': '8f5a3a', 'Chef_Female': 'f0c4a0', 'Chef_Male': 'd79b70', 'OldClassy_Female': 'efc3a3', 'OldClassy_Male': 'e2ad88', 'Doctor_Female_Young': 'f3caa9',
    'Worker_Male': 'c98a5e', 'Pirate_Male': 'cf9468', 'Suit_Female': 'a86c45', 'Suit_Male': 'e9b88f', 'Cowboy_Male': 'd4986c', 'Witch': 'f2cfb4', 'Wizard': 'e8b998',
    'Elf': 'f0c49b', 'Kimono_Female': 'f5d2b3', 'Viking_Male': 'ebb48c',
}
FACE = '3a2620'  # eyes and brows

def person_colour(name, material, c):
    tone = {'Skin': SKIN[name], 'Face': FACE}.get(material.split('.')[0])
    if tone:
        return tuple(srgb_to_linear(int(tone[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)
    return tuple(x ** 0.85 for x in c[:3]) + (1,)  # dark clothes keep some shape in the shade

def bake(obj, person=None):
    """Material colours -> one vertex colour layer; glass and lamps keep own material slots so they can glow."""
    me = obj.data
    mats = [s.material for s in obj.material_slots]
    cols, kinds = [], []
    for m in mats:
        bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.node_tree else None
        cols.append(tuple(bsdf.inputs['Base Color'].default_value) if bsdf else (.8, .8, .8, 1))
        if person:
            cols[-1] = person_colour(person, m.name, cols[-1])
        n = (m.name if m else '').lower()
        kinds.append(1 if n.startswith(('window', 'glass', 'light', 'lamp', 'fire')) and not n.startswith(('light_wood', 'lightwood')) else 0)
    uv = me.uv_layers.active
    while me.color_attributes:
        me.color_attributes.remove(me.color_attributes[0])
    layer = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = layer
    me.color_attributes.render_color_index = 0
    slots = []
    for p in me.polygons:
        i = min(p.material_index, max(len(mats) - 1, 0))
        slots.append(kinds[i] if mats else 0)
        for li in p.loop_indices:
            c = cols[i] if mats else (.8, .8, .8, 1)
            if mats and mats[i].name.startswith('Atlas') and uv:
                px, (w, h) = atlas_pixels()
                u, v = uv.data[li].uv
                k = (int((v % 1) * h) % h * w + int((u % 1) * w) % w) * 4
                c = tuple(srgb_to_linear(x) for x in px[k:k + 3]) + (1,)
            layer.data[li].color = (c[0], c[1], c[2], 1)
    me.materials.clear()
    for name in ('Flat', 'Glow'):
        me.materials.append(bpy.data.materials.get(name) or bpy.data.materials.new(name))
    for p, s in zip(me.polygons, slots):
        p.material_index = s
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])

def export(path, **kw):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_texcoords=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, **kw)
    print('OUT', os.path.basename(path), os.path.getsize(path) // 1024, 'KB')

if JOB.startswith('characters'):
    part, parts = map(int, JOB.split(':')[1].split('/'))
    for name in CHARS[part::parts]:
        reset()
        bpy.ops.import_scene.fbx(filepath=os.path.join(ASSETS, 'Characters', name + '.fbx'))
        for o in bpy.data.objects:
            if o.type == 'MESH':
                bake(o, name)
        if name == CHARS[0]:
            keep = []
            for a in list(bpy.data.actions):
                short = a.name.split('|')[-1]
                if short in CLIPS:
                    a.name = short
                    keep.append(a)
                else:
                    bpy.data.actions.remove(a)
            hidden = [o for o in bpy.data.objects if o.type == 'MESH']
            bpy.ops.object.select_all(action='DESELECT')
            for o in bpy.data.objects:
                o.select_set(o.type == 'ARMATURE')
            export(os.path.join(OUT, 'characters', 'animations.glb'), use_selection=True, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True)
            print('CLIPS', [a.name for a in keep])
        for a in list(bpy.data.actions):
            bpy.data.actions.remove(a)
        export(os.path.join(OUT, 'characters', name + '.glb'), export_animations=False, export_skins=True)
else:
    folder, names = PACKS[JOB]
    reset()
    for name in names.split():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=os.path.join(ASSETS, folder, name + '.fbx'))
        new = [o for o in bpy.data.objects if o not in before]
        meshes = [o for o in new if o.type == 'MESH']
        for o in meshes:
            bake(o)
        root = bpy.data.objects.new('P_' + name, None)
        bpy.context.scene.collection.objects.link(root)
        for o in new:
            if o.parent is None:
                w = o.matrix_world.copy()
                o.parent = root
                o.matrix_world = w
    export(os.path.join(OUT, JOB + '.glb'), export_animations=False)
