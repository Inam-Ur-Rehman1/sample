import React,{useLayoutEffect,useState} from 'react';
import {AbsoluteFill,Composition,registerRoot,useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {DoubleSide,Vector3} from 'three';
import {GlassRunner} from './GlassRunner';
import {staticFile,delayRender,continueRender} from 'remotion';
const fontReady=delayRender();const face=new FontFace('Anton','url('+staticFile('anton.woff2')+')');face.load().then(f=>{document.fonts.add(f);continueRender(fontReady)});
import {Glow,paint,sequence} from '../rnd/tooling-benchmark/stickman/NightMaterials';
import {runningStride} from '../rnd/tooling-benchmark/stickman/stride';
import {triumphCycle} from '../rnd/tooling-benchmark/stickman/triumph';
import {solve} from '../rnd/tooling-benchmark/stickman/rig';
import {B,Tube,Plane,Sign,Shadow,Bottle,loop,P,cyan,gold,clamp,ramp} from './Stage';
import {Brain,Lungs,Joint,Spine,Kidneys,Oval,Link,aqua,coral,bone} from './Anatomy';
import lines from './water/words.json';
const mint='#00edff',sun='#ffd464',sky='#8deaff';
const cuts=[0,1.43,3.5,5.42,7.3,9,10.95,13,15,17.5,19,20.8,22.56,24,25.8,27.24,29.1,31.9,33.74,35.2,38,39.94,41.6,44.1,46.5,48.7,51.2,52.7,54.2,55.68,57,58.77,60.6,62.48,64];
function Lens({eye,look}:{eye:P;look:P}){
 const cam=useThree(s=>s.camera);
 useLayoutEffect(()=>{cam.position.set(...eye);cam.lookAt(...look);cam.updateMatrixWorld()},[cam,eye,look]);return null
}
function Back({t,hot}:{t:number;hot:boolean}){
 const [map]=useState(()=>paint(512,1024,ctx=>{
 const g=ctx.createRadialGradient(245,510,36,240,511,536);
 g.addColorStop(0,'#15606b');g.addColorStop(.56,'#07303d');g.addColorStop(1,'#00131a');
 ctx.fillStyle=g;ctx.fillRect(0,0,512,1024);
 for(let y=0;y<1024;y+=22)for(let x=0;x<512;x+=22){ctx.fillStyle='#a5efef29';ctx.fillRect(x,y,1.5,1.5)}
 }));
 return <><mesh position={[0,1,-4]}><planeGeometry args={[7.9,12]}/><meshBasicMaterial map={map}/></mesh>
 <Glow at={[-.11,1,-1.5]} w={4} h={4} color={hot?'#ff6938':'#13abc1'} opacity={hot?.55:.22}/>
 {loop(23,i=><mesh key={i} position={[-1.7+(i*.3847)%3.5,-.6+(i*1.095+t*.116)%3.6,-.86-i%3*.3]}>
 <sphereGeometry args={[.008+i%4*.003,8,6]}/><meshBasicMaterial color="#a0f4ff" transparent opacity={.26}/></mesh>)}</>
}
function Plate({t}:{t:number}){
 return <group rotation-y={.22*Math.sin(t*1.6)}>
 <Tube p={[0,.826,0]} r={.257} h={.028} c="#e6e2ce"/>
 <mesh position={[0,.845,0]} rotation-x={Math.PI/2}><torusGeometry args={[.236,.013,12,56]}/><meshPhongMaterial color="white"/></mesh>
 {loop(3,i=><group key={i} rotation={[.14*i,.28*i-.5,.08*i]} position={[-.098+i*.024,.888+i*.044,.063-i*.061]}>
 {['#30784c','#b8db8b','#ff4c53'].map((c,k)=><mesh key={k} position-z={k*.001} rotation-x={Math.PI/2}><cylinderGeometry args={[.13-k*.01,.13-k*.01,.036+k*.003,40,1,false,Math.PI/2,Math.PI]}/><meshPhongMaterial color={c} side={DoubleSide}/></mesh>)}
 {loop(6,j=><Oval key={j} p={[.078*Math.cos(.3+j*.5),-.071*Math.sin(.3+j*.5),.027]} s={[.003,.006,.002]} c="#49242c"/>)}
 </group>)}
 {loop(6,i=><group key={i} position={[.104,.86+i*.014,.122-i*.037]} rotation={[.01,.14*i,.24]}>
 <Tube p={[0,0,0]} r={.066} h={.016} c="#338755"/>
 <Tube p={[0,.003,0]} r={.059} h={.014} c="#c8ea8d"/>
 {loop(6,j=><Oval key={j} p={[.03*Math.cos(j*1.05),.011,.03*Math.sin(j*1.05)]} s={[.005,.002,.007]} c="#e8f5c9"/>)}</group>)}
 {loop(5,i=><Oval key={i} p={[-.178+.051*i,.871,.119+Math.sin(i*.7)*.052]} s={[.022,.023,.022]} c="#3d4c87"/>)}
 </group>
}
function Lunch({t}:{t:number}){
 return <><Plane floor p={[0,.8,0]} s={[3,3]} c="#d5a372"/>
 <pointLight position={[.22,1.53,.22]} color="#ffe3ac" intensity={.61}/>
 <Plate t={t}/>
 <group position={[.33,.923,-.083]}>
 <mesh><cylinderGeometry args={[.079,.062,.236,48,1,true]}/><meshPhongMaterial color="#c2f6ff" transparent opacity={.24} side={DoubleSide} depthWrite={false}/></mesh>
 <Tube p={[0,-.03,0]} r={.064} h={.165} c="#49c4de"/>
 <mesh position-y={.118} rotation-x={Math.PI/2}><torusGeometry args={[.079,.0025,10,42]}/><meshBasicMaterial color="white"/></mesh></group>
 <Shadow p={[.33,.803,-.08]} w={.36} h={.27}/></>
}
function Track({t}:{t:number}){
 const z=3*t%1;
 return <><Plane floor p={[0,0,0]} s={[12,9]} c="#bb5943"/>
 {[-1,1].map(s=><group key={s}><B p={[s*.58,.006,0]} s={[.04,.008,9]} c="#ffedc3"/>
 {loop(8,i=><B key={i} p={[s*.46,.01,i-4+z]} s={[.065,.012,.19]} c={sun}/>)}</group>)}
 {loop(5,i=><B key={i} p={[0,.091+.185*i,-2.9-.22*i]} s={[8,.18,.22]} c={i%2?'#315166':'#234156'}/>)}
 <Glow at={[.98,2.08,-2]} color="#ffc488" w={2.9} h={2.9} opacity={.8}/>
 <pointLight position={[1.26,2.05,-1.5]} intensity={2.6} color={gold}/></>
}
function World({t}:{t:number}){
 const ix=cuts.findIndex(x=>x>t)-1, q=(t-cuts[ix])/(cuts[ix+1]-cuts[ix]);
 let eye:P=[0,1.1,3.29],look:P=[0,1,0],show=true,prop:React.ReactNode=null;
 const run=(t>=15&&t<25.8)||(t>=58.77&&t<60.6);
 const heat=t>=17.5&&t<20.8;
 const tired=ramp(t,35.22,39.56)-ramp(t,43.5,45.9);
 const pose=run?runningStride((t-15)*1.5).pose:triumphCycle(0).pose;
 const aim=(a:P,b:P)=>{eye=a;look=b};
 if(!run){
  pose.hip.y+=Math.sin(t*3)*.009-.115*tired;
  pose.headYaw=.16*Math.sin(1.87*t);pose.lean=.035+.47*tired;pose.headPitch=.06+.53*tired+.044*Math.cos(3*t);pose.blink=tired*.62+.35*Math.pow(Math.max(0,Math.cos(3.2*t)),94);
 }
 if(t<3.5||t>=62.48){
  const a=t>=62.48?0:t;
  pose.left.hand.set(.46,1.34,.1);pose.right.hand.set(-.46,1.34,.1);
  pose.headYaw=a<1.43?-.58:.58;pose.headPitch=-.13;
  aim([.11*Math.sin(t*2),1.38,2.78],[0,1.49,0]);
  prop=<>{[-1,1].map(j=><group key={j} position={[j*.45,1.65+.026*Math.sin(t*4+j),.09]} scale={(j===-1)===(a<1.43)?.55:.37}>
  {j<0?<Brain t={t}/>:<Lungs t={t}/>}</group>)}</>
 }else if(t<10.95||t>=25.8&&t<35.2){
  show=false;const brain=t<8,lung=t<10.95;
  const dist=brain?2.04:lung?2.16:t<29.1?1.68:2.41;
  aim([Math.sin(t*1.65)*.28,1.05+.12*q,dist-.23*q],[0,1,0]);
  prop=<group position-y={1}>{brain?<Brain t={t}/>:lung?<Lungs t={t}/>:t<29.1?<Joint t={t}/>:t<31.9?<Spine t={t}/>:<Kidneys t={t}/>}</group>
 }else if(t<15){
  aim([.4-.1*(t-10.95),1.05,3.66-.14*q],[0,1,0]);
  prop=<>{loop(10,i=><Tube key={i} p={[-.61,.32+i*.139,0]} r={.044} h={.102} c={i<6*ramp(t,10.95,12.94)?cyan:'#365876'} lit/>)}
  <Glow at={[0,.82,-.44]} color={aqua} w={2} h={2.4} opacity={.65}/></>
 }else if(run){
  aim([1.13*Math.sin(t*1.1),.94,3.57-.22*q],[0,1,0]);
  if(t>=17.5&&t<24){
   const head=solve(pose).head;
   aim([ix%2?.25:-.38,1.58,1.28-.16*q],[0,1.54,0]);
   prop=<group position={head}>{loop(12,j=>{
    const f=(t*.84+j*.177)%1,ev=t>20.81;
    const a=j*.54,r=.194+(ev?.27*f:0),s=.019*(ev?1-f:.91);
    return <Oval key={j} p={[r*Math.cos(a),.12+(ev?f*.34:-f*.23),r*Math.sin(a)]} s={[s,s*1.49,s]} c={sky}/>
   })}</group>
  }else if(t>=24&&t<26){
   const knee=solve(pose).sides[0].leg.joint;
   aim([1.28,.58,1.36],[0,.56,.03]);
   prop=<group position={knee}><Glow at={[0,0,0]} w={.53} h={.53} color={sun} opacity={.86}/></group>
  }
 }else if(t<44.1){
  const h=solve(pose).head;
  aim(ix%2?[1.41,1.16,2.61]:[.4,h.y,1.44],[0,ix%2?1:h.y-.13,h.z]);
  prop=<group position={h}>{loop(6,i=><Glow key={i} at={[Math.sin(i+t)*.27,Math.cos(i*3+t)*.14,.27]} color="#c9e0ea" w={.47} h={.27} opacity={.27*tired}/>)}</group>
 }else if(t<55.68){
  show=false;prop=<Lunch t={t}/>;
  aim([.11+.19*Math.sin(t*1.53),1.62,1.24-.24*q],[.08,.86,0]);
  if(t>51.2&&t<54.2)aim([.06,1.42,.56],[t<52.7?-.088:.103,.929,0]);
  if(t>54.2)aim([.45,1.19,.67],[.279,.925,-.055]);
 }else{
  const a=ramp(t,55.68,56.67)-ramp(t,57.85,58.68);
  pose.headPitch=.08-.3*a;
  pose.left.hand.set(.25-.19*a,1.11+.383*a,.33);
  prop=<Bottle p={pose.left.hand.toArray()} open level={t>58?.51:.86-.35*ramp(t,56.78,57.83)} angle={-a*1.45}/>;
  aim([.87-.39*q,1.46,1.78+.36*q],[.09,1.39,.063]);
 }
 return <><Lens eye={eye} look={look}/><color attach="background" args={['#0a2239']}/>
 <hemisphereLight args={['#e0f9ff','#85b3c1',1.71]}/><directionalLight position={[-2,4,3]} intensity={2.03} color="#fff4e6"/>
 <directionalLight position={[2,2,-3]} intensity={1.75} color={cyan}/><Back t={t} hot={heat}/>
 {run?<Track t={t}/>:show&&<><Tube p={[0,-.057,0]} r={.83} h={.105} c="#2c5d77"/><Tube p={[0,-.087,0]} r={.84} h={.018} c={mint} lit/></>}
 {show&&<><GlassRunner pose={pose} t={t}/><Shadow p={[0,.013,.078]} w={1.23} h={.66}/></>}
 {prop}</>
}
const labels=[
 ['BRAIN OR LUNGS?','MORE WATER BY WEIGHT'],
 ['THE BRAIN','ABOUT 73% WATER'],
 ['THE LUNGS','ABOUT 83% WATER'],
 ['WHOLE BODY','ROUGHLY 60% WATER'],
 ['ON THE MOVE','HEAT BUILDS'],
 ['SWEAT','SKIN SURFACE'],
 ['EVAPORATION','HEAT ESCAPES'],
 ['THE KNEE','IN MOTION'],
 ['JOINT FLUID','CUSHIONS + LUBRICATES'],
 ['SPINAL CORD','FLUID PROTECTION'],
 ['KIDNEYS','WASTE LEAVES IN URINE'],
 ['RUNNING LOW','HYDRATION'],
 ['LOW ENERGY','POSSIBLE EFFECT'],
 ['FOGGY THINKING','POSSIBLE EFFECT'],
 ['HIDDEN WATER','ON YOUR PLATE'],
 ['FOOD','ABOUT 20% OF DAILY FLUID'],
 ['FRUIT + VEG','WATER COUNTS TOO'],
 ['AT MEALS','KEEP WATER CLOSE'],
 ['BETWEEN MEALS','AND DURING EXERCISE'],
 ['ONE GLASS','MANY JOBS']
];
function Water(){
 const t=useCurrentFrame()/60;
 const i=lines.reduce((n,x,k)=>x.at<=t?k:n,0);
 const l=lines[i],w=l.words;
 const index=w.findIndex(a=>Number(a[2])>t);
 const j=index<0?w.length-1:index;
 const pg=Math.floor(j/3)*3;
 const cap=w.slice(pg,pg+3);
 const active=t<Number(w[w.length-1][2])+.28;
 const color=i===5||i>=11&&i<14?sun:mint;
 const pct=({1:73,2:83,3:60,15:20} as Record<number,number>)[i];
 const gauge=pct?Math.min(1,(t-l.at)*1.25)*pct/100:i===5?.84:i===6?1-.7*ramp(t,20.8,23.6):.94-.74*ramp(t,35.2,39);
 const label=labels[i];
 return <AbsoluteFill style={{fontFamily:'DejaVu Sans',fontWeight:700,color:'white',background:'#071a30'}}>
 <ThreeCanvas width={1080} height={1920} gl={{antialias:true}} camera={{fov:51,near:.035,far:40}}><World t={t}/></ThreeCanvas>
 <AbsoluteFill style={{background:'linear-gradient(#03132dce,transparent 31%,transparent 65%,#041125f5 94%)'}}/>
 <div style={{position:'absolute',left:80,top:128,width:920,textAlign:'center'}}>
 <div style={{fontSize:37,letterSpacing:4,color}}>{label[1]}</div>
 <div style={{fontFamily:'Anton',fontWeight:400,fontSize:Math.min(119,1550/label[0].length),letterSpacing:.4,marginTop:9,transform:'translateY('+18*(1-ramp(t,l.at,l.at+.22))+'px)',textShadow:'0 5px 17px #01182e'}}>{label[0]}</div>
 {(pct||[5,6,11,12].includes(i))&&<div style={{display:'flex',gap:6,width:526,height:19,margin:'28px auto'}}>{loop(20,n=><div key={n} style={{flex:1,borderRadius:4,background:'#28525d',overflow:'hidden'}}><div style={{height:19,width:clamp(20*gauge-n)*100+'%',background:color}}/></div>)}</div>}
 </div>
 {active&&<div style={{position:'absolute',top:1390,left:80,width:920,borderRadius:36,padding:'22px 0',border:'2px solid #94f8ff88',background:'linear-gradient(120deg,#285564aa,#021e29bb)',boxShadow:'0 0 38px #1dc9dd33',fontFamily:'Anton',fontWeight:400,textAlign:'center',fontSize:Math.min(78,1350/cap.map(a=>a[0]).join(' ').length),textTransform:'uppercase',letterSpacing:1,WebkitTextStroke:'3px #041629',paintOrder:'stroke fill',textShadow:'0 5px 11px #010817'}}>
 {cap.map((x,k)=><span key={k} style={{color:pg+k===j?color:'white'}}>{x[0]} </span>)}</div>}
 <div style={{position:'absolute',top:1570,left:143,width:763,height:5,background:'#ffffff34'}}><div style={{height:5,width:t/64*100+'%',background:color}}/></div>
 </AbsoluteFill>
}
registerRoot(()=> <Composition id="Water" component={Water} durationInFrames={3840} width={1080} height={1920} fps={60}/>)
