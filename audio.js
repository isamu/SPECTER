// Normalized autocorrelation of a 40 ms window, 65–400 Hz.
function measure(samples) {
  const levels=[], pitches=[], x=new Float64Array(640), r=new Float64Array(248)
  for(let p=0;p<samples.length;p+=320){
    const n=Math.min(640,samples.length-p)
    let mean=0, power=0, pitch=null
    for(let i=0;i<n;i++) mean+=samples[p+i]/n
    for(let i=0;i<n;i++){x[i]=samples[p+i]-mean; power+=x[i]*x[i]}
    const db=10*Math.log10(Math.max(1e-10,power/n))
    levels.push(+db.toFixed(1))
    if(db>-55 && n===640){
      let best=.65
      for(let k=39;k<248;k++){
        let sum=0, norm=0
        for(let i=k;i<640;i++){
          const a=x[i], b=x[i-k]
          sum+=a*b
          norm+=a*a+b*b
        }
        r[k]=2*sum/(norm||1)
        if(k>40 && r[k-1]>r[k-2] && r[k-1]>=r[k] && r[k-1]>=best){
          // Parabolic interpolation avoids quantizing the period to whole samples.
          const curvature=r[k-2]-2*r[k-1]+r[k]
          const offset=curvature?0.5*(r[k-2]-r[k])/curvature:0
          pitch=+(16000/(k-1+offset)).toFixed(1)
          best=r[k-1]/.93
        }
      }
    }
    pitches.push(pitch)
  }
  return {levels,pitches}
}
function quiet(levels,limit){
  const gaps=[]
  let start=0
  for(let i=0;i<=levels.length;i++){
    if(levels[i]<limit)continue
    if(i-start>=15)gaps.push([start/50,i/50])
    start=i+1
  }
  return gaps
}
if(typeof module!=='undefined')module.exports={measure,quiet}
