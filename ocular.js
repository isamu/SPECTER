'use strict'
let EYE_HZ=25
// Require a continuous opening → closure → reopening, with both eyes visible.
function blinkEvents(frames,count,hz=EYE_HZ){
  const events=[]
  // Separate each uninterrupted shot and estimate each eye's typical opening.
  for(let from=0;from<count;){
    if(!frames[from]){from++;continue}
    let to=from+1
    while(to<count && frames[to] && !frames[to].cut)to++
    const ref=[5,6].map(k=>{
      const samples=Array.from({length:to-from},(_,j)=>frames[from+j][k]).sort((a,b)=>a-b)
      return samples[Math.floor(samples.length*.75)]
    })
    if(to-from>=.4*hz && Math.min(...ref)>.105){
      let ready=false,begin=-1,low=-1
      for(let i=from;i<to;i++){
        const f=frames[i], l=f[5]/ref[0],r=f[6]/ref[1]
        const open=Math.min(l,r)>.72,shut=Math.max(l,r)<.52
        if(begin<0 && ready && shut){begin=low=i;ready=false}
        if(begin>=0){
          if(f[0]<frames[low][0])low=i
          const elapsed=(i-begin)/hz
          if(open||elapsed>.48){
            if(open && elapsed>=.08 && elapsed<=.48)events.push({begin,low,end:i})
            begin=-1
          }
        }
        if(open)ready=true
      }
    }
    from=to
  }
  return events
}
if(typeof module!=='undefined')module.exports={blinkEvents}

function drawScope(c,w,h,frames,index){
  const r=Math.min(h*.42,w*.19)
  const line=(x,y,u,v)=>{c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
  const arc=(radius,a=0,b=2*Math.PI)=>{c.beginPath();c.arc(0,0,radius,a,b);c.stroke()}
  for(let side=0;side<2;side++){
    const k=side?9:7, color=side?'#ffb761':'#53eaff'
    const current=frames?.[index]
    c.save();c.translate(w*(side?.75:.25),h/2)
    c.lineWidth=1;c.strokeStyle='#204453'
    for(const rad of [.32,.64,1])arc(r*rad)
    line(-r-6,0,r+6,0);line(0,-r,0,r)
    for(let i=0;i<48;i++){
      c.rotate(Math.PI/24)
      line(r-1,0,r+(i%6?2:6),0)
    }
    c.strokeStyle=color;c.lineWidth=2
    arc(r+4,-1.25,-.45);arc(r+4,1.89,2.69)
    const pad=w/4-7
    c.fillStyle=color;c.font='bold 12px monospace'
    c.fillText(side?'L':'R',-pad,-h/2+16)
    c.font='10px monospace';c.textAlign='right'
    for(let j=0;j<2;j++){
      const value=current?.[k+j]
      c.fillText((j?'Y ':'X ')+(value==null?'—':value.toFixed(2)),pad,h/2-20+j*13)
    }
    c.save();c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.clip()
    let last
    let first=index
    while(first>index-EYE_HZ*2 && frames?.[first] && !frames[first].cut)first--
    for(let i=first;i<=index;i++){
      const f=frames?.[i]
      if(f?.[k]==null){last=null;continue}
      const x=f[k]*r/.35,y=f[k+1]*r/.35
      c.globalAlpha=1-(index-i)/(EYE_HZ*2+2)
      if(last)line(...last,x,y)
      last=[x,y]
      if(i===index){
        c.shadowBlur=10;c.shadowColor=color;c.fillStyle='#fff'
        c.beginPath();c.arc(x,y,3.5,0,Math.PI*2);c.fill()
      }
    }
    c.restore();c.restore()
  }
}
function eventList(events){
  $('blinkList').replaceChildren()
  $('blinkCount').textContent=events?events.length:'—'
  for(const e of events||[]){
    const button=document.createElement('button')
    button.textContent=fmt(start+e.low/EYE_HZ)+' · '+(e.end-e.begin)*1000/EYE_HZ+' ms'
    button.onclick=()=>seek(start+e.low/EYE_HZ)
    $('blinkList').append(button)
  }
}
