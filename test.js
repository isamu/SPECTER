const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {measure,quiet}=require('./audio')
const buf=execFileSync('ffmpeg',['-loglevel','error','-i','sample.mp4','-ar','16000','-ac','1','-f','f32le','-'])
const samples=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)
const d=measure(samples)
const gaps=quiet(d.levels,-40)
assert.equal(gaps.length,1)
assert.ok(Math.abs(gaps[0][0]-2)<.05 && Math.abs(gaps[0][1]-7.6)<.05)
assert.equal(d.pitches[20],200)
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
const metrics=features(face,1000,500)
assert.ok(Math.abs(metrics[0]-.25)<1e-6)
assert.ok(Math.abs(metrics[3]-.1)<1e-6)
assert.ok(Math.abs(metrics[4]-.05)<1e-6)
face[159].y=.55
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
