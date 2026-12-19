// Smoke-test the single file without requesting the external model.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const page=fs.readFileSync('SPECTER.html','utf8')
const el=()=>({style:{},append(){},replaceChildren(){},setAttribute(){},
  getContext(){return new Proxy({},{get:()=>()=>({addColorStop(){}})})},clientWidth:400,clientHeight:320,currentTime:0})
const els=Object.fromEntries([...page.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],el()]))
const ctx=vm.createContext({window:{},document:{getElementById:id=>els[id],querySelector:el,
  body:{classList:{toggle:()=>true}},createElement:el},devicePixelRatio:1})
for(const m of page.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],ctx)
assert.equal(els.clock.textContent,'0.00 s')
els.show.checked=true
vm.runInContext(`
v.readyState=3;v.videoWidth=1280;v.videoHeight=720
duration=2;edges=[];contours=[]
const mockFrame=[.3,.1,new Float32Array(956).fill(.4),0,0,.3,.3,0,0,0,0]
data={mesh:true,frames:{0:mockFrame},faces:[mockFrame],levels:[],pitches:[]}
eventList([{begin:3,end:6,low:4}])
draw()
`,ctx)
assert.equal(els.eyes.hidden,false)
els.focus.onclick()
assert.equal(els.focus.textContent,'標準に戻す')
vm.runInContext('v.currentTime=1;draw()',ctx)
assert.equal(els.eyes.hidden,true)
console.log('UI smoke test OK')
els.theater.checked=true
els.panX.value=els.panY.value=50
els.zoom.value=1.5
vm.runInContext(`
EYE_HZ=50
data.frames[1]=mockFrame
data.coverage=83
draw(.02)
`,ctx)
assert.equal(els.eyes.hidden,false)
assert.equal(els.clock.textContent,'0.02 s')
assert.equal(els.coverage.textContent,'83%')
assert.equal(els.density.textContent,'50 Hz')
els.studio.onclick()
assert.equal(els.studio.textContent,'設定を表示')
console.log('50 Hz frame clock and studio view OK')
