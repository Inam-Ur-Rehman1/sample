import React from 'react';
import {Glow} from '../rnd/tooling-benchmark/stickman/NightMaterials';
import {B,Tube,Sign,Plane,Shadow,Table,Window,City,Rain,Bottle,P,steel,red,cyan,gold,ramp,clamp,loop} from './Stage';
export function Lift({t}:{t:number}){
 const push=ramp(t,5.2,5.62)-ramp(t,5.87,6.7)
 return <>
 <Plane p={[0,0,0]} s={[10,8]} c="#465266" floor/>
 <Plane p={[0,1.5,-.63]} s={[7,4]} c="#566d7b"/>
 {[-1,1].map(s=><group key={s}><B p={[-.58+s*.335,1.09,-.55]} s={[.66,2.18,.08]} c="#788894"/>
 <B p={[-.58+s*.71,1.13,-.49]} s={[.073,2.29,.1]} c="#313849"/></group>)}
 <B p={[-.58,2.24,-.47]} s={[1.48,.11,.16]}/>
 <Sign p={[-.58,1.74,-.49]} w={.49} text="30" c={gold}/>
 <B p={[.35,1.28,-.53]} s={[.26,.56,.12]} c="#2c3646"/>
 <Sign p={[.35,1.43,-.462]} text={push>.5||t>5.62?'×':'—'} w={.24} c={red}/>
 <Tube p={[.35,1.17,-.446-.018*push]} r={.059} h={.04} rot={[Math.PI/2,0,0]} lit c={t>5.57?red:steel}/>
 {t>5.57&&<Glow at={[.35,1.26,-.4]} color={red} w={.6} h={.7}/>}
 </>
}
export function Tap({t}:{t:number}){
 return <><Plane p={[0,1,-.55]} s={[3,2]} c="#697e87"/>
 <B p={[0,.77,0]} s={[1.8,.1,.9]} c="#c2d0ce"/>
 <Tube p={[0,.83,.045]} h={.02} r={.3} c="#283e48"/>
 <Tube p={[0,1.03,-.29]} r={.037} h={.43}/>
 <Tube p={[0,1.225,-.14]} r={.029} h={.36} rot={[Math.PI/2,0,0]}/>
 <Tube p={[0,1.19,.02]} r={.034} h={.11}/>
 <Tube p={[0,1.144,.02]} r={.036} h={.013} c="#182233"/>
 {[8.11,9.31].map(a=>{
 const q=clamp((t-a)/.246),size=ramp(t,a-.53,a);
 return <group key={a}>
 {q<1&&<mesh position={[0,1.124-.285*q*q,.02]} scale={[size,size*1.5,size]}><sphereGeometry args={[.012,18,12]}/><meshPhongMaterial color="#88daff" emissive="#347799"/></mesh>}
 {q===1&&t<a+.61&&<mesh position={[0,.842,.02]} rotation-x={-Math.PI/2}><ringGeometry args={[(t-a-.24)*.55,(t-a-.24)*.55+.004,48]}/><meshBasicMaterial color="#aad0df" transparent opacity={1-ramp(t,a+.26,a+.61)}/></mesh>}
 </group>})}
 <pointLight position={[.4,1.45,.48]} color="#9fe6ff" intensity={.51}/></>
}
export function Catch({t}:{t:number}){
 const x=.32*(1-ramp(t,18,19.7)),level=ramp(t,20,23.7);
 return <><Window t={t}/>
 <group position-z={x}>
 <B p={[0,.65,-1.03]} s={[.82,.034,.93]} c="#87b1c3"/>
 {[-1,1].map(a=><group key={a}><B p={[a*.401,.694,-1.03]} s={[.019,.09,.93]} c={steel}/>
 <B p={[a*.332,.688,-.78]} s={[.095,.014,.32]} c="#e79731"/></group>)}
 <B p={[0,.67+.023*level,-1.03]} s={[.78,.003+level*.045,.87]} c={t<20?"#648999":"#2683b5"}/>
 {t>=20.43&&<>
 <Tube p={[0,.546,-.528]} r={.069} h={.272} c="#16a2ad"/>
 <Tube p={[0,.397,-.528]} r={.028} h={.044}/>
 <Tube p={[0,.549,-.528]} r={.071} h={.079} c="#162738"/>
 <Sign p={[0,.555,-.454]} text="FILTER" w={.132} c={cyan}/>
 <Bottle open p={[0,.141,-.528]} level={.05+.9*level}/>
 {t>20&&<Tube p={[0,.348,-.528]} h={.068} r={.005} c={cyan} lit/>}
 </>}
 </group>
 <pointLight position={[-.3,.97,.13]} intensity={1} color="#a1e6ff"/></>
}
export function Diary({t}:{t:number}){
 const count=Math.floor(5+ramp(t,23.4,25.76)*9);
 return <><Plane p={[0,1.5,-.36]} s={[5,3]} c="#956f52"/>
 <Tube p={[-.26,1.52,-.26]} h={.06} r={.27} rot={[Math.PI/2,0,0]} c="#101924"/>
 <Tube p={[-.26,1.52,-.22]} h={.03} r={.245} rot={[Math.PI/2,0,0]} c="#ded3b9"/>
 {loop(12,i=><group key={i} position={[-.26,1.52,-.19]} rotation-z={i*Math.PI/6}><B p={[0,.204,0]} s={[.009,.026,.01]} c="#252535"/></group>)}
 {[1,5].map((n,i)=><group key={i} position={[-.26,1.52,-.17]} rotation-z={-t*n}><B p={[0,.069+i*.02,0]} s={[.013,.14+i*.04,.012]} c="#202732"/></group>)}
 <Sign p={[.29,1.69,-.34]} w={.455} text="REFILLS" bg="#372b27" c="#ffc56d"/>
 {loop(count,i=><group key={i} position={[.112+i%5*.076,1.45-Math.floor(i/5)*.19,-.343]} rotation-z={-.13}><B p={[0,0,0]} s={[.018,.14,.01]} c="#f8e7c9"/></group>)}
 <pointLight position={[.45,1.46,.38]} color={gold} intensity={.98}/></>
}
export function Door({t}:{t:number}){
 const knock=t>36.3&&t<38.6?Math.sin((t-36.3)*11)**2:0;
 return <><Plane p={[0,0,0]} s={[8,8]} c="#46515c" floor/>
 <Plane p={[0,1.4,-1.43]} s={[9,3]} c="#576472"/>
 <B p={[0,1.08,-1.36]} s={[1.16,2.2,.09]} c="#151f2a"/>
 <B p={[0,1.077,-1.29]} s={[1.04,2.09,.08]} c="#693d2c"/>
 {[-1,1].map(k=><B key={k} p={[.47*k,1.084,-1.238]} s={[.045,2.03,.031]} c="#83503a"/>)}
 <Sign p={[0,1.64,-1.24]} text="3001" w={.28} c={gold}/>
 <Tube p={[.332,1.02,-1.211]} r={.066} h={.072} rot={[Math.PI/2,0,0]}/>
 <group position={[.332,1.02,-1.158]} rotation-z={knock*.59}><B p={[-.105,0,0]} s={[.25,.035,.042]} c="#c3aea1"/></group>
 <B p={[0,.016,-1.24]} s={[1.02,.031,.025]} c="#ffcb7a" lit/>
 <Glow at={[0,.032,-1.16]} w={1.9} h={.13} color={gold}/>
 {t>=31&&t<34&&[-.14,.14].map((x,i)=><B key={x} p={[x+.79*(1-ramp(t,31+i*.47,32.61+i*.5)),.016,-1.213]} s={[.18,.039,.031]} c="#000000"/>)}
 <pointLight position={[.3,1.13,-.76]} intensity={.27} color={gold}/></>
}
export function Stairs({t}:{t:number}){
 return <><Plane p={[0,2,-1]} s={[9,8]} c="#405263"/>
 <group rotation-y={Math.PI/2} position={[-1.06,0,1.62]}>
 <Plane p={[0,2,0]} s={[10,8]} c="#61768a"/>
 <B p={[0,2.25,.018]} s={[9,.12,.022]} c="#b67d34"/>
 <Sign p={[.38,1.78,.044]} w={.76} text="30" c="#dedcbd"/>
 <Sign p={[-1.38,3.32,.044]} w={.76} text="ROOF ↑" c="#fff9ab" bg="#195636"/>
 {[-.8,1.72].map(x=><group key={x}><Tube p={[x,2,.087]} r={.051} h={6} c="#8b4131"/>
 {loop(6,i=><Tube key={i} p={[x,i,.087]} r={.066} h={.059} c="#40342c"/>)}</group>)}
 </group>
 {loop(14,i=><group key={i} position={[0,i*.154,i*.272]}>
 <B p={[0,-.11,0]} s={[1.51,.22,.272]} c="#65717b"/>
 <B p={[0,.001,-.121]} s={[1.5,.007,.03]} c="#ffc04a"/>
 {i%3===0&&<Tube p={[-.707,.5,0]} h={1} r={.022}/>}
 </group>)}
 <Tube p={[-.707,2,1.8]} r={.037} h={4.3} rot={[1.055,0,0]} c="#e38147"/>
 <B p={[0,3.18,3.97]} s={[1.72,2.42,.12]} c="#182737"/>
 <Sign p={[0,4.11,3.89]} rot={Math.PI} text="ROOF" w={.86} bg="#19664c"/>
 <B p={[0,3.05,3.888]} s={[.97,1.99,.04]} c={t>53?'#f6cd93':'#5d6d7b'} lit={t>53}/>
 <pointLight position={[0,3.8,3.2]} intensity={1+4*ramp(t,52,54)} color={gold}/>
 <Glow at={[0,3.28,3.77]} w={3} h={4} color={gold} opacity={ramp(t,52.62,54)}/></>
}
