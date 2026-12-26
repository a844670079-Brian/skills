import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {definitions} from '../core/catalog.mjs'
import {dedupeCaseTitles,execute} from '../core/engine.mjs'

const row=(id,title,steps='Open the page')=>({id,title,priority:'P1',category:'正常',precondition:'User is signed in',steps,expected:'The page is displayed'})
async function runWithModel(input,response){
 const server=createServer(async(req,res)=>{
  for await(const _ of req){}
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(response)}}]}))
 })
 server.listen(0,'127.0.0.1');await once(server,'listening')
 try{return await execute(input,definitions,[],{base:'http://127.0.0.1:'+server.address().port+'/v1',model:'stub'})}
 finally{server.close()}
}

test('按规范化标题去重并保留首次出现的用例',()=>{
 const first=row('TC-001',' 登录成功 ')
 const cases=[first,row('TC-002','登录成功'),row('TC-003','验证码错误')]
 const result=dedupeCaseTitles(cases)
 assert.deepEqual(result,[first,cases[2]])
 assert.notEqual(result,cases)
})

test('生成结果去除重名用例并提示人工复核',async()=>{
 const input={id:'cases',values:definitions.cases.example}
 const original=(await execute(input)).steps[0].output
 const response={...original,cases:[...original.cases,row(original.cases[0].id,original.cases[0].title,'Different steps')]}
 const result=await runWithModel(input,response)
 assert.equal(result.steps[0].output.cases.length,original.cases.length)
 assert.ok(result.steps[0].output.human_review_points.some(x=>x.includes('按标题去重')))
})

test('去重后低于最低数量时明确停止生成',async()=>{
 const input={id:'cases',values:definitions.cases.example}
 const original=(await execute(input)).steps[0].output
 const response={...original,cases:[original.cases[0],original.cases[1],row('TC-DUP',original.cases[0].title)]}
 await assert.rejects(runWithModel(input,response),/按标题去重后用例不足最低数量/)
})

test('回归清单去重后不足六个必测项时明确停止生成',async()=>{
 const input={id:'regression',values:definitions.regression.example}
 const original=(await execute(input)).steps[0].output
 const mandatory=original.cases.filter(x=>x.category==='必测')
 const response={...original,cases:original.cases.map(x=>x.id===mandatory[1].id?{...x,title:mandatory[0].title}:x)}
 await assert.rejects(runWithModel(input,response),/回归清单不足 6 个不同的必测项/)
})
