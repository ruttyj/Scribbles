const fs=require('fs'),vm=require('vm');
const el={value:23,selectedIndex:0,style:{},setAttribute(){}};
const elements = {};
for(const match of fs.readFileSync('index.html','utf8').matchAll(/<input [^>]*id="(\w+)"[^>]*value="(\d+)"/g)){
 elements[match[1]] = {value:match[2]};
}
elements.density.value = 23;
elements.growth = {value:'1'};
elements.cycle = {value:'auto'};
function getElementById(id){
 return elements[id] ??= {...el};
}
const ctx={window:{localStorage:{setItem(key,value){this[key]=value},getItem(key){return this[key]}}},document:{getElementById,body:{prepend(){},classList:{add(){},remove(){}}},querySelectorAll:()=>[]},innerWidth:1200,innerHeight:700,devicePixelRatio:1,performance,requestAnimationFrame(){},console};
vm.runInNewContext(fs.readFileSync('three.js','utf8')+fs.readFileSync('city.js','utf8').replace('new T.WebGLRenderer({antialias:true,powerPreference:\'high-performance\'})','({domElement:{style:{},setPointerCapture(){}},setSize(){},setPixelRatio(){},render(){}})')+`
console.log(scene.children.map(m=>m.count),fleet.length);
for(let i=0;i<1500;i++){
 step(.05);
 for(const lane of lanes) for(let k=0;k<lane.length;k++){
 const c=lane[k];if(!(mod(lane[(k+1)%lane.length].s-c.s,L)>=6.49)) throw Error('overlap');
 }
}
function verify(condition,message){
 if(!condition){
  throw Error(message);
 }
}
verify(fleet.some(car=>car.v>.4),'traffic should move');
function advance(seconds){
 for(let tick=0;tick<seconds*20;tick++){
  step(.05);
 }
}
function setMode(mode){
 $('cycle').value = mode;
 $('rules').oninput();
}
setMode('0');
advance(25);
verify(district.stage==='green' && district.axis===0,'north hold');
setMode('1');
step(.05);
verify(district.stage==='amber','manual amber');
advance(2);
verify(district.stage==='red','clearance');
advance(4);
verify(district.stage==='green' && district.axis===1,'east hold');
$('view').selectedIndex = 1;
camera();
pickJunction(600,350);
verify(selection?.key===junctionKey(0,0) && highlight.visible,'center selection');
requestLight('0');
step(.05);
verify(signalAt(0,0).stage==='amber' && signalAt(1,0).stage==='green','local amber only');
advance(2);
verify(signalAt(0,0).stage==='red','local clearance');
advance(4);
verify(signalAt(0,0).axis===0 && signalAt(1,0).axis===1,'local green');
verify(upcomingSignal({axis:1,side:2,s:-16,dir:-1},.5)===signalAt(0,0),'west approach');
const wrappedKey = junctionKey(0,-4);
overrides.set(wrappedKey,{...district,mode:'stop'});
verify(upcomingSignal({axis:0,side:2,s:330,dir:1},24.5)===overrides.get(wrappedKey),'wrapped approach');
overrides.delete(wrappedKey);
const allLanes = lanes;
const stopped = {axis:1,side:2,dir:1,s:-15.501,pace:1,v:0};
const passing = {...stopped,side:S+2};
lanes = [[stopped],[passing]];
advance(1);
verify(stopped.s < -15.5 && passing.s > -15.5,'cars obey only their own junction');
lanes = allLanes;
requestLight('follow');
advance(7);
verify(!overrides.size,'restore district');
closeJunction();
const head = heads.find(h=>h.i===0 && h.j===0 && h.index===2);
const click = new T.Vector3(head.x,5.68,head.z).project(cam);
pickJunction((1+click.x)*600,(1-click.y)*350);
verify(selection.index===2 && selection.axis===1,'pick actual signal');
$('amberLight').onclick();
advance(3);
verify(signalAt(0,0).stage==='amber' && duration(signalAt(0,0))===Infinity,'hold amber');
$('redLight').onclick();
advance(1);
verify(signalAt(0,0).stage==='red','hold red');
$('head0').onclick();
$('greenLight').onclick();
advance(5);
verify(signalAt(0,0).stage==='green' && signalAt(0,0).axis===0,'paired green');
$('follow').onclick();
advance(7);
verify(!overrides.size,'release color hold');
const originalTraffic = fleet;
const event = {pointerId:17,button:0,clientX:600,clientY:350};
$('vortex').onclick();
canvas.onpointerdown(event);
updateVortex(.05);
verify(!game && rift && sinkhole.visible && heldPointer===17,'temporary vortex');
canvas.onpointermove({...event,clientX:660});
verify(rift.x>0,'drag vortex');
updateVortex(.1);
drawTraffic();
canvas.onpointerup(event);
verify(!rift && !sinkhole.visible && fleet.length<originalTraffic.length,'cars stay removed on release');
verify(lanes.flat().length===fleet.length,'traffic lanes match surviving cars');
canvas.onpointerdown(event);
canvas.onpointercancel(event);
verify(!rift && heldPointer===null,'cancel vortex');
$('meteor').onclick();
canvas.onpointerdown(event);
verify(flights.length===1 && !vortexTool,'aim meteorite');
advanceMeteors(.5);
throwMeteor(new T.Vector3(25,0,-25));
verify(flights.length===2,'independent throws');
advanceMeteors(1.1);
verify(flights.length===1 && impacts.length===1,'first impact');
advanceMeteors(.5);
verify(!flights.length && rift.meteor && impacts.length===2,'both meteorites landed');
verify(distances[359*768+409]<10 && lanes.some(lane => lane.stops),'excavation and closures');
updateVortex(.05);
updateVortex(1.3);
verify(!rift && damage.length && props.some(prop => prop.missing),'impact damage');
const surviving = fleet.length;
const damaged = damage.length;
clearRift();
missingCars.clear();
loadDamage();
verify(impacts.length===2 && tiles.size,'reload terrain');
verify(fleet.length===surviving && towers.filter(t => t.columns).length===damaged,'reload damage');
startRound();
verify(!towers.some(t => t.columns),'clean round');
exitRound();
verify(towers.filter(t => t.columns).length===damaged && fleet.length===surviving,'preserve sandbox');
$('restore').onclick();
verify(!tiles.size && !impacts.length,'restore terrain');
changeZoom(100);
verify(zoom>4,'wide zoom');
reset();
verify(!props.some(prop => prop.missing) && !towers.some(t => t.columns) && fleet.length===originalTraffic.length,'restore city');
$('view').selectedIndex = 0;
setMode('stop');
advance(60);
verify(district.stage==='red' && fleet.every(car=>car.v===0),'all stop');
$('limit').value=15;
setMode('auto');
advance(3);
verify(fleet.some(car=>car.v>0) && fleet.every(car=>car.v<=15/3.6),'speed cap');
paused=true;
keys.add('KeyW');
travel(.1);
verify(offset.z<0,'paused camera');
reset();
verify(offset.length()===0,'reset');
const previousFleet = fleet;
for(const rate of [.5,1,2,5]){
 $('growth').value = String(rate);
 startRound();
 grow(4);
 verify(Math.abs(game.radius**2-25-rate*4)<.00001,'growth rate');
 grow(5000);
 verify(game.radius===38,'growth cap');
}
$('growth').value = '1';
const previousPhase = district.elapsed;
startRound();
keys.add('KeyD');
updateRound(.1);
verify(game.x>0,'game movement');
keys.clear();
const victim = fleet[0];
game.x = victim.side;
game.z = victim.s*victim.dir;
updateRound(.05);
verify(!fleet.includes(victim) && game.score>0 && game.radius>5,'car consumption');
verify(game.falling.includes(victim),'animated vehicle capture');
camera();
verify(cam.position.z>game.z+10,'angled camera');
const previousPose = victim.tumble.clone();
updateRound(.1);
drawTraffic();
verify(!victim.tumble.equals(previousPose),'vehicle rotation and descent');
for(let i=0;i<10;i++){
 award(10);
}
verify(multiplier()>=3 && game.charge===100,'chain bonus and charge');
activateSurge();
verify(game.charge===0 && game.surge===3,'surge');
tumbleCars(1);
verify(!game.falling.length,'finished car fall');
const building = towers[0];
game.x = building.x;
game.z = building.z;
game.radius = 5;
sinkTowers(.05);
verify(!building.fall,'size requirement');
game.radius = 6.6;
game.x += building.w*.375;
game.z += building.l*.375;
sinkTowers(.3);
drawRubble();
verify(building.columns && !building.fall && !game.buildings,'partial damage');
const initialBlocks = rubble.instances.count;
verify(initialBlocks===16*building.layers,'voxel count');
sinkTowers(1.1);
drawRubble();
verify(rubble.instances.count>0 && rubble.instances.count<initialBlocks,'persistent damage');
game.x = building.x;
game.z = building.z;
game.radius = 20;
sinkTowers(.6);
verify(shockwaves.some(wave=>wave.visible),'collapse shockwave');
const matrixY = building.start*16+13;
verify(building.fall>0 && building.fall<1 && cityMatrices.array[matrixY]!==originalCity[matrixY],'tower animation');
drawRubble();
verify(rubble.instances.count>0 && game.buildings===1,"tower breaking");
sinkTowers(.7);
verify(building.fall===1 && cityMatrices.array[matrixY]<0,'tower sinking');
camera();
drawTraffic();
startRound();
verify(shockwaves.every(wave=>!wave.visible),'reset shockwaves');
verify(!building.columns && !rubble.instances.count,'restore voxel damage');
verify(!game.debris.length && !game.falling.length && !game.charge,'clear effects');
verify(game.score===0 && game.left===120 && fleet.length===previousFleet.length,'restart');
verify(cityMatrices.array[matrixY]===originalCity[matrixY],'tower reset');
$('freeze').onclick();
updateRound(.1);
verify(game.left===120,'pause');
$('freeze').onclick();
game.left=.02;
updateRound(.05);
verify(game.left===0 && $('freeze').disabled,'time up');
exitRound();
verify(!game && fleet===previousFleet && district.elapsed===previousPhase && !sinkhole.visible,'restore simulation');
console.log('Traffic, camera and single-player checks passed');
`,ctx)
