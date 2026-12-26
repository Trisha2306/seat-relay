import * as THREE from 'three'
import { seats, layout } from '../shared/trip.js'

// Vary the width, depth and curvature along the seat back to form a lumbar
// support, shoulder wings and a tapered headrest in one continuous surface.
function backrest() {
  const profile = [
    [.47, .19, .055, .12], [.52, .218, .078, .097], [.64, .226, .08, .086],
    [.77, .225, .085, .083], [.92, .224, .073, .123], [1.08, .232, .081, .139],
    [1.17, .229, .075, .156], [1.21, .211, .065, .17], [1.25, .194, .067, .178],
    [1.33, .199, .08, .168], [1.39, .181, .068, .181], [1.42, .125, .04, .19]
  ]
  const points = [], uv = [], indices = []
  const columns = 33
  for (const [height, width, depth, center] of profile) {
    for (let i = 0; i < columns; i++) {
      const a = 2 * Math.PI * i / (columns-1)
      const side = Math.sin(a)
      const face = Math.cos(a)
      const wing = Math.max(0, face) * Math.pow(side, 6) * .087
      points.push(side * width, height, center - face*depth - wing)
      uv.push(i/(columns-1), height)
      const j = points.length/3-1
      if (j >= columns && i) indices.push(j-columns-1,j,j-1,j-columns-1,j-columns,j)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function addSeats(scene, box, materials, plate) {
  const { navy, trim, steel, black, gold, cloth, linen, buckle, leather, shadow } = materials
  const back = new THREE.InstancedMesh(backrest(), cloth, seats.length)
  const seam = new THREE.MeshStandardMaterial({ color: 0x657384, roughness: .85 })
  const piping = new THREE.MeshStandardMaterial({ color: 0xbba67e, roughness: .64 })
  const panels = new THREE.MeshStandardMaterial({ color: 0x4a5564, roughness: .78 })
  const labels = []
  const hitboxes = []
  const targetShape = new THREE.BoxGeometry(.47,1.07,.3)
  const targetMaterial = new THREE.MeshBasicMaterial()
  const inset = cloth.clone()
  inset.color.set(0xc8d6ed)
  const matrix = new THREE.Matrix4()
  for (const seat of seats) {
    const { x, z, id } = seat
    back.setMatrixAt(id-1, matrix.makeTranslation(x,0,z))
    box(shadow,x,.007,z,.465,.006,.66,.003)
    box(black,x,.14,z,.31,.28,.32,.03)
    box(steel,x,.265,z,.395,.039,.412,.012)
    box(trim,x,.345,z,.46,.13,.52,.048)
    box(cloth,x,.435,z-.057,.458,.142,.535,.07,-.05)
    box(inset,x,.506,z-.086,.316,.024,.445,.011,-.05)
    box(piping,x,.448,z-.324,.39,.008,.009,.004)
    box(navy,x,.9,z+.226,.433,.89,.102,.045,.09)
    box(linen,x,1.295,z+.33,.384,.21,.023,.011,.09)
    box(linen,x,1.39,z+.222,.384,.047,.218,.023,.09)
    box(linen,x,1.318,z+.104,.363,.158,.023,.011,.09)
    box(gold,x,1.193,z+.348,.376,.009,.015,.004)
    box(leather,x,.835,z+.311,.352,.204,.035,.016,.09)
    box(panels,x,.831,z+.33,.316,.164,.009,.004,.09)
    box(steel,x,.91,z+.349,.079,.02,.018,.007)
    box(trim,x,.61,z+.294,.37,.169,.032,.015,.09)
    box(navy,x,.604,z+.318,.345,.154,.033,.016,.09)
    box(seam,x,.683,z+.337,.342,.009,.009,.004)
    box(trim,x,.192,z+.325,.342,.037,.129,.014)
    for (let i=0; i<4; i++) box(black,x,.212,z+.286+i*.026,.3,.004,.007)
    const beltX = x - Math.sign(x)*.15
    box(black,beltX,.538,z-.018,.05,.064,.066,.012)
    box(buckle,beltX,.573,z-.018,.036,.008,.04,.004)
    for (const side of [-1,1]) {
      box(piping,x+side*.172,.51,z-.088,.008,.007,.425,.003,-.05)
      box(steel,x+side*.14,.181,z+.238,.024,.028,.162,.01)
      // The window seat shares its inner armrest with its aisle neighbour.
      if (seat.position === 'Window' && side !== Math.sign(x)) continue
      const armX = x + side*(side === Math.sign(x) && seat.position === 'Aisle' ? .2425 : layout.armOffset)
      box(steel,armX,.535,z+.075,.033,.22,.054,.014)
      box(leather,armX,.652,z-.038,.047,.066,.403,.022)
      box(seam,armX,.683,z-.038,.029,.004,.342,.002)
      box(black,armX,.611,z+.087,.051,.061,.082,.018)
    }
    const number = new THREE.Mesh(new THREE.PlaneGeometry(.102,.051), plate(id))
    number.position.set(x,1.309,z+.355)
    number.userData.id = id
    labels.push(number)
    scene.add(number)
    const target = new THREE.Mesh(targetShape, targetMaterial)
    target.position.set(x, .925, z+.21)
    target.userData.id = id
    target.updateMatrixWorld()
    hitboxes.push(target)
  }
  scene.add(back)
  return { labels, hitboxes }
}
