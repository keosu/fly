import * as T from 'three'
import { asset } from '../../engine/assets.js'
import { put } from '../../engine/mesh.js'

const C = (r, g, b) => new T.Color(r, g, b)
const rad = Math.PI / 180
// One row per sky. Colours are linear light, azimuth grows to the right of the course.
const zones = [
  {
    sky: 'day',
    sunU: 0.595,
    azimuth: -26,
    elevation: 37,
    sun: C(3.7, 3.35, 2.8),
    zenith: C(0.27, 0.46, 0.83),
    ground: C(0.02, 0.17, 0.21),
    scatter: C(0.004, 0.125, 0.15),
    deep: C(0.002, 0.03, 0.062),
    tint: C(0.74, 0.9, 1.12),
    haze: 0.0011,
    clear: 1,
    glow: 0,
    swell: 0.42,
    chop: 0.15,
    ripple: 0.02,
    white: 0.77,
    rain: 0,
    exposure: 1,
    bloom: 0.5,
    shafts: 0.3,
  },
  {
    sky: 'gold',
    sunU: 0.6072,
    azimuth: 9,
    elevation: 6.6,
    sun: C(4.7, 2, 0.55),
    zenith: C(0.34, 0.33, 0.46),
    ground: C(0.05, 0.08, 0.1),
    scatter: C(0.01, 0.046, 0.055),
    deep: C(0.005, 0.021, 0.04),
    tint: C(1.16, 0.74, 0.55),
    haze: 0.0019,
    clear: 0.12,
    glow: 0,
    swell: 0.56,
    chop: 0.17,
    ripple: 0.019,
    white: 0.82,
    rain: 0,
    exposure: 0.88,
    bloom: 0.62,
    shafts: 0.55,
  },
  {
    sky: 'storm',
    sunU: 0.44,
    azimuth: 14,
    elevation: 33,
    sun: C(0.5, 0.58, 0.64),
    zenith: C(0.27, 0.34, 0.4),
    ground: C(0.02, 0.05, 0.055),
    scatter: C(0.006, 0.062, 0.066),
    deep: C(0.004, 0.017, 0.024),
    tint: C(0.56, 0.68, 0.78),
    haze: 0.0056,
    clear: 0,
    glow: 0,
    swell: 1.12,
    chop: 0.3,
    ripple: 0.036,
    white: 0.97,
    rain: 1,
    exposure: 1.3,
    bloom: 0.6,
    shafts: 0.05,
  },
  {
    sky: 'night',
    sunU: 0.63,
    azimuth: -21,
    elevation: 19,
    sun: C(0.44, 0.62, 0.95),
    zenith: C(0.035, 0.065, 0.15),
    ground: C(0.004, 0.05, 0.075),
    scatter: C(0.0, 0.026, 0.05),
    deep: C(0.0005, 0.005, 0.017),
    tint: C(1, 1.05, 1.2),
    haze: 0.002,
    clear: 0,
    glow: 1,
    swell: 0.46,
    chop: 0.15,
    ripple: 0.017,
    white: 0.78,
    rain: 0,
    exposure: 1.35,
    bloom: 1,
    shafts: 0.1,
  },
]
const numbers = ['clear', 'glow', 'swell', 'chop', 'ripple', 'white', 'rain', 'exposure', 'bloom', 'shafts']
const direction = (azimuth, elevation) =>
  new T.Vector3(
    Math.sin(azimuth * rad) * Math.cos(elevation * rad),
    Math.sin(elevation * rad),
    -Math.cos(azimuth * rad) * Math.cos(elevation * rad),
  )

// Shared by the sky, the sea and every object, so reflections always match the horizon.
export const skyCode = `
uniform sampler2D skyA,skyB;
uniform vec4 heading;
uniform vec3 tintA,tintB,sunDir,sunColor,zenith,ground,flashDir;
uniform float haze,flash,moon,clock;
const float TAU=6.28318531;
vec3 decodeSky(sampler2D map,vec2 uv,float lod){
  vec3 c=textureLod(map,uv,lod).rgb;
  c=min(c*c,vec3(.965));
  return c/(1.-c);
}
vec3 radiance(vec3 ray,float lod){
  float h=asin(clamp(ray.y,0.,1.))/1.5707963;
  float a=atan(ray.z,ray.x)/TAU+.5;
  float v=clamp(h,.004,.996);
  vec3 col=decodeSky(skyA,vec2(a+heading.x,v),lod)*tintA*(1.-heading.z);
  if(heading.z>.001)col+=decodeSky(skyB,vec2(a+heading.y,v),lod)*tintB*heading.z;
  float near=clamp(dot(ray,sunDir),0.,1.);
  col+=sunColor*(.018*pow(near,6.)+.05*pow(near,48.));
  if(flash>.001){
    float f=max(dot(normalize(ray*vec3(1.,.6,1.)),flashDir),0.);
    col+=vec3(.62,.75,1.)*flash*(.1+1.4*pow(f,10.))*(.3+col*2.6);
  }
  return col;
}
vec3 hazeColor(vec3 ray){
  return radiance(normalize(vec3(ray.x,.035,ray.z)),5.);
}
vec3 atmosphere(vec3 col,vec3 pos){
  vec3 d=pos-cameraPosition;
  float l=length(d);
  float f=1.-exp(-l*haze-pow(l*haze*.62,2.));
  return mix(col,hazeColor(d/l),f);
}`

export async function createSky(scene, small) {
  const loader = new T.ImageBitmapLoader()
  loader.setOptions({
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
    ...(small ? { resizeWidth: 2048, resizeHeight: 512, resizeQuality: 'high' } : {}),
  })
  const maps = await Promise.all(
    zones.map(async ({ sky }) => {
      const map = new T.Texture(await loader.loadAsync(asset('skies/surf-' + sky + '.webp')))
      map.flipY = false
      map.colorSpace = T.NoColorSpace
      map.wrapS = T.RepeatWrapping
      map.needsUpdate = true
      return map
    }),
  )
  const suns = zones.map((z) => direction(z.azimuth, z.elevation))
  const headings = zones.map((z, i) => z.sunU - (Math.atan2(suns[i].z, suns[i].x) / (Math.PI * 2) + 0.5))
  const uniforms = {
    skyA: { value: maps[0] },
    skyB: { value: maps[1] },
    heading: { value: new T.Vector4() },
    tintA: { value: C(1, 1, 1) },
    tintB: { value: C(1, 1, 1) },
    sunDir: { value: new T.Vector3(0, 1, 0) },
    sunColor: { value: C(1, 1, 1) },
    zenith: { value: C(1, 1, 1) },
    ground: { value: C(1, 1, 1) },
    haze: { value: 0 },
    flash: { value: 0 },
    flashDir: { value: new T.Vector3(0, 0, -1) },
    moon: { value: 0 },
    clock: { value: 0 },
  }
  // Values that other modules read each frame.
  const state = {
    uniforms,
    scatter: C(0, 0, 0),
    deep: C(0, 0, 0),
    weights: [1, 0, 0, 0],
    flash: 0,
    thunder: 0,
  }
  const dome = put(
    scene,
    new T.SphereGeometry(1, 48, 24),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;
      void main(){v=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
      fragmentShader: `varying vec3 v;
      ${skyCode}
      void main(){
        vec3 ray=normalize(v);
        vec3 col=radiance(ray,0.);
        float edge=acos(clamp(dot(ray,sunDir),-1.,1.));
        float disc=smoothstep(.0135,.0112,edge);
        col+=sunColor*disc*mix(5.5,1.9,moon)*smoothstep(-.004,.012,ray.y);
        // Sea haze thickens in the last few degrees above the waterline.
        float mist=exp(-max(ray.y,0.)*mix(34.,15.,clamp(haze*180.,0.,1.)));
        col=mix(col,hazeColor(ray),mist);
        gl_FragColor=vec4(col,1.);
      }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = -20

  const bolts = lightning(scene, uniforms)
  let strike = -9,
    next = 2.5,
    last = 0
  function update(weights, time) {
    const order = [0, 1, 2, 3].sort((a, b) => weights[b] - weights[a])
    const [a, b] = order
    const share = weights[b] / Math.max(1e-5, weights[a] + weights[b])
    const mix = (key) => zones[a][key] * (1 - share) + zones[b][key] * share
    const blend = (target, key) => target.copy(zones[a][key]).lerp(zones[b][key], share)
    uniforms.skyA.value = maps[a]
    uniforms.skyB.value = maps[b]
    uniforms.heading.value.set(headings[a], headings[b], share, 0)
    uniforms.tintA.value.copy(zones[a].tint)
    uniforms.tintB.value.copy(zones[b].tint)
    uniforms.sunDir.value.copy(suns[a]).lerp(suns[b], share).normalize()
    blend(uniforms.sunColor.value, 'sun')
    blend(uniforms.zenith.value, 'zenith')
    blend(uniforms.ground.value, 'ground')
    blend(state.scatter, 'scatter')
    blend(state.deep, 'deep')
    for (const key of numbers) state[key] = mix(key)
    uniforms.haze.value = mix('haze')
    uniforms.moon.value = weights[3]
    uniforms.clock.value = time
    state.weights = weights

    if (time < last) {
      strike = -9
      next = time + 1.5
    }
    last = time
    if (weights[2] > 0.45 && time > next) {
      strike = time
      next = time + 2.6 + Math.random() * 3.6
      const angle = (Math.random() - 0.5) * 1.5
      uniforms.flashDir.value.set(Math.sin(angle), 0.36, -Math.cos(angle)).normalize()
      bolts.strike(angle)
      state.thunder++
    }
    const t = time - strike
    const flicker =
      t < 0 || t > 0.9
        ? 0
        : Math.exp(-t * 7) +
          0.75 * Math.exp(-Math.abs(t - 0.17) * 22) +
          0.4 * Math.exp(-Math.abs(t - 0.34) * 18)
    state.flash = flicker * Math.min(1, weights[2] * 1.6)
    uniforms.flash.value = state.flash * 1.5
    bolts.update(state.flash)
    uniforms.zenith.value.r += state.flash * 0.5
    uniforms.zenith.value.g += state.flash * 0.62
    uniforms.zenith.value.b += state.flash * 0.85
  }
  return {
    state,
    uniforms,
    update,
    dome,
    dispose() {
      for (const map of maps) {
        map.image.close?.()
        map.dispose()
      }
    },
  }
}

// Branching bolt strips far behind the sea stacks. They are rebuilt for every strike.
function lightning(scene) {
  const max = 420
  const positions = new Float32Array(max * 6 * 3),
    across = new Float32Array(max * 6)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('across', new T.BufferAttribute(across, 1))
  const material = new T.ShaderMaterial({
    uniforms: { power: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader:
      'attribute float across;varying float a;void main(){a=across;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader:
      'varying float a;uniform float power;void main(){float d=1.-abs(a);gl_FragColor=vec4(vec3(.55,.72,1.)*power*(pow(d,9.)*26.+d*d*.7),1.);}',
  })
  const mesh = put(scene, geometry, material)
  mesh.frustumCulled = false
  mesh.visible = false
  let n = 0
  const segment = (a, b, width) => {
    if (n >= max) return
    const dx = b.x - a.x,
      dy = b.y - a.y
    const length = Math.hypot(dx, dy) || 1
    const ox = (-dy / length) * width,
      oy = (dx / length) * width
    const quad = [
      [a.x - ox, a.y - oy, a.z, -1],
      [a.x + ox, a.y + oy, a.z, 1],
      [b.x + ox, b.y + oy, b.z, 1],
      [a.x - ox, a.y - oy, a.z, -1],
      [b.x + ox, b.y + oy, b.z, 1],
      [b.x - ox, b.y - oy, b.z, -1],
    ]
    quad.forEach(([x, y, z, s], i) => {
      positions.set([x, y, z], (n * 6 + i) * 3)
      across[n * 6 + i] = s
    })
    n++
  }
  const branch = (x, y, z, width, depth) => {
    let p = new T.Vector3(x, y, z),
      lean = (Math.random() - 0.5) * (depth ? 1.6 : 0.5)
    const steps = depth ? 12 : 34
    for (let i = 0; i < steps && p.y > -2; i++) {
      const q = new T.Vector3(p.x + (lean + (Math.random() - 0.5) * 2.4) * 7, p.y - 9 - Math.random() * 7, z)
      segment(p, q, width * (1 - (i / steps) * 0.5))
      if (depth < 2 && Math.random() < 0.17) branch(q.x, q.y, z, width * 0.5, depth + 1)
      p = q
    }
  }
  return {
    strike(angle) {
      n = 0
      positions.fill(0)
      branch(Math.sin(angle) * 760, 330, -Math.cos(angle) * 760, 7, 0)
      geometry.attributes.position.needsUpdate = geometry.attributes.across.needsUpdate = true
    },
    update(power) {
      mesh.visible = power > 0.02
      material.uniforms.power.value = power
    },
  }
}

// Wet, sunlit surface used by animals, rocks, ships and the rider. The specular
// term samples the same sky as the water. `bend` animates swimming bodies on the GPU.
export function surface(air, options = {}) {
  const {
    map,
    normalMap,
    emissiveMap,
    detail,
    color = 0xffffff,
    emissive = 0x000000,
    rough = 0.35,
    wet = 0.55,
    normalScale = 1,
    bend = '',
    vertex = '',
    cutout = false,
    side = T.FrontSide,
    vertexColors = false,
    rimGlow = 0,
    through = 0,
    uniforms = {},
    defines = {},
  } = options
  const flags = { ...defines }
  if (map) flags.MAP = 1
  if (normalMap) flags.NORMALS = 1
  if (emissiveMap) flags.LAMP = 1
  if (detail) flags.DETAIL = 1
  if (cutout) flags.CUTOUT = 1
  if (side === T.DoubleSide) flags.TWO_SIDED = 1
  if (vertexColors) flags.TINTED = 1
  return new T.ShaderMaterial({
    defines: flags,
    side,
    vertexColors,
    uniforms: {
      ...air,
      base: { value: map || null },
      relief: { value: normalMap || null },
      lamp: { value: emissiveMap || null },
      stone: { value: detail || null },
      tone: { value: new T.Color(color) },
      emission: { value: new T.Color(emissive) },
      rough: { value: rough },
      wet: { value: wet },
      bump: { value: normalScale },
      rimGlow: { value: rimGlow },
      through: { value: through },
      waterline: { value: -1e4 },
      ...uniforms,
    },
    vertexShader: `
    varying vec2 vUv;varying vec3 vPos,vNormal2,vLocal;varying vec3 vTint;varying vec4 vData;
    uniform float clock;
    #ifdef USE_INSTANCING
      attribute vec4 data;
    #endif
    ${vertex}
    void main(){
      vec3 p=position,n=normal;
      vec4 info=vec4(0.);
      #ifdef USE_INSTANCING
        info=data;
      #endif
      vLocal=position;
      ${bend}
      #ifdef USE_INSTANCING
        p=(instanceMatrix*vec4(p,1.)).xyz;
        mat3 im=mat3(instanceMatrix);
        n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
      #endif
      vec4 w=modelMatrix*vec4(p,1.);
      vPos=w.xyz;
      vUv=uv;
      vData=info;
      vNormal2=normalize(mat3(modelMatrix)*n);
      vTint=vec3(1.);
      #ifdef TINTED
        vTint=color;
      #endif
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
    fragmentShader: `
    varying vec2 vUv;varying vec3 vPos,vNormal2,vLocal;varying vec3 vTint;varying vec4 vData;
    uniform sampler2D base,relief,lamp,stone;
    uniform vec3 tone,emission;
    uniform float rough,wet,bump,rimGlow,through,waterline;
    ${skyCode}
    void main(){
      vec4 albedo=vec4(tone*vTint,1.);
      #ifdef MAP
        vec4 tex=texture2D(base,vUv);
        #ifdef CUTOUT
          if(tex.a<.45)discard;
        #endif
        albedo.rgb*=tex.rgb;
      #endif
      vec3 n=normalize(vNormal2);
      #ifdef TWO_SIDED
        if(!gl_FrontFacing)n=-n;
      #endif
      vec3 view=normalize(cameraPosition-vPos);
      #ifdef NORMALS
        // Screen-space tangent frame, so the packed meshes need no tangent attribute.
        vec3 q0=dFdx(vPos),q1=dFdy(vPos);
        vec2 s0=dFdx(vUv),s1=dFdy(vUv);
        vec3 q1p=cross(q1,n),q0p=cross(n,q0);
        vec3 tangent=q1p*s0.x+q0p*s1.x,bitangent=q1p*s0.y+q0p*s1.y;
        float scale=inversesqrt(max(max(dot(tangent,tangent),dot(bitangent,bitangent)),1e-12));
        vec3 m=texture2D(relief,vUv).xyz*2.-1.;
        m.xy*=bump;
        n=normalize(mat3(tangent*scale,bitangent*scale,n)*m);
      #endif
      float gloss=rough,sheen=wet,occlusion=1.;
      #ifdef DETAIL
        // Triplanar grain keeps large scans crisp. The splash zone is dark and glossy.
        vec3 w=pow(abs(n),vec3(4.));w/=dot(w,vec3(1.));
        vec3 g=vPos*.42+vData.yzw*7.;
        float grain=texture2D(stone,g.zy).g*w.x+texture2D(stone,g.xz).g*w.y+texture2D(stone,g.xy).g*w.z;
        float fine=texture2D(stone,g.zy*3.7).g*w.x+texture2D(stone,g.xz*3.7).g*w.y+texture2D(stone,g.xy*3.7).g*w.z;
        albedo.rgb*=.5+4.*mix(grain,fine,.4);
        float line=vData.x;
        float damp=1.-smoothstep(line+.35,line+1.9+grain*1.6,vPos.y);
        float weed=(1.-smoothstep(line-.1,line+.95+grain*2.2,vPos.y))*smoothstep(-.35,.5,n.y+grain);
        albedo.rgb*=mix(1.,.52,damp);
        albedo.rgb=mix(albedo.rgb,vec3(.017,.037,.012)*(1.+3.*fine),weed*.72);
        gloss=mix(.72,.17,damp);
        sheen=mix(.12,.95,damp);
        occlusion=mix(.55,1.,smoothstep(line-.4,line+1.6,vPos.y));
      #endif
      float nl=dot(n,sunDir),nv=clamp(dot(n,view),.03,1.);
      float wrap=max(0.,(nl+.18)/1.18);
      vec3 ambient=mix(ground,zenith,smoothstep(-.85,.9,n.y))*occlusion;
      vec3 col=albedo.rgb*(sunColor*wrap*.92+ambient*1.25);
      col+=albedo.rgb*sunColor*through*(pow(max(dot(-view,sunDir),0.),3.)*.85+max(-nl,0.)*.5);
      vec3 h=normalize(sunDir+view);
      float a=gloss*gloss,nh=max(dot(n,h),0.);
      float dd=nh*nh*(a*a-1.)+1.;
      float spec=a*a/(3.1416*dd*dd)*.25/mix(.35,1.,nv);
      float fresnel=.035+.965*pow(1.-nv,5.);
      vec3 ray=reflect(-view,n);
      vec3 mirror=ray.y>0.?radiance(ray,1.5+gloss*7.):mix(hazeColor(ray)*.55,ground,min(1.,-ray.y*2.5));
      col+=mirror*fresnel*sheen*occlusion*1.35;
      col+=sunColor*min(spec,22.)*max(nl,0.)*(.04+fresnel)*sheen*3.;
      vec3 lit=emission;
      #ifdef LAMP
        lit*=texture2D(lamp,vUv).rgb;
      #endif
      col+=lit;
      col+=vec3(.03,.62,1.)*rimGlow*pow(1.-nv,2.6)*moon;
      gl_FragColor=vec4(atmosphere(col,vPos),1.);
    }`,
  })
}
