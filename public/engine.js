import Stretch from './SignalsmithStretch.mjs'

const ctx = new AudioContext({sampleRate:44100})
const music = ctx.createGain(), master = ctx.createGain(), ambient = ctx.createGain()
const limiter = ctx.createDynamicsCompressor()
limiter.threshold.value = -3
limiter.knee.value = 3
limiter.ratio.value = 18
limiter.attack.value = .002
limiter.release.value = .12
ambient.connect(master)
music.connect(master)
master.connect(limiter).connect(ctx.destination)

let stretch, loadingStretch, sources = [], bg, start, offset = 0, speed = 1, buffers = [], env
let levels = [], transposition = 0
let volume = 1, bgGain = 0
function ramp(node, value) {
  node.gain.setTargetAtTime(value,ctx.currentTime,.009)
}
function source(buffer, destination, repeat=false) {
  const node = ctx.createBufferSource()
  node.buffer = buffer
  node.loop = repeat
  node.connect(destination)
  return node
}
function beginAmbient() {
  if (bg) bg.stop()
  bg = null
  if (env && audio.playing) {
    bg = source(env,ambient,true)
    bg.start(0,(audio.position/speed)%env.duration)
  }
}
function setPitch() {
  const shift = transposition - 12*Math.log2(speed)
  if (stretch && Math.abs(shift) > .001) {
    music.disconnect()
    music.connect(stretch)
    stretch.schedule({active:true,semitones:shift})
  } else {
    music.disconnect()
    music.connect(master)
    stretch?.stop()
  }
}
function prepareStretch() {
  if(!loadingStretch){
    loadingStretch=Stretch(ctx).then(node=>{
      stretch=node
      stretch.connect(master)
      setPitch()
    })
  }
  return loadingStretch
}
export const audio = {
  async decode(response) {
    if (!response.ok) throw new Error((await response.json().catch(()=>null))?.error || '读取音频失败')
    return ctx.decodeAudioData(await response.arrayBuffer())
  },
  get playing() { return sources.length>0 },
  get waveform() { return {buffers,levels,volume,bg:env,bgGain,speed} },
  get duration() { return buffers[0]?.duration || 0 },
  get position() {
    return Math.min(this.duration,offset+(this.playing ? (ctx.currentTime-start)*speed : 0))
  },
  async resume() {
    await ctx.resume()
    if(transposition || speed!==1)await prepareStretch()
  },
  pause(){
    offset=this.position
    sources.forEach(s=>s.node.stop())
    sources=[]
    beginAmbient()
    return offset
  },
  play() {
    if (!buffers.length || this.playing) return
    if (offset>=this.duration) offset=0
    start=ctx.currentTime
    sources=buffers.map((buffer,i)=>{
      const gain=ctx.createGain()
      gain.gain.value=levels[i] ?? 1
      gain.connect(music)
      const node=source(buffer,gain)
      node.playbackRate.value=speed
      node.start(start,offset)
      return {node,gain}
    })
    beginAmbient()
  },
  seek(seconds){
    const resume=this.playing
    this.pause()
    offset=Math.max(0,Math.min(this.duration,seconds))
    if(resume) this.play()
  },
  replace(list){
    const resume=this.playing
    this.pause()
    buffers=list
    if(resume) this.play()
  },
  tune(rate,pitch) {
    if(rate===speed && pitch===transposition)return
    const retime=rate!==speed
    offset=this.position
    start=ctx.currentTime
    speed=rate
    transposition=pitch
    sources.forEach(s=>s.node.playbackRate.value=speed)
    if(retime)beginAmbient()
    if(!stretch && ctx.state==='running' && (pitch || rate!==1)){
      prepareStretch().catch(()=>window.dispatchEvent(new Event('stretcherror')))
    }
    setPitch()
  },
  mix(values,output,background){
    levels=values
    volume=output
    bgGain=background
    sources.forEach((s,i)=>ramp(s.gain,levels[i] ?? 1))
    ramp(master,volume)
    ramp(ambient,background)
  },
  environment(buffer) {
    env=buffer
    beginAmbient()
  }
}
