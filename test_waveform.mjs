import test from 'node:test'
import assert from 'node:assert/strict'
import {envelope} from './public/waveform.js'

function stereo(left,right){
  return {length:left.length,numberOfChannels:2,getChannelData:c=>c?right:left}
}

test('right-only peaks survive binning, including between sparse sampling points',async()=>{
  const left=new Float32Array(131072), right=left.slice()
  right[17019]=.5
  right[100001]=-.75
  const e=await envelope([stereo(left,right)],[1],1,null,0,1,4,()=>false)
  assert.deepEqual([...e.maxes],[.5,0,0,0])
  assert.deepEqual([...e.mins],[0,0,0,-.75])
})

test('mix channels before measuring extrema, including cancellation, solo and ambience',async()=>{
  const a=stereo([.5,-.5],[.25,-.25]), b=stereo([-.5,.5],[-.25,.25])
  const calc=(g,bg=null)=>envelope([a,b],g,.5,bg,1,1,1,()=>false)
  const mix=await calc([1,1])
  assert.equal(mix.maxes[0],0)
  assert.equal(mix.mins[0],0)
  const solo=await calc([1,0])
  assert.equal(solo.maxes[0],.25)
  assert.equal(solo.mins[0],-.25)
  const bg=await calc([0,0],a)
  assert.deepEqual(bg,solo)
})
