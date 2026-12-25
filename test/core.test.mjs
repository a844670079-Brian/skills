import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import ExcelJS from 'exceljs'
import {unzipSync,zipSync} from 'fflate'
import {definitions,payment,route,validate} from '../core/catalog.mjs'
import {execute,preflight,verify,mask,modelURL,compactLog} from '../core/engine.mjs'
import {workbook,extract,config,provider} from '../core/io.mjs'
import {assertions} from '../core/local.mjs'

test('七类表单与必填项',async()=>{
 for(const d of Object.values(definitions)){
  assert.throws(()=>preflight({id:d.id,values:[]},definitions))
  const t=await execute({id:d.id,values:d.example})
  assert.equal(t.steps[0].id,d.id)
  assert.equal(t.engine,'本地规则')
 }
 assert.throws(()=>validate('bug',{risk_level:'P0'}))
 assert.throws(()=>preflight({id:'sql',values:['select 1']},definitions),/执行场景/)
})
test('文章支付问题按顺序联动，保留缺项',async()=>{
 const {steps}=await execute({text:payment})
 assert.deepEqual(steps.map(x=>x.id),['bug','logs','sql','regression'])
 assert.match(steps[1].output.need_more_info.join(),/trace/i)
 assert.match(steps[2].output.index_advice,/EXPLAIN/)
 assert.equal(steps[3].output.cases.filter(x=>x.category==='必测').length,6)
 assert.ok((await verify(definitions)).every(x=>x.ok))
 assert.ok((await verify({...definitions,bug:{...definitions.bug,words:['其他']}})).some(x=>!x.ok))
})
test('只读已发布的相关知识，支持禁用',async()=>{
 const refs=[false,true].map(published=>({id:String(published),category:'历史缺陷',published,title:'订单支付',body:'支付测试'}))
 const t=await execute({text:payment},definitions,refs)
 assert.deepEqual(t.steps[0].refs.map(x=>x.id),['true'])
 const without=await execute({text:payment,knowledge:false},definitions,refs)
 assert.equal(without.steps[0].refs.length,0)
})
test('日志过滤、报告核算、断言判定',async()=>{
 const logs=await execute({id:'logs',values:['traceId=x error\ntraceId=y warn','x']})
 assert.equal(logs.steps[0].output.timeline.length,1)
 const report=await execute({id:'report',values:definitions.report.example})
 assert.match(report.steps[0].output.execution,/94.7%/)
 assert.equal(assertions('{"a":{"b":false}}','字段 a.b\n排除 ok').checks[0],'通过 · 字段 a.b')
 assert.match(assertions('ok','字段 a').checks[0],/失败/)
 assert.deepEqual(route('请生成测试用例，异常分支登录失败，含错误日志').map(x=>x.id),['cases'])
})
test('四步联动只调用一次模型，字段错漏时停止',async()=>{
 const seen=[]
 const srv=createServer(async(req,res)=>{
  let body=''
  for await(const c of req)body+=c
  const payload=JSON.parse(body)
  seen.push(JSON.parse(payload.messages[1].content))
  const expected=(await execute({text:payment})).steps[seen.length-1]?.output||{}
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(expected)}}]}))
 })
 srv.listen(0,'127.0.0.1');await once(srv,'listening')
 const cfg={base:'http://127.0.0.1:'+srv.address().port+'/v1',model:'stub'}
 try{
  const t=await execute({text:payment},definitions,[],cfg)
  assert.equal(t.engine,'stub')
  assert.equal(seen.length,1)
  assert.deepEqual(t.steps.map(s=>s.engine),['stub','本地规则','本地规则','本地规则'])
  await assert.rejects(execute({text:payment},definitions,[],cfg),/校验失败/)
 }finally{srv.close()}
})
test('长日志保留首尾和错误，边界条件转换为具体数值',async()=>{
 const text='start\n'+'info\n'.repeat(1000)+'ERROR lost\n'+'info\n'.repeat(2000)+'end'
 const sample=compactLog(text)
 assert.ok(sample.length<6000&&sample.startsWith('start')&&sample.endsWith('end')&&sample.includes('ERROR lost'))
 const r=await execute({id:'cases',values:['昵称为 2 至 8 个字符']})
 const titles=r.steps[0].output.cases.map(x=>x.title)
 for(const n of [1,2,8,9])assert.ok(titles.some(x=>x.endsWith(n+'个字符')))
})
test('兼容地址切换不携带旧密钥，常见敏感字段遮盖',()=>{
 assert.throws(()=>modelURL('http://example.com'))
 assert.equal(config({base:'https://old.com',secret:'123'},{base:'https://example.com',model:'q'}).secret,'')
 assert.equal(provider({base:'http://localhost:8091',model:'q'}).key,'')
 assert.doesNotMatch(mask('token=123abc\npassword: abc123\n13800000000'),/123abc|abc123|13800000000/)
})
test('Excel 导出后再读取内容',async()=>{
 const t=await execute({id:'cases',values:definitions.cases.example})
 const data=await workbook(t)
 const {body}=await extract('data.xlsx',data)
 assert.match(body,/验证码/)
 assert.match(body,/未执行/)
 assert.match(body,/待复核/)
})
test('导入命名空间前缀和绝对表格关系的 Excel',async()=>{
 const source=new ExcelJS.Workbook(),sheet=source.addWorksheet('用例')
 sheet.addTable({name:'CasesTable',ref:'A1',headerRow:true,columns:[{name:'标题'}],rows:[['Representative case']]})
 const files=unzipSync(Buffer.from(await source.xlsx.writeBuffer()))
 const encoder=new TextEncoder(),decoder=new TextDecoder()
 for(const [name,data] of Object.entries(files)){
  if(/^xl\/.*\.xml$/i.test(name)){
   let xml=decoder.decode(data)
   const namespace=xml.match(/\bxmlns="([^"]+)"/)?.[1]
   if(namespace){
    xml=xml.replace(/<(\/?)([A-Za-z_][\w.-]*)(?=[\s/>])/g,'<$1x:$2')
    xml=xml.replace(/<x:([A-Za-z_][\w.-]*)(?=[\s/>])/,(_,tag)=>`<x:${tag} xmlns:x="${namespace}"`)
    files[name]=encoder.encode(xml)
   }
  }else if(/^xl\/worksheets\/_rels\/sheet\d+\.xml\.rels$/i.test(name)){
   files[name]=encoder.encode(decoder.decode(data).replace(/Target="\.\.\/tables\//g,'Target="/xl/tables/'))
  }
 }
 const {body}=await extract('cases.xlsx',zipSync(files))
 assert.match(body,/Representative case/)
})
