import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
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
  box(material(0x698153), 0, -11.85, 0, 40, .1, 40)
  scene.background = new THREE.Color(0xb9d4eb)
  box(floor, 0, -.06, 0, 2.5, .12, 12.8)
  box(ceiling, 0, 2.09, 0, 2.5, .1, 12.8)
  box(shell, 0, 1, 6.35, 2.5, 2, .1)
  box(trim, 0, .47, -6.3, 2.5, .94, .18, .07)
  box(black, .64, .99, -6.06, .54, .08, .12, .04)
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(.21, .025, 12, 36), black)
  wheel.position.set(.63, 1, -5.96)
  wheel.rotation.x = -.65
  scene.add(wheel)
  for (const s of [-1, 1]) {
    box(shell, s * 1.23, .39, 0, .09, .78, 12.7)
    box(trim, s * 1.2, .79, 0, .13, .065, 12.7, .025)
    box(shell, s * 1.22, 1.95, 0, .1, .22, 12.7)
    box(trim, s * .93, 1.85, 0, .58, .09, 12.7, .04)
    box(ceiling, s * .92, 1.8, 0, .55, .035, 12.7)
    box(lamp, s * .68, 1.775, 0, .025, .02, 12.68)
    box(gold, s * .265, .003, 0, .018, .005, 12.6)
    for (let i = 0; i < 7; i++) {
      const z = -6.25 + i * 2.04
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
      box(black, x + s * .24, .56, z + .08, .043, .23, .057, .02)
      box(trim, x + s * .24, .666, z - .015, .052, .06, .36, .025)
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
  return { hitboxes, marker }
}
