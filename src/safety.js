import * as THREE from 'three'
import { layout } from '../shared/trip.js'

function sign(scene, text, width, position, rotation, background, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 80
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = color
  ctx.font = 'bold 51px system-ui'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText(text, 256, 41, 470)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, width*80/512),
    new THREE.MeshBasicMaterial({ map, fog: false }))
  panel.position.set(...position)
  panel.rotation.y = rotation
  scene.add(panel)
  return panel
}

export function addSafetyDetails(scene, box, { shell, trim, steel, black, glass, navy }) {
  const rear = layout.end
  const red = new THREE.MeshStandardMaterial({ color: 0xc53121, roughness: .46 })
  const amber = new THREE.MeshBasicMaterial({ color: 0xffb040 })
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141a1d, roughness: .88 })
  const windowZ = rear - .046

  // Rear bulkhead with an open centre, rubber gasket and tinted safety glazing.
  box(shell, 0, .41, windowZ, 2.62, .82, .092)
  box(navy, 0, 1.967, windowZ, 2.62, .23, .092)
  box(glass, 0, 1.326, windowZ, 2.31, 1.035, .012)
  for (const side of [-1,1]) {
    box(shell, side*1.23, 1.326, windowZ, .16, 1.02, .09)
    box(rubber, side*1.139, 1.326, windowZ-.048, .053, 1.05, .062, .021)
    box(trim, side*1.198, 1.324, windowZ-.076, .072, 1.055, .056, .017)
    box(steel, side*.88, .899, windowZ-.084, .105, .05, .043, .011)
    box(black, side*.88, .898, windowZ-.106, .075, .032, .023, .01)
    box(amber, side*1.11, .756, windowZ-.052, .078, .021, .018, .006)
    box(trim, side*.66, .44, windowZ-.055, 1.085, .55, .025, .012)
    for (let i=0; i<7; i++) {
      box(black, side*.66, .29+i*.044, windowZ-.072, .9, .013, .012, .004)
    }
  }
  for (const y of [.832, 1.838]) {
    box(rubber, 0, y, windowZ-.048, 2.31, .054, .062, .022)
  }
  box(trim, 0, .78, windowZ-.062, 2.42, .081, .141, .03)
  box(red, 0, .902, windowZ-.084, .27, .056, .057, .016)
  box(steel, 0, .903, windowZ-.115, .195, .019, .022, .008)
  sign(scene, 'EMERGENCY EXIT', .93, [0, 1.955, windowZ-.052], Math.PI, '#087850', '#ffffff')
  sign(scene, 'PULL HANDLE', .29, [0, .738, windowZ-.14], Math.PI, '#b2241b', '#ffffff')

  // Escape hammers sit in their clips next to the marked side windows.
  for (const side of [-1,1]) {
    const z = 3.78
    const angle = -side*Math.PI/2
    sign(scene, 'EMERGENCY EXIT', .61, [side*1.217, 1.683, z], angle, '#087850', '#ffffff')
    sign(scene, 'BREAK GLASS', .28, [side*1.205, 1.465, z+.59], angle, '#bd3023', '#ffffff')
    box(black, side*1.244, 1.28, z+.59, .049, .26, .115, .014)
    box(red, side*1.207, 1.27, z+.59, .044, .18, .048, .015)
    box(red, side*1.2, 1.36, z+.59, .052, .048, .129, .014)
    box(steel, side*1.199, 1.36, z+.59, .029, .022, .154, .007)
    box(black, side*1.2, 1.233, z+.59, .062, .026, .084, .009)
  }

  // Ceiling hatch with recessed frame and contrasting handles.
  for (const z of [-2.8, 3.5]) {
    box(trim, 0, 2.036, z, .82, .026, .79, .012)
    box(shell, 0, 2.018, z, .774, .023, .75, .011)
    for (const side of [-1,1]) {
      box(red, 0, 1.988, z+side*.293, .198, .036, .046, .016)
    }
    const hatch = sign(scene, 'EMERGENCY EXIT', .46, [0,1.999,z], 0, '#087850', '#ffffff')
    hatch.rotation.x = Math.PI / 2
  }
  sign(scene, 'NO SMOKING', .34, [-.89, 1.93, -8.56], 0, '#a33025', '#ffffff')
  sign(scene, 'FASTEN SEAT BELTS', .44, [.88, 1.93, -8.56], 0, '#23405c', '#ffffff')
}
