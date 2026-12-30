"""Example modeling/pavilion.py. A timber pavilion with individually addressable parts."""
from math import pi
import bpy


def finish(name, rgb):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*rgb, 1)
    material.roughness = .5
    return material


def group(name, z):
    node = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(node)
    node.location.z = z
    return node


def block(parent, name, center, size, material, pitch=0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.parent = parent
    obj.location = center
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.y = pitch
    obj.data.materials.append(material)
    bevel = obj.modifiers.new('Edge', 'BEVEL')
    bevel.width = .012
    bevel.segments = 2
    bpy.ops.object.modifier_apply(modifier=bevel.name)


stone = finish('Limestone', (.55, .49, .39))
wood = finish('Cedar', (.41, .16, .055))
metal = finish('Zinc', (.044, .068, .081))
base = group('Base', 0)
frame = group('Frame', .32)
roof = group('Roof', 3.12)
block(base, 'Plinth', (0, 0, .16), (6.5, 4.4, .32), stone)
block(base, 'Step', (0, -2.45, .08), (3, .5, .16), stone)
for x in (-2.6, 2.6):
    for y in (-1.65, 0, 1.65):
        block(frame, 'Post', (x, y, 1.32), (.17, .17, 2.64), wood)
    block(frame, 'Beam', (x, 0, 2.71), (.21, 4.0, .18), wood)
for y in (-1.65, 1.65):
    block(frame, 'Lintel', (0, y, 2.53), (5.04, .17, .22), wood)
for i in range(21):
    block(frame, 'Screen', ((i - 10) * .235, 1.65, 1.21), (.105, .14, 2.42), wood)
for side in (-1, 1):
    block(roof, 'Slope', (side * 1.74, 0, .287), (3.61, 4.8, .15), metal, side * pi / 12)
block(roof, 'Ridge', (0, 0, .77), (.16, 4.86, .14), metal)
