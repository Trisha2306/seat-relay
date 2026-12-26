import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { buildCoach } from './coach.js'
import { seats } from '../shared/trip.js'
import fields from './fields.webp'

function createCabin(canvas, choose) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6))
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(75, 1, .035, 80)
  camera.rotation.order = 'YXZ'
  const ray = new THREE.Raycaster()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let frame, animation, pointer, disposed = false, front = false
  function draw() {
    if (disposed) return
    if (animation) {
      const { start, from, to, yaw, pitch, heading, angle } = animation
      const t = Math.min(1, (performance.now() - start) / 850)
      const smooth = t * t * (3 - 2 * t)
      camera.position.lerpVectors(from, to, smooth)
      camera.position.y += .36 * Math.sin(Math.PI * t)
      camera.rotation.y = THREE.MathUtils.lerp(yaw, heading, smooth)
      camera.rotation.x = THREE.MathUtils.lerp(pitch, angle, smooth)
      if (t === 1) animation = null
      else frame = requestAnimationFrame(draw)
    }
    renderer.render(scene, camera)
  }
  const { marker, hitboxes, setRoute } = buildCoach(scene, () => { if (!animation) draw() })
  function updateLens() {
    camera.fov = front && camera.aspect >= 1 ? 58 : camera.aspect < 1 ? 87 : 75
    camera.updateProjectionMatrix()
  }
  function resize() {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    camera.aspect = width / height
    updateLens()
    renderer.setSize(width, height, false)
    if (!animation) draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  function move(seat, mode) {
    cancelAnimationFrame(frame)
    front = mode === 'front'
    const overview = mode === 'aisle'
    updateLens()
    const inspect = mode === 'details'
    const to = front ? new THREE.Vector3(-.04, 1.53, -5.92) : overview ? new THREE.Vector3(0, 1.64, 6.38) :
      new THREE.Vector3(inspect ? Math.sign(seat.x) * .12 : seat.x, inspect ? 1.36 : 1.21,
        seat.z + (inspect ? -.36 : .014))
    const heading = front ? -.11 : overview ? 0 : inspect ? -Math.sign(seat.x) * 2.12 :
      -Math.sign(seat.x) * (seat.position === 'Window' ? .83 : .42)
    const angle = front ? -.08 : overview ? -.18 : inspect ? -.57 : -.07
    marker.position.set(seat.x, .52, seat.z)
    marker.visible = overview
    if (reduced.matches || camera.position.y === 0) {
      animation = null
      camera.position.copy(to)
      camera.rotation.set(angle, heading, 0)
    } else {
      animation = { start: performance.now(), from: camera.position.clone(), to,
        yaw: camera.rotation.y, pitch: camera.rotation.x, heading, angle }
    }
    draw()
  }
  function down(event) {
    if (!event.isPrimary) return
    cancelAnimationFrame(frame)
    animation = null
    pointer = { x: event.clientX, y: event.clientY, yaw: camera.rotation.y, pitch: camera.rotation.x }
    canvas.setPointerCapture(event.pointerId)
  }
  function drag(event) {
    if (!pointer || !event.isPrimary) return
    const dx = event.clientX - pointer.x
    const dy = event.clientY - pointer.y
    if (Math.hypot(dx, dy) < 5 && !pointer.dragged) return
    pointer.dragged = true
    camera.rotation.y = pointer.yaw + dx * .005
    camera.rotation.x = THREE.MathUtils.clamp(pointer.pitch + dy * .005, -1.25, 1.15)
    draw()
  }
  function up(event) {
    if (!pointer || !event.isPrimary) return
    if (!pointer.dragged && event.type === 'pointerup') {
      const box = canvas.getBoundingClientRect()
      ray.setFromCamera({ x: (event.clientX - box.left) / box.width * 2 - 1,
        y: 1 - (event.clientY - box.top) / box.height * 2 }, camera)
      const target = ray.intersectObjects(hitboxes)[0]
      if (target) choose(target.object.userData.id)
    }
    pointer = null
  }
  const events = { pointerdown: down, pointermove: drag, pointerup: up, pointercancel: up }
  for (const [key, action] of Object.entries(events)) canvas.addEventListener(key, action)
  return {
    move, setRoute,
    dispose() {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
      for (const [key, action] of Object.entries(events)) canvas.removeEventListener(key, action)
      for (const mesh of hitboxes) mesh.geometry.dispose()
      scene.traverse(mesh => {
        mesh.geometry?.dispose()
        mesh.material?.map?.dispose()
        mesh.material?.dispose()
        if (mesh.isInstancedMesh) mesh.dispose()
      })
      renderer.dispose()
    }
  }
}

export default function Cabin({ selected, choose, mode, route }) {
  const canvas = useRef(null)
  const player = useRef(null)
  const latest = useRef(choose)
  latest.current = choose
  const [fallback, setFallback] = useState(false)
  useEffect(() => {
    if (!canvas.current.getContext('webgl2')) {
      setFallback(true)
      return
    }
    player.current = createCabin(canvas.current, id => latest.current(id))
    return () => player.current.dispose()
  }, [])
  useEffect(() => {
    player.current?.setRoute(route.origin, route.destination)
  }, [route.origin, route.destination])
  useEffect(() => { player.current?.move(seats[selected - 1], mode) }, [selected, mode])
  return fallback ? <div className="fallback" style={{ backgroundImage: 'url(' + fields + ')' }}>
    <p>3D requires WebGL 2. You can still book from the seat map.</p>
  </div> : <canvas ref={canvas} aria-label={route.origin + " to " + route.destination + ". 3D coach. Drag to look around or select a seat on the map."} />
}
