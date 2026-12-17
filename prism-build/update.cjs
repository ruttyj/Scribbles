const fs=require('fs')
let s=fs.readFileSync('original.js','utf8')
function swap(a,b,c){let i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<0)throw Error(a);s=s.slice(0,i)+c+s.slice(j)}
swap('const box','const dust=',`
const tex=new T.TextureLoader().load('data:image/jpeg;base64,${fs.readFileSync('../a84839a0035e6009bd5a39c2191bf283.jpg','base64')}')
const box=new T.BoxGeometry(),blocks=[]
let seed=342
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const mirror=target.clone()
mirror.texture.generateMipmaps=false;mirror.texture.minFilter=T.LinearFilter
const world=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 uniforms:{reflection:{value:mirror.texture},aspect,inv:{value:cam.projectionMatrixInverse},view:{value:cam.matrixWorld},time:clock},
 vertexShader:~varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}~,
 fragmentShader:~
 varying vec2 v;uniform sampler2D reflection;uniform float aspect,time;uniform mat4 inv,view;
 float hash(vec2 p){return fract(sin(dot(p,vec2(43.23,78.4)))*43277.5);}
 float noise(vec2 p){vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 i=floor(p);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){
 vec3 ray=mat3(view)*(inv*vec4(v*2.-1.,1.,1.)).xyz;
 vec2 p=vec2((v.x-.5)*aspect,v.y);
 vec2 q=p*6.+time*.012;
 float mist=noise(q)*.55+.25*noise(q*2.9)+.13*noise(q*6.)+.07*noise(q*15.);
 float h=ray.y/length(ray);
 float g=exp(-abs(h)*7.);
 vec3 sky=vec3(.002,.005,.015)+vec3(.055,.21,.39)*exp(-abs(h)*4.)*mist*mist*4.;
 sky+=mix(vec3(.22,.48,.83),vec3(1.,.52,.18),smoothstep(-.45,.38,p.x))*g*g*(.32+mist)*1.65;
 sky*=exp(-abs(p.x)*1.36);
 if(h<-.001){
 vec2 pt=view[3].xz-ray.xz*view[3].y/ray.y;
 vec2 st=pt*.66;
 vec2 f=min(fract(st),1.-fract(st))/max(fwidth(st),vec2(.0001));
 float line=1.-smoothstep(.1,1.15,min(f.x,f.y));
 float tile=hash(floor(st));
 vec2 uv=v+vec2(tile-.5,noise(st*4.)*.35+tile-.68)*.008;
 vec3 r=texture2D(reflection,uv).rgb;
 sky=sky*(.08+.56*g)+r*(.34+.49*tile)+line*(.06+tile*.27)*(sky+r+vec3(.17,.12,.1));
 sky=mix(sky,vec3(.48,.55,.65)*exp(-abs(p.x)*1.7),exp(h*110.));
 }
 gl_FragColor=vec4(sky,1.);}~,
 depthWrite:false,depthTest:false
}))
world.frustumCulled=false;world.renderOrder=-10;scene.add(world)
const vertexShader=~
varying vec2 v;varying vec3 n,e,local;
void main(){local=normal;v=uv;vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-q.xyz;gl_Position=projectionMatrix*q;}~
const fragmentShader=~
varying vec2 v;varying vec3 n,e,local;
uniform sampler2D pic;uniform vec4 leftFace,rightFace;uniform float phase,time,hit,level;
void main(){
vec2 a=min(v,1.-v);
float d=min(a.x,a.y);
vec2 px=a/max(fwidth(v),vec2(.0001));
float edge=1.-smoothstep(.12,1.28,min(px.x,px.y));
float corner=exp(-length(a)*21.);
float glint=pow(max(0.,cos(phase+v.x*6.+v.y*4.+time*.64)),16.);
vec4 crop=abs(local.x)>.5?rightFace:leftFace;
vec2 uv=v+.032*sin(phase+time*.42+e.xy*.6)+.045*normalize(e).xy;
uv=mix(.078+.844*uv,1.-uv,.12*exp(-d*34.));
vec2 coord=mix(crop.xy,crop.zw,uv)/vec2(736.,1308.);
vec3 photo=texture2D(pic,vec2(coord.x,1.-coord.y)).rgb;
vec3 hue=mix(vec3(1.,.095,.009),vec3(.11,.58,1.),smoothstep(2.,5.,level));
vec3 c=pow(photo,vec3(2.5))*1.24;
c*=1.+.13*sin(time*1.3+phase);
c+=hue*pow(max(0.,sin(uv.x*8.+phase+time*.28)),24.)*.069;
if(abs(local.y)>.5)c=c.bgr*.12+hue*.026;
c+=mix(hue,vec3(1.),.42)*(edge*(.38+glint*1.7)+corner*1.35+.085*exp(-d*39.));
c+=hit*(hue+.25)*(edge*2.+.22+pow(1.-v.y,2.));
gl_FragColor=vec4(c,.956);}~
const faces=[
 [[313,961,374,772],[381,952,467,774],[122,928,165,790],[174,943,222,778],[507,940,572,739],[427,756,494,722],[583,930,630,801],[639,929,689,800]],
 [[160,928,218,791],[381,955,466,778],[195,733,257,658],[476,660,531,574],[427,925,465,788],[538,653,574,568],[260,727,306,627],[315,724,367,635]],
 [[125,618,173,537],[181,613,219,528],[318,582,368,514],[378,583,430,517],[237,588,278,503],[480,531,529,467],[535,533,583,463],[259,730,304,630]],
 [[181,502,231,406],[238,473,280,395],[322,449,368,365],[380,454,466,392],[490,418,532,353],[540,410,581,353],[144,335,194,269],[203,341,282,272]],
 [[318,300,382,163],[394,295,476,171],[487,300,535,211],[542,302,589,211],[144,336,196,267],[203,341,283,273],[324,450,367,367],[382,451,463,394]]
]
function add(x,y,z,size,height,l,pair){
 const row=faces[l]
 const mat=new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,uniforms:{pic:{value:tex},level:{value:y},leftFace:{value:new T.Vector4(...row[pair])},rightFace:{value:new T.Vector4(...row[pair+1])},time:clock,phase:{value:rand()*20},hit:{value:0}}})
 const b=new T.Mesh(box,mat)
 b.userData={home:new T.Vector3(x,y,z),size:new T.Vector3(size,height,size),phase:rand()*6,hover:0,start:-100,spin:0,angle:0,base:l===0}
 scene.add(b);blocks.push(b)
}
for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
 let y=.018
 const count=5-Math.floor(Math.hypot(i,j)*.74+rand()*.75)
 for(let l=0;l<count;l++){
 let h=1.15+rand()*.51
 if(i===0&&j===0)h=1.65
 let pair=Math.floor(rand()*4)*2
 if(i===2&&j===2)pair=l===0?0:6
 if(l===count-1&&l>=2){pair=rand()<.55?2:4}
 add(i*1.36,y+h/2,j*1.36,1.21+rand()*.12,h,l===count-1&&l>=3?4:l,pair)
 y+=h+.07+rand()*.1
 }
}
add(0,9.72,0,1.94,2.14,4,0)
add(1.58,8.18,-.84,1.42,1.72,4,2)
add(-1.61,7.92,1.08,1.51,1.63,4,4)
add(2.18,6.83,2.05,1.57,1.62,3,2)
add(.6,6.25,3.21,1.25,1.38,3,0)
`.replaceAll('~',String.fromCharCode(96)))
s=s.replace('cam.position.set(aim.x*1.9+.55*Math.sin(t*.15),aim.y*1.2,15+Math.max(0,1-cam.aspect)*7)','const az=.75+aim.x*.28+.055*Math.sin(t*.22),dist=17.8*Math.max(1,.72/cam.aspect);cam.position.set(dist*Math.sin(az),2.06+aim.y*1.35,dist*Math.cos(az))').replace('cam.lookAt(0,0,0)','cam.lookAt(0,4.23,0)').replace('.105*Math.sin','(u.base?0:.048)*Math.sin').replace('b.position.z+=u.hover*.42+wave*2.1','b.position.addScaledVector(new T.Vector3(Math.sin(az),.26,Math.cos(az)),u.hover*.53+wave*2.6)').replace(/b.rotation.set.*\n.*b.scale.setScalar.*/,'b.rotation.set(wave*.48,u.angle+.16*u.hover,0);b.scale.copy(u.size).multiplyScalar(1+u.hover*.057+wave*.22)').replace('renderer.setRenderTarget(target);','world.visible=false;scene.scale.y=-1;renderer.setRenderTarget(mirror);renderer.render(scene,cam);scene.scale.y=1;world.visible=true;renderer.setRenderTarget(target);').replace('rand()*20-10','rand()*14').replace('y>0','y>4').replace('rand()*22-16','rand()*19-11')
fs.writeFileSync('main.js',s)
