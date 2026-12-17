import React,{useMemo} from 'react';
import {CatmullRomCurve3,Vector3,Shape,DoubleSide} from 'three';
import {P,Tube,loop,cyan,gold,ramp} from './Stage';
export const aqua='#00c9fa',coral='#ff7661',bone='#fff4cf';
export function Oval({p,s,c=aqua,a=1}:{p:P;s:P;c?:string;a?:number}){
 return <mesh position={p} scale={s}><sphereGeometry args={[1,32,22]}/><meshPhongMaterial color={c} transparent={a<1} opacity={a} depthWrite={a===1} specular="#e1f6ff" shininess={58}/></mesh>
}
export function Link({pts,r,c}:{pts:P[];r:number;c:string}){
 const curve=new CatmullRomCurve3(pts.map(x=>new Vector3(...x)));
 return <mesh><tubeGeometry args={[curve,24,r,9,false]}/><meshPhongMaterial color={c}/></mesh>
}
export function Brain({t}:{t:number}){
 return <group rotation={[.21,-.3+.43*Math.sin(t*.98),-.13]}>
 <Oval p={[0,-.243,-.093]} s={[.105,.159,.111]} c="#b86664"/>
 <Oval p={[0,-.156,-.141]} s={[.286,.122,.183]} c="#dc776e"/>
 {[-1,1].map(side=><group key={side} position-x={.171*side}>
 <Oval p={[0,0,0]} s={[.184,.27,.335]} c="#b94455"/>
 {loop(10,i=>{
 const a=-1.27+i*.28;
 const pts:P[]=Array.from({length:25},(_,j)=>{
 const h=-1.88+j*.218,b=a+.073*Math.sin(j*.9+i*.93)+.034*Math.sin(j*1.77+i);
 return [.164*Math.sin(b),.243*Math.cos(b)*Math.sin(h),.301*Math.cos(b)*Math.cos(h)]});
 return <Link key={i} pts={pts} r={.037} c={i%3===0?'#f28c82':'#ff9d91'}/>})}
 </group>)}</group>
}
function Lobe({side}:{side:number}){
 const shape=useMemo(()=>{const s=new Shape();s.moveTo(.068,.14);s.bezierCurveTo(.09,.53,.31,.41,.405,-.12);s.bezierCurveTo(.46,-.49,.25,-.31,.082,-.26);s.quadraticCurveTo(.015,-.22,.068,.14);return s},[]);
 return <group scale-x={side}>
 <mesh position-z={-.095}><extrudeGeometry args={[shape,{depth:.13,bevelThickness:.068,bevelSize:.035,bevelSegments:8}]}/><meshPhongMaterial color="#f67c78" shininess={36}/></mesh>
 <Link pts={[[0,.16,.144],[.08,.082,.154],[.18,.025,.157],[.235,-.19,.159]]} r={.022} c={bone}/>
 {loop(5,i=>{
 const y=.082-.061*i,x=.1+.034*i,z=.167;
 return <group key={i}><Link pts={[[x,y,z],[x+.047,y+.02,z],[x+.09,y+.084,z]]} r={.011} c={bone}/>
 <Link pts={[[x+.046,y+.02,z],[x+.085,y+.014,z],[x+.118,y-.016,z]]} r={.007} c={bone}/></group>})}
 </group>
}
export function Lungs({t}:{t:number}){
 const b=Math.sin(3*t);
 return <group rotation-y={.26*Math.sin(t)} scale={[.94+.045*b,.94+.04*b,1]}>
 <Tube p={[0,.292,.135]} r={.044} h={.294} c={bone}/>
 {loop(9,i=><Tube key={i} p={[0,.17+.03*i,.136]} r={.049} h={.012} c="#9fc7ce"/>)}
 <Lobe side={-1}/><Lobe side={1}/>
 </group>
}
export function Joint({t}:{t:number}){
 const a=.27+.57*(1+Math.sin(t*3));
 return <group rotation={[.04,.6,0]}>
 <Oval p={[0,0,0]} s={[.258,.26,.202]} c={aqua} a={.27}/>
 <Tube p={[0,.56,0]} r={.109} h={.914} c={bone}/>
 {[-1,1].map(i=><Oval key={i} p={[0,.071,i*.068]} s={[.158,.139,.11]} c={bone}/>)}
 <group rotation-z={-a}><Tube p={[0,-.57,0]} r={.091} h={.87} c={bone}/>
 <Oval p={[0,-.17,0]} s={[.157,.081,.172]} c={bone}/>
 <Oval p={[0,-.092,0]} s={[.17,.029,.184]} c={aqua}/></group>
 <Oval p={[.182,.01,0]} s={[.043,.095,.088]} c={bone}/>
 </group>
}
export function Spine({t}:{t:number}){
 return <group rotation-y={t*.86}>
 <Tube p={[0,0,0]} r={.058} h={1.68} c={gold}/>
 <Oval p={[0,0,0]} s={[.113,.98,.113]} c={aqua} a={.52}/>
 {loop(10,i=><group key={i} position-y={i*.135-.61}>
 <Tube p={[0,0,-.18]} r={.116} h={.1} c={bone}/>
 <Tube p={[0,.063,-.184]} r={.11} h={.023} c="#6eaea9"/>
 <Link pts={[[-.24,0,.01],[-.12,0,-.09],[0,0,-.11],[.12,0,-.09],[.24,0,.01]]} r={.034} c={bone}/>
 </group>)}</group>
}
export function Kidneys({t}:{t:number}){
 return <group rotation-y={.14*Math.sin(t*2)}>
 {[-1,1].map(j=><group key={j} scale-x={j}>
 <Link pts={[[.225,.367,0],[.317,.309,0],[.323,.201,0],[.246,.13,0]]} c="#cd5540" r={.099}/>
 <Link pts={[[.244,.24,0],[.17,.19,0],[.111,-.19,0],[.061,-.305,0]]} c="#f4b548" r={.017}/>
 {loop(3,i=>{const q=(t+i/3)%1;return <Oval key={i} p={[.205-.14*q,.207-.5*q,.015]} s={[.019,.028,.019]} c="#ffe580"/>})}
 </group>)}
 <Oval p={[0,-.367,0]} s={[.152,.124,.124]} c={gold}/>
 <Tube p={[0,-.539,0]} h={.131} r={.019} c={bone}/>
 </group>
}
