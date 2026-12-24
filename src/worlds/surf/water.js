import * as T from 'three'
import { asset } from '../../engine/assets.js'
import { put } from '../../engine/mesh.js'
import { skyCode } from './sky.js'

// Three periodic wave fields. The GPU sums every wave into textures once per frame.
// The CPU sums the same long waves, so boards, animals and buoys sit on the drawn surface.
const fields = [
  { size: 233, count: 26, low: 17, high: 125, spread: 0.62, chop: 1.1, tilt: 1 },
  { size: 43, count: 30, low: 2.3, high: 15, spread: 0.95, chop: 1.25, tilt: 0.95 },
  { size: 7.3, count: 30, low: 0.24, high: 2.1, spread: 1.4, chop: 0, tilt: 0.72 },
]
const wind = 0.62
function spectrum({ size, count, low, high, spread, tilt }, seed) {
  let s = seed
  const random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
  const waves = []
  let energy = 0
  for (let i = 0; i < count; i++) {
    const length = low * (high / low) ** ((i + random() * 0.8) / count)
    const angle = wind + (random() + random() + random() - 1.5) * 1.35 * spread
    const m = Math.round((size / length) * Math.sin(angle)),
      n = Math.round((size / length) * Math.cos(angle))
    if (!m && !n) continue
    const kx = (m * Math.PI * 2) / size,
      kz = (n * Math.PI * 2) / size
    const a = ((Math.PI * 2) / Math.hypot(kx, kz)) ** tilt
    energy += (a * a) / 2
    waves.push([kx, kz, a, random() * Math.PI * 2])
  }
  const scale = 1 / Math.sqrt(energy)
  for (const w of waves) w[2] *= scale
  return waves
}
fields.forEach((f, i) => {
  f.waves = spectrum(f, 91 + i * 37)
  f.omega = f.waves.map(([x, z]) => Math.sqrt(9.81 * Math.hypot(x, z)))
})

// Height of the drawn surface at an absolute course position.
export class Swell {
  constructor() {
    this.time = 0
    this.amount = [0.4, 0.1]
    this.slope = { x: 0, z: 0 }
  }
  sum(x, z, out) {
    let dx = 0,
      dy = 0,
      dz = 0,
      sx = 0,
      sz = 0
    for (let f = 0; f < 2; f++) {
      const { waves, omega, chop } = fields[f]
      const scale = this.amount[f]
      for (let i = 0; i < waves.length; i++) {
        const [kx, kz, a, phase] = waves[i]
        const angle = kx * x + kz * z - omega[i] * this.time + phase
        const s = Math.sin(angle) * a * scale
        const k = Math.sqrt(kx * kx + kz * kz)
        dy += Math.cos(angle) * a * scale
        dx -= (kx / k) * s * chop
        dz -= (kz / k) * s * chop
        sx -= kx * s
        sz -= kz * s
      }
    }
    out.x = dx
    out.y = dy
    out.z = dz
    this.slope.x = sx
    this.slope.z = sz
  }
  // x and at follow the rules module, world z is minus the travelled distance.
  height(x, at) {
    const z = -at
    const d = this.scratch || (this.scratch = { x: 0, y: 0, z: 0 })
    this.sum(x, z, d)
    this.sum(x - d.x, z - d.z, d)
    this.sum(x - d.x, z - d.z, d)
    return d.y
  }
}

const wrap = (n, size) => ((n % size) + size) % size

export function createSea(scene, sky, { small }) {
  const resolution = small ? 128 : 256
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  const quadScene = new T.Scene()
  quadScene.add(quad)
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const target = () => {
    return new T.WebGLRenderTarget(resolution, resolution, {
      count: 2,
      type: T.HalfFloatType,
      wrapS: T.RepeatWrapping,
      wrapT: T.RepeatWrapping,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: true,
      depthBuffer: false,
      anisotropy: small ? 2 : 8,
    })
  }
  const layers = fields.map((f, i) => ({
    ...f,
    targets: i < 2 ? [target(), target()] : [target()],
    flip: 0,
    material: new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        waves: { value: f.waves.map((w) => new T.Vector4(...w)) },
        clock: { value: 0 },
        amount: { value: 0 },
        size: { value: f.size },
        chop: { value: f.chop },
        white: { value: 0.3 },
        fade: { value: 0.98 },
        before: { value: null },
      },
      defines: { COUNT: f.waves.length, ...(i < 2 ? { FOAM: 1 } : {}) },
      vertexShader: 'out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
      precision highp float;
      layout(location=0) out vec4 shape;
      layout(location=1) out vec4 slope;
      in vec2 vUv;
      uniform vec4 waves[COUNT];
      uniform float clock,amount,size,chop,white,fade;
      uniform sampler2D before;
      void main(){
        vec2 p=vUv*size;
        vec3 d=vec3(0.),j=vec3(0.);
        vec2 s=vec2(0.);
        for(int i=0;i<COUNT;i++){
          vec4 w=waves[i];
          float k=length(w.xy);
          float t=dot(w.xy,p)-sqrt(9.81*k)*clock+w.w;
          float a=w.z*amount,c=cos(t)*a,n=sin(t)*a;
          vec2 h=w.xy/k;
          d+=vec3(-h.x*n*chop,c,-h.y*n*chop);
          s-=w.xy*n;
          j+=vec3(w.x*h.x,w.y*h.y,w.x*h.y)*c*chop;
        }
        vec2 stretch=max(vec2(1.)-j.xy,vec2(.25));
        float fold=stretch.x*stretch.y-j.z*j.z;
        float foam=0.;
        #ifdef FOAM
          foam=max(texture(before,vUv).z*fade,smoothstep(white,white-.3,fold));
        #endif
        shape=vec4(d,fold);
        slope=vec4(s/stretch,foam,1.);
      }`,
    }),
  }))

  // Top-down map around the rider: foam, darkening and bioluminescence.
  const fxSpan = 112
  const fx = new T.WebGLRenderTarget(small ? 512 : 1024, small ? 512 : 1024, {
    type: T.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    anisotropy: 4,
  })
  const fxScene = new T.Scene(),
    fxCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const foamMap = new T.TextureLoader().load(asset('textures/surf-foam.webp'))
  foamMap.wrapS = foamMap.wrapT = T.RepeatWrapping
  foamMap.anisotropy = 8
  const stamps = stampField(fxScene, foamMap, fxSpan)
  const trail = wakeRibbon(fxScene, foamMap, fxSpan)

  const seabed = new T.TextureLoader().load(asset('textures/coast_sand_01.webp'))
  const caustic = new T.TextureLoader().load(asset('textures/caustic.webp'))
  for (const map of [seabed, caustic]) {
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
  }
  seabed.colorSpace = T.SRGBColorSpace

  // Planar reflection of rocks, ships, animals and the rider.
  const mirror = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 0 })
  const mirrorCamera = new T.PerspectiveCamera()
  const mirrorMatrix = new T.Matrix4()

  const kickers = Array.from({ length: 3 }, () => new T.Vector4(0, 0, 0, 0))
  const uniforms = {
    ...sky.uniforms,
    shape0: { value: null },
    shape1: { value: null },
    slope0: { value: null },
    slope1: { value: null },
    slope2: { value: null },
    offset0: { value: new T.Vector2() },
    offset1: { value: new T.Vector2() },
    offset2: { value: new T.Vector2() },
    fx: { value: fx.texture },
    foamMap: { value: foamMap },
    seabed: { value: seabed },
    caustic: { value: caustic },
    mirror: { value: mirror.texture },
    mirrorMatrix: { value: mirrorMatrix },
    mirrorOn: { value: 1 },
    scatter: { value: sky.state.scatter },
    deep: { value: sky.state.deep },
    clear: { value: 1 },
    glow: { value: 0 },
    rainy: { value: 0 },
    foamShift: { value: new T.Vector2() },
    kickers: { value: kickers },
    center: { value: new T.Vector3() },
  }
  const sizes = `const vec3 SIZE=vec3(${fields.map((f) => f.size.toFixed(3)).join(',')});const float FX=${fxSpan.toFixed(1)};`
  const material = new T.ShaderMaterial({
    uniforms,
    defines: small ? { SMALL: 1 } : {},
    vertexShader: `
    ${sizes}
    uniform sampler2D shape0,shape1;
    uniform vec2 offset0,offset1;
    uniform vec4 kickers[3];
    varying vec3 vPos;varying vec2 vRest;varying float vRamp;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      vec2 q=world.xz;
      float d=distance(q,cameraPosition.xz);
      float cell=max(.12,d*.034);
      vec4 a=textureLod(shape0,(q+offset0)/SIZE.x,max(0.,log2(cell*${resolution.toFixed(1)}/SIZE.x)));
      vec4 b=textureLod(shape1,(q+offset1)/SIZE.y,max(0.,log2(cell*${resolution.toFixed(1)}/SIZE.y)));
      vec3 p=vec3(q.x,0.,q.y)+a.xyz+b.xyz*smoothstep(150.,60.,d);
      vRamp=0.;
      for(int i=0;i<3;i++){
        vec4 k=kickers[i];
        if(k.w<=0.)continue;
        float along=k.y-p.z;
        float side=smoothstep(5.2,2.6,abs(p.x-k.x));
        float up=pow(clamp(along/8.,0.,1.),1.7)*smoothstep(10.4,8.1,along);
        float r=up*side*k.w;
        p.y+=2.1*r;
        vRamp=max(vRamp,r);
      }
      vPos=p;vRest=q;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
    ${sizes}
    varying vec3 vPos;varying vec2 vRest;varying float vRamp;
    uniform sampler2D slope0,slope1,slope2,fx,foamMap,seabed,caustic,mirror;
    uniform vec2 offset0,offset1,offset2,foamShift;
    uniform mat4 mirrorMatrix;
    uniform float mirrorOn,clear,glow,rainy;
    uniform vec3 scatter,deep;
    uniform vec4 kickers[3];
    ${skyCode}
    void main(){
      vec3 toEye=cameraPosition-vPos;
      float dist=length(toEye);
      vec3 view=toEye/dist;
      vec4 a=texture2D(slope0,(vRest+offset0)/SIZE.x);
      vec4 b=texture2D(slope1,(vRest+offset1)/SIZE.y);
      vec2 r=(vRest+offset2)/SIZE.z;
      vec4 c=texture2D(slope2,r);
      // A second, rotated and stretched copy hides the repetition of short waves.
      vec2 r2=mat2(.8,.6,-.6,.8)*(vRest+foamShift)/19.7;
      vec4 e=texture2D(slope2,r2+clock*.004);
      // Capillary ripples break up mirror-smooth patches close to the board.
      vec4 g=texture2D(slope2,mat2(.36,.93,-.93,.36)*(vRest+foamShift)/2.63+vec2(clock*.031,0.));
      vec2 s=a.xy+b.xy+c.xy*.85+mat2(.8,-.6,.6,.8)*e.xy*.6+mat2(.36,-.93,.93,.36)*g.xy*.62;

      vec2 fxUv=vPos.xz/FX+vec2(.5,.8);
      vec4 mark=vec4(0.);
      if(fxUv.x>.0&&fxUv.x<1.&&fxUv.y>0.&&fxUv.y<1.){
        vec2 rim=smoothstep(vec2(0.),vec2(.06),fxUv)*smoothstep(vec2(1.),vec2(.94),fxUv);
        mark=texture2D(fx,vec2(fxUv.x,1.-fxUv.y))*rim.x*rim.y;
      }
      vec2 foamUv=vRest+foamShift;
      vec3 lace=texture2D(foamMap,foamUv*.092+s*.02).rgb;
      vec3 bubbles=texture2D(foamMap,foamUv.yx*.31-s*.03).rgb;
      float crest=a.z*.75+b.z*.62;
      float patchy=texture2D(foamMap,foamUv*.0127).b;
      crest*=mix(smoothstep(.2,.66,patchy),1.,rainy*.55);
      crest+=smoothstep(.55,1.,vRamp)*.95;
      float cover=clamp(crest+mark.r,0.,1.35);
      float pattern=lace.r*.68+bubbles.r*.22+bubbles.g*.2;
      float foam=smoothstep(1.02-cover,1.32-cover*.72,pattern+cover*.2);
      foam=clamp(foam*smoothstep(0.,.16,cover),0.,1.);
      float thin=smoothstep(.05,.9,cover)*.65;

      s*=1.-foam*.35;
      vec3 n=normalize(vec3(-s.x,1.,-s.y));
      float nv=dot(n,view);
      n=normalize(n+view*max(0.,.04-nv)*1.3);
      nv=clamp(dot(n,view),.03,1.);

      // Sub-pixel waves turn into roughness, which keeps distant glitter stable.
      float far=smoothstep(12.,420.,dist);
      float rough=mix(.045,.2,far)+rainy*.05;
      vec3 ray=reflect(-view,n);
      ray.y=abs(ray.y)+.012;
      ray=normalize(ray);
      vec3 image=radiance(ray,1.2+rough*17.);
      if(mirrorOn>.5){
        vec4 at=mirrorMatrix*vec4(vPos.x+n.x*min(dist*.22,3.6),0.,vPos.z+n.z*min(dist*.22,3.6),1.);
        vec4 m=texture2DProj(mirror,at);
        image=mix(image,m.rgb,clamp(m.a,0.,1.)*.94);
      }
      float fresnel=.02+.98*pow(1.-nv,5.*exp(-2.2*rough))/(1.+22.*pow(rough,1.5)*1.6);

      // Light entering a crest leaves towards the viewer as saturated colour.
      float high=max(0.,vPos.y+.55);
      float nl=max(dot(n,sunDir),0.);
      float back=pow(max(dot(sunDir,-view)*.5+.5,0.),4.);
      float pierce=pow(clamp(.5-.5*dot(sunDir,n),0.,1.),3.);
      vec3 body=deep*(zenith*2.1+sunColor*.35)*2.2;
      float shoalTone=texture2D(foamMap,foamUv*.0061).b*.72+texture2D(foamMap,foamUv*.019).b*.28;
      vec3 light=sunColor*(1.15*high*back*pierce*7.+.27*nv*nv+.16*nl)+zenith*(.34+.32*high);
      light*=mix(.5,1.3,smoothstep(.25,.75,shoalTone));
      vec3 col=body+scatter*light;
      col+=scatter*(sunColor*.4+zenith)*(thin*1.2+vRamp*1.6);

      #ifndef SMALL
      if(clear>.02){
        // Refract into shallow lagoons and shade the sand with moving caustics.
        float depth=mix(15.,2.1,smoothstep(.36,.76,shoalTone));
        vec3 down=refract(-view,normalize(mix(vec3(0.,1.,0.),n,.62)),.752);
        float path=min((depth+vPos.y)/max(-down.y,.2),40.);
        vec2 sand=foamUv+down.xz*path;
        vec3 floorCol=texture2D(seabed,sand*.093).rgb*texture2D(seabed,sand*.021).rgb*3.4;
        float weed=texture2D(foamMap,sand*.027).b;
        floorCol=mix(floorCol,vec3(.018,.062,.03),smoothstep(.56,.74,weed)*.85);
        vec2 cu=sand*.071;
        float ca=min(texture2D(caustic,cu+clock*.021).r,texture2D(caustic,cu.yx*1.23-clock*.017).r);
        floorCol*=(sunColor*(.46+3.4*ca)+zenith*.7);
        vec3 pass=exp(-vec3(.42,.062,.05)*(path+depth*.55));
        float seen=clear*exp(-dist*.011);
        col=mix(col,floorCol*pass+col*(1.-pass*.9),seen);
      }
      #endif
      col*=1.-mark.g*.78;
      col=mix(col,image,clamp(fresnel,0.,1.)*(1.-foam*.9));

      vec3 h=normalize(sunDir+view);
      float nh=clamp(dot(n,h),0.,1.),al=rough*rough;
      float q=nh*nh*(al*al-1.)+1.;
      float lobe=al*al/(3.1416*q*q);
      float glint=mix(1.,smoothstep(.36,.82,bubbles.g*.6+c.x*2.+.5*lace.g)*2.4,smoothstep(8.,60.,dist)*.8);
      float sf=.02+.98*pow(1.-clamp(dot(view,h),0.,1.),5.);
      col+=sunColor*(1.-rainy*.985)*min(lobe*sf*glint*.25/max(nv,.12),34.)*smoothstep(-.02,.05,nl)*(1.-foam);

      float grain=.62+.38*bubbles.g+.25*lace.r;
      vec3 white=vec3(.86,.92,.95)*grain*(sunColor*(.12+.3*nl+.22*back)+zenith*.95);
      col=mix(col,white,foam*mix(.94,.7,glow));

      // Plankton lights up wherever the water is disturbed.
      float spark=pow(bubbles.g,3.)*lace.r;
      float stir=mark.b*(.35+.9*lace.r+2.*spark)+crest*(.2+.6*lace.r)+foam*.16;
      col+=vec3(.012,.34,.92)*glow*stir*1.35+vec3(.1,.85,1.)*glow*mark.b*spark*2.6;

      // Two sweeping chevrons mark the launch face of a kicker.
      for(int i=0;i<3;i++){
        vec4 k=kickers[i];
        float along=k.y-vPos.z,side=abs(vPos.x-k.x);
        if(k.w<=0.||along<-10.||along>8.2||side>2.7)continue;
        float v=fract((along-side*.75)*.24-clock*1.15);
        float arrow=smoothstep(.0,.05,v)*smoothstep(.2,.13,v)*smoothstep(2.7,2.4,side)*smoothstep(-9.,-3.,along)*k.w;
        col+=vec3(.015,.62,.78)*arrow*(.35+.8*lace.r+.4*bubbles.g)*(1.-foam*.7);
      }
      gl_FragColor=vec4(atmosphere(col,vPos),1.);
    }`,
  })
  const surface = put(scene, fan(small), material)
  surface.frustumCulled = false
  surface.renderOrder = -5

  const swell = new Swell()
  let last = 0
  // Wave textures have to advance even in the menu, so they only depend on time.
  function simulate(renderer, time) {
    const state = sky.state
    const amounts = [state.swell, state.chop, state.ripple * (1 + state.rain * 0.4)]
    const dt = Math.min(0.1, Math.max(0, time - last))
    last = time
    layers.forEach((layer, i) => {
      const u = layer.material.uniforms
      const before = layer.targets[layer.flip]
      layer.flip = (layer.flip + 1) % layer.targets.length
      const next = layer.targets[layer.flip]
      u.clock.value = time
      u.amount.value = amounts[i]
      u.white.value = state.white + (i ? 0 : 0.06)
      u.fade.value = Math.exp(-dt * (i ? 0.85 : 0.5))
      u.before.value = layer.targets.length > 1 ? before.textures[1] : null
      quad.material = layer.material
      renderer.setRenderTarget(next)
      renderer.render(quadScene, ortho)
      uniforms['slope' + i].value = next.textures[1]
      if (i < 2) uniforms['shape' + i].value = next.textures[0]
    })
  }
  return {
    surface,
    swell,
    fx: stamps,
    trail,
    uniforms,
    mirrorTarget: mirror,
    // Rules may run several steps per frame. Call once before reading heights.
    tune(time) {
      swell.time = time
      swell.amount[0] = sky.state.swell
      swell.amount[1] = sky.state.chop
    },
    place(game, camera, ramps) {
      const x = game.x,
        z = -game.distance
      fields.forEach((f, i) => uniforms['offset' + i].value.set(wrap(x, f.size), wrap(z, f.size)))
      // 8192 texel-safe period for the hand-drawn textures below.
      uniforms.foamShift.value.set(wrap(x, 4000), wrap(z, 4000))
      // Start the fan behind the lens: steep crests pull its inner edge sideways.
      const e = camera.matrixWorld.elements,
        reach = Math.hypot(e[8], e[10]) || 1
      surface.position.set(camera.position.x + (e[8] / reach) * 6, 0, camera.position.z + (e[10] / reach) * 6)
      surface.rotation.y = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10])
      kickers.forEach((k, i) => {
        const e = ramps[i]
        if (e) k.set(e.x - x, game.distance - e.at + 8, 0, e.rise)
        else k.set(0, 0, 0, 0)
      })
      uniforms.clear.value = sky.state.clear
      uniforms.glow.value = sky.state.glow
      uniforms.rainy.value = sky.state.rain
    },
    render(renderer, camera, time, game) {
      simulate(renderer, time)
      stamps.flush(time, game)
      trail.flush(time, game)
      renderer.setRenderTarget(fx)
      renderer.setClearColor(0x000000, 0)
      renderer.clear()
      renderer.render(fxScene, fxCamera)
      if (!uniforms.mirrorOn.value) return
      reflect(renderer, camera)
    },
    resize(width, height, share) {
      mirror.setSize(Math.max(2, Math.floor(width * share)), Math.max(2, Math.floor(height * share)))
    },
    dispose() {
      for (const l of layers) {
        l.targets.forEach((t) => t.dispose())
        l.material.dispose()
      }
      for (const o of [fx, mirror, foamMap, seabed, caustic, quad.geometry]) o.dispose()
      fxScene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
    },
  }

  // Mirror the camera across the mean sea level and clip everything below it.
  function reflect(renderer, camera) {
    const from = new T.Vector3().setFromMatrixPosition(camera.matrixWorld)
    const look = new T.Vector3(0, 0, -1).transformDirection(camera.matrixWorld).add(from)
    const up = new T.Vector3(0, 1, 0).transformDirection(camera.matrixWorld)
    mirrorCamera.position.set(from.x, -from.y, from.z)
    mirrorCamera.up.set(up.x, -up.y, up.z)
    mirrorCamera.lookAt(look.x, -look.y, look.z)
    mirrorCamera.near = camera.near
    mirrorCamera.far = 700
    mirrorCamera.updateMatrixWorld()
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix)
    mirrorMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    mirrorMatrix.multiply(mirrorCamera.projectionMatrix)
    mirrorMatrix.multiply(mirrorCamera.matrixWorldInverse)
    const plane = new T.Plane(new T.Vector3(0, 1, 0), 0.12).applyMatrix4(mirrorCamera.matrixWorldInverse)
    const clip = new T.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const m = mirrorCamera.projectionMatrix.elements
    const q = new T.Vector4(
      (Math.sign(clip.x) + m[8]) / m[0],
      (Math.sign(clip.y) + m[9]) / m[5],
      -1,
      (1 + m[10]) / m[14],
    )
    clip.multiplyScalar(2 / clip.dot(q))
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z + 1
    m[14] = clip.w
    mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert()
    const hidden = []
    scene.traverse((o) => {
      if (o.visible && (o === surface || o === sky.dome || o.userData.unmirrored)) {
        hidden.push(o)
        o.visible = false
      }
    })
    renderer.setRenderTarget(mirror)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    renderer.render(scene, mirrorCamera)
    for (const o of hidden) o.visible = true
  }
}

// Fan-shaped grid with logarithmic rows: dense at the board, reaching the horizon.
function fan(small) {
  const rows = small ? 150 : 250,
    columns = small ? 120 : 210
  const positions = new Float32Array((rows + 1) * (columns + 1) * 3)
  const index = []
  for (let i = 0; i <= rows; i++) {
    const r = 1.6 * (2600 / 1.6) ** (i / rows)
    for (let j = 0; j <= columns; j++) {
      const a = (j / columns - 0.5) * 2.7
      positions.set([Math.sin(a) * r, 0, -Math.cos(a) * r], (i * (columns + 1) + j) * 3)
      if (i < rows && j < columns) {
        const p = i * (columns + 1) + j
        index.push(p, p + 1, p + columns + 1, p + 1, p + columns + 2, p + columns + 1)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setIndex(index)
  return geometry
}

const maxBlend = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: T.CustomBlending,
  blendEquation: T.MaxEquation,
  blendSrc: T.OneFactor,
  blendDst: T.OneFactor,
  side: T.DoubleSide,
}
const toMap = (span) => `
vec4 toMap(vec2 p){
  // Matches the lookup in the water shader: the rider sits near the lower edge.
  return vec4((p.x/${span.toFixed(1)}+.5)*2.-1.,1.-(p.y/${span.toFixed(1)}+.8)*2.,0.,1.);
}`

export const stampKind = { ring: 0, splash: 1, shadow: 2, alert: 3, streak: 4 }
function stampField(scene, foamMap, span) {
  const max = 160
  const geometry = new T.InstancedBufferGeometry()
  const plane = new T.PlaneGeometry(2, 2)
  geometry.index = plane.index
  geometry.setAttribute('position', plane.attributes.position)
  const place = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage),
    info = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('place', place)
  geometry.setAttribute('info', info)
  const material = new T.ShaderMaterial({
    ...maxBlend,
    uniforms: { foamMap: { value: foamMap }, clock: { value: 0 } },
    vertexShader: `
    attribute vec4 place,info;varying vec2 v;varying vec4 k;varying float aspect;
    ${toMap(span)}
    void main(){
      v=position.xy;k=info;aspect=1.;
      vec2 q=position.xy*place.z;
      float c=cos(place.w),s=sin(place.w);
      gl_Position=toMap(place.xy+mat2(c,s,-s,c)*q);
    }`,
    fragmentShader: `
    varying vec2 v;varying vec4 k;uniform sampler2D foamMap;uniform float clock;
    void main(){
      float r=length(v),a=atan(v.y,v.x);
      if(r>1.)discard;
      vec3 noise=texture2D(foamMap,v*.17+k.w*3.7).rgb;
      vec3 swirl=texture2D(foamMap,v*.34+k.w*5.1+vec2(clock*.02,0.)).rgb;
      vec4 o=vec4(0.);
      float power=k.y;
      if(k.x<.5){
        // Surf breathing around a rock. The quad is twice the rock radius.
        float breath=.5+.5*sin(clock*1.35+k.w*40.+noise.b*4.);
        float edge=.47+.13*breath+(noise.b-.5)*.24;
        o.r=smoothstep(edge+.34,edge-.04,r)*(.62+.5*swirl.r);
        float wash=.72+.18*breath;
        o.r=max(o.r,smoothstep(.1,0.,abs(r-wash-(noise.b-.5)*.2))*.62*(1.-smoothstep(.8,1.,r)));
        o.g=smoothstep(.85,.3,r)*.45;
        o.b=o.r*.9;
      }else if(k.x<1.5){
        float age=k.z,front=sqrt(age)*.86+.08;
        float fade=(1.-age)*(1.-age);
        float jag=front+(noise.b-.5)*.3+(swirl.r-.4)*.12;
        o.r=smoothstep(jag,jag*.2,r)*fade*1.25*(.4+.9*noise.r);
        o.r=max(o.r,smoothstep(.1,0.,abs(r-jag))*(1.-age)*(.35+.75*swirl.r)*smoothstep(1.,.86,r));
        o.b=o.r*1.5;
      }else if(k.x<2.5){
        o.g=exp(-dot(v,v)*3.4)*smoothstep(1.,.72,r);
      }else if(k.x<3.5){
        float ring=.9-.32*k.z;
        float dash=smoothstep(.1,.3,abs(fract(a/6.2832*12.+clock*.22)-.5));
        o.r=smoothstep(.075,.02,abs(r-ring))*dash*1.2;
        o.r=max(o.r,smoothstep(ring,.1,r)*.5*k.z*(.3+noise.r));
        o.g=smoothstep(ring,.0,r)*.75;
        o.b=o.r*1.6;
      }else{
        float across=abs(v.x);
        o.r=smoothstep(.55,.0,across)*smoothstep(1.,.2,v.y)*smoothstep(-1.,-.6,v.y)*(.45+.8*swirl.r);
        o.b=o.r;
      }
      gl_FragColor=o*power;
    }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  const queue = []
  return {
    add(kind, x, at, radius, power = 1, age = 0, seed = 0, turn = 0) {
      if (queue.length < max) queue.push([kind, x, at, radius, power, age, seed, turn])
    },
    flush(time, game) {
      material.uniforms.clock.value = time
      queue.forEach(([kind, x, at, radius, power, age, seed, turn], i) => {
        place.setXYZW(i, x - game.x, game.distance - at, radius, turn)
        info.setXYZW(i, kind, power, age, seed)
      })
      geometry.instanceCount = queue.length
      place.needsUpdate = info.needsUpdate = true
      queue.length = 0
    },
  }
}

// The wake is a ribbon through recent board positions, spreading as it ages.
function wakeRibbon(scene, foamMap, span) {
  const max = 150
  const geometry = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(max * 2 * 3), 3).setUsage(T.DynamicDrawUsage),
    info = new T.BufferAttribute(new Float32Array(max * 2 * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('info', info)
  const index = []
  for (let i = 0; i < max - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  geometry.setIndex(index)
  const material = new T.ShaderMaterial({
    ...maxBlend,
    uniforms: { foamMap: { value: foamMap } },
    vertexShader: `
    attribute vec4 info;varying vec4 k;
    ${toMap(span)}
    void main(){k=info;gl_Position=toMap(position.xy);}`,
    fragmentShader: `
    varying vec4 k;uniform sampler2D foamMap;
    void main(){
      float side=k.x,age=k.y,dist=k.z,power=k.w;
      vec3 n=texture2D(foamMap,vec2(side*.24,dist*.075)).rgb;
      vec3 m=texture2D(foamMap,vec2(side*.6+.3,dist*.21)).rgb;
      float core=exp(-side*side*mix(5.,3.2,min(1.,age*.8)))*(1.-smoothstep(.2,2.7,age));
      float arms=exp(-pow((abs(side)-.74)*7.,2.))*(1.-smoothstep(.3,2.1,age));
      float churn=(.2+1.05*n.r)*(.5+.75*m.r);
      float f=(core*1.5+arms*.9)*churn*power;
      float calm=(1.-smoothstep(.55,.95,abs(side)))*(1.-smoothstep(1.,3.2,age));
      gl_FragColor=vec4(f,calm*.12*power,(core*.8+arms*1.1+calm*.1)*(.35+.9*n.r)*power*(1.-smoothstep(1.2,3.3,age)),1.);
    }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  let points = [],
    last = null
  return {
    reset() {
      points = []
      last = null
    },
    push(time, x, at, angle, power) {
      if (last && Math.hypot(x - last.x, at - last.at) < 0.42) return
      last = {
        time,
        x,
        at,
        angle,
        power,
        run: (last?.run || 0) + (last ? Math.hypot(x - last.x, at - last.at) : 0),
      }
      points.unshift(last)
      if (points.length > max) points.pop()
    },
    flush(time, game) {
      const n = Math.min(points.length, max)
      for (let i = 0; i < n; i++) {
        const p = points[i]
        const age = Math.max(0, time - p.time)
        const wide = 0.42 + 2.1 * (1 - Math.exp(-age * 1.1)) + age * 0.35
        const ox = Math.cos(p.angle) * wide,
          oz = Math.sin(p.angle) * wide
        const x = p.x - game.x,
          z = game.distance - p.at
        pos.setXYZ(i * 2, x - ox, z - oz, 0)
        pos.setXYZ(i * 2 + 1, x + ox, z + oz, 0)
        info.setXYZW(i * 2, -1, age, p.run, p.power)
        info.setXYZW(i * 2 + 1, 1, age, p.run, p.power)
      }
      geometry.setDrawRange(0, Math.max(0, n - 1) * 6)
      pos.needsUpdate = info.needsUpdate = true
    },
  }
}
