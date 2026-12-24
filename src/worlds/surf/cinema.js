import * as T from 'three'

// High dynamic range finish for the ocean: wide bloom, light shafts, lens water,
// speed blur, grading and a filmic curve. Other worlds keep the original pipeline.
export function createFilm({ small }) {
  const levels = small ? 4 : 6
  const options = { type: T.HalfFloatType, depthBuffer: false }
  const base = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: small ? 2 : 4 })
  const chain = Array.from({ length: levels }, () => [
    new T.WebGLRenderTarget(4, 4, options),
    new T.WebGLRenderTarget(4, 4, options),
  ])
  const shafts = new T.WebGLRenderTarget(4, 4, options)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const pass = (fragmentShader, uniforms, defines = {}) =>
    new T.ShaderMaterial({
      uniforms,
      defines,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'varying vec2 v;\n' + fragmentShader,
    })
  const down = pass(
    `uniform sampler2D src;uniform vec2 pixel;uniform float first;
    vec3 tap(vec2 o){
      vec3 c=min(texture2D(src,v+o*pixel).rgb,vec3(40.));
      if(!(c.r+c.g+c.b<130.))return vec3(0.);
      if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.1,l)/(1.+l*.04);}
      return c;
    }
    void main(){
      vec3 c=tap(vec2(0.))*.25;
      c+=(tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)))*.125;
      c+=(tap(vec2(-2.,0.))+tap(vec2(2.,0.))+tap(vec2(0.,-2.))+tap(vec2(0.,2.)))*.0625;
      gl_FragColor=vec4(c,1.);
    }`,
    { src: { value: null }, pixel: { value: new T.Vector2() }, first: { value: 0 } },
  )
  const up = pass(
    `uniform sampler2D src,wide;uniform vec2 pixel;uniform float mixing;
    void main(){
      vec3 c=vec3(0.);
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        float w=(2.-abs(float(i)))*(2.-abs(float(j)))/16.;
        c+=texture2D(wide,v+vec2(float(i),float(j))*pixel).rgb*w;
      }
      gl_FragColor=vec4(texture2D(src,v).rgb+c*mixing,1.);
    }`,
    {
      src: { value: null },
      wide: { value: null },
      pixel: { value: new T.Vector2() },
      mixing: { value: 0.82 },
    },
  )
  const rays = pass(
    `uniform sampler2D src;uniform vec2 sun;
    void main(){
      vec2 stride=(sun-v)/float(STEPS)*.92;
      vec2 p=v+stride*fract(sin(dot(v,vec2(127.1,311.7)))*43758.5)*.9;
      vec3 c=vec3(0.);float w=1.;
      for(int i=0;i<STEPS;i++){c+=min(texture2D(src,p).rgb,vec3(5.))*w;w*=.94;p+=stride;}
      gl_FragColor=vec4(c/float(STEPS),1.);
    }`,
    { src: { value: null }, sun: { value: new T.Vector2(0.5, 0.5) } },
    { STEPS: small ? 14 : 28 },
  )
  const finish = pass(
    `uniform sampler2D src,bloom,rays;
    uniform float bloomPower,rayPower,exposure,speed,clock,droplets,aspect,night,storm,gold,hurt;
    uniform vec2 pixel;
    vec3 film(vec3 x){
      // Narkowicz fit of the ACES curve, with a softened toe.
      return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
    }
    float hash(vec2 p){return fract(sin(dot(p,vec2(41.7,289.3)))*45758.55);}
    void main(){
      vec2 q=v-.5,uv=v;
      float veil=0.;
      if(droplets>.005){
        // Water on the lens refracts the picture and slides away.
        for(int k=0;k<3;k++){
          float size=k==0?6.:k==1?11.:19.;
          vec2 g=(v+vec2(0.,clock*.02*float(k+1)))*vec2(aspect,1.)*size;
          vec2 id=floor(g),f=fract(g)-.5;
          float h=hash(id+float(k)*17.);
          vec2 o=(vec2(hash(id+3.1),hash(id+7.7))-.5)*.55;
          float r=mix(.06,.23,hash(id+5.3));
          vec2 d=(f-o)*vec2(1.,.8);
          float l=length(d)*(1.+.16*sin(atan(d.y,d.x)*3.+h*40.));
          float on=step(h,droplets*(k==2?.3:.2))*smoothstep(r,r*.45,l);
          uv-=d/size*on*1.15;
          veil+=on*smoothstep(.12,.0,length(d/r-vec2(-.35,.4))-.2)*.1;
        }
      }
      vec3 col;
      if(speed>.01){
        col=vec3(0.);
        vec2 pull=(uv-vec2(.5,.52))*speed*.055*smoothstep(.12,.62,length(q));
        for(int i=0;i<8;i++)col+=texture2D(src,uv-pull*float(i)/7.).rgb;
        col*=.125;
      }else col=texture2D(src,uv).rgb;
      float fringe=dot(q,q)*(.5+speed*.5)*.005;
      float split=.75*(1.-min(1.,speed*4.));
      col.r=mix(col.r,texture2D(src,uv-q*fringe).r,split);
      col.b=mix(col.b,texture2D(src,uv+q*fringe).b,split);
      col=max(col,0.);
      col+=texture2D(bloom,uv).rgb*bloomPower;
      col+=texture2D(rays,uv).rgb*rayPower;
      col+=veil*vec3(.7,.85,1.);
      col*=exposure;
      col*=1.-dot(q,q)*.62;
      col=film(col*.82);
      float l=dot(col,vec3(.2126,.7152,.0722));
      col=mix(vec3(l),col,1.13-storm*.2);
      col=mix(col,col*vec3(1.07,.985,.9)+vec3(.012,.004,-.006)*(1.-l),gold);
      col+=vec3(-.006,.004,.012)*(1.-l)*(storm+night*.7);
      col.r+=hurt*.16*smoothstep(.1,.5,dot(q,q));
      col+=(hash(gl_FragCoord.xy+fract(clock)*61.)-.5)/170.;
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    {
      src: { value: base.texture },
      bloom: { value: chain[0][1].texture },
      rays: { value: shafts.texture },
      bloomPower: { value: 0.5 },
      rayPower: { value: 0 },
      exposure: { value: 1 },
      speed: { value: 0 },
      clock: { value: 0 },
      droplets: { value: 0 },
      aspect: { value: 1.7 },
      night: { value: 0 },
      storm: { value: 0 },
      gold: { value: 0 },
      hurt: { value: 0 },
      pixel: { value: new T.Vector2() },
    },
  )
  const sun = new T.Vector3()
  let width = 0,
    height = 0
  function resize(w, h) {
    if (w === width && h === height) return
    width = w
    height = h
    base.setSize(w, h)
    chain.forEach((pair, i) => {
      for (const t of pair) t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))
    })
    shafts.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2))
  }
  const draw = (renderer, material, target) => {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
  }
  return {
    base,
    resize,
    finish(renderer, view, look) {
      const u = finish.uniforms
      let source = base.texture
      chain.forEach(([small], i) => {
        down.uniforms.src.value = source
        down.uniforms.first.value = i ? 0 : 1
        down.uniforms.pixel.value.set(
          1 / (i ? chain[i - 1][0].width : width),
          1 / (i ? chain[i - 1][0].height : height),
        )
        draw(renderer, down, small)
        source = small.texture
      })
      let wide = chain[levels - 1][0]
      for (let i = levels - 2; i >= 0; i--) {
        up.uniforms.src.value = chain[i][0].texture
        up.uniforms.wide.value = wide.texture
        up.uniforms.pixel.value.set(1 / wide.width, 1 / wide.height)
        draw(renderer, up, chain[i][1])
        wide = chain[i][1]
      }
      // Shafts fade out as the sun leaves the frame.
      sun.copy(look.sunDir).multiplyScalar(1000).add(view.position).project(view)
      const facing =
        -view.matrixWorld.elements[8] * look.sunDir.x -
        view.matrixWorld.elements[9] * look.sunDir.y -
        view.matrixWorld.elements[10] * look.sunDir.z
      const inside = Math.max(0, 1 - Math.max(0, Math.max(Math.abs(sun.x), Math.abs(sun.y)) - 0.9) / 0.9)
      const strength = facing > 0.2 ? inside * look.shafts : 0
      u.rayPower.value = strength
      if (strength > 0.01) {
        rays.uniforms.src.value = chain[1][0].texture
        rays.uniforms.sun.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5)
        draw(renderer, rays, shafts)
      }
      u.bloomPower.value = look.bloom / (levels * 0.62)
      u.exposure.value = look.exposure
      u.speed.value = look.speed
      u.clock.value = look.time
      u.droplets.value = look.droplets
      u.aspect.value = width / height
      u.night.value = look.weights[3]
      u.storm.value = look.weights[2]
      u.gold.value = look.weights[1]
      u.hurt.value = look.hurt
      draw(renderer, finish, null)
    },
    dispose() {
      base.dispose()
      shafts.dispose()
      for (const t of chain.flat()) t.dispose()
      for (const m of [down, up, rays, finish, quad.geometry]) m.dispose()
    },
  }
}
