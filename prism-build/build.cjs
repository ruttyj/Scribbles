const fs=require('fs')
const js=require('esbuild').buildSync({entryPoints:['main.js'],bundle:true,minify:true,write:false}).outputFiles[0].text
fs.writeFileSync('../Prism.html','<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Prism</title><style>body{margin:0;background:#040919;overflow:hidden}canvas{display:block;touch-action:none}</style><body><script>'+js+'</script>')
fs.appendFileSync('../Prism.html','<!--'+fs.readFileSync('node_modules/three/LICENSE','utf8')+'-->')
