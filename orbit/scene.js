// One fixed canvas behind the page: the ring system (opening, research, close)
// and the point clouds of the ten projects (work). Everything is generated here.
import * as T from '../vendor/three.module.js';
import { shape } from './shapes.js';
import { glyphs } from './glyphs.js';

const NOISE = /* glsl */`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float band(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hash(vec2(i,3.7)),hash(vec2(i+1.,3.7)),f);}
`;
const FULL = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- ring system
function annulus(inner, outer, segments = 360, rows = 6) {
  const pos = [], uv = [], index = [];
  for (let i = 0; i <= segments; i++) for (let j = 0; j <= rows; j++) {
    const a = i / segments * Math.PI * 2, r = inner + (outer - inner) * j / rows;
    pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); uv.push(i / segments, j / rows);
  }
  for (let i = 0; i < segments; i++) for (let j = 0; j < rows; j++) {
    const a = i * (rows + 1) + j, b = a + rows + 1; index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}

function ringMaterial(shared, options) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { ...shared, uWear: { value: options.wear }, uWearAt: { value: options.wearAt }, uSeed: { value: options.seed }, uWarm: { value: options.warm }, uInner: { value: options.inner }, uOuter: { value: options.outer } },
    vertexShader: 'varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: NOISE + /* glsl */`
      varying vec2 vUv;varying vec3 vW;
      uniform float uTime,uShow,uWear,uWearAt,uSeed,uWarm,uInner,uOuter;uniform vec3 uStar;
      void main(){
        float r=vUv.y,ang=vUv.x*6.28318,rad=mix(uInner,uOuter,r);
        float turn=vUv.x+uTime*.0035*(1.6-r);
        // Grooves at four scales; the finest fade before they can shimmer.
        float w=fwidth(rad)+1e-5;
        float g1=band(rad*9.+uSeed),g2=band(rad*34.+uSeed*2.),g3=band(rad*110.+uSeed*3.),g4=band(rad*330.);
        float f2=1.-smoothstep(.006,.03,w),f3=1.-smoothstep(.002,.009,w),f4=1.-smoothstep(.0008,.003,w);
        float groove=.52+.62*(g1-.5)+.55*(g2-.5)*f2+.55*(g3-.5)*f3+.4*(g4-.5)*f4;
        // Pigment: cream at the inner edge, sea-blue outside, brushed unevenly.
        float brush=vnoise(vec2(turn*46.,rad*5.))*.6+vnoise(vec2(turn*210.,rad*26.))*.4;
        vec3 cream=vec3(.92,.74,.50),sea=vec3(.06,.34,.47),ink=vec3(.03,.065,.17),ember=vec3(1.,.31,.07);
        vec3 col=mix(cream,sea,smoothstep(.06,.40,r+(brush-.5)*.26));
        col=mix(col,ink,smoothstep(.58,1.,r+(g1-.5)*.35));
        col=mix(col,cream*.8,smoothstep(.74,.9,g1)*.5);
        float d=distance(vW,uStar),lit=exp(-d*.55),near=exp(-d*2.1);
        col=mix(col,ember,clamp(lit*uWarm*(.35+g2*1.1),0.,.9));
        // A thin spectrum where the grooves catch the star.
        vec3 iris=.5+.5*cos(6.28318*(rad*.9+vUv.x*5.+vec3(0.,.33,.67)));
        float catchLight=smoothstep(.55,1.,vnoise(vec2(vUv.x*13.+uSeed,2.)))*smoothstep(.05,.3,r)*(1.-smoothstep(.45,.75,r));
        col+=(iris-.25)*catchLight*.62*(.35+lit);
        col*=.13+1.05*lit+.5*brush*brush+.25*(g2-.4)*f2;
        col+=vec3(1.,.58,.24)*near*.9;
        // Tiles come loose towards one side.
        float side=.5+.5*cos(ang-uWearAt);
        float wear=uWear*pow(side,1.6)*smoothstep(.12,.95,r+(brush-.5)*.3);
        float rows=floor(rad*15.),cell=floor(turn*(260.+90.*hash(vec2(rows,uSeed))));
        float tile=hash(vec2(cell,rows+uSeed*17.));
        float rows2=floor(rad*46.),cell2=floor(turn*(700.+300.*hash(vec2(rows2,2.))));
        float tile2=hash(vec2(cell2,rows2));
        float keep=step(wear*1.12,tile)*step(wear*.72,tile2);
        col*=mix(1.,.55+tile*1.1,clamp(wear*2.2,0.,1.)*step(tile,.92));
        col+=vec3(1.,.85,.62)*step(.985,tile2)*(.35+lit*1.5);
        float gap=smoothstep(.1,.22,g1+(g2-.5)*.3*f2);
        float edge=smoothstep(0.,.012,r)*(1.-smoothstep(.93,1.,r+(brush-.5)*.12));
        float a=(groove*.7+.45)*gap*edge*keep*uShow;
        // Nothing fills the lens when a band passes close to the camera.
        a*=smoothstep(.25,1.5,distance(vW,cameraPosition));
        gl_FragColor=vec4(col,clamp(a,0.,1.));
      }`,
  });
}

function debris(shared, count, ringInner, ringOuter, spread, rnd) {
  const g = new T.InstancedBufferGeometry(), box = new T.BoxGeometry(1, 1, 1);
  g.index = box.index; g.setAttribute('position', box.attributes.position); g.setAttribute('normal', box.attributes.normal);
  const orbit = new Float32Array(count * 4), size = new Float32Array(count * 3), tint = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const big = Math.pow(rnd(), 9), s = .009 + big * .15 + rnd() * .014, flat = rnd();
    orbit.set([rnd() * Math.PI * 2, ringInner + Math.pow(rnd(), .8) * (ringOuter - ringInner), (rnd() + rnd() - 1) * spread * (.35 + big * 2), rnd()], i * 4);
    size.set(flat < .45 ? [s, s * (.5 + rnd()), s] : [s * .8, s * .14, s * (1.4 + rnd() * 2.6)], i * 3);
    const t = rnd(); const c = t < .34 ? [.9, .76, .58] : t < .62 ? [.17, .27, .4] : t < .84 ? [.78, .34, .17] : t < .95 ? [.35, .58, .62] : [.56, .46, .8];
    tint.set([...c, rnd()], i * 4);
  }
  g.setAttribute('aOrbit', new T.InstancedBufferAttribute(orbit, 4)); g.setAttribute('aSize', new T.InstancedBufferAttribute(size, 3)); g.setAttribute('aTint', new T.InstancedBufferAttribute(tint, 4));
  g.instanceCount = count;
  const m = new T.ShaderMaterial({
    transparent: true, uniforms: shared,
    vertexShader: /* glsl */`
      attribute vec4 aOrbit,aTint;attribute vec3 aSize;uniform float uTime,uGather;uniform vec3 uStar;
      varying vec3 vN,vW,vC,vL;varying float vK;
      mat3 rot(vec3 a){vec3 s=sin(a),c=cos(a);return mat3(c.y*c.z,s.x*s.y*c.z-c.x*s.z,c.x*s.y*c.z+s.x*s.z,c.y*s.z,s.x*s.y*s.z+c.x*c.z,c.x*s.y*s.z-s.x*c.z,-s.y,s.x*c.y,c.x*c.y);}
      void main(){
        float a=aOrbit.x+uTime*.05/(.6+aOrbit.y*.35);
        vec3 centre=vec3(cos(a)*aOrbit.y,aOrbit.z,sin(a)*aOrbit.y);
        mat3 R=rot(vec3(aTint.w*6.+uTime*.12*(aTint.w-.5),-a,aOrbit.w*5.+uTime*.09));
        vec3 local=R*(position*aSize);
        vec4 w=modelMatrix*vec4(centre,1.);
        float g=uGather*(.55+.45*aTint.w);
        vec3 pull=uStar+normalize(w.xyz-uStar+.001)*(.25+aOrbit.w*.5);
        w.xyz=mix(w.xyz,pull,g*.86);
        w.xyz+=mat3(modelMatrix)*local*(1.-g*.45);
        vN=normalize(mat3(modelMatrix)*(R*normal));vW=w.xyz;vC=aTint.rgb;vK=aTint.w;vL=position;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: NOISE + /* glsl */`
      varying vec3 vN,vW,vC,vL;varying float vK;uniform vec3 uStar;uniform float uShow;
      void main(){
        vec3 L=uStar-vW;float d=length(L),k=max(0.,dot(normalize(vN),L/d));
        float worn=.68+.55*vnoise((vL.xy+vL.zz)*9.+vK*40.);
        vec3 col=vC*worn*(vec3(.055,.075,.11)+vec3(1.5,.92,.55)*k*(.22+2.8*exp(-d*.55)))+vC*vec3(.06,.12,.15)*max(0.,vN.y);
        float a=uShow*smoothstep(.35,1.1,distance(vW,cameraPosition));
        if(a<.02)discard;gl_FragColor=vec4(col,a);
      }`,
  });
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}

function sparks(shared, count, ringInner, ringOuter, spread, rnd) {
  const g = new T.BufferGeometry(), pos = new Float32Array(count * 3), k = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos.set([rnd() * Math.PI * 2, ringInner + rnd() * (ringOuter - ringInner), (rnd() + rnd() + rnd() - 1.5) * spread], i * 3); k[i] = rnd(); }
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aK', new T.BufferAttribute(k, 1));
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: shared,
    vertexShader: /* glsl */`
      attribute float aK;uniform float uTime,uGather,uPx,uShow;uniform vec3 uStar;varying vec3 vC;varying float vA;
      void main(){float a=position.x+uTime*.07/(.6+position.y*.35);vec4 w=modelMatrix*vec4(cos(a)*position.y,position.z,sin(a)*position.y,1.);
        float swirl=uGather*aK;w.xyz=mix(w.xyz,uStar+normalize(w.xyz-uStar+.001)*(.12+aK*.55),uGather*(.6+.4*aK)*.92);
        vec4 v=viewMatrix*w;float d=distance(w.xyz,uStar);
        vC=mix(aK>.8?vec3(.55,.8,.9):vec3(.95,.78,.58),vec3(1.,.5,.2),exp(-d*.6));
        vA=uShow*(.18+.8*exp(-d*.5))*(.6+.4*sin(uTime*(1.+aK*3.)+aK*60.))*smoothstep(.3,1.4,-v.z);
        gl_PointSize=uPx*(1.+pow(aK,8.)*3.2)*clamp(3.6/-v.z,.55,2.6);gl_Position=projectionMatrix*v;}`,
    fragmentShader: 'varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vC*vA*smoothstep(.5,.15,d)*1.3,1.);}',
  });
  const p = new T.Points(g, m); p.frustumCulled = false; return p;
}

export class Orbit {
  constructor(canvas, { small = false } = {}) {
    this.canvas = canvas; this.small = small;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false; this.renderer.outputColorSpace = T.LinearSRGBColorSpace;
    this.count = small ? 20000 : 42000;
    this.time = 0; this.gather = 0; this.pointer = { x: 0, y: 0 }; this.look = { x: 0, y: 0 };
    this.state = { views: [0, 0, 0], work: 0, ring: 1 };
    this.buildRing(); this.buildCloud(); this.buildPost(); this.resize();
  }

  buildRing() {
    let s = 97; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    this.shared = { uTime: { value: 0 }, uShow: { value: 1 }, uGather: { value: 0 }, uPx: { value: 2 }, uStar: { value: new T.Vector3(0, 0, 0) } };
    const u = this.shared, scene = this.ring = new T.Scene(), dense = this.small ? .5 : 1;
    this.camera = new T.PerspectiveCamera(42, 1, .05, 120);

    // The standing ring passes just behind the star; the flat one runs under the lens.
    const upright = new T.Group(); upright.position.set(2.35, 1.28, -1.7); upright.rotation.set(1.22, .2, -.52);
    const ringA = new T.Mesh(annulus(2.05, 4.5), ringMaterial(u, { wear: .95, wearAt: 5.7, seed: 3.1, warm: .95, inner: 2.05, outer: 4.5 }));
    upright.add(ringA, debris(u, 1500 * dense | 0, 2.9, 5.1, .32, rnd), sparks(u, 5200 * dense | 0, 1.95, 5.3, .3, rnd));
    const flat = new T.Group(); flat.position.set(.9, -.62, 2.9); flat.rotation.set(.035, 0, -.03);
    const ringB = new T.Mesh(annulus(2.35, 6.4), ringMaterial(u, { wear: .8, wearAt: 1.1, seed: 8.4, warm: 1.2, inner: 2.35, outer: 6.4 }));
    flat.add(ringB, debris(u, 1900 * dense | 0, 2.3, 6.6, .2, rnd), sparks(u, 7000 * dense | 0, 2.2, 6.6, .12, rnd));
    scene.add(upright, flat); this.upright = upright; this.flat = flat;

    // A dark planet with one lit limb.
    this.planet = new T.Mesh(new T.SphereGeometry(.62, 64, 48), new T.ShaderMaterial({
      transparent: true, uniforms: u,
      vertexShader: 'varying vec3 vN,vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: NOISE + `varying vec3 vN,vW;uniform vec3 uStar;uniform float uShow;void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vW),l=normalize(uStar-vW);
        float k=dot(n,l),rim=pow(1.-max(0.,dot(n,v)),3.);float b=vnoise(vec2(n.y*9.+vnoise(n.xy*4.)*1.4,n.x*1.5));
        vec3 c=mix(vec3(.9,.5,.27),vec3(.94,.82,.66),b)*smoothstep(-.04,.9,k)*.8+vec3(1.,.55,.25)*rim*smoothstep(-.3,.6,k)*1.3+vec3(.012,.014,.026)+vec3(.1,.2,.26)*rim*.3;
        gl_FragColor=vec4(c,uShow);}`,
    }));
    this.planet.position.set(1.62, .12, -.75); scene.add(this.planet);

    // Stars share the ring's sky and the project sky.
    const n = this.small ? 1500 : 3200, pos = new Float32Array(n * 3), k = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = rnd() * 6.283, z = rnd() * 2 - 1, r = Math.sqrt(1 - z * z); pos.set([r * Math.cos(a) * 60, z * 60, r * Math.sin(a) * 60], i * 3); k[i] = rnd(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aK', new T.BufferAttribute(k, 1));
    this.stars = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uPx: u.uPx, uTime: u.uTime },
      vertexShader: 'attribute float aK;uniform float uPx,uTime;varying float vA;varying float vK;void main(){vK=aK;vA=(.12+pow(aK,5.)*.75)*(.75+.25*sin(uTime*(.4+aK)+aK*90.));gl_PointSize=uPx*(.7+pow(aK,14.)*1.8);gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}',
      fragmentShader: 'varying float vA,vK;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(1.,.86,.7),vec3(.65,.82,1.),fract(vK*7.))*vA*smoothstep(.5,.2,d),1.);}',
    }));
    this.stars.frustumCulled = false; scene.add(this.stars);

    // The star: core, rays, one long horizontal flare and a fainter vertical one.
    this.flare = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { ...u, uSize: { value: 2.6 } },
      vertexShader: 'varying vec2 vP;uniform float uSize;void main(){vP=position.xy;vec4 v=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.);v.xy+=position.xy*uSize;gl_Position=projectionMatrix*v;}',
      fragmentShader: NOISE + `varying vec2 vP;uniform float uTime,uShow,uGather;void main(){float r=length(vP),a=atan(vP.y,vP.x);
        float core=smoothstep(.040,.022,r)*5.,halo=.02/(r*r*14.+.02)*.55+exp(-r*5.5)*.32;
        float rays=pow(band(a*17.+40.),3.)*exp(-r*7.5)*.9+pow(band(a*61.+90.),5.)*exp(-r*5.)*.7;
        float h=exp(-abs(vP.y)*230.)*exp(-abs(vP.x)*2.6)*1.1,v=exp(-abs(vP.x)*260.)*exp(-abs(vP.y)*4.)*.5;
        float edge=smoothstep(1.,.6,r);vec3 c=vec3(1.,.93,.8)*(core+h*.8)+vec3(1.,.55,.24)*(halo*(1.+uGather*1.2)+rays)+vec3(1.,.7,.45)*(h+v)*.5;
        gl_FragColor=vec4(c*edge*uShow,1.);}`,
    }));
    this.flare.renderOrder = 5; scene.add(this.flare);

    // Camera stations: opening, research, close.
    const v = (...a) => new T.Vector3(...a);
    this.stations = [
      { at: v(-.55, .62, 6.7), to: v(.15, .42, 0), fov: 42 },
      { at: v(4.6, 2.6, 6.4), to: v(-.75, .55, -.4), fov: 42 },
      { at: v(-2.4, -.3, 5.4), to: v(-.35, .02, -1.2), fov: 48 },
    ];
  }

  buildCloud() {
    const n = this.count, scene = this.stage = new T.Scene();
    this.lens = new T.PerspectiveCamera(30, 1, .1, 60);
    const g = new T.BufferGeometry(), seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
    for (const name of ['position', 'bPos', 'aCol', 'bCol']) g.setAttribute(name, new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
    this.cloudUniforms = { uTime: this.shared.uTime, uPx: { value: 2 }, uMix: { value: 0 }, uShow: { value: 0 }, uFocus: { value: 8 } };
    this.cloud = new T.Points(g, new T.ShaderMaterial({
      transparent: true, uniforms: this.cloudUniforms,
      vertexShader: /* glsl */`
        attribute vec3 bPos,aCol,bCol;attribute vec4 aSeed;uniform float uTime,uPx,uMix,uShow,uFocus;varying vec3 vC;varying float vA;
        void main(){
          float t=smoothstep(aSeed.x*.45,aSeed.x*.45+.55,uMix),loose=sin(t*3.14159);
          vec3 p=mix(position,bPos,t);
          float a=loose*(1.4+aSeed.y*2.2);p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz*(1.+loose*(.3+aSeed.z*1.1));
          p.y+=loose*(aSeed.w-.35)*1.5;
          float away=1.-uShow;p+=(aSeed.xyz-vec3(.5,.35,.5))*away*vec3(7.,4.,7.)*(.4+aSeed.w);
          // A few points never settle.
          float stray=step(.984,aSeed.w);p+=stray*vec3(sin(uTime*.2+aSeed.x*40.)*.5,.25+fract(aSeed.y+uTime*.02)*1.3,cos(uTime*.17+aSeed.z*40.)*.4)*.55;
          p+=sin(uTime*.7+aSeed.xyz*30.)*.0028;
          vec4 v=modelViewMatrix*vec4(p,1.);
          vC=mix(aCol,bCol,t)*(1.+loose*.4)*(.86+.28*sin(uTime*(.6+aSeed.y)+aSeed.z*50.)*aSeed.w);
          vC=mix(vC*1.75,vec3(1.6),step(.996,aSeed.y));
          float blur=clamp(abs(-v.z-uFocus)*.13-.12,0.,.45);
          vA=clamp(uShow*1.4-aSeed.x*.4,0.,1.)*(1.-blur*.7);
          gl_PointSize=uPx*(.72+aSeed.z*.5+blur*1.9+step(.996,aSeed.y)*.7)*uFocus/-v.z;
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader: 'varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5||vA<.02)discard;gl_FragColor=vec4(vC*(1.12-d*.7),vA*smoothstep(.5,.34,d));}',
    }));
    this.cloud.frustumCulled = false;

    // Rippled floor of concentric dots.
    const rings = this.small ? 34 : 58, dots = [];
    for (let i = 3; i < rings; i++) { const r = i * (5.4 / rings), m = Math.round(r * (this.small ? 44 : 66)); for (let j = 0; j < m; j++) { const a = (j + (i % 2) * .5) / m * Math.PI * 2; dots.push(Math.cos(a) * r, r, Math.sin(a) * r); } }
    const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(dots, 3));
    this.floor = new T.Points(fg, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: this.cloudUniforms,
      vertexShader: 'uniform float uTime,uPx,uShow,uFocus;varying float vA;varying vec3 vC;void main(){float r=position.y,w=sin(r*7.-uTime*.9),a=atan(position.z,position.x);vec3 p=vec3(position.x,-.06+w*.03*smoothstep(.4,2.,r),position.z);vec4 v=modelViewMatrix*vec4(p,1.);float sweep=pow(.5+.5*cos(a*1.-r*1.3+uTime*.12),5.);vA=uShow*(.1+.32*max(0.,w)+sweep*.65)*smoothstep(5.4,2.,r)*smoothstep(.3,1.1,r);vC=mix(vec3(.52,.62,.8),vec3(1.,.93,.86),sweep);gl_PointSize=uPx*(.62+sweep*.45)*uFocus/-v.z;gl_Position=projectionMatrix*v;}',
      fragmentShader: 'varying float vA;varying vec3 vC;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vC*vA*smoothstep(.5,.2,d),1.);}',
    }));
    this.floor.frustumCulled = false;

    // Sheets of the project's own formulas and code.
    this.sheetUniforms = { uMap: { value: null }, uShow: { value: 0 }, uTime: this.shared.uTime };
    this.sheets = new T.Group();
    const sheet = (x, y, z, w, h, turn, part, soft, k) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
        uniforms: { ...this.sheetUniforms, uPart: { value: new T.Vector4(...part) }, uSoft: { value: soft }, uK: { value: k } },
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: NOISE + `varying vec2 vUv;uniform sampler2D uMap;uniform vec4 uPart;uniform float uSoft,uK,uShow,uTime;
          float ink(vec2 p){return texture2D(uMap,uPart.xy+p*uPart.zw,uSoft).r;}
          void main(){vec2 cell=vec2(190.,190.*uPart.w/uPart.z);vec2 p=vUv;float row=floor(p.y*24.);
            p.x+=(hash(vec2(row,floor(uTime*1.5)))-.5)*.012*step(.93,hash(vec2(row,floor(uTime*1.5)+9.)));
            float s=.0035+uSoft*.0012;vec3 c=vec3(ink(p+vec2(s,0.)),ink(p),ink(p-vec2(s,0.)));
            float dotm=mix(.72+.55*step(.32,hash(floor(p*cell*vec2(1.6,1.6)))),1.,min(1.,uSoft));
            float glint=1.+2.2*step(.985,hash(floor(p*vec2(60.,60.))+floor(uTime*.8)));
            gl_FragColor=vec4(c*vec3(1.,.96,1.05)*dotm*glint*uK*uShow,1.);}`,
      }));
      m.position.set(x, y, z); m.rotation.y = turn; m.renderOrder = -1; this.sheets.add(m);
    };
    sheet(-1.45, 2.3, -2.6, 2, 2, .5, [0, .5, .5, .5], 0, .5);
    sheet(1.75, 2.15, -2.1, 2.5, 2.5, -.5, [.5, .5, .5, .5], 0, .72);
    sheet(1.75, .5, 1.9, 1.5, .75, -.4, [0, .25, .5, .25], 3, .4);
    this.pivot = new T.Group(); this.pivot.add(this.cloud, this.floor); scene.add(this.pivot, this.sheets);
    this.textures = new Map(); this.pair = [];
  }

  sheetFor(id) {
    if (!this.textures.has(id)) {
      const t = new T.CanvasTexture(glyphs(id)); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4;
      this.textures.set(id, t);
    }
    return this.textures.get(id);
  }

  // from/to are project ids, t the way between them.
  setProject(from, to, t) {
    const g = this.cloud.geometry;
    [['position', 'aCol', from], ['bPos', 'bCol', to]].forEach(([p, c, id], i) => {
      if (this.pair[i] === id) return;
      const s = shape(id, this.count, T);
      g.attributes[p].array.set(s.p); g.attributes[c].array.set(s.c); g.attributes[p].needsUpdate = g.attributes[c].needsUpdate = true; this.pair[i] = id;
    });
    this.cloudUniforms.uMix.value = t;
    this.sheetUniforms.uMap.value = this.sheetFor(t < .5 ? from : to);
    this.sheetFade = from === to ? 1 : Math.abs(t * 2 - 1) ** 1.5;
  }

  buildPost() {
    const type = T.HalfFloatType, make = samples => new T.WebGLRenderTarget(4, 4, { type, samples, depthBuffer: samples > 0 });
    this.full = make(this.small ? 2 : 4); this.a = make(0); this.b = make(0); this.c = make(0); this.d = make(0);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.post = new T.Scene(); this.post.add(this.quad); this.flatCam = new T.Camera();
    const mat = (uniforms, fragmentShader) => new T.ShaderMaterial({ uniforms, vertexShader: FULL, fragmentShader, depthTest: false, depthWrite: false });
    this.bright = mat({ uMap: { value: null } }, 'varying vec2 vUv;uniform sampler2D uMap;void main(){vec3 c=min(texture2D(uMap,vUv).rgb,vec3(6.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.45,1.4,l),1.);}');
    this.blur = mat({ uMap: { value: null }, uStep: { value: new T.Vector2() } }, 'varying vec2 vUv;uniform sampler2D uMap;uniform vec2 uStep;void main(){vec3 c=texture2D(uMap,vUv).rgb*.227;c+=(texture2D(uMap,vUv+uStep*1.385).rgb+texture2D(uMap,vUv-uStep*1.385).rgb)*.316;c+=(texture2D(uMap,vUv+uStep*3.231).rgb+texture2D(uMap,vUv-uStep*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}');
    this.final = mat({ uMap: { value: null }, uNear: { value: null }, uFar: { value: null }, uTime: this.shared.uTime, uRing: { value: 1 }, uSize: { value: new T.Vector2() } }, NOISE + /* glsl */`
      varying vec2 vUv;uniform sampler2D uMap,uNear,uFar;uniform float uTime,uRing;uniform vec2 uSize;
      void main(){
        vec2 o=vUv-.5;float off=dot(o,o)*.0052;
        vec3 c=vec3(texture2D(uMap,vUv+o*off).r,texture2D(uMap,vUv).g,texture2D(uMap,vUv-o*off).b);
        vec3 n=texture2D(uNear,vUv).rgb,f=vec3(texture2D(uFar,vUv+o*.012).r,texture2D(uFar,vUv).g,texture2D(uFar,vUv-o*.012).b);
        // Painted night under the ring, plain black under the point clouds.
        float wash=vnoise(vUv*vec2(3.,2.)+4.)*.6+vnoise(vUv*9.)*.4;
        vec3 night=mix(vec3(.052,.036,.036),vec3(.026,.040,.074),smoothstep(.15,.95,vUv.y*.7+wash*.5))*(.8+wash*.4);
        c+=mix(vec3(.010,.011,.016),night,uRing)+n*.42+f*.5;
        c=1.-exp(-c*1.3);c=pow(c,vec3(1./1.5));c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.14);
        c*=1.-dot(o,o)*.55;
        vec2 px=vUv*uSize;float grain=hash(floor(px*.75)+fract(uTime*.37)*61.)-.5,tooth=vnoise(px*.32)-.5;
        c+=(grain*.058+tooth*.03*uRing)*(.35+c);
        gl_FragColor=vec4(c,1.);
      }`);
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, this.small ? 1.75 : 1.6, Math.sqrt((this.small ? 1.5e6 : 3.4e6) / (w * h)));
    this.w = w; this.h = h; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    const W = Math.round(w * ratio), H = Math.round(h * ratio);
    this.full.setSize(W, H); for (const t of [this.a, this.b]) t.setSize(W >> 2, H >> 2); for (const t of [this.c, this.d]) t.setSize(W >> 4, H >> 4);
    this.final.uniforms.uSize.value.set(w, h);
    this.shared.uPx.value = 1.75 * ratio; this.ratio = ratio;
    this.lens.aspect = this.camera.aspect = w / h;
    this.wide = w / h > 1.05;
  }

  aim() {
    const { views } = this.state, [a, b, t] = views, A = this.stations[a], B = this.stations[b], cam = this.camera;
    cam.position.lerpVectors(A.at, B.at, t); const to = this._to || (this._to = new T.Vector3()); to.lerpVectors(A.to, B.to, t);
    // On narrow screens step back and keep the star in frame.
    const narrow = clamp01((1.15 - cam.aspect) / .7);
    cam.position.addScaledVector(cam.position.clone().sub(to).normalize(), narrow * .8);
    if (this.wide) to.x -= (a === 0 ? 1 - t : 0) * 1.05; else to.y -= narrow * (a === 0 ? 1 - t : 0) * 1.05;
    this.look.x += (this.pointer.x - this.look.x) * .05; this.look.y += (this.pointer.y - this.look.y) * .05;
    cam.position.x += this.look.x * .28; cam.position.y -= this.look.y * .14;
    cam.fov = A.fov + (B.fov - A.fov) * t + narrow * 9; cam.updateProjectionMatrix(); cam.lookAt(to);
  }

  render(time) {
    const r = this.renderer, { work, ring } = this.state;
    this.time = time; this.shared.uTime.value = time;
    this.shared.uShow.value = ring; this.shared.uGather.value = this.gather;
    this.cloudUniforms.uShow.value = work; this.sheetUniforms.uShow.value = work * (this.sheetFade ?? 1);
    r.setRenderTarget(this.full); r.setClearColor(0x000000, 1); r.clear();
    this.aim();
    this.upright.visible = this.flat.visible = this.planet.visible = this.flare.visible = ring > .01;
    this.upright.children[0].rotation.y = 0;
    r.render(this.ring, this.camera);
    if (work > .01 && this.pair.length) {
      r.clearDepth();
      const lens = this.lens, narrow = !this.wide, dist = narrow ? 12.4 : Math.max(8.2, 8.2 * 1.62 / lens.aspect);
      lens.fov = narrow ? 34 : 30; this.cloudUniforms.uFocus.value = dist; this.cloudUniforms.uPx.value = (narrow ? 1.7 : Math.max(2.1, this.h / 350)) * this.ratio;
      lens.position.set(this.look.x * .5, 2.5 - this.look.y * .25, dist); lens.lookAt(0, 1.08, 0);
      // Leave the reading column free: object right of centre, or above it on phones.
      const dx = narrow ? 0 : -.215 * this.w, dy = narrow ? .235 * this.h : .0;
      lens.setViewOffset(this.w, this.h, dx, dy, this.w, this.h); lens.updateProjectionMatrix();
      this.pivot.rotation.y = -.32 + Math.sin(time * .13) * .34 + this.look.x * .25 + (this.spin || 0);
      this.sheets.position.x = narrow ? 0 : .1;
      r.render(this.stage, lens);
    }
    const pass = (m, target) => { this.quad.material = m; r.setRenderTarget(target); r.render(this.post, this.flatCam); };
    const blur = (from, via, times) => { for (let i = 0; i < times; i++) for (const [src, dst, x, y] of [[from, via, 1, 0], [via, from, 0, 1]]) { this.blur.uniforms.uMap.value = src.texture; this.blur.uniforms.uStep.value.set(x / src.width, y / src.height); pass(this.blur, dst); } };
    this.bright.uniforms.uMap.value = this.full.texture; pass(this.bright, this.a); blur(this.a, this.b, 1);
    this.bright.uniforms.uMap.value = this.a.texture; pass(this.bright, this.c); blur(this.c, this.d, 2);
    const f = this.final.uniforms; f.uMap.value = this.full.texture; f.uNear.value = this.a.texture; f.uFar.value = this.c.texture; f.uRing.value = 1 - work;
    pass(this.final, null);
  }
}
export { smooth, clamp01 };
