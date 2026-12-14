// The time axis is always the original song timeline. Accumulate actual stereo
// PCM extrema, including every sample. Work in batches so seeking stays responsive.
export async function envelope(buffers, gains, volume, bg, bgGain, rate, count, stale, region) {
  const n=buffers[0].length
  const mins=new Float32Array(count).fill(Infinity)
  const maxes=new Float32Array(count).fill(-Infinity)
  const channels=b=>[b.getChannelData(0),b.getChannelData(b.numberOfChannels-1)]
  const tracks=buffers.map((b,i)=>[...channels(b),gains[i],region?.levels[i] ?? 1]).filter(t=>t[2])
  const ambience=bg && bgGain ? channels(bg) : null
  const size=32768
  const left=new Float32Array(size),right=new Float32Array(size)
  let last=performance.now()
  for(let start=0;start<n;start+=size){
    const len=Math.min(size,n-start)
    left.fill(0);right.fill(0)
    for(const [l,r,g,level] of tracks){
      const a=region ? Math.round(region.a*44100)-start : len
      const b=region ? Math.round(region.b*44100)-start : len
      for(let j=0;j<len;j++){
        const gain=j>=a && j<b ? g*level : g
        left[j]+=l[start+j]*gain
        right[j]+=r[start+j]*gain
      }
    }
    if(ambience){
      const [l,r]=ambience
      for(let j=0;j<len;j++){
        const idx=Math.floor((start+j)/rate)%bg.length
        left[j]+=l[idx]*bgGain
        right[j]+=r[idx]*bgGain
      }
    }
    for(let j=0;j<len;j++){
      const bin=Math.floor((start+j)*count/n)
      mins[bin]=Math.min(mins[bin],left[j]*volume,right[j]*volume)
      maxes[bin]=Math.max(maxes[bin],left[j]*volume,right[j]*volume)
    }
    if(performance.now()-last>10){
      await new Promise(resolve=>setTimeout(resolve,0))
      if(stale())return null
      last=performance.now()
    }
  }
  return {mins,maxes}
}

export function timeline(container,base,played){
  let generation=0, timer, notice
  function progress(ratio){
    played.style.clipPath='inset(0 '+(100-ratio*100)+'% 0 0)'
  }
  function render(data,label){
    const id=++generation
    clearTimeout(timer)
    clearTimeout(notice)
    if(!data.buffers.length)return
    const labelNode=document.getElementById('waveLabel')
    notice=setTimeout(()=>{labelNode.textContent='计算波形…'},350)
    timer=setTimeout(async()=>{
      const w=container.clientWidth,h=container.clientHeight
      if(!w || !h)return
      const count=Math.min(data.buffers[0].length,Math.floor(w/2))
      const result=await envelope(data.buffers,data.levels,data.volume,data.bg,data.bgGain,data.speed,count,()=>id!==generation,data.region)
      if(!result || id!==generation)return
      clearTimeout(notice)
      const {mins,maxes}=result
      const scale=window.devicePixelRatio||1
      for(const [canvas,color] of [[base,'#999ba5'],[played,'#ffcb55']]){
        canvas.width=w*scale
        canvas.height=h*scale
        const c=canvas.getContext('2d')
        c.scale(scale,scale)
        c.fillStyle=color
        c.globalAlpha=.28
        c.fillRect(0,h/2,w,1/scale)
        c.globalAlpha=1
        for(let i=0;i<count;i++){
          const top=h/2*(1-maxes[i]),bottom=h/2*(1-mins[i])
          if(maxes[i]===0 && mins[i]===0)continue
          c.fillRect(i*w/count,top,Math.max(1,w/count-.42),Math.max(1/scale,bottom-top))
        }
      }
      labelNode.textContent=label
    },70)
  }
  return {progress,render}
}
