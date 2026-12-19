// Shader effects. Each frame is drawn by one fragment shader built from three parts:
//   W(p)   warp: where to sample (distortions, face warps)
//   B(p)   base: how to sample (glitch, sketch, halftone...)
//   G(c,p) grade: per-pixel colour look (vintage, neon, noir...)

export const VERT = `attribute vec2 aPos;varying vec2 vUv;
void main(){vUv=vec2(aPos.x*.5+.5,.5-aPos.y*.5);gl_Position=vec4(aPos,0.,1.);}`;

const HEAD = `precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;uniform vec4 uCrop;uniform float uMirror,uTime,uAsp,uZoom,uHasFace;
uniform vec2 uRes,uFS;uniform vec4 uEyes,uMC;
vec3 S(vec2 p){p=clamp(p,0.,1.);p=.5+(p-.5)/uZoom;if(uMirror>.5)p.x=1.-p.x;return texture2D(uTex,uCrop.xy+p*uCrop.zw).rgb;}
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 hsv2rgb(vec3 c){vec4 K=vec4(1.,2./3.,1./3.,3.);vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www);return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y);}
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);float e=1e-10;return vec3(abs(q.z+(q.w-q.x)/(6.*d+e)),d/(q.x+e),q.x);}
vec3 sat(vec3 c,float s){return mix(vec3(L(c)),c,s);}
vec3 con(vec3 c,float k){return (c-.5)*k+.5;}
vec2 A(vec2 d){return d*vec2(uAsp,1.);}
vec2 U(vec2 d){return d/vec2(uAsp,1.);}
float vig(vec2 p){vec2 d=A(p-.5)/vec2(max(uAsp,1.)*.5,.5);return clamp(1.-dot(d,d)*.35,0.,1.);}
vec3 gm(float l,vec3 a,vec3 b,vec3 c){return l<.5?mix(a,b,l*2.):mix(b,c,l*2.-1.);}
vec2 bulge(vec2 p,vec2 c,float r,float k){vec2 d=A(p-c);float l=length(d);if(l>=r)return p;float t=l/r;float s=1.-k*(1.-t*t)*(1.-t*t);return c+U(d*s);}
float edge(vec2 p){vec2 e=1./uRes*1.5;
 float tl=L(S(p+vec2(-e.x,-e.y))),t=L(S(p+vec2(0.,-e.y))),tr=L(S(p+vec2(e.x,-e.y)));
 float l=L(S(p+vec2(-e.x,0.))),r=L(S(p+vec2(e.x,0.)));
 float bl=L(S(p+vec2(-e.x,e.y))),b=L(S(p+vec2(0.,e.y))),br=L(S(p+vec2(e.x,e.y)));
 float gx=-tl-2.*l-bl+tr+2.*r+br,gy=-tl-2.*t-tr+bl+2.*b+br;return length(vec2(gx,gy));}
`;

export const WARPS = {
  none: `return p;`,
  fisheye: `vec2 d=A(p-.5);float l=length(d);d*=.5+1.3*l*l;return .5+U(d);`,
  bubble: `return bulge(p,vec2(.5),.5,.6);`,
  pinch: `return bulge(p,vec2(.5),.6,-.8);`,
  swirl: `vec2 d=A(p-.5);float l=length(d);float r=.6;if(l<r){float a=1.-l/r;a=a*a*(3.+1.5*sin(uTime*1.3));float s=sin(a),c=cos(a);d=vec2(d.x*c-d.y*s,d.x*s+d.y*c);}return .5+U(d);`,
  wave: `p.x+=sin(p.y*18.+uTime*3.)*.018;p.y+=cos(p.x*14.+uTime*2.)*.01;return p;`,
  ripple: `vec2 d=A(p-.5);float l=length(d)+1e-4;return p+U(d/l)*sin(l*45.-uTime*6.)*.006;`,
  kaleido: `vec2 d=A(p-.5);float l=length(d);float a=atan(d.y,d.x)+uTime*.2;float n=6.28318/8.;a=mod(a,n);a=abs(a-n*.5);return .5+U(l*vec2(cos(a),sin(a)));`,
  mirror: `if(p.x>.5)p.x=1.-p.x;return p;`,
  quad: `vec2 q=p*2.;return vec2(q.x<1.?q.x:2.-q.x,q.y<1.?q.y:2.-q.y);`,
  clones: `return fract(p*3.);`,
  pixel: `vec2 g=vec2(uAsp,1.)*44.;return (floor(p*g)+.5)/g;`,
  wide: `p.x=.5+(p.x-.5)*.62;return p;`,
  tall: `p.y=.5+(p.y-.5)*.68;return p;`,
  lake: `if(p.y>.55){p.y=1.1-p.y;p.x+=sin(p.y*90.+uTime*4.)*.005;}return p;`,
  jelly: `p.x+=sin(p.y*6.+uTime*5.)*.03*sin(uTime*2.);p.y+=sin(p.x*5.+uTime*4.)*.02;return p;`,
  // face warps
  bigeyes: `if(uHasFace<.5)return p;float r=uFS.x*.3;p=bulge(p,uEyes.xy,r,.55);return bulge(p,uEyes.zw,r,.55);`,
  bigmouth: `if(uHasFace<.5)return p;return bulge(p,uMC.xy,uFS.x*.42,.6);`,
  tinyface: `if(uHasFace<.5)return p;return bulge(p,uMC.zw,uFS.x*.95,-.65);`,
  bobble: `if(uHasFace<.5)return p;return bulge(p,uMC.zw,uFS.x*1.,.55);`,
  alien: `if(uHasFace<.5)return p;p=bulge(p,uMC.zw,uFS.x*1.05,.35);float r=uFS.x*.32;p=bulge(p,uEyes.xy,r,.6);return bulge(p,uEyes.zw,r,.6);`,
  smile: `if(uHasFace<.5)return p;p=bulge(p,uMC.xy,uFS.x*.3,-.5);float r=uFS.x*.25;p=bulge(p,uEyes.xy,r,.35);return bulge(p,uEyes.zw,r,.35);`,
};

export const BASES = {
  normal: `return S(p);`,
  glitch: `float t=floor(uTime*12.);float row=floor(p.y*24.);vec2 q=p;if(hash(vec2(row,t))>.8)q.x+=(hash(vec2(t,row+3.))-.5)*.12;
    float o=.008+.025*step(.88,hash(vec2(t,1.)));vec3 c=vec3(S(q+vec2(o,0.)).r,S(q).g,S(q-vec2(o,0.)).b);
    if(hash(vec2(row*3.,t))>.975)c=1.-c;return c;`,
  vhs: `vec2 q=p;q.x+=sin(q.y*120.+uTime*10.)*.0015+(hash(vec2(floor(q.y*200.),floor(uTime*20.)))-.5)*.003;
    vec3 c=vec3(S(q+vec2(.004,0.)).r,S(q).g,S(q-vec2(.004,0.)).b);c*=.92+.08*sin(p.y*uRes.y*1.6);
    c+=(hash(p*uRes+uTime)-.5)*.12;float band=smoothstep(0.,.03,abs(fract(p.y*.5-uTime*.15)-.5));return mix(c+.12,c,band);`,
  rgb: `vec2 o=vec2(.012*sin(uTime*2.),.006*cos(uTime*1.7));return vec3(S(p+o).r,S(p).g,S(p-o).b);`,
  neon: `float e=edge(p);vec3 col=hsv2rgb(vec3(fract(p.y*.6+p.x*.3-uTime*.25),.85,1.));return col*smoothstep(.06,.3,e)*1.7;`,
  sketch: `float e=edge(p);float l=L(S(p));float g=1.-smoothstep(.05,.35,e);
    float h=step(.5,fract((p.x*uAsp+p.y)*uRes.y*.18));float hatch=mix(1.,.72+.28*h,1.-smoothstep(.25,.5,l));
    return vec3(.98,.97,.93)*g*hatch;`,
  comic: `float e=edge(p);vec3 c=sat(S(p),1.6);c=floor(c*4.+.5)/4.;return c*(1.-smoothstep(.2,.45,e));`,
  halftone: `vec2 g=vec2(uAsp,1.)*70.;vec2 cell=floor(p*g);vec2 f=fract(p*g)-.5;vec3 c=S((cell+.5)/g);float l=L(c);
    float r=.62*sqrt(1.-l)+.06;return mix(sat(c,1.8)*.85,vec3(1.,.97,.9),smoothstep(r-.07,r+.07,length(f)));`,
  dream: `vec3 c=S(p);vec3 b=vec3(0.);for(int i=0;i<12;i++){float a=float(i)*.5236;b+=S(p+vec2(cos(a)/uAsp,sin(a))*.018);}b/=12.;
    return 1.-(1.-c)*(1.-b*.55)+vec3(.02,0.,.04);`,
  emboss: `vec2 e=1./uRes*2.;float v=L(S(p-e))-L(S(p+e));return vec3(.55+v*2.5)*vec3(1.,.98,.94);`,
  mosaic: `vec2 g=vec2(uAsp,1.)*26.;vec2 cell=floor(p*g);vec2 f=fract(p*g);vec3 c=S((cell+.5)/g);
    float m=smoothstep(0.,.1,min(min(f.x,f.y),min(1.-f.x,1.-f.y)));return c*mix(.2,1.,m)*(.9+.1*hash(cell));`,
  paint: `vec2 e=1./uRes*2.5;vec3 best=vec3(0.);float bv=1e9;
    for(int k=0;k<4;k++){vec2 dir=vec2(k==0||k==2?-1.:1.,k<2?-1.:1.);vec3 m=vec3(0.);vec3 s2=vec3(0.);
      for(int i=0;i<3;i++)for(int j=0;j<3;j++){vec3 c=S(p+dir*vec2(float(i),float(j))*e);m+=c;s2+=c*c;}
      m/=9.;s2=abs(s2/9.-m*m);float v=s2.r+s2.g+s2.b;if(v<bv){bv=v;best=m;}}
    return sat(best,1.25);`,
  crt: `vec2 d=p-.5;vec2 q=.5+d*(1.+dot(d,d)*.25);if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return vec3(0.);
    vec3 c=S(q);float m=mod(gl_FragCoord.x,3.);vec3 mask=vec3(m<1.?1.:.7,m>=1.&&m<2.?1.:.7,m>=2.?1.:.7);
    return c*mask*(.85+.15*sin(q.y*uRes.y*2.))*1.15;`,
  prism: `vec3 c=vec3(0.);for(int i=0;i<3;i++){float o=(float(i)-1.)*.02;vec2 d=A(p-.5);vec3 s=S(.5+U(d*(1.+o)));c[i]=s[i];}return c;`,
};

export const GRADES = {
  none: `return c;`,
  vivid: `return con(sat(c,1.55),1.12);`,
  warm: `return con(c*vec3(1.1,1.,.84)+vec3(.03,.01,0.),1.05);`,
  cool: `return c*vec3(.86,1.,1.16)+vec3(0.,.01,.04);`,
  golden: `c=sat(c,1.15)*vec3(1.12,1.,.76);return c+vec3(.06,.03,0.)*(1.-L(c));`,
  drama: `return con(sat(c,1.3),1.4)*vig(p);`,
  bw: `return vec3(con(vec3(L(c)),1.1));`,
  noir: `float l=smoothstep(.1,.8,L(c));return vec3(l)*vig(p)*vig(p);`,
  sepia: `float l=L(c);return vec3(l*1.07+.06,l*.88+.03,l*.66)*vig(p);`,
  vintage: `c=sat(c,.7)*vec3(1.05,.98,.84)+vec3(.08,.06,.07);return mix(c,vec3(.95,.85,.7),.1)*vig(p);`,
  fade: `return sat(c,.75)*.82+.13;`,
  pastel: `c=sat(c,.6);return mix(c,vec3(1.,.9,.95),.25)+.05;`,
  cyber: `return mix(c,gm(L(c),vec3(.05,.02,.2),vec3(1.,.15,.65),vec3(.3,1.,1.)),.75);`,
  sunset: `return mix(c,gm(L(c),vec3(.18,.02,.25),vec3(.98,.3,.33),vec3(1.,.88,.5)),.65);`,
  ocean: `return mix(c,gm(L(c),vec3(0.,.04,.2),vec3(0.,.5,.72),vec3(.78,1.,.95)),.7);`,
  rose: `return mix(c,gm(L(c),vec3(.22,0.,.1),vec3(.92,.42,.6),vec3(1.,.93,.96)),.55);`,
  duo: `return gm(L(c),vec3(.1,.08,.45),vec3(.55,.25,.6),vec3(1.,.5,.55));`,
  gold: `return gm(L(c),vec3(.12,.06,0.),vec3(.82,.56,.16),vec3(1.,.96,.72));`,
  vapor: `return mix(c,gm(L(c),vec3(.1,.05,.3),vec3(.95,.35,.8),vec3(.4,.95,1.)),.7);`,
  thermal: `float l=smoothstep(.05,.95,L(c));return hsv2rgb(vec3(.72-.75*l,1.,.35+.65*l));`,
  night: `float l=L(c)*1.9;vec3 g=vec3(.25,1.,.35)*l;g+=(hash(p*uRes+uTime)-.5)*.18;return g*vig(p)*vig(p);`,
  xray: `return con(vec3(1.-L(c))*vec3(.8,.95,1.1),1.35);`,
  infrared: `return vec3(c.g*1.25+.05,c.r*.75+.05,c.b*.95);`,
  matrix: `float l=L(c);return vec3(l*.15,l*1.2,l*.35)+vec3(0.,.04,0.);`,
  gameboy: `float l=L(c)+(hash(floor(p*uRes/3.))-.5)*.18;float i=floor(clamp(l,0.,.999)*4.);
    return i<1.?vec3(.06,.22,.06):i<2.?vec3(.19,.38,.19):i<3.?vec3(.55,.67,.06):vec3(.61,.74,.06);`,
  poster: `return floor(sat(c,1.2)*4.+.5)/4.;`,
  pop: `return floor(sat(c,2.2)*2.99)/2.;`,
  lomo: `c=con(sat(c,1.3),1.25);c.b*=.88;return c*vig(p)*vig(p);`,
  grain: `c=con(c,1.08);c+=(hash(p*uRes+fract(uTime*7.)*100.)-.5)*.15;return c*vig(p);`,
  rainbow: `vec3 h=rgb2hsv(c);h.x=fract(h.x+uTime*.15+p.y*.3);h.y=max(h.y,.55);return hsv2rgb(h);`,
  invert: `return 1.-c;`,
  redpop: `vec3 h=rgb2hsv(c);float k=smoothstep(.07,.02,min(h.x,1.-h.x))*smoothstep(.25,.4,h.y);return mix(vec3(L(c)),sat(c,1.3),k);`,
  mint: `return c*vec3(.9,1.08,1.)+vec3(0.,.03,.02);`,
  // used by lenses
  alien: `return vec3(L(c))*vec3(.55,1.2,.6)+vec3(0.,.05,0.);`,
  zombie: `return con(sat(c,.3)*vec3(.82,1.,.8),1.15);`,
  vampire: `return mix(c,vec3(L(c))*vec3(.95,.95,1.08),.6)*1.08;`,
  glam: `return con(sat(c,1.1)*vec3(1.05,1.,1.),.95)+vec3(.05,.03,.04);`,
  devil: `return mix(c,c*vec3(1.25,.8,.75),.6);`,
};

export function frag(w, b, g) {
  return HEAD + `vec2 W(vec2 p){${WARPS[w] || WARPS.none}}
vec3 B(vec2 p){${BASES[b] || BASES.normal}}
vec3 G(vec3 c,vec2 p){${GRADES[g] || GRADES.none}}
void main(){vec2 p=W(vUv);vec3 c=B(p);c=G(c,vUv);gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
}

// Carousel catalogues ----------------------------------------------------
// Effects pick a warp, a base or an overlay (particles/frames drawn in 2D).
export const EFFECTS = [
  { id: 'none', name: 'No effect', icon: '⭕' },
  { id: 'hearts', name: 'Falling hearts', icon: '💕', overlay: 'hearts' },
  { id: 'snow', name: 'Let it snow', icon: '❄️', overlay: 'snow' },
  { id: 'confetti', name: 'Confetti', icon: '🎊', overlay: 'confetti' },
  { id: 'sparkle', name: 'Sparkles', icon: '✨', overlay: 'sparkle' },
  { id: 'bubbles', name: 'Bubbles', icon: '🫧', overlay: 'bubbles' },
  { id: 'bokeh', name: 'Fairy lights', icon: '🌟', overlay: 'bokeh' },
  { id: 'disco', name: 'Disco', icon: '🪩', overlay: 'disco' },
  { id: 'rain', name: 'Rainy day', icon: '🌧️', overlay: 'rain' },
  { id: 'petals', name: 'Petals', icon: '🌸', overlay: 'petals' },
  { id: 'money', name: 'Make it rain', icon: '💸', overlay: 'money' },
  { id: 'emojirain', name: 'Emoji storm', icon: '🤪', overlay: 'emojis' },
  { id: 'fisheye', name: 'Fisheye', icon: '🐟', warp: 'fisheye' },
  { id: 'bubble', name: 'Bubble', icon: '🔮', warp: 'bubble' },
  { id: 'pinch', name: 'Pinch', icon: '🤏', warp: 'pinch' },
  { id: 'swirl', name: 'Swirl', icon: '🌀', warp: 'swirl' },
  { id: 'wave', name: 'Wavy', icon: '🌊', warp: 'wave' },
  { id: 'jelly', name: 'Jelly', icon: '🍮', warp: 'jelly' },
  { id: 'ripple', name: 'Ripple', icon: '💧', warp: 'ripple' },
  { id: 'kaleido', name: 'Kaleidoscope', icon: '🔯', warp: 'kaleido' },
  { id: 'mirror', name: 'Mirror twin', icon: '🪞', warp: 'mirror' },
  { id: 'quad', name: 'Quad', icon: '🔲', warp: 'quad' },
  { id: 'clones', name: 'Clones', icon: '👯', warp: 'clones' },
  { id: 'lake', name: 'Lake reflection', icon: '🏞️', warp: 'lake' },
  { id: 'wide', name: 'Wide', icon: '↔️', warp: 'wide' },
  { id: 'tall', name: 'Tall', icon: '↕️', warp: 'tall' },
  { id: 'pixel', name: 'Pixel', icon: '👾', warp: 'pixel' },
  { id: 'glitch', name: 'Glitch', icon: '📺', base: 'glitch' },
  { id: 'vhs', name: 'VHS', icon: '📼', base: 'vhs' },
  { id: 'crt', name: 'Retro TV', icon: '🖥️', base: 'crt' },
  { id: 'rgb', name: 'RGB split', icon: '🌈', base: 'rgb' },
  { id: 'prism', name: 'Prism', icon: '💎', base: 'prism' },
  { id: 'neon', name: 'Neon lines', icon: '💡', base: 'neon' },
  { id: 'sketch', name: 'Pencil sketch', icon: '✏️', base: 'sketch' },
  { id: 'comic', name: 'Comic book', icon: '💥', base: 'comic' },
  { id: 'halftone', name: 'Pop dots', icon: '🔴', base: 'halftone' },
  { id: 'paint', name: 'Oil paint', icon: '🎨', base: 'paint' },
  { id: 'dream', name: 'Dreamy glow', icon: '☁️', base: 'dream' },
  { id: 'emboss', name: 'Stone', icon: '🗿', base: 'emboss' },
  { id: 'mosaic', name: 'Tiles', icon: '🧩', base: 'mosaic' },
  { id: 'polaroid', name: 'Instant photo', icon: '🖼️', overlay: 'polaroid' },
  { id: 'film', name: 'Film strip', icon: '🎞️', overlay: 'film' },
  { id: 'neonframe', name: 'Neon frame', icon: '🟪', overlay: 'neonframe' },
  { id: 'hearteyes', name: 'Love frame', icon: '💝', overlay: 'loveframe' },
];

const g = (...c) => `linear-gradient(135deg,${c.join(',')})`;
export const COLORS = [
  { id: 'none', name: 'Original', sw: g('#ddd', '#888') },
  { id: 'vivid', name: 'Vivid', sw: g('#ff3d6e', '#ffc21a', '#19d3a5') },
  { id: 'warm', name: 'Warm', sw: g('#ffb347', '#ff7043') },
  { id: 'cool', name: 'Cool', sw: g('#7fd3ff', '#3b6cff') },
  { id: 'golden', name: 'Golden hour', sw: g('#ffd36b', '#ff8a3d') },
  { id: 'drama', name: 'Drama', sw: g('#222', '#c9a227') },
  { id: 'bw', name: 'Black & white', sw: g('#fff', '#000') },
  { id: 'noir', name: 'Noir', sw: g('#555', '#000') },
  { id: 'sepia', name: 'Sepia', sw: g('#e8c99a', '#7a5230') },
  { id: 'vintage', name: 'Vintage', sw: g('#f2d8b0', '#b38a6a') },
  { id: 'fade', name: 'Faded', sw: g('#e6e1dc', '#a8a39f') },
  { id: 'pastel', name: 'Pastel', sw: g('#ffd1e8', '#c8f2ff') },
  { id: 'cyber', name: 'Cyber', sw: g('#ff2fa8', '#2ff3ff') },
  { id: 'sunset', name: 'Sunset', sw: g('#3b0a45', '#ff4e50', '#ffd86f') },
  { id: 'ocean', name: 'Ocean', sw: g('#001a3d', '#0089b8', '#c6fff1') },
  { id: 'rose', name: 'Rosé', sw: g('#7a1037', '#ff9ec2') },
  { id: 'duo', name: 'Duotone', sw: g('#1a1373', '#ff8090') },
  { id: 'gold', name: 'Gold', sw: g('#3d2200', '#e2a52a', '#fff3b8') },
  { id: 'vapor', name: 'Vaporwave', sw: g('#ff5fd2', '#6ff2ff') },
  { id: 'thermal', name: 'Thermal', sw: g('#2a00ff', '#00ff6a', '#ff2200') },
  { id: 'night', name: 'Night vision', sw: g('#031a05', '#5dff6e') },
  { id: 'xray', name: 'X-ray', sw: g('#0b1a2a', '#dff1ff') },
  { id: 'infrared', name: 'Infrared', sw: g('#ff6fa3', '#ffe0ee') },
  { id: 'matrix', name: 'Matrix', sw: g('#000', '#00ff66') },
  { id: 'gameboy', name: 'Game boy', sw: g('#0f380f', '#9bbc0f') },
  { id: 'poster', name: 'Poster', sw: g('#ff1744', '#2979ff') },
  { id: 'pop', name: 'Pop art', sw: g('#ffeb3b', '#e91e63', '#00bcd4') },
  { id: 'lomo', name: 'Lomo', sw: g('#1d3b2a', '#e8d05a') },
  { id: 'grain', name: 'Film grain', sw: g('#9a8f80', '#3b3530') },
  { id: 'rainbow', name: 'Rainbow', sw: g('#f00', '#ff0', '#0f0', '#0ff', '#00f', '#f0f') },
  { id: 'redpop', name: 'Red pop', sw: g('#888', '#ff1a1a') },
  { id: 'mint', name: 'Mint', sw: g('#c8ffe6', '#3ccf91') },
  { id: 'invert', name: 'Negative', sw: g('#00e5ff', '#ff1a00') },
];
