/** All GLSL lives here. Clip depth is the ground diagonal x+y, which grows toward the viewer. */
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
`;
const VIEW = `
uniform vec2 uCam; uniform vec2 uRes; uniform float uZoom; uniform float uN;
vec4 clip(vec2 px, float sum){ vec2 s=(px-uCam)*uZoom/uRes*2.0; return vec4(s.x,-s.y,1.0-2.0*(sum+4.0)/(2.0*uN+8.0),1.0); }
vec2 iso(vec3 p){ return vec2((p.x-p.y)*64.0,(p.x+p.y)*32.0-p.z*78.384); }
`;
const LIGHT = `
uniform vec3 uAmb; uniform float uNight; uniform float uTime; uniform float uWet; uniform float uCloud; uniform sampler2D uNoise;
const vec3 L=vec3(-0.4424,0.4282,0.7880);
float clouds(vec2 p){ vec2 q=p*0.013+vec2(uTime*0.0035,uTime*0.0018); float c=texture(uNoise,q).r*0.65+texture(uNoise,q*2.3+0.3).g*0.35; return smoothstep(0.52-uCloud*0.16,0.74-uCloud*0.1,c); }
`;

export const TERRAIN_VS = HEAD + VIEW + `
uniform sampler2D uH; uniform int uV; out vec2 vP; out float vH;
void main(){ int id=gl_VertexID/6; int k=gl_VertexID%6; int T=uV-1; ivec2 t=ivec2(id%T,id/T); ivec2 o=k==0?ivec2(0,0):k==1||k==3?ivec2(1,0):k==2||k==5?ivec2(0,1):ivec2(1,1); if(k==4)o=ivec2(1,1);
 ivec2 v=t+o; float h=texelFetch(uH,v,0).r; vP=vec2(v); vH=h; gl_Position=clip(iso(vec3(vP,h)),vP.x+vP.y); }`;

export const TERRAIN_FS = HEAD + LIGHT + `
in vec2 vP; in float vH; out vec4 o; uniform sampler2D uH; uniform sampler2D uS1; uniform sampler2D uS2; uniform sampler2D uZone; uniform sampler2D uOver; uniform float uN; uniform float uGrid; uniform float uZoneA; uniform float uOverA; uniform float uZoom; uniform vec3 uVol; uniform float uDry;
float H(vec2 p){ return texture(uH,(p+0.5)/(uN+1.0)).r; }
void main(){
 vec2 p=vP; vec4 n1=texture(uNoise,p*0.043), n2=texture(uNoise,p*0.19), n3=texture(uNoise,p*0.83), n4=texture(uNoise,p*3.1);
 float e=0.35; vec3 N=normalize(vec3(H(p-vec2(e,0.))-H(p+vec2(e,0.)),H(p-vec2(0.,e))-H(p+vec2(0.,e)),2.0*e)); 
 vec2 w=(n2.xy-0.5)*0.9+(n3.xy-0.5)*0.5; vec4 a=texture(uS1,(p+w)/uN), b=texture(uS2,(p+w*0.35)/uN); float river=texture(uS2,(p+(n2.zw-0.5)*0.5)/uN).a;
 float g=n1.r*0.45+n2.g*0.35+n3.b*0.2, fine=n3.r*0.5+n4.g*0.5;
 vec3 grass=mix(vec3(.330,.475,.140),vec3(.500,.610,.205),smoothstep(.3,.7,g)); grass=mix(grass,vec3(.640,.610,.290),uDry*0.45*smoothstep(.35,.7,n2.b)); grass*=0.86+0.28*fine;
 vec3 jung=mix(vec3(.165,.300,.095),vec3(.290,.440,.140),smoothstep(.3,.7,g))*(0.82+0.36*fine);
 vec3 sand=mix(vec3(.900,.800,.590),vec3(.965,.890,.700),n2.r)*(0.93+0.14*n4.r); sand=mix(sand,vec3(.770,.670,.480),smoothstep(.09,.02,vH)*smoothstep(-.05,.0,vH)*0.7);
 float strata=sin(vH*23.0+n2.r*7.0+n3.g*3.0)*0.5+0.5; vec3 rock=mix(vec3(.330,.285,.245),vec3(.570,.510,.440),strata*0.45+fine*0.55); rock=mix(rock,vec3(.420,.300,.200),smoothstep(.55,.8,n1.g)*0.4);
 vec3 volc=mix(vec3(.155,.125,.120),vec3(.340,.225,.180),strata*0.3+fine*0.5+n2.b*0.2);
 float sl=1.0-N.z; vec3 c=grass; c=mix(c,jung,smoothstep(.2,.8,a.g)); c=mix(c,volc,smoothstep(.25,.75,b.r+(n2.a-.5)*.4)); 
 float rk=clamp(smoothstep(.115,.27,sl+(fine-.5)*.09)+smoothstep(.35,.8,a.a),0.,1.); rk*=1.0-0.35*smoothstep(.55,.8,n2.g); c=mix(c,rock,rk*(1.0-0.75*b.r));
 c=mix(c,sand,smoothstep(.3,.7,a.b+(n3.a-.5)*.3)*(1.0-smoothstep(.2,.3,sl))); if(vH<0.02) c=mix(c,sand*0.9,0.85);
 vec3 lawn=mix(vec3(.420,.560,.205),vec3(.510,.640,.260),fine); c=mix(c,lawn,smoothstep(.35,.75,b.g)*0.85*(1.0-rk*0.6));
 vec2 q=fract(p*7.0); float slab=smoothstep(.0,.07,q.x)*smoothstep(.0,.07,q.y); vec3 pave=mix(vec3(.560,.535,.480),vec3(.700,.670,.600),n4.r*.6+hashs(floor(p*7.0))*.4)*(0.80+0.20*slab); c=mix(c,pave,smoothstep(.4,.7,b.b)*(1.0-rk*0.5));
 float d=max(dot(N,L),0.0)/L.z; float sh=mix(0.50,1.0,clamp(d,0.,1.))+max(0.,d-1.0)*0.55; float cs=clouds(p); sh*=1.0-0.26*cs; 
 vec3 em=vec3(0.);
 if(river>0.02){ float m=smoothstep(.42,.56,river); float fl=texture(uNoise,p*vec2(.9)+vec2(uTime*.05,-uTime*.03)).r; float fl2=texture(uNoise,p*2.3+vec2(-uTime*.06,uTime*.05)).g; vec3 wc=mix(vec3(.085,.375,.420),vec3(.165,.520,.540),fl)+vec3(.55,.68,.68)*smoothstep(.74,.95,fl*fl2*1.75+sl*1.9)*0.42; c=mix(c,vec3(.42,.36,.24),smoothstep(.30,.42,river)*.6); c=mix(c,wc,m); sh=mix(sh,1.0-0.2*cs,m*0.7); }
 float vd=length(p-uVol.xy); if(vd<uVol.z*0.2){ float k=smoothstep(uVol.z*0.125,uVol.z*0.05,vd+(n2.r-.5)*1.2); float lv=texture(uNoise,p*.35+uTime*.008).r; em=mix(vec3(.8,.12,.02),vec3(1.5,.75,.18),smoothstep(.4,.7,lv))*k; c=mix(c,vec3(.10,.05,.04),k); }
 c*=sh; c=mix(c,c*vec3(.70,.74,.82),uWet*0.45); c*=uAmb; c+=em*(0.6+0.8*uNight);
 vec2 t=fract(p); vec2 fw=fwidth(p); vec2 gl=min(t,1.0-t)/fw; float line=1.0-clamp(min(gl.x,gl.y)-0.2,0.,1.);
 ivec2 ti=ivec2(clamp(p,vec2(0.),vec2(uN-0.01))); vec4 z=texelFetch(uZone,ti,0); 
 if(z.a>0.&&uZoneA>0.){ vec2 dN=vec2(0.); float ed=0.; if(texelFetch(uZone,ti+ivec2(1,0),0).rgb!=z.rgb)ed=max(ed,step(.93,t.x)); if(ti.x>0&&texelFetch(uZone,ti-ivec2(1,0),0).rgb!=z.rgb)ed=max(ed,step(t.x,.07)); if(texelFetch(uZone,ti+ivec2(0,1),0).rgb!=z.rgb)ed=max(ed,step(.93,t.y)); if(ti.y>0&&texelFetch(uZone,ti-ivec2(0,1),0).rgb!=z.rgb)ed=max(ed,step(t.y,.07)); float hatch=smoothstep(.35,.45,abs(fract((p.x+p.y)*2.0)-.5)*2.0)*0.14; c=mix(c,z.rgb*(0.55+0.45*max(uAmb.r,.45)),(0.30+hatch+ed*0.55)*uZoneA*z.a); }
 if(uOverA>0.){ vec4 ov=texture(uOver,p/uN); c=mix(c*0.55+0.05,ov.rgb*(0.75+0.25*sh),ov.a*uOverA); }
 if(uGrid>0.) c=mix(c,vec3(1.),line*uGrid*0.20*smoothstep(.12,.35,uZoom)*step(0.0,vH));
 o=vec4(c,1.); }`.replace('void main(){\n vec2 p=vP;', 'float hashs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\nvoid main(){\n vec2 p=vP;');

export const WATER_VS = HEAD + VIEW + `out vec2 vPx; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0; vPx=uCam+vec2(c.x,-c.y)*uRes/uZoom*0.5; float sum=vPx.y/32.0; gl_Position=vec4(c,1.0-2.0*(sum+4.0)/(2.0*uN+8.0),1.0); gl_Position.z=clamp(gl_Position.z,-0.9999,0.9999); }`;
export const WATER_FS = HEAD + LIGHT + `
in vec2 vPx; out vec4 o; uniform sampler2D uH; uniform float uN; uniform float uZoom; uniform float uStorm; uniform float uSunset;
float H(vec2 p){ vec2 q=clamp(p,vec2(0.),vec2(uN)); float h=texture(uH,(q+0.5)/(uN+1.0)).r; float out_=length(p-q); return h-out_*0.12; }
void main(){
 vec2 p=vec2(vPx.x/128.0+vPx.y/64.0,vPx.y/64.0-vPx.x/128.0); float t=uTime;
 vec2 w1=texture(uNoise,p*.11+vec2(t*.010,t*.006)).xy-.5, w2=texture(uNoise,p*.37+vec2(-t*.014,t*.011)).zw-.5, w3=texture(uNoise,p*1.3+vec2(t*.03,-t*.022)).xy-.5;
 float dep=-H(p+w2*.25); if(dep<-0.02) discard; float d=max(dep,0.);
 vec3 shal=vec3(.360,.850,.790), mid=vec3(.050,.560,.640), deep=vec3(.018,.225,.400), abyss=vec3(.012,.150,.310); float dn=d+w1.x*.5;
 vec3 c=mix(shal,mid,smoothstep(.02,.42,dn)); c=mix(c,deep,smoothstep(.38,1.5,dn)); c=mix(c,abyss,smoothstep(1.4,3.2,dn));
 float reef=smoothstep(.55,.75,texture(uNoise,p*.21).b)*smoothstep(.15,.4,d)*(1.-smoothstep(.7,1.2,d)); c=mix(c,vec3(.075,.400,.390),reef*.55);
 vec2 g=w1*1.0+w2*1.5+w3*(1.1+uStorm); float sw=g.x+g.y; c*=1.0+sw*(.17+uStorm*.14); float cs=clouds(p); c*=1.0-.20*cs;
 vec2 w4=texture(uNoise,p*3.7+vec2(-t*.05,t*.041)).zw-.5; float sp=smoothstep(.40,.60,w4.x*1.25+w3.y*.8+w1.x*.55)*(1.-cs*.8); c+=mix(vec3(.55,.75,.78),vec3(1.0,.62,.30),uSunset)*sp*mix(.05,.30,smoothstep(.16,.7,uZoom))*(1.-uNight*.75);
 float wv=sin((d*15.0-t*1.05)+w2.x*7.0+w1.y*5.0); float shore=1.-smoothstep(.02,.24,d); float lace=smoothstep(.42,.66,texture(uNoise,p*1.45+vec2(t*.012,-t*.009)).r); float foam=smoothstep(.80,.995,wv)*shore*(.15+.5*lace)+(1.-smoothstep(.0,.034+.018*sin(t*.8+w1.x*9.),d))*(.55+.45*lace); 
 float zf=smoothstep(.16,.5,uZoom); float cap=zf*smoothstep(.30-uStorm*.12,.42-uStorm*.10,w1.y+w3.x*.6)*smoothstep(1.2,2.4,d)*(.12+uStorm*.6)*smoothstep(.35,.6,texture(uNoise,p*1.9+t*.02).g); foam=clamp(foam+cap,0.,1.);
 c=mix(c,vec3(.95,.98,.97),foam*.85); c=mix(c,c*vec3(1.05,.80,.70)+vec3(.10,.03,.0),uSunset*.55); c*=uAmb; c+=vec3(.05,.07,.10)*uNight*max(0.,sw+.1)*.45; c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.75,.88,.98),uStorm*.35);
 float a=mix(.58,1.,smoothstep(.0,.30,d)); a=max(a,foam); o=vec4(c*a,a); }`;

export const ROAD_VS = HEAD + VIEW + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aI; flat out vec4 vI; out vec2 vQ; out vec2 vP; uniform float uNx;
void main(){ int k=gl_VertexID%6; vQ=k==0?vec2(0.):k==1||k==3?vec2(1.,0.):k==2||k==5?vec2(0.,1.):vec2(1.); vP=aP.xy; vI=aI; gl_Position=clip(iso(aP),aP.x+aP.y+0.10); }`;
export const ROAD_FS = HEAD + LIGHT + `
flat in vec4 vI; in vec2 vQ; in vec2 vP; out vec4 o; uniform float uSurf; uniform float uLamp; uniform float uZoom;
float seg(vec2 p,vec2 b){ float h=clamp(dot(p,b)/dot(b,b),0.,1.); return length(p-b*h); }
void main(){ int m=int(vI.x+.5); float av=vI.y; vec2 q=vQ-.5; float R=mix(.205,.315,av); float d=9.; int n=0; vec2 dir=vec2(0.);
 if((m&1)!=0){d=min(d,seg(q,vec2(.5,0.)));n++;} if((m&2)!=0){d=min(d,seg(q,vec2(0.,.5)));n++;} if((m&4)!=0){d=min(d,seg(q,vec2(-.5,0.)));n++;} if((m&8)!=0){d=min(d,seg(q,vec2(0.,-.5)));n++;}
 bool cor=false; vec2 cc=vec2(0.); if(m==3){cor=true;cc=vec2(.5,.5);} if(m==6){cor=true;cc=vec2(-.5,.5);} if(m==12){cor=true;cc=vec2(-.5,-.5);} if(m==9){cor=true;cc=vec2(.5,-.5);} float ang=0.; if(cor){ d=abs(length(q-cc)-.5); ang=atan(abs(q.y-cc.y),abs(q.x-cc.x)); } if(n==0) d=length(q)-.06;
 float wk=R+mix(.075,.085,av); vec4 nz=texture(uNoise,vP*1.7), nf=texture(uNoise,vP*5.1); float aa=.006/max(uZoom,.12); float walk=uSurf<.5?0.:1.; float edge=uSurf<.5?R+(nz.r-.5)*.07:wk; float al=1.-smoothstep(edge-aa,edge+aa+(uSurf<.5?.05:0.),d); if(al<.01) discard;
 vec3 c; float along=cor?ang*.785:(abs(q.x)>abs(q.y)?q.x:q.y); bool str=(m==5||m==10); float lat=m==10?abs(q.x):m==5?abs(q.y):d;
 if(uSurf<.5){ c=mix(vec3(.560,.430,.290),vec3(.700,.560,.390),nz.g*.6+nf.r*.4); c*=1.-.16*smoothstep(.03,.0,abs(d-.09)); }
 else if(uSurf<1.5){ vec2 b=vP*vec2(15.,15.); b.x+=mod(floor(b.y),2.)*.5; vec2 f=fract(b); float mr=smoothstep(0.,.14,f.x)*smoothstep(0.,.14,f.y); c=mix(vec3(.420,.390,.350),vec3(.590,.550,.490),fract(sin(dot(floor(b),vec2(12.98,78.2)))*43758.5))*(.72+.28*mr); }
 else { c=vec3(.225,.232,.245)*(.88+.26*nf.g); float dash=step(.5,fract(along*4.+.25)); float lw=.0085; if(n<=2){ if(av>.5) c=mix(c,vec3(.93,.70,.22),(1.-smoothstep(lw*.7,lw*1.3,abs(d-.014)))*.9); else c=mix(c,vec3(.93,.72,.26),(1.-smoothstep(lw*.8,lw*1.4,d))*dash*.9); if(av>.5) c=mix(c,vec3(.86),(1.-smoothstep(lw*.8,lw*1.4,abs(d-.165)))*dash*.7); } else { vec2 aq=abs(q); float s=max(aq.x,aq.y), l=min(aq.x,aq.y); if(s>.33&&s<.42&&l<R-.02) c=mix(c,vec3(.88),step(.5,fract(l*13.))*.75); } }
 if(walk>.5){ float k=smoothstep(R-aa,R+aa,d); vec2 f=fract(vP*9.); vec3 sw=mix(vec3(.640,.610,.550),vec3(.750,.720,.650),nf.b)*(.86+.14*smoothstep(0.,.08,f.x)*smoothstep(0.,.08,f.y)); sw*=1.-.35*smoothstep(R+.014,R,d); c=mix(c,sw,k); }
 float cs=clouds(vP); c*=(1.-.22*cs); c=mix(c,c*.68,uWet*.55); c*=uAmb;
 if(uLamp>0.){ float s=0.; vec2 b0=floor(vP); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ vec2 t0=b0+vec2(float(i),float(j)); if(mod(t0.x+t0.y,2.)<.5){ vec2 r=vP-t0-.5; s+=exp(-dot(r,r)*5.5); } } c+=vec3(1.,.68,.34)*s*uLamp*.55*(.75+.25*nz.r); }
 if(vI.z>.5) c=mix(c,vec3(1.),0.); o=vec4(c*al,al); }`;

export const SPRITE_VS = HEAD + VIEW + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aO; layout(location=2) in vec2 aA; layout(location=3) in vec4 aN; layout(location=4) in vec2 aF; layout(location=5) in vec4 aM;
out vec2 vPix; flat out vec2 vA; flat out vec4 vN; flat out vec4 vM; out vec2 vG; uniform float uShadow;
void main(){ int col=gl_VertexID/2, row=gl_VertexID%2; float cx=clamp((aF.x-aF.y)*64.0,aO.x+0.01,aO.x+aO.z-0.01); float x=col==0?aO.x:col==1?cx:aO.x+aO.z; float y=row==0?aO.y:aO.y+aO.w; vec2 b=iso(aP); vec2 px=b+vec2(x,y);
 float s; if(uShadow>.5) s=clamp(y/32.0,-1.,99.)+0.55; else if(aF.x<0.) s=-aF.x; else { float c=x/64.0; s=(x<=(aF.x-aF.y)*64.0+0.02?c+2.0*aF.y:2.0*aF.x-c)+0.06; }
 vPix=vec2(x,y)-aO.xy; vA=aA; vN=aN; vM=aM; vG=vec2(px.x/128.0+(px.y+aP.z*78.384)/64.0,(px.y+aP.z*78.384)/64.0-px.x/128.0); gl_Position=clip(px,aP.x+aP.y+s); }`;
export const SPRITE_FS = HEAD + LIGHT + `
in vec2 vPix; flat in vec2 vA; flat in vec4 vN; flat in vec4 vM; in vec2 vG; out vec4 o; uniform sampler2D uDay; uniform sampler2D uNi; uniform vec2 uDS; uniform vec2 uNS; uniform float uBias; uniform vec4 uFlag[2];
void main(){ vec4 t=texture(uDay,(vA+vPix)/uDS,uBias); if(t.a<.04) discard; if(vM.y>=1.0&&t.a<.35&&vM.w<.5) discard;
 vec3 c=t.rgb; float cs=clouds(vG); c*=1.0-.20*cs; if(vM.z>0.) c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.62,.58,.54),vM.z*.85); if(vM.z<0.){ float k=-vM.z; c*=mix(vec3(.88,.91,.96),vec3(1.10,1.05,.96),k); } c=mix(c,c*vec3(.80,.84,.92),uWet*.4); c*=uAmb;
 if(vN.x>=0.&&uNight*vM.x>0.){ vec2 q=(vN.xy+(vPix-vN.zw)*.5)/uNS; vec3 n=texture(uNi,q,uBias).rgb; vec2 g=floor((vN.xy+(vPix-vN.zw)*.5)/vec2(3.,4.)); float h=fract(sin(dot(g,vec2(12.989,78.233)))*43758.5); /* not everyone is home, and lamps differ */ n*=n*.62+.17; n=mix(n,n*vec3(1.05,.83,.56),step(.35,h)*.75); n*=mix(1.,.34+.5*h,step(.5,fract(h*7.3))*smoothstep(.25,.6,n.r)); c+=n*uNight*vM.x*t.a; }
 o=vec4(c,t.a)*vM.y; if(vM.w>.5){ vec3 k=vM.w>1.5?vec3(1.,.28,.2):vec3(.45,1.,.55); o.rgb=mix(o.rgb,k*o.a,.32); } }`;
export const SHADOW_FS = HEAD + `in vec2 vPix; flat in vec2 vA; flat in vec4 vN; flat in vec4 vM; in vec2 vG; out vec4 o; uniform sampler2D uDay; uniform vec2 uDS; uniform float uStr; void main(){ float a=texture(uDay,(vA+vPix*.5)/uDS).r*uStr*vM.y; if(a<.01)discard; o=vec4(vec3(.02,.03,.06)*a,a); }`;

export const SOLID_VS = HEAD + VIEW + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; out vec4 vC; void main(){ vC=aC; gl_Position=clip(iso(aP.xyz),aP.x+aP.y+aP.w); }`;
export const SOLID_FS = HEAD + `in vec4 vC; out vec4 o; void main(){ o=vec4(vC.rgb*vC.a,vC.a); }`;
export const PUFF_VS = HEAD + VIEW + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec2 aK; out vec2 vQ; out vec4 vC; flat out vec2 vK; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vQ=c; vC=aC; vK=aK; gl_Position=clip(iso(aP.xyz)+c*aP.w,aP.x+aP.y+aK.x); }`;
export const PUFF_FS = HEAD + `in vec2 vQ; in vec4 vC; flat in vec2 vK; out vec4 o; uniform sampler2D uNoise; void main(){ float r=length(vQ); if(r>1.)discard; float n=texture(uNoise,vQ*.17+vK.y).r; float a=smoothstep(1.,.15,r+(n-.5)*.75)*vC.a; o=vK.x>50.?vec4(vC.rgb*a,0.):vec4(vC.rgb*a*(.82+.36*n),a); }`;
export const POST_VS = HEAD + `out vec2 vU; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vU=c*.5+.5; gl_Position=vec4(c,0.,1.); }`;
export const RAIN_FS = HEAD + `in vec2 vU; out vec4 o; uniform float uTime; uniform vec2 uRes; uniform float uRain; uniform float uFlash; uniform float uFog;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} void main(){ vec2 u=vU*uRes; float a=0.; for(int i=0;i<3;i++){ float s=9.+float(i)*5.; vec2 q=vec2(u.x+u.y*(.18+.1*uRain),u.y)/vec2(s,s*16.); q.y+=uTime*(3.6-float(i)*.6); q.x+=float(i)*7.3; vec2 c=floor(q),f=fract(q); float r=h(c); float on=step(1.-uRain*.42,r); a+=on*smoothstep(.10,.0,abs(f.x-.5))*smoothstep(0.,.3,f.y)*smoothstep(1.,.5,f.y)*(.34-float(i)*.07); }
 vec3 c=vec3(.78,.86,.95)*a+vec3(.85,.9,1.)*uFlash; o=vec4(c+vec3(.36,.42,.48)*uFog,a*.6+uFog); }`;
