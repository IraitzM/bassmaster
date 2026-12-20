import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { makeDemo } from '../src/demo.ts'

const browser=await chromium.launch()
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(new URL('../dist/index.html',import.meta.url).href)
  await page.getByRole('heading',{name:'Midnight Changes'}).waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:'dist/studio.png',fullPage:true})
  const time=page.locator('.time span')
  assert.equal(await time.textContent(),'00:13.75')
  await page.getByLabel('Playback speed').selectOption('0.5')
  await page.getByRole('button',{name:'Play',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.time span').textContent!=='00:13.75')
  await page.getByRole('button',{name:'Pause',exact:true}).click()
  await page.getByRole('button',{name:'Edit',exact:true}).click()
  await page.locator('.note').first().click()
  await page.getByLabel('Fret',{exact:true}).fill('6')
  await page.getByText('Save note',{exact:true}).click()
  assert.equal(await page.locator('.note').first().textContent(),'6')
  await page.getByRole('button',{name:'Finish editing'}).click()
  for (const width of [1440,1280,1024,760,390,320]) {
    await page.setViewportSize({width,height:820})
    await page.waitForFunction(()=>document.querySelectorAll('.measure').length===(innerWidth<=700?2:4))
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth)
    assert.equal(overflow,false,'Horizontal overflow at '+width)
    if (width===390) await page.screenshot({path:'dist/mobile.png',fullPage:true})
  }
  await page.getByRole('button',{name:'New session'}).click()
  await page.getByRole('button',{name:'Audio file'}).click()
  const buffer=Buffer.from(await makeDemo().audio.arrayBuffer())
  await page.locator('input[type=file]').setInputFiles({name:'Practice.wav',mimeType:'audio/wav',buffer})
  await page.getByRole('button',{name:'Transcribe audio'}).click()
  await page.getByRole('heading',{name:'Practice',exact:true}).waitFor()
  assert.ok(await page.locator('.note').count()>0)
  assert.deepEqual(errors,[])
  console.log('Browser smoke test passed')
} finally {
  await browser.close()
}
