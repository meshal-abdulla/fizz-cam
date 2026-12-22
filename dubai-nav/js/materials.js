// Shaders: sky, building facades, ground, roads, water. Everything shares `U`.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 }, uNight: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) },
  uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() },
  uGlow: { value: 1 }, uClouds: { value: 0.5 }, uSat: { value: null }, uBounds: { value: new THREE.Vector4() },
};

const NOISE = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
// box-filtered periodic pulse: how much of [x-w/2,x+w/2] lies in [a,b] of each unit cell
float pI(float t,float a,float b){return floor(t)*(b-a)+clamp(fract(t)-a,0.,b-a);}
float pulse(float x,float a,float b,float w){w=max(w,1e-4);return (pI(x+.5*w,a,b)-pI(x-.5*w,a,b))/w;}
float bar(float x,float c,float hw,float w){w=max(w,1e-4);return clamp((min(x+.5*w,c+hw)-max(x-.5*w,c-hw))/w,0.,1.);}
`;

// ---------- sky ----------
export const SKY = `
uniform vec3 uSun,uZen,uHor,uSunC;uniform float uNight,uTime,uGlow,uClouds;
${NOISE}
vec3 skyCol(vec3 d){
  float y=max(d.y,0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*3.6));
  float s=max(dot(d,uSun),0.);
  c+=uSunC*(pow(s,6.)*.13+pow(s,60.)*.3)*uGlow;
  float cl=0.;
  if(d.y>.015&&uClouds>0.){
    vec2 p=d.xz/(d.y+.12)*1.5+uTime*.002;
    cl=smoothstep(.5,.95,fbm(p*vec2(1.,2.1)))*smoothstep(.015,.22,d.y)*uClouds;
    c=mix(c,mix(uHor*1.12,uSunC,.32)+uSunC*pow(s,8.)*.3*uGlow,cl*.6);
  }
  if(uNight>.01){
    vec2 q=d.xz/(1.+d.y)*220.;float st=h21(floor(q));
    c+=uNight*(1.-cl)*step(.9965,st)*smoothstep(.45,.0,length(fract(q)-.5))*smoothstep(.08,.5,d.y)*.7;
  }
  c+=uSunC*smoothstep(.99985,.99996,s)*mix(14.,2.5,uNight);
  return c;
}`;
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec3 vD;void main(){vD=(modelMatrix*vec4(position,0.)).xyz;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vD,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader: `varying vec3 vD;${SKY}void main(){gl_FragColor=vec4(skyCol(normalize(vD)),1.);}`,
  });
}

// helper: extend MeshStandardMaterial with extra attributes and fragment code
function std(params, { vdecl = '', vmain = '', decl = '', color = '', rough = '', metal = '', normal = '', emis = '' }) {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = s => {
    for (const k in U) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + vdecl)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {vec4 w_=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          w_=instanceMatrix*w_;
        #endif
        vW=(modelMatrix*w_).xyz;}` + vmain);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform float uTime,uNight;uniform vec3 uSun,uHor;uniform sampler2D uSat;uniform vec4 uBounds;${NOISE}
        vec3 sat(vec2 p,float b){vec2 q=(p-uBounds.xy)/(uBounds.zw-uBounds.xy);return texture2D(uSat,vec2(q.x,1.-q.y),b).rgb;}
        ${decl}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + metal)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emis);
  };
  const key = color.length + '|' + emis.length + '|' + decl.length + normal.length + color.slice(-60);
  m.customProgramCacheKey = () => key;
  return m;
}
const ground = (n) => ({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 2 });

// ---------- buildings ----------
// aUv: metres along the wall, metres above base. aI: style, seed, height, wall length (<0 = roof)
export function facadeMaterial() {
  return std({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: 1 }, {
    vdecl: 'attribute vec2 aUv;attribute vec4 aI;varying vec2 vU;varying vec4 vI;',
    vmain: 'vU=aUv;vI=aI;',
    decl: 'varying vec2 vU;varying vec4 vI;float gG,gLit,gR;vec3 gLitC;vec2 gCell;',
    color: `
    gG=0.;gLit=0.;gR=.86;gLitC=vec3(1.,.72,.42);gCell=vec2(0.);
    float st=floor(vI.x+.5),sd=floor(vI.y+.5),H=vI.z,L=vI.w;
    float grime=fbm(vW.xz*.06+vW.y*.05);
    if(L<0.){ // roof
      float n=fbm(vW.xz*.35);
      vec3 rc=mix(diffuseColor.rgb,vec3(.62,.6,.56),.6)*(.72+.3*n);
      float pw=fwidth(vW.x)+fwidth(vW.z);
      rc*=.86;float rn=1.-smoothstep(.15,1.6,pw); // plant, skylights and their shadows
      vec2 rq=vW.xz/8.,ri=floor(rq),rf=(fract(rq)-.5)*8.;float rh=h21(ri+sd);
      vec2 hs2=vec2(1.1+rh*1.6,1.1+h11(rh*77.)*1.4);
      if(rh>.42){vec2 a1=abs(rf)-hs2,a2=abs(rf-vec2(.7,-.7))-hs2;
        rc=mix(rc,rc*.55,rn*step(max(a2.x,a2.y),0.));
        rc=mix(rc,rh>.85?vec3(.16,.2,.24):vec3(.66,.66,.64),rn*step(max(a1.x,a1.y),0.));
        rc*=1.-.3*rn*step(max(a1.x,a1.y),0.)*step(.5,fract(rf.x*1.6));}
      rc*=1.-.08*rn*step(.97,max(fract(vW.x/4.),fract(vW.z/4.)));
      diffuseColor.rgb=rc;
    }else if(st<4.5){
      float bay=3.5,fl=3.5;
      if(st<.5){bay=4.2;fl=3.7;}else if(st<1.5){bay=3.6+h11(sd)*1.2;fl=3.45;}else if(st<2.5){bay=1.5+h11(sd)*.5;fl=3.95;}
      else if(st<3.5){bay=2.9+h11(sd);fl=3.8;}else{bay=6.;fl=7.;}
      float n=max(1.,floor(L/bay+.5)),nf=max(1.,floor(H/fl+.5));
      float x=vU.x/L*n,y=vU.y/H*nf;
      float wx=fwidth(x),wy=fwidth(y);
      vec2 cell=vec2(floor(x),floor(y));gCell=cell;
      float hs=h21(cell+sd*1.7),far=smoothstep(.35,1.1,max(wx,wy));
      float ty=fract(y);
      vec3 wall=diffuseColor.rgb*(.86+.2*grime);
      vec3 tint=vec3(.30,.40,.47);
      float ts=h11(sd*3.1);
      if(ts>.75)tint=vec3(.24,.42,.46);else if(ts>.55)tint=vec3(.42,.45,.47);else if(ts>.42)tint=vec3(.46,.38,.28);else if(ts>.25)tint=vec3(.20,.32,.46);
      float g=0.,dark=1.;
      if(st<.5){ // villa: small punched windows with a surround
        float win=pulse(x,.3,.7,wx)*pulse(y,.28,.72,wy)*step(1.5,L);
        float fr=pulse(x,.27,.73,wx)*pulse(y,.25,.76,wy)*step(1.5,L)-win;
        g=win*.95;wall=mix(wall,wall*1.18,clamp(fr,0.,1.));
        wall*=1.-.35*bar(vU.y,H-.45,.05,fwidth(vU.y));
        tint*=.55;
      }else if(st<1.5){ // residential tower: slab edges, balconies, punched windows
        float slab=pulse(y,0.,.1,wy);
        float balc=step(.45,h11(cell.x+sd*7.));balc=mix(balc,.5,far);
        float pil=pulse(x,0.,.13,wx);
        float win=pulse(x,.2,.93,wx)*pulse(y,.2,.84,wy);
        float open=pulse(x,.13,1.,wx)*pulse(y,.1,.92,wy);
        g=mix(win*.9,open*.92,balc);
        dark=mix(1.,mix(.35+.75*smoothstep(.95,.35,ty),.7,far),balc);
        float rail=pulse(y,.1,.4,wy)*pulse(x,.13,1.,wx)*balc;
        wall=mix(wall,wall*1.14,slab);wall=mix(wall,wall*.9,pil);
        tint=mix(tint*.75,vec3(.5,.56,.58),rail*.45);dark=mix(dark,1.1,rail);
      }else if(st<2.5){ // curtain wall
        float mull=pulse(x,0.,.05,wx)*.8+pulse(x/5.,0.,.03,wx/5.);
        float sp=pulse(y,0.,.2,wy);
        g=1.-clamp(mull,0.,1.)*.75;
        tint=mix(tint,tint*.55+.06,sp);
        tint*=mix(.82+.36*hs,1.,far);
        g*=1.-pulse(y,.2,.225,wy)*.6;
        wall=mix(wall,vec3(.6,.63,.66),.7);
      }else if(st<3.5){ // office: ribbon windows with fins
        float win=pulse(y,.3,.86,wy);float fin=pulse(x,0.,.16,wx);
        g=win*(1.-fin);wall=mix(wall,wall*1.12,fin);
        dark=mix(.55+.45*smoothstep(.86,.6,ty),.85,far);
      }else{ // warehouse
        float rib=pulse(vU.x*2.5,0.,.5,fwidth(vU.x)*2.5);wall*=.9+.12*rib;
        g=pulse(x,.25,.75,wx)*pulse(y,.7,.84,wy)*.8;
        float door=pulse(x/2.,.15,.45,wx/2.)*step(vU.y,4.4);wall=mix(wall,wall*.6,door*.8);
      }
      // ground floor: shopfronts
      if(st>.5&&st<3.5&&H>13.){
        float gf=1.-smoothstep(4.6-fwidth(vU.y),4.6+fwidth(vU.y),vU.y);
        float px=vU.x/L*max(1.,floor(L/5.+.5)),pw=fwidth(px);
        float sg=pulse(px,.08,.92,pw)*bar(vU.y,1.95,1.7,fwidth(vU.y));
        g=mix(g,sg,gf);dark=mix(dark,.7,gf);
        wall=mix(wall,wall*.86,gf);hs=mix(hs,h11(floor(px)+sd),gf);
        gLit+=gf*sg*(.3+.7*step(.35,hs));
      }
      wall*=.62+.38*smoothstep(0.,7.,vU.y);
      // blinds and interior variation
      vec3 gl=tint*dark;
      float bl=step(.72,hs)*smoothstep(.3+.5*h11(hs*91.),.32+.5*h11(hs*91.),ty)*(1.-far);
      if(st<2.)gl=mix(gl,vec3(.5,.47,.42),bl*.5);
      diffuseColor.rgb=mix(wall,gl,g);
      gG=g;gR=mix(.86,.07,g);
      float litP=st<1.5?.34:.27;if(st<.5)litP=.4;
      float on=mix(step(1.-litP,h21(cell*1.31+sd)),litP,far);
      gLit+=on*g*(st>1.5&&st<2.5?mix(1.-pulse(y,0.,.24,wy),.76,far):1.)*(.35+.9*mix(h21(cell+3.3),.5,far));
      gLitC=mix(vec3(1.,.66,.34),vec3(.92,.94,1.),mix(step(st>1.5?.4:.8,h21(cell+9.1)),.35,far));
    }else{diffuseColor.rgb*=.8+.25*grime;}
    `,
    rough: 'roughnessFactor=gR;',
    metal: 'metalnessFactor=gG*.72;',
    normal: `if(gG>.3){vec3 q=vec3(h21(gCell+.5+floor(vI.y+.5)),h21(gCell+7.7),h21(gCell+3.1))-.5;normal=normalize(normal+q*.035);}`,
    emis: `totalEmissiveRadiance+=uNight*gLit*gLitC*.62;
      if(vI.w>0.)totalEmissiveRadiance+=uNight*vec3(1.,.6,.3)*diffuseColor.rgb*.32*exp(-vU.y*.13);`,
  });
}

// ---------- ground ----------
export function groundMaterial() {
  return std({ roughness: 1, metalness: 0, envMapIntensity: .7, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 400 }, {
    color: `
    float d=length(vW-cameraPosition);
    vec3 a=sat(vW.xz,0.),b=sat(vW.xz,4.);
    float near=1.-smoothstep(250.,2600.,d);
    vec2 q=(vW.xz-uBounds.xy)/(uBounds.zw-uBounds.xy);
    float edge=smoothstep(-.02,.02,min(min(q.x,1.-q.x),min(q.y,1.-q.y)));
    float lum=dot(b,vec3(.3,.5,.2));
    vec3 paved=mix(vec3(.47,.42,.35),b*.95,.35);
    vec3 c=mix(a*.8,paved*.86,near*.72);
    float dn=1.-smoothstep(20.,260.,d);
    c*=mix(1.,.8+.36*fbm(vW.xz*.7)*1.1,dn)*(.93+.14*vn(vW.xz*.05));
    c*=mix(1.,.93+.14*h21(floor(vW.xz*14.)),1.-smoothstep(4.,30.,d));
    vec3 outer=mix(vec3(.55,.45,.32),vec3(.012,.05,.075),smoothstep(-3000.,3000.,-(vW.x+vW.z*1.05)));
    diffuseColor.rgb=mix(outer,c,edge);`,
    emis: 'totalEmissiveRadiance+=uNight*vec3(1.,.68,.44)*diffuseColor.rgb*.11;',
  });
}
// land polygons: colour per vertex, aK = pattern (0 plain, 1 grass, 2 sand, 3 paving, 4 pitch, 5 parking)
export function landMaterial() {
  return std({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: .7, ...ground(1) }, {
    vdecl: 'attribute float aK;varying float vK;', vmain: 'vK=aK;', decl: 'varying float vK;',
    color: `
    float d=length(vW-cameraPosition),nr=1.-smoothstep(30.,350.,d);
    float n=fbm(vW.xz*.12),f=mix(.5,vn(vW.xz*5.),1.-smoothstep(8.,60.,d));
    if(vK<1.5&&vK>.5)diffuseColor.rgb*=(.7+.5*n)*(.8+.4*f);
    else if(vK<2.5)diffuseColor.rgb*=.88+.2*n+.08*(f-.5);
    else if(vK<3.5){vec2 t=fract(vW.xz*.8);diffuseColor.rgb*=1.-.2*nr*(1.-step(.05,t.x)*step(.05,t.y));}
    else if(vK<4.5)diffuseColor.rgb*=.92+.12*step(.5,fract(vW.x*.1));
    else diffuseColor.rgb*=.85+.25*n;`,
    emis: 'totalEmissiveRadiance+=uNight*vec3(1.,.6,.3)*diffuseColor.rgb*.07;',
  });
}
export function waterMaterial() {
  return std({ vertexColors: true, roughness: .12, metalness: 0, envMapIntensity: 1.1, ...ground(2) }, {
    decl: `vec2 wv(vec2 p,float t){vec2 g=vec2(0.);float a=1.;for(int i=0;i<4;i++){float an=float(i)*2.1+.5;vec2 k=vec2(cos(an),sin(an));
      g+=k*cos(dot(p,k)+t*(1.+float(i)*.23)+vn(p*.35+float(i)*9.)*5.)*a;p*=1.93;a*=.62;}return g;}`,
    color: `
    float wd=length(vW-cameraPosition);
    if(vColor.r<.5){vec3 s=sat(vW.xz,1.);diffuseColor.rgb=mix(vec3(.012,.075,.095),s*vec3(.55,.85,.9),.62);}
    else{vec2 ca=vW.xz*1.6;float c_=pow(1.-abs(vn(ca+uTime*.4)-vn(ca*1.3-uTime*.3)),9.);diffuseColor.rgb=vec3(.09,.46,.55)+.18*c_*(1.-smoothstep(20.,90.,wd));}`,
    rough: 'roughnessFactor=mix(.1,.32,smoothstep(100.,3000.,wd));',
    normal: `{vec2 g=wv(vW.xz*.55,uTime*1.3)*.05*(1.-smoothstep(60.,1200.,wd))+wv(vW.xz*.045,uTime*.5)*.035*(1.-smoothstep(500.,9000.,wd));
      normal=normalize((viewMatrix*vec4(normalize(vec3(-g.x,1.,-g.y)),0.)).xyz);}`,
    emis: 'totalEmissiveRadiance+=uNight*(vColor.r<.5?vec3(.0,.004,.007):vec3(.03,.2,.25));',
  });
}

// ---------- roads ----------
// aR: across (m, + = right), along (m), half width, lanes.  aE: length, class, oneway, end flags
const ROAD = {
  vdecl: 'attribute vec4 aR,aE;varying vec4 vR,vE;', vmain: 'vR=aR;vE=aE;', decl: 'varying vec4 vR,vE;float gM;',
  color: `
  float d=length(vW-cameraPosition);
  float x=vR.x,s=vR.y,hw=vR.z,ln=floor(vR.w+.5),Ln=vE.x,cl=floor(vE.y+.5),ow=vE.z,fg=floor(vE.w+.5);
  float wx=fwidth(x),ws=fwidth(s);
  float n=fbm(vW.xz*.09),fine=mix(.5,h21(floor(vW.xz*22.)),1.-smoothstep(3.,22.,d));
  vec3 as=mix(vec3(.082,.083,.086),vec3(.125,.122,.116),n)*(cl>5.5?1.25:1.);
  as*=.88+.24*fine;
  float lw=(2.*hw-1.)/ln,lp=(x+hw-.5)/lw;            // lane coordinate
  float lc=fract(lp)-.5;
  as*=1.-.16*(1.-smoothstep(60.,300.,d))*(exp(-pow((abs(lc)*lw-.85)/.3,2.)));
  as*=1.-.1*smoothstep(.62,.7,vn(vec2(x*.35,s*.035)+cl));
  // which markings survive near each end
  float f0=mod(fg,4.),f1=floor(fg/4.);
  float j0=f0<.5?-1.:(f0<1.5?hw*.6+7.:9.),j1=f1<.5?-1.:(f1<1.5?hw*.6+7.:9.);
  float on=smoothstep(j0-.1,j0+.1,s)*smoothstep(j1-.1,j1+.1,Ln-s);
  float mk=0.,yl=0.;
  if(cl<6.5){
    float per=cl<1.5?12.:9.,on3=cl<1.5?4./12.:3./9.;
    float dash=pulse(s/per,0.,on3,ws/per);
    float e=.085;
    if(ow>.5){
      if(cl<4.5||ln>1.5){mk+=bar(x,hw-.42,e,wx)*on;yl=bar(x,-hw+.42,e,wx)*on;}
      if(ln>1.5){float q=lp;float inn=step(.5,q)*step(q,ln-.5);mk+=pulse(q+.5,.5-e/lw,.5+e/lw,wx/lw)*inn*dash*on;}
    }else{
      if(cl<4.5)mk+=(bar(x,hw-.42,e,wx)+bar(x,-hw+.42,e,wx))*on;
      if(cl<5.5||ln>2.5)mk+=(ln>2.5?bar(x,.16,e,wx)+bar(x,-.16,e,wx):bar(x,0.,e,wx)*dash)*on;
      if(ln>3.5){float q=lp;float inn=step(.5,q)*step(q,ln-.5)*(1.-bar(q,ln*.5,.3,0.));mk+=pulse(q+.5,.5-e/lw,.5+e/lw,wx/lw)*inn*dash*on;}
    }
    // stop line and turn arrows ahead of signals (flag 2)
    if(f1>1.5){float z=Ln-s;float side=ow>.5?1.:step(0.,x);
      mk+=bar(z,9.6,.3,ws)*side*step(abs(x),hw-.5);
      float az=z-22.,ax=lc*lw;
      if(cl<4.5&&abs(az)<3.2&&side>.5&&d<160.)mk+=step(abs(ax),.09)*step(-3.,az)*step(az,1.4)+step(abs(ax),(3.-abs(az+.2)-1.2)*.32)*step(az,-1.)*step(-3.,az);}
    if(f0>1.5&&ow<.5)mk+=bar(s,9.6,.3,ws)*step(x,0.)*step(abs(x),hw-.5);
  }
  mk=clamp(mk,0.,1.)*(.78+.22*vn(vW.xz*3.));yl=clamp(yl,0.,1.);
  gM=max(mk,yl);
  as=mix(as,vec3(.74,.74,.72),mk*.9);as=mix(as,vec3(.78,.56,.12),yl*.85);
  if(cl>6.5&&vW.x>5936.&&vW.x<6206.&&vW.z>-7476.&&vW.z<-7312.){ // Wafi's own drives are laid in grey blocks
    vec2 t=vec2(s*4.4,x*8.8);t.x+=.5*mod(floor(t.y),2.);vec2 tw=vec2(ws*4.4,wx*8.8);float bf=1.-smoothstep(.25,.9,max(tw.x,tw.y));
    as=mix(vec3(.20,.215,.235),vec3(.26,.27,.285),n)*(1.-.3*(1.-pulse(t.y,.06,1.,tw.y)*pulse(t.x,.04,1.,tw.x))*bf)*(1.+.22*(h21(floor(t))-.5)*bf);}
  if(cl>6.5){float gr=length(vW.xz-vec2(5953.2,-7549.));if(gr<18.6){ // the road round the obelisk is painted gold; tyres have worn it a little
    float gp=1.-smoothstep(17.8-fwidth(gr),17.8+fwidth(gr),gr),wr=exp(-pow((gr-14.1)/.35,2.))+exp(-pow((gr-15.9)/.35,2.));
    as=mix(as,vec3(.60,.31,.035)*(.86+.2*n)*(.92+.16*fine)*(1.-.2*wr),gp*.96);gM=max(gM,gp*.8);}}
  diffuseColor.rgb=as;`,
  rough: 'roughnessFactor=mix(.82-.12*n,.6,gM);',
  emis: `if(uNight>.01){float lp_=.5+.5*cos((vR.y-17.)*6.28318/35.);float k=vE.y<4.5?1.:.45;
    totalEmissiveRadiance+=uNight*k*vec3(1.,.74,.46)*(diffuseColor.rgb*(.25+.75*lp_*lp_)*1.15+.006);}`,
};
export const roadMaterial = () => std({ roughness: .8, metalness: 0, envMapIntensity: .8, ...ground(4) }, ROAD);
export const deckMaterial = () => std({ roughness: .8, metalness: 0, envMapIntensity: .8, side: THREE.DoubleSide }, ROAD);
export const kerbMaterial = () => sidewalkMaterial(true);
export function sidewalkMaterial(raised) { // brick paving with Dubai's black and white kerb blocks
  return std({ roughness: .9, metalness: 0, envMapIntensity: .8, ...(raised ? {} : ground(3)) }, {
    vdecl: ROAD.vdecl, vmain: ROAD.vmain, decl: 'varying vec4 vR,vE;',
    color: `
    float d=length(vW-cameraPosition),k=abs(vR.x)-vR.z,w=fwidth(vR.x),nr=1.-smoothstep(10.,90.,d);
    vec2 t=vec2(vR.y*2.5,vR.x*5.);t.x+=.5*mod(floor(t.y),2.);vec2 tw=vec2(fwidth(vR.y)*2.5,w*5.);float bf=1.-smoothstep(.25,.9,max(tw.x,tw.y));
    float brick=1.-(.22*(1.-pulse(t.y,.07,1.,tw.y)*pulse(t.x,.04,1.,tw.x)))*bf+.12*(h21(floor(t))-.5)*bf;
    vec3 c=mix(vec3(.46,.40,.34),vec3(.50,.43,.37),vn(vW.xz*.2))*brick;
    float kb=bar(k,.14,.15,w);
    float blk=pulse(vR.y*.5,0.,.5,fwidth(vR.y)*.5);
    vec3 kc=mix(vec3(.66),vec3(.055),blk);
    if(vE.y>6.5&&vW.x>5936.&&vW.x<6206.&&vW.z>-7476.&&vW.z<-7312.){kc=mix(vec3(.80,.52,.05),vec3(.055),blk);
      vec2 u=vec2(vR.y/1.2,vR.x/.6);u.x+=.5*mod(floor(u.y),2.);vec2 uw=vec2(fwidth(vR.y)/1.2,w/.6);float uf=1.-smoothstep(.2,.8,max(uw.x,uw.y));
      c=mix(vec3(.62,.54,.42),vec3(.70,.62,.50),mix(.5,h21(floor(u)),uf))*(1.-.18*(1.-pulse(u.y,.03,1.,uw.y)*pulse(u.x,.015,1.,uw.x))*uf);}
    if(vE.y<1.5&&k>.5){float gn=fbm(vW.xz*.3),gf=mix(.5,vn(vW.xz*6.),nr);c=mix(vec3(.10,.17,.045),vec3(.17,.25,.07),gn)*(.75+.5*gf);
      c=mix(c,vec3(.30,.07,.12),step(.72,vn(vW.xz*vec2(.35)))*step(.4,gf)*nr*.8);c=mix(c,vec3(.44,.38,.29),smoothstep(5.,6.2,k+gn));}
    c=mix(c,kc,kb);c*=1.-.35*bar(k,.33,.06,w);
    diffuseColor.rgb=c;`,
    emis: 'totalEmissiveRadiance+=uNight*vec3(1.,.66,.36)*diffuseColor.rgb*.3;',
  });
}
export function zebraMaterial() {
  return std({ roughness: .7, transparent: false, ...ground(6) }, {
    vdecl: 'attribute vec2 aUv;varying vec2 vU;', vmain: 'vU=aUv;', decl: 'varying vec2 vU;',
    color: `if(pulse(vU.x,.25,.75,fwidth(vU.x))<.5)discard;diffuseColor.rgb=vec3(.7)*(.8+.2*vn(vW.xz*3.));`,
    emis: 'totalEmissiveRadiance+=uNight*vec3(1.,.8,.55)*diffuseColor.rgb*.3;',
  });
}
// generic painted / lit object: aG = emissive at night
export function propMaterial(p = {}) {
  return std({ vertexColors: true, roughness: .5, metalness: .1, ...p }, {
    vdecl: 'attribute vec3 aG;varying vec3 vG;', vmain: 'vG=aG;', decl: 'varying vec3 vG;' + (p.name ? `/*${p.name}*/` : ''),
    emis: 'totalEmissiveRadiance+=vG*(.12+uNight*1.6);',
  });
}
// ---------- route ribbon ----------
export function routeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -40,
    uniforms: { uS: { value: 0 }, uW: { value: 1.1 }, uMap: { value: 0 }, uTime: U.uTime, uNight: U.uNight },
    vertexShader: `attribute vec3 aN;attribute float aS,aX;uniform float uW;varying float vS,vX;
      void main(){vS=aS;vX=aX;gl_Position=projectionMatrix*modelViewMatrix*vec4(position+aN*uW,1.);}`,
    fragmentShader: `uniform float uS,uMap,uTime,uNight;varying float vS,vX;
      void main(){float a=vS-uS;if(a<mix(2.6,-1.,uMap))discard;
      float e=smoothstep(1.,.82,abs(vX));
      vec3 c=mix(vec3(.02,.20,.95),vec3(.05,.42,1.),.5+.5*sin(a*.16-uTime*4.)*(1.-uMap));
      float al=mix(e*.62*smoothstep(2.6,7.,a)*(1.-smoothstep(90.,520.,a)*.35),1.,uMap);
      if(uMap>.5)c=mix(vec3(.0,.10,.55),vec3(.03,.27,1.),step(abs(vX),.72));
      gl_FragColor=vec4(c*mix(1.25,1.,uNight),al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
}
