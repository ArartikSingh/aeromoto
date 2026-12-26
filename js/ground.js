// Everything you ride through: hill mesh, grass, flowers, trees, turbines. All heights come from terrain.js.
import * as T from '../vendor/three.module.min.js';
import { U, patch, LITE, sendStrips } from './shared.js';
import { UNIVERSES } from './worlds.js';
import { height, farHeight, dirtPaint, treeAt, TREE_CELL, houseAt, HOUSE, lane, hash, noise, cityMask, sandAt, peakAt } from './terrain.js';

const N = 256, HALF = LITE ? 64 : 96, LEVELS = 8, S0 = LITE ? .75 : .5;
class Level {                                       // one scrolling height map; only the strips you uncover are recomputed
  constructor(l) { this.l = l; this.s = S0 * 2 ** l; this.a = new Float32Array(N * N * 2); this.t = new T.DataTexture(this.a, N, N, T.RGFormat, T.FloatType); this.t.minFilter = this.t.magFilter = T.NearestFilter; this.cx = this.cz = null; }
  cell(i, j) { const k = ((j & 255) * N + (i & 255)) * 2, x = i * this.s, z = j * this.s; if (this.l < 4) { this.a[k] = height(x, z); this.a[k + 1] = dirtPaint(x, z, false, this.s * 2.2); } else { this.a[k] = farHeight(x, z); this.a[k + 1] = dirtPaint(x, z, true, this.s * 2.2); } }
  async fill(x, z, tick) {
    const cx = Math.floor(x / this.s), cz = Math.floor(z / this.s), R = N / 2; for (let j = cz - R; j < cz + R; j++) { for (let i = cx - R; i < cx + R; i++) this.cell(i, j); if (!(j & 7)) await tick((this.l + (j - cz + R) / N) / LEVELS); } this.cx = cx; this.cz = cz; this.t.needsUpdate = true;
  }
  center(x, z) {
    const cx = Math.floor(x / this.s), cz = Math.floor(z / this.s), R = N / 2; if (cx === this.cx && cz === this.cz) return;
    if (this.cx === null || Math.abs(cx - this.cx) >= N || Math.abs(cz - this.cz) >= N) { for (let j = cz - R; j < cz + R; j++) for (let i = cx - R; i < cx + R; i++) this.cell(i, j); }
    else {
      const dx = cx - this.cx, dz = cz - this.cz;
      for (let i = dx > 0 ? this.cx + R : cx - R; i < (dx > 0 ? cx + R : this.cx - R); i++) for (let j = cz - R; j < cz + R; j++) this.cell(i, j);
      for (let j = dz > 0 ? this.cz + R : cz - R; j < (dz > 0 ? cz + R : this.cz - R); j++) for (let i = cx - R; i < cx + R; i++) this.cell(i, j);
    }
    const ox = this.cx, oz = this.cz; this.cx = cx; this.cz = cz; if (ox === null || !sendStrips(this.t, N, 2, ox, oz, cx, cz)) this.t.needsUpdate = true;
  }
}
const HF = `uniform highp sampler2D uH; uniform vec4 uL; uniform vec2 uCell;   // uL: spacing, morph start, origin y
vec2 hf(ivec2 c){ return texelFetch(uH,c&255,0).rg; }
vec2 hb(vec2 p){ vec2 f=floor(p); ivec2 i=ivec2(f); p-=f; return mix(mix(hf(i),hf(i+ivec2(1,0)),p.x),mix(hf(i+ivec2(0,1)),hf(i+ivec2(1,1)),p.x),p.y); }`;
const GRASSCOL = `
uniform vec3 uBloom,uRock; uniform sampler2D uLandT; vec3 grassTone(vec2 w){ vec4 a=texture2D(uNoise,w/512.),b=texture2D(uNoise,w/64.); return texture2D(uLandT,w/8192.).rgb*mix(vec3(.56,.70,.62),vec3(1.12,1.07,.92),smoothstep(.36,.62,a.g*.6+b.r*.5))*(1.+.26*(b.b-.5)); }`;

const WEDGE = .66;                   // grass is planted in a square in front of the camera, not a circle round it
export class Ground {
  constructor(scene, assets, q) {
    this.pal = UNIVERSES[0]; this.scene = scene; this.q = q; this.levels = Array.from({ length: LEVELS }, (_, l) => new Level(l)); this.org = new T.Vector3(); this.rings = [];
    this.makeMesh(); this.makeGrass(); this.makeFlowers(); this.makeTrees(); this.makeHouses(); this.makeTurbines(); this.gone = new Set();
  }
  levelUniforms(l) { const L = this.levels[l]; return { uH: { value: L.t }, uL: { value: new T.Vector4(L.s, HALF * .78, 0, 0) }, uCell: { value: new T.Vector2() } }; }
  makeMesh() {
    for (let l = 0; l < LEVELS; l++) {
      const pos = [], idx = [], W = HALF * 2 + 1, h = HALF / 2 - 1;
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) pos.push(i - HALF, 0, j - HALF);
      for (let j = 0; j < W - 1; j++) for (let i = 0; i < W - 1; i++) { const x = i - HALF, z = j - HALF; if (l && x >= -h && x < h && z >= -h && z < h) continue; if (LITE && l === LEVELS - 1 && Math.hypot(x + .5, z + .5) * S0 * 2 ** l > 6000) continue; const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(idx);
      const u = this.levelUniforms(l), m = patch(new T.MeshLambertMaterial(), {
        key: 'ground', land: true, uniforms: u, vhead: HF + 'varying vec2 vW,vPt; varying float vDirt,vSl,vAlt;',
        normal: `ivec2 gc=ivec2(position.xz)+ivec2(uCell); vec2 h0=hf(gc); float mo=clamp((max(abs(position.x),abs(position.z))-uL.y)/(${HALF}.*.97-uL.y),0.,1.); int st=mo>.5?2:1;
          ivec2 od=gc&1; ivec2 ea=ivec2(od.x,0),eb=ivec2(0,od.y); float hc=h0.x; if(od.x==1&&od.y==1) hc=(((gc.x>>1)+(gc.y>>1)&1)==0)?.5*(hf(gc-od).x+hf(gc+od).x):.5*(hf(gc+ivec2(1,-1)).x+hf(gc+ivec2(-1,1)).x); else if(od.x==1) hc=.5*(hf(gc-ea).x+hf(gc+ea).x); else if(od.y==1) hc=.5*(hf(gc-eb).x+hf(gc+eb).x);
          float hy=mix(h0.x,hc,mo); vec3 objectNormal=normalize(vec3(hf(gc-ivec2(st,0)).x-hf(gc+ivec2(st,0)).x,2.*uL.x*float(st),hf(gc-ivec2(0,st)).x-hf(gc+ivec2(0,st)).x)); float on=step(1.6,h0.y),wet=step(4.,h0.y); vDirt=mix(h0.y,-wet,on); vPt=vec2(h0.y-4.*wet,1.)*on; vSl=objectNormal.y;`,
        begin: `vec3 transformed=vec3(position.x*uL.x,hy-uL.z,position.z*uL.x); vW=transformed.xz+modelMatrix[3].xz+uOrg.xz; vAlt=transformed.y-uGY-.19*(transformed.z+modelMatrix[3].z-uCam.z);`,
        fhead: 'varying vec2 vW,vPt; varying float vDirt,vSl,vAlt; uniform sampler2D uLights;' + GRASSCOL,
        color: `float rd=length(vRel.xz); ${LITE ? '' : 'if(rd>6000.) discard;'} vec4 bio=bioAt(uCW+vRel.xz); float ej=edgeJ(vW),sand=smoothstep(.44,.54,edgeOf(bio.g,ej)),snow=smoothstep(.44,.54,edgeOf(max(bio.b,0.),ej)),bare=max(sand,snow); float pv0=vPt.x/max(vPt.y,.01),rmp=step(.7,vPt.y)*step(abs(pv0-2.5),.45),sea=smoothstep(.05,.30,-vDirt)*(1.-rmp),rod=smoothstep(.75,1.05,vDirt)*(1.-rmp);
          vec4 n1=texture2D(uNoise,vW/8.),n2=texture2D(uNoise,vW/32.); vec3 gr=grassTone(vW)*mix(.70,1.12,smoothstep(20.,150.,rd))*(.88+.24*n1.b); vec3 di=mix(vec3(.215,.104,.044),vec3(.330,.176,.080),smoothstep(.45,.55,n1.r*.6+n2.g*.5));
          float fd=smoothstep(28.,70.,rd)*smoothstep(1500.,500.,rd); vec2 tq=vW/vec2(9.,21.),ti=floor(tq),tf=(fract(tq)-.5)*vec2(1.,-1.); vec2 th=fract(sin(vec2(dot(mod(ti,512.),vec2(12.98,78.2)),dot(mod(ti,512.),vec2(39.3,11.1))))*43758.5); tf-=(th-.5)*.45; float tk=min(abs(tf.x),min(abs(tf.x-tf.y*.62-.05),abs(tf.x+tf.y*.62+.05))); float tuft=step(tk,.030)*step(-.16,tf.y)*step(tf.y,.20)*step(.42,th.x); gr=mix(gr,gr*.42,tuft*fd*(1.-bare));
          vec2 bq=vW/3.2,bi=floor(bq); vec2 bh=fract(sin(vec2(dot(mod(bi,512.),vec2(12.98,78.2)),dot(mod(bi,512.),vec2(39.3,11.1))))*43758.5); float bl=step(length(fract(bq)-.5-(bh-.5)*.5),.20)*step(.80,bh.x)*step(.54,n2.r+n1.g*.15)*smoothstep(26.,60.,rd)*smoothstep(420.,160.,rd); gr=mix(gr,bh.y<.5?vec3(.80):uBloom,bl*(1.-bare)*(1.-.75*smoothstep(150.,600.,uLift))); gr=country(gr,bio,vW,rd); gr*=mix(vec3(1.),vec3(.84,.70,.74),sand); di=mix(di,gr*.74,bare);
          // sand: wind ripples close by, long drawn dune lines further out. snow: soft blue drifts
          if(sand>0.){ vec2 wq=texture2D(uNoise,vW/256.).rg-.5; float rp=sin((vW.y+wq.x*26.+wq.y*8.)*6.28318*1.25),r2=fract((vW.y+vW.x*.25)/32.+wq.x*1.9+wq.y*.6); gr*=mix(1.,.90+.16*step(.15,rp),sand*smoothstep(46.,14.,rd)); gr=mix(gr,gr*.70,sand*step(r2,.055)*smoothstep(12.,40.,rd)*smoothstep(1500.,500.,rd)); gr=mix(gr,gr*1.14,sand*step(.055,r2)*step(r2,.30)*smoothstep(12.,40.,rd)*smoothstep(1500.,500.,rd)); }
          if(bare>0.){ float sd=dot(normalize(vNormal),normalize((viewMatrix*vec4(uSun,0.)).xyz)); gr=mix(gr,gr*mix(vec3(.60,.50,.62),vec3(.62,.72,.92),snow),bare*(1.-uNight*.6)*smoothstep(.20,.17,sd+(n2.r-.5)*.05)); gr=mix(gr,gr*1.18,bare*smoothstep(.46,.49,sd)); }
          if(snow>0.){ vec2 wq=texture2D(uNoise,vW/256.).rg-.5; float r2=fract((vW.y*.6+vW.x*.5)/32.+wq.x*2.2); gr=mix(gr,vec3(.17,.28,.47),snow*step(r2,.10)*.55*smoothstep(1500.,500.,rd)); gr+=snow*step(.985,n1.b*.6+n2.b*.55)*.12; }
          // steep ground is cut rock: coloured layers with ink between them
          float rk=(1.-sand)*smoothstep(.885,.865,vSl+(n1.r-.5)*.05+.12*smoothstep(8.,70.,bio.a)),ly=vAlt/5.5+n2.g*1.3,li=floor(ly),lh=fract(sin(li*12.98)*43758.5); vec3 rc=uRock*(.10+.12*lh); rc*=.82+.36*n1.b; rc=mix(rc,rc*.35,step(fract(ly),.10)); gr=mix(gr,rc,rk*(1.-rmp));
          gr=peaks(gr,vAlt-bio.a,1.-vSl,vW); float dm=smoothstep(.30,.42,vDirt+(n1.r-.5)*.45)*(1.-rod)*(1.-rmp); diffuseColor.rgb=mix(gr,di,dm); vec2 pq=vW/vec2(4.,8.); pq.y+=.5*mod(floor(pq.x),2.); vec2 pw=abs(fract(pq)-.5); float ph=fract(sin(dot(mod(floor(pq),512.),vec2(12.98,78.2)))*43758.5),pn=smoothstep(260.,90.,rd); vec3 pv=mix(vec3(.16,.17,.24),mix(vec3(.12,.13,.21),vec3(.23,.23,.31),ph),pn);  pv=mix(pv,vec3(.05,.04,.10),max(step(.482,pw.x),step(.491,pw.y))*pn); diffuseColor.rgb=mix(diffuseColor.rgb,pv*(.85+.3*n1.b),rod);
          // painted ramps: running arrows in the universe's own ink colours
          float av=abs(pv0-2.5)/.45,ch=fract((vW.y+av*15.)/15.+uT*1.4); vec3 pt=mix(uA,vec3(1.,.98,.92),smoothstep(.44,.47,ch)*smoothstep(.97,.94,ch)); pt=mix(pt,uB,smoothstep(.80,.82,av)); pt=mix(pt,vec3(1.),smoothstep(.93,.94,av)); diffuseColor.rgb=mix(diffuseColor.rgb,pt*.85,rmp);
          float shore=smoothstep(.02,.10,-vDirt)*(1.-sea)*(1.-rmp); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.37,.205,.095),shore);`,
        light: `float sh=dot(reflectedLight.directDiffuse,vec3(.333))/max(dot(diffuseColor.rgb,vec3(.333)),1e-3); vec3 vd=normalize(vRel); outgoingLight+=diffuseColor.rgb*vec3(.35,1.05,.40)*sh*(1.-dm)*(1.-sea)*(1.-bare)*pow(max(dot(vd,uSun),0.),3.)*.30; outgoingLight=trueHue(outgoingLight,gr,(.86-.30*bare)*(1.-dm)*(1.-rmp)*(1.-rod)*(1.-sea)); outgoingLight+=rmp*pt*(.25+.9*uNight);
          if(sea>0.){ vec3 wc=seaCol(vW,vd,rd,smoothstep(1.,.35,-vDirt),clamp(1.-vSl,0.,1.)); outgoingLight=mix(outgoingLight,wc*mix(1.,.62+.38*clamp(sh*1.6,0.,1.),.5),sea); } outgoingLight+=uNight*texture2D(uLights,vW/8192.).r*vec3(1.,.62,.22)*1.6*smoothstep(90.,500.,rd)*(1.-sea)*(1.-bare);`,
      });
      const me = new T.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.u = u; this.scene.add(me); this.rings.push(me);
    }
  }
  makeGrass() {
    this.grass = [];
    const make = (R, count, lvl, segs, w, hgt, near) => {
      const p = [], ix = []; for (let i = 0; i <= segs; i++) { const t = i / segs; if (i === segs) p.push(0, 1, 0); else p.push(-1, t, 0, 1, t, 0); }
      for (let i = 0; i < segs; i++) { const a = i * 2; if (i === segs - 1) ix.push(a, a + 1, a + 2); else ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(ix);
      const r = new Float32Array(count * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('aR', new T.InstancedBufferAttribute(r, 4)); g.instanceCount = count;
      const u = { ...this.levelUniforms(lvl), uTile: { value: 2 * R * WEDGE }, uCt: { value: new T.Vector2() }, uOff: { value: new T.Vector2() }, uGeo: { value: new T.Vector4(w, hgt, near, R) } };
      const m = patch(new T.MeshLambertMaterial({ side: T.DoubleSide }), {
        key: 'grass', land: true, uniforms: u,
        vhead: HF + `attribute vec4 aR; uniform float uTile; uniform vec2 uOff,uWind,uCt; uniform vec4 uGeo,uBike; varying vec2 vW; varying float vH,vHue;` + (LITE ? 'varying vec3 vG;' + GRASSCOL : ''),
        normal: `vec2 rq=(fract(aR.xy-uOff)-.5)*uTile; float be=uTile*.5-max(abs(rq.x),abs(rq.y)); vec2 rel=rq+uCt; vec2 wp=uCam.xz+rel; vec2 gp=wp/uL.x+uCell; vec2 hd=hb(gp); float di=length(rel);
          float e=1.; 
#ifdef PHONE
          ivec2 ig=ivec2(floor(gp+.5)); vec3 gn=normalize(vec3(hf(ig-ivec2(1,0)).x-hf(ig+ivec2(1,0)).x,2.*uL.x,hf(ig-ivec2(0,1)).x-hf(ig+ivec2(0,1)).x));
#else
          vec3 gn=normalize(vec3(hb(gp-vec2(e,0.)).x-hb(gp+vec2(e,0.)).x,2.*uL.x,hb(gp-vec2(0.,e)).x-hb(gp+vec2(0.,e)).x));
#endif
          vec3 objectNormal=gn; vW=wp+uOrg.xz;`,
        begin: `vH=position.y; vHue=aR.z; vec4 cl=texture2D(uNoise,vW/48.); float fade=(1.-smoothstep(uGeo.w*.72,uGeo.w*.99,di))*smoothstep(uGeo.z*.45,uGeo.z,di+aR.w*uGeo.z*.3)*smoothstep(0.,uTile*.07,be);
          vec4 bio=bioAt(uCW+rel); float ht=uGeo.y*(1.-smoothstep(.41,.47,edgeOf(max(bio.g,max(bio.b,0.)),edgeJ(vW))+(aR.w-.5)*.03))*(1.-rockAt(hd.x-uL.z-uGY-.19*rel.y-bio.a,1.-gn.y+.004,vW))*(.45+.75*aR.z)*(.55+.95*cl.r)*(1.-smoothstep(.12,.46,abs(hd.y)+(aR.w-.5)*.2))*step(abs(hf(ivec2(floor(gp+.5))).y),.6)*fade; float an=aR.w*6.2832; vec2 sd=vec2(cos(an),sin(an));
          vec2 vd=normalize(rel+1e-3); vec2 pr=vec2(-vd.y,vd.x); sd=normalize(mix(sd,pr*sign(dot(sd,pr)+1e-3),.55)); vec2 fw=vec2(-sd.y,sd.x);
          vec2 gu=texture2D(uNoise,vW/90.-uWind*uT*.055).rb; float gust=smoothstep(.35,.75,gu.x); vec2 lean=uWind*(.10+.95*gust+.12*sin(uT*4.6+aR.x*40.+aR.w*9.))*.62+fw*(aR.x-.5)*.75;
          vec2 bk=wp-uBike.xz; float bd2=dot(bk,bk); lean+=normalize(bk+1e-3)*1.9*exp(-bd2*1.5)*uBike.w;
          float t=position.y,wd=uGeo.x*(1.-t*.55)*(1.+di*uGeo.z*0.)*(1.+di/uGeo.w*1.5);
          vec3 transformed=vec3(uCam.x+rel.x,hd.x-uL.z-.04,uCam.z+rel.y); transformed.xz+=sd*position.x*wd*step(.02,ht)+lean*ht*t*t; transformed.y+=ht*t*(1.-.30*dot(lean,lean)*t); vHue=mix(aR.z,gust,.5);${LITE ? ' vG=country(grassTone(vW),vec4(0.,0.,min(bio.b,0.),0.),vW,0.);' : ''}`,
        fhead: 'varying vec2 vW; varying float vH,vHue;' + (LITE ? 'varying vec3 vG;' : GRASSCOL),
        color: `vec3 g0=${LITE ? 'vG' : 'country(grassTone(vW),vec4(0.,0.,min(bioAt(uCW+vRel.xz).b,0.),0.),vW,0.)'}; diffuseColor.rgb=g0*mix(mix(.34,1.55,pow(clamp(vH,0.,1.),.85)),.42+.62*smoothstep(.22,.30,vH)+.42*smoothstep(.70,.76,vH),uToon)*(.84+.34*vHue);`,
        frag: s => s.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'),
        light: `float sh=dot(reflectedLight.directDiffuse,vec3(.333))/max(dot(diffuseColor.rgb,vec3(.333)),1e-3); vec3 vd=normalize(vRel); float bl=pow(max(dot(vd,uSun),0.),3.);
          outgoingLight+=diffuseColor.rgb*vec3(.35,1.05,.35)*sh*bl*vH*.7; outgoingLight+=uSunC*sh*pow(max(dot(reflect(vd,normalize(vec3(0.,1.,0.))),uSun),0.),10.)*vH*vH*.10; outgoingLight=trueHue(outgoingLight,diffuseColor.rgb,.86);`,
      });
      const me = new T.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.u = u; me.lvl = lvl; me.R = R; me.max = count; this.scene.add(me); this.grass.push(me);
    };
    make(26, 82000, 0, 3, .0145, .50, 0); make(62, 72000, 0, 2, .029, .56, 15); make(150, 60000, 2, 1, .095, .66, 40);
  }
  makeFlowers() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    const fl = (cx, cy, r, n, pet, mid, w) => { for (let k = 0; k < n; k++) { x.save(); x.translate(cx, cy); x.rotate(k / n * 6.283); const gr = x.createLinearGradient(0, 0, 0, -r); gr.addColorStop(0, mid); gr.addColorStop(.35, pet); gr.addColorStop(1, '#fff'); x.fillStyle = gr; x.beginPath(); x.ellipse(0, -r * .56, r * w, r * .46, 0, 0, 7); x.fill(); x.restore(); } const g = x.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, r * .28); g.addColorStop(0, '#fff2a0'); g.addColorStop(1, '#e79a10'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * .25, 0, 7); x.fill(); };
    fl(64, 64, 56, 14, '#ffffff', '#e8f0ff', .15); fl(192, 64, 54, 6, '#ff9ad2', '#d8307e', .30); const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const n = 9000, R = 46, g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(12), 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('aR', new T.InstancedBufferAttribute(r, 4)); g.instanceCount = n;
    const u = { ...this.levelUniforms(0), uTile: { value: 2 * R }, uOff: { value: new T.Vector2() }, uGeo: { value: new T.Vector4(0, 0, 0, R) }, uF: { value: tex } };
    const m = patch(new T.MeshLambertMaterial({ side: T.DoubleSide }), { key: 'flower', uniforms: u, vhead: HF + 'attribute vec4 aR; uniform float uTile; uniform vec2 uOff,uWind; uniform vec4 uGeo; varying vec2 vUv2; varying float vK;',
      normal: `vec3 objectNormal=vec3(0.,1.,0.); vec2 rel=(fract(aR.xy-uOff)-.5)*uTile; vec2 wp=uCam.xz+rel; vec2 hd=hb(wp/uL.x+uCell); vec2 w2=wp+uOrg.xz; vec4 cl=texture2D(uNoise,w2/128.); vec4 cg=texture2D(uNoise,w2/70.-uWind*uT*.055);`,
      begin: `vec2 fp=wp/uL.x+uCell; float fu=1.-normalize(vec3(hb(fp-vec2(1.,0.)).x-hb(fp+vec2(1.,0.)).x,2.*uL.x,hb(fp-vec2(0.,1.)).x-hb(fp+vec2(0.,1.)).x)).y; float on=step(rockAt(hd.x-uL.z-uGY-.19*rel.y-bioAt(uCW+rel).a,fu+.006,w2),.2)*step(.56,cl.r+aR.z*.12)*step(abs(hd.y),.02)*step(abs(hf(ivec2(floor(fp+.5))).y),.1)*step(max(bioAt(uCW+rel).g,bioAt(uCW+rel).b),.34)*(1.-smoothstep(uGeo.w*.75,uGeo.w,length(rel))); vK=step(.5,texture2D(uNoise,w2/256.).g+aR.w*.2-.1); float sz=(.036+.030*aR.z)*on*(1.+length(rel)*.018); vUv2=vec2((uv.x+vK)*.5,uv.y);
        vec3 tc=normalize(vec3(-rel.x,1.6*length(rel)+.6,-rel.y)); vec3 rx=normalize(cross(vec3(0.,1.,0.),tc)),uy=cross(tc,rx); vec3 transformed=vec3(uCam.x+rel.x,hd.x-uL.z+.26+.30*aR.w,uCam.z+rel.y)+(rx*position.x+uy*position.y)*sz; transformed.xz+=uWind*(.04+.24*cg.r+.03*sin(uT*4.+aR.x*30.));`,
      fhead: 'varying vec2 vUv2; varying float vK; uniform sampler2D uF; uniform vec3 uBloom;', color: 'vec4 ft=texture2D(uF,vUv2); if(ft.a<.45) discard; diffuseColor.rgb=mix(ft.rgb,uBloom*(.55+.6*ft.g),clamp((ft.r-ft.g)*2.2,0.,1.)*smoothstep(.10,.20,ft.b));' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.u = u; me.lvl = 0; me.R = R; me.max = n; this.scene.add(me); this.grass.push(me);
  }
  // drawn trees: a trunk and a few round puffs, so the ink line reads
  makeTrees() {
    this.trees = []; const leaf = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), { key: 'puff', ink: true, near: '12.5', color: 'float nd=length(vRel); if(nd<12.&&dots(uDot*.8)<1.02-(nd-8.5)*.26) discard; diffuseColor.rgb=vColor.b>.9?vec3(.045,.21,.060)*(.55+.95*vColor.g):vColor.b>.6?mix(vec3(.11,.40,.085),vec3(.80,.88,.97)*(.6+.4*vColor.g),step(.35,bioAt(uCW+vRel.xz).b)):vColor.b>.3?vec3(.33,.185,.085)*(.7+.5*vColor.g):vColor.r>.9?uLeaf*(.62+.7*vColor.g)*.9:vec3(.16,.075,.035);', fhead: 'uniform vec3 uLeaf;', vhead: 'uniform vec2 uWind;', begin: 'vec3 transformed=position; { vec3 iw=instanceMatrix[3].xyz+uOrg; float gu=texture2D(uNoise,iw.xz/90.-uWind*uT*.055).r; transformed.xz+=uWind*(gu*1.1+.12*sin(uT*2.+iw.x))*smoothstep(1.5,8.,position.y); }' });
    const shape = (k, d) => { const P = [], Q = [], C = [], I = [], add = (g, col, f) => { const o = P.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); const q = f(p, n, i); Q.push(...q.n); C.push(...q.c); } if (g.index) for (const i of g.index.array) I.push(o + i); else for (let i = 0; i < p.count; i++) I.push(o + i); };
      const tr = new T.CylinderGeometry(.16, .34, 5, d ? 8 : 5, 1, true); tr.translate(0, 2.2, 0); add(tr, 0, (p, n, i) => ({ n: [n.getX(i), n.getY(i), n.getZ(i)], c: [0, 0, 0] })); const B = [[[0, 6.4, 0, 2.7], [1.5, 5.2, .7, 1.9], [-1.4, 5.3, -.6, 2.0], [.3, 8.2, -.3, 1.8]], [[0, 5.2, 0, 2.5], [.2, 7.4, .1, 2.0], [0, 9.2, 0, 1.3]], [[-.9, 5.6, .5, 2.3], [1.3, 6.3, -.2, 2.2], [.1, 7.6, .3, 2.0], [-.4, 5.0, -1.4, 1.7], [.7, 4.8, 1.4, 1.6]]][k];
      for (const [x, y, z, R] of B) { const g = new T.IcosahedronGeometry(R, d); g.translate(x, y, z); add(g, 1, (p, n, i) => { const v = new T.Vector3(p.getX(i) - x, p.getY(i) - y, p.getZ(i) - z).normalize(); return { n: [v.x, v.y, v.z], c: [1, .5 + .5 * v.y, 0] }; }); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
    const extra = (k, d) => {               // 3 palm, 4 cactus, 5 pine
      const P = [], Q = [], C = [], I = [], add = (g, c) => { const o = P.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); Q.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(...(typeof c === 'function' ? c(p.getX(i), p.getY(i), p.getZ(i), n.getY(i)) : c)); } for (const i of g.index.array) I.push(o + i); };
      if (k === 3) { const n = 9, bend = y => .9 * (y / 8) ** 2; const t = new T.CylinderGeometry(.17, .33, 8, d > 1 ? 9 : 5, 12, true), p = t.attributes.position; t.translate(0, 4, 0); for (let i = 0; i < p.count; i++) { const y = p.getY(i), r = 1 + .16 * ((y * 1.6) % 1); p.setXYZ(i, p.getX(i) * r + bend(y), y, p.getZ(i) * r); } add(t, (x, y) => [0, (y * 1.6) % 1, .5]); const S = d > 1 ? 7 : 4; for (let f = 0; f < n; f++) { const a = f / n * 6.283 + (f % 2) * .2, L = 3.5 + .5 * (f % 3), up = f % 3 ? .55 : 1.1, ps = [], ix = []; for (let i = 0; i <= S; i++) { const u = i / S, r = L * u, y = 8 + up * Math.sin(u * 2.2) * 1.25 - 2.3 * u * u, w = .62 * Math.sin(Math.PI * Math.min(1, u * .86 + .13)) ** .7; for (const [s, dy] of [[-1, -.34], [0, 0], [1, -.34]]) ps.push(bend(8) + Math.cos(a) * r - Math.sin(a) * w * s, y + dy * w, Math.sin(a) * r + Math.cos(a) * w * s); if (i < S) for (const q of [0, 1]) { const o = i * 3 + q; ix.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(ps, 3)); g.setIndex(ix); g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); add(g, (x, y) => [0, .45 + .5 * Math.max(0, Math.min(1, (y - 6.6) / 2)), 1]); } const c = new T.IcosahedronGeometry(.34, 1); c.translate(bend(8), 7.8, 0); c.setIndex([...Array(c.attributes.position.count).keys()]); add(c, [0, .2, .5]); }
      else if (k === 4) { const cap = (x, y, z, r, h, tilt = 0) => { const g = new T.CapsuleGeometry(r, h, 4, d > 1 ? 12 : 7); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), q = 1 + .07 * Math.cos(a * 6); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); } if (tilt) g.rotateZ(tilt); g.translate(x, y, z); add(g, (X, Y, Z, ny) => [0, .30 + .45 * Math.max(0, ny), 1]); }; cap(0, 2.6, 0, .46, 4.6); cap(.82, 2.6, 0, .28, .8, 1.571); cap(1.32, 3.5, 0, .29, 1.7); cap(-.72, 3.3, 0, .25, .6, 1.571); cap(-1.14, 3.9, 0, .26, 1.1); }
      else { const t = new T.CylinderGeometry(.16, .32, 2.4, 6, 1, true); t.translate(0, 1.1, 0); add(t, [0, 0, 0]); for (let q = 0; q < 4; q++) { const r = 2.5 - q * .56, g = new T.ConeGeometry(r, 3.2, d > 1 ? 14 : 7, 2, true); g.translate(0, 3.0 + q * 1.85, 0); const top = 4.6 + q * 1.85; add(g, (x, y) => top - y < 1.7 && q > 0 || top - y < .8 ? [0, .8, .75] : [0, .25 + .35 * (y - top + 3.2) / 3.2, 1]); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
    const M = [320, 2600], TL = LITE ? [2, 0] : [3, 1]; for (let k = 0; k < 6; k++) for (let lod = 0; lod < 2; lod++) { const im = new T.InstancedMesh(k < 3 ? shape(k, lod ? TL[1] : TL[0]) : extra(k, lod ? TL[1] : TL[0]), leaf, M[lod]); im.frustumCulled = false; im.castShadow = im.receiveShadow = !lod; im.count = 0; this.scene.add(im); (this.trees[k] ||= [])[lod] = [im]; }
    this.chunks = new Map(); this.near = [];
  }
  makeHouses() {
    const body = new T.BoxGeometry(1, 1, 1); body.translate(0, .5, 0); const rs = new T.Shape(); rs.moveTo(-.58, 0); rs.lineTo(0, .62); rs.lineTo(.58, 0); rs.closePath(); const roof = new T.ExtrudeGeometry(rs, { depth: 1.12, bevelEnabled: false }); roof.translate(0, 1, -.56); const im = (g, key, color) => { const m = new T.InstancedMesh(g, patch(new T.MeshLambertMaterial({}), { key, ink: true, vhead: 'varying vec3 vP,vNo,vSc;', begin: 'vec3 transformed=position; vP=position; vNo=normal; vSc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));', fhead: 'varying vec3 vP,vNo,vSc;', color }), 900); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = true; m.count = 0; m.setColorAt(0, new T.Color(1, 1, 1)); this.scene.add(m); return m; };
    this.houses = [im(body, 'house', 'diffuseColor.rgb*=.9; vec2 hq=vec2(abs(vNo.x)>.5?vP.z*vSc.z:vP.x*vSc.x,vP.y*vSc.y); vec2 hf=fract(hq/vec2(3.4,3.2)); float sd=step(abs(vNo.y),.5),hk=fract(vSc.x*7.31),fn=smoothstep(170.,60.,length(vRel)); vec2 bk=hq/(hk<.5?vec2(.95,.42):vec2(99.,.55)); bk.x+=.5*mod(floor(bk.y),2.); float mt=max(step(.90,fract(bk.x)),step(.82,fract(bk.y))); diffuseColor.rgb*=mix(1.,mix(.86+.24*fract(sin(dot(floor(bk),vec2(12.9,78.2)))*43758.5),.55,mt),fn*sd); vec2 wd=abs(hf-vec2(.5,.55)); float fr=step(wd.x,.27)*step(wd.y,.26)*sd,wn=step(wd.x,.21)*step(wd.y,.20)*sd; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95),fr); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.05,.20,.42),vec3(.55,.85,1.),step(.62,fract((hf.x+hf.y)*1.3))),wn); diffuseColor.rgb=mix(diffuseColor.rgb,uC*.8,wn*uNight);'), im(roof, 'roof', 'vec2 rq=vec2(vP.z*vSc.z/1.1,vP.y*vSc.y/.8); rq.x+=.5*mod(floor(rq.y),2.); vec2 rf=fract(rq)-vec2(.5,.95); diffuseColor.rgb*=mix(.94,.80+.26*fract(sin(dot(floor(rq),vec2(12.9,78.2)))*43758.5)-.34*step(.86,length(rf*vec2(1.1,1.))),smoothstep(190.,70.,length(vRel)));')]; this.houses[0].material.userData = {};
  }
  makeTurbines() {                                  // tall white wind turbines standing on the open hill
    const tower = new T.CylinderGeometry(.75, 1.9, 62, LITE ? 9 : 20, 1); tower.translate(0, 31, 0); const nac = new T.CapsuleGeometry(1.5, 5, LITE ? 2 : 6, LITE ? 8 : 14); nac.rotateX(Math.PI / 2); nac.translate(0, 62.5, .6);
    const bl = []; for (let k = 0; k < 3; k++) { const s = new T.Shape(); s.moveTo(-.35, 0); s.bezierCurveTo(-1.5, 5, -1.1, 9, -.16, 30); s.lineTo(.14, 30); s.bezierCurveTo(.55, 14, .6, 6, .35, 0); const g = new T.ExtrudeGeometry(s, { depth: .22, bevelEnabled: !LITE, bevelSize: .12, bevelThickness: .12, bevelSegments: 2, curveSegments: LITE ? 4 : 10 }); g.rotateZ(k * Math.PI * 2 / 3); g.translate(0, 0, -3.8); bl.push(g); } const hub = new T.SphereGeometry(1.5, LITE ? 8 : 16, LITE ? 6 : 12); hub.scale(1, 1, 1.5); hub.translate(0, 0, -3.4);
    const mat = patch(new T.MeshStandardMaterial({ color: 0xf6f9fb, roughness: .35 }), { key: 'turb', ink: true }), c = 90; const im = g => { const m = new T.InstancedMesh(g, mat, c); m.frustumCulled = false; m.castShadow = !LITE; m.count = 0; this.scene.add(m); return m; };
    this.turb = { body: [im(tower), im(nac)], rot: [...bl, hub].map(im), list: [] };
  }
  chunk(cx, cz) {
    const k = cx * 65537 + cz; let c = this.chunks.get(k); if (c) return c; c = { t: [], h: [] }; const n = 10, C = n * TREE_CELL;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = treeAt(cx * n + i, cz * n + j); if (t) { t.y = height(t.x, t.z) - .15; c.t.push(t); } }
    for (let i = Math.ceil(cx * C / HOUSE - .5); (i + .5) * HOUSE < (cx + 1) * C; i++) for (let j = Math.ceil(cz * C / HOUSE - .5); (j + .5) * HOUSE < (cz + 1) * C; j++) { const h = houseAt(i, j); if (h) { h.y = Math.min(height(h.x, h.z - h.d / 2), height(h.x, h.z + h.d / 2)) - .5; h.house = true; c.h.push(h); } }
    this.chunks.set(k, c); return c;
  }
  placeThings(x, z) {
    const n = 10 * TREE_CELL, R = LITE ? 820 : 1050, m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), O = this.org, cnt = Array.from({ length: 6 }, () => [0, 0]), P = new T.Vector3(), S = new T.Vector3(), col = new T.Color(); this.near = []; let nh = 0; const list = [], lim = this.q.grass < .5 ? 250 : 430;
    for (let i = Math.floor((x - R) / n); i <= Math.floor((x + R) / n); i++) for (let j = Math.floor((z - R) / n); j <= Math.floor((z + R) / n); j++) list.push([i, j, Math.hypot((i + .5) * n - x, (j + .5) * n - z)]); list.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of list) { const c = this.chunk(i, j);
      for (const t of c.t) { if (this.gone.has(t)) continue; const d = Math.hypot(t.x - x, t.z - z); if (d > R) continue; const lod = d < 95 ? 0 : 1; const g = t.w ? Math.min(1, Math.max(0, (d - lim + 90) / 90)) : 0; if (g >= 1 && t.r > 2.6) continue; if (d < 90) this.near.push(t); const L = this.trees[t.k][lod][0], a = cnt[t.k][lod]; if (a >= L.instanceMatrix.count) continue; const s = t.s * (t.r > 2.6 ? 1 - g : 1 + .25 * g) * Math.min(1, (R - d) / 120); L.setMatrixAt(a, m.compose(P.set(t.x - O.x, t.y - O.y, t.z - O.z), q.setFromAxisAngle(up, t.r), S.set(s, s, s))); cnt[t.k][lod]++; }
      for (const h of c.h) { if (this.gone.has(h) || nh >= 900) continue; const d = Math.hypot(h.x - x, h.z - z); if (d > R) continue; if (d < 90) this.near.push(h); m.compose(P.set(h.x - O.x, h.y - O.y, h.z - O.z), q.identity(), S.set(h.w, h.h, h.d)); this.houses.forEach((b, k) => { b.setMatrixAt(nh, m); b.setColorAt(nh, col.setRGB(...(k ? this.pal.roof[h.c < .5 ? 0 : 1] : this.pal.wall[h.c * 7 % 1 < .68 ? 0 : 1]))); }); nh++; } }
    this.trees.forEach((L, k) => L.forEach((P, l) => { P[0].count = cnt[k][l]; const q = P[0].instanceMatrix; q.clearUpdateRanges(); q.addUpdateRange(0, Math.max(1, cnt[k][l]) * 16); q.needsUpdate = true; })); for (const b of this.houses) { b.count = nh; b.instanceMatrix.needsUpdate = true; b.instanceColor.needsUpdate = true; }
    if (this.chunks.size > 900) for (const k of [...this.chunks.keys()].slice(0, 400)) this.chunks.delete(k); if (this.gone.size > 400) this.gone.clear();
    const C = 420, L = this.turb.list = [], Q = 2600; for (let i = Math.floor((x - Q) / C); i <= Math.floor((x + Q) / C); i++) for (let j = Math.floor((z - Q) / C); j <= Math.floor((z + Q) / C); j++) { if (noise(i * .37, j * .37, 61) < .10 || hash(i, j, 62) < .35) continue; const X = (i + .2 + .6 * hash(i, j, 63)) * C, Z = (j + .2 + .6 * hash(i, j, 64)) * C; if (Math.abs(lane(X, Z).d) < 24 || cityMask(X, Z) > .1 || sandAt(X, Z) > .3 || peakAt(X, Z).h > 60) continue; const near = Math.hypot(X - x, Z - z) < 500; L.push({ x: X, z: Z, y: (near ? height(X, Z) : farHeight(X, Z)) - 1, p: hash(i, j, 65) * 6.28, r: .0 }); }
    this.px = x; this.pz = z;
  }
  smash(t) { this.gone.add(t); this.near = this.near.filter(q => q !== t); this.px = undefined; }
  update(p, dt, cam, force, dir = { x: 0, z: -1 }, high = 0) {
    for (const L of this.levels) L.center(p.x, p.z); const O = this.org;
    this.rings.forEach((r, l) => { const s = this.levels[l].s, cx = Math.floor(p.x / (2 * s)) * 2, cz = Math.floor(p.z / (2 * s)) * 2; r.u.uCell.value.set(cx & 255, cz & 255); r.position.set(cx * s - O.x, 0, cz * s - O.z); r.u.uL.value.z = O.y; });
    for (const g of this.grass) { const s = this.levels[g.lvl].s, w = g.u.uCt, t = 2 * g.R * (w ? WEDGE : 1), k = w ? g.R * .44 : 0; if (w) w.value.set(dir.x * k, dir.z * k); const wx = cam.x + O.x + dir.x * k, wz = cam.z + O.z + dir.z * k; g.visible = high < g.R * 1.5 + 30; if (!g.visible) continue; g.u.uCell.value.set(((O.x / s) % 256 + 256) % 256, ((O.z / s) % 256 + 256) % 256); g.u.uOff.value.set(((wx / t) % 1 + 1) % 1, ((wz / t) % 1 + 1) % 1); g.u.uL.value.z = O.y; g.geometry.instanceCount = Math.floor(g.max * this.q.grass); }
    if (force || this.px === undefined || Math.hypot(p.x - this.px, p.z - this.pz) > 34) this.placeThings(p.x, p.z);
    const m = new T.Matrix4(), a = new T.Matrix4(), T_ = this.turb, n = Math.min(T_.list.length, 90); for (let i = 0; i < n; i++) { const t = T_.list[i]; a.makeRotationY(.35).setPosition(t.x - O.x, t.y - O.y, t.z - O.z); T_.body.forEach(b => b.setMatrixAt(i, a)); m.makeRotationZ(-U.uT.value * .95 - t.p).setPosition(0, 62.5, 0); a.multiply(m); T_.rot.forEach(b => b.setMatrixAt(i, a)); } for (const b of [...T_.body, ...T_.rot]) { b.count = n; b.instanceMatrix.needsUpdate = true; }
  }
}
