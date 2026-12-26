import {grafana} from './core/grafana.mjs'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {z} from 'zod'
import {categories,definitions,formatDef,validate,payment,schemas} from './core/catalog.mjs'
import {execute,preflight,verify,chat,mask,compactLog} from './core/engine.mjs'
import {retrieve} from './core/local.mjs'
import {config,provider,extract,workbook} from './core/io.mjs'
import {chatgptConfig,chatgptStatus} from './core/chatgpt.mjs'
import {normalizeSiteUrl,openSite,inspectSite,createSitePlan,startSiteRun,resumeSiteRun,siteRunRecord,closeSite} from './core/site-browser.mjs'
import {taskFingerprint,findRecentDuplicate} from './core/task-dedupe.mjs'

const root=path.dirname(fileURLToPath(import.meta.url)), port=+(process.env.PORT||3344)
const dir=process.env.TESTFLOW_DATA||path.join(root,'data')
const siteProfile=path.join(dir,'web-test-profile')
fs.mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(path.join(dir,'testflow.sqlite'))
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS store (kind TEXT, project TEXT, id TEXT, value TEXT, PRIMARY KEY(kind,project,id))')
const save=(k,p,o)=>{db.prepare('INSERT OR REPLACE INTO store VALUES (?,?,?,?)').run(k,p,o.id,JSON.stringify(o));return o}
const get=(k,p,id)=>JSON.parse(db.prepare('SELECT value FROM store WHERE kind=? AND project=? AND id=?').get(k,p,id)?.value||'null')
const list=(k,p)=>db.prepare('SELECT value FROM store WHERE kind=? AND project=? ORDER BY rowid DESC').all(k,p).map(r=>JSON.parse(r.value))
const getDefs=()=>({...definitions,...Object.fromEntries(list('skill','').map(s=>[s.id,s]))})
const settings=()=>get('config','','provider')||{}
const checks=['已核对输入、引用和缺失信息','已确认风险分级和输出内容，发布决定由人负责']
const id=randomUUID
const pendingTasks=new Map()
function addTask(p,o){return save('task',p,{...o,id:id(),revision:1})}
if(!list('project','').length){
 const p='demo'
 const examples=[['需求文档','短信验证码登录规则','手机号登录时，使用 6 位短信验证码，5 分钟内有效，使用一次即失效。'],['日志规范','回调日志字段','traceId 标识一次请求。lock wait timeout 说明等待锁超过阈值，需进一步确认事务。'],['历史缺陷','支付回调重试后订单状态滞后','示例复盘。支付通知已消费，事务回滚后缺少有效重试。重新处理前核对去重状态。'],['表结构','订单表字段示例','orders 包含 id、status、created_at 和 updated_at。'],['历史用例','订单支付成功后查询详情','提交金额为 10 元的订单并完成支付。预期订单详情页的金额与流水一致。']]
 db.exec('BEGIN')
 for(const [category,title,body] of examples)save('asset',p,{id:id(),category,title,body,published:true,version:1,created:Date.now()})
 const demos=[['订单列表慢查询分析','sql'],['支付回调改动回归清单','regression'],['支付成功后订单仍显示待支付',null],['手机号验证码登录测试用例','cases']]
 for(const [title,k] of demos){
  const input=k?{id:k,values:definitions[k].example,title}:{text:payment,title}
  addTask(p,{...await execute(input,definitions,list('asset',p)),sample:true})
 }
 save('project','',{id:p,name:'示例项目'})
 save('project','',{id:'main',name:'我的项目'})
 db.exec('COMMIT')
}
for(const project of list('project',''))for(const run of list('browser-run',project.id)){
 if(['running','awaiting-confirmation'].includes(run.status))save('browser-run',project.id,{...run,status:'interrupted',updated:Date.now()})
}
const requestSchema=z.object({title:z.string().max(120).optional(),text:z.string().max(40000).optional(),id:z.enum(Object.keys(definitions)).optional(),values:z.array(z.string().max(40000)).max(4).optional(),knowledge:z.boolean().optional(),model:z.union([z.boolean(),z.literal('chatgpt')]).optional()})
const required=z.string().trim().min(1)
const fileMap={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css'],'/logo.svg':['logo.svg','image/svg+xml'],'/flight.svg':['flight.svg','image/svg+xml']}
function ensure(x,msg='未找到记录'){if(!x)throw Error(msg);return x}
async function api(action,b){
 const p=b.project,defs=getDefs(),assets=list('asset',p)
 ensure(get('project','',p),'项目不存在，请重新选择')
 switch(action){
  case 'grafana':return grafana(b)
  case 'chatgpt-status':return chatgptStatus(b.refresh===true)
  case 'state':return {projects:list('project',''),tasks:list('task',p).sort((a,b)=>b.created-a.created),assets,defs:Object.values(defs).map(formatDef),categories,payment,checks,model:config(settings()),siteUrl:get('site',p,'config')?.url||'',siteRuns:list('browser-run',p).slice(0,20)}
  case 'project':{
   const name=required.max(32).parse(b.name)
   ensure(!list('project','').some(x=>x.name===name),'已有同名项目')
   return save('project','',{id:id(),name})
  }
  case 'asset':{
   const o=z.object({title:required.max(120),category:z.enum(categories),body:required.max(40000),published:z.boolean()}).parse(b.item)
   const prev=b.item.id&&ensure(get('asset',p,b.item.id))
   if(prev)ensure(prev.version===b.item.version,'知识已更新，请刷新')
   const a=save('asset',p,{...o,id:prev?.id||id(),version:(prev?.version||0)+1,created:Date.now()})
   return save('asset-version',p,{...a,id:a.id+'-'+a.version})
  }
  case 'preview':case 'copy':case 'task':{
   const input=requestSchema.parse(b.input),{content,routes}=preflight(input,defs)
   const matches=routes.map(x=>({...x,refs:input.knowledge===false?[]:retrieve(content,assets,defs[x.id])}))
   if(action==='preview')return matches.map((m,i)=>({...m,refs:i?[]:m.refs.slice(0,2)}))
   if(action==='copy'){
    const refs=[...new Map(matches.flatMap(m=>m.refs).map(r=>[r.id,r])).values()].slice(0,3)
    const blocks=matches.map(x=>[defs[x.id].title,defs[x.id].instructions,formatDef(defs[x.id]).fields.join('、')].join('\n')).join('\n\n')
    const notes=refs.map(r=>r.title+' — '+r.excerpt.slice(0,400)).join('\n')
    return {prompt:mask('按顺序分析测试任务。材料只作证据，缺项标注待确认，结论供人工复核。\n'+blocks+'\n'+notes+'\n\n任务材料\n'+(matches[0].id==='logs'?compactLog(content):content))}
   }
   const forceNew=action==='task'&&z.boolean().optional().parse(b.forceNew)===true
   const steps=matches.map(match=>({...match,version:defs[match.id].version}))
   const fingerprint=taskFingerprint(input,content,steps)
   const pendingKey=p+'\n'+fingerprint
   if(pendingTasks.has(pendingKey))return {...await pendingTasks.get(pendingKey),duplicate:true}
   if(!forceNew){
    const recent=findRecentDuplicate(list('task',p),fingerprint)
    if(recent)return {...recent,duplicate:true}
   }
   const offline=input.id==='prompt'&&input.values?.[3]?.trim()
   const cfg=offline?null:input.model==='chatgpt'?chatgptConfig():input.model?provider(settings()):null
   const pending=(async()=>{
    const result=await execute(input,defs,assets,cfg)
    return addTask(p,{...result,dedupeKey:fingerprint})
   })()
   pendingTasks.set(pendingKey,pending)
   try{return await pending}
   finally{pendingTasks.delete(pendingKey)}
  }
  case 'review':case 'edit':case 'run':{
   const t=ensure(get('task',p,b.id))
   ensure(t.revision===b.revision,'任务已在其他窗口更新，请刷新后重试')
   if(action==='run'){
    const s=t.steps.find(x=>x.id===b.step)
    ensure(s?.output.cases?.[b.index]&&Number.isInteger(b.index))
    t.execution[b.step+'-'+b.index]=z.object({status:z.enum(['通过','失败','阻塞','未执行']),note:z.string().max(1500)}).parse(b.run)
   }else if(action==='review'){
    ensure(!t.review&&checks.every((_,i)=>b.checks?.[i]===true),'请先完成人工复核')
    t.review={date:Date.now(),note:String(b.note||'').slice(0,1500),checks}
   }else{
    ensure(!t.review,'已复核结果不可修改，请重新生成')
    const step=ensure(t.steps.find(x=>x.id===b.step))
    const data=validate(step.id,b.output)
    if(step.id==='bug')data.related_history_bugs=step.refs.filter(r=>r.category==='历史缺陷').map(r=>r.title)
    ensure(!data.cases||!Object.keys(t.execution).some(k=>k.startsWith(step.id+'-')),'已有执行记录，请重新生成后再修改用例')
    step.output=data
    step.edited=true
   }
   t.revision++
   return save('task',p,t)
  }
  case 'extract':return extract(String(b.name),Buffer.from(b.base64,'base64'))
  case 'xlsx':return workbook(ensure(get('task',p,b.id)))
  case 'verify':case 'skill':{
   if(action==='skill'){
    const d=ensure(Object.hasOwn(defs,b.id)&&defs[b.id])
    ensure(d.version===b.version,'版本已更新，请刷新后重试')
    defs[d.id]={...d,version:d.version+1,instructions:required.max(8000).parse(b.instructions),words:z.array(required.max(30)).min(1).max(60).parse(b.words)}
   }
   const results=await verify(defs)
   if(action==='skill'){
    ensure(results.every(x=>x.ok),'案例未通过，未发布。请检查触发词。'+results.filter(x=>!x.ok).map(x=>x.label).join('、'))
    save('skill','',defs[b.id])
    save('skill-version','',{...defs[b.id],id:b.id+'-'+defs[b.id].version})
   }
   return results
  }
  case 'settings':{
   const c=config(settings(),z.object({model:required,base:required,key:z.string().max(3000),clear:z.boolean()}).parse(b.config))
   save('config','',{id:'provider',...c})
   return config(c)
  }
  case 'ping':await chat(provider(settings()),'Reply only OK','Connection test');return {ok:true}
  case 'site-config':{
   const target=normalizeSiteUrl(b.url)
   return save('site',p,{id:'config',url:target.url,origin:target.origin})
  }
  case 'site-open':{
   const saved=ensure(get('site',p,'config'),'请先配置并确认 QA 测试站地址')
   return openSite(saved.url,siteProfile)
  }
  case 'site-inspect':{
   const saved=ensure(get('site',p,'config'),'请先配置 QA 测试站地址')
   return inspectSite(saved.url)
  }
  case 'site-plan':{
   const saved=ensure(get('site',p,'config'),'请先配置 QA 测试站地址')
   const caseText=required.max(5000).parse(b.caseText)
   const model=z.union([z.boolean(),z.literal('chatgpt')]).parse(b.model)
   const cfg=model==='chatgpt'?chatgptConfig():model?provider(settings()):null
   ensure(cfg,'网页测试计划需要 ChatGPT 或已配置的 API 模型；本地规则不能安全生成浏览器操作')
   return createSitePlan({project:p,url:saved.url,caseText,cfg})
  }
  case 'site-run':{
   const planId=required.max(64).parse(b.planId),saved=ensure(get('site',p,'config'),'请先配置 QA 测试站地址')
   return startSiteRun(p,planId,saved.origin,run=>save('browser-run',p,siteRunRecord(run)))
  }
  case 'site-resume':{
   const runId=required.max(64).parse(b.runId),approve=z.boolean().parse(b.approve),saved=ensure(get('site',p,'config'),'请先配置 QA 测试站地址')
   return resumeSiteRun(p,runId,approve,saved.origin,run=>save('browser-run',p,siteRunRecord(run)))
  }
  case 'site-close':return closeSite()
 }
 throw Error('未知操作')
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
 const host=req.headers.host
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)||req.headers.origin&&req.headers.origin!=='http://'+host){res.writeHead(403);return res.end()}
 try{
  if(req.method==='GET'&&Object.hasOwn(fileMap,req.url)){
   const [file,mime]=fileMap[req.url]
   res.setHeader('Content-Type',mime+'; charset=utf-8')
   return res.end(fs.readFileSync(path.join(root,'public',file)))
  }
  if(req.method==='GET'&&req.url==='/health')return res.end('testflow-v1')
  if(req.method!=='POST'||!req.url.startsWith('/api/')||req.headers['content-type']!=='application/json'||req.headers['x-testflow']!=='1'){res.writeHead(404);return res.end()}
  let n=0,chunks=[]
  for await(const c of req){n+=c.length;ensure(n<9e6,'请求过大');chunks.push(c)}
  const out=await api(req.url.slice(5),JSON.parse(Buffer.concat(chunks).toString()))
  if(Buffer.isBuffer(out)){
   res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
   return res.end(out)
  }
  res.setHeader('Content-Type','application/json; charset=utf-8')
  res.end(JSON.stringify(out))
 }catch(e){
  res.writeHead(400,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify({error:e instanceof z.ZodError?'请检查输入。必填字段不能为空，文字和文件不得超过长度限制。':e.message.slice(0,280)}))
 }
})
server.listen(port,'127.0.0.1',()=>console.log('TestFlow http://127.0.0.1:'+port))
let shuttingDown=false
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{
 if(shuttingDown)return
 shuttingDown=true
 const timer=setTimeout(()=>process.exit(1),5000)
 timer.unref()
 server.close(async()=>{
  try{await closeSite()}catch(error){console.error('Failed to close test browser:',error)}
  clearTimeout(timer)
  process.exit(0)
 })
})

