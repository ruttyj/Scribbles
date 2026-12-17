const fs=require('fs');
const read=file=>fs.readFileSync(file,'utf8');
const html=read('index.html').replace(/<script src="(three|city)\.js"><\/script>/g,(_,name)=>'<script>\n'+read(name+'.js').replace(/<\/script/gi,'<\\/script')+'\n</script>');
fs.writeFileSync('Astera.html',html+'\n<!-- Three.js license\n'+read('THREE-LICENSE.txt')+'-->');
