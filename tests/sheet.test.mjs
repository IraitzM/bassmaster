import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { readFile } from 'node:fs/promises'
import { notate } from '../src/notation.ts'
import { musicXML } from '../src/musicxml.ts'
import { makeDemo } from '../src/demo.ts'
import { setTimeout as wait } from 'node:timers/promises'

const session={title:'B♭ & <E>',duration:4,key:'G major',beats:4,offset:0,bpm:120,
  notes:[],chords:[{at:0,symbol:'Dm7'},{at:1,symbol:'G7'},{at:2,symbol:'Cmaj7'}]}
const note=(at,duration,midi)=>({at,duration,midi,string:2})
const xml=s=>new JSDOM(musicXML(s),{contentType:'text/xml'}).window.document

test('time and key signatures, written octave, natural and restored sharp, chord positions',()=>{
  const edited={...session,notes:[note(0,0.5,42),note(0.5,0.5,41),note(1,0.5,42),note(1.5,0.5,28)]}
  const {bars,fifths}=notate(edited)
  assert.equal(fifths,1)
  assert.deepEqual(bars[0].events.map(e=>e.accidental),[undefined,0,1,undefined])
  assert.deepEqual(bars[0].events[3].pitch,{step:'E',octave:2,alter:0,line:-2})
  assert.deepEqual(bars[0].chords,[{tick:0,symbol:'Dm7'},{tick:8,symbol:'G7'}])
  const doc=xml(edited)
  assert.equal(doc.querySelector('work-title').textContent,session.title)
  assert.equal(doc.querySelector('octave-change').textContent,'-1')
  assert.equal(doc.querySelector('harmony offset').textContent,'8')
  assert.equal(doc.querySelector('key fifths').textContent,'1')
  assert.equal(doc.querySelector('time beats').textContent,'4')
  assert.equal(doc.querySelector('measure:last-child rest')?.nodeName,'rest')
})

test('pickup, ties over a bar line, final partial bar, and a silent measure',()=>{
  const s={...session,beats:3,offset:0.5,duration:4.25,notes:[note(0,.25,32),note(1.5,1,34)]}
  const {bars}=notate(s)
  assert.deepEqual(bars.map(b=>b.ticks),[4,12,12,6])
  assert.equal(bars[0].number,0)
  assert.equal(bars[1].events.at(-1).outgoing,true)
  assert.equal(bars[2].events[0].incoming,true)
  const doc=xml(s)
  assert.equal(doc.querySelectorAll('measure[implicit="yes"]').length,2)
  assert.equal(doc.querySelectorAll('tie[type="start"]').length,doc.querySelectorAll('tied[type="stop"]').length)
  assert.equal(doc.querySelectorAll('measure').length,4)
  for(const b of bars) assert.equal(b.events.reduce((sum,e)=>sum+e.length,0),b.ticks)
  const empty={...s,notes:[],chords:[]}
  assert.deepEqual(notate(empty).bars,[])
  assert.throws(()=>musicXML(empty),/Add notes/)
})

test('video annotations keep studio bar numbers and quantization leaves the source untouched',()=>{
  const s={...session,videoId:'ABCDEFGHIJK',duration:3600,notes:[note(56,.25,32),note(56.04,.25,34),note(59.5,.5,37)],chords:[]}
  const original=structuredClone(s)
  const {bars,dropped}=notate(s)
  assert.equal(dropped,1)
  assert.deepEqual(bars.map(b=>b.number),[29,30])
  assert.equal(bars[0].time,56)
  assert.deepEqual(s,original)
})

test('demo exports 24 complete measures, all attacks and all chord changes',()=>{
  const {session:s}=makeDemo()
  const doc=xml(s)
  assert.equal(doc.querySelectorAll('measure').length,24)
  assert.equal(doc.querySelectorAll('harmony').length,s.chords.length)
  assert.equal(doc.querySelectorAll('note pitch').length-doc.querySelectorAll('tie[type="stop"]').length,s.notes.length)
  for(const bar of doc.querySelectorAll('measure'))
    assert.equal([...bar.querySelectorAll('duration')].reduce((n,d)=>n+Number(d.textContent),0),16)
})

test('file-only bundle exposes only local files, studio, interactive lead sheets and downloads',async t=>{
  const html=await readFile('dist/bassmaster-files.html','utf8')
  for(const fragment of ['youtube.com','iframe_api','getDisplayMedia','MediaRecorder','youtu.be'])
    assert.equal(html.includes(fragment),false,fragment)
  assert.equal(html.includes('public/fonts/Inter-LICENSE.txt'),true)
  const links=[]
  let printed=false, audio
  const dom=new JSDOM(html,{url:'http://localhost:5173',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
    w.URL.createObjectURL=()=> 'blob:test'
    w.URL.revokeObjectURL=()=>{}
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
    w.HTMLDialogElement.prototype.close=function(){this.open=false}
    w.HTMLAnchorElement.prototype.click=function(){links.push(this.download)}
    w.print=()=>printed=true
    w.Audio=class {
      duration=60
      constructor(){audio=this;queueMicrotask(()=>this.onloadedmetadata?.())}
      pause(){}
    }
  }})
  t.after(()=>dom.window.close())
  const {document:d}=dom.window
  const click=async selector=>{
    const el=d.querySelector(selector)
    assert.ok(el,selector)
    el.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true}))
    await wait(35)
  }
  await wait(150)
  await click('nav button:last-child')
  await click('.library-sheet')
  assert.equal(d.querySelectorAll('.staff-system').length,6)
  assert.equal(d.querySelectorAll('[data-bar]').length,24)
  assert.equal(d.querySelector('.at-playhead')?.dataset.bar,'6')
  await click('[data-bar="11"]')
  assert.equal(audio.currentTime,25)
  await click('.sheet-actions .segment button:last-child')
  assert.equal(d.querySelectorAll('.printed-bar ellipse').length,0)
  await click('.sheet-actions .btn')
  assert.deepEqual(links,['Midnight Changes.musicxml'])
  await click('.sheet-actions .btn:last-child')
  assert.ok(printed)
  await click('nav button:first-child')
  assert.equal(d.querySelector('.pager').textContent,'Bars 9–12')
  await click('.head-actions .primary')
  assert.ok(d.querySelector('input[type=file]'))
  assert.equal(d.querySelector('.import-tabs'),null)
})

test('both builds include the working tree license and dependency notices',async()=>{
  const license=await readFile('LICENSE','utf8')
  for (const file of ['dist/index.html','dist/bassmaster-files.html']) {
    const html=await readFile(file,'utf8')
    assert.ok(html.includes(license))
    for (const path of ['public/fonts/Inter-LICENSE.txt','node_modules/react/LICENSE','node_modules/react-dom/LICENSE','node_modules/scheduler/LICENSE','node_modules/lucide-react/LICENSE'])
      assert.ok(html.includes(path))
  }
})
