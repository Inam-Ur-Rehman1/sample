const {bundle}=require('@remotion/bundler');
const {openBrowser,selectComposition,renderStill}=require('@remotion/renderer');
(async()=>{
const serveUrl=await bundle({entryPoint:require('path').resolve('src/Water.tsx')});
const opts={browserExecutable:'/usr/bin/chromium',chromiumOptions:{gl:'swangle'}};
const browser=await openBrowser('chrome',opts);
try{
const config={timeoutInMilliseconds:125000,serveUrl,puppeteerInstance:browser,...opts};
const composition=await selectComposition({...config,id:'Water'});
const shots=process.argv.slice(2).map(Number);
await Promise.all([0,1].map(async()=>{while(shots.length){const sec=shots.shift(); await renderStill({...config,composition,frame:Math.round(sec*60),output:'../water/stills/'+String(Math.round(sec*60)).padStart(4,'0')+'.jpg',imageFormat:'jpeg',scale:.34});console.log(sec)}}));
}finally{await browser.close({silent:true})}
})()
