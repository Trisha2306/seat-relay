import * as THREE from 'three'
import { buildings, mountainRange, roadSurface } from './roadside.js'

export const daylight = {
  Morning: { sky: 0x6bade1, haze: 0xf1c4a1, sun: 0xffca8a, position: [-.82, .22, -.5], ambient: 1.46, direct: 2.7, exposure: 1.06 },
  Day: { sky: 0x4d98dc, haze: 0xb4d3e3, sun: 0xfff1d8, position: [-.72, .55, -.42], ambient: 1.64, direct: 3.2, exposure: 1.04 },
  Evening: { sky: 0x596c9d, haze: 0xf7a473, sun: 0xffa65c, position: [-.77, .12, -.65], ambient: 1.15, direct: 2.55, exposure: 1.1 },
  Night: { sky: 0x071638, haze: 0x203a60, sun: 0xc1d6f7, position: [.74, .45, -.48], ambient: .38, direct: .29, exposure: 1 }
}

function skyDome() {
  return new THREE.Mesh(new THREE.SphereGeometry(260, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      sky: { value: new THREE.Color() }, haze: { value: new THREE.Color() },
      sun: { value: new THREE.Color() }, direction: { value: new THREE.Vector3() },
      night: { value: 0 }
    },
    vertexShader: `
      varying vec3 directionToSky;
      void main() {
        directionToSky = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 directionToSky;
      uniform vec3 sky, haze, sun, direction;
      uniform float night;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(17.1, 51.5))) * 4329.34); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
          mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(directionToSky);
        float height = max(.0, d.y);
        float alignment = max(dot(d,direction),0.);
        vec3 color = mix(haze, sky, smoothstep(.0,.61,height));
        vec2 p = d.xz / max(.035, height) * 2.5;
        float cloud = noise(p)*.52 + noise(p*2.15)*.27 + noise(p*4.4)*.14 + noise(p*9.3)*.07;
        color += smoothstep(.48,.71,cloud)*smoothstep(.02,.16,height)*mix(haze, sun,.3)*(.61-.59*night);
        color += sun * (pow(alignment,16.)*.37 + pow(alignment,142.)*.72 + smoothstep(.9996,.99978,alignment)*4.);
        float star = hash(floor(d.xz*600.));
        color += night * smoothstep(.9985,1.,star)*smoothstep(.12,.34,height);
        gl_FragColor = vec4(color, 1.);
      }`
  }))
}

// A palm crown is one mesh. Each frond has a curved spine and a serrated edge.
function crown() {
  const points = [], colors = [], indices = []
  for (let leaf = 0; leaf < 16; leaf++) {
    const angle = leaf * 2.4
    const length = 1.3 + .49 * Math.sin(leaf * 9)
    const spread = 1 - leaf / 23
    for (let segment = 0; segment <= 14; segment++) {
      const t = segment / 14
      const radius = t * length * spread
      const y = (1.2 - spread) * t - t*t * (spread + .15) + .34 * Math.sin(Math.PI*t)
      const width = .24 * Math.sin(Math.PI*t) * (segment % 2 ? 1 : .55)
      for (const side of [-1, 0, 1]) {
        points.push(Math.cos(angle)*radius - side*width*Math.sin(angle), y - Math.abs(side)*width,
          Math.sin(angle)*radius + side*width*Math.cos(angle))
        const tint = new THREE.Color(side ? 0x4e732f : 0x82933b).multiplyScalar(.67 + .5*t)
        colors.push(...tint.toArray())
      }
      const j = points.length/3 - 3
      if (segment) for (let k = j; k < j+2; k++) indices.push(k-3,k,k+1,k-3,k+1,k-2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function foliageMaterial(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  // Branches and leaves are generated once and shared by all the crowns.
  for (let branch = 0; branch < 90; branch++) {
    const angle = branch * 2.4
    const radius = 40 + random() * 160
    const x = 256 + Math.cos(angle)*radius
    const y = 256 + Math.sin(angle)*radius
    const brightness = 19 + (1-y/512)*24 + random()*13
    for (let i = 0; i < 140; i++) {
      const a = random()*Math.PI*2
      const d = Math.sqrt(random())*53
      ctx.fillStyle = 'hsl(' + (81+random()*28) + ' 44% ' + (brightness+random()*14-15) + '%)'
      ctx.beginPath()
      ctx.ellipse(x + Math.cos(a)*d, y + Math.sin(a)*d, 3 + random()*6, 1.5 + random()*2.6, a, 0, 2*Math.PI)
      ctx.fill()
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, alphaTest: .36, roughness: .95 })
}

export function landscape(scene) {
  const sky = skyDome()
  const hills = [
    mountainRange(208, 52, 3, 0x7090a9),
    mountainRange(147, 24, 1, 0x507b81),
    mountainRange(87, 8, 0, 0x355847)
  ]
  scene.add(sky, ...hills)
  scene.fog = new THREE.FogExp2(0xb9d0dd, .0055)
  const road = new THREE.Group()
  scene.add(road)
  const span = 144
  let seed = 37
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const surface = color => new THREE.MeshStandardMaterial({ color, roughness: .93 })
  const ground = new THREE.PlaneGeometry(250, 350, 100, 104)
  const vertices = ground.attributes.position
  const shades = []
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), z = vertices.getY(i)
    const slope = Math.max(0, Math.abs(x) - 19)
    vertices.setZ(i, Math.min(1, slope*.05) * (2.3*Math.sin(x*.11 + z*.034) + .84*Math.sin(z*.18)))
    shades.push(...new THREE.Color(0x506b27).multiplyScalar(.7 + random()*.65).toArray())
  }
  ground.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3))
  ground.computeVertexNormals()
  const field = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true }))
  field.rotation.x = -Math.PI/2
  field.position.y = -1.43
  scene.add(field)
  const asphalt = roadSurface(random)
  const white = surface(0xede9db), steel = surface(0x9ca4a7)
  const shoulder = surface(0x9a876d), gutter = surface(0x8b8b7c)
  const stripes = new THREE.BoxGeometry(1,1,1)
  const trunk = new THREE.CylinderGeometry(.07, .13, 1, 8)
  const leaves = crown()
  const leafMaterial = foliageMaterial(random)
  const bush = new THREE.PlaneGeometry(2, 2)
  const shadow = new THREE.CircleGeometry(1, 16)
  shadow.rotateX(-Math.PI/2)
  const shade = new THREE.MeshBasicMaterial({ color: 0x1e2a19, opacity: .33, transparent: true, depthWrite: false })
  const shadowMap = document.createElement('canvas')
  shadowMap.width = shadowMap.height = 128
  const ctx = shadowMap.getContext('2d')
  const gradient = ctx.createRadialGradient(64,64,8,64,64,64)
  gradient.addColorStop(0,'rgba(30,38,43,.55)')
  gradient.addColorStop(1,'rgba(30,38,43,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0,0,128,128)
  const roadShadow = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(shadowMap), transparent: true, depthWrite: false, opacity: .58
  })
  const patch = new THREE.PlaneGeometry(1,1)
  patch.rotateX(-Math.PI/2)
  const grass = new THREE.BufferGeometry()
  const blades = []
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.4
    const x = Math.cos(angle), z = Math.sin(angle)
    const height = .5 + random()*.57
    blades.push(x*.09-z*.05,0,z*.09+x*.05,x*.09+z*.05,0,z*.09-x*.05,x*.31,height,z*.31)
  }
  grass.setAttribute('position', new THREE.Float32BufferAttribute(blades,3))
  grass.computeVertexNormals()
  const greens = surface(0xffffff)
  greens.side = THREE.DoubleSide
  const bark = surface(0x79614c)
  const palms = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true })
  const lamps = new THREE.MeshStandardMaterial({ color: 0xebe5da, emissive: 0xffbf79 })
  const groups = new Map()
  const matrix = new THREE.Matrix4()
  function add(geometry, material, x,y,z,w,h,d,angle = 0, color = null) {
    if (!groups.has(material)) groups.set(material, new Map())
    const shapes = groups.get(material)
    if (!shapes.has(geometry)) shapes.set(geometry, [])
    matrix.makeRotationY(angle).scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z)
    shapes.get(geometry).push({ matrix: matrix.clone(), color })
  }
  function canopy(x,y,z,w,h,shade) {
    for (let i = 0; i < 3; i++) {
      add(bush,leafMaterial,x,y,z,w,h,w,i*Math.PI/3,shade)
    }
  }
  const houseWindows = buildings(add, stripes, random, span)
  const distanceRoad = new THREE.Mesh(new THREE.BoxGeometry(7.4,.06,410),asphalt)
  distanceRoad.position.set(1.65,-1.31,0)
  scene.add(distanceRoad)
  for (let section = -1; section <= 1; section++) {
    const base = section * span
    add(stripes,asphalt,1.65,-1.31,base,7.4,.1,span)
    for (let i = 0; i < 24; i++) {
      const z = base-span/2+i*6
      add(stripes,white,1.65,-1.252,z,.12,.015,3)
      add(stripes,lamps,1.65,-1.244,z+2.6,.09,.019,.12)
    }
    for (const side of [-1,1]) {
      const edge = 1.65 + side * 3.5
      add(stripes,white,edge,-1.25,base,.12,.02,span)
      add(stripes,shoulder,edge+side*1.55,-1.34,base,2.75,.13,span)
      add(stripes,gutter,edge+side*2.74,-1.215,base,.23,.218,span)
      add(stripes,steel,edge+side*.59,-.69,base,.1,.22,span)
      add(stripes,steel,edge+side*.55,-.694,base,.05,.06,span)
      for (let i = 0; i < 48; i++) {
        const z = base - span/2 + 3*i
        const buildingZone = side < 0 ? (i >= 5 && i <= 18 || i >= 34 && i <= 43)
          : (i >= 12 && i <= 26 || i >= 42)
        if (i%4 === 0) {
          add(stripes,gutter,edge+side*2.69,-1.105,z,.17,.016,.65)
          add(stripes,steel,edge+side*.62,-.83,z,.13,.037,.11)
        }
        add(stripes,steel,edge+side*.59,-1.01,z,.1,.83,.1)
        if (!(i % 3)) add(stripes,lamps,edge+side*.525,-.65,z,.04,.09,.13)
        const x = edge + side*(3.4 + random()*2.6)
        const size = .47 + random()*.66
        if (!buildingZone || i%4 === 0) canopy(x,-.84,z,size*1.58,size*1.07,new THREE.Color(0xb3d69a).multiplyScalar(.65+random()*.42))
        add(shadow,shade,x,-1.32,z,size*1.7,1,size*1.35)
        if (!buildingZone && i%3 === 1) {
          const scale = 1.3 + random() * 1.9
          const x = side*(10 + random()*9)
          add(trunk,bark,x,.12,z,2.2,3.2,2.2)
          for (let j = 0; j < 4; j++) {
            canopy(x+Math.sin(j*2)*scale*.45,2+random()*1.5,z+Math.cos(j*2)*scale*.54,
              scale,scale*.95,new THREE.Color(0x98bf85).multiplyScalar(.55+random()*.65))
          }
        }
        if (i%2 === 0 && (!buildingZone || i%6 === 0)) {
          const treeX = side*(8.5+random()*2.2)
          const height = 3.5 + random()*4.2
          add(trunk,bark,treeX,height/2-1.4,z,1,height,1)
          add(shadow,shade,treeX,-1.37,z,1.85,1,1.46)
          if (side < 0) add(patch, roadShadow, .32,-1.236,z+3,9,1,5.6,.42)
          add(leaves,palms,treeX,height-1.4,z,1.5,1.5,1.5,random()*6)
        }
        if (i%8 === 0) {
          const pole = edge + side*.99
          add(stripes,steel,pole,1.21,z,.085,5.35,.085)
          add(stripes,steel,pole-side*.54,3.84,z,1.16,.06,.09)
          add(stripes,lamps,pole-side*1.08,3.78,z,.32,.09,.16)
        }
      }
      for (let i = 0; i < 280; i++) {
        const height = .2 + random()*.56
        add(grass,greens,edge+side*(2.99+random()*3.1),-1.39,base-span/2+random()*span,
          1,height,1,random()*6,new THREE.Color().setHSL(.18+random()*.1,.55,.22+random()*.14))
      }
    }
  }
  for (const [material, shapes] of groups) for (const [geometry, instances] of shapes) {
    const mesh = new THREE.InstancedMesh(geometry,material,instances.length)
    instances.forEach(({matrix,color},i) => {
      mesh.setMatrixAt(i,matrix)
      if (color) mesh.setColorAt(i,color)
    })
    road.add(mesh)
  }
  let distance = 0
  return {
    advance(seconds, speed) {
      distance = (distance + seconds*speed/3.6) % span
      road.position.z = distance - span/2
    },
    light(time) {
      const preset = daylight[time]
      const u = sky.material.uniforms
      u.sky.value.set(preset.sky)
      u.haze.value.set(preset.haze)
      u.sun.value.set(preset.sun)
      u.direction.value.fromArray(preset.position).normalize()
      u.night.value = Number(time === 'Night')
      scene.fog.color.set(preset.haze)
      if (time === 'Morning') scene.fog.color.lerp(new THREE.Color(0x9bbfd9), .62)
      const brightness = time === 'Night' ? .19 : time === 'Evening' ? .72 : 1
      field.material.color.setScalar(brightness)
      greens.color.setScalar(brightness)
      leafMaterial.color.setScalar(brightness)
      palms.color.setScalar(brightness)
      asphalt.color.setScalar(time === 'Night' ? .48 : 1)
      houseWindows.emissiveIntensity = time === 'Night' ? .86 : time === 'Evening' ? .23 : 0
      white.color.set(0xede9db).multiplyScalar(time === 'Night' ? .5 : 1)
      roadShadow.opacity = time === 'Night' ? .1 : .55
      lamps.emissiveIntensity = time === 'Night' ? 6 : time === 'Evening' ? 1.8 : .04
      hills.forEach(hill => {
        hill.material.color.setScalar(time === 'Night' ? .34 : .74)
        hill.material.emissiveIntensity = time === 'Night' ? .1 : .6
      })
    }
  }
}
