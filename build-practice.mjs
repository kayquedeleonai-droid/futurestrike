// Bundle the same simulator and renderer as a single offline practice file.
import {build} from 'esbuild'
import {readFileSync as read, writeFileSync as write, mkdirSync, readdirSync} from 'node:fs'
const source=path=>read('public/'+path,'utf8')
const uri=path=>'data:'+(path.endsWith('.woff2')?'font/woff2':'image/png')+';base64,'+read('public/'+path).toString('base64')
const {outputFiles}=await build({entryPoints:['public/app.js'],bundle:true,write:false,format:'iife',target:'es2020',minify:true,legalComments:'inline'})
const data=Object.fromEntries(['fort','porto','polar'].map(id=>[id,uri(id+'.png')]))
const css=source('style.css').replace(/url\(([^)]+)\)/g,(_,file)=>'url('+uri(file)+')')
const code='window.FUTURE_PRACTICE=true;window.FUTURE_MAPS='+JSON.stringify(data)+';'+outputFiles[0].text
const licenses=['vendor/three-LICENSE.txt',...readdirSync('public/fonts').filter(f=>f.endsWith('.txt')).map(f=>'fonts/'+f)]
const html=source('index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="app.js"></script>',()=>'<script>'+code.replace(/<\/script/gi,'<\\/script')+'</script>')
  .replace('</body>',()=>'<div hidden><pre>'+licenses.map(f=>source(f)).join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></div></body>')
mkdirSync('dist',{recursive:true})
write('dist/FutureStrike-Treino.html',html)
