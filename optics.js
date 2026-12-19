'use strict'
const lids=[[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7],
  [362,398,384,385,386,387,388,466,263,249,390,373,374,380,381,382]]
function optics(c,p,w,h,frame,side,time,detail=false){
  const id=side?473:468, color=side?'#ffb556':'#39edff'
  const X=i=>p[2*i]*w,Y=i=>p[2*i+1]*h
  c.save()
  c.beginPath()
  lids[side].forEach((i,j)=>j?c.lineTo(X(i),Y(i)):c.moveTo(X(i),Y(i)))
  c.closePath()
  c.lineWidth=detail?2:1.25;c.shadowBlur=6;c.shadowColor=color;c.strokeStyle=color;c.stroke()
  c.fillStyle=color+'23';c.fill()
  c.fillStyle='#efffff'
  for(const i of lids[side])c.fillRect(X(i)-.9,Y(i)-.9,1.8,1.8)
  if(frame[side?9:7]==null){c.restore();return}
  const radius=Math.max(3,Math.hypot(X(id+1)-X(id+3),Y(id+1)-Y(id+3))/2)
  c.translate(X(id),Y(id))
  const arc=(r,a,b,width,hue)=>{
    c.beginPath();c.arc(0,0,r,a,b);c.lineWidth=width;c.strokeStyle=hue;c.stroke()
  }
  const tau=2*Math.PI, outer=Math.max(detail?18:8,radius*1.24)
  c.shadowBlur=8
  arc(radius,0,tau,1.2,color)
  arc(radius*.68,0,tau,.7,'#cfffffc0')
  c.shadowBlur=0
  c.fillStyle=color
  for(let i=0;i<48;i++){
    c.rotate(tau/48)
    if(outer>16 || !(i%3))c.fillRect(outer+2,-.5,i%6?1.5:4,1)
  }
  for(let i=0;i<4;i++){
    const a=i*tau/4+time*.45
    arc(outer,a+.12,a+1.07,detail?2:1.4,color)
    arc(outer+6,-a,-a+.36,1,'#e0ffff')
  }
  c.fillStyle='#fff';c.fillRect(-1,-1,2,2)
  c.restore()
}
function region(w,h,zoom,x,y){
  const height=h/zoom,width=zoom>1?Math.min(w/zoom,height):w
  return {x:(w-width)*x,y:(h-height)*y,width,height}
}
function displacement(a,b,w,h){
  const span=f=>Math.max(1,Math.hypot((f[454].x-f[234].x)*w,(f[454].y-f[234].y)*h))
  const dist=Math.hypot((a[1].x-b[1].x)*w,(a[1].y-b[1].y)*h)
  return dist/span(a)+Math.abs(Math.log(span(a)/span(b)))
}
function samePosition(a,b,w,h){return displacement(a,b,w,h)<.65}
function selectFace(faces,area,w,h,prior=null){
  let winner=null,score=Infinity
  for(const face of faces){
    if(face.length<478)continue
    const center=face[1]
    const d=Math.hypot(center.x-.5,center.y-.5)
    const width=Math.abs(face[454].x-face[234].x)
    const mapped=face.map(p=>({x:(area.x+p.x*area.width)/w,y:(area.y+p.y*area.height)/h}))
    const rank=d-.2*width+(prior?Math.min(1,displacement(prior,mapped,w,h))*.85:0)
    if(rank<score){
      score=rank
      winner=mapped
    }
  }
  return winner
}
if(typeof module!=='undefined')module.exports={region,selectFace,samePosition}
