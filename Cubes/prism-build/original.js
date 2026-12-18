import * as T from 'three'
const renderer=new T.WebGLRenderer({antialias:true}),canvas=renderer.domElement
document.body.append(canvas)
const scene=new T.Scene(),cam=new T.PerspectiveCamera(45,1,.1,100),post=new T.Scene(),flat=new T.Camera()
const target=new T.WebGLRenderTarget(1,1,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,samples:0})
const clock={value:0},aspect={value:1}
post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 uniforms:{pic:{value:target.texture},aspect,time:clock},vertexShader:`
 varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 uniform sampler2D pic;uniform float aspect,time;varying vec2 v;
 vec3 blur(float l){
 vec2 s=exp2(l)*.43/vec2(textureSize(pic,0));
 return .25*(textureLod(pic,v+s,l).rgb+textureLod(pic,v-s,l).rgb+textureLod(pic,v+s*vec2(-1,1),l).rgb+textureLod(pic,v+s*vec2(1,-1),l).rgb);}
 void main(){
 vec2 p=(v-.5)*vec2(aspect,1.);
 vec3 c=texture2D(pic,v).rgb;
 c+=.16*blur(2.)+.16*blur(4.)+.13*blur(6.)+.09*blur(7.);
 c+=vec3(.001,.003,.009)+vec3(.004,.026,.05)*exp(-7.*dot(p,p));
 c=pow(1.-exp(-c*1.35),vec3(.56));
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.545)-.5)*.023;
 gl_FragColor=vec4(c,1.);}`
})))
const box=new T.BoxGeometry(),blocks=[]
let seed=938
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const vertexShader=`
varying vec2 v;varying vec3 n,e;
void main(){v=uv;vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-q.xyz;gl_Position=projectionMatrix*q;}`
const fragmentShader=`
varying vec2 v;varying vec3 n,e;
uniform vec3 tint;uniform float power,phase,time,hit;
void main(){
vec2 a=min(v,1.-v);
float d=min(a.x,a.y),w=max(fwidth(v.x),fwidth(v.y));
float edge=1.-smoothstep(.002,.005+w*.77,d);
float corner=exp(-length(a)*20.);
float fres=pow(1.-abs(dot(normalize(e),n)),3.);
float band=pow(max(0.,sin(v.x*7.+phase+e.x*.4+time*.18)),14.);
float glow=pow(1.-v.y,3.)+.12+.45*fres+.14*band+.25*exp(-d*19.);
float light=.7+.35*n.x-.42*n.y;
float glint=pow(max(0.,sin(phase+v.x*5.+v.y*4.+time*.48)),12.);
vec3 hue=mix(tint,vec3(1.),hit*.32);
vec3 c=hue*(power+hit*1.6)*glow*light;
c+=mix(hue,vec3(1.),.16+glint*.65)*(edge*(.09+power*.68+glint*.85)+corner*.75)*( .5+sqrt(power)+hit);
c+=vec3(.26,.45,.68)*(band*.022+fres*.035);
float front=gl_FrontFacing?1.:.28;
gl_FragColor=vec4(c*front,front*(.57+.3*edge+.13*fres));}`
function add(x,y,z,size,hue,power){
 const mat=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,transparent:true,premultipliedAlpha:true,depthWrite:false,uniforms:{tint:{value:new T.Color(hue)},power:{value:power},time:clock,phase:{value:rand()*20},hit:{value:0}}})
 const b=new T.Mesh(box,mat)
 b.userData={home:new T.Vector3(x,y,z),size,phase:rand()*6,hover:0,start:-100,spin:0,angle:0}
 b.scale.setScalar(size);scene.add(b);blocks.push(b)
}
const colors=[['#207eff','#52dbff','#098aff'],['#00fddb','#19ccff','#007aff'],['#5263fa','#a733ee','#ff326a'],['#ff2042','#ff5020','#ff1642'],['#ff6709','#ffac18','#ff3409']]
for(let k=0;k<7;k++)for(let j=-5;j<=5;j++)for(let i=-7;i<=7;i++){
 let x=i*1.22+(k%2)*.6,y=j*1.19,z=3.6-k*1.62
 let r=Math.hypot(x/8,y/6.2)
 if(r>1.02||rand()>.25+k*.055-r*.19||k===0&&r>.76)continue
 let row=Math.min(4,Math.max(0,Math.floor(2.5-y*.49+x*.14+rand()*.85-.42)))
 let hue=colors[row][Math.floor(rand()*3)]
 let power=(rand()<.24? .55+rand()*1.6:.014+rand()**3*.32)*Math.exp(-k*.38)
 add(x+rand()*.24,y+rand()*.28,z,.72+rand()*.44,hue,power)
}
add(-.48,1.73,5.35,1.36,'#00caff',3.1)
add(1.17,2.58,5,1.18,'#116aff',.46)
add(.22,.08,5,1.18,'#892cff',.09)
add(1.84,.66,5.6,1.21,'#ff1638',1.85)
add(-1.92,.23,5.25,1.19,'#00ffda',.44)
add(-1.3,-1.68,5.65,1.34,'#ff3304',2.6)
add(.45,-2.51,5.12,1.26,'#ff9d04',3.3)
add(2.88,-1.84,5.21,1.03,'#ff2805',.68)
const dust=new T.BufferGeometry(),positions=[],rgb=[]
for(let i=0;i<3200;i++){
 let y=rand()*20-10
 positions.push(rand()*36-18,y,rand()*22-16)
 let c=new T.Color(y>0?'#72daff':'#ff8440').multiplyScalar(rand()**5)
 rgb.push(...c.toArray())
}
dust.setAttribute('position',new T.Float32BufferAttribute(positions,3));dust.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
const stars=new T.Points(dust,new T.PointsMaterial({vertexColors:true,size:.035,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
scene.add(stars)
function resize(){
 const w=innerWidth,h=innerHeight,s=Math.min(devicePixelRatio,1.6,Math.sqrt(2600000/(w*h)))
 renderer.setSize(w,h);renderer.setPixelRatio(s);target.setSize(canvas.width,canvas.height)
 aspect.value=cam.aspect=w/h;cam.updateProjectionMatrix()
}
resize();window.onresize=resize
const ray=new T.Raycaster(),mouse=new T.Vector2(),aim=new T.Vector2()
let active=false,last=0
function point(e){active=true;mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)}
function pick(){ray.setFromCamera(mouse,cam);return ray.intersectObjects(blocks,false)[0]?.object}
canvas.onpointermove=point
canvas.onpointerleave=()=>{active=false;mouse.set(0,0)}
canvas.onpointerdown=e=>{
 point(e);const b=pick();if(!b)return
 for(const m of blocks){
 const u=m.userData,d=u.home.distanceTo(b.userData.home)
 if(d<6){u.start=clock.value+d*.079;u.strength=Math.exp(-d*.52)}
 }
 b.userData.spin+=Math.PI/2
}
renderer.setAnimationLoop(ms=>{
 const t=clock.value=ms*.001,dt=Math.min(.09,t-last);last=t
 aim.lerp(mouse,1-Math.exp(-dt*3))
 cam.position.set(aim.x*1.9+.55*Math.sin(t*.15),aim.y*1.2,15+Math.max(0,1-cam.aspect)*7)
 cam.lookAt(0,0,0);cam.updateMatrixWorld()
 const over=active&&pick();canvas.style.cursor=over?'pointer':'default'
 stars.rotation.z=t*.009
 for(const b of blocks){
 const u=b.userData,a=t-u.start
 const wave=a>0&&a<2?Math.sin(a*6)*Math.exp(-a*3)*u.strength:0
 u.hover+=((b===over?1:0)-u.hover)*(1-Math.exp(-dt*9))
 u.angle+=(u.spin-u.angle)*(1-Math.exp(-dt*5))
 b.position.copy(u.home);b.position.y+=.105*Math.sin(t*.63+u.phase)
 b.position.z+=u.hover*.42+wave*2.1
 b.rotation.set(.035*Math.cos(u.phase+t*.24)+wave*.7,.41+.09*Math.sin(u.phase+t*.19)+u.angle+.15*u.hover,.014*Math.sin(u.phase+t*.21))
 b.scale.setScalar(u.size*(1+u.hover*.105+wave*.35))
 b.material.uniforms.hit.value=.42*u.hover+Math.abs(wave)*2.
 }
 renderer.setRenderTarget(target);renderer.render(scene,cam);renderer.setRenderTarget(null);renderer.render(post,flat)
})


