import { landmarks } from './city-course.js'
import * as T from 'three'
import { group, put, box, batch, texture, halo } from '../../engine/mesh.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { asset } from '../../engine/assets.js'
import { disposeScene, imageMap } from '../../engine/environment.js'

const styles = {
  shanghai: {
    color: 0x28dfff,
    accent: 0xd965ff,
    sky: 0x0c1634,
    fog: 0x373264,
    focus: 0.485,
    width: 2.18,
    base: 0.939,
    scale: 0.506,
    sign: '上海  ·  陆家嘴',
    line: 'SHANGHAI    /    LUJIAZUI',
  },
  shenzhen: {
    color: 0xff388a,
    accent: 0x32edff,
    sky: 0x13102c,
    fog: 0x572244,
    focus: 0.536,
    width: 1.24,
    base: 0.986,
    scale: 0.776,
    sign: '深圳  ·  福田',
    line: 'SHENZHEN    /    FUTIAN',
  },
  beijing: {
    color: 0xffb761,
    accent: 0x8deaff,
    sky: 0x426284,
    fog: 0x907284,
    focus: 0.448,
    width: 1.43,
    base: 0.765,
    scale: 0.594,
    sign: '北京  ·  国贸',
    line: 'BEIJING    /    GUOMAO',
  },
}
// A separate distant layer keeps the landmarks visible behind the moving foreground.
// The foreground is real geometry with parallax, traffic and animated lights.
function panorama(root, map, style, id) {
  const uniforms = {
    photo: { value: map },
    ratio: { value: 1 },
    clock: { value: 0 },
    drift: { value: 0 },
    focus: { value: style.focus },
    extent: { value: style.width },
    base: { value: style.base },
    scale: { value: style.scale },
    zenith: { value: new T.Color(style.sky) },
  }
  map.wrapS = T.MirroredRepeatWrapping
  const mat = new T.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms,
    defines: { [id.toUpperCase()]: 1 },
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `
   varying vec2 v;
   uniform sampler2D photo;
   uniform float ratio,clock,drift,focus,extent,base,scale;
   uniform vec3 zenith;
   void main(){
     float narrow=1.-smoothstep(.58,1.6,ratio);
     float crop=.59, center=focus;
     #ifdef SHENZHEN
       crop=.308;
       center+=.026*narrow;
     #endif
     #ifdef BEIJING
       crop=.48;
     #endif
     float width=mix(extent/min(2.45,ratio),crop,narrow);
     float x=center+(v.x-.5)*width+drift;
     float horizon=mix(.49,.537,narrow);
     float y=1.-base+(v.y-horizon)/mix(scale,scale*.73,narrow);
     vec3 pic=texture2D(photo,vec2(x,clamp(y,0.,.999))).rgb;
     pic=mix(pic,zenith,smoothstep(.91,1.12,y));
     if(v.y<horizon){
       float h=horizon-v.y;
       float wave=sin(1201.*h+cos(65.*x+clock*.6)*1.5+clock);
       float ripple=sin(317.*h+wave+cos(16.*x-clock)*4.+clock*.8);
       vec2 reflectUV=vec2(x+(.004*wave+.014*ripple)*smoothstep(0.,.065,h),1.-base+h*1.22+ripple*.031);
       vec3 mirrors=texture2D(photo,reflectUV).rgb;
       #ifdef SHANGHAI
         vec3 water=vec3(.002,.012,.047)+mirrors*(.38+.14*wave+.09*ripple)*exp(-3.*h);
         pic=mix(pic,water,smoothstep(0.,.018,h));
       #else
         vec3 ground=vec3(.014,.019,.045)+mirrors*.12;
         pic=mix(pic,ground,smoothstep(0.,.028,h));
       #endif
     }
     gl_FragColor=vec4(pic,1.);
   }`,
  })
  mat.addEventListener('dispose', () => map.dispose())
  const sky = put(root, new T.PlaneGeometry(2, 2), mat)
  sky.renderOrder = -50
  sky.frustumCulled = false
  return (aspect, time, distance, lateral) => {
    uniforms.ratio.value = aspect
    uniforms.clock.value = time
    uniforms.drift.value = 0.007 * lateral + 0.018 * Math.sin(distance * 0.008)
  }
}

function windows(day) {
  const atlas = texture(768, 1024, (ctx, w, h) => {
    let seed = 41
    const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
    ctx.fillStyle = day ? '#37384b' : '#090e20'
    ctx.fillRect(0, 0, w, h)
    for (let floor = 0; floor < 64; floor++) {
      const y = floor * 16
      const lit = rnd() * (day ? 0.29 : 0.61)
      for (let x = 0; x < w; x += 12) {
        let c = day
          ? ['#665668', '#3e4859', '#878090', '#524c63']
          : ['#0c122c', '#161e36', '#202549', '#0e203f']
        ctx.fillStyle = c[Math.floor(rnd() * 4)]
        ctx.fillRect(x + 1, y + 1, 10, 12)
        if (rnd() < lit) {
          ctx.fillStyle = rnd() > 0.68 ? '#f4c69b' : '#b2d6fa'
          ctx.globalAlpha = 0.32 + 0.68 * rnd()
          ctx.fillRect(x + 1, y + 2, 10, 3 + rnd() * 8)
          ctx.globalAlpha = 1
          ctx.fillStyle = '#1c203966'
          ctx.fillRect(x + 2 + rnd() * 6, y + 3, 2, 9)
        }
      }
      ctx.fillStyle = day ? '#bdb6b5' : '#344363'
      ctx.fillRect(0, y, w, 1)
    }
  })
  atlas.wrapS = atlas.wrapT = T.RepeatWrapping
  return atlas
}

// Keep each footprint's orientation and proportions. Reposition blocks on
// either side of the fictional elevated route. Level counts use 3.5 m/floor.
function block(record, x, z, index) {
  const [id, height, pts] = record
  const xs = pts.map((p) => p[0]),
    zs = pts.map((p) => p[1])
  const mid = (a) => (Math.min(...a) + Math.max(...a)) * 0.5
  const cx = mid(xs),
    cz = mid(zs)
  const shape = new T.Shape(pts.map(([u, v]) => new T.Vector2(u - cx, cz - v)))
  const geo = new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
  geo.rotateX(-Math.PI / 2)
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
  const factor = Math.min(0.166, 13 / size, 55 / height)
  const pos = geo.attributes.position
  const normal = geo.attributes.normal
  const aux = []
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = pos.getZ(i),
      y = pos.getY(i)
    geo.attributes.uv.setXY(i, (Math.abs(normal.getX(i)) > 0.7 ? v : u) / 163, y / 219)
    aux.push((id % 17) / 17, height - y, index % 4)
  }
  geo.setAttribute('building', new T.Float32BufferAttribute(aux, 3))
  geo.scale(factor, factor, factor)
  geo.translate(x, -8.2, z)
  return geo
}
function district(root, data, style, id) {
  const day = id === 'beijing'
  const atlas = windows(day)
  const mat = new T.MeshBasicMaterial({ map: atlas, side: T.DoubleSide })
  const clock = { value: 0 }
  mat.onBeforeCompile = (s) => {
    s.uniforms.clock = clock
    s.uniforms.edge = { value: new T.Color(style.color) }
    s.uniforms.trim = { value: new T.Color(style.accent) }
    s.vertexShader =
      'attribute vec3 building;varying vec3 info,fn;\n' +
      s.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ninfo=building;fn=normal;')
        .replace(
          '#include <project_vertex>',
          `
       #include <project_vertex>
       float side=sign(position.x);
       float dist=max(0.,-mvPosition.z-19.);
       mvPosition.x+=side*dist*.61;
       gl_Position=projectionMatrix*mvPosition;
     `,
        )
    s.fragmentShader =
      'varying vec3 info,fn;uniform float clock;uniform vec3 edge,trim;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
       #include <map_fragment>
       vec3 glow=mix(edge,trim,step(.56,info.x));
       float col=fract(vMapUv.x*(2.+floor(6.*info.x)));
       float top=1.-smoothstep(.6,1.45,abs(info.y-2.4));
       float stripes=step(.973,col)*step(.32,info.x);
       float line=1.-smoothstep(.011,.032,abs(fract(vMapUv.y*4.)-.5));
       float sweep=pow(.5+.5*cos(info.y*.061+clock*1.44+info.x*8.),4.);
       diffuseColor.rgb*=.49+.35*abs(fn.z);
       diffuseColor.rgb+=glow*(.48*stripes+.55*top+line*step(1.5,info.z)*.32+sweep*.069);
       diffuseColor.rgb*=1.-abs(fn.y)*.86;
       if(info.z<0.){
         float asphalt=abs(fn.y);
         float across=min(vMapUv.x,1.-vMapUv.x)*70.;
         float lane=floor(across*1.14);
         float along=vMapUv.y*204.;
         float speed=mix(1.,-1.,step(3.,lane))*(4.+mod(lane,3.)*.9);
         float u=fract((along+clock*speed+lane*7.2)/14.);
         float t=abs(fract(across*1.14)-.5);
         float lamp=(1.-smoothstep(.035,.153,abs(t-.14)))*smoothstep(.87,.99,u);
         float trail=(1.-smoothstep(0.,.26,t))*pow(u,4.);
         vec3 headlight=mix(vec3(1.,.085,.028),vec3(.68,.89,1.),step(3.,lane));
         float curb=(1.-smoothstep(.08,.19,abs(across-.29)))+.5*(1.-smoothstep(.02,.12,abs(across-5.6)));
         float markings=step(.465,t)*step(.43,fract(along*.46));
         vec3 base=vec3(.009,.014,.033)+glow*top*.86*(1.-asphalt);
         diffuseColor.rgb=base+asphalt*(headlight*(lamp+trail*.58)+curb*glow*.74+markings*.096);
       }
     `,
      )
  }
  const parts = []
  // Two consecutive sections are enough for the camera's far clip.
  for (let j = 0; j < 12; j++) {
    for (const s of [-1, 1]) {
      const k = j * 2 + (s > 0 ? 1 : 0)
      const x = s * ((id === 'shanghai' ? 26 : 18) + Math.abs(Math.sin(k * 13.3)) * 10)
      parts.push(block(data[(k * 11 + 7) % data.length], x, -j * 17, k))
      parts.push(block(data[(k * 7 + 1) % data.length], x + s * 17, -j * 17 - 7, k + 1))
    }
  }
  // A continuous quay supports the buildings against the reflected background.
  for (const side of [-1, 1]) {
    for (const [y, h, kind] of [
      [-12, 8, 0],
      [-7.9, 0.18, 1],
      [-7.4, 0.065, 1],
    ]) {
      const bank = new T.BoxGeometry(70, h, 204, 1, 1, 42).toNonIndexed()
      bank.translate(side * (id === 'shanghai' ? 53 : 45), y, -92)
      const params = new Float32Array(bank.attributes.position.count * 3)
      for (let i = 0; i < params.length; i += 3) {
        params[i] = side === 1 ? 0.1 : 0.9
        params[i + 1] = kind ? 2.4 : 8
        params[i + 2] = -1
      }
      bank.setAttribute('building', new T.BufferAttribute(params, 3))
      parts.push(bank)
    }
  }
  const mesh = put(root, mergeGeometries(parts), mat)
  mesh.frustumCulled = false
  const copy = mesh.clone()
  root.add(copy)
  return (distance, time) => {
    clock.value = time
    mesh.position.z = ((distance + 19) % 204) - 19
    copy.position.z = mesh.position.z - 204
  }
}

function infrastructure(root, style, id) {
  const quay = group(),
    neon = style.color,
    accent = style.accent
  const dark = 0x0b1429,
    alloy = 0x384361
  const river = id === 'shanghai'
  for (const s of [-1, 1]) {
    const x = river ? 20 : 11.8
    box(quay, dark, x * s, -9, 0, 14, 3, 102)
    box(quay, neon, (x - 6.98) * s, -7.6, 0, 0.1, 0.16, 102)
    for (let i = 0; i < 6; i++) {
      const z = 48 - 17 * i
      box(quay, dark, 6.04 * s, -2.34, z, 0.24, 7, 0.31)
      box(quay, alloy, 6.04 * s, 1.35, z, 0.27, 1.3, 0.24)
      box(quay, i % 2 ? neon : accent, 6.04 * s, 1.48, z, 0.13, 1.32, 0.29)
      box(quay, dark, (x - 5) * s, -5.6, z, 0.23, 4, 0.24)
      box(quay, 0xffd88e, (x - 5) * s, -3.55, z, 0.44, 0.19, 0.44)
    }
    if (!river) {
      box(quay, alloy, 10 * s, -2.4, 0, 3.6, 0.63, 102)
      for (const dx of [-1, 1]) {
        box(quay, dark, 10 * s + dx, -2.013, 0, 0.11, 0.15, 102)
        box(quay, neon, 10 * s + 1.78 * dx, -2.32, 0, 0.06, 0.11, 102)
      }
    }
  }
  batch(quay)
  const segments = Array.from({ length: 4 }, () => {
    const o = quay.clone()
    root.add(o)
    return o
  })
  const vehicle = group(root)
  for (let j = 0; j < (river ? 1 : 5); j++) {
    const z = -j * 12.35
    box(vehicle, alloy, 0, 0, z, 2.61, 1.98, 12)
    box(vehicle, dark, 0, 0.1, z, 2.68, 1.01, 11.9)
    box(vehicle, accent, 0, -0.65, z, 2.71, 0.086, 12)
    box(vehicle, 0x53607b, 0, 1.05, z, 2.43, 0.16, 11.92)
    if (!river) {
      for (const s of [-1, 1]) {
        box(vehicle, neon, 1.18 * s, 1.16, z, 0.061, 0.043, 11.92)
        box(vehicle, 0xb0becc, 0.69 * s, 1.18, z, 0.49, 0.13, 9.5)
        for (let i = 0; i < 18; i++)
          box(vehicle, 0x283246, 0.69 * s, 1.25, z + i * 0.5 - 4.2, 0.35, 0.036, 0.18)
      }
      box(vehicle, 0x162744, 0, 1.185, z, 0.66, 0.096, 11.8)
    }
    for (let i = 0; i < 9; i++) {
      box(vehicle, i % 3 === 0 ? 0xffba68 : 0xffedc8, 0, 0.1, z + 5.2 - i * 1.3, 2.7, 0.72, 0.87)
    }
    for (const s of [-1, 1]) box(vehicle, 0xaaffff, s * 0.87, -0.53, z + 6.03, 0.48, 0.11, 0.11)
  }
  if (river) {
    box(vehicle, dark, 0, -1.19, 0, 3.88, 1.29, 17)
    box(vehicle, accent, 0, -0.63, 0, 3.98, 0.12, 17)
    box(vehicle, 0xcddbff, 0, 1.55, -2, 2.53, 1.03, 6)
    box(vehicle, neon, 0, 2.08, -2, 2.67, 0.115, 6)
  }
  batch(vehicle)
  const badge = group(root)
  const label = texture(768, 210, (c, w, h) => {
    c.fillStyle = '#071934'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#75faff'
    c.lineWidth = 5
    c.strokeRect(6, 6, w - 12, h - 12)
    c.fillStyle = '#fff'
    c.font = 'bold 84px "Microsoft YaHei", sans-serif'
    c.fillText(style.sign, 39, 108)
    c.fillStyle = '#74ecff'
    c.font = 'bold 32px sans-serif'
    c.fillText(style.line, 43, 173)
    c.fillStyle = '#8cffff'
    c.font = 'bold 105px sans-serif'
    c.fillText('↑', 619, 133)
  })
  put(badge, new T.PlaneGeometry(6.6, 1.81), new T.MeshBasicMaterial({ map: label }))
  box(badge, dark, 0, 0, -0.22, 6.87, 2.05, 0.38)
  box(badge, neon, 0, 1.08, 0, 6.9, 0.07, 0.1)
  box(badge, alloy, -1.9, -2.5, -0.26, 0.24, 4.5, 0.27)
  box(badge, alloy, 1.9, -2.5, -0.26, 0.24, 4.5, 0.27)
  halo(badge, neon, 0, 1.098, 0.02, 8, 0.6, 0.39)
  return (distance, time) => {
    segments.forEach((o, i) => (o.position.z = ((distance + 46) % 102) - 42 - i * 102))
    vehicle.position.set(
      river ? 10.4 : -10,
      river ? -6.3 : -1.01,
      ((distance + time * (river ? 4 : 16) + 179) % 249) - 202,
    )
    badge.position.set(-11.56, id === 'beijing' ? 1.76 : 2.54, ((distance + 153) % 162) - 163)
  }
}
export async function city(scene, id) {
  const style = styles[id]
  const [map, data] = await Promise.all([imageMap('cities/' + id), fetch(asset('cities/' + id + '.json')).then((r) => r.json())])
  const root = group(scene)
  const sky = panorama(root, map, style, id)
  const blocks = district(root, data, style, id)
  const animate = infrastructure(root, style, id)
  const scenery = landmarks(root, id, style)
  return {
    root,
    draw(race, time, aspect) {
      scene.background = null
      scene.fog.color.setHex(style.fog)
      scene.userData.bloom = id === 'beijing' ? 0.18 : 0.34
      sky(aspect, time, race.distance, race.x)
      blocks(race.distance, time)
      animate(race.distance, time)
      scenery(race.distance, time)
    },
    dispose() {
      scene.remove(root)
      disposeScene(root)
    },
  }
}
