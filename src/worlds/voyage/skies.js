import * as T from 'three'
import { landmarks, relief, flattenLagoon } from './landmarks.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset, dracoPath } from '../../engine/assets.js'
import { put, texture, group } from '../../engine/mesh.js'
import { environment, imageMap as map } from '../../engine/environment.js'
const decoder = new DRACOLoader().setDecoderPath(dracoPath).setWorkerLimit(3)
const gltf = new GLTFLoader().setDRACOLoader(decoder)
const V = T.Vector3
// Control points in the 512 x 512 elevation tiles. Altitude follows local relief.
const routes = {
  canyon: [
    [403, 359],
    [358, 344],
    [310, 307],
    [264, 279],
    [221, 257],
    [175, 266],
    [114, 252],
    [69, 261],
  ],
  alps: [
    [205, 278],
    [250, 299],
    [306, 307],
    [331, 340],
    [279, 387],
    [229, 412],
    [180, 399],
    [137, 357],
    [149, 314],
  ],
  isle: [
    [160, 369],
    [207, 356],
    [252, 322],
    [283, 289],
    [245, 255],
    [201, 217],
    [192, 176],
    [259, 146],
    [325, 171],
    [341, 222],
    [318, 308],
    [280, 365],
    [236, 395],
  ],
}
export async function landscape(scene, id) {
  const warm = id === 'canyon',
    island = id === 'isle'
  const [albedo, raw, detail] = await Promise.all([
    map('terrain/' + id + '-earth'),
    fetch(asset('terrain/' + id + '.bin')).then((r) => r.arrayBuffer()),
    map('textures/' + (island ? 'aerial_rocks_02' : warm ? 'cliff_side' : 'snow_02')),
  ])
  scene.fog = new T.FogExp2(warm ? 0xffb392 : 0xa5d3f5, id === 'alps' ? 0.00425 : 0.0038)
  scene.userData.bloom = 0.115
  const heights = new Uint16Array(raw)
  const geo = new T.PlaneGeometry(1022, 1022, 511, 511).rotateX(-Math.PI / 2)
  if (island) flattenLagoon(heights, albedo)
  geo.setAttribute('illumination', relief(heights, warm))
  const pos = geo.attributes.position
  for (let i = 0; i < heights.length; i++) pos.setY(i, heights[i] / 256)
  albedo.anisotropy = 8
  const land = new T.MeshBasicMaterial({ map: albedo })
  geo.computeVertexNormals()
  detail.wrapS = detail.wrapT = T.RepeatWrapping
  detail.anisotropy = 4
  const clock = { value: 0 }
  land.customProgramCacheKey = () => id
  land.onBeforeCompile = (s) => {
    s.uniforms.micro = { value: detail }
    s.uniforms.clock = clock
    s.defines = { [island ? 'ISLAND' : warm ? 'CANYON' : 'ALPS']: 1 }
    const header = 'varying float lit;varying vec3 localP,localN;\n'
    s.vertexShader =
      header +
      'attribute float illumination;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalP=position;localN=normal;lit=illumination;',
      )
    s.fragmentShader =
      header +
      'uniform sampler2D micro;uniform float clock;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 p=localP;
      vec3 n=normalize(localN);
      vec3 w=pow(abs(n),vec3(5.));
      w/=dot(w,vec3(1.));
      vec3 a=p/24.;
      float f=texture2D(micro,a.xz).g*w.y+texture2D(micro,a.xy).g*w.z+texture2D(micro,a.zy).g*w.x;
      float light=dot(n,normalize(vec3(-.68,.71,.47)));
      vec3 terrain=diffuseColor.rgb;
      #ifdef ISLAND
        float ocean=1.-smoothstep(.08,.53,p.y);
        vec2 uv=p.xz;
        float wave=texture2D(micro,uv*.027+clock*.008).r;
        float phase=sin(uv.x*.79+uv.y+clock*.95+wave*7.)+sin(uv.x*.54-uv.y*1.31+clock*.73+wave*4.);
        float ripple=sin(uv.y*4.37+uv.x*.76+phase+clock);
        vec3 ray=normalize(cameraPosition-p);
        vec3 reflectDir=reflect(-ray,normalize(vec3(phase*.066,1.,ripple*.113)));
        float shine=pow(max(dot(reflectDir,normalize(vec3(.23,.44,-.94))),0.),160.);
        float reef=step(terrain.r,terrain.b);
        float cliff=smoothstep(.58,5.,p.y)*smoothstep(.77,1.,terrain.b/max(.002,terrain.g));
        terrain=mix(terrain,vec3(.039,.085,.049)*(.49+4.*f),cliff);
        terrain=mix(terrain,vec3(.014,.24,.32)+terrain*.18,reef*ocean*.42);
        vec3 water=terrain*vec3(.61,.83,.94)*(.83+.042*phase+.038*ripple)+vec3(.07,.21,.24)*pow(1.-ray.y,4.)+vec3(shine*.9);
        terrain=mix(terrain*(.39+.43*light+3.6*f),water,ocean*reef);
      #elif defined(CANYON)
        float bands=.97+.046*sin(p.y*3.2+f*5.)+.054*sin(p.y*.83);
        terrain*=bands*(.27+light*.31+f*4.25)*vec3(.92,.86,1.);
        terrain+=vec3(.019,.008,.024)*(1.-light);
      #else
        terrain*=mix(.59,1.11,light*.5+.5)*clamp(.95+4.7*(f-.38),.42,1.36);
        terrain+=vec3(.008,.024,.046)*(1.-light);
      #endif
      diffuseColor.rgb=terrain*mix(vec3(.79,.91,1.18),vec3(1.),lit)*lit;
    `,
      )
  }
  land.addEventListener('dispose', () => detail.dispose())
  put(scene, geo, land)
  // Distant ridges fade into the haze beyond the edge of the elevation tile.
  put(
    scene,
    new T.PlaneGeometry(3900, 3900).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: island ? 0x184569 : warm ? 0x994036 : 0x95a6b9 }),
    0,
    -0.45,
    0,
  )
  const ground = new T.CatmullRomCurve3(routes[id].map(([x, z]) => new V(x * 2 - 511, 0, z * 2 - 511)))
  const waypoints = ground.getSpacedPoints(140)
  const h = waypoints.map((p) => {
    let max = 0
    const x = Math.round((p.x + 511) * 0.5),
      z = Math.round((p.z + 511) * 0.5)
    for (let a = -6; a <= 6; a++)
      for (let b = -6; b <= 6; b++) max = Math.max(max, heights[(z + b) * 512 + x + a] / 256)
    return max
  })
  waypoints.forEach((p, i) => {
    const envelope = h.reduce((m, v, j) => Math.max(m, v - Math.abs(i - j) * 1.6), 0)
    p.y = envelope + (id === 'alps' ? 24 : 12) + Math.sin(i * 0.15) * 2.5
  })
  const smooth = waypoints.map((p, i) => {
    const near = waypoints.slice(Math.max(0, i - 6), i + 7)
    const average = near.reduce((sum, n) => sum + n.y, 0) / near.length
    return new V(p.x, Math.max(average, p.y - 3) + 2, p.z)
  })
  const path = new T.CatmullRomCurve3(smooth)
  const [sky, near] = await Promise.all([
    environment(scene, warm ? 'gold' : 'blue', path.getTangentAt(0)),
    landmarks(scene, id, heights, path),
  ])
  return {
    path,
    update(t, camera) {
      clock.value = t
      sky(t)
      near(camera)
    },
  }
}
async function artifact(scene, name, size, x, y, z) {
  const model = (await gltf.loadAsync(asset('models/' + name + '.glb'))).scene
  const bounds = new T.Box3().setFromObject(model)
  const dims = bounds.getSize(new V())
  const center = bounds.getCenter(new V())
  model.position.sub(center)
  const obj = group(scene, x, y, z)
  obj.add(model)
  obj.scale.setScalar(size / Math.max(...dims.toArray()))
  model.traverse((o) => {
    if (o.isMesh) {
      for (const m of [o.material].flat()) {
        if (m.metalness !== undefined) m.metalness = Math.min(0.45, m.metalness)
      }
    }
  })
  return obj
}
function saturn(scene) {
  const atlas = texture(512, 1024, (c, w, h) => {
    for (let j = 0; j < h; j++) {
      const y = j / h
      const f = Math.sin(y * 96) * 0.13 + Math.sin(y * 26) * 0.17 + Math.random() * 0.07
      c.fillStyle = 'hsl(' + (34 + f * 13) + ',64%,' + (66 + f * 51) + '%)'
      c.fillRect(0, j, w, 1)
    }
  })
  const planet = put(
    scene,
    new T.SphereGeometry(426, 96, 64),
    new T.MeshPhongMaterial({ map: atlas }),
    240,
    -177,
    -1090,
  )
  planet.rotation.z = 0.26
  const geo = new T.RingGeometry(509, 822, 180)
  const attr = geo.attributes.position
  for (let i = 0; i < attr.count; i++)
    geo.attributes.uv.setXY(i, (Math.hypot(attr.getX(i), attr.getY(i)) - 509) / 313, 0.5)
  const rings = texture(1024, 8, (c, w, h) => {
    for (let i = 0; i < w; i++) {
      const t = i / w
      if ((t > 0.58 && t < 0.67) || Math.abs(t - 0.87) < 0.006) continue
      c.fillStyle = 'rgba(249,202,141,' + (0.3 + Math.random() * 0.55 + 0.17 * Math.sin(t * 85)) + ')'
      c.fillRect(i, 0, 1, h)
    }
  })
  put(
    planet,
    geo,
    new T.MeshBasicMaterial({ map: rings, transparent: true, side: T.DoubleSide }),
  ).rotation.x = 1.28
  return planet
}
export async function orbit(scene, id) {
  scene.userData.bloom = 0.26
  const earth = id === 'station'
  const sky = await environment(scene, 'space')
  const path = new T.CatmullRomCurve3([
    new V(0, 0, 0),
    new V(-25, 2, -185),
    new V(18, -6, -357),
    new V(-14, 17, -498),
    new V(10, 3, -710),
  ])
  let bodies = [],
    planet
  if (earth) {
    const [surface, clouds, ...hardware] = await Promise.all([
      map('textures/earth'),
      map('textures/clouds'),
      artifact(scene, 'station', 85, 34, 13, -119),
      artifact(scene, 'hubble', 56, -56, 9, -310),
      artifact(scene, 'webb', 59, 43, 17, -475),
      artifact(scene, 'station', 118, -54, 14, -680),
    ])
    bodies = hardware
    planet = put(
      scene,
      new T.SphereGeometry(1000, 112, 72),
      new T.MeshPhongMaterial({ map: surface }),
      0,
      -1094,
      -670,
    )
    put(
      planet,
      new T.SphereGeometry(1005, 96, 64),
      new T.MeshLambertMaterial({ map: clouds, transparent: true, opacity: 0.76 }),
    )
    put(
      planet,
      new T.SphereGeometry(1018, 96, 64),
      new T.ShaderMaterial({
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        vertexShader:
          'varying float edge;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);edge=1.-max(0.,dot(normalMatrix*normal,normalize(-mv.xyz)));gl_Position=projectionMatrix*mv;}',
        fragmentShader: 'varying float edge;void main(){gl_FragColor=vec4(.05,.42,1.,.78*pow(edge,2.8));}',
      }),
    )
    planet.rotation.x = 0.75
  } else {
    planet = saturn(scene)
    bodies.push(await artifact(scene, 'cassini', 48, -42, 11, -132))
    const rock = await artifact(scene, 'rock', 1, 0, 0, 0)
    rock.visible = false
    const part = rock.getObjectByProperty('isMesh', true)
    const geo = part.geometry.clone()
    geo.center()
    geo.computeBoundingSphere()
    geo.scale(...Array(3).fill(1 / geo.boundingSphere.radius))
    // A few near-field Bennu scans, plus lighter fragments in the outer ring.
    const fragment = new T.IcosahedronGeometry(1, 1)
    const pos = fragment.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const v = new V().fromBufferAttribute(pos, i)
      v.multiplyScalar(0.93 + 0.135 * Math.sin(v.x * 7.3 + v.y * 4.7 + v.z * 9.1))
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    fragment.computeVertexNormals()
    const detail = await map('textures/cliff_side')
    detail.wrapS = detail.wrapT = T.RepeatWrapping
    const mat = new T.MeshStandardMaterial({ color: 0x9d8492, roughness: 0.85, flatShading: true })
    mat.onBeforeCompile = (s) => {
      s.uniforms.stone = { value: detail }
      s.vertexShader =
        'varying vec3 local;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocal=position;')
      s.fragmentShader =
        'varying vec3 local;uniform sampler2D stone;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `
        float a=texture2D(stone,local.xy+local.z*.46).g;
        float b=texture2D(stone,local.yz+local.x*.58).g;
        diffuseColor.rgb*=.27+3.6*(a+b);
      `,
        )
    }
    mat.addEventListener('dispose', () => detail.dispose())
    let seed = 39
    const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
    for (const near of [true, false]) {
      const debris = new T.InstancedMesh(near ? geo : fragment, mat, near ? 18 : 312)
      const tmp = new T.Object3D()
      for (let i = 0; i < debris.count; i++) {
        const p = path.getPointAt(near ? (i + 0.65) / debris.count : random()),
          angle = random() * Math.PI * 2
        const radius = near ? 38 + random() * 26 : 51 + random() * 118
        tmp.position.copy(p).add(new V(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.73, 0))
        tmp.rotation.set(i * 0.14, i * 2.7, i * 1.2)
        const size = near ? 6 + random() * 9 : random() ** 2 * 10 + 1
        tmp.scale.set(size, size * (0.58 + random() * 0.46), size * (0.74 + random() * 0.48))
        tmp.updateMatrix()
        debris.setMatrixAt(i, tmp.matrix)
      }
      scene.add(debris)
    }
  }
  return {
    path,
    update(t, camera) {
      sky(t)
      planet.rotation.y = t * 0.006
      if (!earth) planet.rotation.z = 0.26 + 0.27 * Math.sin(t * 0.035)
      planet.position.z = camera.position.z - (earth ? 610 : 1090)
      bodies.forEach((o, i) =>
        o.rotation.set(0.28 * Math.sin(t * 0.18 + i), t * 0.047 + i * 0.65, 0.37 + i * 0.22),
      )
    },
  }
}
