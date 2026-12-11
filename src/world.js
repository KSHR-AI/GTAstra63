import * as T from 'three'
import {buildings} from './buildings'
import {props} from './props'
import {bay} from './bay'

export const clamp=T.MathUtils.clamp
export function height(x,z){
 const t=clamp((z+270)/360,0,1)
 return 42*t*t*(3-2*t)-20*clamp((z-120)/165,0,1)
}
export const parks=new Set(['-30,-30','30,-30','-30,-90','30,-90','150,90','-150,150'])
export const block=v=>Math.floor(v/60)*60+30
export function wall(x,z,r=0){
 const a=block(x),b=block(z)
 return Math.abs(x)>294-r||Math.abs(z)>294-r||
 (!parks.has(a+','+b)&&Math.abs(x-a)<16+r&&Math.abs(z-b)<16+r)
}
export function world(scene){
 bay(scene)
 const plots=[],batches={}
 function rect(x,z,w,d,h,color){
 const arr=batches[color]??=[]
 const n=Math.ceil(d/4)
 for(let i=0;i<n;i++){
 const l=x-w/2,r=x+w/2,a=z-d/2+i*d/n,b=a+d/n
 const p=[l,height(l,a)+h,a],q=[r,height(r,a)+h,a],s=[l,height(l,b)+h,b],t=[r,height(r,b)+h,b]
 arr.push(...p,...s,...q,...q,...s,...t)
 }
 }
 rect(0,0,600,600,0,'#505158')
 const white='#e7e4d6'
 for(let i=-270;i<=270;i+=60){
 for(let j=-270;j<=270;j+=60){
 const park=parks.has(i+','+j)
 rect(i,j,44,44,.14,'#c7beb2')
 rect(i,j,36,36,.16,park?'#82a655':'#a29b90')
 if(!park){
 for(const side of [-1,1]){
 for(const dx of [-10.4,0,10.4])plot(i+dx,j+side*10.4,side===1?0:Math.PI)
 plot(i+side*10.4,j,side*Math.PI/2)
 }
 }
 function plot(x,z,angle){
 plots.push({x,z,y:height(x,z)+.15,angle,downtown:i>=90&&j>=-30,shop:j===90||i===-90||i>=150})
 }
 if(i<270)for(const dx of [-.17,.17]){
 rect(i+30+dx,j,.12,42,.027,'#ffbe37')
 rect(i+30+dx*34,j,.1,42,.03,white)
 }
 if(j<270)for(const dz of [-.17,.17]){
 rect(i,j+30+dz,42,.12,.03,'#ffbe37')
 rect(i,j+30+dz*34,42,.1,.03,white)
 }
 if(i<270&&j<270)for(const sign of [-1,1])for(let k=-6;k<=6;k++){
 rect(i+30+k,j+30+sign*10,.48,2.6,.035,white)
 rect(i+30+sign*10,j+30+k,2.6,.48,.035,white)
 }
 }
 }
 // Fine aggregate stays fixed in world space across all asphalt strips.
 const c=document.createElement('canvas');c.width=c.height=512
 const ctx=c.getContext('2d'),data=ctx.createImageData(512,512)
 for(let i=0;i<data.data.length;i+=4){
 const gray=175+Math.random()*80
 data.data.set([gray,gray,gray,255],i)
 }
 ctx.putImageData(data,0,0)
 const texture=new T.CanvasTexture(c);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4
 for(const [color,vertices] of Object.entries(batches)){
 const g=new T.BufferGeometry(),uv=[]
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 for(let i=0;i<vertices.length;i+=3)uv.push(vertices[i]/8,vertices[i+2]/8)
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals()
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,map:texture}))
 mesh.receiveShadow=true;scene.add(mesh)
 }
 buildings(scene,plots);props(scene,height)
}
