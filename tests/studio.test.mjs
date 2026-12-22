import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM, VirtualConsole } from 'jsdom'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { setTimeout as wait } from 'node:timers/promises'

const page=await readFile('dist/index.html','utf8')
function memoryDB(){
  const tables={sessions:new Map(),audio:new Map()}
  const db={transaction:()=>{
    const tx={objectStore:key=>({
      put:(value,id=value.id)=>{tables[key].set(id,value);return {result:id}},
      get:id=>({result:tables[key].get(id)}),
      getAll:()=>({result:[...tables[key].values()]}),
      delete:id=>({result:tables[key].delete(id)}),
    })}
    queueMicrotask(()=>tx.oncomplete())
    return tx
  }}
  return {tables,open:()=>{
    const req={result:db}
    queueMicrotask(()=>req.onsuccess())
    return req
  }}
}

test('standalone studio, controls, library, edits, worker import and YouTube integration', async t=>{
  const errors=[]
  const console=new VirtualConsole()
  console.on('jsdomError',e=>errors.push(e)).on('error',e=>errors.push(e))
  const indexedDB=memoryDB()
  const blobs=new Map()
  let audio, playbackRate=1, played=false, videoTime=0, stopped=0
  const dom=new JSDOM(page,{url:'http://localhost:5173',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,
    beforeParse(w){
      w.indexedDB=indexedDB
      w.URL.createObjectURL=blob=>{const key='blob:'+blobs.size;blobs.set(key,blob);return key}
      w.URL.revokeObjectURL=url=>blobs.delete(url)
      w.Blob=Blob
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
      w.HTMLDialogElement.prototype.close=function(){this.open=false}
      w.Audio=class {
        duration=60
        currentTime=0
        constructor(){ audio=this;queueMicrotask(()=>this.onloadedmetadata?.()) }
        async play(){this.onplay?.()}
        pause(){this.onpause?.()}
      }
      w.YT={Player:class {
        constructor(el,options){
          videoTime=options.playerVars.start
          this.handlers=options.events
          queueMicrotask(()=>this.handlers.onReady({target:this}))
        }
        getVideoData(){return {title:'Example performance'}}
        getCurrentTime(){return videoTime}
        getDuration(){return 305}
        getAvailablePlaybackRates(){return [0.5,1,1.5]}
        setPlaybackRate(value){playbackRate=value;this.handlers.onPlaybackRateChange({data:value})}
        playVideo(){played=true;this.handlers.onStateChange({data:1})}
        pauseVideo(){played=false;this.handlers.onStateChange({data:2})}
        setVolume(){}
        seekTo(t){videoTime=t}
        destroy(){}
      }}
      w.OfflineAudioContext=class {
        async decodeAudioData(){
          const sampleRate=24000,duration=4
          const samples=Float32Array.from({length:duration*sampleRate},(_,i)=>Math.sin(i*2*Math.PI*110/sampleRate)*0.4)
          return {sampleRate,duration,getChannelData:()=>samples,numberOfChannels:1}
        }
      }
      w.Worker=class {
        constructor(url){this.code=blobs.get(url).text()}
        async postMessage(data){
          const self={postMessage:data=>this.onmessage({data})}
          vm.runInNewContext(await this.code,{self})
          self.onmessage({data})
        }
        terminate(){}
      }
      const track={stop(){stopped++},addEventListener(){},getSettings:()=>({displaySurface:'browser'})}
      w.navigator.mediaDevices={getDisplayMedia:async()=>({getTracks:()=>[track,track],getVideoTracks:()=>[track],getAudioTracks:()=>[track]})}
      w.MediaStream=class{}
      w.AudioContext=class {
        async resume(){}
        createAnalyser(){return {getFloatTimeDomainData(){},fftSize:8}}
        createMediaStreamSource(){return {connect(){}}}
        async close(){}
      }
      w.MediaRecorder=class {
        start(){this.state='recording'}
        stop(){
          this.state='inactive'
          this.ondataavailable({data:new Blob(['mock audio'])})
          this.onstop()
        }
      }
    },
  })
  t.after(()=>dom.window.close())
  const {window:w}=dom
  const q=selector=>w.document.querySelector(selector)
  const click=async selector=>{assert.ok(q(selector),selector);q(selector).click();await wait(18)}
  const input=async(selector,value)=>{
    const el=q(selector)
    assert.ok(el,selector)
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value)
    el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))
    await wait(18)
  }
  await wait(120)
  assert.equal(q('h1').textContent,'Midnight Changes')
  assert.match(q('.insight').textContent,/B is the major third of G7/)
  assert.equal(q('.note.current').textContent,'4')
  assert.equal(q('.neck .selected b').textContent,'B')
  assert.equal(audio.preservesPitch,true)
  await input('.speed select','0.5')
  assert.equal(audio.playbackRate,0.5)
  await click('.play')
  audio.currentTime=20.1
  await wait(100)
  assert.equal(audio.currentTime,10)
  await click('.play')
  await click('.score .segment button:nth-child(2)')
  assert.equal(q('.note.current').textContent,'D')
  await click('.score .compact')
  await click('.note.current')
  await input('dialog input','7')
  await click('dialog .primary')
  assert.equal(q('.note.current').textContent,'E')
  assert.equal(indexedDB.tables.sessions.get('demo').notes.find(n=>n.at===10).midi,40)
  await click('.chords .sounding')
  await input('dialog [name=root]','G')
  await click('dialog .primary')
  assert.equal(q('.mapping button').textContent,'Gm7')
  await input('.mapping select','Aeolian')
  assert.match(q('.mapping label').textContent,/G Aeolian/)
  await click('.score .compact')
  await click('.pager button:last-child')
  assert.equal(q('.pager').textContent,'Bars 9–12')
  assert.equal(q('.loop').getAttribute('aria-pressed'),'false')
  w.innerWidth=375;w.dispatchEvent(new w.Event('resize'));await wait(25)
  assert.equal(q('.pager').textContent,'Bars 9–10')
  await click('.head-actions .primary')
  await input('dialog input','https://youtu.be/UNSAFE')
  await click('dialog .primary')
  assert.ok(q('dialog .error'))
  await input('dialog input','https://youtu.be/ABCDEFGHIJK?t=46')
  await click('dialog .primary')
  await wait(50)
  assert.equal(q('h1').textContent,'Example performance')
  assert.equal(videoTime,46)
  await input('.speed select','0.5')
  assert.equal(playbackRate,0.5)
  await click('.play')
  assert.equal(played,true)
  await click('.panel.youtube .primary')
  assert.equal(played,false)
  assert.equal(q('dialog a').href,'https://youtu.be/ABCDEFGHIJK?t=46')
  await click('.import .btn')
  assert.ok(q('.recording'))
  await click('.recording button')
  assert.equal(stopped,2)
  await click('dialog .primary')
  await wait(250)
  assert.equal(q('h1').textContent,'Tab recording')
  assert.match(q('.note').title,/A2/)
  assert.equal(indexedDB.tables.audio.size,1)
  await click('nav button:last-child')
  assert.equal(w.document.querySelectorAll('.library-row').length,3)
  await click('.library-row:last-child button')
  assert.equal(q('h1').textContent,'Midnight Changes')
  assert.equal(q('.pager').textContent,'Bars 9–10')
  assert.equal(audio.playbackRate,0.5)
  await click('.pager button:first-child')
  await click('.pager button:first-child')
  assert.equal(q('.chords').textContent,'5Gm7')
  await click('nav button:nth-child(2)')
  assert.equal(w.document.querySelectorAll('.staff-system').length,24)
  assert.ok(q('[data-bar="5"]').textContent.includes('Gm7'))
  assert.ok(q('[data-bar="5"] [data-time="10"]'))
  await click('nav button:last-child')
  await click('.library-row:first-child .library-sheet')
  assert.equal(q('.paper-heading h2').textContent,'Tab recording')
  assert.ok(q('.printed-bar ellipse'))
  await click('nav button:last-child')
  await click('.library-row:nth-child(2) .library-sheet')
  assert.ok(q('.blank-sheet'))
  await click('.blank-sheet button')
  assert.ok(q('.score'))
  assert.deepEqual(errors.map(e=>e.message),[])
})
