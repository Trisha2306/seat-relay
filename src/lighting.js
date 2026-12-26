import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { daylight } from './landscape.js'

// Generate the weave once, with matching albedo, normal and roughness maps.
export function upholstery() {
  const size = 128
  const pixels = size * size
  const color = new Uint8Array(pixels * 4)
  const normal = new Uint8Array(pixels * 4)
  const roughness = new Uint8Array(pixels * 4)
  const height = new Float32Array(pixels)
  for (let i = 0; i < pixels; i++) {
    const x = i % size, y = Math.floor(i / size)
    const thread = Math.cos(x*Math.PI/2) * Math.cos(y*Math.PI/2)
    const rib = Math.sin((x+y)*Math.PI/4)
    const fleck = Math.sin(i*13.78)*Math.cos(i*37.93)
    height[i] = thread*.4 + rib*.17 + fleck*.12
    const shade = 1 + height[i]*.16
    color.set([43*shade, 65*shade, 91*shade, 255], i*4)
    roughness.set([0, 208 + height[i]*48, 0, 255], i*4)
  }
  for (let i = 0; i < pixels; i++) {
    const dx = height[i] - height[(i+1)%pixels]
    const dy = height[i] - height[(i+size)%pixels]
    normal.set([128+dx*44,128+dy*44,245,255], i*4)
  }
  function texture(data) {
    const map = new THREE.DataTexture(data, size, size)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(5, 6)
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    return map
  }
  const map = texture(color)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map, normalMap: texture(normal),
    roughnessMap: texture(roughness), roughness: .98, normalScale: new THREE.Vector2(.45,.45) })
}

export function rearMirror() {
  const mirror = new Reflector(new THREE.PlaneGeometry(.36,.095), {
    color: 0x8c939c, textureWidth: 256, textureHeight: 128, multisample: 0, clipBias: .002
  })
  mirror.position.set(0,1.75,-7.928)
  mirror.rotation.set(.055,.11,0)
  return mirror
}

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy,0.,1.);
  }`

// A depth-limited scattering pass integrates light inside the cabin volume.
// The window mullions interrupt the shafts and the seat backs occlude them.
const grade = `
  varying vec2 vUv;
  uniform sampler2D image, depth, glow;
  uniform mat4 inverseProjection, cameraWorld;
  uniform vec3 lightDirection, lightColor;
  uniform float exposure, scattering;
  float volume(vec3 target) {
    vec3 eye = cameraWorld[3].xyz;
    vec3 ray = target - eye;
    float distance = min(length(ray), 9.);
    vec3 stepRay = normalize(ray) * distance / 12.;
    float density = 0.;
    for (int i = 0; i < 12; ++i) {
      vec3 p = eye + stepRay * (float(i)+.5);
      float travel = (p.x+1.2)/max(.1,-lightDirection.x);
      vec3 entry = p + lightDirection*travel;
      float gap = abs(mod(entry.z+7.02+1.04,2.08)-1.04);
      float aperture = smoothstep(.1,.27,gap) * smoothstep(.79,.97,entry.y)
        * (1.-smoothstep(1.63,1.79,entry.y));
      float inside = step(abs(p.x),1.2)*step(abs(p.z),7.35)*step(.05,p.y)*step(p.y,2.);
      density += aperture * inside * smoothstep(.8,1.4,p.y);
    }
    return density * distance / 12.;
  }
  void main() {
    float z = texture2D(depth,vUv).r;
    vec4 point = inverseProjection * vec4(vUv*2.-1.,z*2.-1.,1.);
    vec3 world = (cameraWorld * vec4(point.xyz/point.w,1.)).xyz;
    vec3 rgb = texture2D(image,vUv).rgb;
    // Small depth discontinuities darken folds, seams and the base of each seat.
    if (length(point.xyz/point.w) < 13.) {
      float ao = 0.;
      for (int i = 0; i < 8; ++i) {
        float a = float(i)*.7854;
        vec2 p = vUv + vec2(cos(a),sin(a)) * (.003 + .001*float(i));
        float other = texture2D(depth,p).r;
        float delta = (z-other) / max(1e-5,1.-z);
        ao += smoothstep(.005,.08,delta) * (1.-smoothstep(.16,.62,delta));
      }
      rgb *= 1. - ao*.062;
    }
    vec3 bloom = textureLod(glow,vUv,1.5).rgb*.17 + textureLod(glow,vUv,3.).rgb*.21
      + textureLod(glow,vUv,4.5).rgb*.13;
    rgb += bloom + lightColor * volume(world) * scattering;
    rgb *= exposure;
    rgb = (rgb*(2.51*rgb+.03))/(rgb*(2.43*rgb+.59)+.14);
    rgb = mix(vec3(dot(rgb,vec3(.2126,.7152,.0722))),rgb,1.05);
    rgb *= vec3(1.012,1.,.985) * (1.-.14*dot(vUv-.5,vUv-.5));
    gl_FragColor = vec4(max(rgb,vec3(0.)),1.);
    #include <colorspace_fragment>
  }`

export function optics(renderer, scene, camera) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    return { draw: () => renderer.render(scene, camera), resize() {}, light() {}, dispose() {} }
  }
  const frame = new THREE.WebGLRenderTarget(1,1, {
    type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1,1)
  })
  const bloom = new THREE.WebGLRenderTarget(1,1, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter
  })
  const bright = new THREE.ShaderMaterial({
    uniforms: { image: { value: frame.texture } }, vertexShader,
    fragmentShader: `
      uniform sampler2D image;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(image,vUv).rgb;
        gl_FragColor = vec4(max(c-vec3(1.15),0.),1.);
      }`
  })
  const final = new THREE.ShaderMaterial({
    vertexShader, fragmentShader: grade,
    uniforms: {
      image: { value: frame.texture }, depth: { value: frame.depthTexture }, glow: { value: bloom.texture },
      inverseProjection: { value: camera.projectionMatrixInverse }, cameraWorld: { value: camera.matrixWorld },
      lightDirection: { value: new THREE.Vector3() }, lightColor: { value: new THREE.Color() },
      exposure: { value: 1 }, scattering: { value: 0 }
    }
  })
  const quad = new FullScreenQuad(bright)
  return {
    resize() {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2())
      frame.setSize(size.x, size.y)
      bloom.setSize(Math.max(1, Math.round(size.x/3)), Math.max(1, Math.round(size.y/3)))
    },
    light(time) {
      const preset = daylight[time]
      final.uniforms.lightDirection.value.fromArray(preset.position).normalize()
      final.uniforms.lightColor.value.set(preset.sun)
      final.uniforms.exposure.value = preset.exposure
      final.uniforms.scattering.value = time === 'Night' ? 0 : time === 'Evening' || time === 'Morning' ? .052 : .026
    },
    draw() {
      renderer.setRenderTarget(frame)
      renderer.render(scene, camera)
      renderer.setRenderTarget(bloom)
      quad.material = bright
      quad.render(renderer)
      renderer.setRenderTarget(null)
      quad.material = final
      quad.render(renderer)
    },
    dispose() {
      frame.dispose()
      bloom.dispose()
      bright.dispose()
      final.dispose()
      quad.dispose()
    }
  }
}
