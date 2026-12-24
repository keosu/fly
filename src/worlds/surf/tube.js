import * as T from 'three'
import { skyCode } from './sky.js'
import { tubeCenter } from '../../rules/surf.js'

// The barrel: a curling sheet of water swept along the course. The rider passes
// through its hollow while the lip pours over towards the open side.
export function createTube(scene, sky, sea, spray, { small }) {
  const around = small ? 44 : 78,
    along = small ? 70 : 150
  const geometry = new T.BufferGeometry()
  const uvs = new Float32Array((around + 1) * (along + 1) * 2),
    index = []
  for (let i = 0; i <= along; i++)
    for (let j = 0; j <= around; j++) {
      uvs.set([j / around, i / along], (i * (around + 1) + j) * 2)
      if (i < along && j < around) {
        const p = i * (around + 1) + j
        index.push(p, p + 1, p + around + 1, p + 1, p + around + 2, p + around + 1)
      }
    }
  geometry.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array((around + 1) * (along + 1) * 3), 3),
  )
  geometry.setAttribute('uv', new T.BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  // The course centre line is sampled from the rules, so picture and walls agree.
  const samples = 33
  const uniforms = {
    ...sky.uniforms,
    foamMap: sea.uniforms.foamMap,
    slope2: sea.uniforms.slope2,
    slope1: sea.uniforms.slope1,
    centers: { value: new Float32Array(samples) },
    start: { value: 0 },
    span: { value: 128 },
    side: { value: 1 },
    scatter: { value: sky.state.scatter },
    deep: { value: sky.state.deep },
    glow: sea.uniforms.glow,
    swellTop: { value: 1 },
  }
  const shape = `
  uniform float centers[${samples}];
  uniform float start,span,side,clock,swellTop;
  float center(float t){
    float x=clamp(t,0.,1.)*${(samples - 1).toFixed(1)};
    int i=int(min(floor(x),${(samples - 2).toFixed(1)}));
    return mix(centers[i],centers[i+1],x-float(i));
  }
  // One continuous sheet: outer shoulder, over the crest to the tip of the lip,
  // then back along the roof and the hollow wall down to the water.
  vec3 sheet(vec2 q){
    float t=q.y,u=q.x;
    float open=smoothstep(0.,.17,t)*smoothstep(1.,.85,t);
    float r=5.9+.38*sin(t*19.+clock*1.4)+.2*sin(t*47.-clock*2.1);
    float tip=mix(1.5,3.62+.12*sin(t*31.+clock*2.)+.09*sin(t*83.-clock*3.),open);
    const float crest=1.02,foot=-1.09;
    vec2 p;
    if(u<.28){
      float k=u/.28;
      vec2 top=vec2(cos(crest),sin(crest))*(r+.55)+vec2(0.,r*.92);
      float s=k*k*(3.-2.*k);
      p=vec2(mix(24.,top.x,pow(k,.72)),mix(-1.6,top.y,mix(s,k*k,.4)));
    }else{
      float outer=u<.5?1.:0.;
      float k=outer>.5?(u-.28)/.22:(u-.5)/.5;
      float a=outer>.5?mix(crest,tip,k):mix(tip,foot,k);
      float rr=r+(outer>.5?.55*(1.-k):0.);
      p=vec2(cos(a)*rr*1.04,r*.92+sin(a)*rr);
    }
    p.y=mix(-1.6,p.y,mix(.22,1.,open)*swellTop);
    return vec3(center(t)+p.x*side,p.y,start-t*span);
  }`
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
    ${shape}
    varying vec3 vPos,vN;varying vec2 vUv;
    void main(){
      vUv=uv;
      vec3 p=sheet(uv);
      vec3 a=sheet(uv+vec2(.004,0.))-sheet(uv-vec2(.004,0.)),b=sheet(uv+vec2(0.,.004))-sheet(uv-vec2(0.,.004));
      vN=normalize(cross(a,b)+vec3(0.,1e-5,0.));
      vPos=p;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
    varying vec3 vPos,vN;varying vec2 vUv;
    uniform sampler2D foamMap,slope1,slope2;uniform vec3 scatter,deep;uniform float glow,span;
    ${skyCode}
    void main(){
      vec3 toEye=cameraPosition-vPos;float dist=length(toEye);vec3 view=toEye/dist;
      vec3 n=normalize(vN);
      if(dot(n,view)<0.)n=-n;
      float outside=step(vUv.x,.5);
      float arc=mix(1.-(vUv.x-.5)*2.,clamp((vUv.x-.28)/.22,0.,1.),outside);
      // Water is drawn up the face and thrown over the roof, so streaks follow the curl.
      vec2 flow=vec2(vUv.x*48.+clock*6.5,vUv.y*span);
      vec3 streak=texture2D(foamMap,flow*vec2(.021,.115)).rgb;
      vec3 lace=texture2D(foamMap,flow*vec2(.052,.17)+streak.b*.12).rgb;
      vec3 bead=texture2D(foamMap,flow*vec2(.22,.4)).rgb;
      // Tear the tip of the lip into strands.
      if(arc>.8&&lace.r*.8+bead.g*.35+streak.b*.4<(arc-.8)*6.)discard;
      vec2 s1=texture2D(slope2,flow*vec2(.07,.17)).xy,s2=texture2D(slope1,flow*vec2(.016,.034)).xy;
      vec3 t=normalize(cross(n,vec3(0.,0.,1.))+1e-4);
      n=normalize(n+(t*s1.x+vec3(0.,0.,1.)*s1.y)*1.5+(t*s2.x+vec3(0.,0.,1.)*s2.y)*.9+t*(streak.r-.4)*.16);
      float nv=clamp(abs(dot(n,view)),.04,1.);
      // Thin water near the roof glows with light from outside.
      float thin=smoothstep(.1,.62,arc)*(1.-smoothstep(.93,1.,arc)*.2);
      float against=pow(max(dot(-view,sunDir)*.5+.5,0.),2.4);
      vec3 inner=scatter*(zenith*(1.+2.1*thin)+sunColor*(.08+.95*thin*against+.2*thin)+vec3(.02,.4,.62)*glow*.9);
      vec3 col=deep*zenith*2.2+inner*(.7+.62*streak.b+.35*lace.r);
      col+=scatter*sunColor*pow(max(0.,streak.r-.35),2.)*thin*2.6;
      vec3 ray=reflect(-view,n);
      ray.y=abs(ray.y)+.05;ray=normalize(ray);
      float f=.02+.98*pow(1.-nv,5.);
      col=mix(col,radiance(ray,3.2),f*.62);
      vec3 h=normalize(sunDir+view);
      col+=sunColor*pow(clamp(dot(n,h),0.,1.),240.)*2.6*(1.-smoothstep(0.,.5,arc)*.5);
      float lip=smoothstep(.83,1.,arc),foot=smoothstep(2.6,.1,vPos.y)*(1.-outside*.4),crest=smoothstep(.1,0.,abs(vUv.x-.3))*outside;
      float cover=clamp(lip*1.05+foot*.72+crest*.7+.14+streak.b*.18,0.,1.2);
      float foam=smoothstep(1.04-cover,1.34-cover*.72,lace.r*.72+bead.g*.22+streak.r*.3+cover*.16);
      vec3 white=vec3(.88,.94,.97)*(zenith*1.05+sunColor*(.12+.24*against))*(.6+.42*bead.g);
      col=mix(col,white,foam*mix(.93,.6,glow));
      col+=vec3(.012,.4,.95)*glow*(foam*.95+pow(streak.r,3.)*.75+lip*.5);
      gl_FragColor=vec4(atmosphere(col,vPos),1.);
    }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  return {
    mesh,
    update(game, time, dt) {
      const tube = game.tube
      mesh.visible = !!tube && tube.at - game.distance < 272
      if (!mesh.visible) return 0
      const lead = 10,
        length = tube.length + lead * 2
      for (let i = 0; i < samples; i++)
        uniforms.centers.value[i] = tubeCenter(tube, tube.at - lead + (i / (samples - 1)) * length) - game.x
      uniforms.start.value = game.distance - tube.at + lead
      uniforms.span.value = length
      uniforms.side.value = tube.side
      const ahead = tube.at - game.distance
      uniforms.swellTop.value = 1 - 0.96 * T.MathUtils.smoothstep(ahead, 170, 268)
      const inside = ahead < 12 && ahead > 14 - length ? 1 : 0
      // Churned water hides the seam where the wall meets the sea.
      for (
        let at = Math.max(tube.at + 8, game.distance - 8);
        at < Math.min(tube.at + tube.length - 6, game.distance + 78);
        at += 3.2
      )
        sea.fx.add(
          0,
          tubeCenter(tube, at) + tube.side * 4.9,
          at,
          2.7 + Math.sin(at * 2.1) * 0.7,
          0.9,
          0,
          (at * 0.137) % 1,
        )
      if (dt > 0 && ahead < 120) {
        // The lip lands beside the channel and explodes along its whole length.
        const n = small ? 5 : 15
        for (let i = 0; i < n; i++) {
          const at = game.distance + Math.random() * 62 - 4
          if (at < tube.at + 6 || at > tube.at + tube.length - 6) continue
          const x = tubeCenter(tube, at) - tube.side * (4.7 + Math.random() * 1.2)
          spray.emit(
            time,
            x,
            0.3 + Math.random() * 0.6,
            at,
            -tube.side * Math.random() * 3.6 + spray.rnd(0.7),
            1.5 + Math.random() * 3.4,
            spray.rnd(1.4) + 2,
            0.6 + Math.random() * 0.6,
            0.7 + Math.random() * 1.1,
            1,
            0.55,
          )
          if (i % 2)
            spray.emit(
              time,
              x,
              0.6,
              at,
              spray.rnd(2),
              2 + Math.random() * 4,
              spray.rnd(2),
              0.8,
              0.05 + Math.random() * 0.05,
            )
          sea.fx.add(1, x, at, 3 + Math.random() * 2, 0.75, 0.2 + Math.random() * 0.4, Math.random())
        }
      }
      return inside
    },
  }
}
