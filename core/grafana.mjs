import {spawn} from 'node:child_process'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {z} from 'zod'
import {mask} from './engine.mjs'

const base=z.object({env:z.enum(['test','us']),label:z.enum(['service_name','service','namespace','job','container'])})
const filters=base.extend({service:z.string().trim().min(1).max(250),keyword:z.string().trim().min(2).max(150),minutes:z.union([5,15,30,60,180].map(n=>z.literal(n)))})
async function connect(env,run){
 const folder=env==='test'?'grafana-wl':'grafana-wl-us-prod'
 const script=join(homedir(),'.codex','mcp',folder,'start.ps1')
 const proc=spawn('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','RemoteSigned','-File',script],{windowsHide:true,stdio:['pipe','pipe','ignore']})
 const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]()
 let id=0,expired=false
 const timer=setTimeout(()=>{
  expired=true
  if(proc.pid)spawn('taskkill.exe',['/T','/F','/PID',String(proc.pid)],{windowsHide:true,stdio:'ignore'}).on('error',()=>proc.kill())
  proc.stdout.destroy()
 },30000)
 proc.on('error',()=>proc.stdout.destroy())
 proc.stdin.on('error',()=>{})
 async function rpc(method,params,notify=false){
  proc.stdin.write(JSON.stringify({jsonrpc:'2.0',method,params,id:notify?undefined:++id})+'\n')
  if(notify)return
  while(true){
   const {value,done}=await lines.next()
   if(done)throw Error()
   const response=JSON.parse(value)
   if(response.id!==id)continue
   if(response.error)throw Error()
   return response.result
  }
 }
 try{
  await rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'TestFlow',version:'1'}})
  await rpc('notifications/initialized',{},true)
  return await run(async(name,args)=>{
   const result=await rpc('tools/call',{name,arguments:args})
   const raw=result.content.map(x=>x.text).join('')
   if(result.isError)throw Error(/x509|certificate/i.test(raw)?'tls':'')
   return JSON.parse(raw)
  })
 }catch(e){
  throw Error(expired?'Grafana 查询超时，请缩短时间范围':e.message==='tls'?'Grafana 证书校验失败，请检查证书有效期和系统时间':'无法读取 Grafana，请检查本机 MCP 配置、网络及查询条件')
 }finally{clearTimeout(timer);proc.stdin.end()}
}
export function redact(line){
 if(/验证码|动态码|短信码|\botp\b|verification.?code|sms.?code|passcode|password|cookie|authorization|secret|token|api.?key|bearer/i.test(line))return '[敏感日志已隐藏]'
 return mask(line).replace(/\+?\d[\d -]{8,}\d/g,'***').replace(/\b\d{4,8}\b/g,'***')
}
export async function grafana(body,session=connect){
 const options=body.mode==='services'?base.parse(body):filters.parse(body)
 const {env,label,service,keyword,minutes}=options
 return session(env,async call=>{
  const sources=await call('list_datasources',{type:'loki'})
  const datasourceUid=sources.datasources.find(s=>s.type==='loki')?.uid
  if(!datasourceUid)throw Error()
  if(!service){
   const values=await call('list_loki_label_values',{datasourceUid,labelName:label,startRfc3339:'now-3h'})
   return {services:values.filter(x=>typeof x==='string'&&x).sort()}
  }
  const end=new Date(),start=new Date(end-minutes*60000)
  const logql='{'+label+'='+JSON.stringify(service)+'} |= '+JSON.stringify(keyword)
  const result=await call('query_loki_logs',{datasourceUid,logql,limit:100,direction:'backward',startRfc3339:start.toISOString(),endRfc3339:end.toISOString()})
  const rows=result.data??result
  const output=rows.map(row=>{
   if(typeof row.line!=='string')throw Error()
   return [row.timestamp??row.time??'',redact(row.line)].join(' ')
  }).reverse().join('\n')
  return {body:output.slice(-40000),truncated:output.length>40000,count:rows.length,range:(env==='test'?'WL 测试':'WL 美国生产')+' '+start.toISOString()+' 至 '+end.toISOString()}
 })
}
