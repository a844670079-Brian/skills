import {spawn,spawnSync} from 'node:child_process'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import net from 'node:net'
import {once} from 'node:events'

process.chdir(path.dirname(fileURLToPath(import.meta.url)))
const port=Number(process.env.PORT||3344)
const url='http://127.0.0.1:'+port
async function running(){
 try{return await (await fetch(url+'/health',{signal:AbortSignal.timeout(1200)})).text()==='testflow-v1'}catch{return false}
}
function open(){
 console.log('TestFlow  '+url)
 if(process.platform==='win32'&&!process.env.TESTFLOW_NO_OPEN)spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'}).unref()
}
if(await running()){
 open()
}else{
 const probe=net.createServer()
 try{probe.listen(port,'127.0.0.1');await once(probe,'listening');probe.close()}
 catch{console.error('端口被其他程序占用，请设置 PORT 后重试。');process.exit(1)}
 if(!fs.existsSync('node_modules/exceljs/package.json')||!fs.existsSync('node_modules/zod/package.json')){
  console.log('正在按锁文件安装依赖…')
  const result=spawnSync('npm',['ci','--no-audit','--no-fund'],{shell:process.platform==='win32',stdio:'inherit',windowsHide:true})
  if(result.status!==0)process.exit(1)
 }
 if(!fs.existsSync('public/app.js')||fs.statSync('src/app.jsx').mtimeMs>fs.statSync('public/app.js').mtimeMs)await import('./build.mjs')
 await import('./server.mjs')
 for(let i=0;i<30;i++){
  if(await running()){open();console.log('保留此窗口以运行服务。按 Ctrl+C 可停止。');break}
  await new Promise(resolve=>setTimeout(resolve,150))
 }
}

