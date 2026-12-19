// Coordinates in image pixels, projected onto the eye corner axis and its normal.
function eyeSignal(points, a, b, top, bottom, iris){
  const dx=points[b].x-points[a].x, dy=points[b].y-points[a].y
  const norm=dx*dx+dy*dy
  if(norm<64)return null
  const relative=(i,j)=>[points[i].x-points[j].x,points[i].y-points[j].y]
  const pairs=iris===468?[[160,144],[top,bottom],[158,153]]:[[385,380],[top,bottom],[387,373]]
  const openings=pairs.map(([upper,lower])=>{
    const [lx,ly]=relative(lower,upper)
    return Math.abs(ly*dx-lx*dy)/norm
  }).sort((a,b)=>a-b)
  const [ix,iy]=relative(iris,a)
  return {open:openings[1],x:(ix*dx+iy*dy)/norm-.5,y:(iy*dx-ix*dy)/norm}
}
function features(face,w,h){
  if(face.length<478)return null
  const pts=face.map(p=>({x:p.x*w,y:p.y*h}))
  const r=eyeSignal(pts,33,133,159,145,468), l=eyeSignal(pts,362,263,386,374,473)
  if(!r||!l)return null
  const dist=(a,b)=>Math.hypot(pts[a].x-pts[b].x,pts[a].y-pts[b].y)
  const valid=e=>e.open>.12 && Math.abs(e.x)<.46 && Math.abs(e.y)<.32
  const visible=valid(l)&&valid(r)
  const mesh=new Float32Array(956)
  face.forEach(({x,y},i)=>{mesh[i*2]=x;mesh[i*2+1]=y})
  return [(l.open+r.open)/2,dist(13,14)/Math.max(1,dist(61,291)),mesh,
    visible?(l.x+r.x)/2:null,visible?(l.y+r.y)/2:null,l.open,r.open,
    valid(r)?r.x:null,valid(r)?r.y:null,valid(l)?l.x:null,valid(l)?l.y:null]
}
let detector, edges, contours
async function prepareMesh(){
  if(detector)return
  const root='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
  const {FaceLandmarker:Face,FilesetResolver}=await import(root+'/vision_bundle.mjs')
  edges=Face.FACE_LANDMARKS_TESSELATION
  contours=[...Face.FACE_LANDMARKS_LEFT_EYE,...Face.FACE_LANDMARKS_RIGHT_EYE,
    ...Face.FACE_LANDMARKS_LEFT_IRIS,...Face.FACE_LANDMARKS_RIGHT_IRIS,...Face.FACE_LANDMARKS_LIPS]
  const wasm=await FilesetResolver.forVisionTasks(root+'/wasm')
  detector=await Face.createFromOptions(wasm,{
    baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},
    runningMode:'IMAGE',numFaces:4
  })
}
function paintMesh(c,w,h,frame,time=0){
  const points=frame[2]
  function lines(list,color,width){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath()
    for(const {start:a,end:b} of list){
      c.moveTo(points[2*a]*w,points[2*a+1]*h)
      c.lineTo(points[2*b]*w,points[2*b+1]*h)
    }
    c.stroke()
  }
  const gradient=c.createLinearGradient(0,points[21]*h,0,points[305]*h)
  gradient.addColorStop(0,'#51caff49')
  gradient.addColorStop(.44,'#49ffe98a')
  gradient.addColorStop(1,'#6fa2ff42')
  lines(edges,gradient,.64)
  c.fillStyle='#a8ffffbd'
  for(let j=0;j<468;j+=3)c.fillRect(points[j*2]*w-.8,points[j*2+1]*h-.8,1.6,1.6)
  lines(contours,'#91faff99',.9)
  const xs=[],ys=[]
  for(let i=0;i<468;i++){xs.push(points[2*i]*w);ys.push(points[2*i+1]*h)}
  const left=Math.min(...xs)-12,right=Math.max(...xs)+12,top=Math.min(...ys)-12,bottom=Math.max(...ys)+12
  c.strokeStyle='#98f6ff';c.lineWidth=1.6
  for(const x of [left,right])for(const y of [top,bottom]){
    c.beginPath();c.moveTo(x+(x===left?16:-16),y);c.lineTo(x,y);c.lineTo(x,y+(y===top?16:-16));c.stroke()
  }
  for(const side of [0,1])optics(c,points,w,h,frame,side,time)
}
function waitFor(video,event,action){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(false),20000)
    function finish(ok){
      clearTimeout(timer)
      video['on'+event]=video.onerror=null
      ok?resolve():reject(Error('動画の読み出しに失敗'))
    }
    video['on'+event]=()=>finish(true)
    video.onerror=()=>finish(false)
    action()
  })
}
async function analyzeMesh(url,start,duration,frames,progress,settings){
  await prepareMesh()
  const source=document.createElement('video')
  source.muted=true
  source.playsInline=true
  try{
    await waitFor(source,'loadeddata',()=>{source.src=url;source.load()})
    const w=source.videoWidth,h=source.videoHeight
    const area=region(w,h,settings.zoom,settings.x,settings.y)
    const crop=document.createElement('canvas')
    crop.width=Math.round(area.width);crop.height=Math.round(area.height)
    const ctx=crop.getContext('2d')
    const count=Math.ceil(duration*EYE_HZ)
    let found=0,previous=null,missed=0
    for(let i=0;i<count;i++){
      if(!progress(i,count))break
      const t=start+i/EYE_HZ
      if(t!==source.currentTime)await waitFor(source,'seeked',()=>{source.currentTime=t})
      ctx.drawImage(source,area.x,area.y,area.width,area.height,0,0,crop.width,crop.height)
      const result=selectFace(detector.detect(crop).faceLandmarks,area,w,h,previous)
      if(!result){
        if(++missed>EYE_HZ*.2)previous=null
        continue
      }
      const f=features(result,w,h)
      if(f){
        f.cut=!previous||missed>0||!samePosition(previous,result,w,h)
        frames[i]=f
        previous=result
        missed=0
        found++
      }
    }
    return '顔を計測したフレーム数 '+found+' / '+count
  }finally{source.removeAttribute('src');source.load()}
}
if(typeof module!=='undefined')module.exports={eyeSignal,features}

function eyeDetail(c,w,h,video,frame){
  const p=frame[2], vw=video.videoWidth, vh=video.videoHeight
  for(const [half,a,b,iris,openness] of [[0,33,133,468,6],[1,362,263,473,5]]){
    const cx=(p[a*2]+p[b*2])*vw/2,cy=(p[a*2+1]+p[b*2+1])*vh/2
    const scale=Math.min(w/3,h*1.18)/Math.max(1,Math.abs(p[a*2]-p[b*2])*vw)
    const x=w*(.25+half*.5), y=h/2
    c.save()
    c.beginPath();c.rect(half*w/2+2,0,w/2-4,h);c.clip()
    c.filter="contrast(1.22) saturate(.65)"
    c.drawImage(video,x-cx*scale,y-cy*scale,vw*scale,vh*scale)
    c.filter='none'
    c.fillStyle='#011c3155'
    for(let j=0;j<h;j+=4)c.fillRect(half*w/2,j,w/2,1)
    c.fillStyle='#0a0f16dd' ;c.fillRect(half*w/2,0,103,21)
    c.fillStyle=half?'#ffb761':'#53eaff';c.font='12px monospace'
    c.fillText((half?'左目 ':'右目 ')+frame[openness].toFixed(3),half*w/2+9,15)
    c.translate(x-cx*scale,y-cy*scale)
    if($('show').checked)optics(c,p,vw*scale,vh*scale,frame,half,video.currentTime,true)
    c.restore()
  }
}
