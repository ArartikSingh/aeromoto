// The printed page: camera blur, bloom and sun rays first, then ink lines, printed dots, plates that slip out of register,
// speed lines and impact panels. uToon 0 turns the comic part off and leaves the glossy film look.
import * as T from '../vendor/three.module.min.js';
import { U, LITE } from './shared.js';
const P = LITE ? '#define PHONE\n' : '', TAPS = LITE ? 5 : 11;   // phones: fewer looks at the picture per dot
const VS = `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export class Post {
  constructor(r) {
    this.r = r; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.sc = new T.Scene().add(this.q); this.prev = new T.Matrix4(); this.first = true; this.N = LITE ? 3 : 6; this.blurOn = true;
    const M = (f, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }), t = () => ({ value: null });
    this.blur = M(`varying vec2 v; uniform sampler2D tC,tD; uniform mat4 uInv,uPrev; uniform vec2 uR; uniform float uK,uT; void main(){ vec4 c0=texture2D(tC,v); if(!(dot(c0.rgb,vec3(1.))<1e5)) c0.rgb=vec3(0.); float d=texture2D(tD,v).r; vec4 p=uInv*vec4(v*2.-1.,d*2.-1.,1.); p/=p.w; vec4 q=uPrev*vec4(p.xyz,1.); vec2 pv=q.xy/q.w*.5+.5; vec2 ve=(v-pv)*uK; if(q.w<=0.) ve=vec2(0.); float l=length(ve*uR); float mx=uR.y*.055; if(l>mx) ve*=mx/l; if(c0.a<.25||l<.75){ gl_FragColor=vec4(c0.rgb,1.); return; }
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; vec3 s=c0.rgb; float w=1.; for(int i=0;i<${TAPS};i++){ float t=(float(i)+.5+j)/${TAPS}.-.5; vec4 a=texture2D(tC,v+ve*t); float k=step(.25,a.a); s+=min(a.rgb,vec3(12.))*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`, { tC: t(), tD: t(), uInv: { value: new T.Matrix4() }, uPrev: { value: new T.Matrix4() }, uR: { value: new T.Vector2() }, uK: { value: 1 }, uT: { value: 0 } });
    this.down = M(`varying vec2 v; uniform sampler2D tC; uniform vec2 uP; uniform float uF; void main(){ vec3 s=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.); vec3 c=min(texture2D(tC,v+vec2(x,y)*uP).rgb,vec3(30.)); if(uF>.5){ float b=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,2.2,b)*.9+.012; } s+=c*w; } gl_FragColor=vec4(s/16.,1.); }`, { tC: t(), uP: { value: new T.Vector2() }, uF: { value: 0 } });
    this.up = M(`varying vec2 v; uniform sampler2D tC,tB; uniform vec2 uP; void main(){ vec3 s=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) s+=texture2D(tC,v+vec2(x,y)*uP).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(s/16.*.92+texture2D(tB,v).rgb,1.); }`, { tC: t(), tB: t(), uP: { value: new T.Vector2() } });
    this.fin = M(P + `varying vec2 v; uniform sampler2D tC,tB,tM,tD; uniform vec2 uR,uNF,uHero; uniform vec3 uS,uSC,uA,uB,uC,uTint; uniform float uT,uT12,uSat,uBl,uExp,uFlash,uSpeed,uNight,uToon,uDot,uStyle,uKick,uImpact,uGlitch,uSmash,uBoost,uLens,uHs;
      vec3 curve(vec3 x){ x=max(x,0.); vec3 a=x*(x*2.35+.045); vec3 b=x*(x*2.25+.62)+.10; return a/b; }
      float h1(float x){ return fract(sin(x*12.9898)*43758.5453); } float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float dots(float s,float a){ float c=cos(a),n=sin(a); vec2 p=mat2(c,n,-n,c)*gl_FragCoord.xy*(6.2832/s); return .5+.25*(cos(p.x)+cos(p.y)); }
      vec2 lens(vec2 p){ vec2 c=p-.5; float a=uR.x/uR.y; vec2 q=c*vec2(a,1.); return .5+c*(1.-uLens*(1.-min(dot(q,q)*4./(a*a+1.),1.))); }                 // fisheye: the middle swells towards you
      float hero(vec2 p){ return 1.-smoothstep(.12,.36,texture2D(tM,p).a); }
      vec3 grade(vec3 x){ x*=uExp; float l=dot(x,vec3(.2126,.7152,.0722)); x=max(mix(vec3(l),x,uSat*mix(1.,1.30,uToon)),0.); x=curve(x); x=pow(x,vec3(1./2.2)); return mix(x,x*x*(3.-2.*x),.30*uToon); }
      void main(){ float px=uR.y/1000.,asp=uR.x/uR.y; vec2 vv=lens(v);
        if(uGlitch>.01){ float row=floor(v.y*(14.+20.*h1(uT12))),q=h2(vec2(row,uT12)); vv.x+=(q-.5)*step(.45,h2(vec2(row,uT12+7.)))*.22*uGlitch; vv=mix(vv,(floor(vv*vec2(48.,27.))+.5)/vec2(48.,27.),step(.82,h2(floor(v*vec2(7.,5.))+uT12))*step(.25,uGlitch)); }
        vec2 c=v-.5; float r2=dot(c,c); vec2 plate=mix(c*r2*(.006+.010*uSpeed),c*(.0016+r2*(.010+.030*uSpeed)+.020*uKick)+vec2(.0011,-.0006)*(1.+uStyle*.35)+vec2(.016,.004)*uGlitch*(h1(uT12)-.3),uToon);
        float rh=length((v-uHero)*vec2(asp,1.)),cl=smoothstep(mix(.08,.20,uHs),mix(.16,.38,uHs),rh); plate*=mix(.12,1.,cl); { float q0=texture2D(tD,vv).r; plate*=mix(1.,.22,smoothstep(900.,3200.,uNF.x*uNF.y/(uNF.y-q0*(uNF.y-uNF.x)))); } /* clean print round the rider: no dots, no colour slip */
        vec3 x=vec3(texture2D(tC,vv+plate).r,texture2D(tC,vv).g,texture2D(tC,vv-plate).b); x+=texture2D(tB,vv).rgb*uBl*mix(1.,.75,uToon);
        if(uBoost>.01){ vec3 zz=x; float zk=.050*uBoost*smoothstep(.16,.75,rh);
#ifdef PHONE
          for(int i=1;i<4;i++) zz+=texture2D(tC,vv+(uHero-vv)*zk*1.7*float(i)).rgb; x=mix(x,zz/4.,smoothstep(.14,.30,rh)); }
#else
          for(int i=1;i<6;i++) zz+=texture2D(tC,vv+(uHero-vv)*zk*float(i)).rgb; x=mix(x,zz/6.,smoothstep(.14,.30,rh)); }
#endif

        vec2 p=(v-uS.xy)*vec2(asp,1.); float d=length(p),a=atan(p.y,p.x); if(uS.z>.001){ float ry=pow(abs(cos(a*4.+.35)),260.)+pow(abs(cos(a*4.+1.13)),420.)*.45+pow(abs(cos(a*7.+.2)),700.)*.25; x+=uSC*uS.z*(ry*exp(-d*8.5)*.95*smoothstep(-.16,.0,p.y)+exp(-d*13.)*.55+.030/(d*7.+.10)*.6);
          vec2 g=.5-uS.xy; vec2 gh=(v-(uS.xy+g*1.55))*vec2(asp,1.); float k1=length(gh); x+=uSC*uS.z*vec3(.25,.75,.55)*(smoothstep(.085,.078,k1)*.012+smoothstep(.006,.0,abs(k1-.082))*.016); gh=(v-(uS.xy+g*2.25))*vec2(asp,1.); k1=length(gh); x+=uSC*uS.z*vec3(.2,.5,1.)*(smoothstep(.15,.02,k1)*.010+smoothstep(.007,.0,abs(k1-.15))*.012); }
        x=grade(x); if(uBoost>.01){ float bl=dot(x,vec3(.3,.59,.11)); vec3 du=bl<.5?mix(vec3(.05,.0,.16),uB,bl*2.):mix(uB,mix(uC,vec3(1.),.45),bl*2.-1.); x=mix(x,du,uBoost*.62*smoothstep(.30,.95,rh)); }
        if(uToon>.01){
          float m0=texture2D(tM,vv).a,hm=hero(vv),dc=texture2D(tD,vv).r,z=uNF.x*uNF.y/(uNF.y-dc*(uNF.y-uNF.x)); bool sky=dc>=.99999; float bld=sky?step(m0,.6):0.,land=sky?smoothstep(.95,.92,m0)*smoothstep(.85,.88,m0):0.; /* .9: far land */
          // printed tone: flat steps, dots in the shade, hatching in the dark
          float l=dot(x,vec3(.3,.59,.11)); float stp=floor(l*6.+.5)/6.; x*=mix(1.,stp/max(l,.02),.30*(1.-hm*.4)); float dd=dots(uDot,.52); float sh=smoothstep(.50,.10,l)*mix(.80,.55,uNight); float on=smoothstep(-.03,.03,sh*.86-dd)*(1.-.75*land); x=mix(x,x*mix(vec3(.50,.40,.80),vec3(.45,.45,.95),uNight),on*.55*(1.-hm)*cl); /* no dots or hatching on the rider */
          float ha=fract((gl_FragCoord.x+gl_FragCoord.y)/(uDot*1.25)); x=mix(x,x*.45,step(ha,.42)*smoothstep(.17,.07,l)*.6*(1.-uNight*.6)*(1.-hm)*cl);
          float hi=sky?smoothstep(.45,.85,l)*.42:smoothstep(.70,.95,l)*.5; x=mix(x,mix(x,vec3(1.),sky?.20:.15),smoothstep(-.03,.03,hi-dots(uDot*1.5,1.1))*(1.-hm)*(1.-land)*(1.-bld));
          // ink: depth breaks, wobbling a little like it is redrawn 12 times a second
          vec2 wob=(vec2(h2(floor(v*vec2(90.,50.))+uT12),h2(floor(v*vec2(90.,50.))+uT12+9.))-.5)*1.1*px/uR; vec2 e=(1.25*px+.35)/uR*(1.+.18*uStyle)*mix(1.,mix(.55,1.7,uHs),hm); vec2 o=vv+wob; float s0=1e9,ed=0.,id=m0,mn=dc; 
#ifdef PHONE
          const int ND=2; vec2 D[2]; D[0]=vec2(.8,.62); D[1]=vec2(.62,-.8);
#else
          const int ND=4; vec2 D[4]; D[0]=vec2(1.,0.); D[1]=vec2(0.,1.); D[2]=vec2(.75,.75); D[3]=vec2(.75,-.75);
#endif
          for(int i=0;i<ND;i++){ vec2 a1=o+D[i]*e,b1=o-D[i]*e; float da=texture2D(tD,a1).r,db=texture2D(tD,b1).r; float ia=texture2D(tM,a1).a,ib=texture2D(tM,b1).a; if(da<mn){ mn=da; id=ia; } if(db<mn){ mn=db; id=ib; } ed=max(ed,abs(da+db-2.*dc)); ed=max(ed,step(.3,abs(ia-ib))*step(min(ia,ib),.25)*1e9); }
          float rel=ed/max(1.-mn,1e-7),th=mix(.055,1.6,smoothstep(.62,.9,id))*mix(1.,mix(5.,1.,uHs),hm); float ink=smoothstep(th,th*1.7,rel)*(1.-.94*smoothstep(700.,4300.,z*step(mn,.99999)))*(1.-.86*smoothstep(.69,.73,id)*smoothstep(.81,.77,id)); /* id .75: birds and ghosts, barely inked */ if(sky&&mn>=.99999){ vec2 f=1.2*px/uR; vec3 w=vec3(.3,.59,.11); float gx=dot(texture2D(tC,vv+vec2(f.x,0.)).rgb-texture2D(tC,vv-vec2(f.x,0.)).rgb,w),gy=dot(texture2D(tC,vv+vec2(0.,f.y)).rgb-texture2D(tC,vv-vec2(0.,f.y)).rgb,w); ink=smoothstep(.20,.48,length(vec2(gx,gy))/(l+.12))*mix(.50,.0,land); float amn=m0; float al=0.; for(int i=0;i<ND;i++){ float q1=texture2D(tM,o+D[i]*e).a,q2=texture2D(tM,o-D[i]*e).a; al=max(al,abs(q1-q2)); amn=min(amn,min(q1,q2)); } ink*=smoothstep(.62,.86,amn); ink=max(ink,smoothstep(.04,.07,al)*step(al,.12)*.42); }
          x=mix(x,vec3(.035,.012,.085)+uB*.03,ink);
          // speed lines closing in from the edge of the page
          float sp=max(uSpeed*.9-.15,uKick*.9); if(sp>.01){ vec2 q=(v-mix(vec2(.5),uHero,.6))*vec2(asp,1.); float an=atan(q.y,q.x)/6.2832+.5,n=110.,sg=floor(an*n),h=h2(vec2(sg,uT12)),R0=mix(.95,.42,sp)+.40*h2(vec2(sg,uT12+3.)); float rr=length(q),w=clamp((rr-R0)*1.5,0.,.46)*step(.45,h); float ln=step(abs(fract(an*n)-.5),w); vec3 lc=h<.62?vec3(1.):h<.72?uA:h<.84?uB:h<.92?uC:vec3(.03,.0,.08); x=mix(x,lc,ln*min(1.,sp*1.2)*.9); }
          x=mix(x,x*(uTint*1.5+.25),smoothstep(.16,.50,r2)*.14*uStyle*.5);
          if(uImpact>.5){ float g=dot(texture2D(tC,vv).rgb*uExp,vec3(.3,.59,.11)); g=g/(g+.35); float k=step(.40+.12*(dots(uDot*2.2,.52)-.5)*2.,g); if(uImpact>1.5) k=1.-k; x=mix(uImpact>1.5?uB*.85:vec3(.03,.0,.08),uImpact>1.5?vec3(1.):uC,k); if(hm>.5) x=uImpact>1.5?vec3(.03,.0,.08):vec3(1.); if(ink>.5) x=vec3(.03,.0,.08); }
          x+=(h2(floor(gl_FragCoord.xy/2.)+3.)-.5)*.022;
        } else x+=(h2(gl_FragCoord.xy+uT*61.)-.5)*.014;
        x*=1.-r2*mix(.42,.95,uNight)*mix(1.,.55,uToon); x=mix(x,vec3(1.),uFlash); gl_FragColor=vec4(x,1.); }`,
      { tC: t(), tB: t(), tM: t(), tD: t(), uR: { value: new T.Vector2() }, uNF: { value: new T.Vector2(.25, 9000) }, uHero: { value: new T.Vector2(.5, .5) }, uHs: { value: 1 }, uS: { value: new T.Vector3() }, uSC: { value: new T.Color() }, uA: U.uA, uB: U.uB, uC: U.uC, uTint: U.uA, uT: { value: 0 }, uT12: U.uT12, uSat: { value: 1.16 }, uBl: { value: .30 }, uExp: { value: 1 }, uFlash: { value: 0 }, uSpeed: { value: 0 }, uNight: U.uNight, uToon: U.uToon, uDot: U.uDot, uStyle: U.uStyle, uKick: { value: 0 }, uImpact: { value: 0 }, uGlitch: { value: 0 }, uSmash: { value: 0 }, uBoost: { value: 0 }, uLens: { value: 0 } });
  }
  size(w, h) {
    [this.main, this.b0, ...(this.chain || []), ...(this.ups || [])].forEach(x => x && x.dispose()); const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    this.main = new T.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: LITE ? 0 : 4 }); this.main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); this.b0 = new T.WebGLRenderTarget(w, h, o); this.w = w; this.h = h; this.chain = []; this.ups = [];
    for (let i = 0; i < this.N; i++) { const q = i + (LITE ? 2 : 1), a = Math.max(2, w >> q), b = Math.max(2, h >> q); this.chain.push(new T.WebGLRenderTarget(a, b, o)); this.ups.push(new T.WebGLRenderTarget(a, b, o)); }
  }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  // shift: how far the render origin moved since the last frame
  render(cam, shift, blurK) {
    const B = this.blur.uniforms, vp = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.first) { this.prev.copy(vp); this.first = false; }
    if (shift.lengthSq()) this.prev.multiply(new T.Matrix4().makeTranslation(shift.x, shift.y, shift.z)); B.uInv.value.copy(vp).invert(); B.uPrev.value.copy(this.prev); this.prev.copy(vp); B.tC.value = this.main.texture; B.tD.value = this.main.depthTexture; B.uR.value.set(this.w, this.h); B.uK.value = blurK; const one = this.blurOn ? this.b0 : this.main; if (this.blurOn) this.pass(this.blur, this.b0);
    let src = one; this.chain.forEach((t, i) => { const d = this.down.uniforms; d.tC.value = src.texture; d.uP.value.set(1 / src.width, 1 / src.height); d.uF.value = i ? 0 : 1; this.pass(this.down, t); src = t; });
    for (let i = this.N - 2; i >= 0; i--) { const u = this.up.uniforms; u.tC.value = src.texture; u.tB.value = this.chain[i].texture; u.uP.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.ups[i]); src = this.ups[i]; }
    const F = this.fin.uniforms; F.tC.value = one.texture; F.tB.value = src.texture; F.tM.value = this.main.texture; F.tD.value = this.main.depthTexture; F.uR.value.set(this.w, this.h); this.pass(this.fin, null);
  }
}
