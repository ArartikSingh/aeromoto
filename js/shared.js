// Things every material shares: light, sky colours, haze, the curve of the world.
import * as T from '../vendor/three.module.min.js';
// phones get a lighter build of everything: same places, same colours, less work per picture (add #lite to the address to see it on a computer)
export const LITE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || location.hash.includes('lite'));
export const U = {
  uT: { value: 0 }, uT12: { value: 0 }, uCam: { value: new T.Vector3() }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunC: { value: new T.Color() }, uAmb: { value: new T.Color() }, uGnd: { value: new T.Color() },
  uZen: { value: new T.Color() }, uMid: { value: new T.Color() }, uHor: { value: new T.Color() }, uNight: { value: 0 }, uGold: { value: 0 }, uGlow: { value: 1 },
  uHaze: { value: 1 / 30000 }, uOrg: { value: new T.Vector3() }, uNoise: { value: null }, uWind: { value: new T.Vector2(.8, -.6) }, uMap: { value: null }, uLift: { value: 0 }, uCW: { value: new T.Vector2() }, uPW: { value: new T.Vector2() }, uGY: { value: 0 },
  uBike: { value: new T.Vector4(0, 0, 0, 0) }, uToon: { value: 1 }, uDot: { value: 6 }, uLandT: { value: null }, uLights: { value: null }, uSeaA: { value: new T.Color() }, uSeaB: { value: new T.Color() }, uLeaf: { value: new T.Color() },
  uA: { value: new T.Color(0, .7, 1) }, uB: { value: new T.Color(1, 0, .4) }, uC: { value: new T.Color(1, .8, 0) }, uGl1: { value: new T.Color() }, uGl2: { value: new T.Color() }, uW1: { value: new T.Color() }, uW2: { value: new T.Color() }, uW3: { value: new T.Color() }, uRoof: { value: new T.Color() }, uRock: { value: new T.Color() }, uBloom: { value: new T.Color() }, uDeck: { value: 0 }, uStyle: { value: 0 },
};
// maps that scroll with you: send only the newly uncovered rows and columns to the graphics chip, not the whole map again.
// The map is N cells square and wraps round; it was centred on cell (ox, oz) and is now centred on (cx, cz). False: send all of it.
export const gfx = { R: null };
export function sendStrips(t, N, ch, ox, oz, cx, cz) {
  const R = gfx.R, p = R && R.properties.get(t), dx = cx - ox, dz = cz - oz; if (!p || !p.__webglTexture || p.__version !== t.version || Math.abs(dx) + Math.abs(dz) > N / 10) return false;
  const gl = R.getContext(), H = N / 2, a = t.image.data, F = ch === 2 ? gl.RG : gl.RGBA, Y = a instanceof Float32Array ? gl.FLOAT : gl.HALF_FLOAT, put = (x, y, w, h) => gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, F, Y, a, (y * N + x) * ch);
  const wrap = (from, to, f) => { const n = to - from; if (n <= 0) return; const s = ((from % N) + N) % N, k = Math.min(n, N - s); f(s, k); if (n > k) f(0, n - k); };
  R.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, N);
  wrap(dx > 0 ? ox + H : cx - H, dx > 0 ? cx + H : ox - H, (s, k) => put(s, 0, k, N)); wrap(dz > 0 ? oz + H : cz - H, dz > 0 ? cz + H : oz - H, (s, k) => put(0, s, N, k)); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); return true;
}
export const SPLIT = 5600;           // nearer than this is drawn as solid ground you ride on, further is the backdrop. Same places in both.
// How the endless slope is shown: true size close by; far off it falls away the same in every direction and meets the land below.
export const dropY = (dx, dz) => { const D = Math.hypot(dx, dz); let c = Math.min(1, Math.max(0, (D - 60) / 840)); c = c * c * (3 - 2 * c); const s = Math.max(.19 * D - 1100, 0); let l = Math.min(1, Math.max(0, (D - 700) / 4700)); l = l * l * (3 - 2 * l); return -U.uLift.value * l - c * .19 * (D + dz) + s * s / (s + 150) - D * D / 660000; };
export const SKY = /* glsl */`${LITE ? '#define PHONE' : ''}
uniform vec3 uCam,uSun,uSunC,uAmb,uGnd,uZen,uMid,uHor,uOrg,uSeaA,uSeaB,uA,uB,uC; uniform float uT,uT12,uNight,uGold,uGlow,uHaze,uToon,uDot,uStyle,uGY; uniform sampler2D uNoise,uMap; uniform vec2 uCW; uniform float uLift;
vec4 bioAt(vec2 w){ return texture2D(uMap,(w/130.+.5)/512.); }          // at a true place in the world: height, sand, snow(+) or forest(-), summit height
float edgeJ(vec2 w){ return (texture2D(uNoise,w/1024.).g-.5)*.5+(texture2D(uNoise,w/128.).r-.5)*.4; }
float rockAt(float alt,float up,vec2 w){ float n=texture2D(uNoise,w/512.).b-.5; return smoothstep(210.,216.,alt+up*150.+n*120.+(texture2D(uNoise,w/2048.).r-.5)*120.)*smoothstep(.100,.112,up+n*.05); }   /* high up, steep faces are bare rock; gentle ground keeps its grass */
float edgeOf(float a,float j){ return a+j*a*(1.-a)*3.; }   /* the same ragged border for the paint, the grass and the ripples */
float dropY(vec2 d){ float D=length(d),c=smoothstep(60.,900.,D),s=max(.19*D-1100.,0.); return -uLift*smoothstep(700.,5400.,D)-c*.19*(D+d.y)+s*s/(s+150.)-D*D/660000.; }
vec3 skyBase(vec3 d){ float h=max(d.y,0.)*(1.+uLift*.0021); vec3 c=mix(uHor,uMid,smoothstep(0.,.24,h)); c=mix(c,uZen,smoothstep(.10,.72,h));
  float s=max(dot(d,uSun),0.); return c+uSunC*uGlow*(pow(s,6.)*.040+pow(s,30.)*.14); }
/* the air between you and a place: mist lying in the low ground, then ridge after ridge paler until land and sky are one */
vec3 hazed(vec3 c,vec3 rel,float k){ float D=length(rel),H=length(rel.xz); vec3 d=rel/max(D,.001); vec3 a=skyBase(normalize(vec3(d.x,max(d.y,0.)*.5+.015,d.z))); float f=1.-exp(-D*k);
  if(H>600.){ float hi=clamp(uLift/700.,0.,1.),e=rel.y+uCam.y-uGY-.19*rel.z-dropY(rel.xz),low=1.-smoothstep(4.,60.+H*.010,e); float glow=max(dot(d,uSun),0.); f=max(f*.7,1.-exp(-pow(H/18500.,1.75)));
    if(low>.003){ vec2 w=uCW+rel.xz; float n=texture2D(uNoise,w/11000.+uT*vec2(.0005,.0003)).g*.62+texture2D(uNoise,w/3100.-uT*vec2(.0007,.0011)).r*.42; float m=low*smoothstep(1800.,6500.,H)*smoothstep(.49,.66,n+.06*smoothstep(6000.,16000.,H))*mix(.45,.72,hi)*(1.-.85*smoothstep(.35,.6,bioAt(w).g));
      vec3 mc=mix(a,uSunC*.28+uAmb*.60,.55*(1.-uNight*.6))+uSunC*.10*glow*glow*glow; c=mix(c,mc,m); }
    a=mix(mix(uMid,a,.42),a,smoothstep(.10,.80,f)); float lc=dot(c,vec3(.3,.59,.11)); a=mix(a,min(dot(a,vec3(.3,.59,.11))*c/max(lc,.02),vec3(1.4)),.55*(1.-smoothstep(.25,.85,f))*(1.-uNight*.6)); }   /* middle distance turns blue, the last of it turns to light */
  return mix(c,a,f); }
#if !defined(VERT) || defined(PHONE)
float cloudShade(vec2 w,float D){ return smoothstep(.53,.60,texture2D(uNoise,w/15000.+uT*vec2(.0009,.0004)).b*.7+texture2D(uNoise,w/5200.+uT*vec2(.0026,.0012)).g*.3)*(1.-uNight); }   /* shadows of the clouds */
// the kind of country painted over the fields: dark woods, golden sand with dune shadows, blue-white snow
vec3 country(vec3 g,vec4 b,vec2 w,float D){
  vec4 n1=texture2D(uNoise,w/1024.),n2=texture2D(uNoise,w/128.),n3=vec4(.5); if(b.g+abs(b.b)>.12) n3=texture2D(uNoise,w/2048.); float wood=max(-b.b,0.),snow=max(b.b,0.),j=(n1.g-.5)*.5+(n2.r-.5)*.4,far=smoothstep(500.,5000.,D);
  g=mix(g,g*vec3(.40,.62,.55),smoothstep(.36,.60,wood+j)*(.72+.28*step(.5,n1.b)));
  float ss=smoothstep(.44,.54,b.g+j*b.g*(1.-b.g)*3.); if(ss>0.){ vec3 s=mix(vec3(.350,.128,.060),vec3(.440,.180,.090),smoothstep(.40,.58,n1.r*.6+n2.r*.4)); float du=texture2D(uNoise,vec2(w.x/4096.,w.y/1024.)+(n3.rg-.5)*.10).g; s=mix(s,vec3(.23,.070,.040),smoothstep(.70,.74,du+.10*n1.r)*.75*far); s=mix(s,vec3(.54,.250,.120),smoothstep(.56,.52,du)*.35*far); g=mix(g,s,ss); }
  g*=mix(vec3(1.),mix(vec3(.60,.70,.74),vec3(.70),smoothstep(400.,2600.,D)),cloudShade(w,D));
  float sn=smoothstep(.44,.54,snow+j*snow*(1.-snow)*3.); if(sn>0.){ vec3 s=mix(vec3(.19,.30,.47),vec3(.285,.385,.52),smoothstep(.42,.56,n1.r*.6+n2.g*.4)); s=mix(s,vec3(.10,.24,.20),smoothstep(.70,.75,n3.g*.7+n1.b*.35)*.8*far); g=mix(g,s,sn); }
  return g; }
#endif
#ifndef VERT
float dots(float s){ vec2 p=mat2(.866,.5,-.5,.866)*gl_FragCoord.xy*(6.2832/s); return .5+.25*(cos(p.x)+cos(p.y)); }
// comic light: two flat steps with printed dots where they meet
vec3 trueHue(vec3 lit,vec3 own,float k){ const vec3 w=vec3(.2126,.7152,.0722); return mix(lit,own*dot(lit,w)/max(dot(own,w),1e-3),k*(1.-.5*uNight)); }   // grass keeps its own green whatever colour the sky is
float toonC(float x){ return mix(clamp(x,0.,1.),smoothstep(.0,.03,x-.04)*.56+smoothstep(.0,.03,x-.50)*.44,uToon); }   // same light steps without printed dots, for the rider
float toonG(float x){ float d=dots(uDot)-.5; return mix(clamp(x,0.,1.),smoothstep(.0,.03,x+d*.14-.04)*.56+smoothstep(.0,.03,x+d*.20-.31)*.44,uToon); }     // for open land: flat ground is fully lit, no dots
float toonN(float x){ float d=dots(uDot)-.5; return mix(clamp(x,0.,1.),smoothstep(.0,.03,x+d*.20-.04)*.56+smoothstep(.0,.03,x+d*.34-.50)*.44,uToon); }
vec3 peaks(vec3 c,float alt,float up,vec2 w){
#ifdef PHONE
  if(alt+up*150.<85.) return c;   /* low land: no bare rock or snow caps here */
#endif
  float n=texture2D(uNoise,w/512.).b-.5,n2=texture2D(uNoise,w/2048.).r-.5; vec3 rock=mix(vec3(.066,.054,.066),vec3(.125,.105,.115),step(.30,up+n*.3)); c=mix(c,rock,rockAt(alt,up,w)); return mix(c,vec3(.33,.42,.54),smoothstep(330.,338.,alt+n*90.+n2*160.-up*120.)); }
vec3 seaCol(vec2 w,vec3 vd,float D,float sh,float sl){
  vec2 q=w/8192.; vec2 wv=texture2D(uNoise,q*1.+uT*.0004).rg-.5; vec2 f=q*vec2(1.,2.)+wv*1.3; float cur=smoothstep(.80,.84,texture2D(uNoise,f).g*.72+texture2D(uNoise,f*3.+wv).g*.42)*smoothstep(.40,.62,texture2D(uNoise,q).r+.12);
  vec3 c=mix(uSeaA,uSeaB,sh*sh); c=mix(c,uSeaA*.18+uSeaB*.03,uNight)*(.55+uSunC*.28); float far=smoothstep(900.,5000.,D);
  c+=(uSunC*.22+uAmb*.35)*cur*.7*far; vec2 r1=texture2D(uNoise,w/256.+uT*vec2(.004,.010)).rb-.5,r2=texture2D(uNoise,w/64.-uT*vec2(.012,-.035)).rb-.5; vec3 n=normalize(vec3((r1+r2)*.16*(1.-far*.6),1.).xzy); float fr=pow(1.-max(dot(-vd,vec3(0.,1.,0.)),0.),4.);
  c=mix(c,skyBase(reflect(vd,n)),.06+.52*fr); float sp0=max(dot(reflect(vd,n),uSun),0.),sp=pow(sp0,70.); float gk=mix(texture2D(uNoise,vec2(w.x/7.,w.y/2.4)+uT*.12).g,texture2D(uNoise,vec2(w.x/90.,w.y/26.)+uT*.03).g,smoothstep(60.,300.,D)); c+=uSunC*mix(sp*(.05+.75*smoothstep(.56,.60,texture2D(uNoise,vec2(w.x/420.,w.y/110.)+r1*.05).g)),(step(.84,pow(sp0,70.)*(.05+1.42*gk))*.85+sp*.07),uToon*(1.-far));
  float hi=smoothstep(110.,420.,D),e=mix(texture2D(uNoise,w/64.+vec2(uT*.010,uT*.05)+r1*.10).g,texture2D(uNoise,w/330.+vec2(uT*.003,uT*.012)+r1*.22).g,hi); float pz=texture2D(uNoise,w/1500.+.3).b; float le=e-mix(.86,.72,pz); float ln=smoothstep(.0,.012,le)*(1.-smoothstep(.030,.044,le)*mix(1.,.35,far))*(1.-far); c=mix(c,uSunC*.30+uAmb*.62,ln*.42);                       // drawn wave lines
  float st=texture2D(uNoise,vec2(w.x/32.,w.y/256.+uT*.16)).g*.6+texture2D(uNoise,vec2(w.x/12.8,w.y/128.+uT*.28)).b*.5; c=mix(c,uSeaB*.45+uSunC*.22+uAmb*.45,smoothstep(.76-.36*sl,.79-.36*sl,st)*smoothstep(.03,.16,sl)*.8);   // white water on the slides
  return c; }
#endif
`;
// patch a stock three.js lit material so it bends with the world and fades into the sky
export function patch(m, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n#define VERT\n${SKY}\nvarying vec3 vRel;\n${o.vhead || ''}`)
      .replace('#include <beginnormal_vertex>', o.normal || '#include <beginnormal_vertex>').replace('#include <begin_vertex>', o.begin || '#include <begin_vertex>')
      .replace('#include <project_vertex>', `vec4 wp0=vec4(transformed,1.);
#ifdef USE_INSTANCING
 wp0=instanceMatrix*wp0;
#endif
 wp0=modelMatrix*wp0; wp0.y+=dropY(wp0.xz-uCam.xz); vRel=wp0.xyz-uCam; vec4 mvPosition=viewMatrix*wp0; gl_Position=projectionMatrix*mvPosition;`);
    for (const k of ['lights_lambert_pars_fragment', 'lights_physical_pars_fragment']) s.fragmentShader = s.fragmentShader.replace(`#include <${k}>`, T.ShaderChunk[k].replace('saturate( dot( geometryNormal, directLight.direction ) )', (o.mask ? 'toonC' : o.land ? 'toonG' : 'toonN') + '( dot( geometryNormal, directLight.direction ) )'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SKY}\nvarying vec3 vRel;\n${o.fhead || ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n${o.color || ''}`)
      .replace('#include <opaque_fragment>', `${o.light || ''}\n#include <opaque_fragment>\n gl_FragColor.rgb=hazed(gl_FragColor.rgb,vRel,uHaze);${o.mask ? '\n gl_FragColor.a=0.;' : o.soft ? '\n gl_FragColor.a=.75;' : o.ink ? `\n gl_FragColor.a=${o.near ? `length(vRel)<${o.near}?.75:.5` : '.5'};` : ''}`);
    if (o.frag) s.fragmentShader = o.frag(s.fragmentShader);
  };
  m.customProgramCacheKey = () => (o.key || '') + (o.mask ? 'm' : '') + (o.ink ? 'i' : '') + (o.soft ? 's' : '') + (o.land ? 'g' : ''); return m;
}
export const keepAlpha = { blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, transparent: true };
// tiling noise: R soft, G ridged, B fine, A white
export function noiseTexture() {
  const N = 256, d = new Uint8Array(N * N * 4), rnd = (() => { let s = 12345; return () => (s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0, (s >>> 0) / 4294967296); })();
  const lat = {}; const vn = (x, y, p, k) => { const L = lat[p + '_' + k] ||= Float32Array.from({ length: p * p }, rnd); const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = (i, j) => L[((j % p + p) % p) * p + (i % p + p) % p]; return (a(ix, iy) * (1 - u) + a(ix + 1, iy) * u) * (1 - v) + (a(ix, iy + 1) * (1 - u) + a(ix + 1, iy + 1) * u) * v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 0, r = 0, f = 0, w = .5, p = 4; for (let o = 0; o < 6; o++, p *= 2, w *= .5) { const q = vn(x / N * p, y / N * p, p, 1); a += q * w; const g = vn(x / N * p, y / N * p, p, 2); r += (1 - Math.abs(g * 2 - 1)) * w; } p = 32; w = .55; for (let o = 0; o < 3; o++, p *= 2, w *= .5) f += vn(x / N * p, y / N * p, p, 3) * w;
    const i = (y * N + x) * 4; d[i] = a * 255; d[i + 1] = r * 255; d[i + 2] = f * 255; d[i + 3] = rnd() * 255;
  }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = LITE ? 1 : 8; t.needsUpdate = true; return t;
}
