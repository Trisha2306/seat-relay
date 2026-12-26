import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import cockpit from './cockpit.glb?url'
import { seats } from '../shared/trip.js'
import fields from './fields.webp'

function fabric() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#324b71'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 16000; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff18' : '#071a3440'
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 1)
  }
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = '#cfad8266'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, 42 * i)
    ctx.lineTo(256, 42 * i + 42)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function plate(id) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#23334a'
  ctx.fillRect(0, 0, 128, 64)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 48px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(id, 64, 49)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshBasicMaterial({ map })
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
  const cloth = new THREE.MeshStandardMaterial({ map: fabric() })
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff3d6 })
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

  const landscape = new THREE.TextureLoader().load(fields, invalidate)
  landscape.colorSpace = THREE.SRGBColorSpace
  landscape.wrapS = THREE.MirroredRepeatWrapping
  landscape.repeat.set(2, 1)
  const outside = new THREE.MeshBasicMaterial({ map: landscape, side: THREE.BackSide })
  const horizon = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 26, 128, 1, true), outside)
  horizon.position.y = 1.2
  scene.add(horizon)
  box(material(0x698153), 0, -1.39, 0, 40, .1, 40)
  box(material(0x53595c), 1.7, -1.27, -12, 7.6, .1, 9)
  for (const x of [-1.95, 5.35]) box(shell, x, -1.215, -12, .12, .01, 9)
  for (let i = 0; i < 3; i++) box(shell, 1.7, -1.215, -9 - i * 3, .12, .01, 1.45)
  scene.background = new THREE.Color(0xb9d4eb)
  box(floor, 0, -.06, 0, 2.5, .12, 13.5)
  box(ceiling, 0, 2.09, 0, 2.5, .1, 13.5)
  box(shell, 0, 1, 6.7, 2.5, 2, .1)
  const front = new THREE.Group()
  scene.add(front)
  new GLTFLoader().load(cockpit, ({ scene: model }) => {
    model.traverse(mesh => {
      if (mesh.material?.name === 'Mirror') {
        mesh.material.metalness = .25
        mesh.material.color.set(0x93a9b9)
      }
    })
    front.add(model)
    invalidate()
  })
  const display = document.createElement('canvas')
  display.width = 1024
  display.height = 96
  const ctx = display.getContext('2d')
  const map = new THREE.CanvasTexture(display)
  map.colorSpace = THREE.SRGBColorSpace
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.34, .126),
    new THREE.MeshBasicMaterial({ map }))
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
  box(floor, 0, -.002, 0, .47, .012, 13.48)
  for (const s of [-1, 1]) {
    box(shell, s * 1.23, .39, 0, .09, .78, 13.5)
    box(trim, s * 1.2, .79, 0, .13, .065, 13.5, .025)
    box(shell, s * 1.22, 1.95, 0, .1, .22, 13.5)
    box(trim, s * .93, 1.85, .25, .58, .09, 13, .04)
    box(ceiling, s * .92, 1.8, .25, .55, .035, 13)
    box(lamp, s * .68, 1.775, .25, .025, .02, 12.97)
    box(gold, s * .23, .003, 0, .018, .005, 13.45)
    for (let i = 0; i < 8; i++) {
      const z = -6.65 + i * 1.89
      if (i === 0) continue
      box(trim, s * 1.22, 1.34, z, .08, 1.1, .12, .025)
      for (let n = 0; n < 6; n++) {
        box(navy, s * (1.145 - .018 * (n % 2)), 1.32, z + .09 + n * .031, .045, 1.04, .043, .018)
      }
      box(lamp, s * .37, 2.03, z + .45, .18, .02, .66, .01)
      box(steel, s * .76, 1.74, z + 1, .24, .04, .38, .018)
      box(black, s * .76, 1.71, z + 1, .12, .025, .1, .01)
    }
  }
  for (const seat of seats) {
    const { x, z, id } = seat
    box(black, x, .16, z, .34, .32, .34, .035)
    box(trim, x, .35, z, .46, .12, .5, .05)
    box(cloth, x, .44, z - .035, .46, .13, .49, .06)
    box(navy, x, .91, z + .22, .47, .94, .15, .07, .09)
    box(cloth, x, .84, z + .14, .45, .72, .12, .055, .09)
    box(cloth, x, 1.28, z + .25, .46, .29, .17, .075, .09)
    box(cloth, x, 1.29, z + .35, .41, .24, .026, .012, .09)
    box(gold, x, 1.19, z + .368, .4, .007, .008)
    box(trim, x, .73, z + .309, .38, .28, .035, .016, .09)
    box(navy, x, .7, z + .334, .37, .2, .026, .012, .09)
    box(steel, x, .81, z + .336, .35, .012, .02)
    for (const s of [-1, 1]) {
      box(black, x + s * .22, .56, z + .08, .043, .23, .057, .02)
      box(trim, x + s * .22, .666, z - .015, .052, .06, .36, .025)
    }
    const number = new THREE.Mesh(new THREE.PlaneGeometry(.09, .045), plate(id))
    number.position.set(x, 1.308, z + .37)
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
  scene.add(new THREE.HemisphereLight(0xfff6e6, 0xabb6c9, 2.15))
  const sun = new THREE.DirectionalLight(0xffe3ae, 2.15)
  sun.position.set(-3, 4, 1)
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0xd9edff, 1.15)
  fill.position.set(4, 2, -4)
  scene.add(fill)
  return { hitboxes, marker, setRoute }
}
