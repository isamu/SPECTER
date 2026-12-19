const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {measure,quiet}=require('./audio')
const buf=execFileSync('ffmpeg',['-loglevel','error','-i','sample.mp4','-ar','16000','-ac','1','-f','f32le','-'])
const samples=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)
const d=measure(samples)
const gaps=quiet(d.levels,-40)
assert.equal(gaps.length,1)
assert.ok(Math.abs(gaps[0][0]-2)<.05 && Math.abs(gaps[0][1]-7.6)<.05)
assert.ok(Math.abs(d.pitches[20]-200)<=.2) // AAC compression and resampling
assert.equal(d.pitches[200],null)
assert.deepEqual(quiet(Array(14).fill(-70),-40),[])
assert.deepEqual(quiet(Array(15).fill(-70),-40),[[0,.3]])
console.log('OK',gaps)
const {features}=require('./mesh')
const face=Array.from({length:478},()=>({x:.5,y:.5}))
for(const [a,b,t,u,i] of [[33,133,159,145,468],[362,263,386,374,473]]){
  face[a].x=.2;face[b].x=.4;face[t].y=.45;face[u].y=.55
  face[i]={x:.32,y:.52}
}
for(const [a,b] of [[160,144],[158,153],[385,380],[387,373]]){
  face[a].y=.45;face[b].y=.55
}
const metrics=features(face,1000,500)
assert.ok(Math.abs(metrics[0]-.25)<1e-6)
assert.ok(Math.abs(metrics[3]-.1)<1e-6)
assert.ok(Math.abs(metrics[4]-.05)<1e-6)
face[159].y=.55
assert.ok(Math.abs(features(face,1000,500)[6]-.25)<1e-6)
face[160].y=face[158].y=.55
assert.equal(features(face,1000,500)[3],null)
console.log('Eye geometry OK')
const {blinkEvents}=require('./ocular')
const series=Array.from({length:25},(_,i)=>{
  const open=i>=9&&i<12?.06:.28
  return [open,null,null,null,null,open,open]
})
assert.deepEqual(blinkEvents(series,25),[{begin:9,low:9,end:12}])
series[10][5]=.3
series[9][5]=.3
series[11][5]=.3
assert.deepEqual(blinkEvents(series,25),[])
series[9][5]=series[11][5]=.06
delete series[10]
assert.deepEqual(blinkEvents(series,25),[])
assert.equal(features(face,1000,500)[7],null)
assert.ok(Math.abs(metrics[9]-.1)<1e-6)
console.log('Blink sequence OK')
const {region,selectFace}=require('./optics')
const area=region(1280,720,2,.5,0)
assert.equal(area.x,460)
assert.equal(area.height,360)
const target=Array.from({length:478},()=>({x:.5,y:.5}))
const other=Array.from({length:478},()=>({x:.2,y:.35}))
assert.deepEqual(selectFace([other,target],area,1280,720)[1],{x:.5,y:.25})
assert.equal(selectFace([],area,1280,720),null)
console.log('Crop and multi-face selection OK')

// One corrupt eyelid landmark, one distractor, a cut and asymmetric eye openings.
const person=(x,width)=>{
  const p=Array.from({length:478},()=>({x,y:.5}))
  p[234].x-=width/2;p[454].x+=width/2
  return p
}
const full=region(1280,720,1,.5,.5)
const prior=person(.32,.18),next=person(.34,.17),bystander=person(.5,.18)
assert.equal(selectFace([bystander,next],full,1280,720,prior)[1].x,.34)
const {samePosition}=require('./optics')
assert.ok(!samePosition(prior,bystander,1280,720))
for(const hz of [25,50]){
  const asymmetric=Array.from({length:hz},(_,i)=>{
    const m=i>=hz*.4 && i<hz*.52?.22:1
    return [.24*m,null,null,null,null,.16*m,.32*m]
  })
  const events=blinkEvents(asymmetric,hz,hz)
  assert.equal(events.length,1)
  assert.equal((events[0].end-events[0].begin)/hz,.12)
  asymmetric[events[0].low].cut=true
  assert.equal(blinkEvents(asymmetric,hz,hz).length,0)
}
console.log('Continuity, cut and 120 ms blink at 25/50 Hz OK')
let oldError=0,error=0
for(let n=0;n<100;n++){
  const hz=82.317+n*3.103
  const signal=Float32Array.from({length:640},(_,i)=>.4*Math.sin(i*hz*2*Math.PI/16000))
  const pitch=measure(signal).pitches[0]
  assert.ok(pitch!==null)
  oldError+=Math.abs(hz-Number((16000/Math.round(16000/hz)).toFixed(1)))
  error+=Math.abs(hz-pitch)
}
console.log('100 pure tones, mean absolute pitch error (Hz)',(oldError/100).toFixed(4),'→',(error/100).toFixed(4))
assert.ok(error/100<.05)
