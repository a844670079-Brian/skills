import test from 'node:test'
import assert from 'node:assert/strict'
import {isSensitiveSiteAction,normalizeSiteUrl,validateSitePlan} from '../core/site-browser.mjs'

test('网页测试地址必须是干净的 HTTPS 主机地址',()=>{
 assert.deepEqual(normalizeSiteUrl('https://qa.example.test/app/'),{url:'https://qa.example.test/app',origin:'https://qa.example.test'})
 for(const url of [
  'http://qa.example.test',
  'https://user:pass@qa.example.test',
  'https://qa.example.test/path?token=x',
  'https://qa.example.test/#secret',
  'https://localhost',
  'https://127.0.0.1',
  'https://qa.local'
 ])assert.throws(()=>normalizeSiteUrl(url))
})

test('网页测试计划只接受有限且结构化的动作',()=>{
 const plan=validateSitePlan({steps:[
  {action:'click',target:{role:'button',name:'查询'}},
  {action:'fill',target:{role:'textbox',name:'订单号'},value:'TEST-001'},
  {action:'fill',target:{role:'searchbox',name:'关键字'},value:'优惠券'},
  {action:'fill',target:{role:'spinbutton',name:'数量'},value:'2'},
  {action:'expectText',text:'查询成功'}
 ]})
 assert.equal(plan.steps.length,5)
 assert.throws(()=>validateSitePlan({steps:[{action:'run',code:'alert(1)'}]}))
 assert.throws(()=>validateSitePlan({steps:[{action:'fill',target:{role:'textbox',name:'密码'},value:'secret'}]}),/手动填写/)
 assert.throws(()=>validateSitePlan({steps:Array(16).fill({action:'expectText',text:'ready'})}))
})

test('高风险点击需要单独审批',()=>{
 assert.equal(isSensitiveSiteAction({action:'click',target:{role:'button',name:'查询'}}),false)
 assert.equal(isSensitiveSiteAction({action:'click',target:{role:'button',name:'提交订单'}}),true)
 assert.equal(isSensitiveSiteAction({action:'click',target:{role:'button',name:'Delete record'}}),true)
})
