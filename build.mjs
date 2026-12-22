import { build } from 'esbuild'
import { watch } from 'node:fs'
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { createServer } from 'node:http'

const filesOnly=process.argv.includes('--files-only')
const output=filesOnly?'dist/bassmaster-files.html':'dist/index.html'
async function bundle() {
  const options = { bundle:true, write:false, minify:true, target:'es2022', format:'iife' }
  const worker=await build({...options,entryPoints:['src/worker.ts']})
  const mark='data:image/svg+xml;base64,'+(await readFile('public/mark.svg')).toString('base64')
  const cover='data:image/webp;base64,'+(await readFile('public/midnight.webp')).toString('base64')
  const {outputFiles}=await build({
    ...options,entryPoints:['src/main.tsx'], outdir:'dist',loader:{'.woff':'dataurl'},
    define:{
      'process.env.NODE_ENV':'"production"',
      ANALYZER_SCRIPT:JSON.stringify(worker.outputFiles[0].text),
      FILES_ONLY:JSON.stringify(filesOnly), MARK:JSON.stringify(mark), COVER_ART:JSON.stringify(cover),
    },
  })
  const js=outputFiles.find(o=>o.path.endsWith('.js')).text
  const css=outputFiles.find(o=>o.path.endsWith('.css')).text
  const licenses=await Promise.all([
    ...(await readdir('.')).filter(file=>/^LICENSE(?:\.md|\.txt)?$/i.test(file)),
    'public/fonts/Inter-LICENSE.txt',...['react','react-dom','scheduler','lucide-react'].map(p=>'node_modules/'+p+'/LICENSE'),
  ].map(async file=>file+'\n'+await readFile(file,'utf8')))
  // Inlining also lets the demo, audio import and analysis run directly from disk.
  const page=(await readFile('index.html','utf8'))
    .replace('/mark.svg',mark)
    .replace('</body>',()=>'<script type="text/plain" id="licenses">'+licenses.join('\n').replaceAll('</script','<\\/script')+'</script></body>')
    .replace('</head>',()=>'<style>'+css+'</style></head>')
    .replace('<script type="module" src="/src/main.tsx"></script>',()=>'<script>'+js.replaceAll('</script','<\\/script')+'</script>')
  await mkdir('dist',{recursive:true})
  await writeFile(output,page)
  console.log('Built '+output)
  return page
}
let page=await bundle()
if (process.argv.includes('--watch')) {
  let timeout
  for (const path of ['src','public','index.html']) watch(path,()=>{
    clearTimeout(timeout)
    timeout=setTimeout(async()=>{try {page=await bundle()} catch (error) {console.error(error)}},120)
  })
}
if (process.argv.includes('--serve')) {
  const arg=name=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:undefined
  const port=Number(arg('--port') || process.env.PORT || 5173)
  const host=arg('--host') || '127.0.0.1' 
  createServer((req,res)=>{
    if (!['/','/index.html'].includes(req.url.split('?')[0])) {res.writeHead(404);res.end();return}
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
    res.end(page)
  }).listen(port,host,()=>console.log('Bassmaster is ready at http://'+host+':'+port))
}
