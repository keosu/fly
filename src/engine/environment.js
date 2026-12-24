import * as T from 'three'
import { asset } from './assets.js'
import { put } from './mesh.js'

// Paths are relative to assets/, for example 'textures/caustic'.
export async function imageMap(path) {
  const tex = await new T.TextureLoader().loadAsync(asset(path + '.webp'))
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
const names = {
  gold: 'belfast_sunset_puresky',
  blue: 'kloofendal_48d_partly_cloudy_puresky',
  polar: 'galaxy',
  space: 'galaxy',
}
const skyFn = `
uniform sampler2D pano;
uniform float clock, heading;
const float TAU=6.28318531;
vec3 radiance(vec3 ray){
  float h=asin(clamp(ray.y,-1.,1.));
  float a=atan(ray.z,ray.x)+heading;
  vec2 uv=vec2(a/TAU+.5,h/3.14159265+.5);
  vec3 col=textureLod(pano,uv,0.).rgb;
  #ifdef GOLD
    col=mix(vec3(.96,.45,.26),col*vec3(1.,.79,.62),smoothstep(-.17,.06,h));
    col+=vec3(.62,.22,.056)*pow(max(dot(ray,sunDir),0.),36.);
  #endif
  #ifdef BLUE
    col=mix(vec3(.386,.65,.91),col*vec3(.81,.94,1.),smoothstep(-.04,.135,h));
  #endif
  #ifdef POLAR
    col=col*.54+vec3(.003,.024,.08);
    float v=clock*.13;
    for(int i=0;i<3;i++){
      float x=a*3.+v+float(i)*2.2;
      float base=.21+.08*sin(x)+.048*sin(3.*x+v)+.026*cos(x*7.+v)+float(i)*.137;
      float t=h-base;
      float b=smoothstep(-.04,.04,t)*exp(-max(t,0.)*5.)*(.65+.18*sin(73.*x+sin(x*8.)*6.)+.15*sin(132.*x));
      col+=b*mix(vec3(.012,.84,.54),vec3(.32,.12,.7),clamp(t*3.+.11,0.,1.))*(.45+.4*cos(x));
    }
    col+=vec3(.037,.19,.26)*exp(-abs(h)*6.);
  #endif
  return col;
}`
// The sky and its reflection use the same ray and animated aurora.
export async function environment(scene, style, forward = new T.Vector3(0, 0, -1), water = false) {
  const pano = await imageMap('skies/' + names[style])
  pano.wrapS = T.RepeatWrapping
  const sunDir = forward
    .clone()
    .setY(0)
    .normalize()
    .applyAxisAngle(new T.Vector3(0, 1, 0), -0.33)
  const heading =
    (style === 'gold' ? 0.128 : style === 'blue' ? 0.098 : 0.31) * 2 * Math.PI -
    Math.atan2(sunDir.z, sunDir.x)
  sunDir.y = style === 'gold' ? 0.068 : 0.34
  sunDir.normalize()
  const uniforms = {
    pano: { value: pano },
    clock: { value: 0 },
    heading: { value: heading },
    sunDir: { value: sunDir },
  }
  const defines = { [style.toUpperCase()]: 1 }
  const base = 'varying vec3 v; uniform vec3 sunDir;\n' + skyFn
  const sky = put(
    scene,
    new T.SphereGeometry(1, 48, 32),
    new T.ShaderMaterial({
      uniforms,
      defines,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;
      void main(){v=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww;}`,
      fragmentShader:
        base +
        `
      void main(){gl_FragColor=vec4(radiance(normalize(v)),1.);}`,
    }),
  )
  sky.renderOrder = -20
  sky.frustumCulled = false
  sky.material.addEventListener('dispose', () => pano.dispose())
  if (water) {
    const material = new T.ShaderMaterial({
      uniforms,
      defines,
      vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}`,
      fragmentShader:
        base +
        `
        void main(){
          vec2 p=v.xz;
          vec3 d=normalize(v-cameraPosition);
          float t=clock*.84;
          float w=sin(.76*p.x+.42*p.y+t)+cos(1.05*p.y-t*.65+.55*sin(p.x));
          float r=sin(p.y*2.4+.48*p.x+w+.59*t)+.6*sin(p.y*4.4-w+t*2.);
          vec3 n=normalize(vec3(w*.047,1.,r*.063));
          vec3 ray=reflect(d,n);
          float fr=.21+.62*pow(1.-abs(dot(n,d)),4.);
          vec3 col=radiance(ray)*fr+vec3(.008,.055,.089);
          #ifdef GOLD
            col+=vec3(1.,.64,.31)*pow(max(0.,dot(ray,sunDir)),450.);
            col=mix(col,vec3(.64,.31,.21),smoothstep(250.,900.,length(v-cameraPosition)));
          #endif
          gl_FragColor=vec4(col,1.);
        }`,
    })
    const lake = new T.PlaneGeometry(5600, 6900).rotateX(-Math.PI / 2).translate(0, 0, -1300)
    put(scene, lake, material)
  }
  return (time) => {
    uniforms.clock.value = time
  }
}

export function disposeScene(scene) {
  const used = new Set()
  function free(o) {
    if (!o || used.has(o)) return
    used.add(o)
    o.dispose?.()
  }
  scene.traverse((o) => {
    if (o.isInstancedMesh) free(o)
    free(o.geometry)
    for (const mat of [o.material].flat())
      if (mat) {
        for (const v of Object.values(mat)) if (v?.isTexture) free(v)
        free(mat)
      }
  })
  free(scene.background)
}
