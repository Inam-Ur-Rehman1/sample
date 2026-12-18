import React from 'react';
import {Vector3,Quaternion} from 'three';
import {solve,Pose} from '../rnd/tooling-benchmark/stickman/rig';
import {Oval} from './Anatomy';
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z);
function Shell({a,b,r,depth=1}:{a:Vector3;b:Vector3;r:number;depth?:number}){
 const axis=b.clone().sub(a);
 return <mesh position={a.clone().lerp(b,.5)} quaternion={new Quaternion().setFromUnitVectors(v(0,1,0),axis.clone().normalize())} scale={[r,axis.length()/2+r*.58,r*depth]}>
 <sphereGeometry args={[1,32,24]}/>
 <shaderMaterial transparent vertexShader={`varying vec3 n,p;void main(){n=normalMatrix*normal;p=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(p,1.);}`}
 fragmentShader={`varying vec3 n,p;void main(){vec3 N=normalize(n),V=normalize(-p),R=reflect(-V,N);
 float f=pow(1.-max(dot(N,V),0.),1.6);
 float l=pow(max(0.,1.-abs(abs(R.x)-.85)),16.)*.42+pow(max(dot(N,normalize(vec3(-.5,.8,.44))),0.),18.)*.6;
 gl_FragColor=vec4(vec3(.07,.38,.54)+vec3(.84,.75,.59)*f+vec3(.76,.93,1.)*l,.52+.48*f+.23*l);}`}/>
 </mesh>
}
export function GlassRunner({pose,t}:{pose:Pose;t:number}){
 const {hip,chest,head,sides}=solve(pose);
 const up=chest.clone().sub(hip).normalize();
 const along=(p:Vector3,h:number)=>p.clone().addScaledVector(up,h);
 return <>
 <Shell a={along(hip,-.035)} b={along(chest,-.13)} r={.123} depth={.8}/>
 <Shell a={along(chest,-.19)} b={along(chest,-.01)} r={.17} depth={.67}/>
 <Shell a={chest} b={along(head,-.08)} r={.062}/>
 <group position={head} rotation={[pose.headPitch||0,pose.headYaw||0,0]}>
 <Shell a={v(0,-.087,.017)} b={v(0,.081,0)} r={.135} depth={1.09}/>
 {[-1,1].map(s=><Oval key={s} p={[s*.048,.053,0]} s={[.049,.067,.102]} c="#34dfff" a={.69}/>)}
 </group>
 <group position={chest} rotation-x={pose.lean}>
 {[-1,1].map(s=><Oval key={s} p={[s*.066,-.089,.025]} s={[.059,.097+.008*Math.sin(t*5),.058]} c="#ff6979"/>)}
 <Oval p={[0,.015,.038]} s={[.015,.084,.013]} c="#ff9e93"/>
 </group>
 {sides.map(({arm,leg,footPitch,footYaw},i)=><group key={i}>
 <Shell a={arm.root.clone().add(v(i?-.045:.045,0,0))} b={arm.joint} r={.056}/>
 <Shell a={arm.joint} b={arm.end} r={.043}/>
 <Shell a={arm.end} b={arm.end.clone().add(v(0,-.061,.01))} r={.051}/>
 <Shell a={leg.root} b={leg.joint} r={.079}/>
 <Shell a={leg.joint} b={leg.end} r={.058}/>
 <group position={leg.end} rotation={[footPitch,footYaw,0]}><Shell a={v(0,0,-.037)} b={v(0,-.024,.149)} r={.061} depth={.65}/></group>
 </group>)}
 </>
}
