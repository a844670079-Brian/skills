import test from 'node:test'
import assert from 'node:assert/strict'
import {findRecentDuplicate,taskDedupeWindowMs,taskFingerprint} from '../core/task-dedupe.mjs'

const input={title:'登录用例',text:'手机号登录成功',model:false,knowledge:true}
const content='手机号登录成功'
const steps=[{id:'cases',version:2,refs:[{id:'asset-1',version:3}]}]

test('任务指纹忽略无关空白但区分生成条件',()=>{
 const key=taskFingerprint(input,content,steps)
 assert.equal(taskFingerprint({...input,title:' 登录用例 '},' 手机号登录成功 ',steps),key)
 assert.notEqual(taskFingerprint({...input,model:'chatgpt'},content,steps),key)
 assert.notEqual(taskFingerprint(input,content,[{...steps[0],version:3}]),key)
 assert.notEqual(taskFingerprint(input,content,[{...steps[0],refs:[]}]),key)
})

test('只复用两分钟内的同项目匹配任务并兼容旧记录',()=>{
 const now=Date.now(),key=taskFingerprint(input,content,steps)
 const recent={id:'recent',created:now-1000,input,content,steps}
 const stale={id:'stale',created:now-taskDedupeWindowMs-1,input,content,steps}
 assert.equal(findRecentDuplicate([stale,recent],key,now),recent)
 assert.equal(findRecentDuplicate([stale],key,now),undefined)
 assert.equal(findRecentDuplicate([{...recent,created:now+1}],key,now),undefined)
 assert.equal(findRecentDuplicate([{...recent,sample:true}],key,now),undefined)
})
