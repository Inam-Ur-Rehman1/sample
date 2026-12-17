import React,{useMemo,useState} from 'react';
import {Vector3,Color,DoubleSide,RepeatWrapping} from 'three';
import {Glow,paint,sequence,glowMap} from '../rnd/tooling-benchmark/stickman/NightMaterials';
export type P=[number,number,number];
export const cyan='#84eaff', gold='#ffc06b', red='#ff503b', steel='#8ba1aa';
export const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export const ramp=(x:number,a:number,b:number)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
export const loop=(n:number,cb:(i:number)=>React.ReactNode)=>Array.from({length:n},(_,i)=>cb(i));
export function B({p,s,c='#405267',lit=false}:{p:P;s:P;c?:string;lit?:boolean}){
 return <mesh position={p}><boxGeometry args={s}/>{lit?<meshBasicMaterial color={c}/>:<meshPhongMaterial color={c} shininess={16}/>}</mesh>
}
export function Tube({p,r,h,c=steel,rot=[0,0,0],lit=false}:{p:P;r:number;h:number;c?:string;rot?:P;lit?:boolean}){
 return <mesh position={p} rotation={rot}><cylinderGeometry args={[r,r,h,32]}/>{lit?<meshBasicMaterial color={c}/>:<meshPhongMaterial color={c} shininess={64}/>}</mesh>
}
export function Sign({p,w,text,c='white',bg='#0e2334',rot=0}:{p:P;w:number;text:string;c?:string;bg?:string;rot?:number}){
 const map=useMemo(()=>paint(512,180,ctx=>{ctx.fillStyle=bg;ctx.fillRect(0,0,512,180);ctx.fillStyle=c;ctx.font='bold 118px DejaVu Sans';ctx.textAlign='center';ctx.fillText(text,256,134,478)}),[text,c,bg]);
 return <mesh position={p} rotation-y={rot}><planeGeometry args={[w,w*.35]}/><meshBasicMaterial map={map}/></mesh>
}
function surface(){
 const rand=sequence(911);
 const map=paint(512,512,ctx=>{
  const px=ctx.createImageData(512,512);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const a=135+rand()*97+15*Math.sin(.11*y+Math.cos(x*.1))+(y%128<2||x%256===0?-70:0);
   px.data.set([a,a,a,255],4*(y*512+x))
  }ctx.putImageData(px,0,0)
 });map.wrapS=map.wrapT=RepeatWrapping;map.repeat.set(4,4);return map
}
export function Plane({p,s,c,floor=false}:{p:P;s:[number,number];c:string;floor?:boolean}){
 const [map]=useState(surface);
 return <mesh position={p} rotation-x={floor?-Math.PI/2:0}><planeGeometry args={s}/><meshPhongMaterial map={map} color={c} specular="#7890a0" shininess={52}/></mesh>
}
export function Shadow({p,w=1,h=.5}:{p:P;w?:number;h?:number}){
 return <mesh position={p} rotation-x={-Math.PI/2}><planeGeometry args={[w,h]}/><meshBasicMaterial color="#010412" map={glowMap()} transparent opacity={.96} depthWrite={false}/></mesh>
}
function skyline(on:boolean,dawn:boolean){
 const r=sequence(622);
 return paint(2048,1536,ctx=>{
 const g=ctx.createLinearGradient(0,0,0,1536);
 [dawn?'#213e58':'#061326',dawn?'#778aa5':'#1f4567',dawn?'#ffad70':on?'#efa369':'#557898','#081622'].forEach((v,i)=>g.addColorStop([0,.36,.58,1][i],v));
 ctx.fillStyle=g;ctx.fillRect(0,0,2048,1536);
 for(let i=0;i<180;i++){ctx.fillStyle='rgba(10,28,48,.045)';ctx.beginPath();ctx.ellipse(r()*2048,r()*800,r()*380,6+r()*45,r()*.08,0,7);ctx.fill()}
 for(let layer=0;layer<4;layer++){
  for(let x=0;x<2048;){
   const w=29+Math.floor(r()*(55+layer*27)), y=Math.floor(946+layer*130-r()*(300+layer*145));
   ctx.fillStyle=['#39506a','#243c53','#12263d','#091727'][layer];
   ctx.fillRect(x,y,w,1536-y);ctx.fillRect(x+w*.22,y-12,w*.4,14);
   if(r()<.36){ctx.fillRect(x+w/2,y-70,3,70);ctx.fillStyle='#ff5933';ctx.fillRect(x+w/2,y-72,4,5)}
   ctx.fillStyle='rgba(0,8,24,.4)';ctx.fillRect(x,y,w*.28,1536-y);
   for(let row=y+9;row<1536;row+=11+layer*2)
    for(let j=x+6;j<x+w-10;j+=9+layer){
     const hot=r()<.49;ctx.fillStyle=on&&hot?(r()>.52?'#ffd28f':'#9fcdea'):r()<.4?'#1e364a':'#0f2135';ctx.fillRect(j,row,5+layer,5+layer)
    }
   x+=w+3+r()*15
  }
 }
 })
}
export function City({t,roof=false}:{t:number;roof?:boolean}){
 const [dark]=useState(()=>skyline(false,roof)),[light]=useState(()=>skyline(true,false));
 const on=t<.55||t>.64&&t<.74||t>63.83;
 return <mesh position={[0,2.6,-7]}><planeGeometry args={[26,13]}/><meshBasicMaterial map={on?light:dark} fog={false}/></mesh>
}
export function Rain({t,z=-1.2}:{t:number;z?:number}){
 const pts=new Float32Array(560*6),r=sequence(18);
 for(let i=0;i<pts.length;i+=6){const x=r()*6-3,y=5-(r()*5+t*(3+r()*4))%5,d=z-r()*2;
 pts.set([x,y,d,x+.026,y+.076+r()*.152,d],i)}
 return <lineSegments><bufferGeometry key={t}><bufferAttribute attach="attributes-position" args={[pts,3]}/></bufferGeometry><lineBasicMaterial transparent opacity={.51} color="#b1def5"/></lineSegments>
}
export function Bottle({p,level=.92,angle=0,open=false}:{p:P;level?:number;angle?:number;open?:boolean}){
 return <group position={p} rotation-x={angle}>
 <mesh><cylinderGeometry args={[.052,.053,.25,32]}/><meshPhongMaterial transparent opacity={.33} color="#affaff" depthWrite={false}/></mesh>
 <Tube p={[0,-.123+.121*level,0]} h={.242*level} r={.049} c="#29a5cb"/>
 {[-.114,-.105,.068,.093,.116].map(y=><Tube key={y} p={[0,y,0]} r={.054} h={.004} c="#c4e3ec"/>)}
 <Tube p={[0,0,0]} r={.0535} h={.058} c="#12659c"/>
 <Tube p={[0,.14,0]} r={.029} h={.038} c="#c4e3ec"/>
 {!open&&<Tube p={[0,.172,0]} r={.031} h={.028} c="#ee892b"/>}
 </group>
}
export function Window({t}:{t:number}){
 return <>
 <City t={t}/>{t>=16&&<Rain t={t}/>}
 <Plane p={[0,0,0]} s={[10,9]} c="#50617a" floor/>
 <B p={[0,.275,-.96]} s={[6,.55,.14]} c="#25374c"/>
 <B p={[0,.57,-.88]} s={[6,.07,.45]} c="#94a9bb"/>
 {[-2.25,-1.36,-.47,.47,1.36,2.25].map(x=><group key={x}>
 <B p={[x,1.78,-.96]} s={[.055,2.52,.095]} c="#101d2b"/>
 <B p={[x+.027,1.78,-.905]} s={[.006,2.52,.01]} c="#92b5c8"/>
 </group>)}
 <B p={[0,2.65,-.96]} s={[6,.062,.09]}/>
 <Glow at={[-1,1.9,-1]} w={4} h={3} opacity={.25} color="#88b7f8"/>
 </>
}
export function Table({z,y=.85}:{z:number;y?:number}){
 return <group position-z={z}><B p={[0,y-.04,0]} s={[1.24,.08,.53]} c="#995533"/>
 {[-.55,.55].flatMap(x=>[-.195,.195].map(a=><B key={x+','+a} p={[x,y/2,a]} s={[.065,y,.065]} c="#462f2d"/>))}
 <Shadow p={[0,.004,0]} w={1.9} h={1.25}/></group>
}
