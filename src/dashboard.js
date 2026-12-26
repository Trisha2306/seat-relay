import * as THREE from 'three'
import { schedule, stops } from '../shared/trip.js'

function display(parent, width, height, x, y, z, pixels) {
  const canvas = document.createElement('canvas')
  canvas.width = pixels
  canvas.height = Math.round(pixels * height / width)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, fog: false }))
  panel.position.set(x, y, z)
  parent.add(panel)
  const ctx = canvas.getContext('2d')
  return { ctx, map }
}

function dial(ctx, x, value, max, step, unit) {
  ctx.save()
  ctx.translate(x, 145)
  const angle = n => Math.PI * (.77 + 1.46 * n / max)
  ctx.strokeStyle = '#35495b'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(0, 0, 119, angle(0), angle(max))
  ctx.stroke()
  for (let n = 0; n <= max; n += step / 4) {
    const tick = angle(n)
    const major = n % step === 0
    const radius = major ? 98 : 107
    ctx.strokeStyle = n > max*.85 ? '#f16a53' : '#a5ebea'
    ctx.lineWidth = major ? 4 : 2
    ctx.beginPath()
    ctx.moveTo(Math.cos(tick) * radius, Math.sin(tick) * radius)
    ctx.lineTo(Math.cos(tick) * 118, Math.sin(tick) * 118)
    ctx.stroke()
    if (major) {
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 23px system-ui'
      ctx.fillText(n, Math.cos(tick) * 79, Math.sin(tick) * 79)
    }
  }
  ctx.fillStyle = '#b5d9e7'
  ctx.font = 'bold 20px system-ui'
  ctx.fillText(unit, 0, 69)
  ctx.rotate(angle(value))
  ctx.fillStyle = '#ff643f'
  ctx.beginPath()
  ctx.moveTo(-12,-5)
  ctx.lineTo(101,0)
  ctx.lineTo(-12,5)
  ctx.fill()
  ctx.fillStyle = '#f0f7fb'
  ctx.beginPath()
  ctx.arc(0,0,10,0,Math.PI*2)
  ctx.fill()
  ctx.restore()
}

export function dashboard(parent) {
  const { ctx: gauges, map: gaugesMap } = display(parent, .434, .137, .71, 1.01, -7.81, 1024)
  const { ctx: nav, map: navMap } = display(parent, .229, .123, .265, .944, -7.796, 512)
  const { ctx: sign, map: signMap } = display(parent, 1.34, .126, 0, 1.994, -7.994, 1024)
  for (const ctx of [gauges, nav, sign]) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
  }
  function route(origin, destination) {
    sign.fillStyle = '#101722'
    sign.fillRect(0, 0, 1024, 96)
    sign.fillStyle = '#ffc267'
    sign.font = 'bold 59px system-ui'
    sign.fillText((origin + '  →  ' + destination).toUpperCase(), 512, 49, 960)
    nav.fillStyle = '#0b1a2b'
    nav.fillRect(0, 0, 512, 280)
    nav.fillStyle = '#90f1e1'
    nav.font = 'bold 37px system-ui'
    nav.fillText('Destination', 256, 78)
    nav.fillStyle = '#fff'
    nav.font = 'bold 54px system-ui'
    nav.fillText(destination, 256, 152, 475)
    nav.fillStyle = '#b6cee6'
    nav.font = '32px system-ui'
    nav.fillText('Arrival  ' + schedule[stops.indexOf(destination)].time, 256, 224)
    signMap.needsUpdate = navMap.needsUpdate = true
  }
  function update(speed, time) {
    const ctx = gauges
    ctx.fillStyle = '#07101b'
    ctx.fillRect(0, 0, 1024, 324)
    dial(ctx, 167, speed, 120, 20, 'km/h')
    dial(ctx, 857, 1.5, 4, 1, 'RPM × 1000')
    ctx.fillStyle = '#9ddfff'
    ctx.font = 'bold 29px system-ui'
    ctx.fillText(time, 512, 44)
    ctx.fillStyle = '#f6fbff'
    ctx.font = 'bold 102px system-ui'
    ctx.fillText(speed, 478, 132)
    ctx.font = 'bold 27px system-ui'
    ctx.fillText('km/h', 592, 151)
    ctx.font = 'bold 26px system-ui'
    ctx.fillStyle = '#8be0c4'
    ctx.fillText('D   ·   4', 512, 207)
    ctx.fillStyle = '#d7e7f0'
    ctx.font = 'bold 25px system-ui'
    ctx.fillText('Fuel  76%', 411, 273)
    ctx.fillText('Coolant  86°C', 628, 273)
    ctx.fillStyle = '#50d8ba'
    ctx.fillRect(350, 294, 118, 6)
    ctx.fillRect(550, 294, 139, 6)
    gaugesMap.needsUpdate = true
  }
  return { route, update }
}
