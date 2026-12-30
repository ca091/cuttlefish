// Copy to src/scenes/pavilion.ts after creating src/assets/pavilion.glb.
import { defineScene, segment } from '@ca091/presentation-3d'
import * as T from 'three'
import url from '../assets/pavilion.glb?url'

export const pavilion = defineScene({
  async setup({ scene, camera, assets }) {
    const model = (await assets.glb(url)).scene
    const roof = model.getObjectByName('Roof')
    if (!roof) throw Error('Expected the Roof node')
    const rest = roof.position.y
    const light = new T.DirectionalLight(0xffefd3, 2)
    light.position.set(4, 8, 5)
    scene.background = new T.Color(0xe4e8ef)
    scene.add(model, light, new T.HemisphereLight(0xfff8ed, 0xd9e2fd, 1.35))
    return {
      render({ position, width, height }) {
        roof.position.y = rest + 1.8 * segment(position, 0, 1)
        camera.position.set(7, 6, 11)
        camera.lookAt(0, 2.3, 0)
        camera.zoom = Math.min(1, width / height)
        camera.updateProjectionMatrix()
      },
    }
  },
})
