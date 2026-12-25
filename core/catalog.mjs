import fs from 'node:fs'
import {parse} from 'yaml'
import {z} from 'zod'

export const categories = ['历史用例','历史缺陷','需求文档','日志规范','表结构']
const text=z.string().trim().min(1).max(5000), list=z.array(text).max(50)
const level=z.enum(['P0','P1','P2','P3'])
const row=z.object({id:text,title:text,priority:level,category:text,precondition:text,steps:text,expected:text})
const core={risk_level:level,human_review_points:list.min(1),need_more_info:list}
export const schemas={
  cases:z.object({cases:z.array(row).min(3).max(60),...core}),
  bug:z.object({phenomenon:text,affected_modules:list.min(1),possible_causes:list.min(1),recommended_logs:list,recommended_sql:list,related_history_bugs:list,regression_scope:list,risk_reason:text,...core}),
  logs:z.object({summary:text,timeline:list,keywords:list,suggestions:list.min(1),...core}),
  sql:z.object({risks:list.min(1),where_review:text,index_advice:text,join_sort:text,explain_suggestions:list.min(1),...core}),
  regression:z.object({cases:z.array(row.extend({category:z.enum(['必测','建议测','抽测'])})).min(6).max(60),...core}),
  report:z.object({conclusion:text,overview:text,execution:text,defects:text,risks:list,...core}),
  prompt:z.object({response:text,checks:list.min(1),decision:text,...core})
}

const catalog=[
 ['cases','design-cases','生成用例','需求转测试用例','需求|生成用例|测试点|用例设计|验收标准|测试用例|接口文档|swagger|PRD',[0,1,2],
   ['需求描述','关联模块','优先级'],['用户可以使用手机号和短信验证码登录。验证码为 6 位数字，有效期 5 分钟，使用一次后失效。','用户登录','P1']],
 ['bug','triage-bug','Bug 分析','定位缺陷与影响','Bug|缺陷|报错|复现|未更新|仍为|仍显示|异常|失败|未支付|不一致',[1,2,3,4],
   ['问题现象','错误日志','复现步骤与环境'],['用户支付成功后，订单仍显示待支付。','14:08:09 ERROR payment callback: lock wait timeout','测试环境，提交订单并完成付款后刷新订单详情。']],
 ['logs','trace-logs','日志排查','追踪异常链路','日志|traceid|exception|timeout|lock wait|error|堆栈|调用链|锁等待',[1,3],
   ['日志片段','traceId','时间范围'],['10:05:02 INFO traceId=demo-8 gateway request\n10:05:04 ERROR traceId=demo-8 order ConnectionTimeout\n10:05:05 WARN traceId=demo-8 gateway returned 504','demo-8','10:05–10:06']],
 ['sql','review-sql','SQL 分析','检查查询风险','SQL|select |insert into |delete from |update |explain|索引|慢查询|lock wait|锁等待',[4,1],
   ['SQL 语句','执行场景','期望结果或执行计划'],["SELECT * FROM orders WHERE created_at >= '2026-01-01' ORDER BY created_at DESC LIMIT 50 OFFSET 10000;","后台订单列表按创建时间分页","检查深分页与排序开销"],2],
 ['regression','plan-regression','回归清单','变更影响评估','回归|改动|变更|改版|刚改|影响范围|版本更新',[0,1,2],
   ['变更说明','影响范围','已有用例'],['支付回调增加了事务重试和幂等校验。','支付、订单、退款','已覆盖单笔支付成功流程。']],
 ['report','summarize-run','测试报告','汇总质量风险','测试报告|发布报告|质量结论|执行结果|上线建议',[1,2],
   ['测试轮次','用例执行结果','缺陷统计'],['订单模块 v2.4 第二轮','总计 150 条，通过 142 条，失败 8 条。','2 个 P0 缺陷尚未修复，集中在支付回调。'],3],
 ['prompt','check-prompt','Prompt 测试','校验输出断言','prompt|提示词|模型输出|断言',[],
   ['被测提示词','测试样例','断言规则','已有响应'],['判断输入属于哪类任务。只返回 JSON 对象，字段 route 表示任务类型。','支付后订单仍为待支付，应归类为 Bug。','字段 route\n包含 Bug\n排除 已确认根因','{"route":"Bug"}'],3]
]
export const definitions = Object.fromEntries(catalog.map(([id,name,title,sub,words,k,labels,example,required=1])=>{
 const raw=fs.readFileSync(new URL('../skills/'+name+'/SKILL.md',import.meta.url),'utf8')
 const [,meta,body]=raw.split(/^---\s*$/m)
 const info=parse(meta)
 if(info.name!==name||!info.description||!body?.trim()) throw Error('无效 Skill '+name)
 return [id,{id,name,title,sub,words:words.split('|'),categories:k.map(i=>categories[i]),labels,example,required,description:info.description,instructions:body.trim(),version:1}]
}))
export const payment='用户支付成功后，订单仍显示待支付。日志中出现 lock wait timeout，本次版本刚改了支付回调事务处理。请排查问题并给出回归清单。'
export const fields={cases:'用例列表',risk_level:'风险等级',risk_reason:'定级依据',human_review_points:'人工复核点',need_more_info:'需补充信息',phenomenon:'问题现象',affected_modules:'影响模块',possible_causes:'待验证原因',recommended_logs:'日志方向',recommended_sql:'查询方向',related_history_bugs:'相似缺陷',regression_scope:'回归范围',summary:'异常摘要',timeline:'事件记录',keywords:'异常关键词',suggestions:'排查建议',risks:'风险点',where_review:'过滤条件',index_advice:'索引分析',join_sort:'关联与排序',explain_suggestions:'执行计划验证',conclusion:'风险建议',overview:'概述',execution:'执行情况',defects:'缺陷分布',response:'实际响应',checks:'断言结果',decision:'检查结论'}
export function route(text,defs=definitions){
 const low=text.toLowerCase()
 let hits=Object.values(defs).map(d=>({id:d.id,reasons:d.words.filter(w=>low.includes(w.toLowerCase()))})).filter(x=>x.reasons.length)
 // Explicit authoring requests commonly contain nested examples of failures.
 const intent=/^(?:请|帮我|请帮我)?(?:生成|编写|输出|设计|整理|写一份|写|创建)?.{0,10}?(测试报告|回归清单|测试用例|提示词|prompt\s*测试)/i.exec(text)?.[1]
 let focus=intent&&(/报告/.test(intent)?'report':/回归/.test(intent)?'regression':/用例/.test(intent)?'cases':'prompt')
 if(!focus&&hits.some(x=>x.id==='report')) focus='report'
 if(!focus&&hits.some(x=>x.id==='prompt')) focus='prompt'
 if(!focus&&hits.some(x=>x.id==='cases')&&!hits.some(x=>x.id==='bug'&&x.reasons.some(r=>/仍|未更新|复现/.test(r)))) focus='cases'
 if(focus&&hits.some(x=>x.id===focus)) hits=hits.filter(x=>x.id===focus)
 if(hits.some(x=>x.id==='logs')&&!/复现|现象|仍|未更新|缺陷|bug|不一致|未支付/i.test(low)) hits=hits.filter(x=>x.id!=='bug')
 if(hits.some(x=>x.id==='sql')&&/^\s*(select|update|delete|insert|explain)\b/i.test(low))hits=hits.filter(x=>x.id==='sql')
 return hits.length?hits:[{id:'cases',reasons:['未命中特定类型，默认按需求设计用例']}]
}
export function validate(id,output){
 const result=schemas[id].safeParse(output)
 if(!result.success) throw Error(definitions[id].title+'输出校验失败，请重新生成或修改内容。缺失或格式不符的字段有 '+result.error.issues.slice(0,4).map(x=>x.path.join('.')||'结果').join('、'))
 const data=result.data
 if(data.cases&&new Set(data.cases.map(x=>x.id)).size!==data.cases.length)throw Error('用例编号重复，请重新生成')
 if(id==='regression'&&new Set(data.cases.filter(x=>x.category==='必测').map(x=>x.title)).size<6) throw Error('回归清单需要至少 6 个不同的必测项')
 return data
}
export function formatDef(d){
 return {...d,fields:Object.keys(schemas[d.id].shape).map(k=>fields[k]||k)}
}
