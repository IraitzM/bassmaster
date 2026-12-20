import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../src/analysis.ts'
import { makeDemo } from '../src/demo.ts'
import { csv, textTab } from '../src/export.ts'
import { harmony, name, clock, position, parseTime, tuning, youtubeLink, frequency } from '../src/music.ts'

test('links support watch, shorts, timestamps, and reject lookalikes and playlists',()=>{
  const id='AbC-a2g67_s'
  for (const [link,start] of [
    ['https://youtube.com/watch?v='+id+'&t=1m5s',65],['youtu.be/'+id+'?t=12',12],
    ['https://m.youtube.com/shorts/'+id,0],['www.youtube.com/embed/'+id+'?start=33',33],
    ['https://music.youtube.com/watch?v='+id+'#t=23',23],
  ]) assert.deepEqual(youtubeLink(link),{videoId:id,start})
  for (const link of ['a','https://youtube.com.fake/watch?v='+id,'https://youtu.be/hi','https://youtube.com/playlist?list='+id])
    assert.equal(youtubeLink(link),null)
})

test('loop time fields round-trip',()=>{
  for (const time of [0,0.12,59.94,60,61.1,3699.88,9999.99])
    assert.equal(parseTime(clock(time,2)),time)
  assert.ok(Number.isNaN(parseTime('1:90')))
})

test('chord-scale spelling and classification',()=>{
  const g=harmony({symbol:'G7',at:0},[],'C major')
  assert.equal(g.scale,'Mixolydian')
  assert.equal(g.interval(47,true),'major third')
  assert.equal(g.role(47),'tone')
  assert.equal(g.role(45),'scale')
  assert.equal(g.role(46),'outside')
  assert.equal(g.interval(41),'♭7')
  assert.equal(harmony({symbol:'Dm7',at:0},[],'C major').scale,'Dorian')
  assert.equal(harmony({symbol:'Cmaj7',at:0},[],'C major').scale,'Ionian')
  const a=harmony({symbol:'A7',at:0},[],'C major')
  assert.equal(a.spell(37),'C♯')
  assert.equal(harmony({symbol:'N.C.',at:0},[],'Unknown').role(45),'neutral')
  for (let m=28;m<=67;m++) assert.ok(m-tuning[position(m)]>=0 && m-tuning[position(m)]<=24)
})

test('silence returns an actionable error',()=>{
  assert.throws(()=>analyze(new Float32Array(40000),24000,{beats:4,offset:0}), /No clear audio/)
})

test('pure bass notes in different octaves, no accompaniment',()=>{
  for (const rate of [22050,24000,44100,48000]) {
    const pitches=[28,33,38,43,48,55]
    const x=Float32Array.from({length:rate*pitches.length/2},(_,i)=>
      Math.sin(2*Math.PI*frequency(pitches[Math.floor(2*i/rate)])*i/rate)*0.45)
    const result=analyze(x,rate,{bpm:80,beats:4,offset:0})
    assert.deepEqual(result.notes.map(n=>n.midi),pitches)
  }
})

test('isolated chord blocks with offset and two changes per bar',()=>{
  const rate=24000
  const shapes=[[48,52,55],[50,53,57,60],[43,47,50,53],[48,52,55,59]]
  const x=Float32Array.from({length:4.5*rate},(_,i)=>{
    const shape=shapes[Math.floor(i/rate-0.5)]
    return shape?shape.reduce((v,m)=>v+0.12*Math.sin(2*Math.PI*frequency(m)*i/rate),0):0
  })
  const {chords}=analyze(x,rate,{offset:0.5,bpm:120,beats:4,split:true})
  assert.deepEqual(chords.map(c=>c.symbol),['C','Dm7','G7','Cmaj7'])
  assert.deepEqual(chords.map(c=>c.at),[0.5,1.5,2.5,3.5])
})

test('generated mix can be transcribed without the source score or tempo',async()=>{
  const {session:s,audio}=makeDemo()
  const x=Float32Array.from(new Int16Array(await audio.arrayBuffer(),44),v=>v/32768)
  assert.equal(x.length,60*22050)
  const result=analyze(x,22050,{beats:4,offset:0})
  assert.equal(result.key,'C major')
  assert.equal(result.bpm,96)
  assert.deepEqual(result.chords,s.chords)
  const found=s.notes.filter(n=>result.notes.some(o=>o.midi===n.midi && Math.abs(o.at-n.at)<0.1))
  assert.ok(found.length>=s.notes.length*0.95)
  assert.ok(result.notes.length<s.notes.length*1.1)
  assert.equal(name(s.notes.find(n=>n.at===13.75).midi),'B')
  const grid=textTab(s)
  assert.match(grid,/Bar 5\n\s+Dm7\s+G7\s+Cmaj7\s+A7/)
  assert.match(csv(s),/13.750,[0-9.]+,G7,G Mixolydian,B2,G,4,3,tone/)
})

test('repeated plucks on the same fret stay separate',()=>{
  const samples=Float32Array.from({length:24000*4},(_,i)=>
    Math.sin(i*2*Math.PI*110/24000)*Math.exp(-6*((i%12000)/24000)))
  const {notes}=analyze(samples,24000,{beats:4,offset:0,bpm:120})
  assert.equal(notes.length,8)
  notes.forEach((n,i)=>assert.ok(n.midi===45 && Math.abs(n.at-i/2)<0.085))
})
