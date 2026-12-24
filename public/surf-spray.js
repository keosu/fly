import * as T from 'three'
import { skyCode } from './surf-sky.js'

// One ring buffer of ballistic particles. The CPU only writes new ones; the GPU
// integrates drag and gravity. Mist scatters low sun, sparks add light.
export const mist = 1,
  drop = 0,
  spark = 2
export function createSpray(scene, sky, foamMap, { small }) {
  const max = small ? 3200 : 9000
  const start = new T.BufferAttribute(new Float32Array(max * 4).fill(-99), 4).setUsage(T.DynamicDrawUsage),
    velocity = new T.BufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage),
    look = new T.BufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(max * 3), 3))
  geometry.setAttribute('start', start)
  geometry.setAttribute('velocity', velocity)
  geometry.setAttribute('look', look)
  const uniforms = {
    ...sky.uniforms,
    origin: { value: new T.Vector3() },
    foamMap: { value: foamMap },
    zoom: { value: 800 },
    glow: { value: 0 },
  }
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `
      attribute vec4 start,velocity,look;
      uniform vec3 origin;uniform float clock,zoom;
      varying vec4 k;varying vec3 vPos;varying float vSize;varying vec2 vLift;
      void main(){
        float t=clock-start.w,age=t/velocity.w;
        k=vec4(age,look.y,look.z,0.);
        if(t<0.||age>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
        float drag=look.y>.5&&look.y<1.5?2.3:.55;
        vec3 p=start.xyz-origin+velocity.xyz*(1.-exp(-drag*t))/drag;
        p.y-=4.9*t*t*look.w;
        vPos=p;
        vec4 mv=viewMatrix*vec4(p,1.);
        float grow=look.y>.5&&look.y<1.5?1.+age*2.1:1.-.35*age;
        vSize=look.x*grow*zoom/max(-mv.z,.25);
        float wide=look.x*grow;
        vLift=vec2(p.y-start.y,wide);
        // Pull puffs towards the lens so that waves do not slice through them.
        mv.xyz*=max(.2,1.-wide*.5/max(length(mv.xyz),.3));
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(vSize,1.2,look.y<.5?15.:380.);
        k.w=min(1.,vSize/1.2)*smoothstep(.3,1.6,-mv.z);
      }`,
      fragmentShader: `
      varying vec4 k;varying vec3 vPos;varying float vSize;varying vec2 vLift;
      uniform sampler2D foamMap;uniform float glow;
      ${skyCode}
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=length(q)*2.,age=k.x;
        if(r>1.)discard;
        vec3 view=normalize(cameraPosition-vPos);
        float back=pow(max(dot(-view,sunDir),0.),5.);
        vec3 light=zenith+sunColor*(.17+1.15*back);
        float a;
        if(k.y<.5){
          a=smoothstep(1.,.3,r)*(1.-age*age)*.5;
          light+=sunColor*smoothstep(.4,.0,length(q+vec2(.12,.14)))*.9;
          light+=vec3(.05,.7,1.)*glow*.9;
        }else if(k.y<1.5){
          float c=cos(k.z*40.),s=sin(k.z*40.);
          vec2 w=mat2(c,s,-s,c)*q;
          float body=texture2D(foamMap,w*.5+k.z*7.).b,torn=texture2D(foamMap,w*.85+k.z*3.+age*.05).r;
          a=smoothstep(1.,.2,r)*smoothstep(.42,.95,body*.5+torn*.42+.34*(1.-r)-age*.12)*1.35;
          a*=smoothstep(0.,.07,age)*pow(1.-age,1.4)*.5;
          a*=smoothstep(-.12,.42,vLift.x/max(vLift.y,.1)-q.y+.1);
          light*=.92;
          light+=vec3(.01,.34,.7)*glow*.55;
        }else{
          a=pow(max(0.,1.-r),2.2)*(1.-age);
          gl_FragColor=vec4(mix(vec3(.1,1.1,1.6),vec3(2.2,1.2,.25),step(.5,fract(k.z*13.)))*a*k.w*2.2,0.);
          return;
        }
        a=clamp(a*k.w,0.,1.);
        vec3 col=atmosphere(light,vPos);
        gl_FragColor=vec4(col*a,a);
      }`,
    }),
  )
  points.frustumCulled = false
  points.renderOrder = 10
  points.userData.unmirrored = true
  scene.add(points)
  let head = 0,
    from = Infinity,
    to = -1
  // x and at are course coordinates, vz is positive towards the horizon.
  function emit(time, x, y, at, vx, vy, vz, life, size, kind = drop, weight = 1) {
    const i = head
    head = (head + 1) % max
    start.setXYZW(i, x, y, -at, time)
    velocity.setXYZW(i, vx, vy, -vz, life)
    look.setXYZW(i, size, kind, Math.random(), weight)
    from = Math.min(from, i)
    to = Math.max(to, i)
  }
  const rnd = (n) => (Math.random() - 0.5) * 2 * n
  // Crown and mist of a body entering or leaving the water.
  function splash(time, x, y, at, power, vx = 0, vz = 0) {
    const n = Math.round((small ? 16 : 44) * Math.min(3, power))
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        r = Math.sqrt(Math.random()) * power * 0.6
      const out = (1.2 + Math.random() * 2.6) * Math.sqrt(power)
      emit(
        time + Math.random() * 0.05,
        x + Math.cos(a) * r,
        y,
        at + Math.sin(a) * r,
        Math.cos(a) * out + vx * 0.4,
        (2.4 + Math.random() * 5.2) * Math.sqrt(power),
        Math.sin(a) * out + vz * 0.4,
        0.7 + Math.random() * 0.9,
        0.045 + Math.random() * 0.075 * Math.sqrt(power),
      )
    }
    for (let i = 0; i < n * 0.45; i++) {
      const a = Math.random() * Math.PI * 2
      emit(
        time,
        x + Math.cos(a) * power * 0.4,
        y + 0.1,
        at + Math.sin(a) * power * 0.4,
        Math.cos(a) * 2.6 * power ** 0.6 + vx * 0.3,
        (1.6 + Math.random() * 5.4) * power ** 0.6,
        Math.sin(a) * 2.6 * power ** 0.6 + vz * 0.3,
        0.8 + Math.random() * 0.9,
        (0.5 + Math.random() * 0.8) * power ** 0.7,
        mist,
        0.62,
      )
    }
  }
  return {
    emit,
    splash,
    rnd,
    flush(game, height, fov, glow) {
      uniforms.origin.value.set(game.x, 0, -game.distance)
      uniforms.zoom.value = height / (2 * Math.tan((fov * Math.PI) / 360))
      uniforms.glow.value = glow
      if (to < 0) return
      for (const a of [start, velocity, look]) {
        a.clearUpdateRanges()
        a.addUpdateRange(from * 4, (to - from + 1) * 4)
        a.needsUpdate = true
      }
      from = Infinity
      to = -1
    },
  }
}
