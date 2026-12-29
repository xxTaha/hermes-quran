import { orbitTrack } from './orbit.js'

function orbitCoord(v){
 const point=orbitTrack.find(o=>o.l>=v)||orbitTrack.at(-1)
 return {x:293+point.x*Math.cos(-.22)-point.y*Math.sin(-.22),y:135+point.x*Math.sin(-.22)+point.y*Math.cos(-.22)}
}
const fastCoords=Array.from({length:1001},(_,i)=>orbitCoord(i/1000))
function practiceOverlay(ctx,points){
 const [a,b]=points
 const light=ctx.createLinearGradient(-192,0,192,0)
 light.addColorStop(0,'#ffb34a');light.addColorStop(.42,'#ffe7b5');light.addColorStop(1,'#ffeecc')
 ctx.save();ctx.globalCompositeOperation='source-over'
 ctx.lineCap='round';ctx.beginPath()
 let started=false
 for(const o of orbitTrack){
   if(o.l<a||o.l>b)continue
   if(!started){ctx.moveTo(o.x,o.y);started=true}else ctx.lineTo(o.x,o.y)
 }
 for(const [w,alp] of [[11,.11],[5,.32],[2,.95]]){ctx.strokeStyle=light;ctx.lineWidth=w;ctx.globalAlpha=alp;ctx.stroke()}
 ctx.restore()
}

export { orbitCoord, fastCoords, practiceOverlay }
