import React,{useLayoutEffect} from 'react';
import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import {AbsoluteFill,Composition,registerRoot,useCurrentFrame} from 'remotion';
import {Vector3,DoubleSide} from 'three';
import {NightActor} from '../rnd/tooling-benchmark/stickman/NightActor';
import {Glow} from '../rnd/tooling-benchmark/stickman/NightMaterials';
import {triumphCycle} from '../rnd/tooling-benchmark/stickman/triumph';
import {pushPull} from '../rnd/tooling-benchmark/stickman/pushPull';
import {collapseReset} from '../rnd/tooling-benchmark/stickman/reset';
import {stairClimb} from '../rnd/tooling-benchmark/stickman/climb';
import {solve} from '../rnd/tooling-benchmark/stickman/rig';
import {B,Tube,Sign,Plane,Shadow,Table,Window,City,Rain,Bottle,P,steel,red,cyan,gold,ramp,clamp,loop} from './Stage';
import {Lift,Tap,Catch,Diary,Door,Stairs} from './Props';
import cues from './words.json';
const v=(...p:P)=>new Vector3(...p);
const cut=[0,1.38,2.62,5,6.52,7.6,8.95,10.45,12.94,14.26,16,18,20.43,21.74,23.54,25.7,28,30.93,33.78,36,38.74,42,44.65,47,49.3,51.5,52.89,54,55.52,57.33,59.18,61.95,63.24,64];
function Lens({eye,aim}:{eye:P;aim:P}){
 const c=useThree(s=>s.camera);
 useLayoutEffect(()=>{c.position.set(...eye);c.lookAt(...aim);c.updateMatrixWorld()},[c,eye,aim]);return null
}
function Flare({t,p}:{t:number;p:Vector3}){
 const lit=t>=55.53;
 return <group position={p}>
 <Tube p={[0,.062,0]} r={.028} h={.306} c="#d8471d"/>
 <Tube p={[0,.15,0]} r={.03} h={.064} c="#ece9cf"/>
 <Tube p={[0,.224,0]} r={.028} h={.041} c={lit?'#fff9cc':'#272732'} lit={lit}/>
 {lit&&<>
 <pointLight position={[0,.34,.03]} intensity={1.6+.32*Math.sin(31*t)} color="#ff8522"/>
 <Glow at={[0,.28,0]} w={2} h={2} opacity={.86} color="#ff6719"/>
 <Glow at={[0,.255,.04]} w={.46} h={.58} opacity={1} color="#fff4c6"/>
 {loop(24,i=>{
 const a=(t-55.53+i*.139)%.51;
 return <mesh key={i} position={[Math.sin(i*3.64)*a*.54+.12*a,.246+a*(1.4+i%4*.39)-4.905*a*a,a*Math.cos(i)*.38]}>
 <sphereGeometry args={[.008,5,4]}/><meshBasicMaterial color="#ffeb92"/></mesh>})}
 </>}
 </group>
}
function Roof({t}:{t:number}){
 const x=-3+3*ramp(t,56,59.45),s=ramp(t,57.1,59.43);
 return <>
 <City t={t} roof/><Rain t={t} z={.6}/><Rain t={t+.62} z={1.2}/>
 <Plane p={[0,0,0]} s={[18,12]} c="#344b5c" floor/>
 <B p={[0,.171,-2.31]} s={[9,.342,.36]} c="#44505d"/>
 {loop(8,i=><Tube key={i} p={[i-3.5,.677,-2.31]} r={.023} h={.88}/>)}
 <Tube p={[0,1.1,-2.31]} r={.026} h={9} rot={[0,0,Math.PI/2]}/>
 <B p={[-1.73,.59,-1.64]} s={[1,1.16,.76]} c="#344754"/>
 {loop(12,i=><B key={i} p={[-1.73,.11+i*.081,-1.24]} s={[.86,.039,.042]} c="#101b23"/>)}
 <group position={[x,0,0]}>
 <mesh position={[0,2.8,0]} rotation-z={-.14}><cylinderGeometry args={[.31,1.39,5.66,48,1,true]}/><meshBasicMaterial color="#ffdda0" transparent opacity={s*.19} side={DoubleSide} depthWrite={false}/></mesh>
 <mesh position={[0,.009,0]} rotation-x={-Math.PI/2}><circleGeometry args={[1.39,64]}/><meshBasicMaterial color="#ffcd70" transparent opacity={s*.43}/></mesh>
 <pointLight position={[0,2.82,.66]} intensity={s*14} color="#ffdb85"/>
 <Glow at={[0,2.74,-1.7]} w={5} h={7} color="#ffd48c" opacity={s*.74}/>
 </group></>
}
function Scene({t}:{t:number}){
 const i=cut.findIndex(a=>a>t)-1,q=clamp((t-cut[i])/(cut[i+1]-cut[i]));
 let eye:P=[.35,1.3,3.39],aim:P=[0,1.08,0],actor=true,origin:P=[0,0,0],yaw=0;
 const rest=triumphCycle(0).pose;
 rest.hip.y+=.008*Math.sin(t*3);rest.headYaw=.23*Math.sin(t*2);rest.headPitch=.12+.06*Math.cos(t*3);rest.blink=Math.pow(Math.max(0,Math.cos(t*2.85)),100);
 let pose=rest,stage:React.ReactNode=null,held:React.ReactNode=null,extra:React.ReactNode=null;
 const camera=(e:P,a:P)=>{eye=e;aim=a};
 if(t<5||t>=63.24){
  const a=t>=63.24?0:t;
  stage=<Window t={t}/>;
  pose.headYaw=-.65+.76*ramp(a,.77,1.67);pose.headPitch=.02+.25*ramp(a,1.66,2.6);
  extra=<><Table z={.73}/>{[-.21,0,.21].map(x=><Bottle key={x} p={[x,.977,.73]}/>)}</>;
  if(a<1.38)camera([-.71+.59*ramp(a,0,1.38),1.6,3.58-1.63*ramp(a,0,1.38)],[0,1.48,0]);
  else if(a<2.62)camera([.51-q*.31,1.68,1.05],[0,1.62,0]);
  else camera([-.34+.6*q,1.12,2.27-.23*q],[0,1.09,.68]);
 }else if(t<7.6){
  stage=<Lift t={t}/>;yaw=Math.PI;origin=[.48,0,.108];
  pose.left.hand.set(.13,1.17,.22+.28*(ramp(t,5,5.6)-ramp(t,6.08,6.68)));
  if(i===3)camera([1.85,1.49,2.78-q*.51],[.24,1.24,-.27]);
  else {actor=false;camera([.51,1.29,.16-q*.18],[.35,1.28,-.46])}
 }else if(t<10.45){
  actor=false;stage=<Tap t={t}/>;camera([i===5?.37:-.13,1.11+.1*q,i===5?.94-q*.24:.51],[0,1.01,.026]);
 }else if(t<16){
  stage=<Window t={t}/>; const a=ramp(t,10.5,11.42)-ramp(t,12.04,12.99);
  pose.headPitch=.22-.52*a;
  pose.left.hand.set(.31-.24*a,1.01+.486*a,.32+.022*a);
  held=<Bottle open p={pose.left.hand.toArray()} level={.99-.5*ramp(t,11.4,12.1)} angle={-1.49*a}/>;
  if(i===7)camera([1.22-.35*q,1.55,1.48],[.08,1.41,0]);
  else if(i===8)camera([.5,1.02,.98],[.3,1.01,.31]);
  else {extra=<><Table z={.81}/><Bottle p={[-.17,.976,.81]} level={.02}/><Bottle p={[.12,.976,.81]}/></>;camera([-.4+.46*q,1.44,2.62],[0,1.14,.66])}
 }else if(t<23.54){
  stage=t<18?<Window t={t}/>:<Catch t={t}/>;
  if(t<18){pose.headPitch=-.26*q;camera([-.8+.3*q,1.39,1.53],[0,1.57,0])}
  else if(t<20.43){
   origin=[0,0,.205];yaw=Math.PI;
   pose.hip.y=.605;pose.lean=.95;
   for(const [j,arm] of [pose.left,pose.right].entries())arm.hand.set(j?-.332:.332,.708,.413+.32*ramp(t,18,19.7));
   camera([2.45,1.39,.29-q*.55],[0,.79,-.28])
  }else{actor=false;camera(i===12?[.29,1.22,.52-q*.18]:[-.12,.44,.43-.2*q],[0,i===12?.66:.37,-.63])}
 }else if(t<25.7){actor=false;stage=<Diary t={t}/>;camera([-.22+.46*q,1.37,1.99-q*.14],[0,1.49,-.29])
 }else if(t<28){
  const move=pushPull(.49*q);pose=move.pose;origin=[0,0,.05];yaw=Math.PI;
  stage=<><Door t={t}/><Table z={.05-move.barZ-.265} y={1.125}/></>;
  camera([3.68-.6*q,1.56,.53],[0,1,-.37])
 }else if(t<42){
  stage=<><Door t={t}/>{(t<31||t>33.78&&t<36||t>=38.74)&&<Table z={-.925} y={1.125}/>}</>;
  if(t<30.93){
   pose.left.hand.set(.236,1.18,.37);
   const flash=t<29.45||Math.sin(36*t)>.08;
   held=<group position={pose.left.hand}>
   <Tube p={[0,0,.04]} h={.25} r={.042} rot={[Math.PI/2,0,0]} c="#32353c"/>
   <Tube p={[0,0,.186]} h={.078} r={.067} rot={[Math.PI/2,0,0]} c="#657482"/>
   {flash&&<><Glow at={[0,0,.234]} color={gold} w={.78} h={.76}/><pointLight position={[0,.15,.38]} color={gold} intensity={.69}/></>}
   </group>;camera([.52-q*.29,1.25,1.79],[.13,1.32,.21])
  }else if(t<33.78){actor=false;camera([-.44+.56*q,.054,-.13-q*.28],[0,.11,-1.2])}
  else if(t>=36&&t<38.74){actor=false;camera([.64-q*.21,1.16,-.32-.26*q],[.237,1.02,-1.23])}
  else{
   pose=collapseReset(t<36?.415*q:.42+.069*q).pose;
   const head=solve(pose).head;
   camera(t<36?[1.32,1.36-.77*q,2.31]:[.54-.33*q,.45,1.69-q*.22],[0,head.y-.068,head.z])
  }
 }else if(t<49.3){
  stage=<Window t={t}/>;
  pose.headPitch=.19-.53*ramp(t,44.73,45.71);pose.headYaw=.42*Math.sin(t*1.7);
  const a=ramp(t,47.44,48.65);
  pose.left.hand.set(.25,1.02+.28*a,.36);
  if(t<47)held=<Bottle open p={pose.left.hand.toArray()} level={.1}/>;
  else held=<Flare t={t} p={pose.left.hand}/>;
  camera(i===21?[.55,1.2,1.94-q*.15]:i===22?[-.66+.4*q,1.27,1.46]:[.56,1.34,1.29+q*.56],[.13,i===21?1.29:i===22?1.6:1.27,.19])
 }else if(t<54){
  stage=<Stairs t={t}/>;pose=stairClimb((t-49.3)*2.65,{effort:.66}).pose;
  const {y,z}=pose.hip;
  held=<Flare t={t} p={pose.left.hand}/>;
  camera(i===24?[3.69,y+.51,z-.64]:i===25?[2.34,y-.37,z+.59]:[.54,y+.31,z-2.03],[0,y+(i===25?-.41:.13),z+.18])
 }else{
  stage=<Roof t={t}/>;
  pose=triumphCycle(.38*ramp(t,54.34,55.83)+.18*ramp(t,59,60.47)).pose;
  pose.headPitch=-.21+.06*Math.cos(4*t);pose.headYaw=.29*Math.sin(2*t);
  held=<Flare t={t} p={pose.left.hand}/>;
  camera(i===27?[1.3-q,.73,3.82-q]:i===28?[.89,1.97,1.67+q*.44]:i===29?[-.38,1.22,2.64+.6*q]:i===30?[.4-.8*q,1.18+.67*q,3.87+q*1.56]:[-.34,1.59,2.43-q*.76],[.13,i===28?1.85:i===31?1.61:1.23,0])
 }
 return <>
 <Lens eye={eye} aim={aim}/>
 <color attach="background" args={['#132636']}/>
 <hemisphereLight args={['#baddff','#72524e',t>31&&t<42?.65:1.34]}/>
 <directionalLight position={[-2,4,3]} intensity={1.36} color="#b7d9ff"/>
 <directionalLight position={[2,2,-3]} intensity={1.7} color={t>54?gold:'#83ccff'}/>
 {stage}{extra}
 {actor&&<group position={origin} rotation-y={yaw}>
 <NightActor pose={pose} seconds={t} role="hero" look="contrast" hands="fist"/>
 {held}
 {t<49.3||t>=54?<><Shadow p={[0,.003,.04]} w={1.1} h={.66}/>{[pose.left,pose.right].map(({ankle:a},j)=><Shadow key={j} p={[a.x,.005,a.z+.05]} w={.34} h={.47}/>)}</>:null}
 </group>}
 </>
}
function Story(){
 const f=useCurrentFrame(),t=f/60;
 const day=t<13?1:t<16?3:t<18?4:t<23.54?5:t<28?7:t<31?9:t<39?10:t<41?11:t<42?12:t<54?13:t<63.24?14:1;
 const pct=t>=63.24?100:t<1?Math.round(100*(1-ramp(t,.32,.78))):t<5?0:t<13?100-Math.round(17*ramp(t,11.28,12.05)):t<16?60:t<23?36+Math.round(57*ramp(t,20,23)):t<28?78:t<34?5:t<42?0:10;
 const label=t>=63.24?"GRID":t<5?'GRID':t>=28&&t<42?'LIGHT':'WATER';
 const col=label==='LIGHT'||pct<20?red:cyan;
 const line=[...cues].reverse().find(x=>x.at<=t);
 const words=line?.words||[];
 let j=words.findIndex(w=>Number(w[2])>t);
 if(j===-1&&t<Number(words[words.length-1]?.[2])+.18)j=words.length-1;
 const group=Math.floor(j/3)*3;
 const cap=words.slice(group,group+3);
 const survived=t>59.5&&t<63.24;
 return <AbsoluteFill style={{background:'#071124',color:'#fff',fontFamily:'DejaVu Sans',fontWeight:700}}>
 <ThreeCanvas width={1080} height={1920} gl={{antialias:true}} camera={{fov:51,near:.03,far:45}}><Scene t={t}/></ThreeCanvas>
 <AbsoluteFill style={{background:'linear-gradient(#020912ef, #030b1488 16%, transparent 31%, transparent 67%, #020a18cf 88%,#020914fa)'}}/>
 <div style={{position:'absolute',left:87,top:149,width:857,display:'flex',alignItems:'center',justifyContent:'space-between',textShadow:'0 3px 9px #020811'}}>
 <div><div style={{fontSize:33,letterSpacing:6,color:survived?gold:cyan}}>{day===14?'ROOFTOP':t>49.3&&t<54?'STAIRWELL':'FLOOR 30'}</div>
 <div style={{fontSize:76,letterSpacing:-3}}>DAY {day}<span style={{fontSize:41,color:'#b9cbdc'}}> / 14</span></div></div>
 <div style={{width:337,background:'#041020dc',borderRadius:18,padding:'19px 25px',fontSize:37,letterSpacing:1}}>
 {survived?<span style={{color:gold}}>✓ SURVIVED</span>:day===14?<span style={{color:gold}}>{t<55.53?'LAST FLARE':'SIGNAL • ON'}</span>:<><div style={{display:'flex',justifyContent:'space-between'}}>{t>=2.62&&t<5?'WATER':label}<span style={{color:t>=2.62&&t<5?cyan:col}}>{t>=2.62&&t<5?'× 3':pct+'%'}</span></div>
 <div style={{height:12,marginTop:13,background:'#4a5665'}}><div style={{height:12,width:(t>=2.62&&t<5?100:pct)+'%',background:t>=2.62&&t<5?cyan:col}}/></div></>}
 </div></div>
 {j>=0&&<div style={{position:'absolute',top:1402,left:58,width:919,textAlign:'center',fontSize:Math.min(78,1390/cap.map(w=>w[0]).join(' ').length),textTransform:'uppercase',letterSpacing:-1.6,WebkitTextStroke:'9px #041121',paintOrder:'stroke fill',textShadow:'0 6px 8px #010312'}}>
 {cap.map((w,k)=><span key={k} style={{color:j===k+group?t>54?gold:cyan:'white'}}>{w[0]} </span>)}</div>}
 <AbsoluteFill style={{background:'#031020',opacity:.89*(ramp(t,62.93,63.24)-ramp(t,63.24,63.86))}}/>
 </AbsoluteFill>
}
registerRoot(()=> <Composition id="Blackout" component={Story} durationInFrames={3840} fps={60} width={1080} height={1920}/>)
