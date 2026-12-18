const {chromium}=require('playwright-core');
(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage({viewport:{width:900,height:560}})
p.on('pageerror',console.log);p.on('console',m=>console.log(m.text().slice(0,500)))
await p.goto('file:///C:/Users/rutty/Downloads/Prism.html')
await p.waitForTimeout(800)
await p.screenshot({path:'view.png'})
await p.mouse.move(450,280)
await p.waitForTimeout(500)
console.log(await p.locator('canvas').evaluate(c=>c.style.cursor))
await p.mouse.click(450,280)
await p.screenshot({path:'click.png'})
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(600);await p.screenshot({path:'phone.png'})}finally{await browser.close()}
})()

