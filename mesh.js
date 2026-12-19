// Coordinates in image pixels, projected onto the eye corner axis and its normal.
function eyeSignal(points, a, b, top, bottom, iris){
  const dx=points[b].x-points[a].x, dy=points[b].y-points[a].y
  const norm=dx*dx+dy*dy
  if(norm<64)return null
  const relative=(i,j)=>[points[i].x-points[j].x,points[i].y-points[j].y]
  const [lx,ly]=relative(bottom,top), [ix,iy]=relative(iris,a)
  return {open:Math.abs(ly*dx-lx*dy)/norm,x:(ix*dx+iy*dy)/norm-.5,y:(iy*dx-ix*dy)/norm}
}
function features(face,w,h){
  if(face.length<478)return null
  const pts=face.map(p=>({x:p.x*w,y:p.y*h}))
  const r=eyeSignal(pts,33,133,159,145,468), l=eyeSignal(pts,362,263,386,374,473)
  if(!r||!l)return null
  const dist=(a,b)=>Math.hypot(pts[a].x-pts[b].x,pts[a].y-pts[b].y)
  const visible=Math.min(l.open,r.open)>.12
  const mesh=new Float32Array(956)
  face.forEach(({x,y},i)=>{mesh[i*2]=x;mesh[i*2+1]=y})
  return [(l.open+r.open)/2,dist(13,14)/Math.max(1,dist(61,291)),mesh,
    visible?(l.x+r.x)/2:null,visible?(l.y+r.y)/2:null,l.open,r.open,
    r.open>.12?r.x:null,r.open>.12?r.y:null,l.open>.12?l.x:null,l.open>.12?l.y:null]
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
    runningMode:'IMAGE',numFaces:2
  })
}
function paintMesh(c,w,h,frame){
  const points=frame[2]
  function lines(list,color,width){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath()
    for(const {start:a,end:b} of list){
      c.moveTo(points[2*a]*w,points[2*a+1]*h)
      c.lineTo(points[2*b]*w,points[2*b+1]*h)
    }
    c.stroke()
  }
  lines(edges,'rgba(91,239,219,.28)',.55)
  lines(contours,'#65ffe4',1.4)
  const xs=[],ys=[]
  for(let i=0;i<468;i++){xs.push(points[2*i]*w);ys.push(points[2*i+1]*h)}
  const left=Math.min(...xs)-12,right=Math.max(...xs)+12,top=Math.min(...ys)-12,bottom=Math.max(...ys)+12
  c.strokeStyle='#98f6ff';c.lineWidth=1.6
  for(const x of [left,right])for(const y of [top,bottom]){
    c.beginPath();c.moveTo(x+(x===left?16:-16),y);c.lineTo(x,y);c.lineTo(x,y+(y===top?16:-16));c.stroke()
  }
  for(const i of [468,473]){
    if(frame[i===468?7:9]==null)continue
    const x=points[2*i]*w,y=points[2*i+1]*h
    c.fillStyle='#ffbf66';c.fillRect(x-5,y-1,10,2);c.fillRect(x-1,y-5,2,10)
  }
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
async function analyzeMesh(url,start,duration,frames,progress){
  await prepareMesh()
  const source=document.createElement('video')
  source.muted=true
  source.playsInline=true
  try{
    await waitFor(source,'loadeddata',()=>{source.src=url;source.load()})
    const count=Math.ceil(duration*EYE_HZ)
    let found=0
    for(let i=0;i<count;i++){
      if(!progress(i,count))break
      const t=start+i/EYE_HZ
      if(t!==source.currentTime)await waitFor(source,'seeked',()=>{source.currentTime=t})
      const results=detector.detect(source).faceLandmarks
      if(results.length!==1)continue
      const f=features(results[0],source.videoWidth,source.videoHeight)
      if(f){frames[i]=f;found++}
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
    c.drawImage(video,x-cx*scale,y-cy*scale,vw*scale,vh*scale)
    c.fillStyle='#0a0f16dd';c.fillRect(half*w/2,0,103,21)
    c.fillStyle=half?'#ffb761':'#53eaff';c.font='12px monospace'
    c.fillText((half?'左目 ':'右目 ')+frame[openness].toFixed(3),half*w/2+9,15)
    if(frame[half?9:7]!=null){
      const px=x+(p[iris*2]*vw-cx)*scale,py=y+(p[iris*2+1]*vh-cy)*scale
      const hue=half?'#ffb761':'#53eaff'
      c.strokeStyle=hue;c.lineWidth=1.5
      const outer=(iris+1)*2
      const radius=Math.max(5,Math.hypot((p[outer]-p[iris*2])*vw,(p[outer+1]-p[iris*2+1])*vh)*scale)
      c.shadowColor='#041524';c.shadowBlur=3
      for(let j=0;j<4;j++){
        const a=j*Math.PI/2
        c.beginPath();c.arc(px,py,radius+5,a+.12,a+1.45);c.stroke()
      }
      c.beginPath()
      for(let j=1;j<=4;j++){
        const i=(iris+j)*2
        const dx=x+(p[i]*vw-cx)*scale,dy=y+(p[i+1]*vh-cy)*scale
        c.moveTo(dx-2,dy);c.lineTo(dx+2,dy);c.moveTo(dx,dy-2);c.lineTo(dx,dy+2)
      }
      c.stroke()
      c.beginPath();c.arc(px,py,4,0,Math.PI*2);c.stroke()
      c.fillStyle=hue;c.fillRect(px-1,py-1,2,2)
    }
    c.restore()
  }
}
