'use strict';
const $=id=>document.getElementById(id), T=THREE;
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
document.body.prepend(renderer.domElement);
const scene=new T.Scene(), cam=new T.PerspectiveCamera(52,1,.3,3200);
let seed=547;
function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
const pick=a=>a[Math.floor(rnd()*a.length)];
const uniforms={night:{value:0}, playing:{value:0}, crater:{value:new T.Vector3(0,0,0)}, pulse:{value:0}, phaseTime:{value:0}, surge:{value:0}};
uniforms.viewScale = {value:1};
const distances = new Uint8Array(768*768).fill(255);
const excavation = new T.DataTexture(distances,768,768,T.RedFormat);
excavation.minFilter = excavation.magFilter = T.LinearFilter;
excavation.needsUpdate = true;
uniforms.excavation = {value:excavation};
const skyCode=`
uniform float night;
vec3 sky(vec3 ray){
 float h=max(0.,ray.y);
 vec3 dusk=mix(vec3(1.,.62,.48),vec3(.48,.46,.72),smoothstep(0.,.21,h));
 dusk=mix(dusk,vec3(.06,.14,.36),smoothstep(.15,.54,h));
 float sun=distance(ray,normalize(vec3(-.51,.087,-1.)));
 dusk+=vec3(1.,.65,.27)*(.25*exp(-sun*5.)+1.-smoothstep(.026,.028,sun));
 return mix(dusk,mix(vec3(.14,.24,.45),vec3(.012,.025,.09),smoothstep(0.,.34,h)),night);
}`;
const sky=new T.Mesh(new T.SphereGeometry(2700,48,32),new T.ShaderMaterial({
 uniforms,side:T.BackSide,vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
 fragmentShader:skyCode+`varying vec3 ray;void main(){gl_FragColor=vec4(sky(normalize(ray)),1.);}`
}));
scene.add(sky);
// Surface styles: painted solid, curtain wall, luminous trim, asphalt, additive light.
const vertexShader=`
uniform float playing;
uniform vec3 crater;
attribute vec4 style;
varying vec4 s; varying vec3 p,n,local,origin; varying float fracture;
void main(){
 s=style;local=position;origin=instanceMatrix[3].xyz;
 mat3 basis=mat3(instanceMatrix);
 vec3 scaleSq=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
 n=normalize(basis*(normal/scaleSq));
 p=(instanceMatrix*vec4(position,1.)).xyz;
 // Street props share the city batches. Styles 10–15 follow the rim.
 fracture=0.;
 // Mast assemblies use the footing as their shared vortex anchor.
 vec2 footing=origin.xz;
 if(s.w>=30.){
   s.w-=20.;
   vec2 center=floor(origin.xz/74.+.5)*74.;
   vec2 delta=origin.xz-center;
   vec2 corner=abs(delta.x)>abs(delta.y) ? vec2(12.,10.5) : vec2(10.5,12.);
   footing=center+sign(delta)*corner;
 }
 bool fragmentBlock=s.w>=20.;
 if(fragmentBlock){
   fracture=clamp(s.w-21.,0.,1.);
   s.w=1.;
 }else if(s.w>=10.){
   s.w-=10.;
   float sink=smoothstep(-.35,1.65,crater.z-length(footing-crater.xy))*step(.01,crater.z);
   p.y-=sink*10.;
   origin.y-=sink*10.;
   if(sink>=.999){
     gl_Position=vec4(2.,2.,2.,1.);
     return;
   }
 }
 // Compress tall towers in the overhead game view so roads stay visible.
 if(playing>.5 && !fragmentBlock && p.y>5.){
   p.y=5.+(p.y-5.)*.14;
 }
 if(s.w>4.5){
   vec4 center=viewMatrix*vec4(origin,1.);
   center.xy+=position.xy*instanceMatrix[0].x;
   gl_Position=projectionMatrix*center;
 }else gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const fragmentShader=skyCode+`
uniform vec3 crater;
uniform float pulse,surge,phaseTime,viewScale,playing;
uniform sampler2D excavation;
varying vec4 s; varying vec3 p,n,local,origin; varying float fracture;
float hash(vec2 v){return fract(52.982*fract(dot(v,vec2(.06711056,.00583715))));}
void main(){
 vec3 ray=normalize(p-cameraPosition);float d=length(p-cameraPosition);
 d/=viewScale;
 if(playing<.5 && origin.y>=-.14 && origin.y<.45 && p.y<.52 && fracture==0.){
   if(texture2D(excavation,p.xz/768.+.5).r<.53){
     discard;
   }
 }
 float radial=length(p.xz-crater.xy);
 if(crater.z>0. && radial<crater.z){
   // Cut the road, lane paint and paving out of the mouth.
   if(fracture==0. && origin.y>=-.14 && origin.y<.45 && p.y<.52){
     discard;
   }
   if(s.w==4.){
     discard;
   }
 }
 float haze=1.-exp(-pow(d/310.,1.75));
 float outskirts=smoothstep(450.,1040.,length(p.xz));
 haze=mix(haze,1.,outskirts);
 vec3 c=s.rgb;
 if(s.w>3.5){
   float r=length(s.w>4.5?local.xy:local.xz)*2.;
   gl_FragColor=vec4(c,pow(max(0.,1.-r),2.5)*(1.-haze));return;
 }
 float light=.69+.26*n.y+.18*n.x-.09*n.z;
 vec3 reflected=reflect(ray,n);
 float rim=pow(1.-clamp(dot(-ray,n),0.,1.),3.);
 if(s.w < -3.5){
   // Paving joints fade before they become subpixel.
   vec2 tile=p.xz/1.5;
   vec2 seam=abs(fract(tile)-.5);
   float groove=smoothstep(.48,.5,max(seam.x,seam.y));
   float variation=hash(floor(tile))*.09-groove*.27;
   c*=light*(.97+variation*(1.-smoothstep(25.,95.,d)))*(1.-night*.55);
 }else if(s.w < -2.5){
   float shade=1.-smoothstep(.28,.51,max(abs(local.x),abs(local.z)));
   c=vec3(.035,.042,.065)*(.7+.3*(1.-shade));
   if(shade<.01){
     discard;
   }
 }else if(s.w < -.5){
   float glass=step(s.w,-1.5);
   float sheen=smoothstep(-.12,.16,reflected.y);
   vec3 environment=mix(vec3(.07,.09,.15),sky(reflected),sheen);
   c*=light*(1.-night*.42);
   c=mix(c,environment,.11+.25*rim+.32*glass);
   c+=vec3(1.,.84,.62)*pow(max(0.,dot(reflected,normalize(vec3(-.51,.087,-1.)))),85.)*.75;
 }else if(s.w<1.5){
   c*=light*(1.-night*.54);
   if(s.w>.5&&abs(n.y)<.2){
     float side=abs(n.x)>.5?p.z:p.x;
     float moduleWidth=1.35+.8*hash(floor(origin.zx));
     vec2 uv=vec2(side/moduleWidth,p.y/3.2);
     vec2 cell=floor(uv);vec2 q=fract(uv);
     float id=hash(floor(origin.xz));
     float office=hash(cell+floor(origin.xz));
     float stripe=hash(vec2(cell.y,id));
     float windowMask=smoothstep(.035,.09,min(q.x,1.-q.x))*smoothstep(.11,.18,min(q.y,1.-q.y));
     vec3 tint=mix(vec3(.46,.81,1.),vec3(1.,.72,.41),step(.47,id));
     vec3 glass=c+vec3(.085,.092,.15)*(q.y*.35+.6)*(1.-night*.7);
     glass+=vec3(.34,.16,.14)*max(n.x,0.)*smoothstep(10.,80.,p.y)*(1.-night);
     float lit=step(.86,office*.56+stripe*.39+id*.17);
     glass+=tint*(lit*(.32+.57*office)+.12*office+step(.96,stripe)*.28);
     float blinds=step(.7,office)*smoothstep(.5,.53,q.y);
     glass*=1.-blinds*(.26+.09*cos(q.y*94.))*(1.-smoothstep(18.,65.,d));
     float skyline=hash(vec2(floor(side/7.),id));
     float horizon=smoothstep(-.03,.04,reflected.y+.004*p.y-.21*skyline);
     glass+=sky(reflected)*horizon*(.14+.26*rim)*(1.-lit*.7);
     float frame=smoothstep(.025,.05,q.x)*(1.-smoothstep(.05,.075,q.x));
     c=mix(c*.58+frame*.12,glass,windowMask);
     if(p.y<3.4){
       float doorway=smoothstep(.025,.07,min(q.x,1.-q.x));
       vec3 lobby=mix(vec3(.11,.19,.25),vec3(.96,.65,.34),.22+.62*office);
       c=mix(c,lobby*(.6+.4*q.y),doorway*step(.19,q.y));
     }
     c*=.62+.38*smoothstep(0.,22.,p.y);
   }
 }else if(s.w>2.5){
   vec2 road=abs(mod(p.xz+37.,74.)-37.);
   float edge=min(road.x,road.y);
   float grain=mix(hash(floor(p.xz*21.)),.5,smoothstep(8.,42.,d));
   float aggregate=hash(floor(p.xz*3.));
   float track=abs(mod(edge,4.5)-2.25);
   float wear=1.-smoothstep(.05,.48,abs(track-.77));
   float lamp=pow(max(0.,1.-abs(edge-8.)*.14),2.);
   float pool=.52+.48*cos(max(road.x,road.y)*.34);
   c=(vec3(.16,.18,.24)+grain*.044)*(1.-.38*night);
   c+=.028*(aggregate-.5)*(1.-smoothstep(12.,70.,d));
   c*=1.-.14*wear*smoothstep(9.,15.,max(road.x,road.y));
   c*=1.-.42*smoothstep(9.,10.,edge);
   c+=vec3(.46,.225,.065)*lamp*(.28+pool)*(.45+grain);
   c+=vec3(.12,.09,.14)*pow(1.-abs(ray.y),4.);
 }
 if(fracture>0.){
   // Distance to the second nearest face isolates the edges of a rotating chunk.
   vec3 q=.5-abs(local);
   float edge=min(max(q.x,q.y),min(max(q.y,q.z),max(q.x,q.z)));
   vec3 heat=mix(vec3(.07,.73,1.),vec3(1.,.39,.075),fracture);
   float fissure=abs(sin(dot(local,vec3(5.,4.,6.))+sin(local.y*18.)*.3));
   c+=heat*fracture*(1.9*exp(-edge*38.)+.44*exp(-edge*7.)+.68*(1.-smoothstep(.01,.07,fissure)));
 }
 if(crater.z>0.){
   float gap=abs(radial-crater.z);
   if(surge>0. && radial>crater.z && p.y<.55){
     float front=fract((radial-crater.z)/10.+phaseTime*1.9);
     float wave=pow(front,8.)*(1.-smoothstep(7.,13.,gap));
     c+=vec3(.08,.78,1.)*wave;
   }
   float bounce=exp(-gap*.55-abs(p.y)*.22);
   c+=vec3(.14,.68,1.)*bounce*(.56+pulse);
   if(radial<crater.z){
     float depth=clamp(-p.y/crater.z,0.,1.);
     c=mix(c+vec3(.18,.16,.34)*rim,vec3(.04,.01,.11),depth*.96);
   }
 }
 vec3 fog=mix(vec3(.55,.49,.68),vec3(.105,.17,.32),night);
 gl_FragColor=vec4(mix(c,mix(fog,sky(ray),max(outskirts,smoothstep(150.,590.,d))),haze),1.);
}`;
const solid=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader});
const glow=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
let vehicleTransform = null;
const temp=new T.Object3D();
const props = [];
let assembly = null;
function streetProp(x,z){
 const prop = {x,z,parts:[],missing:false};
 props.push(prop);
 return prop;
}

function batch(capacity,additive=false,geo=new T.BoxGeometry()){
 const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
 geo.setAttribute('style',attr);
 const mesh=new T.InstancedMesh(geo,additive?glow:solid,capacity);
 mesh.count=0;mesh.frustumCulled=false;scene.add(mesh);
 function box(x,y,z,w,h,l,color,type=0,angle=0){
  const i=mesh.count++;
  temp.position.set(x,y,z);temp.scale.set(w,h,l);temp.rotation.y=angle;temp.updateMatrix();
  if(vehicleTransform){
   temp.matrix.premultiply(vehicleTransform);
  }
  mesh.setMatrixAt(i,temp.matrix);
  if(assembly || type===10){
   const prop = assembly ?? streetProp(x,z);
   prop.parts.push({matrix:mesh.instanceMatrix,index:i*16+13,y});
  }
  attr.setXYZW(i,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,type);
 }
 box.instances = mesh;
 box.clear=()=>{mesh.count=0};
 box.sync=()=>{if(mesh.count>capacity)throw Error('Batch overflow '+mesh.count);mesh.instanceMatrix.needsUpdate=attr.needsUpdate=true};
 return box;
}
const block=batch(65000),halo=batch(6000,true),trees=batch(5000,false,new T.IcosahedronGeometry(.5,1));
const flares=batch(8000,true,new T.PlaneGeometry());
const lamps=batch(1500,true,new T.PlaneGeometry());
// Each ring describes height, half-width, rear and front in metres.
function coachwork(profile){
 const vertices = [];
 let previous;
 for(const [y,x,rear,front] of profile){
  const bevel = .16;
  const ring = [
   [-x+bevel,y,rear],[x-bevel,y,rear],[x,y,rear+bevel],[x,y,front-bevel],
   [x-bevel,y,front],[-x+bevel,y,front],[-x,y,front-bevel],[-x,y,rear+bevel]
  ];
  if(previous){
   for(let i=0;i<8;i++){
    const next = (i+1)%8;
    vertices.push(...previous[i],...ring[i],...ring[next],...previous[i],...ring[next],...previous[next]);
   }
  }
  previous = ring;
 }
 for(let i=1;i<7;i++){
  vertices.push(...previous[0],...previous[i+1],...previous[i]);
 }
 const geometry = new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.computeVertexNormals();
 return geometry;
}
const bodies = batch(1700,false,coachwork([
 [.22,.86,-2.12,2.1],[.41,.99,-2.27,2.28],[.84,1,-2.25,2.25],[1.04,.91,-2.09,1.93]
]));
const cabins = batch(1700,false,coachwork([
 [0,.93,-1.73,1.49],[.58,.77,-1.11,.71]
]));
const tires = batch(6800,false,new T.CylinderGeometry(.36,.36,.27,16).rotateZ(Math.PI/2));
const hubs = batch(6800,false,new T.CylinderGeometry(.22,.22,.285,12).rotateZ(Math.PI/2));
const cars=batch(36000),beams=batch(6000,true);
const amber=0xffb450,white=0xffecd0,red=0xff293b,cyan=0x58eaff;
const S=74,N=4,L=S*(2*N+1);
block(0,-.13,0,5400,.25,5400,0,3);
const towers = [];
function tower(x,z,w,h,l,far=false){
 const tint=pick([0x263852,0x152941,0x435475,0x31354b,0x242c47,0x525168]);
 const trim=pick([cyan,amber,0xff637f,0x9890ff,white]);
 const start = block.instances.count;
 block(x,h/2,z,w,h,l,tint,1);
 if(far)return;
 block(x,h,z,w+.4,.65,l+.4,0x4c5368);
 block(x,h+1,z,w*.58,2,l*.55,0x363c54);
 for(let j=0;j<3;j++)block(x-w*.29+j*3,h+2,z,2,1+rnd()*2,3,0x586072);
 if(h>45){
  block(x,h-.9,z,w+.12,.32,l+.12,trim,2);
  if(rnd()<.6)for(const dx of [-1,1])block(x+dx*w/2,h*.56,z+l/2,.28,h*.86,.26,trim,2);
  if(rnd()<.55){
   block(x,h+6,z,.24,12,.24,0x34425d);block(x,h+12,z,.6,.7,.6,red,2);
  }
 }
 if(rnd()<.4)for(let y=5;y<h;y+=6.4)block(x,y,z,w+.65,.36,l+.65,0x647084);
 block(x,2.2,z,w+.3,3.7,l+.3,0x182337,1);
 for(const side of [-1,1]){
  block(x+side*(w/2+.45),3.28,z,1.2,.16,l*.68,0x384256);
  block(x,3.28,z+side*(l/2+.45),w*.68,.16,1.2,0x384256);
  block(x+side*(w/2-.25),h+.48,z,.3,.6,l,0x687184);
  block(x,h+.48,z+side*(l/2-.25),w,.6,.3,0x687184);
 }
 block(x,3.6,z,w+.42,.42,l+.42,trim,2);
 const bounds = new T.Box3(new T.Vector3(x-w/2,0,z-l/2),new T.Vector3(x+w/2,h,z+l/2));
 towers.push({x,z,h,w,l,tint,trim,bounds,start,end:block.instances.count,required:Math.max(w,l)*.5+h*.045,fall:0});
}
for(let i=-N;i<N;i++)for(let j=-N;j<N;j++){
 const x=(i+.5)*S,z=(j+.5)*S;
 block(x,.12,z,54,.32,54,0x80889a,-4);
 for(const side of [-1,1]){
  block(x+side*26.8,.27,z,.39,.1,54,0xa5aabb,-4);
  block(x,.27,z+side*26.8,53.2,.1,.39,0xa5aabb,-4);
 }
 block(x,.31,z,48,.12,48,0x283747);
 for(const a of [-1,1])for(const b of [-1,1]){
  let X=x+a*11.6,Z=z+b*11.6;
  const near=Math.abs(X)<65&&Z>0&&Z<145;
  const park=(i===0&&j===0)||(i===-1&&j===0&&b===1);
  if(!park)tower(X,Z,16+rnd()*6,near?5+rnd()*10:12+Math.pow(rnd(),2)*92,16+rnd()*6);
  else{
   block(X,.38,Z,21,.1,21,0x24605a);
   for(let k=0;k<18;k++)trees(X+rnd()*18-9,2,Z+rnd()*18-9,4,3+rnd()*5,4,pick([0x216155,0x336955,0x164847]),10);
  }
 }
 for(const a of [-1,1])for(let k=-18;k<=18;k+=9)for(let axis=0;axis<2;axis++){
  const X=x+(axis?k:a*24.6),Z=z+(axis?a*24.6:k);
  assembly = streetProp(X,Z);
  block(X,1.45,Z,.23,2.6,.23,0x493735,10);
  trees(X,3.1,Z,3.3,4.4,3.4,pick([0x235b50,0x3a7456,0x17483e]),10);
  assembly = null;
  if(k%18){
   continue;
  }
  const dx=axis?0:a,dz=axis?a:0;
  assembly = streetProp(X+dx*1.7,Z+dz*1.7);
  block(X+dx*1.7,3.4,Z+dz*1.7,.15,6.5,.15,0x33384b,10);
  block(X+dx*3,6.6,Z+dz*3,axis?.17:2.8,.15,axis?2.8:.17,0x33384b,10);
  block(X+dx*4,6.52,Z+dz*4,axis?.48:1.2,.22,axis?1.2:.48,white,12);
  lamps(X+dx*4,6.6,Z+dz*4,7,7,1,0xff963d,15);
  halo(X+dx*4,.03,Z+dz*4,9,.01,9,0xe47529,14);
  assembly = null;
 }
}
for(let k=0;k<470;k++){
 const x=rnd()*1050-525,z=rnd()*1050-525;
 if(Math.max(Math.abs(x),Math.abs(z))>345)tower(x,z,18+rnd()*22,25+rnd()*135,20+rnd()*16,true);
}
// A far-side mast serves both approaching lanes. Local Z faces the driver.
const heads = [];
const lensGeometry = () => new T.CylinderGeometry(.5,.5,1,20).rotateX(Math.PI/2);
const darkLenses = batch(2000,false,lensGeometry());
const litLenses = batch(650,false,lensGeometry());
const lensGlow = batch(650,true,new T.PlaneGeometry());
const mastPoles = batch(650,false,new T.CylinderGeometry(.5,.6,1,12));
const signalHeights = {red:6.17,amber:5.68,green:5.19};
function installMast(i,j,axis,side){
 const angle = axis ? -side*Math.PI/2 : (side>0 ? Math.PI : 0);
 const index = axis*2+Number(side>0);
 function place(batchFn,lateral,y,depth,w,h,l,color,type=10){
  const x = i*S+(axis ? side*(12-depth) : -side*lateral);
  const z = j*S+(axis ? side*lateral : side*(12-depth));
  batchFn(x,y,z,w,h,l,color,type+20,angle);
 }
 assembly = streetProp(i*S+side*(axis ? 12 : -10.5),j*S+side*(axis ? 10.5 : 12));
 place(mastPoles,10.5,3.42,0,.23,6.84,.23,0x778390);
 place(mastPoles,10.5,.52,0,.48,1.04,.48,0x465366);
 place(block,6.05,6.76,0,9.15,.21,.23,0x88949c);
 for(const lane of [2.25,6.75]){
  place(block,lane,6.54,0,.135,.41,.13,0x657080);
  place(block,lane,5.68,0,.92,1.85,.12,0xeeb12a);
  place(block,lane,5.68,.075,.84,1.77,.09,0x131921);
  place(block,lane,5.68,.19,.57,1.53,.24,0xf9a928);
  for(const height of Object.values(signalHeights)){
   place(darkLenses,lane,height,.33,.42,.42,.085,0x101820);
   place(block,lane,height+.21,.46,.46,.048,.33,0x151921);
  }
  const x = i*S+(axis ? side*11.616 : -side*lane);
  const z = j*S+(axis ? side*lane : side*11.616);
  heads.push({i,j,index,x,z,axis,angle,prop:assembly});
 }
 assembly = null;
}
// Both street orientations share the same lane markings and crossings.
for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++)for(let axis=0;axis<2;axis++){
 const paint=(u,v,w,l,c)=>block(i*S+(axis?v:u),.009,j*S+(axis?u:v),axis?l:w,.018,axis?w:l,c,2);
 for(const a of [-1,1]){
  paint(.17*a,37,.11,48,0xd99c57);paint(8.9*a,37,.14,49,0x999ba4);
  for(let k=16;k<=59;k+=6)paint(4.5*a,k,.16,2.7,0xbec0cb);
  for(let k=-8;k<=8;k++)paint(k,10.8*a,.53,2.2,0xb7b8bf);
  paint(4.5*a,13*a,8.5,.35,0xd6d6da);
  installMast(i,j,axis,a);
 }
}
darkLenses.sync();
mastPoles.sync();
lamps.sync();block.sync();halo.sync();trees.sync();
let rate=1,paused=false,lanes=[],fleet=[],target;
const mod=(x,l)=>((x%l)+l)%l;
function populate(){
 lanes=[];fleet=[];
 for(let i=-N;i<=N;i++)for(let axis=0;axis<2;axis++)for(const dir of [-1,1])for(let row=0;row<2;row++){
  const lane=[],size=Number($('density').value);
  const offset=rnd();
  for(let k=0;k<size;k++){
   const car={id:fleet.length,axis,dir,side:i*S+(axis?1:-1)*dir*(2.25+4.5*row),
    s:(k+offset+rnd()*.42)*L/size-L/2,v:9,pace:.65+rnd()*.35,
    color:pick([0xececf5,0x557390,0xd24937,0x30374c,0xffb327,0x9ba9be,0xeee1db]),van:rnd()<.13};
   lane.push(car);fleet.push(car);
  }
  lanes.push(lane);
 }

 target=fleet.filter(c=>!c.axis&&c.dir===-1&&Math.abs(c.side)<8).sort((a,b)=>Math.abs(a.s+40)-Math.abs(b.s+40))[0];
 $('count').textContent=fleet.length.toLocaleString();
}
// Unmodified intersections share the district clock.
const rules = {};
function readRules(){
 for(const id of ['ns','ew','yellow','clearance','limit']){
  rules[id] = Number($(id).value);
  $(id+'Value').textContent = rules[id] + (id === 'limit' ? ' km/h' : ' s');
 }
 rules.mode = $('cycle').value;
}
$('rules').oninput = readRules;
$('defaults').onclick = () => {
 $('rules').reset();
 for(const signal of overrides.values()){
  signal.mode = 'follow';
 }
 readRules();
};
readRules();

let district = {axis:0,stage:'green',elapsed:0};
let overrides = new Map();
let selection = null;
const colors = {red:'#ff475c',amber:'#ffb450',green:'#31ffbe'};
function amberMode(axis){
 return 'amber'+axis;
}
function junctionKey(i,j){
 return (i+N)*(2*N+1)+j+N;
}
function signalAt(i,j){
 return overrides.get(junctionKey(i,j)) || district;
}
function upcomingSignal(car,stop){
 const road = Math.round(car.side/S);
 const crossing = Math.round((car.s+stop+15.5)*car.dir/S);
 const along = mod(crossing+N,2*N+1)-N;
 return car.axis ? signalAt(along,road) : signalAt(road,along);
}
function duration(signal){
 const mode = signal.mode ?? rules.mode;
 if(signal.stage==='amber'){
  return mode===amberMode(signal.axis) ? Infinity : rules.yellow;
 }
 if(signal.stage==='red'){
  return mode==='stop' ? Infinity : rules.clearance;
 }
 if(mode==='auto'){
  return signal.axis===0 ? rules.ns : rules.ew;
 }
 return mode===String(signal.axis) ? Infinity : 0;
}
function advanceSignal(signal,dt){
 signal.elapsed += dt;
 if(signal.elapsed+1e-9<duration(signal)){
  return;
 }
 signal.elapsed = 0;
 if(signal.stage==='green'){
  signal.stage = 'amber';
 }else if(signal.stage==='amber'){
  signal.stage = 'red';
 }else{
  const mode = signal.mode ?? rules.mode;
  if(mode.startsWith('amber')){
   signal.axis = Number(mode.slice(-1));
   signal.stage = 'amber';
  }else{
   signal.axis = mode==='auto' ? 1-signal.axis : Number(mode);
   signal.stage = 'green';
  }
 }
}
function advanceLights(dt){
 advanceSignal(district,dt);
 for(const [key,signal] of overrides){
  if(signal.mode==='follow'){
   // Rejoin only on a matching green or after local clearance.
   const aligned = signal.stage==='green' && district.stage==='green' && signal.axis===district.axis;
   const clear = signal.stage==='red' && signal.elapsed+dt+1e-9>=rules.clearance;
   if(aligned || clear){
    overrides.delete(key);
    continue;
   }
  }
  advanceSignal(signal,dt);
 }
}
function phaseLabel(signal){
 const direction = signal.axis===0 ? 'N–S' : 'E–W';
 const label = signal.stage==='red' ? 'All red' : direction+' '+signal.stage;
 const seconds = Math.ceil(Math.max(0,duration(signal)-signal.elapsed));
 const remaining = Number.isFinite(seconds) ? seconds+' s' : 'Held';
 return label+' · '+remaining;
}
function showPhase(){
 $('phase').textContent = phaseLabel(district);
 $('localCount').textContent = overrides.size+' local overrides · Click a crossing to edit';
 if(!selection || game){
  return;
 }
 const local = overrides.get(selection.key);
 const signal = local || district;
 const axis = selection.axis;
 const direction = axis===0 ? 'N–S' : 'E–W';
 const state = signal.axis===axis ? signal.stage : 'red';
 $('junctionName').textContent = selection.name+' · '+direction+' pair';
 let status = phaseLabel(signal);
 if(signal.axis!==axis && signal.stage!=='red'){
  status = 'Red · Cross street '+signal.stage;
 }
 $('localPhase').textContent = status;
 $('localPhase').style.color = colors[state];
 const mode = local?.mode ?? 'follow';
 $('redLight').setAttribute('aria-pressed',String(mode==='stop'));
 $('amberLight').setAttribute('aria-pressed',String(mode===amberMode(axis)));
 $('greenLight').setAttribute('aria-pressed',String(mode===String(axis)));
 $('follow').setAttribute('aria-pressed',String(mode==='follow'));
 let note = 'Red stops all traffic. Select a marker to change pairs.';
 if(local && mode!=='follow'){
  note = 'Override stays active until you choose Use district.';
 }
 if(paused){
  note = 'Resume to advance the lights.';
 }
 $('localNote').textContent = note;
 positionControls();
}
function requestLight(mode){
 if(!selection || game){
  return;
 }
 const signal = overrides.get(selection.key);
 if(signal){
  signal.mode = mode;
 }else if(mode!=='follow'){
  overrides.set(selection.key,{...district,mode});
 }
 showPhase();
}
$('redLight').onclick = () => requestLight('stop');
$('amberLight').onclick = () => requestLight(amberMode(selection.axis));
$('greenLight').onclick = () => requestLight(String(selection.axis));
$('follow').onclick = () => requestLight('follow');
function step(dt){
 advanceLights(dt);
 for(const lane of lanes){
  if(!lane.length){
   continue;
  }

  for(let i=0;i<lane.length;i++){
   const c=lane[i],next=lane[(i+1)%lane.length];
   let gap = lane.length === 1 ? L : mod(next.s-c.s,L)-6.5;
   const stop=mod(-15.5-c.s,S);
   const signal = overrides.size ? upcomingSignal(c,stop) : district;
   const green = signal.stage==='green' && signal.axis===c.axis;
   // Keep an exit space available before entering the crossing.
   if(!green || gap<stop+30 && next.v<2)gap=Math.min(gap,stop);
   if(!game && lane.stops){
    for(const stopLine of lane.stops){
     gap = Math.min(gap,mod(stopLine-c.s,L));
    }
   }
   const desired=Math.min(c.pace*rules.limit/3.6,Math.sqrt(8*Math.max(0,gap)));
   c.v=Math.min(c.v+dt*2.8,desired,Math.max(0,gap-.001)/dt);
  }
  for(const c of lane)c.s=mod(c.s+c.v*dt+L/2,L)-L/2;
 }
}
const signalColors = {green:0x31ffbe, amber, red};

function drawTraffic(){
 showPhase();
 const vehicleParts = [bodies,cabins,tires,hubs];
 for(const group of vehicleParts){
  group.clear();
 }
 flares.clear();cars.clear();beams.clear();
 let total=0,moving=0;
 const visibleCars = rift ? fleet.concat(rift.falling) : fleet;
 for(const c of visibleCars){
  const {axis,dir,side,s,color,van}=c;
  if(!c.tumble){
   total += c.v;
   if(c.v>.4){
    moving++;
   }
  }
  const x=axis?s*dir:side,z=axis?side:s*dir;
  if(!c.tumble && (x-cam.position.x)**2+(z-cam.position.z)**2>300**2){
   continue;
  }
  vehicleTransform = c.tumble || null;
  function part(u,y,v,w,h,l,col,type=0){
   (type===4?beams:cars)(x+(axis?v*dir:u),y,z+(axis?u:v*dir),axis?l:w,h,axis?w:l,col,type);
  }
  const angle = axis ? dir*Math.PI/2 : (dir<0 ? Math.PI : 0);
  const roof = van ? 1.91 : 1.62;
  bodies(x,0,z,1,1,1,color,-1,angle);
  cabins(x,1.03,z,1,van ? 1.5 : 1,van ? 1.22 : 1,0x122337,-2,angle);
  part(0,roof,-.2,1.5,.075,van ? 2.18 : 1.8,color,-1);
  if(!c.tumble){
   part(0,.028,0,2.36,.01,4.92,0x101422,-3);
  }
  const close = (x-cam.position.x)**2+(z-cam.position.z)**2 < 95**2;
  if(close){
   part(0,.55,2.27,1.21,.23,.065,0x101623);
   part(0,.58,-2.27,.5,.16,.04,0xd2d6ce);
   part(0,1.29,-.24,1.77,.55,.11,0x151c2b);
   for(const side of [-1,1]){
    part(side*1.02,1.09,.87,.22,.13,.28,color,-1);
    for(const axle of [-1.45,1.45]){
     const wheelX = x+(axis ? axle*dir : side*.91);
     const wheelZ = z+(axis ? side*.91 : axle*dir);
     tires(wheelX,.37,wheelZ,1,1,1,0x10121a,0,angle);
     hubs(wheelX,.37,wheelZ,1,1,1,0x9ca7b5,-1,angle);
    }
   }
  }
  for(const a of [-1,1]){
   const front=(cam.position[axis?'x':'z']-s*dir)*dir>0;
   const end=front?2.37:-2.37;
   if(!c.tumble){
    flares(x+(axis?end*dir:a*.69),.84,z+(axis?a*.69:end*dir),front?3.4:2.8,1,1,front?0xbbeaff:red,5);
    part(a*.72,.065,4.65,2.9,.02,8,0x97cfff,4);
   }
   part(a*.69,.8,2.3,.52,.23,.1,0xe6fcff,2);
   part(a*.68,.8,-2.3,.6,.27,.1,red,2);
  }
  vehicleTransform = null;
  if(c.tumble){
   continue;
  }
  part(0,.055,-2.8,3.8,.01,c.v<1?6:4,c.v<1?0xff1729:0x9b1722,4);
 }
 litLenses.clear();
 lensGlow.clear();
 for(const head of heads){
  if(!game && head.prop.missing){
   continue;
  }
  const {i,j,axis,x,z,angle} = head;
  const signal = signalAt(i,j);
  const state = axis===signal.axis ? signal.stage : 'red';
  const col = signalColors[state];
  litLenses(x,signalHeights[state],z,.36,.36,.032,col,32,angle);
  const towardX = Math.sin(angle);
  const towardZ = Math.cos(angle);
  if((cam.position.x-x)*towardX+(cam.position.z-z)*towardZ>0){
   lensGlow(x+.05*towardX,signalHeights[state],z+.05*towardZ,1.6,1,1,col,35);
  }
  beams(x,.05,z,4,.02,4,col,4);
 }
 litLenses.sync();
 lensGlow.sync();
 for(const group of vehicleParts){
  group.sync();
 }
 flares.sync();cars.sync();beams.sync();
 $('speed').textContent=Math.round(3.6*total/Math.max(1,fleet.length));
 $('flow').textContent=Math.round(100*moving/Math.max(1,fleet.length));
}
let yaw=0,pitch=0,zoom=1,drag,night=false;
const offset = new T.Vector3();
const keys = new Set();
function reset(){
 yaw = pitch = 0;
 zoom = 1;
 offset.set(0,0,0);
 keys.clear();
}
function moveCamera(right,forward,up){
 if(!right && !forward && !up){
  return;
 }
 if($('view').selectedIndex === 3){
  $('view').selectedIndex = 2;
  offset.set(target.side,0,-target.s);
  zoom = .35;
  pitch += .265;
 }
 const angle = yaw + ($('view').selectedIndex === 0 ? .27 : 0);
 const bound = L/2;
 offset.x = T.MathUtils.clamp(offset.x + right*Math.cos(angle) - forward*Math.sin(angle),-bound,bound);
 offset.z = T.MathUtils.clamp(offset.z - right*Math.sin(angle) - forward*Math.cos(angle),-bound,bound);
 offset.y = T.MathUtils.clamp(offset.y + up,-300,300);
}
function travel(dt){
 const distance = dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 75 : 22);
 const axis = (positive,negative) => distance*(keys.has(positive)-keys.has(negative));
 moveCamera(axis('KeyD','KeyA'),axis('KeyW','KeyS'),axis('KeyE','KeyQ'));
}
window.onkeyup = event => keys.delete(event.code);
window.onblur = () => {
 finishVortex();
 keys.clear();
 drag = null;
};
function camera(){
 if(game){
  uniforms.viewScale.value = 1;
  const distance = (44+game.radius*2.55)/Math.min(1,cam.aspect);
  const tilt = T.MathUtils.degToRad(Number($('tilt').value));
  const kick = game.impact * Math.sin(game.time*39)*.32;
  cam.position.set(game.x+kick,distance*Math.sin(tilt),game.z+distance*Math.cos(tilt));
  cam.lookAt(game.x,0,game.z);
  return;
 }
 const mode=$('view').selectedIndex;
 const focus=new T.Vector3(0,0,0);
 let angle=.27+yaw,elevation=.345+pitch,r=70;
 if(mode===0)focus.y=8;
 if(mode===1){elevation=1.53+pitch;r=260;angle=yaw}
 if(mode===2){elevation=.045+pitch;r=46;angle=yaw;focus.y=1.5}
 if(mode===3){focus.set(target.side,1,-target.s);r=14;angle=yaw;elevation=.31+pitch}
 elevation=T.MathUtils.clamp(elevation,.035,1.565);
 r*=zoom;
 uniforms.viewScale.value = Math.max(1,r/240);
 cam.position.setFromSphericalCoords(r,Math.PI/2-elevation,angle).add(focus);
 offset.y = Math.max(offset.y,1.6-cam.position.y);
 cam.position.add(offset);
 focus.add(offset);
 cam.lookAt(focus);
}
function resize(){
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,Math.sqrt(3100000/(innerWidth*innerHeight))));
 renderer.setSize(innerWidth,innerHeight);
}
window.onresize=resize;resize();
$('tilt').onchange = () => $('tilt').blur();
const canvas=renderer.domElement;
canvas.oncontextmenu = event => event.preventDefault();
const picker = new T.Raycaster();
const ground = new T.Plane(new T.Vector3(0,1,0),0);
const highlight = new T.Mesh(new T.RingGeometry(11.8,12.25,80),
 new T.MeshBasicMaterial({color:0x67eaff,transparent:true,opacity:.9}));
highlight.rotation.x = -Math.PI/2;
highlight.visible = false;
scene.add(highlight);

function closeJunction(){
 selection = null;
 highlight.visible = false;
 $('junction').hidden = true;
 $('heads').hidden = true;
}
$('dismiss').onclick = closeJunction;

function lampPosition(i,j,index){
 const axis = Math.floor(index/2);
 const side = index%2===0 ? -1 : 1;
 const signal = signalAt(i,j);
 const state = axis===signal.axis ? signal.stage : 'red';
 const x = i*S+side*(axis ? 11.616 : -4.5);
 const z = j*S+side*(axis ? 4.5 : 11.616);
 const world = new T.Vector3(x,5.68,z);
 const screen = world.clone().project(cam);
 return {axis,state,world,x:(screen.x+1)*innerWidth/2,y:(1-screen.y)*innerHeight/2,
  visible:Math.abs(screen.z)<1 && Math.abs(screen.x)<1 && Math.abs(screen.y)<1};
}
function obscured(point){
 const hit = new T.Vector3();
 const ray = new T.Ray(cam.position,point.clone().sub(cam.position).normalize());
 for(const tower of towers){
  if(tower.fall!==1 && ray.intersectBox(tower.bounds,hit) && hit.distanceToSquared(cam.position)<point.distanceToSquared(cam.position)){
   return true;
  }
 }
 return false;
}
function selectHead(index){
 selection.index = index;
 selection.axis = Math.floor(index/2);
 showPhase();
}
for(let index=0;index<4;index++){
 $('head'+index).onclick = () => selectHead(index);
}
function positionControls(){
 cam.updateMatrixWorld();
 const lamps = [];
 const {i,j,index,axis} = selection;
 for(let k=0;k<4;k++){
  lamps.push(lampPosition(i,j,k));
 }
 // Separate neighboring targets at the same corner when zoomed out.
 for(const side of [0,1]){
  const a = lamps[side];
  const b = lamps[side+2];
  const distance = Math.hypot(a.x-b.x,a.y-b.y);
  if(distance<36){
   const shift = (36-distance)/2;
   const dx = shift*(a.x-b.x)/(distance || 1);
   const dy = shift*(a.y-b.y)/(distance || 1);
   a.x += dx;
   a.y += dy;
   b.x -= dx;
   b.y -= dy;
  }
 }
 for(const [k,lamp] of lamps.entries()){
  const button = $('head'+k);
  const mast = heads.find(head => head.i===i && head.j===j && head.index===k);
  button.hidden = mast?.prop.missing || !lamp.visible || obscured(lamp.world);
  button.style.left = lamp.x+'px';
  button.style.top = lamp.y+'px';
  button.style.setProperty?.('--lamp',colors[lamp.state]);
  button.setAttribute('aria-pressed',String(axis===lamp.axis));
 }
 const anchor = lamps[index];
 const panel = $('junction');
 panel.hidden = lamps.every((lamp,k) => $('head'+k).hidden);
 if(panel.hidden){
  return;
 }
 const width = panel.offsetWidth || 232;
 const height = panel.offsetHeight || 192;
 const left = Math.min(...lamps.map(lamp => lamp.x))-width-28;
 const right = Math.max(...lamps.map(lamp => lamp.x))+28;
 const preferLeft = anchor.x<innerWidth/2;
 const useLeft = (preferLeft && left>=8) || right+width>innerWidth-8;
 panel.style.left = T.MathUtils.clamp(useLeft ? left : right,8,innerWidth-width-8)+'px';
 panel.style.top = T.MathUtils.clamp(anchor.y-height/2,8,innerHeight-height-8)+'px';
}
function openJunction(i,j,index){
 selection = {i,j,key:junctionKey(i,j),name:String.fromCharCode(65+i+N)+(j+N+1)};
 highlight.position.set(i*S,.12,j*S);
 highlight.visible = true;
 $('heads').hidden = false;
 selectHead(index);
}
function pickJunction(x,y){
 cam.updateMatrixWorld();
 let nearest = 18;
 let picked = null;
 for(const head of heads){
  if(!game && head.prop.missing){
   continue;
  }
  const world = new T.Vector3(head.x,5.68,head.z);
  const projected = world.clone().project(cam);
  if(Math.abs(projected.z)>1){
   continue;
  }
  const dx = (projected.x+1)*innerWidth/2-x;
  const dy = (1-projected.y)*innerHeight/2-y;
  const extent = .9*innerHeight/(2*Math.tan(T.MathUtils.degToRad(cam.fov/2))*cam.position.distanceTo(world));
  const distance = Math.hypot(dx,Math.max(0,Math.abs(dy)-extent));
  if(distance<nearest && !obscured(world)){
   nearest = distance;
   picked = {i:head.i,j:head.j,k:head.index};
  }
 }
 if(picked){
  openJunction(picked.i,picked.j,picked.k);
  return;
 }
 cam.updateMatrixWorld();
 picker.setFromCamera(new T.Vector2(2*x/innerWidth-1,1-2*y/innerHeight),cam);
 const point = picker.ray.intersectPlane(ground,new T.Vector3());
 if(!point){
  return;
 }
 const i = Math.round(point.x/S);
 const j = Math.round(point.z/S);
 if(Math.abs(i)>N || Math.abs(j)>N || Math.abs(point.x-i*S)>12 || Math.abs(point.z-j*S)>12){
  closeJunction();
  return;
 }
 if(!obscured(point)){
  openJunction(i,j,signalAt(i,j).axis*2+1);
 }
}
function finishVortex(){
 if(heldPointer===null){
  return;
 }
 heldPointer = null;
 if(rift){
  settleDamage();
 }
}

const damageKey = 'astera.damage.v1';
const missingCars = new Set();
let damage = [];

function displayProps(intact){
 for(const prop of props){
  if(!prop.missing){
   continue;
  }
  for(const {matrix,index,y} of prop.parts){
   matrix.array[index] = intact ? y : -500;
   matrix.needsUpdate = true;
  }
 }
}

function saveDamage(){
 damage = [];
 for(const [index,tower] of towers.entries()){
  if(!tower.columns){
   continue;
  }
  const lost = tower.columns.map(column => column.age !== null);
  damage.push({index,lost});
 }

 try{
  const density = $('density').value;
  window.localStorage?.setItem(damageKey,JSON.stringify({density,damage,impacts,props:props.map(prop => prop.missing),cars:[...missingCars]}));
 }catch(error){
  console.warn('City damage will last for this session only',error);
 }
}

function applyDamage(){
 displayProps(false);
 for(const {index,lost} of damage){
  const tower = towers[index];
  splitTower(tower);
  for(const [i,column] of tower.columns.entries()){
   if(lost[i]){
    column.age = fallSeconds;
   }
  }
  tower.collapsing = lost.every(Boolean);
  tower.fall = tower.collapsing ? 1 : 0;
 }
 drawRubble();
}

function refreshFleet(){
 fleet = lanes.flat();
 $('count').textContent = fleet.length.toLocaleString();
 if(!fleet.includes(target)){
  target = fleet.find(car => !car.axis && car.dir === -1) ?? target;
 }
}

function loadDamage(){
 try{
  const saved = JSON.parse(window.localStorage?.getItem(damageKey) ?? 'null');
  if(!saved){
   return;
  }
  $('density').value = saved.density;
  resetTerrain();
  populate();
  for(const {x,z} of saved.impacts ?? []){
   excavate(x,z);
  }
  for(const id of saved.cars){
   missingCars.add(id);
  }
  lanes = lanes.map(lane => lane.filter(car => !missingCars.has(car.id)));
  refreshFleet();
  for(const [i,prop] of props.entries()){
   prop.missing = saved.props?.[i] === true;
  }
  damage = saved.damage.filter(item => towers[item.index] && item.lost?.length === gridSize**2);
  applyDamage();
 }catch(error){
  console.warn('Could not load saved city',error);
 }
}

window.onpagehide = () => {
 if(rift && !game){
  saveDamage();
 }
};

function settleDamage(){
 saveDamage();
 clearRift();
 applyDamage();
}

function setVortexTool(enabled,meteorEnabled=false){
 finishVortex();
 closeJunction();
 tap = drag = null;
 meteorTool = meteorEnabled;
 $('meteor').setAttribute('aria-pressed',String(meteorEnabled));
 vortexTool = enabled;
 $('vortex').setAttribute('aria-pressed',String(enabled));
 canvas.style.cursor = enabled || meteorEnabled ? 'crosshair' : '';
 $('pickHint').textContent = enabled ? 'Hold and drag to open a vortex · Damage stays · Esc to exit' : 'Click a traffic light or intersection to change its color';
 if(meteorEnabled){
  $('pickHint').textContent = 'Click the city to throw a meteorite · Esc to exit';
 }
}
$('meteor').onclick = () => setVortexTool(false,!meteorTool);
$('restore').onclick = () => {
 setVortexTool(false);
 clearMeteors();
 resetTerrain();
 clearRift();
 displayProps(true);
 for(const prop of props){
  prop.missing = false;
 }
 missingCars.clear();
 populate();
 saveDamage();
};
$('vortex').onclick = () => setVortexTool(!vortexTool);
function cityPoint(x,y){
 cam.updateMatrixWorld();
 picker.setFromCamera(new T.Vector2(2*x/innerWidth-1,1-2*y/innerHeight),cam);
 let point = picker.ray.intersectPlane(ground,new T.Vector3());
 if(!point){
  return;
 }
 const hit = new T.Vector3();
 for(const tower of towers){
  if(!tower.columns && picker.ray.intersectBox(tower.bounds,hit) && hit.distanceToSquared(cam.position)<point.distanceToSquared(cam.position)){
   point = hit.clone();
  }
 }
 if(Math.max(Math.abs(point.x),Math.abs(point.z))>L/2){
  return;
 }
 return point;
}

function placeVortex(x,y){
 const point = cityPoint(x,y);
 if(!point){
  return;
 }
 if(!rift){
  rift = {radius:13,time:0,falling:[],debris:[],impact:0};
 }
 rift.x = point.x;
 rift.z = point.z;
 sinkhole.visible = true;
 displayRift();
}
function updateVortex(dt){
 rift.time += dt;
 rift.impact *= Math.exp(-dt*5);
 if(!rift.meteor || !rift.hit){
  for(const prop of props){
   if((prop.x-rift.x)**2+(prop.z-rift.z)**2 < rift.radius**2){
    prop.missing = true;
   }
  }
  removeTraffic();
 }
 tumbleCars(dt);
 sinkTowers(dt);
 drawRubble();
 drawDebris(dt);
 if(rift.meteor){
  rift.hit = true;
  if(rift.time >= fallSeconds){
   settleDamage();
  }
 }else{
  displayRift();
 }
}
// --- Impact terrain ---
// Each texel holds the distance to the nearest strike, in eighths of a metre.
// Sharing that field between paving and terrain keeps overlapping bowls continuous.
const terrain = new T.Group();
scene.add(terrain);
const impacts = [];
const tiles = new Map();
const tileGeometry = new T.PlaneGeometry(48,48,48,48).rotateX(-Math.PI/2);
const scorched = new T.ShaderMaterial({
 uniforms,side:T.DoubleSide,
 vertexShader:`
 varying vec3 world;
 varying float radius;
 uniform sampler2D excavation;
 void main(){
  world=(modelMatrix*vec4(position,1.)).xyz;
  radius=texture2D(excavation,world.xz/768.+.5).r*31.875;
  float noise=sin(world.x*2.7+world.z)*sin(world.z*3.7-world.x*.8);
  float rim=exp(-pow(abs(radius-17.)*.24,2.));
  world.y=-6.8*max(0.,1.-radius*radius/289.)+rim*(2.7+noise*.7)+noise*.24;
  world.y-=smoothstep(20.,26.,radius)*1.4;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
 fragmentShader:`
 varying vec3 world;
 varying float radius;
 uniform vec3 crater;
 uniform float night;
 void main(){
  if(radius>26. || distance(world.xz,crater.xy)<crater.z){
   discard;
  }
  vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
  float grit=fract(sin(dot(floor(world.xz*8.),vec2(57.,13.)))*4578.);
  float light=.54+.46*dot(normal,normalize(vec3(.7,.8,.3)));
  vec3 ash=mix(vec3(.085,.054,.054),vec3(.44,.35,.32),smoothstep(6.,19.,radius));
  vec3 color=ash*light*(.83+grit*.23)*(1.-night*.58);
  float veins=abs(sin(world.x*1.6+sin(world.z*2.))+sin(world.z*1.3+world.x*.6));
  float heat=(.24+1.6*exp(-veins*13.))*(1.-smoothstep(1.,12.,radius));
  gl_FragColor=vec4(color+heat*vec3(1.,.23,.023),1.);
 }`
});

function addRoadClosure(lane,impact){
 const car = lane[0];
 if(!car){
  return;
 }
 const offset = car.side-(car.axis ? impact.z : impact.x);
 if(Math.abs(offset)<23){
  lane.stops ??= [];
  const center = car.dir*(car.axis ? impact.x : impact.z);
  lane.stops.push(center-Math.sqrt(23**2-offset**2)-3);
 }
}

function excavate(x,z){
 if(impacts.some(hit => Math.hypot(hit.x-x,hit.z-z)<.5)){
  return;
 }
 const impact = {x,z};
 impacts.push(impact);
 for(const lane of lanes){
  addRoadClosure(lane,impact);
 }
 for(let row=Math.floor(z)-32;row<=z+32;row++){
  for(let col=Math.floor(x)-32;col<=x+32;col++){
   const index = (row+384)*768+col+384;
   const distance = Math.hypot(col+.5-x,row+.5-z);
   distances[index] = Math.min(distances[index],Math.round(distance*8));
  }
 }
 excavation.needsUpdate = true;
 for(let i=Math.floor((x-28)/48);i<=Math.floor((x+28)/48);i++){
  for(let j=Math.floor((z-28)/48);j<=Math.floor((z+28)/48);j++){
   const key = i+','+j;
   if(!tiles.has(key)){
    const tile = new T.Mesh(tileGeometry,scorched);
    tile.position.set(i*48+24,0,j*48+24);
    tiles.set(key,tile);
    terrain.add(tile);
   }
  }
 }
}

function resetTerrain(){
 terrain.clear();
 tiles.clear();
 impacts.length = 0;
 distances.fill(255);
 excavation.needsUpdate = true;
 for(const lane of lanes){
  delete lane.stops;
 }
}

// --- Meteorite flight ---
const stone = new T.IcosahedronGeometry(1,6);
const molten = new T.ShaderMaterial({
 vertexShader:`
 varying vec3 surface;
 varying vec3 world;
 void main(){
  surface=position;
  float rough=sin(position.x*9.+position.y)*sin(position.y*8.+position.z*4.)*cos(position.z*11.);
  world=(modelMatrix*vec4(position*(1.+.12*rough+.045*sin(position.x*24.)),1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
 fragmentShader:`
 varying vec3 surface;
 varying vec3 world;
 vec3 seed(vec3 p){
  return fract(sin(vec3(dot(p,vec3(17.,67.,41.)),dot(p,vec3(43.,11.,29.)),dot(p,vec3(23.,71.,31.))))*4375.);
 }
 void main(){
  vec3 p=surface*3.1+.09*sin(surface.yzx*17.)+.036*sin(surface.zxy*42.);
  float first=9.,second=9.;
  for(int i=-1;i<=1;i++){
   for(int j=-1;j<=1;j++){
    for(int k=-1;k<=1;k++){
     vec3 cell=floor(p)+vec3(float(i),float(j),float(k));
     vec3 delta=cell+.15+.7*seed(cell)-p;
     float d=dot(delta,delta);
     second=min(second,max(first,d));
     first=min(first,d);
    }
   }
  }
  float gap=second-first;
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  float rim=1.-abs(dot(n,normalize(cameraPosition-world)));
  float heat=exp(-gap*7.);
  float light=.5+.5*dot(n,normalize(vec3(.6,1.,.3)));
  vec3 crust=vec3(.045,.029,.034)+vec3(.22,.16,.13)*light*light;
  vec3 lava=vec3(1.6*heat,.83*heat*heat,.24*pow(heat,5.));
  gl_FragColor=vec4(crust+lava+vec3(1.,.27,.03)*pow(rim,2.),1.);
 }`
});
const streamGeometry = new T.ConeGeometry(1,1,32,28, true).translate(0,.5,0);
const fire = new T.ShaderMaterial({
 transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
 uniforms:{clock:{value:0}},
 vertexShader:`
 varying vec2 coord;
 uniform float clock;
 void main(){
  coord=uv;
  vec3 p=position;
  float swirl=sin(uv.y*22.-clock*18.+uv.x*12.566);
  p.xz*=1.+.17*swirl+.08*sin(uv.x*62.832+clock*13.);
  p.x+=.13*sin(uv.y*14.-clock*11.)*uv.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
 fragmentShader:`
 varying vec2 coord;
 uniform float clock;
 void main(){
  float t=coord.y;
  float strands=.5+.5*sin(coord.x*81.68+sin(t*18.-clock*15.)*2.);
  vec3 c=mix(vec3(1.,.62,.14),vec3(1.,.11,.01),smoothstep(.03,.54,t));
  gl_FragColor=vec4(c,(.27+.56*strands)*pow(1.-t,1.45));
 }`
});
const flights = [];
const clouds = [];
const dustPlane = new T.PlaneGeometry(1,1);
function raiseDust(point){
 const material = new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{age:{value:0}},
  vertexShader:`
   varying vec2 local;
   void main(){
    local=uv*2.-1.;
    vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
    center.xy+=position.xy*length(modelMatrix[0].xyz);
    gl_Position=projectionMatrix*center;
   }`,
  fragmentShader:`
   varying vec2 local;
   uniform float age;
   void main(){
    float swirl=sin(local.x*13.+age*3.)*cos(local.y*9.-age*6.);
    float density=1.-smoothstep(.12,1.,length(local)+swirl*.09);
    vec3 ash=mix(vec3(1.,.65,.24),vec3(.38,.32,.31),smoothstep(0.,.27,age));
    gl_FragColor=vec4(ash+swirl*.05,density*.68*(1.-age));
   }`
 });
 const group = new T.Group();
 group.position.set(point.x,0,point.z);
 for(let i=0;i<16;i++){
  group.add(new T.Mesh(dustPlane,material));
 }
 clouds.push({group,material});
 scene.add(group);
}

function advanceDust(dt){
 for(let i=clouds.length-1;i>=0;i--){
  const {group,material} = clouds[i];
  material.uniforms.age.value += dt/2.7;
  const age = material.uniforms.age.value;
  if(age>=1){
   scene.remove(group);
   material.dispose();
   clouds.splice(i,1);
   continue;
  }
  const spread = 1-Math.exp(-age*5);
  for(const [index,puff] of group.children.entries()){
   const angle = index*2.4;
   const radius = spread*(10+index*1.35);
   puff.position.set(radius*Math.cos(angle),2+age*(13+index%5*4),radius*Math.sin(angle));
   puff.scale.setScalar(5+spread*(13+index%4*3));
  }
 }
}

function clearMeteors(){
 advanceDust(3);
 for(const flight of flights){
  scene.remove(flight.rock,flight.tail);
 }
 flights.length = 0;
 if(rift?.meteor){
  settleDamage();
 }
}

function throwMeteor(point){
 if(!point){
  return;
 }
 const distance = cam.position.distanceTo(point);
 const start = cam.position.clone().lerp(point,.38);
 const side = flights.length%2 ? 1 : -1;
 start.addScaledVector(new T.Vector3(.37*side,.24,0).applyQuaternion(cam.quaternion),distance*.38);
 const rock = new T.Mesh(stone,molten);
 const tail = new T.Mesh(streamGeometry,fire);
 rock.position.copy(start);
 tail.visible = false;
 scene.add(rock,tail);
 flights.push({start,point,rock,tail,time:0,distance});
}

function strike(point){
 excavate(point.x,point.z);
 raiseDust(point);
 const active = rift;
 if(!rift?.meteor){
  rift = {meteor:true,radius:44,falling:[],debris:[]};
 }
 Object.assign(rift,{x:point.x,z:point.z,time:0,impact:1,hit:false});
 burst(point.x,point.z,145,3);
 launchWave({...point,w:24,l:24});
 updateVortex(0);
 displayProps(false);
 saveDamage();
 if(active && !active.meteor){
  active.debris.push(...rift.debris.slice(0,900-active.debris.length));
  rift = active;
 }
}

const upAxis = new T.Vector3(0,1,0);
function advanceMeteors(dt){
 advanceDust(dt);
 fire.uniforms.clock.value += dt;
 for(let i=flights.length-1;i>=0;i--){
  const flight = flights[i];
  flight.time += dt;
  const {start,point,rock,tail,distance} = flight;
  const t = Math.min(1,flight.time/1.55);
  if(t===1){
   scene.remove(rock,tail);
   flights.splice(i,1);
   strike(point);
   continue;
  }
  const progress = .48*t+.52*t*t;
  const size = Math.max(3.6,distance*.023*(1-progress));
  rock.position.lerpVectors(start,point,progress);
  rock.position.y += distance*.075*progress*(1-progress);
  rock.rotation.x += dt*2.1;
  rock.rotation.y += dt*1.4;
  rock.scale.setScalar(size);
  const back = start.clone().sub(point);
  back.y -= distance*.075*(1-2*progress);
  back.normalize();
  tail.visible = true;
  tail.position.copy(rock.position).addScaledVector(back,size*.37);
  tail.quaternion.setFromUnitVectors(upAxis,back);
  tail.scale.set(size*1.13,size*8,size*1.13);
 }
}

let tap = null;
canvas.onpointerdown = event => {
 document.activeElement?.blur();
 if(heldPointer!==null){
  return;
 }
 canvas.setPointerCapture(event.pointerId);
 if(meteorTool && !game && event.button===0 && !event.shiftKey){
  throwMeteor(cityPoint(event.clientX,event.clientY));
  return;
 }
 if(vortexTool && !game && event.button===0 && !event.shiftKey){
  heldPointer = event.pointerId;
  if(rift?.meteor){
   settleDamage();
  }
  placeVortex(event.clientX,event.clientY);
  if(rift){
   updateVortex(0);
  }
  return;
 }
 drag = [event.clientX,event.clientY];
 tap = !game && event.button===0 && !event.shiftKey ? drag : null;
};
canvas.onlostpointercapture = canvas.onpointercancel = event => {
 if(heldPointer===event.pointerId){
  finishVortex();
 }
 tap = drag = null;
};
canvas.onpointerup = event => {
 if(heldPointer===event.pointerId){
  finishVortex();
  return;
 }
 if(tap && !game && Math.hypot(event.clientX-tap[0],event.clientY-tap[1])<5){
  pickJunction(event.clientX,event.clientY);
 }
 tap = drag = null;
};
canvas.onpointermove=e=>{
 if(heldPointer!==null){
  if(heldPointer===e.pointerId){
   placeVortex(e.clientX,e.clientY);
  }
  return;
 }
 if(game && drag){
  drag = [e.clientX,e.clientY];
  return;
 }
 if(!drag){
  return;
 }
 if(tap){
  if(Math.hypot(e.clientX-tap[0],e.clientY-tap[1])<5){
   return;
  }
  tap = null;
 }
 const dx = e.clientX-drag[0];
 const dy = e.clientY-drag[1];
 if(e.buttons & 2 || e.shiftKey){
  const scale = Math.max(10,cam.position.y)/innerHeight;
  moveCamera(-dx*scale,dy*scale,0);
 }else{
  yaw -= dx*.005;
  pitch = T.MathUtils.clamp(pitch+dy*.004,-1.45,1.45);
 }
 drag=[e.clientX,e.clientY];
};
function changeZoom(factor){
 if(game){
  return;
 }
 const baseDistance = [70,260,46,14][$('view').selectedIndex];
 zoom = T.MathUtils.clamp(zoom*factor,.35,1250/baseDistance);
}
canvas.onwheel=e=>changeZoom(Math.exp(e.deltaY*.001));
$('plus').onclick=()=>changeZoom(.8);$('minus').onclick=()=>changeZoom(1.25);
$('reset').onclick=()=>{$('view').selectedIndex=0;reset()};
$('view').onchange=reset;
$('density').oninput = () => {
 missingCars.clear();
 populate();
 for(const lane of lanes){
  for(const impact of impacts){
   addRoadClosure(lane,impact);
  }
  for(let i=lane.length-1;i>=0;i--){
   const car = lane[i];
   const x = car.axis ? car.s*car.dir : car.side;
   const z = car.axis ? car.side : car.s*car.dir;
   if(impacts.some(hit => Math.hypot(x-hit.x,z-hit.z)<26)){
    missingCars.add(car.id);
    lane.splice(i,1);
   }
  }
 }
 refreshFleet();
 saveDamage();
};
$('mode').onclick=()=>{night=!night;$('mode').style.color=night?'var(--lime)':''};
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
$('play').onclick=()=>{
 paused=!paused;$('status').textContent=paused?'Simulation paused':'Live simulation';
 $('symbol').setAttribute('d',paused?'M6 3 21 12 6 21Z':'M5 4h5v16H5zm9 0h5v16h-5z');
 $('play').ariaLabel=paused?'Play':'Pause';
};
window.onkeydown = event => {
 if(event.ctrlKey || event.altKey || event.metaKey || event.target.matches('input,select,textarea')){
  return;
 }
 if(event.code==='Escape'){
  setVortexTool(false);
 }
 if(game && event.code === 'KeyF' && !event.repeat){
  activateSurge();
  return;
 }
 if(game && event.code === 'KeyR' && !event.repeat){
  startRound();
  return;
 }
 if(game && event.code.startsWith('Arrow')){
  event.preventDefault();
 }
 if(event.code === 'Space' && event.target === document.body){
  event.preventDefault();
  if(!event.repeat){
   $(game ? 'freeze' : 'play').click();
  }
 }
 keys.add(event.code);
};
const rates=document.querySelectorAll('[data-rate]');
rates.forEach(btn=>btn.onclick=()=>{
 rate=+btn.dataset.rate;rates.forEach(b=>b.classList.toggle('on',b===btn));
 if(paused)$('play').click();
});
// --- Single-player Sinkhole ---
let game = null;
let rift = null;
let vortexTool = false;
let meteorTool = false;
let heldPointer = null;
let savedCity;
const cityMatrices = block.instances.instanceMatrix;
const originalCity = cityMatrices.array.slice();
// A flared shaft below the actual road cutout, with a raised luminous lip.
const shaftProfile = [
 [0,-2.65],[.26,-2.55],[.52,-1.45],[.78,-.62],[.91,-.18],
 [.97,-.035],[.99,0],[1.025,0],[1.065,-.023]
];
const sinkhole = new T.Mesh(
 new T.LatheGeometry(shaftProfile.map(([r,y]) => new T.Vector2(r,y)),128),
 new T.ShaderMaterial({
  uniforms,side:T.DoubleSide,
  vertexShader: `
   varying vec3 shaft;
   void main(){
    shaft=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader: `
   varying vec3 shaft;
   uniform float phaseTime,pulse,surge;
   void main(){
    float a=atan(shaft.z,shaft.x);
    float depth=-shaft.y;
    float r=length(shaft.xz);
    float t=phaseTime;
    float swirl=a*6.+depth*14.-t*3.;
    float ripple=sin(swirl+sin(3.*a+t)+sin(depth*28.-t*2.));
    float ribbon=pow(.5+.5*ripple,9.);
    float seams=pow(.5+.5*cos(54.*depth+2.*ripple+t*4.),14.);
    vec3 indigo=vec3(.13,.035,.33);
    vec3 ice=mix(vec3(.18,.86,1.),vec3(1.,.42,.13),step(.01,surge));
    vec3 light=mix(indigo,ice,.5+.5*sin(a*3.+depth*7.-t));
    vec3 color=vec3(.008,.005,.032);
    color+=(indigo*.72+light*(ribbon*.58+seams*.28))*exp(-depth*2.5);
    float arc=pow(.5+.5*sin(a*4.-t*4.),5.);
    float lip=exp(-abs(r-.992)*63.);
    color+=mix(ice,vec3(.86,1.,.62),arc)*lip*(1.75+pulse);
    color+=ice*exp(-abs(r-.98)*12.)*(.26+arc*.56+pulse*.35);
    gl_FragColor=vec4(color,1.);
   }`
 })
);
sinkhole.visible = false;
scene.add(sinkhole);
$('tilt').oninput = () => {
 $('tiltValue').textContent = $('tilt').value+'°';
};
const chips = batch(950,false,new T.IcosahedronGeometry(.5,0));
const sparks = batch(950,true,new T.PlaneGeometry());
// A small pool keeps simultaneous tower impacts bounded on dense blocks.
const shockGeometry = new T.PlaneGeometry(2,2);
const shockwaves = [];
function launchWave(tower){
 let wave = shockwaves.find(item => !item.visible);
 if(!wave && shockwaves.length<10){
  wave = new T.Mesh(shockGeometry,new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   uniforms:{age:{value:0},impact:{value:false}},
   vertexShader:`
    varying vec2 point;
    void main(){
     point=position.xy;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    varying vec2 point;
    uniform float age;
    uniform bool impact;
    void main(){
     float r=length(point);
     float a=atan(point.y,point.x);
     float streak=pow(abs(sin(a*31.+sin(a*19.)*3.)),8.);
     float front=.32+.64*(1.-pow(1.-age,2.));
     float delta=r-front;
     float trail=exp(-abs(delta)*13.);
     float rim=exp(-abs(delta)*160.);
     float echo=exp(-abs(delta+.085)*95.);
     float energy=rim+.34*echo+trail*(.3+streak*.82);
     vec3 color=mix(vec3(1.,.42,.12),vec3(.14,.8,1.),smoothstep(.05,.6,age));
     if(impact){
      color=mix(vec3(1.,.82,.46),vec3(.75,.4,.21),age);
     }
     gl_FragColor=vec4(color,energy*(1.-age)*(1.-smoothstep(.96,1.,r)));
    }`
  }));
  wave.rotation.x = -Math.PI/2;
  shockwaves.push(wave);
  scene.add(wave);
 }
 if(wave){
  wave.material.uniforms.impact.value = Boolean(rift?.meteor);
  wave.material.uniforms.age.value = 0;
  wave.visible = true;
  wave.position.set(tower.x,.65,tower.z);
  wave.scale.setScalar(Math.max(tower.w,tower.l)*1.55);
 }
}
function advanceWaves(dt){
 for(const wave of shockwaves){
  const age = wave.material.uniforms.age;
  if(wave.visible){
   age.value += dt/.95;
   wave.visible = age.value<1;
  }
 }
}
function burst(x,z,count,height=.7){
 rift.impact = Math.min(1,rift.impact+count*.018);
 for(let i=0;i<count && rift.debris.length<900;i++){
  const angle = Math.random()*Math.PI*2;
  const speed = rift.meteor ? 12+Math.random()*32 : 2+Math.random()*7;
  const size = count>10 ? .28+Math.random()*.9 : .08+Math.random()*.23;
  rift.debris.push({x,z,size,height,age:0,vx:Math.cos(angle)*speed,vz:Math.sin(angle)*speed,
   lift:rift.meteor ? 7+Math.random()*16 : 4+Math.random()*8,hot:i%3===0});
 }
}
function drawDebris(dt){
 chips.clear();
 sparks.clear();
 for(let i=rift.debris.length-1;i>=0;i--){
  const chip = rift.debris[i];
  chip.age += dt;
  const t = chip.age;
  const y = chip.height+chip.lift*t-15*t*t;
  if(y<0){
   rift.debris.splice(i,1);
   continue;
  }
  const pull = rift.meteor ? 0 : Math.min(1,t*t);
  const x = T.MathUtils.lerp(chip.x+chip.vx*t,rift.x,pull);
  const z = T.MathUtils.lerp(chip.z+chip.vz*t,rift.z,pull);
  const size = chip.size*Math.max(.01,1-pull);
  if(chip.hot){
   sparks(x,y,z,size*5,size*5,1,0xff9d46,5);
   chips(x,y,z,size,size*.6,size,0xffdf87,2,t*11);
  }else{
   chips(x,y,z,size,size*.65,size*1.6,0x8693b5,0,t*9);
  }
 }
 chips.sync();
 sparks.sync();
}
function captureCar(car,x,z){
 car.pivot = new T.Matrix4().makeTranslation(-x,-.72,-z);
 car.tumble = new T.Matrix4();
 car.age = 0;
 car.dx = x-rift.x;
 car.dz = z-rift.z;
 rift.falling.push(car);
 burst(x,z,7);
}
const fallingPose = new T.Object3D();
function tumbleCars(dt){
 for(let i=rift.falling.length-1;i>=0;i--){
  const car = rift.falling[i];
  car.age += dt;
  const t = car.age/.94;
  if(t>=1){
   rift.falling.splice(i,1);
   continue;
  }
  const spin = t*t*2.8;
  const inward = 1-t;
  const x = (car.dx*Math.cos(spin)-car.dz*Math.sin(spin))*inward;
  const z = (car.dx*Math.sin(spin)+car.dz*Math.cos(spin))*inward;
  const drop = rift.radius*1.38*t*t*t;
  fallingPose.position.set(rift.x+x,.72+Math.sin(t*Math.PI)*1.55-drop,rift.z+z);
  fallingPose.rotation.set(t*car.dir*4.6,spin,t*3.1);
  fallingPose.scale.setScalar(1-.98*t*t);
  fallingPose.updateMatrix();
  car.tumble.multiplyMatrices(fallingPose.matrix,car.pivot);
 }
}

function clearRift(){
 rift = null;
 sinkhole.visible = false;
 advanceWaves(1);
 rubble.clear();
 chips.clear();
 sparks.clear();
 uniforms.crater.value.set(0,0,0);
 uniforms.pulse.value = 0;
 uniforms.phaseTime.value = 0;
 uniforms.surge.value = 0;
 cityMatrices.array.set(originalCity);
 cityMatrices.needsUpdate = true;
 for(const tower of towers){
  tower.fall = 0;
  tower.columns = null;
  tower.collapsing = false;
 }
}
function restoreCity(){
 displayProps(true);
 clearRift();
 ({lanes,fleet,district,overrides} = savedCity);
 keys.clear();
 drag = null;
}
function startRound(){
 clearMeteors();
 terrain.visible = false;
 setVortexTool(false);
 if(!game){
  savedCity = {lanes,fleet,district,overrides};
 }
 restoreCity();
 closeJunction();
 district = {...district};
 overrides = new Map();
 for(const [key,signal] of savedCity.overrides){
  overrides.set(key,{...signal});
 }
 // Run a private copy of the traffic so retries start from the same positions.
 lanes = lanes.map(lane => lane.map(car => ({...car})));
 fleet = lanes.flat();
 game = {x:0,z:0,radius:5,score:0,cars:0,buildings:0,left:120,frozen:false,falling:[],debris:[],impact:0,time:0,chain:0,grace:0,charge:0,surge:0};
 rift = game;
 uniforms.playing.value = 1;
 sinkhole.visible = true;
 document.body.classList.add('playing');
 $('title').textContent = 'Rift Rush';
 $('gameToggle').textContent = 'Exit game';
 $('freeze').disabled = false;
 $('freeze').textContent = 'Pause';
 document.activeElement?.blur();
 showRound();
}
function exitRound(){
 restoreCity();
 game = savedCity = null;
 terrain.visible = true;
 applyDamage();
 uniforms.playing.value = 0;
 sinkhole.visible = false;
 document.body.classList.remove('playing');
 $('title').textContent = 'Traffic simulator';
 $('gameToggle').textContent = 'Play Rift Rush';
 $('count').textContent = fleet.length.toLocaleString();
}
function steer(dt){
 let x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
 let z = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
 if(drag){
  x = (drag[0]-innerWidth/2)/45;
  z = (drag[1]-innerHeight/2)/45;
 }
 const boost = game.surge>0 ? 1.45 : 1;
 const distance = dt*boost*(29+game.radius*.45)/Math.max(1,Math.hypot(x,z));
 game.x = T.MathUtils.clamp(game.x+x*distance,-310,310);
 game.z = T.MathUtils.clamp(game.z+z*distance,-310,310);
}
function activateSurge(){
 if(!game || !game.left || game.frozen || game.charge<100 || game.surge>0){
  return;
 }
 game.charge = 0;
 game.surge = 3;
 game.impact = 1;
 document.activeElement?.blur();
}
$('surge').onclick = activateSurge;
function multiplier(){
 return Math.min(5,1+Math.floor(game.chain/5));
}
// Scale new area gains only. Switching modes never resizes the current rift.
$('growth').onchange = () => $('growth').blur();
function grow(area){
 const gain = area * Number($('growth').value);
 game.radius = Math.min(38,Math.sqrt(game.radius**2+gain));
}
function award(points){
 game.chain++;
 game.grace = 2.5;
 game.score += points*multiplier();
 if(game.surge<=0){
  game.charge = Math.min(100,game.charge+(points>10 ? 25 : 10));
 }
}
function removeTraffic(reach=rift.radius){
 let removed = false;
 for(const lane of lanes){
  for(let i=lane.length-1;i>=0;i--){
   const car = lane[i];
   const x = car.axis ? car.s*car.dir : car.side;
   const z = car.axis ? car.side : car.s*car.dir;
   if((x-rift.x)**2+(z-rift.z)**2 < reach**2){
    if(rift.meteor){
     burst(x,z,7);
    }else{
     captureCar(car,x,z);
    }
    lane.splice(i,1);
    removed = true;
    if(!game){
     missingCars.add(car.id);
     continue;
    }
    game.cars++;
    grow(4);
    award(10);
   }
  }
 }
 if(removed && game){
  fleet = lanes.flat();
 }else if(removed){
  refreshFleet();
 }
}
// Only damaged towers become voxels. Each has 16 supports and up to six layers.
const gridSize = 4;
const maxLayers = 6;
const rubble = batch(towers.length*gridSize**2*maxLayers);
const voxelPose = new T.Object3D();
const fallSeconds = 1.26;

function splitTower(tower){
 // Match the camera's compressed skyline before switching to rigid blocks.
 const height = game ? 5+(tower.h-5)*.14 : tower.h;
 tower.layers = T.MathUtils.clamp(Math.ceil(height/3.5),2,maxLayers);
 tower.layerHeight = height/tower.layers;
 tower.columns = [];
 for(let row=0;row<gridSize;row++){
  for(let col=0;col<gridSize;col++){
   const x = tower.x+((col+.5)/gridSize-.5)*tower.w;
   const z = tower.z+((row+.5)/gridSize-.5)*tower.l;
   tower.columns.push({x,z,age:null,spin:Math.sin(13*x+7*z)});
  }
 }
 for(let i=tower.start;i<tower.end;i++){
  cityMatrices.array[i*16+13] = -tower.h-80;
 }
 cityMatrices.needsUpdate = true;
}

function releaseColumn(column){
 column.age = 0;
 column.impact = rift.meteor;
 column.dx = column.x-rift.x;
 column.dz = column.z-rift.z;
}

function damageTower(tower,radius){
 const distance = Math.hypot(rift.x-tower.x,rift.z-tower.z);
 const swallow = radius>=tower.required && distance<=radius*.78;
 const reach = radius*.72;
 const edgeX = Math.max(0,Math.abs(rift.x-tower.x)-tower.w*.375);
 const edgeZ = Math.max(0,Math.abs(rift.z-tower.z)-tower.l*.375);
 if(!swallow && (radius<6.5 || edgeX**2+edgeZ**2>reach**2)){
  return;
 }
 if(!tower.columns){
  splitTower(tower);
 }
 let lost = 0;
 for(const column of tower.columns){
  if(column.age===null && !swallow && Math.hypot(column.x-rift.x,column.z-rift.z)<=reach){
   releaseColumn(column);
   burst(column.x,column.z,6);
  }
  if(column.age!==null){
   lost++;
  }
 }
 if(!swallow && lost<tower.columns.length/2){
  return;
 }
 for(const column of tower.columns){
  if(column.age===null){
   releaseColumn(column);
  }
 }
 tower.collapsing = true;
 launchWave(tower);
 const roof = tower.layerHeight*tower.layers;
 for(const sign of [-1,1]){
  burst(tower.x+sign*tower.w*.38,tower.z,24,roof*.65);
  burst(tower.x,tower.z+sign*tower.l*.38,18,roof*.35);
 }
 if(game){
  game.buildings++;
  award(100+Math.round(tower.h));
  grow(14);
 }
}

function sinkTowers(dt){
 advanceWaves(dt);
 const radius = rift.radius;
 for(const tower of towers){
  if(tower.fall===1){
   continue;
  }
  if(!tower.collapsing && !rift.hit){
   damageTower(tower,radius);
  }
  if(!tower.columns){
   continue;
  }
  for(const column of tower.columns){
   if(column.age!==null){
    column.age += dt;
   }
  }
  if(tower.collapsing){
   const previous = tower.fall;
   tower.fall = Math.min(1,tower.fall+dt/fallSeconds);
   if(previous<.52 && tower.fall>=.52){
    burst(rift.x,rift.z,32,3);
   }
  }
 }
}

function drawVoxel(tower,column,layer){
 const fraction = layer/(tower.layers-1);
 const delay = .31*fraction+.12*Math.abs(column.spin);
 const t = Math.max(0,((column.age ?? 0)-delay)/(fallSeconds-delay));
 if(t>=1){
  return;
 }
 const y = (layer+.5)*tower.layerHeight;
 const lift = Math.sin(Math.PI*t);
 const spin = column.spin+fraction*.6;
 const angle = t*t*3.5+spin*lift*.68;
 const kick = Math.sin(Math.min(1,t*1.65)*Math.PI);
 const bearing = Math.atan2(column.z-tower.z,column.x-tower.x)+spin*.26;
 const spread = kick*(1.8+fraction*3+Math.abs(spin));
 const stretch = (1-t)*(1+.18*lift);
 const dx = column.dx || 0;
 const dz = column.dz || 0;
 const scale = (1-.98*t*t)*(1-.21*lift);
 voxelPose.position.set(column.x,y,column.z);
 if(t>0 && column.impact){
  voxelPose.position.set(
   column.x+column.dx*t*.42,
   y*(1-t*t)+kick*5-6*t*t,
   column.z+column.dz*t*.42
  );
 }else if(t>0){
  voxelPose.position.set(
   T.MathUtils.lerp(column.x-dx,rift.x,Math.min(1,t*4))+(dx*Math.cos(angle)-dz*Math.sin(angle))*stretch+Math.cos(bearing)*spread,
   y*(1-t*t)+kick*(3+spin*1.7+fraction*2)-rift.radius*1.35*t**3,
   T.MathUtils.lerp(column.z-dz,rift.z,Math.min(1,t*4))+(dz*Math.cos(angle)+dx*Math.sin(angle))*stretch+Math.sin(bearing)*spread
  );
 }
 voxelPose.rotation.set(t*spin*4,angle,t*(fraction-.55)*6);
 voxelPose.scale.set(tower.w/gridSize-.06,tower.layerHeight-.06,tower.l/gridSize-.06);
 voxelPose.scale.multiplyScalar(scale);
 voxelPose.updateMatrix();
 const mesh = rubble.instances;
 const index = mesh.count++;
 mesh.setMatrixAt(index,voxelPose.matrix);
 const heat = column.age===null ? 0 : Math.min(1,column.age*11)*(1-t);
 const color = tower.tint;
 mesh.geometry.attributes.style.setXYZW(index,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,21+heat);
}

function drawRubble(){
 rubble.clear();
 for(const tower of towers){
  if(!tower.columns || tower.fall===1){
   continue;
  }
  for(const column of tower.columns){
   if(column.age>=fallSeconds){
    continue;
   }
   for(let layer=0;layer<tower.layers;layer++){
    drawVoxel(tower,column,layer);
   }
  }
 }
 rubble.sync();
}

function displayRift(){
 sinkhole.position.set(rift.x,.49,rift.z);
 sinkhole.scale.setScalar(rift.radius);
 uniforms.crater.value.set(rift.x,rift.z,rift.radius);
 uniforms.phaseTime.value = rift.time;
 uniforms.pulse.value = rift.impact;
}
function showRound(){
 displayRift();
 uniforms.surge.value = game.surge;
 $('chain').textContent = multiplier()+'× CHAIN';
 $('surge').disabled = game.frozen || !game.left || game.charge<100 || game.surge>0;
 let label = 'Surge '+game.charge+'%';
 if(game.surge>0){
  label = 'Surge '+game.surge.toFixed(1)+'s';
 }else if(game.charge===100){
  label = 'F · SURGE';
 }
 $('surge').textContent = label;
 $('surge').style.backgroundImage = 'linear-gradient(90deg,#39cce545 '+game.charge+'%,transparent 0)';

 $('clock').textContent = Math.ceil(game.left)+' s';
 $('points').textContent = game.score+' pts';
 $('radius').textContent = game.radius.toFixed(1)+' m';
 $('eaten').textContent = game.cars+' cars · '+game.buildings+(game.buildings===1 ? ' tower' : ' towers');
 let hint = 'WASD, arrows or drag · Chain cars to grow and charge Surge';
 if(game.radius >= 6.5){
  hint = 'Shave blocks off the edges · Remove half the supports to collapse a tower';
 }
 if(game.radius >= 15){
  hint = 'Sweep through the center of a tower for an instant collapse';
 }
 if(game.chain>=5){
  hint = game.chain+' hits · Keep feeding the rift within '+game.grace.toFixed(1)+' s';
 }
 if(game.charge===100){
  hint = 'Surge ready · Press F to pull in traffic and accelerate';
 }
 if(game.frozen){
  hint = 'Round paused';
 }
 if(!game.left){
  hint = 'Time up!  '+game.score+' points · Press R to replay';
  $('freeze').disabled = true;
 }
 $('gameHint').textContent = hint;
}
function updateRound(dt){
 if(game.frozen || !game.left){
  return;
 }
 const seconds = Math.min(dt,game.left);
 game.left -= seconds;
 for(let remaining=seconds;remaining>0;remaining-=.05){
  const tick = Math.min(.05,remaining);
  steer(tick);
  step(tick);
  game.time += tick;
  game.surge = Math.max(0,game.surge-tick);
  game.grace = Math.max(0,game.grace-tick);
  if(!game.grace){
   game.chain = 0;
  }
  game.impact *= Math.exp(-tick*5);
  removeTraffic(game.radius+(game.surge>0 ? 12 : -.65));
  tumbleCars(tick);
  sinkTowers(tick);

 }
 drawRubble();
 drawDebris(seconds);
 showRound();
}
$('gameToggle').onclick = () => {
 if(game){
  exitRound();
 }else{
  startRound();
 }
};
$('restart').onclick = startRound;
$('freeze').onclick = () => {
 game.frozen = !game.frozen;
 $('freeze').textContent = game.frozen ? 'Resume' : 'Pause';
 document.activeElement?.blur();
 showRound();
};

populate();
loadDamage();
for(let i=0;i<150;i++){
 step(.08);
}
let last=performance.now();
function frame(now){
 const dt=Math.min(.15,(now-last)/1000);last=now;
 if(game){
  updateRound(dt);
 }else if(!paused){
  for(let t=dt*rate;t>0;t-=.05){
   step(Math.min(t,.05));
  }
 }
 uniforms.night.value+=(Number(night)-uniforms.night.value)*Math.min(1,dt*4);
 if(!game){
  travel(dt);
 }
 camera();
 advanceMeteors(dt);
 if(!game && rift){
  updateVortex(dt);
 }
 drawTraffic();
 renderer.render(scene,cam);
 requestAnimationFrame(frame);
}
frame(last);
