'use strict'
const $=id=>document.getElementById(id), v=document.querySelector('video')
const chart=$('chart'), marks=[], buttons=[]
const names=['質問の終了','最初の発声','回答本体の開始']
let file, data, start=0, duration=0, gaps=[], busy=false, endPreview=null
const say=s=>$('status').textContent=s
const fmt=t=>t.toFixed(2)+' s'
function seek(t){
  if(!Number.isFinite(v.duration))return
  v.pause()
  endPreview=null
  v.currentTime=Math.max(0,Math.min(v.duration,t))
}
function update(){
  buttons.forEach((b,i)=>{b.disabled=marks[i]==null;b.textContent=b.disabled?'—':fmt(marks[i])})
  for(const [i,key] of [[1,'first'],[2,'answer']]){
    const d=marks[i]-marks[0]
    $(key).textContent=isNaN(d)?'—':d<0?'順序を確認':fmt(d)
  }
  draw()
}
names.forEach((name,i)=>{
  const row=document.createElement('div'), set=document.createElement('button'), jump=document.createElement('button')
  row.className='marker'
  set.textContent='＋  '+name
  set.onclick=()=>{if(v.readyState){seek(v.currentTime);marks[i]=v.currentTime;update()}}
  jump.onclick=()=>seek(marks[i])
  buttons.push(jump)
  row.append(set,jump)
  $('markers').append(row)
})
$('reset').onclick=()=>{marks.length=0;update()}
$('back').onclick=()=>seek(v.currentTime-.1)
$('next').onclick=()=>seek(v.currentTime+.1)
$('pick').onclick=()=>$('file').click()
$('drop').onclick=e=>{if(v.hidden)$('file').click()}
$('file').onchange=e=>{loadFile(e.target.files[0]);e.target.value=''}
window.ondragover=e=>{e.preventDefault();$('drop').classList.add('over')}
window.ondragleave=()=>$('drop').classList.remove('over')
window.ondrop=e=>{e.preventDefault();window.ondragleave();loadFile(e.dataTransfer.files[0])}
function framing(){
  return {zoom:+$('zoom').value||1,x:+$('panX').value/100,y:+$('panY').value/100}
}
function refreshFraming(){
  const view=framing()
  const cropped=view.zoom>1
  $('panX').disabled=$('panY').disabled=!cropped
  if(data?.mesh)data=null
  if(!data){gaps=[];eventList(null);$('save').disabled=true;$('pauses').replaceChildren()}
  if(file)say('範囲を確認して解析開始を押してください')
  draw()
}
for(const id of ['zoom','panX','panY'])$(id).oninput=refreshFraming
$('hearing').onclick=()=>{
  $('zoom').value='1.5'
  $('panX').value=50
  $('panY').value=3
  if(v.duration>15.39){$('start').value=9.54;$('length').value=5.8;seek(9.54)}
  refreshFraming()
}
$('theater').onchange=draw
function loadFile(f){
  if(!f||busy)return
  if(f.size>2**31)return say('2 GB 以下の動画を選んでください')
  file=f
  $('zoom').value=1
  $('panX').value=$('panY').value=50
  $('panX').disabled=$('panY').disabled=true
  clearStrip();endPreview=null
  data=null
  eventList(null)
  gaps=[]
  $('start').value=0
  $('save').disabled=$('run').disabled=true
  $('name').textContent=f.name
  $('empty').hidden=true
  v.hidden=false
  URL.revokeObjectURL(v.src)
  v.src=URL.createObjectURL(f)
  v.defaultPlaybackRate=+$('speed').value
  v.playbackRate=v.defaultPlaybackRate
  $('reset').click()
  say('読み込み中…')
}
v.onerror=()=>say('再生できません。H.264 / AAC の MP4 をお試しください')
v.onloadedmetadata=()=>{
  $('length').value=Math.min(60,Math.ceil(v.duration))
  $('run').disabled=false
  say('開始秒と長さを選んで解析してください')
  if(file.demo)$('run').click()
}
$('demo').onclick=async()=>{
  if(busy)return
  const blob=new Blob([Uint8Array.from(atob(sample),c=>c.charCodeAt(0))])
  const f=new File([blob],'DEMO · 200 Hz.mp4',{type:'video/mp4'})
  f.demo=true
  loadFile(f)
}
let cancelled=false
$('stop').onclick=()=>{cancelled=true}
$('show').onchange=draw
$('focus').onclick=()=>{
  const on=document.body.classList.toggle('focus')
  $('focus').setAttribute('aria-pressed',String(on))
  $('focus').textContent=on?'標準に戻す':'目元を拡大'
  draw()
}
$('speed').onchange=()=>v.playbackRate=+$('speed').value
$('stepPrev').onclick=()=>seek(v.currentTime-1/EYE_HZ)
$('stepNext').onclick=()=>seek(v.currentTime+1/EYE_HZ)
async function browserAudio(){
  const ctx=new OfflineAudioContext(1,1,16000)
  const buffer=await ctx.decodeAudioData(await file.arrayBuffer())
  const samples=new Float32Array(Math.ceil(duration*16000))
  for(let c=0;c<buffer.numberOfChannels;c++){
    const channel=buffer.getChannelData(c).subarray(Math.round(start*16000))
    for(let i=0;i<Math.min(channel.length,samples.length);i++)samples[i]+=channel[i]/buffer.numberOfChannels
  }
  const result={levels:[],pitches:[],frames:{},status:'音声解析完了'}
  for(let p=0;p<samples.length;p+=16000){
    const part=measure(samples.subarray(p,p+16320))
    result.levels.push(...part.levels.slice(0,50))
    result.pitches.push(...part.pitches.slice(0,50))
    await new Promise(resolve=>setTimeout(resolve,0))
  }
  return result
}
$('run').onclick=async()=>{
  if(busy)return
  const t=+$('start').value, len=+$('length').value
  if(!(t>=0&&t<v.duration&&len>0&&len<=180))return say('動画内の開始秒と180秒以内の長さを指定してください')
  busy=true
  for(const id of ['zoom','panX','panY','hearing'])$(id).disabled=true
  $('run').disabled=$('save').disabled=true
  start=t
  duration=Math.min(len,v.duration-start)
  data=null
  eventList(null)
  gaps=[]
  $('pauses').replaceChildren()
  seek(start)
  clearStrip()
  draw()
  say('解析中…')
  try{
    const useMesh=$('face').checked&&!file.demo
    try{data=await browserAudio()}
    catch(error){
      if(!useMesh)throw error
      data={levels:[],pitches:[],frames:{},status:'音声なし'}
    }
    data.mesh=useMesh
    if(useMesh){
      cancelled=false
      $('stop').hidden=false
      say('MediaPipe を読み込み中…')
      try{
        data.status=await analyzeMesh(v.src,start,duration,data.frames,(i,n)=>{
          if(i%5===0){say('顔解析 '+Math.floor(100*i/n)+'%');draw()}
          return !cancelled
        },framing())
        if(cancelled)data.status='中止 ・ '+data.status
      }catch(error){
        console.error(error)
        data.status='顔解析に失敗しました。ネット接続とブラウザを確認してください'
      }finally{$('stop').hidden=true}
      if(!data.levels.length)data.status+=' ・ 音声なし'
    }
    data.faces=Array.from({length:Math.ceil(duration*EYE_HZ)},(_,i)=>data.frames[i])
    data.events=blinkEvents(data.frames,Math.ceil(duration*EYE_HZ))
    data.blinkSamples=new Set()
    for(const e of data.events)for(let j=e.begin;j<e.end;j++)data.blinkSamples.add(j)
    if(Object.keys(data.frames).length)eventList(data.events)
    $('save').disabled=false
    say(file.demo?'合成音デモ ・ 2.0〜7.6 秒が静音の設定です':data.status)
    refresh()
    thumbnails(start,start+duration)
  }catch(e){say('解析できません。音声付き MP4 を確認してください。'+e.message)}
  finally{
    busy=false;$('run').disabled=$('zoom').disabled=$('hearing').disabled=false
    $('panX').disabled=$('panY').disabled=framing().zoom===1
  }
}
function refresh(){
  $('db').textContent=$('limit').value
  if(!data)return
  gaps=quiet(data.levels,+$('limit').value)
  $('pauses').replaceChildren()
  if(!gaps.length)$('pauses').textContent='該当なし'
  gaps.forEach(([a,b])=>{
    const btn=document.createElement('button')
    btn.textContent=fmt(start+a)+' → '+fmt(start+b)+'　('+fmt(b-a)+')'
    btn.onclick=()=>{thumbnails(start+a-.4,start+b+.4);seek(start+a-.6);endPreview=start+b+.6;v.play()}
    $('pauses').append(btn)
  })
  draw()
}
$('limit').oninput=refresh
function context(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,r=devicePixelRatio
  canvas.width=w*r;canvas.height=h*r
  const c=canvas.getContext('2d')
  c.scale(r,r)
  return [c,w,h]
}
const left=100
function draw(){
  $('clock').textContent=fmt(v.currentTime)
  const [o,ow,oh]=context($('overlay'))
  const meshMode=data?.mesh

  const [c,w,h]=context(chart), span=w-left-22
  const x=t=>left+span*t/duration
  const now=v.currentTime-start
  const frame=now>=0&&now<duration?data?.frames[Math.round(now*EYE_HZ)]:null
  drawScope(...context($('scope')),data?.frames,Math.round(now*EYE_HZ))
  $('eyes').hidden=!frame
  $('eyeMsg').textContent=data?.mesh?'この位置に両目のデータなし':'両目の検出待ち'
  $('eyeMsg').hidden=!!frame
  $('track').textContent=frame?'◉  MESH  /  478':file?'◇  VIDEO':'◇  FACE MESH'
  $('readout').hidden=!data||now<0||now>=duration
  const pitch=data?.pitches[Math.round(now*50)]
  const gap=gaps.find(([a,b])=>now>=a&&now<b)
  $('readout').textContent=gap?'静音  '+fmt(now-gap[0]):pitch?'F0  '+pitch+' Hz':'F0  —'
  if(frame && frame[3]!=null)$('readout').textContent+='\nIRIS  '+frame[3].toFixed(3)+' / '+frame[4].toFixed(3)
  if(frame && v.readyState>=2)eyeDetail(...context($('eyes')),v,frame)
  const view=framing()
  if(v.videoWidth && v.readyState>=2){
    const area=region(v.videoWidth,v.videoHeight,view.zoom,view.x,view.y)
    const scale=Math.min(ow/area.width,oh/area.height)
    const fw=area.width*scale,fh=area.height*scale
    o.save()
    o.translate((ow-fw)/2,(oh-fh)/2)
    if(view.zoom>1){
      o.fillStyle='#02070e';o.fillRect(-ow,-oh,ow*2,oh*2)
      o.drawImage(v,area.x,area.y,area.width,area.height,0,0,fw,fh)
    }
    o.beginPath();o.rect(0,0,fw,fh);o.clip()
    if($('theater').checked && frame){
      const vignette=o.createRadialGradient(fw/2,fh/2,0,fw/2,fh/2,Math.max(fw,fh)*.65)
      vignette.addColorStop(0,'#00152700');vignette.addColorStop(1,'#00111ee8')
      o.fillStyle=vignette;o.fillRect(0,0,fw,fh)
    }
    if(frame && $('show').checked){
      o.translate(-area.x*scale,-area.y*scale)
      paintMesh(o,v.videoWidth*scale,v.videoHeight*scale,frame,v.currentTime)
    }
    o.restore()
  }
  if(v.controls!==(view.zoom===1))v.controls=view.zoom===1
  $('position').value=v.duration?v.currentTime/v.duration*1000:0
  $('play').textContent=v.paused?'▶ 再生':'Ⅱ 停止'
  c.font='12px monospace'
  const ticks=w<600?4:10
  for(let j=0;j<=ticks;j++){
    const pos=left+j*span/ticks
    c.fillStyle='#243345';c.fillRect(pos,20,1,h-20)
    c.fillStyle='#8da5b9';c.fillText((start+duration*j/ticks).toFixed(1),pos-12,12)
  }
  if(data)for(const [a,b] of gaps){c.fillStyle='#ffc8701a';c.fillRect(x(a),20,x(b)-x(a),h-20)}
  for(const event of data?.events||[]){
    c.fillStyle='#ffb76144'
    c.fillRect(x(event.begin/EYE_HZ),20,Math.max(2,x(event.end/EYE_HZ)-x(event.begin/EYE_HZ)),h-20)
  }
  const faces=data?.faces??[]

  const rows=[
    ['音量','#5ce5bf',data?.levels,-70,0,' dBFS'],
    ['音高','#71b5ff',data?.pitches,65,400,' Hz'],
    ['目の開き','#bd9bff',faces.map(f=>f?.[0]),0,.7,''],
    ['口の開き','#ffb576',faces.map(f=>f?.[1]),0,1,''],
    ['虹彩 ↔','#ff87a9',faces.map(f=>f?.[3]),-.35,.35,''],
    ['虹彩 ↕','#ffe073',faces.map(f=>f?.[4]),-.25,.25,'']
  ]
  rows.slice(0,meshMode||!data?6:2).forEach(([label,color,values,min,max,unit],j)=>{
    const step=(h-22)/(meshMode||!data?6:2),base=18+(j+1)*step,rate=j<2?50:EYE_HZ
    c.fillStyle='#22303f';c.fillRect(left,base,span,1)
    c.fillStyle=color;c.fillText(label,2,base-30)
    const val=values?.[Math.round(now*rate)]
    c.fillText(val==null?'—':val.toFixed(j<2?1:3)+unit,2,base-10)
    if(!data){
      c.fillStyle='#284553'
      for(let k=0;k<span;k+=6)c.fillRect(left+k,base-step/2,2,1)
    }
    c.strokeStyle=color;c.lineWidth=1.5;c.beginPath()
    let connect=false
    values?.forEach((value,i)=>{
      if(value==null){connect=false;return}
      const y=base-(step-9)*Math.min(1,Math.max(0,(value-min)/(max-min)))
      const pos=x(i/rate)
      if(connect)c.lineTo(pos,y)
      else {c.moveTo(pos,y);c.fillRect(pos,y,2,2)}
      connect=true
    })
    c.stroke()
  })
  if(!data)return
  for(const [i,t] of [...marks,v.currentTime].entries()){
    if(!(t>=start&&t<=start+duration))continue
    c.fillStyle=i===marks.length?'#fff':'#ff9e76'
    c.fillRect(x(t-start),20,1.5,h-20)
    if(i<marks.length)c.fillText(i+1,x(t-start)+3,32)
  }
}
chart.onclick=e=>{if(data)seek(start+duration*Math.min(1,Math.max(0,(e.offsetX-left)/(chart.clientWidth-left-22))))}
v.ontimeupdate=()=>{if(endPreview!=null&&v.currentTime>=endPreview){v.pause();endPreview=null}draw()}
$('position').oninput=()=>seek(v.duration*+$('position').value/1000)
$('play').onclick=()=>{if(file){if(v.paused)v.play();else v.pause()}}
v.onpause=v.onplay=v.onloadeddata=v.onseeked=draw
let lastFrame=-1, videoCallback
function followFrame(){
  const index=Math.round((v.currentTime-start)*EYE_HZ)
  if((data?.mesh||framing().zoom>1) && index!==lastFrame){lastFrame=index;draw()}
  if(!v.paused&&!v.ended)videoCallback=v.requestVideoFrameCallback(followFrame)
}
if(v.requestVideoFrameCallback)v.onplaying=()=>{
  if(videoCallback!=null)v.cancelVideoFrameCallback(videoCallback)
  videoCallback=v.requestVideoFrameCallback(followFrame)
}
window.onresize=draw
$('save').onclick=()=>{
  const rows=['seconds,dBFS,pitch_Hz,eye_ratio,mouth_ratio,iris_x,iris_y,left_eye,right_eye,right_x,right_y,left_x,left_y,blink_candidate,quiet_threshold_dBFS,question_end,first_voice,answer_start']
  for(let i=0;i<Math.ceil(duration*50);i++){
    const db=data.levels[i]
    const f=data.frames[i/2]
    rows.push([(start+i/50).toFixed(3),db,data.pitches[i],f?.[0],f?.[1],f?.[3],f?.[4],f?.[5],f?.[6],f?.[7],f?.[8],f?.[9],f?.[10],f?Number(data.blinkSamples.has(i/2)):'',$('limit').value,marks[0],marks[1],marks[2]].join(','))
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}))
  a.download='specter.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
update()

// A separate decoder keeps thumbnail seeking independent of playback.
let stripVideo
function clearStrip(){
  if(stripVideo){
    stripVideo.onseeked=null
    stripVideo.removeAttribute('src')
    stripVideo.load()
    stripVideo=null
  }
  $('strip').replaceChildren()
}
function thumbnails(a,b){
  clearStrip()
  const source=document.createElement('video')
  stripVideo=source
  source.muted=true
  source.playsInline=true
  const first=Math.max(0,a), last=Math.min(v.duration-.01,b)
  let i=0
  source.onloadedmetadata=()=>{if(source===stripVideo)source.currentTime=first}
  source.onseeked=()=>{
    if(source!==stripVideo)return
    const time=source.currentTime
    const button=document.createElement('button'), canvas=document.createElement('canvas')
    canvas.width=240;canvas.height=135
    const scale=Math.min(240/source.videoWidth,135/source.videoHeight)
    const w=scale*source.videoWidth,h=scale*source.videoHeight
    canvas.getContext('2d').drawImage(source,(240-w)/2,(135-h)/2,w,h)
    button.append(canvas,fmt(time))
    button.onclick=()=>seek(time)
    $('strip').append(button)
    if(++i<8)source.currentTime=first+(last-first)*i/7
  }
  source.src=v.src
}

// Decorative wireframe in the empty player. No measurements are shown here.
function preview(){
  const c=$('model').getContext('2d')
  c.translate(310,260);c.scale(.94,.94)
  function line(x,y,u,v,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath()
    c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  for(const sx of [-1,1])for(const sy of [-1,1]){
    line(sx*235,sy*204,sx*195,sy*204,'#50dbcc',3)
    line(sx*235,sy*204,sx*235,sy*164,'#50dbcc',3)
  }
  for(let i=0;i<120;i++){
    const a=i*Math.PI/60,b=a+.038
    const u=Math.cos(a),v=Math.sin(a)
    line(u*254,v*254,u*(i%5?258:265),v*(i%5?258:265),'#31768b',2)
    if(i%30<19){
      c.beginPath();c.arc(0,0,247,a,b);c.strokeStyle=i%30<3?'#ffb761':'#55defc';c.lineWidth=2;c.stroke()
    }
  }
  let prev=[]
  for(let j=0;j<=30;j++){
    const row=[]
    for(let i=-12;i<=12;i++){
      const a=(i+.38*(j%2))*Math.PI/25,t=j*Math.PI/30
      const x=Math.sin(a)*Math.sin(t)*170*(1-.17*Math.max(0,-Math.cos(t)))
      const y=-225*Math.cos(t)
      const bump=(u,v,w,h)=>Math.exp(-(((Math.abs(x)-u)/w)**2+((y-v)/h)**2))
      const z=65*bump(0,32,27,65)-34*bump(65,-35,44,30)+21*bump(0,105,62,18)
      const p=[x+.18*z,y+.48*z+12*Math.cos(a)]
      row.push(p)
      const k=i+12
      for(const q of [row[k-1],prev[k],prev[k+(j%2?1:-1)]]){
        if(q)line(...p,...q,'rgba(91,243,224,.42)',1.1)
      }
      c.fillStyle='#89ffec';c.fillRect(p[0]-1,p[1]-1,2,2)
    }
    prev=row
  }
  for(const x of [-66,66]){
    c.beginPath();c.moveTo(x-42,-35);c.quadraticCurveTo(x,-70,x+42,-35)
    c.quadraticCurveTo(x,-8,x-42,-35);c.fillStyle='#08252e';c.fill();c.strokeStyle='#74fff0';c.lineWidth=2;c.stroke()
    c.beginPath();c.arc(x,-36,13,0,Math.PI*2);c.stroke()
    line(x-7,-36,x+7,-36,'#ffbc62',3);line(x,-43,x,-29,'#ffbc62',3)
  }
  c.beginPath();c.moveTo(-49,112);c.quadraticCurveTo(0,101,49,112)
  c.quadraticCurveTo(0,138,-49,112);c.stroke()
}
preview()
