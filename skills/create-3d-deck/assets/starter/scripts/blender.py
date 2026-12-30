"""Run in Blender background mode or the standalone bpy module."""
from pathlib import Path
import runpy
import sys

import bpy


def require_finished(result, operation):
    if 'FINISHED' not in result:
        raise RuntimeError(f'{operation} failed: {result}')


def build(source, output):
    if source.suffix == '.blend':
        require_finished(bpy.ops.wm.open_mainfile(
            filepath=str(source), load_ui=False, use_scripts=False,
        ), 'Open blend')
    else:
        # Start with an empty scene in both the application and standalone bpy.
        for obj in list(bpy.data.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        sys.path.insert(0, str(source.parent))
        runpy.run_path(str(source), run_name='__main__')
        bpy.context.view_layer.update()
        require_finished(bpy.ops.wm.save_as_mainfile(
            filepath=str(output / 'model.blend'), compress=True, check_existing=False,
        ), 'Save blend')
    require_finished(bpy.ops.export_scene.gltf(
        filepath=str(output / 'model.glb'), export_format='GLB',
        export_cameras=False, export_lights=False, check_existing=False,
    ), 'Export GLB')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    if args == ['probe']:
        if not bpy.ops.export_scene.gltf.poll():
            raise RuntimeError('glTF exporter unavailable')
        print('DECK_BLENDER=' + bpy.app.version_string)
    else:
        source, output = args
        build(Path(source), Path(output))
