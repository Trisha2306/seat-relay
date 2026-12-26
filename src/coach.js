import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import cockpit from './cockpit.glb?url'
import { seats } from '../shared/trip.js'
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
  const hitboxes = []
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
  scene.add(mirror)
  const linen = material(0xeae1cf)
  const carpet = material(0x334051)
  const buckle = material(0x9e2e21)
  const leather = material(0x363b42)
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xaed1e3, roughness: .18, transparent: true, opacity: .055, depthWrite: false
  })
  const shadow = new THREE.MeshBasicMaterial({ color: 0x10151a, transparent: true, opacity: .28, depthWrite: false })
  box(floor, 0, -.06, 0, 2.5, .12, 13.5)
  box(ceiling, 0, 2.09, 0, 2.5, .1, 13.5)
  box(shell, 0, 1, 6.7, 2.5, 2, .1)
  const front = new THREE.Group()
  const cabinLights = []
  const led = new THREE.Color(0xffd490)
  let lighting = 'Day'
  scene.add(front)
  new GLTFLoader().load(cockpit, ({ scene: model }) => {
    model.traverse(mesh => {
      if (mesh.name === 'Mirror glass.002' || mesh.name === '0 km/h') mesh.visible = false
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
  const speedCanvas = document.createElement('canvas')
  speedCanvas.width = 256
  speedCanvas.height = 64
  const speedText = speedCanvas.getContext('2d')
  const speedMap = new THREE.CanvasTexture(speedCanvas)
  speedMap.colorSpace = THREE.SRGBColorSpace
  const speed = new THREE.Mesh(new THREE.PlaneGeometry(.135, .03375),
    new THREE.MeshBasicMaterial({ map: speedMap, transparent: true, fog: false }))
  speed.position.set(.71, 1.017, -7.81)
  scene.add(speed)
  function setSpeed(active) {
    speedText.clearRect(0,0,256,64)
    speedText.fillStyle = '#8bf0dc'
    speedText.textAlign = 'center'
    speedText.font = 'bold 48px system-ui'
    speedText.fillText(active ? '40 km/h' : '0 km/h', 128, 49)
    speedMap.needsUpdate = true
  }

  const display = document.createElement('canvas')
  display.width = 1024
  display.height = 96
  const ctx = display.getContext('2d')
  const map = new THREE.CanvasTexture(display)
  map.colorSpace = THREE.SRGBColorSpace
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.34, .126),
    new THREE.MeshBasicMaterial({ map, fog: false }))
  board.material.color.setScalar(1.6)
  board.position.set(0, 1.994, -7.994)
  scene.add(board)

  function setRoute(origin, destination) {
    ctx.fillStyle = '#101722'
    ctx.fillRect(0, 0, display.width, display.height)
    ctx.fillStyle = '#ffc267'
    ctx.font = 'bold 59px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((origin + '  →  ' + destination).toUpperCase(), 512, 49, 960)
    map.needsUpdate = true
    navContext.fillStyle = '#0b1a2b'
    navContext.fillRect(0, 0, 512, 280)
    navContext.fillStyle = '#90f1e1'
    navContext.font = '40px system-ui, sans-serif'
    navContext.fillText('Destination', 256, 80)
    navContext.fillStyle = '#fff'
    navContext.font = 'bold 56px system-ui, sans-serif'
    navContext.fillText(destination, 256, 176, 475)
    navMap.needsUpdate = true
    invalidate()
  }

  const nav = document.createElement('canvas')
  nav.width = 512
  nav.height = 280
  const navContext = nav.getContext('2d')
  navContext.textAlign = 'center'
  const navMap = new THREE.CanvasTexture(nav)
  navMap.colorSpace = THREE.SRGBColorSpace
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.229, .123),
    new THREE.MeshBasicMaterial({ map: navMap }))
  screen.position.set(.265, .944, -7.797)
  scene.add(screen)
  box(carpet, 0, -.002, 0, .47, .012, 13.48)
  for (const s of [-1, 1]) {
    box(glass, s * 1.235, 1.34, 0, .006, 1.06, 13.5)
    box(shell, s * 1.23, .39, 0, .09, .78, 13.5)
    box(trim, s * 1.2, .79, 0, .13, .065, 13.5, .025)
    box(shell, s * 1.22, 1.95, 0, .1, .22, 13.5)
    box(trim, s * .93, 1.85, .25, .58, .09, 13, .04)
    box(ceiling, s * .92, 1.8, .25, .55, .035, 13)
    box(lamp, s * .68, 1.775, .25, .025, .02, 12.97)
    box(gold, s * .23, .003, 0, .018, .005, 13.45)
    for (let i = 0; i < 8; i++) {
      const z = -6.38 + i * 1.88
      if (i === 0) continue
      box(trim, s * 1.22, 1.34, z, .08, 1.1, .12, .025)
      for (let n = 0; n < 6; n++) {
        box(navy, s * (1.157 - .012 * (n % 2)), 1.32, z + .076 + n * .027, .045, 1.04, .043, .018)
      }
      box(gold, s * 1.152, 1.22, z+.15, .068, .032, .23, .011)
      box(lamp, s * .37, 2.03, z + .45, .18, .02, .66, .01)
      box(steel, s * .76, 1.74, z + 1, .24, .04, .38, .018)
      box(black, s * .76, 1.71, z + 1, .12, .025, .1, .01)
    }
  }
  for (const seat of seats) {
    const { x, z, id } = seat
    box(shadow, x, .007, z, .459, .006, .62, .003)
    box(leather, x, .28, z+.18, .34, .042, .34, .018)
    box(black, x, .16, z, .34, .32, .34, .035)
    box(trim, x, .35, z, .46, .12, .5, .05)
    box(cloth, x, .44, z - .035, .46, .13, .49, .06)
    box(navy, x, .91, z + .22, .47, .94, .15, .07, .09)
    box(cloth, x, .84, z + .14, .45, .72, .12, .055, .09)
    box(cloth, x, 1.28, z + .25, .46, .29, .17, .075, .09)
    box(linen, x, 1.295, z + .35, .408, .212, .026, .012, .09)
    box(linen, x, 1.417, z + .255, .408, .026, .192, .013, .09)
    box(linen, x, 1.322, z+.151, .408, .172, .016, .008, .09)
    box(leather, x, .84, z + .309, .35, .196, .031, .012, .09)
    box(steel, x, .915, z + .337, .075, .02, .015, .005)
    box(trim, x, .195, z+.31, .33, .032, .118, .01)
    box(black, x-.146, .54, z-.025, .053, .066, .062, .012)
    box(buckle, x-.146, .576, z-.025, .037, .008, .039, .004)
    box(gold, x, 1.19, z + .37, .4, .007, .008)
    box(trim, x, .64, z + .309, .38, .21, .035, .016, .09)
    box(navy, x, .62, z + .334, .37, .16, .026, .012, .09)
    box(steel, x, .702, z + .336, .35, .012, .02)
    for (const s of [-1, 1]) {
      box(cloth, x + s * .17, .865, z + .07, .09, .65, .13, .043, .09)
      box(black, x + s * .22, .56, z + .08, .043, .23, .057, .02)
      box(trim, x + s * .22, .666, z - .015, .052, .06, .36, .025)
    }
    const number = new THREE.Mesh(new THREE.PlaneGeometry(.09, .045), plate(id))
    number.position.set(x, 1.308, z + .37)
    number.userData.id = id
    scene.add(number)
    const target = new THREE.Mesh(new THREE.BoxGeometry(.46, 1, .19), new THREE.MeshBasicMaterial())
    target.position.set(x, .93, z + .23)
    target.userData.id = id
    target.updateMatrixWorld()
    hitboxes.push(target)
  }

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
    lamp.color.copy(led).multiplyScalar(time === 'Day' ? 1.5 : 3.7)
    cabinLights.forEach(material => { material.emissiveIntensity = time === 'Day' ? 1 : 3.4 })
    glass.opacity = time === 'Night' ? .13 : .05
    for (const material of [cloth, navy, trim, linen, carpet, ceiling]) {
      material.emissive.set(time === 'Night' ? 0x263852 : 0x101620)
      material.emissiveIntensity = time === 'Night' ? .55 : .32
    }
  }
  function highlight(selected, free) {
    for (const mesh of scene.children) {
      const id = mesh.userData.id
      if (id) mesh.material.color.set(id === selected ? 0xffc865 : free.includes(id) ? 0x72f6d0 : 0xd2d7df)
    }
  }
  return { hitboxes, marker, mirror, setRoute, setSpeed, readingLight, light, advance: outside.advance, highlight }
}
