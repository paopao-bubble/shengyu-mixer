import icons from './icons.js'
import {audio} from './engine.js'
import {scenes,art} from './scenes.js'
import {timeline} from './waveform.js'

const $=id=>document.getElementById(id)
const all=s=>[...document.querySelectorAll(s)]
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([a,v])=>a+'="'+v+'"').join(' ')+'/>').join('')}</svg>`
all('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i))
const tracks=[
  ['vocals','人声','mic-vocal','#ffcb55'],['drums','鼓组','drum','#ff8c7c'],
  ['bass','贝斯','guitar-electric','#b299ff'],['guitar','吉他','guitar','#63d7b2'],
  ['piano','钢琴','piano','#76baff'],['other','其他','audio-lines','#ef94c0']
]
const keys=tracks.map(t=>t[0])
$('tracks').innerHTML=tracks.map(([id,name,glyph,color])=>`
  <div class="track" style="--tint:${color}">
   <div class="symbol">${icon(glyph)}</div><label for="${id}">${name}</label>
   <input type="range" aria-label="${name}音量" id="${id}" value="100" max="150">
   <output for="${id}">100%</output>
   <button data-mute aria-pressed="false" aria-label="${name}静音" title="静音">M</button>
   <button data-solo aria-pressed="false" aria-label="${name}独听" title="独听">S</button>
  </div>`).join('')
$('scenes').innerHTML=scenes.map(([key,title,color])=>`<button class="scene" style="--shade:${color}" value="${key}" aria-pressed="${!key}">${key?art(key):icon('ban')}${title}</button>`).join('')
let song, env='', envRequest=0, lastVolume=85, importing=false, saving=false, splitting=false, loadingEnv=false
let modes={}, edited={}, version=0, timer, pending=0
const on=el=>el.getAttribute('aria-pressed')==='true'
const press=(el,b)=>el.setAttribute('aria-pressed',String(b))
const val=id=>+$(id).value
const rows=all('.track')
const wave=timeline($('wave'),$('unplayed'),$('played'))
let formats=[]
let selection=null, anchor=null
const sliders=all('input[type=range]:not(#timeline)')
const switches=all('.track button,#loop')
const target=$('target')
for(const [key,label] of tracks)target.add(new Option(label,key))

function persist(){
  if(!song || importing)return
  try{
    const settings={
      values:Object.fromEntries(sliders.map(input=>[input.id,input.value])),
      buttons:switches.map(on), selection, env, modes:{...song.pendingModes,...modes}
    }
    localStorage.setItem('fine:'+song.id,JSON.stringify(settings))
    $('stored').textContent='本机已保存'
  }catch{
    $('stored').textContent='本机保存失败'
  }
}
function restore(){
  $('stored').textContent=''
  try{
    const saved=JSON.parse(localStorage.getItem('fine:'+song.id))
    if(!saved)return
    sliders.forEach(input=>input.value=saved.values[input.id]??input.defaultValue)
    switches.forEach((button,i)=>press(button,!!saved.buttons[i]))
    selection=saved.selection
    song.pendingModes=saved.modes
    if(saved.env)selectEnv(saved.env,true)
    $('stored').textContent='已恢复本机设置'
  }catch{ $('stored').textContent='恢复设置失败' }
}
function localLevel(key){
  return selection.mute[key]?0:(selection.volume[key]??100)/100
}
function regionSettings(){
  if(!selection)return null
  const {a,b,loop}=selection
  const levels=song.stems?keys.map(key=>localLevel('all')*localLevel(key)):[localLevel('all')]
  return {a,b,loop,levels}
}
function showTarget(){
  if(!selection)return
  $('localGain').value=selection.volume[target.value]??100
  press($('silent'),!!selection.mute[target.value])
}
function paintRange(a,b){
  $('region').hidden=false
  $('region').style.left=a/audio.duration*100+'%'
  $('region').style.width=(b-a)/audio.duration*100+'%'
}
function updateRegion(){
  $('tools').hidden=!selection
  $('hint').hidden=!!selection
  $('region').hidden=!selection
  if(selection){
    const {a,b,loop}=selection
    paintRange(a,b)
    $('begin').value=a
    $('end').value=b
    press($('repeat'),loop)
    showTarget()
  }
  audio.setRegion(regionSettings())
  renderWave()
  display()
  persist()
}
function picking(active){
  anchor=null
  press($('pick'),active)
  $('wave').classList.toggle('picking',active)
  $('hint').textContent=active?'拖动波形选择 A–B':'开启后拖动波形选取片段'
}
$('pick').onclick=()=>picking(!on($('pick')))
function point(event){
  const rect=$('wave').getBoundingClientRect()
  const seconds=(event.clientX-rect.left)/rect.width*audio.duration
  return Math.max(0,Math.min(Math.floor(audio.duration*100)/100,+seconds.toFixed(2)))
}
$('timeline').onpointerdown=e=>{
  if(!on($('pick')))return
  e.preventDefault()
  e.target.setPointerCapture(e.pointerId)
  anchor=point(e)
}
$('timeline').onpointermove=e=>{
  if(anchor===null)return
  const t=point(e)
  paintRange(Math.min(anchor,t),Math.max(anchor,t))
}
$('timeline').onpointercancel=()=>{picking(false);updateRegion()}
$('timeline').onpointerup=e=>{
  if(anchor===null)return
  const t=point(e)
  const a=Math.min(anchor,t), b=Math.max(anchor,t)
  picking(false)
  if(b>a){
    selection={volume:{},mute:{},loop:false,...selection,a,b}
  }
  updateRegion()
  if(b>a){audio.seek(a);display()}
}
$('begin').onchange=$('end').onchange=()=>{
  const a=val('begin'), b=val('end')
  if(a>=0 && b>a && b<=audio.duration)Object.assign(selection,{a,b})
  else toast('请确保起点早于终点，且在歌曲范围内')
  updateRegion()
}
target.onchange=showTarget
$('localGain').onchange=()=>{
  selection.volume[target.value]=Math.max(0,Math.min(150,val('localGain')))
  updateRegion()
}
$('silent').onclick=()=>{
  selection.mute[target.value]=!on($('silent'))
  updateRegion()
}
$('repeat').onclick=()=>{
  selection.loop=!selection.loop
  if(selection.loop)press($('loop'),false)
  updateRegion()
}
$('clear').onclick=()=>{selection=null;picking(false);updateRegion()}

function renderWave(){
  if(!song)return
  const data=audio.waveform
  const audible=rows.filter((_,i)=>data.levels[i]>0)
  const bg=data.bg && data.bgGain
  let label='原曲'
  if(song.stems)label=audible.length===1?audible[0].querySelector('label').textContent:audible.length?'混音':''
  if(bg)label=label?label+' + 环境音':'环境音'
  wave.render(data,data.volume && label ? label+'波形':'静音')
}
function toast(message,ms=3200){
  clearTimeout(timer)
  $('toast').textContent=message
  $('toast').hidden=false
  timer=setTimeout(()=>$('toast').hidden=true,ms)
}
function controls(){
  const ready=!!song?.stems
  for(const option of target.options)option.disabled=option.value!=='all' && !ready
  $('play').disabled=!song || importing
  $('save').disabled=!song || saving || importing || pending>0 || loadingEnv || !formats.length
  $('open').disabled=importing
  $('start').disabled=importing
  $('reset').disabled=!song
  all('.base input,.ambience button,.ambience input').forEach(el=>el.disabled=!song)
  $('balance').disabled=!ready
  $('tracks').classList.toggle('waiting',!ready)
  all('#tracks input,#tracks button,.options button').forEach(el=>el.disabled=!ready)
}
function levels(){
  if(!song?.stems) return [1]
  const solo=all('[data-solo]').some(on)
  const balance=val('balance')/100
  return rows.map((el,i)=>{
    const silent=on(el.querySelector('[data-mute]')) || (solo && !on(el.querySelector('[data-solo]')))
    const amount=Math.min(1,1+(i===0?-balance:balance))
    el.classList.toggle('silent',silent || amount===0)
    return silent ? 0 : val(keys[i])/100*amount
  })
}
function apply(){
  const b=val('balance'), p=val('pitch')
  const labels={
    rate:val('rate').toFixed(val('rate')*10%1?2:1)+'×',
    pitch:p===0?'正常':(p>0?'+':'')+p+' 半音',
    balance:b===0?'原唱':Math.abs(b)===100?(b<0?'纯人声':'纯伴奏'):(b<0?'伴奏 −':'人声 −')+Math.abs(b)+'%'
  }
  all('input[type=range]:not(#timeline)').forEach(input=>{
    const min=+input.min,max=+input.max||100
    input.style.setProperty('--fill',100*(+input.value-min)/(max-min)+'%')
    document.querySelector('output[for="'+input.id+'"]').value=labels[input.id] || input.value+'%'
  })
  $('volume').innerHTML=icon(val('master')?'volume-2':'volume-x')
  audio.tune(val('rate'),p)
  audio.mix(levels(),val('master')/100,val('ambient')/100)
  renderWave()
  persist()
}
all('input[type=range]:not(#timeline)').forEach(el=>{
  el.oninput=apply
  el.ondblclick=()=>{el.value=el.defaultValue;apply()}
})
all('.labels').forEach(group=>{
  const input=group.previousElementSibling
  Array.from(group.children).forEach((el,i)=>el.onclick=()=>{
    if(input.disabled)return
    input.value=+input.min+i*(input.max-input.min)/(group.childElementCount-1)
    apply()
  })
})
all('.track button').forEach(button=>button.onclick=()=>{
  press(button,!on(button))
  if(on(button)) press(button.parentNode.querySelector(button.hasAttribute('data-solo')?'[data-mute]':'[data-solo]'),false)
  apply()
})
$('volume').onclick=()=>{
  if(val('master')){lastVolume=val('master');$('master').value=0}
  else $('master').value=lastVolume
  apply()
}
$('loop').onclick=()=>{
  press($('loop'),!on($('loop')))
  if(selection?.loop){selection.loop=false;updateRegion()}
  persist()
}
const stamp=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
function display(){
  const now=audio.position, total=audio.duration
  const ratio=total?now/total:0
  $('elapsed').textContent=stamp(now)
  $('duration').textContent=stamp(total)
  $('timeline').max=total||1
  $('timeline').value=now
  $('cursor').style.left=ratio*100+'%'
  wave.progress(ratio)
  const label=audio.playing?'暂停':'播放'
  if($('play').ariaLabel!==label){
    $('play').innerHTML=icon(audio.playing?'pause':'play')
    $('play').ariaLabel=label
  }
}
new ResizeObserver(()=>{renderWave();display()}).observe($('wave'))
window.addEventListener('stretcherror',()=>toast('当前浏览器不支持实时变调，请使用新版 Edge 或 Chrome'))
setInterval(()=>{
  if(!audio.playing)return
  if(audio.position>=audio.duration){
    audio.pause()
    audio.seek(0)
    if(on($('loop')))audio.play()
  }
  display()
},40)
$('play').onclick=async()=>{
  if(audio.playing) audio.pause()
  else {
    try {await audio.resume()} catch(err){console.error(err); toast('当前浏览器不支持实时变调，请使用新版 Edge 或 Chrome')}
    audio.play()
  }
  display()
}
$('back').onclick=()=>{audio.seek(audio.position-10);display()}
$('next').onclick=()=>{audio.seek(audio.position+10);display()}
$('timeline').oninput=()=>{audio.seek(val('timeline'));display()}
document.onkeydown=e=>{
  if(e.code==='Space' && !$('exportDialog').open && !e.repeat && !e.target.matches('button:focus-visible')){
    e.preventDefault()
    $('play').click()
  }
}
async function selectEnv(key,restoring=false){
  const current=++envRequest
  loadingEnv=true
  controls()
  try{
    const buffer=key ? await audio.decode(await fetch('/sounds/'+key+'.ogg')):null
    if(current!==envRequest)return
    env=key
    persist()
    audio.environment(buffer)
    renderWave()
    all('.scene').forEach(el=>press(el,el.value===key))
    if(key && !restoring && val('ambient')===0){$('ambient').value=30;apply()}
  }catch(e){toast('环境音读取失败')}
  finally{if(current===envRequest){loadingEnv=false;controls()}}
}
all('.scene').forEach(el=>el.onclick=()=>selectEnv(el.value))
function useTracks(){
  if(!song?.stems)return
  audio.replace(song.stems.map((b,i)=>edited[keys[i]]||b))
  renderWave()
}
function markModes(){
  all('[data-track]').forEach(group=>{
    const mode=modes[group.dataset.track] || ''
    Array.from(group.children).forEach(el=>press(el,el.value===mode))
    const row=rows[keys.indexOf(group.dataset.track)]
    row.querySelector('label').textContent=({dance:'舞曲鼓',swing:'律动鼓',piano:'主钢琴',box:'八音盒'})[mode]||tracks[rows.indexOf(row)][1]
  })
}
all('[data-track] button').forEach(button=>button.onclick=async()=>{
  const group=button.parentElement, track=group.dataset.track
  if(on(button) || group.dataset.busy)return
  const task=version, mode=button.value
  group.dataset.busy='true'
  pending++
  controls()
  const oldLabel=button.textContent
  try{
    button.textContent='处理中…'
    const buf=mode ? await audio.decode(await fetch('/arrange/'+song.id+'/'+mode,{method:'POST'})):null
    if(task!==version)return
    modes[track]=mode
    persist()
    edited[track]=buf
    markModes()
    useTracks()
  }catch(err){toast(err.message)}
  finally{
    pending--
    button.textContent=oldLabel
    delete group.dataset.busy
    controls()
  }
})
function reset(){
  version++
  if(song)song.pendingModes={}
  selection=null
  target.value='all'
  picking(false)
  sliders.forEach(el=>el.value=el.defaultValue)
  all('.track button,#loop').forEach(el=>press(el,false))
  selectEnv('')
  const changed=Object.values(edited).some(Boolean)
  modes={}
  edited={}
  markModes()
  updateRegion()
  apply()
  if(changed)useTracks()
}
$('reset').onclick=()=>{reset();toast('已重置所有调节',1600)}
function showStatus(text,active=false,progress=0){
  const ready=!!song?.stems
  $('status').textContent=text
  $('status').classList.toggle('ready',ready)
  $('split').hidden=ready || !song
  $('split').textContent=active?'取消分离':'开始分离'
  $('progress').hidden=!active
  $('progress').firstElementChild.style.width=progress+'%'
  controls()
}
let attempt=0
async function startSplit(){
  const seq=++attempt, key=song.id
  splitting=true
  showStatus('正在分离…',true)
  try{
    let method='POST'
    while(seq===attempt){
      const res=await fetch('/split/'+key,{method})
      if(!res.ok)throw Error()
      const state=await res.json()
      if(seq!==attempt)return
      if(state.phase==='done'){
        showStatus('正在载入…',true,100)
        const parts=[]
        for(const k of keys){
          parts.push(await audio.decode(await fetch('/audio/'+key+'/'+k+'.wav')))
          if(seq!==attempt)return
        }
        if(parts.some(b=>b.length!==parts[0].length || b.numberOfChannels!==2))throw Error('音轨未对齐')
        song.stems=parts
        splitting=false
        useTracks()
        updateRegion()
        apply()
        showStatus('已分离')
        for(const [track,mode] of Object.entries(song.pendingModes||{})){
          if(mode)all('[data-track] button').find(btn=>btn.parentElement.dataset.track===track && btn.value===mode)?.click()
        }
        toast('六轨已就绪，可以调节伴唱和单轨音量',2400)
        return
      }
      if(state.phase==='error')throw Error()
      if(state.phase==='idle'){splitting=false;showStatus('未分离');return}
      showStatus(state.phase==='queued'?'排队中':'分离中 '+state.progress+'%',true,state.progress)
      method='GET'
      await new Promise(resolve=>setTimeout(resolve,1400))
    }
  }catch(err){
    if(seq===attempt){splitting=false;showStatus('分离失败');toast('分离失败，可继续使用原曲或重试分离')}
  }
}
function cancelSplit(){
  attempt++
  if(splitting)fetch('/split/'+song.id+'?cancel=1',{method:'POST'}).catch(()=>{})
  splitting=false
  showStatus('未分离')
}
$('split').onclick=()=>splitting?cancelSplit():startSplit()
async function load(file){
  if(importing && file)return
  importing=true
  controls()
  if(file) toast('正在读取音乐…',120000)
  try{
    const r=await fetch('/import',{method:'POST',body:file})
    const next=await r.json()
    if(!r.ok)throw Error(next.error)
    next.title=next.title||file.name.replace(/\.[^.]+$/,'')
    const buffers=[await audio.decode(await fetch('/audio/'+next.id+'/mix.wav'))]
    $('start').hidden=true
    document.querySelector('.player').hidden=false
    for(const canvas of all('.wave canvas'))canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
    $('waveLabel').textContent='计算波形…'
    cancelSplit()
    audio.pause()
    song=next
    reset()
    audio.replace(buffers)
    audio.seek(0)
    restore()
    updateRegion()
    display()
    $('title').textContent=next.title
    $('title').title=next.title
    $('tag').textContent=file.name.includes('.')?file.name.split('.').pop().toUpperCase().slice(0,6):'音频'
    $('artist').textContent=next.artist || '本地音乐'
    $('art').innerHTML=next.cover?'<img alt="歌曲封面" src="/audio/'+next.id+'/cover.jpg">':icon('disc-3')
    apply()
    toast('音乐已导入，正在本机分离音轨',2500)
    startSplit()
  }catch(err){console.error(err);toast(err.message||'音频读取失败，请检查文件',4500)}
  finally{importing=false;controls()}
}
$('open').onclick=()=>$('file').click()
$('file').onchange=e=>{if(e.target.files.length)load(e.target.files[0]);e.target.value=''}
document.ondragover=e=>{e.preventDefault();$('drop').hidden=false}
document.ondragleave=e=>{if(!e.relatedTarget)$('drop').hidden=true}
document.ondrop=e=>{e.preventDefault();$('drop').hidden=true;if(e.dataTransfer.files.length)load(e.dataTransfer.files[0])}
$('start').onclick=()=>$('file').click()
const dialog=$('exportDialog'), format=$('format'), source=$('source')
function describe(){
  const info=formats.find(item=>item.ext===format.value)
  const bundle=source.value==='bundle'
  format.disabled=bundle
  const single=!['mix','selection'].includes(source.value)
  const changed=Object.values(modes).some(Boolean)
  $('explain').textContent=single?'仅导出原始分离音轨，跳过全部调节、环境音和改编。':
    '包含当前音量、独听、静音、倍速、变调和环境音。'+(changed?'已包含所选的合成改编。':'')
  const float=single && info.ext==='wav'
  $('spec').textContent=bundle?'ZIP · 六轨 WAV · 32 位浮点 · 44.1 kHz':(float?'PCM 32 位浮点':info.description)+' · '+info.rate/1000+' kHz · 立体声'
}
format.onchange=source.onchange=describe
$('closeDialog').onclick=()=>dialog.close()
$('save').onclick=()=>{
  source.replaceChildren(new Option('当前混音','mix'))
  if(selection)source.add(new Option('选区混音 · '+selection.a+' – '+selection.b+' 秒','selection'))
  if(song.stems){
    source.add(new Option('六轨打包 · WAV / ZIP','bundle'))
    for(const [id,label] of tracks)source.add(new Option('分离单轨 · '+label,id))
  }
  describe()
  dialog.showModal()
}
$('exportForm').onsubmit=async event=>{
  event.preventDefault()
  if(saving || importing)return
  const track=source.value, name=song.title
  const ext=track==='bundle'?'zip':format.value
  const suffix=({mix:'混音',selection:'选区混音',bundle:'六轨'})[track]??tracks.find(t=>t[0]===track)[1]
  dialog.close()
  saving=true
  controls()
  const label=$('save').querySelector('span')
  label.textContent='导出中…'
  try{
    const res=await fetch('/export/'+song.id,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({format:format.value,source:track==='selection'?'mix':track,
        selectionOnly:track==='selection',region:regionSettings(),rate:val('rate'),pitch:val('pitch'),env,ambient:val('ambient')/100,
        master:val('master')/100,split:!!song.stems,levels:levels(),modes})})
    if(!res.ok)throw Error((await res.json()).error)
    const link=document.createElement('a')
    link.download=name+' - '+suffix+'.'+ext
    link.href=URL.createObjectURL(await res.blob())
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),60000)
    toast(suffix+'已导出为 '+ext.toUpperCase())
  }catch(e){toast(e.message||'导出失败，请重试')}
  finally{label.textContent='导出音频';saving=false;controls()}
}
apply()
controls()
fetch('/formats').then(r=>r.json()).then(list=>{
  formats=list
  const exts=list.map(f=>f.ext)
  $('file').accept=['audio/*',...exts.map(e=>'.'+e),'.aif','.ape','.oga'].join(',')
  $('fileHint').textContent='支持 MP3、FLAC、OGG、WAV 等 '+exts.length+' 种格式 · 最大 300 MB / 10 分钟'
  for(const {ext} of formats)format.add(new Option(ext.toUpperCase(),ext))
  controls()
}).catch(()=>toast('格式清单载入失败，请重新启动调音台'))
