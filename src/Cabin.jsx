import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { buildCoach } from './coach.js'
import { seats, layout, lightingFor } from '../shared/trip.js'
import { optics } from './lighting.js'

function createCabin(canvas, choose) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(75, 1, .035, 310)
  camera.rotation.order = 'YXZ'
  const effects = optics(renderer, scene, camera)
  const ray = new THREE.Raycaster()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let frame, animation, pointer, disposed = false
  let lastMinute = -1
  let facingRear = false
  let startMinute = 0
  let endMinute = 0
  let elapsed = 0
  const speed = 40
  let lastFrame = 0
  let available = []
  const view = new THREE.Vector3()
  function draw() {
    if (disposed) return
    const now = performance.now()
    if (!animation && lastFrame && now-lastFrame < 32) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(draw)
      return
    }
    if (lastFrame) {
      const delta = Math.min(.1, (now - lastFrame) / 1000)
      coach.advance(delta, speed)
      elapsed += delta
    }
    lastFrame = now
    const minute = Math.min(endMinute, startMinute + Math.floor(elapsed / 60)) % 1440
    if (minute !== lastMinute) {
      const time = [Math.floor(minute/60), minute%60].map(n => String(n).padStart(2,'0')).join(':')
      const light = lightingFor(time)
      coach.light(light)
      effects.light(light)
      coach.panel.update(speed, time)
      lastMinute = minute
    }
    if (animation) {
      const { start, from, to, yaw, pitch, heading, angle } = animation
      const t = Math.min(1, (performance.now() - start) / 850)
      const smooth = t * t * (3 - 2 * t)
      camera.position.lerpVectors(from, to, smooth)
      if (from.distanceTo(to) > .9) {
        // Travel down the aisle before moving sideways into a seat.
        const across = Math.min(1, t*4, (1-t)*4)
        camera.position.x *= 1 - across
        camera.position.y += .22 * Math.sin(Math.PI*t)
      }
      camera.rotation.y = THREE.MathUtils.lerp(yaw, heading, smooth)
      camera.rotation.x = THREE.MathUtils.lerp(pitch, angle, smooth)
      if (t === 1) animation = null
    }
    camera.getWorldDirection(view)
    coach.mirror.visible = view.z < -.35 && camera.position.z < -2.4
    effects.draw()
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(draw)
  }
  const coach = buildCoach(scene, () => { if (!animation) draw() })
  const { marker, hitboxes } = coach
  function updateLens() {
    camera.fov = camera.aspect < 1 ? 85 : 72
    camera.updateProjectionMatrix()
  }
  function resize() {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    camera.aspect = width / height
    updateLens()
    renderer.setSize(width, height, false)
    effects.resize()
    if (!animation) draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  function move(seat, nextMode) {
    cancelAnimationFrame(frame)
    facingRear = false
    const overview = nextMode === 'aisle'
    const inspect = nextMode === 'details'
    const side = Math.sign(seat.x)
    const to = overview ? new THREE.Vector3(0, 1.64, layout.end-.29) :
      new THREE.Vector3(inspect ? side * .12 : seat.x, inspect ? 1.33 : 1.21,
        seat.z + (inspect ? -.42 : -.03))
    const heading = overview ? 0 : -side * (inspect ? 2.12 : seat.position === 'Window' ? .83 : .42)
    const angle = overview ? -.18 : inspect ? -.57 : -.07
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
    animation = null
    pointer = { x: event.clientX, y: event.clientY, yaw: camera.rotation.y, pitch: camera.rotation.x }
    canvas.setPointerCapture(event.pointerId)
  }
  function targetAt(event) {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera({ x: (event.clientX - box.left) / box.width * 2 - 1,
      y: 1 - (event.clientY - box.top) / box.height * 2 }, camera)
    return ray.intersectObjects(hitboxes)[0]?.object.userData.id
  }
  function drag(event) {
    if (!pointer && event.pointerType === 'mouse') {
      const id = targetAt(event)
      canvas.style.cursor = available.includes(id) ? 'pointer' : 'grab'
      canvas.title = id ? 'Seat ' + id + (available.includes(id) ? ' · Available' : ' · Unavailable') : ''
    }
    if (!pointer || !event.isPrimary) return
    const dx = event.clientX - pointer.x
    const dy = event.clientY - pointer.y
    if (Math.hypot(dx, dy) < 5 && !pointer.dragged) return
    pointer.dragged = true
    camera.rotation.y = pointer.yaw - dx * .005
    camera.rotation.x = THREE.MathUtils.clamp(pointer.pitch + dy * .005, -1.25, 1.15)
    draw()
  }
  function up(event) {
    if (!pointer || !event.isPrimary) return
    if (!pointer.dragged && event.type === 'pointerup') {
      const id = targetAt(event)
      if (id) choose(id)
    }
    pointer = null
    draw()
  }
  const events = { pointerdown: down, pointermove: drag, pointerup: up, pointercancel: up }
  for (const [key, action] of Object.entries(events)) canvas.addEventListener(key, action)
  return {
    move, setRoute: coach.panel.route,
    startLeg(leg, timetable) {
      const toMinutes = ({ time }) => {
        const [hour, minute] = time.split(':').map(Number)
        return 60 * hour + minute
      }
      startMinute = toMinutes(timetable[leg])
      endMinute = startMinute + (timetable[leg+1].at - timetable[leg].at) / 60000
      elapsed = 0
      lastMinute = -1
      lastFrame = 0
      draw()
    },
    readingLight(selected, active) {
      coach.readingLight(seats[selected-1], active)
      draw()
    },
    availability(selected, free) {
      available = free
      coach.highlight(selected, free)
      draw()
    },
    walk(direction) {
      animation = null
      marker.visible = false
      const rear = layout.end - .29
      const next = camera.position.z + direction * layout.pitch
      // At the last row a further step turns the passenger toward the rear glass.
      facingRear = direction > 0 && (camera.position.z >= rear - .01 || facingRear)
      const z = facingRear ? layout.end - 1.92 : THREE.MathUtils.clamp(next, layout.firstRow-.48, rear)
      camera.position.set(0, facingRear ? 1.42 : 1.54, z)
      camera.rotation.set(facingRear ? -.06 : -.13, facingRear ? Math.PI : 0, 0)
      draw()
    },
    dispose() {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
      for (const [key, action] of Object.entries(events)) canvas.removeEventListener(key, action)
      for (const mesh of hitboxes) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      effects.dispose()
      scene.traverse(mesh => {
        mesh.geometry?.dispose()
        mesh.material?.map?.dispose()
        mesh.material?.normalMap?.dispose()
        mesh.material?.roughnessMap?.dispose()
        if (mesh.isReflector) mesh.dispose()
        mesh.material?.dispose()
        if (mesh.isInstancedMesh) mesh.dispose()
      })
      renderer.dispose()
    }
  }
}

export default function Cabin({ selected, choose, mode, route, leg, free, walk, reading, timetable }) {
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
    player.current?.setRoute(route.origin, route.destination, timetable[route.to].time)
  }, [route.origin, route.destination, route.to, timetable])
  useEffect(() => { player.current?.startLeg(leg, timetable) }, [leg, timetable])
  useEffect(() => { if (!walk) player.current?.move(seats[selected - 1], mode) }, [selected, mode, walk])
  useEffect(() => { player.current?.readingLight(selected, reading) }, [selected, reading])
  useEffect(() => { player.current?.availability(selected, free) }, [selected, free])
  useEffect(() => { if (walk) player.current?.walk(walk.direction) }, [walk])
  return fallback ? <div className="fallback">
    <p>3D requires WebGL 2. You can still book from the seat map.</p>
  </div> : <canvas ref={canvas} aria-label={route.origin + " to " + route.destination + ". 3D coach. Drag to look around or select a seat on the map."} />
}
