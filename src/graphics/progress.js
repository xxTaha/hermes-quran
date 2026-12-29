import { orbitTrack } from './orbit.js'
import { practiceOverlay } from './markers.js'

function paintProgress(ctx,p,t,animate,angle,holding,points){
 ctx.setTransform(2,0,0,2,0,-94)
 ctx.clearRect(0,47,586,254)
 const glow=(x,y,r,s,a)=>{
   const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'#ffffff');g.addColorStop(.14,s+'be');g.addColorStop(.48,s+'36');g.addColorStop(1,s+'00')
   ctx.globalAlpha=a;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.globalAlpha=1
 }
 function star(x,y,r,opacity){
   glow(x,y,r*1.8,'#dbe9ff',.55*opacity)
   ctx.save();ctx.translate(x,y);ctx.globalAlpha=opacity;ctx.fillStyle='#fff'
   ctx.beginPath();ctx.moveTo(-r,0)
   for(let i=0;i<4;i++){ctx.quadraticCurveTo(-.055*r,-.06*r,0,-r);ctx.rotate(Math.PI/2)}
   ctx.fill();ctx.restore()
 }
 ctx.save();ctx.globalCompositeOperation='lighter'
 if(animate){
   for(const [x,y,j] of [[81,137,0],[479,111,1.3],[113,259,3],[523,250,6],[207,279,8],[423,199,5]]){
    star(x,y,6+Math.cos(t+j),.24+.19*Math.sin(t*1.65+j*3))
   }
   glow(344,117,43,'#e1efff',.21+.075*Math.sin(t*1.44))
 }
 ctx.translate(293,182);ctx.rotate(-.22)
 let head=orbitTrack[0],tail=orbitTrack[0]
 ctx.beginPath();ctx.moveTo(head.x,head.y)
 for(let i=1;i<orbitTrack.length;i++){
    const v=orbitTrack[i]
    if(v.l>p){
       const f=(p-head.l)/(v.l-head.l)
       head={x:head.x+(v.x-head.x)*f,y:head.y+(v.y-head.y)*f}
       ctx.lineTo(head.x,head.y);break
    }
    head=v;ctx.lineTo(v.x,v.y);if(v.l<p-.061)tail=v
 }
 if(p>0){
    ctx.lineJoin='round';ctx.lineCap='round'
    for(const [w,col] of [[10,'#9cc5ff0d'],[4.4,'#accdff35'],[1.65,'#d9ebffea'],[.76,'#ffffff']]){
       ctx.lineWidth=w;ctx.strokeStyle=col;ctx.stroke()
    }
    if(p<1){ctx.beginPath();ctx.moveTo(tail.x,tail.y);ctx.lineTo(head.x,head.y);ctx.strokeStyle='#e3f3ff78';ctx.lineWidth=2;ctx.stroke()}
 }
 if(holding){
    for(let i=0;i<52;i++){
     let a=i*Math.PI/26+angle,b=Math.sin(a)
     if(b<0&&Math.abs(Math.cos(a))<.42)continue
     ctx.strokeStyle=i%4?'#dceaff85':'#ffffff';ctx.lineWidth=1;ctx.beginPath()
     ctx.moveTo(217*Math.cos(a),31*b);ctx.lineTo(220*Math.cos(a),(i%4?35:41)*b);ctx.stroke()
    }
 }
 for(let i=0;i<34;i++){
    const a=angle+i*2.39996+(animate?t*(.08+i%4*.024):0),b=Math.sin(a)
    if(b<0&&Math.abs(Math.cos(a))<.42)continue
    let x=Math.cos(a)*(205+i%4),y=b*(26+i%5)
    glow(x,y,i%7?1.62:3.1,'#e8efff',.42+.3*Math.cos(.42*i+t))
 }
 if(points)practiceOverlay(ctx,points)
 const size=animate?14.4+1.65*Math.sin(t*3):12.4
 if(p>0||animate){glow(head.x,head.y,34,'#c0dfff',.69);star(head.x,head.y,size,1)}
 else if(!points)star(164,14.4,11,.83)
 ctx.restore()
}

export { paintProgress }
