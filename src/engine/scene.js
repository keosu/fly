import { finishLine } from '../worlds/run/city-course.js'
import * as T from 'three'
import { asset } from './assets.js'
import { landscapeSize } from '../app/landscape.js'
import { world } from '../worlds/run/course.js'
import { runner } from '../worlds/run/runner.js'
import { objects } from '../worlds/run/items.js'

export async function createScene(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: true })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(61, 1, 0.1, 205)
  scene.fog = new T.FogExp2(0x344d9b, 0.0125)
  const sky = await new T.TextureLoader().loadAsync(asset('skies/sky.webp'))
  sky.colorSpace = T.SRGBColorSpace
  scene.background = sky
  scene.add(new T.HemisphereLight(0xc6edff, 0x767bfc, 1.35))
  const sun = new T.DirectionalLight(0xf6edff, 2.4)
  sun.position.set(4, 7, 3)
  const rim = new T.DirectionalLight(0x00ddff, 4)
  rim.position.set(-4, 2, -5)
  scene.add(sun, rim)
  const updateWorld = world(scene),
    updateRunner = runner(scene),
    updateFinish = finishLine(scene),
    updateObjects = objects(scene)
  const base = new T.WebGLRenderTarget(1, 1, { samples: matchMedia('(pointer: coarse)').matches ? 0 : 2 })
  const glow = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const quadScene = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    strength: { value: 0.53 },
    base: { value: base.texture },
    glow: { value: glow.texture },
    pixel: { value: new T.Vector2() },
  }
  const shader = (fragmentShader) =>
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        'varying vec2 coord; uniform sampler2D base,glow; uniform vec2 pixel; uniform float strength;' +
        fragmentShader,
    })
  const bright = shader(`
    void main(){
      vec3 acc=vec3(0.);
      for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
        vec3 c=texture2D(base,coord+pixel*vec2(float(i),float(j))*2.).rgb;
        acc+=c*smoothstep(.45,.94,max(c.r,max(c.g,c.b)));
      }
      gl_FragColor=vec4(acc*.04,1.);
    }`)
  const composite = shader(`
    void main(){
      vec3 col=texture2D(base,coord).rgb;
      vec3 bloom=texture2D(glow,coord).rgb*.45;
      for(int i=0;i<10;i++){
        vec2 dir=vec2(cos(float(i)*.6283),sin(float(i)*.6283));
        bloom+=texture2D(glow,coord+dir*pixel*7.).rgb*.068;
        bloom+=texture2D(glow,coord+dir*pixel*16.).rgb*.041;
      }
      vec2 q=coord-.5;
      gl_FragColor=vec4((col+bloom*strength)*(1.-dot(q,q)*.84),1.);
      #include <colorspace_fragment>
    }`)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), bright)
  quadScene.add(quad)
  let width = 0,
    height = 0
  function resize() {
    const [viewWidth, viewHeight] = landscapeSize()
    const ratio = viewWidth / viewHeight
    camera.aspect = ratio
    camera.updateProjectionMatrix()
    sky.repeat.x = Math.min(1, ratio / 2.4)
    sky.offset.x = (1 - sky.repeat.x) / 2
    const density = Math.min(
      devicePixelRatio,
      1.6,
      Math.sqrt((matchMedia('(pointer: coarse)').matches ? 1350000 : 2700000) / (viewWidth * viewHeight)),
    )
    width = Math.floor(viewWidth * density)
    height = Math.floor(viewHeight * density)
    renderer.setSize(width, height, false)
    base.setSize(width, height)
    glow.setSize(Math.ceil(width / 4), Math.ceil(height / 4))
    uniforms.pixel.value.set(1 / width, 1 / height)
  }
  resize()
  window.addEventListener('resize', resize)
  let tokyo, expedition, metro
  let request = 0

  async function select(level) {
    const id = ++request
    let next, district
    if (level.kind !== 'run') {
      const { prepare } = await (level.kind === 'ride'
        ? import('../worlds/coaster/coaster.js')
        : level.kind === 'surf'
          ? import('../worlds/surf/surf.js')
          : import('../worlds/voyage/voyage.js'))
      next = await prepare(level, renderer)
    } else if (level.city) {
      district = await (await import('../worlds/run/city.js')).city(scene, level.id)
    } else if (level.id === 'tokyo' && !tokyo) {
      tokyo = await (await import('../worlds/run/tokyo.js')).tokyo(scene)
    }
    if (request !== id) {
      next?.dispose()
      district?.dispose()
      return
    }
    expedition?.dispose()
    expedition = next
    metro?.dispose()
    metro = district
  }
  function draw(race, time, phase, alternate) {
    if (expedition) {
      const view = expedition.draw(race, time, camera.aspect)
      if (view.render) return view.render(renderer, width, height)
      render(view.scene, view.camera)
      return
    }
    if (tokyo) {
      tokyo.root.visible = alternate
      if (alternate) {
        tokyo.sky.repeat.copy(sky.repeat)
        tokyo.sky.offset.copy(sky.offset)
        tokyo.move(race.distance)
      }
    }
    scene.fog.color.setHex(alternate ? 0xae557d : 0x344d9b)
    scene.background = alternate ? tokyo.sky : sky
    scene.userData.bloom = 0.53
    metro?.draw(race, time, camera.aspect)
    updateWorld(race.distance, time, alternate || !!metro)
    updateFinish(race)
    updateRunner(race, phase)
    updateObjects(race, time)
    const chase = Math.min(1, race.distance / 11)
    const offset = chase * 0.54
    camera.position.set(race.x * 0.5, 2.99 + offset * 0.21 + race.y * 0.13 + chase * 0.88, 6.38 + offset)
    camera.rotation.x = -0.12 - chase * 0.036
    camera.rotation.z = (race.lane * 3 - race.x) * 0.006
    render(scene, camera)
  }
  function render(view, cam) {
    uniforms.strength.value = view.userData.bloom ?? 0.53
    renderer.setRenderTarget(base)
    renderer.render(view, cam)
    renderer.setRenderTarget(glow)
    quad.material = bright
    renderer.render(quadScene, ortho)
    renderer.setRenderTarget(null)
    quad.material = composite
    renderer.render(quadScene, ortho)
  }
  return { select, draw }
}
