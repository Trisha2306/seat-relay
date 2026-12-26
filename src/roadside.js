import * as THREE from 'three'

// The same tile repeats along the route, with the wheel tracks aligned to each lane.
export function roadSurface(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  const pixels = ctx.createImageData(512, 512)
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const u = x/512
      const patch = Math.sin(x*.026 + Math.cos(y*.019))*4 + Math.sin(y*.11+x*.03)*3
      const track = Math.cos(u*8*Math.PI + .15*Math.sin(y*.021))
      const tone = 92 + patch + 5*track + (random()-.5)*43
      const index = 4*(512*y+x)
      pixels.data.set([tone,tone+1,tone+2,255],index)
    }
  }
  ctx.putImageData(pixels,0,0)
  for (let i = 0; i < 9; i++) {
    const x = random()*512, y = random()*512
    ctx.lineWidth = .7 + random()*1.1
    ctx.strokeStyle = 'rgba(30,35,36,.46)'
    ctx.beginPath()
    ctx.moveTo(x,y)
    for (let j = 0; j < 12; j++) ctx.lineTo(x+random()*9-4,y+j*3)
    ctx.stroke()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(1, 14)
  map.anisotropy = 4
  return new THREE.MeshStandardMaterial({ map, roughness: .94 })
}

export function mountainRange(radius, elevation, phase, color) {
  const rings = 24, count = 512
  const points = [], triangles = [], colors = [], uv = []
  const base = new THREE.Color(color)
  for (let j = 0; j <= rings; j++) {
    const t = j / rings
    for (let i = 0; i <= count; i++) {
      const a = i * Math.PI * 2 / count
      const r = radius + (t-.5)*52
      const spine = 1 + .38*Math.sin(a*5+phase) + .22*Math.sin(a*13-2*phase)
        + .13*Math.cos(a*25+phase) + .07*Math.sin(a*68) + .03*Math.cos(a*141)
      const variation = .05*Math.sin(a*51+t*4) + .04*Math.cos(a*94-t*6)
      const slope = Math.pow(Math.sin(t*Math.PI),.84)
      const crags = .022*Math.sin(a*175+11*t) + .018*Math.cos(a*99-9*t)
      const height = -2 + elevation*slope*(spine + variation + crags)
      points.push(Math.cos(a)*r, height, Math.sin(a)*r)
      uv.push(i/count*14, t*2)
      const tone = .64 + .27*slope + .13*Math.cos(a*64+2*t) + .09*Math.sin(a*156-t*4)
      const shade = base.clone().multiplyScalar(tone)
      shade.lerp(new THREE.Color(0x464d37), .22*(1-slope))
      colors.push(...shade.toArray())
      if (j && i) {
        const v = j*(count+1)+i
        triangles.push(v-count-2,v-count-1,v,v-count-2,v,v-1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1,
    emissive: 0x1a2d39, emissiveIntensity: .6 })
  const detail = new Uint8Array(256*256*4)
  for (let i=0; i<256*256; i++) {
    const x = i%256, y = Math.floor(i/256)
    const rock = .5 + .17*Math.sin(x*.29+Math.sin(y*.13)*2) + .13*Math.cos(y*.084+x*.076)
      + .12*Math.sin(x*.63+y*.7) + .06*Math.cos(i*57.1)
    const tone = 141 + rock*104
    detail.set([tone,tone,tone,255],4*i)
  }
  const map = new THREE.DataTexture(detail,256,256)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  material.map = map
  return new THREE.Mesh(geometry,material)
}

// Shared geometry and materials let the whole streetscape render in batches.
export function buildings(add, cube, random, span) {
  const finish = color => new THREE.MeshStandardMaterial({ color, roughness: .88 })
  const plaster = [0xd7c6ae,0xa8bfbf,0xdcb98a,0xb5b8a2].map(finish)
  const grain = new Uint8Array(128*128*4)
  for (let i = 0; i < grain.length; i+=4) {
    const tone = 209 + random()*46
    grain.set([tone,tone,tone,255], i)
  }
  const stucco = new THREE.DataTexture(grain,128,128)
  stucco.wrapS = stucco.wrapT = THREE.RepeatWrapping
  stucco.repeat.set(4,4)
  stucco.generateMipmaps = true
  stucco.minFilter = THREE.LinearMipmapLinearFilter
  stucco.needsUpdate = true
  plaster.forEach(wall => { wall.map = stucco })
  const trim = finish(0xeae5d9)
  const concrete = finish(0x8f918c)
  const roof = finish(0x9c4930)
  const dark = finish(0x493d36)
  const glass = new THREE.MeshStandardMaterial({ color: 0x324250, roughness: .34,
    emissive: 0xffbf7a, emissiveIntensity: 0 })
  const wood = finish(0x6a503b)
  const brass = finish(0xb8995b)
  const shade = finish(0x554f49)
  const tank = new THREE.CylinderGeometry(.51,.51,1,16)
  const cylinder = finish(0x25343b)
  const shadow = new THREE.MeshBasicMaterial({ color: 0x263223, transparent: true, opacity: .32, depthWrite: false })
  const wire = finish(0x24292b)

  function house(side, z, floors) {
    const x = side * (13.5 + random()*2)
    const width = 6.2 + random()*2.1
    const face = x - side*2.9
    const wall = plaster[Math.floor(random()*plaster.length)]
    const top = floors*3.12-1.1
    add(cube,shadow,x,-1.39,z,8.6,.03,width+2)
    add(cube,concrete,x,-1.19,z,6.1,.39,width+.3)
    add(cube,wall,x,(top-1.1)/2,z,5.8,top+1.1,width)
    for (let level=0; level<floors; level++) {
      const base = -1.1 + 3.12*level
      add(cube,trim,face,base+.16,z,.21,.24,width+.1)
      for (const offset of [-width*.34,0,width*.34]) {
        const door = !level && !offset
        const y = base + (door ? 1.15 : 1.7)
        const height = door ? 2.3 : 1.29
        add(cube,door ? wood : glass,face-side*.02,y,z+offset,.07,height,1.19)
        if (door) {
          add(cube,brass,face-side*.08,y,z+.44,.074,.05,.055)
          for (const s of [-1,1]) {
            add(cube,dark,face-side*.059,y+s*.51,z,.03,.77,.88)
            add(cube,wood,face-side*.077,y+s*.51,z,.035,.7,.81)
          }
        }
        for (const s of [-1,1]) {
          add(cube,trim,face-side*.065,y,z+offset+s*.618,.13,height+.12,.09)
        }
        add(cube,trim,face-side*.22,y+height/2,z+offset,.51,.135,1.56)
        add(cube,shade,face-side*.045,y+height/2-.12,z+offset,.06,.13,1.44)
        if (!door) {
          add(cube,trim,face-side*.073,y,z+offset,.08,height,.057)
          add(cube,trim,face-side*.077,y,z+offset,.082,.054,1.18)
          add(cube,concrete,face-side*.09,y-height/2,z+offset,.22,.085,1.44)
        }
      }
      for (const s of [-1,1]) {
        add(cube,glass,x,base+1.68,z+s*(width/2+.03),1.88,1.21,.07)
        add(cube,trim,x,base+2.35,z+s*(width/2+.08),2.03,.14,.25)
        add(cube,trim,x,base+1.68,z+s*(width/2+.07),.08,1.21,.058)
        add(cube,concrete,x,base+1.03,z+s*(width/2+.09),2.1,.08,.26)
      }
      if (level) {
        add(cube,concrete,face-side*.68,base+.04,z,1.5,.16,width-.45)
        add(cube,dark,face-side*1.35,base+.95,z,.042,.053,width-.45)
        for (let j=0;j<=10;j++) add(cube,dark,face-side*1.35,base+.49,z+(j/10-.5)*(width-.5),.045,.9,.039)
      }
    }
    add(cube,trim,x,top,z,6.26,.2,width+.42)
    add(cube,concrete,face-side*.046,(top-1.1)/2,z+width/2-.17,.102,top+1.1,.083)
    add(cube,shade,face-side*.013,top-.18,z,.039,.16,width)
    if (floors === 1) {
      for (let i = 0; i < 12; i++) {
        const row = i / 11
        for (const s of [-1,1]) {
          add(cube,roof,x+s*(.16+row*3.1),top+1.08-row*.97,z,.34,.135,width+.71)
        }
      }
    } else {
      for (const s of [-1,1]) {
        add(cube,wall,x+s*2.98,top+.34,z,.15,.64,width+.25)
        add(cube,wall,x,top+.34,z+s*width/2,6.1,.64,.15)
      }
      add(tank,cylinder,x+1.55,top+.86,z-1.8,1,1.32,1)
      add(cube,concrete,x+1.55,top+.22,z-1.8,1.2,.16,1.2)
    }
    for (let i=0; i<3; i++) add(cube,concrete,face-side*(.23+i*.27),-1.17-i*.08,z,.31,.16,1.8)
    add(cube,concrete,face-side*2.86,-1.37,z,4.35,.08,1.59)
  }
  for (let section=-1;section<=1;section++) {
    const base = section*span
    for (const side of [-1,1]) {
      const shift = side < 0 ? 0 : 18
      for (const offset of [-49,-37,-25,38,50]) {
        house(side,base+offset+shift,random()>.55 ? 2 : 1)
      }
      for (let i = 0; i < 6; i++) {
        const z = base-72+24*i
        const x = side*8.4
        add(cube,concrete,x,2.05,z,.14,7.2,.14)
        add(cube,trim,x,5.3,z,1.2,.075,.08)
        for (const s of [-1,1]) {
          add(cube,wire,x+s*.47,5.38,z,.095,.16,.092)
          add(cube,wire,x+s*.47,5.46,z+12,.021,.021,24)
        }
      }
    }
  }
  return glass
}
