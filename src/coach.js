import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import cockpit from './cockpit.glb?url'
import { layout } from '../shared/trip.js'
import { addSafetyDetails } from './safety.js'
import { dashboard } from './dashboard.js'
import { addSeats } from './seating.js'
import { daylight, landscape } from './landscape.js'
import { rearMirror, upholstery } from './lighting.js'

function plate(id) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#15243a'
  ctx.fillRect(0, 0, 128, 64)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 48px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(id, 64, 49)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshBasicMaterial({ map, fog: false })
}

export function buildCoach(scene, invalidate) {
  const shapes = new Map()
  const parts = new Map()
  const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.9 })
  const navy = material(0x172b46)
  const trim = material(0x2b3543)
  const shell = material(0xd4d4ca)
  const steel = material(0x9ba4aa)
  const black = material(0x242a31)
  const ceiling = material(0xf1e5cf)
  const gold = material(0xbda57a)
  const cloth = upholstery()
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffe5ba })
  const floor = material(0x46474b)
  const marker = new THREE.Mesh(new RoundedBoxGeometry(.45, .025, .4, 2, .01),
    new THREE.MeshBasicMaterial({ color: 0x53baff, transparent: true, opacity: .45 }))
  scene.add(marker)

  function box(m, x, y, z, w, h, d, r = 0, tilt = 0) {
    const key = [w, h, d, r].join(',')
    if (!shapes.has(key)) shapes.set(key, r ?
      new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d))
    const geometry = shapes.get(key)
    if (!parts.has(m)) parts.set(m, new Map())
    const group = parts.get(m)
    if (!group.has(geometry)) group.set(geometry, [])
    const matrix = new THREE.Matrix4().makeRotationX(tilt).setPosition(x, y, z)
    group.get(geometry).push(matrix)
  }

  const outside = landscape(scene)
  const mirror = rearMirror()
  mirror.position.z += layout.cockpitOffset
  scene.add(mirror)
  const linen = material(0xeae1cf)
  const carpet = material(0x334051)
  const buckle = material(0x9e2e21)
  const leather = material(0x363b42)
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xaed1e3, roughness: .18, transparent: true, opacity: .055, depthWrite: false
  })
  const shadow = new THREE.MeshBasicMaterial({ color: 0x10151a, transparent: true, opacity: .28, depthWrite: false })
  const length = layout.end * 2
  box(floor, 0, -.06, 0, 2.62, .12, length)
  box(ceiling, 0, 2.09, 0, 2.62, .1, length)
  addSafetyDetails(scene, box, { shell, trim, steel, black, glass, navy })
  const front = new THREE.Group()
  const cabinLights = []
  const led = new THREE.Color(0xffd490)
  let lighting = 'Day'
  front.position.z = layout.cockpitOffset
  scene.add(front)
  new GLTFLoader().load(cockpit, ({ scene: model }) => {
    model.traverse(mesh => {
      if (/^(Mirror glass\.002|0 km\/h|06:40|Dial tick|Needle)/.test(mesh.name)) mesh.visible = false
      if (mesh.material?.name === 'Warm white LED') cabinLights.push(mesh.material)
      if (mesh.material?.name === 'Mirror') {
        mesh.material.metalness = .25
        mesh.material.color.set(0x93a9b9)
      }
    })
    front.add(model)
    light(lighting)
    invalidate()
  })
  const panel = dashboard(front)
  const edge = new THREE.MeshBasicMaterial({ color: 0xffdeab })
  const tread = material(0x263445)
  box(carpet, 0, -.002, 0, layout.aisle, .012, length-.04)
  for (let i = 0; i < 48; i++) {
    box(tread, 0, .004, -7.2+i*.3, layout.aisle-.04, .002, .006)
  }
  for (const s of [-1, 1]) {
    box(glass, s * 1.29, 1.34, 0, .006, 1.06, length)
    box(shell, s * 1.29, .39, 0, .09, .78, length)
    box(trim, s * 1.268, .79, 0, .13, .065, length, .025)
    box(shell, s * 1.287, 1.95, 0, .1, .22, length)
    box(trim, s * .93, 1.85, .25, .58, .09, length-.5, .04)
    box(ceiling, s * .92, 1.8, .25, .55, .035, length-.5)
    box(lamp, s * .68, 1.775, .25, .025, .02, length-.52)
    box(steel, s * layout.aisle/2, .006, 0, .024, .014, length-.05, .006)
    box(edge, s * (layout.aisle/2-.004), .014, 0, .009, .002, length-.08)
    for (let i = 1; i < 7; i++) {
      const z = layout.firstRow - .85 + i * 2 * layout.pitch
      box(trim, s * 1.287, 1.34, z, .08, 1.1, .12, .025)
      for (let n = 0; n < 6; n++) {
        box(navy, s * (1.229 - .012 * (n % 2)), 1.32, z + .076 + n * .027, .045, 1.04, .043, .018)
      }
      box(gold, s * 1.223, 1.22, z+.15, .068, .032, .23, .011)
      box(lamp, s * .37, 2.03, z + .45, .18, .02, .66, .01)
      box(steel, s * .76, 1.74, z + 1, .24, .04, .38, .018)
      box(black, s * .76, 1.71, z + 1, .12, .025, .1, .01)
    }
  }
  const { hitboxes, labels } = addSeats(scene, box, {
    navy, trim, steel, black, gold, cloth, linen, buckle, leather, shadow
  }, plate)

  for (const [m, geometries] of parts) {
    for (const [geometry, matrices] of geometries) {
      const mesh = new THREE.InstancedMesh(geometry, m, matrices.length)
      matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
      scene.add(mesh)
    }
  }
  const reading = new THREE.SpotLight(0xffe2b1, 0, 1.9, .42, .56)
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(.034, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe6c9 }))
  bulb.rotation.x = Math.PI / 2
  scene.add(reading, reading.target, bulb)
  function readingLight(seat, active) {
    reading.position.set(seat.x, 1.72, seat.z-.15)
    reading.target.position.set(seat.x, .51, seat.z-.16)
    reading.intensity = active ? 4.6 : 0
    bulb.visible = active
    bulb.position.copy(reading.position)
    bulb.material.color.setScalar(3)
  }
  const ambient = new THREE.HemisphereLight(0xfff6e6, 0xabb6c9)
  const sun = new THREE.DirectionalLight()
  const fill = new THREE.DirectionalLight(0xffeed7)
  fill.position.set(1, 2, -1)
  const bounce = new THREE.DirectionalLight(0xc1d7ff)
  bounce.position.set(-1, .65, 2)
  scene.add(ambient, sun, fill, bounce)
  function light(time) {
    lighting = time
    const preset = daylight[time]
    outside.light(time)
    ambient.intensity = preset.ambient
    ambient.color.set(time === 'Night' ? 0x93b5ff : 0xfff6e6)
    sun.color.set(preset.sun)
    sun.intensity = preset.direct
    sun.position.fromArray(preset.position)
    fill.intensity = time === 'Day' ? .64 : .77
    bounce.intensity = time === 'Night' ? .78 : .59
    edge.color.copy(led).multiplyScalar(time === 'Night' ? 2.6 : .92)
    lamp.color.copy(led).multiplyScalar(time === 'Day' ? 1.5 : 3.7)
    cabinLights.forEach(material => { material.emissiveIntensity = time === 'Day' ? 1 : 3.4 })
    glass.opacity = time === 'Night' ? .13 : .05
    for (const material of [cloth, navy, trim, linen, carpet, ceiling]) {
      material.emissive.set(time === 'Night' ? 0x263852 : 0x101620)
      material.emissiveIntensity = time === 'Night' ? .55 : .32
    }
  }
  function highlight(selected, free) {
    for (const mesh of labels) {
      const id = mesh.userData.id
      mesh.material.color.set(id === selected ? 0xffc865 : free.includes(id) ? 0x72f6d0 : 0xd2d7df)
    }
  }
  return { hitboxes, marker, mirror, panel, readingLight, light, advance: outside.advance, highlight }
}
