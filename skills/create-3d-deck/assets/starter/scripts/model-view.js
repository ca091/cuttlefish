import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const directions = {
  'front.png': [0, 0, 1],
  'side.png': [1, 0, 0],
  'top.png': [0, 1, 0],
  'angle.png': [1, 0.7, 1.5],
}

function inspectGeometry(root, required) {
  const nodes = []
  let meshes = 0,
    triangles = 0,
    degenerate = 0
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  root.updateMatrixWorld(true)
  root.traverseVisible((node) => {
    if (node.name) nodes.push(node.name)
    if (!node.isMesh) return
    const { index, attributes } = node.geometry
    const positions = attributes.position
    if (!positions?.count) throw Error('Empty mesh: ' + node.name)
    const count = index?.count ?? positions.count
    if (count % 3) throw Error('Incomplete triangles: ' + node.name)
    const vertex = (i, v) =>
      v.fromBufferAttribute(positions, index ? index.getX(i) : i).applyMatrix4(node.matrixWorld)
    meshes++
    triangles += count / 3
    for (let i = 0; i < count; i += 3) {
      vertex(i, a)
      vertex(i + 1, b).sub(a)
      vertex(i + 2, c).sub(a)
      const area = b.cross(c).lengthSq()
      if (!Number.isFinite(area)) throw Error('Invalid vertex or index: ' + node.name)
      if (area === 0) degenerate++
    }
  })
  if (!meshes || triangles === degenerate) throw Error('No usable mesh triangles in GLB')
  for (const name of required) {
    const matches = nodes.filter((n) => n === name).length
    if (matches !== 1) throw Error('Expected one visible node named ' + name + ', found ' + matches)
    let hasMesh = false
    root.getObjectByName(name).traverseVisible((child) => {
      if (child.isMesh) hasMesh = true
    })
    if (!hasMesh) throw Error('Part has no mesh: ' + name)
  }
  const warnings = []
  if (degenerate) warnings.push(degenerate + ' zero-area triangles')
  return { meshes, triangles, nodes, warnings }
}

export async function review(required) {
  const loader = new GLTFLoader(
    new T.LoadingManager().setURLModifier((url) => {
      if (!/^(blob|data):/.test(url)) throw Error('External GLB resource: ' + url)
      return url
    }),
  )
  const bytes = await (await fetch('/model.glb')).arrayBuffer()
  if (new DataView(bytes).getUint32(0, true) !== 0x46546c67) throw Error('Expected a binary GLB')
  const gltf = await loader.parseAsync(bytes, '')
  const { buffers = [], images = [] } = gltf.parser.json
  if ([...buffers, ...images].some((item) => item.uri && !item.uri.startsWith('data:'))) {
    throw Error('GLB must embed its buffers and images')
  }
  const root = gltf.scene
  const geometry = inspectGeometry(root, required)
  const bounds = new T.Box3().setFromObject(root, true)
  const size = bounds.getSize(new T.Vector3())
  if (!Number.isFinite(size.length()) || !size.length()) throw Error('Invalid model bounds')

  const renderer = new T.WebGLRenderer({ antialias: true })
  renderer.setSize(640, 640)
  document.body.append(renderer.domElement)
  const scene = new T.Scene()
  scene.background = new T.Color(0xe4e8ef)
  const pmrem = new T.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.04).texture
  room.dispose()
  pmrem.dispose()
  const sun = new T.DirectionalLight(0xfff4dd, 2.2)
  sun.position.set(4, 7, 5)
  scene.environmentIntensity = 0.65
  renderer.toneMapping = T.ACESFilmicToneMapping
  scene.add(root, sun, new T.HemisphereLight(0xffffff, 0xc7d4ed, 0.65))
  const center = bounds.getCenter(new T.Vector3())
  const radius = size.length() / 2
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, radius * 0.01, radius * 8)
  function draw(view) {
    camera.position
      .fromArray(directions[view])
      .normalize()
      .multiplyScalar(radius * 3)
      .add(center)
    camera.up.set(0, 1, 0)
    if (view === 'top.png') camera.up.set(0, 0, -1)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const extent = bounds.clone().applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3())
    camera.zoom = 1.78 / Math.max(extent.x, extent.y)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  const report = {
    ...geometry,
    size: size.toArray(),
    animations: gltf.animations.map((a) => a.name),
    views: Object.keys(directions),
  }
  return { report, draw }
}
