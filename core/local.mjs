const uniq=xs=>[...new Set(xs)]
const snippet=(s,n=80)=>s.replace(/\s+/g,' ').slice(0,n)
const traceRE=/trace[_ -]?id\s*[=：:"\s]+\s*([a-z0-9_-]+)/i
const payRE=/支付|付款|扣款|payment/i
const lockRE=/lock wait|锁等待|deadlock/i
// Only infer test points for explicit, integral ranges. Keep units from the source.
function boundaries(text,add){
 const patterns=[
  /(?:至少|不少于|不低于|最少|最小(?:值)?(?:为)?|>=|≥)\s*(\d{1,8})\s*(个字符|位|字|个|次|件|天|条|张|人|份|秒|分钟|MB|KB|分)?/gi,
  /(?:至多|不超过|不得超过|不能超过|最多|最大(?:值)?(?:为)?|<=|≤)\s*(\d{1,8})\s*(个字符|位|字|个|次|件|天|条|张|人|份|秒|分钟|MB|KB|分)?/gi
 ]
 const seen=new Set()
 function points(i,n,unit,label){
  if(!unit||seen.size>=4||seen.has(label+i+n+unit))return
  seen.add(label+i+n+unit)
  const kind=i?'上限':'下限'
  for(const value of [n,n+(i?1:-1)]){
   const valid=value===n
   add('边界',label+(valid?'达到':'超出')+kind+' '+value+unit,'其他条件保持有效，将「'+label+'」设为 '+value+unit+' 后提交。',valid?'满足'+kind+'约束，操作可继续。':'超出允许范围，操作被拦截且原数据不变。')
  }
 }
 const label=m=>text.slice(0,m.index).split(/[，。；：、,:\s\n]/).at(-1).slice(-14).replace(/(?:长度|范围)?(?:为|是)$/,'')||'输入值'
 for(const [i,re] of patterns.entries())for(const m of text.matchAll(re))points(i,Number(m[1]),m[2],label(m))
 for(const m of text.matchAll(/(\d{1,8})\s*[-~～至到–]\s*(\d{1,8})\s*(个字符|位|字|个|次|件|天|条|张|人|份|秒|分钟|MB|KB|分)/gi)){
  if(+m[1]<+m[2]){points(0,+m[1],m[3],label(m));points(1,+m[2],m[3],label(m))}
 }
}
function scope(text){
 const terms=['支付','订单','登录','验证码','退款','账户','注册','库存','搜索','导出','优惠券','消息','回调','接口','权限','购物车']
 return terms.filter(t=>text.includes(t))
}
export function retrieve(text,assets,def){
 const words=uniq((text.toLowerCase().match(/[a-z0-9_]{3,}|[\u4e00-\u9fff]+/g)||[]).flatMap(t=>/^[a-z0-9_]/.test(t)?[t]:Array.from(t.slice(1),(_,i)=>t.slice(i,i+2)))).filter(w=>!['分析','用户','测试','是否','生成','情况','功能','需求','问题','需要','结果','日志','接口','场景','一个','版本'].includes(w)).slice(0,250)
 return assets.filter(a=>a.published&&def.categories.includes(a.category)).map(a=>{
  let hay=(a.title+'\n'+a.body).toLowerCase()
  let matches=words.filter(w=>hay.includes(w))
  let idx=hay.indexOf(matches[0])
  return {id:a.id,version:a.version,title:a.title,category:a.category,score:matches.length,matches:matches.slice(0,6),excerpt:a.body.slice(Math.max(0,idx-180),Math.max(0,idx-180)+1100)}
 }).filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,4)
}
function design(t,v,reg,refs){
 const pay=payRE.test(t),sms=/验证码/.test(t)
 const mod=(!reg&&v[1])||scope(t).slice(0,2).join('与')||snippet(t,18)
 const subject=snippet(v[0]||t)
 const rows=[]
 function add(type,title,steps,expected,p='P1',pre='测试环境已部署，准备独立测试数据'){
  rows.push({id:(reg?'RG':'TC')+'-'+String(rows.length+1).padStart(3,'0'),category:reg?({'建议测':'建议测','抽测':'抽测'}[type]||'必测'):type,title,precondition:pre,steps,expected,priority:!reg&&/^P[0-3]$/.test(v[2])?v[2]:p})
 }
 if(pay){
  add('正常','支付成功后同步订单','创建订单并支付，收到成功回调后重新查询订单和支付流水','订单与成功流水关联，金额一致且只入账一次','P0')
  add('异常','支付失败时保持未结算','模拟渠道返回失败，检查订单和余额','订单不标为已支付，余额无重复变更','P0')
  add('边界','相同回调连续投递两次','按相同交易号连续投递两次成功回调','仅第一次产生有效状态变更，后续请求不重复入账','P0')
  add('并发','并发处理同一交易','并行处理同一交易号的两个通知，查询流水与订单','无重复记录，最终状态一致')
  add('异常','事务锁等待后恢复','在隔离测试环境模拟锁等待超时，释放占用并触发重试','失败事务无部分写入，重试完成后账单一致')
  add('状态','回调延迟与乱序','成功回调落库后再送达旧的处理中通知','成功状态不会被较早通知覆盖')
  add(reg?'建议测':'异常','回调金额与订单不一致','模拟金额不一致的支付通知并查询订单','不错误结算，异常可追查')
  add(reg?'抽测':'正常','退款后再次收到支付通知','完成退款，重新投递原支付通知','退款记录不丢失，订单不会重新结算','P2')
 }else if(sms){
  const length=Number(t.match(/(\d+)\s*位/)?.[1]||0), life=t.match(/\d+\s*(分钟|秒|小时)/)?.[0]||'约定有效期'
  add('正常','有效验证码完成验证','为有效手机号申请验证码，在'+life+'内正确提交','验证成功，进入约定的后续页面','P0')
  add('异常','错误验证码','输入与当前验证码不同且格式合法的值','校验失败，不建立新会话')
  add('异常','手机号格式错误','使用位数不符的手机号请求验证码','无有效验证码下发，提示检查手机号')
  add('边界','验证码长度不足',length?'输入 '+(length-1)+' 位验证码':'将合法验证码末位删去后提交','校验失败，不能进入下一个步骤')
  add('边界','超过有效期','等待超过'+life+'再提交原验证码','验证码过期，无法继续验证')
  add('边界','恰好达到有效期','精确控制服务端时间，在'+life+'边界提交','按服务端约定判断，需确认边界是否含等号')
  add('异常','验证码重复使用','第一次验证通过后使用原验证码再次提交','按一次性使用规则检查，不能重复建立会话')
  add(reg?'建议测':'并发','重复申请验证码','连续请求两次，对比前后两条验证码的可用性','旧码有效性符合重发策略，需确认重发间隔')
  add(reg?'抽测':'兼容','刷新页面后提交','收到验证码后刷新并重新输入','有效期判断与刷新前保持一致','P2')
 }else{
  add('正常',mod+'主流程','按需求准备有效输入并执行操作。'+subject,'验收条件逐项成立，刷新后核对最终状态。'+subject)
  add('异常',mod+'必要输入为空','清空关键输入项后重新执行'+mod,'阻止无效操作，原有数据保持不变')
  add('边界',mod+'临界值', '对'+subject+'分别使用最小、最大允许值和超出范围一档的值','合法边界可处理，越界输入被拒绝且可修正')
  add('权限',mod+'角色限制','以无此操作权限的测试角色执行'+mod,'受限数据和操作对该角色不可用')
  add('异常',mod+'中断恢复','在执行过程中模拟断网，恢复后重试','没有部分提交或重复数据，可确认最终处理结果')
  add('并发',mod+'重复操作','对同一条数据连续提交两次，检查关联记录','相关记录数量与业务约束一致，没有意外的重复副作用')
  add(reg?'建议测':'状态',mod+'上下游同步','完成操作后在关联模块核对同一对象','上下游记录的标识和状态一致')
  add(reg?'抽测':'兼容',mod+'不同客户端','在另一受支持的客户端重复主流程','关键操作和数据呈现一致','P2')
 }
 if(!reg)boundaries(v[0]||t,add)
 for(const a of refs.filter(x=>x.category==='历史用例'))add(reg?'建议测':'历史用例',a.title,'复跑已发布用例。'+snippet(a.excerpt,300),'逐项核对原用例的预期结果，记录差异')
 return rows
}
export function assertions(response,criteria){
 let data
 try{ data=JSON.parse(response) }catch{}
 let checks=criteria.split('\n').map(x=>x.trim()).filter(Boolean).map(rule=>{
  const [,op='包含',term=rule]=rule.match(/^(字段|包含|排除|等于)[：:\s]+(.+)$/)||[]
  const ok=op==='排除'?!response.includes(term):op==='等于'?response.trim()===term:response.includes(term)
  let found=data
  if(op==='字段')for(const key of term.split('.'))found=found!=null&&Object.hasOwn(found,key)?found[key]:undefined
  return ((op==='字段'?found!==undefined:ok)?'通过 · ':'失败 · ')+rule
 })
 return {response,checks,decision:checks.every(x=>x.startsWith('通过'))?'断言全部通过，待人工判断内容质量':'有断言未通过，请检查提示词或响应'}
}
export function local(id,t,v,refs,previous=[]){
 const mods=scope(t),pay=payRE.test(t),lock=lockRE.test(t),trace=(id==='logs'&&v[1])||t.match(traceRE)?.[1]
 const base={risk_level:/资损|重复扣款|数据丢失|P0/i.test(t)?'P0':/失败|异常|超时|timeout|仍显示|未更新|错误|支付/i.test(t)?'P1':'P2',human_review_points:['核对原始证据与业务规则','确认风险分级和待补充项'],need_more_info:[]}
 if(id==='cases'||id==='regression'){
  const rows=design(t,v,id==='regression',refs)
  return {...base,cases:rows,risk_level:rows.map(x=>x.priority).sort()[0],need_more_info:['请确认未写明的边界与例外规则，按项目实际调整候选预期。']}
 }
 if(id==='bug'){
  return {...base,phenomenon:snippet(v[0]||t.split(/[。\n]/)[0],450),affected_modules:mods.length?mods:['需结合入口确认所属模块'],
   possible_causes:[lock?'日志出现锁等待，需对照事务时间线核查是否阻塞了写入。':pay?'需检查回调是否送达，以及状态更新是否提交。':'需对照复现步骤逐层核对请求参数、服务响应与落库结果。'],
   recommended_logs:[trace?'筛选 traceId='+trace:'按请求标识和时间窗口关联入口与下游日志',pay?'对照支付渠道通知、消费重试与订单状态变更事件':'从首条错误前后查找调用与返回记录'],
   recommended_sql:[pay?'用同一订单号比对订单与支付流水的状态、金额和更新时间':'按业务主键核对变更前后的字段与更新时间'],
   related_history_bugs:refs.filter(x=>x.category==='历史缺陷').map(x=>x.title),regression_scope:[...mods,'主流程','失败重试与重复提交'],
   risk_reason:pay?'涉及账务一致性，需核对受影响交易数。':'按现有异常线索初评，需确认影响范围及复现率。',need_more_info:[...(!trace?['traceId 或请求标识']:[]),'影响范围与可复现频率']}
 }
 if(id==='logs'){
  const lines=(v[0]||t).split('\n').filter(x=>x.trim()&&(!trace||!traceRE.test(x)||x.match(traceRE)?.[1]===trace))
  const keys=uniq(lines.join(' ').match(/lock wait timeout|[\w.]*exception|[\w.]*timeout|error|warn|failed|超时|锁等待|失败|异常|\b[45]\d\d\b/ig)||[])
  return {...base,summary:(trace?'按 '+trace+' 筛选。':'仅列已观察事件，无法还原完整链路。')+(keys.length?'优先检查 '+keys.join('、'):'没有明确的错误关键词'),keywords:keys.slice(0,30),timeline:lines.slice(0,20).map(l=>snippet(l,350)),suggestions:[lock?'核对锁持有事务、等待时长、回滚及重试记录':'检查首条错误前后的依赖调用、耗时与返回码',...(previous.find(s=>s.id==='bug')?.output.recommended_logs||[])],need_more_info:trace?lines.length?[]:['对应 traceId 的日志']:['traceId 与完整时间窗口']}
 }
 if(id==='sql'){
  const sql=v[0]||t,has=/\b(SELECT|UPDATE|INSERT|DELETE|WITH)\b/i.test(sql),where=/\bWHERE\b/i.test(sql)
  const risks=[!has&&'没有原始 SQL，当前仅提供排查方向',lock&&'核查事务范围、锁等待和同一业务键的并发更新',/\b(delete|update)\b/i.test(sql)&&!where&&'写操作缺少 WHERE，存在大范围写入风险',/select\s+\*/i.test(sql)&&'返回所有列可能增加传输开销',/offset\s+[1-9]\d{3,}/i.test(sql)&&'深分页可能需要跳过大量记录，可以对比游标分页',...(previous.find(s=>s.id==='bug')?.output.recommended_sql||[])].filter(Boolean)
  return {...base,risks:risks.length?risks:['需要结合数据分布确认访问范围及实际耗时'],where_review:where?'检查条件选择性和列类型，避免隐式转换':'未见 WHERE 条件，需确认查询范围',index_advice:'没有充足证据判断索引命中情况，请比对扫描行数和过滤比例。',join_sort:[/\bjoin\b/i.test(sql)&&'核对关联键唯一性与连接基数',/order\s+by/i.test(sql)&&'核对排序开销与分页稳定性'].filter(Boolean).join('。')||'暂未识别关联或排序条件',explain_suggestions:['在测试环境取得 EXPLAIN，核对访问类型、预估行数和排序节点'],need_more_info:[...(!has?['原始 SQL 与参数']:[]),'执行计划与实际数据量']}
 }
 if(id==='report'){
  const exec=v[1]||t, count=word=>Number(exec.match(new RegExp('(?:'+word+')[：:共为\\s]*(\\d+)'))?.[1]??NaN)
  const n=count('总计|共计|总数|总用例|合计'),pass=count('通过'),fail=count('失败')
  const counts=[pass,fail,count('阻塞'),count('未执行')].filter(Number.isFinite),sum=counts.reduce((a,b)=>a+b,0)
  const bad=Number.isFinite(n)&&(sum>n||counts.length===4&&sum!==n)
  const hold=/[1-9]\d*\s*个?\s*P[01]|未修复|未解决|(?:阻塞|未执行)[：:\s]*[1-9]/i.test(t)||fail>0||bad
  return {...base,conclusion:hold?'建议暂缓发布评审，先核对未通过项及高风险缺陷。':'建议补齐证据后由负责人评估发布风险。',overview:snippet(v[0]||t,300),execution:snippet(exec,1200).replace(/。$/,'')+(n>0&&pass>=0&&!bad?'。通过率 '+(pass/n*100).toFixed(1)+'%（按总数）':''),defects:v[2]||'请补充分级统计',risks:[bad?'分项与总数不符，请重新核对':fail>0?'失败项需跟踪修复和复测':'核对未覆盖范围和遗留缺陷'],need_more_info:[...(!v[2]?['缺陷统计']:[]),...(!n||!Number.isFinite(pass)||bad?['完整且一致的执行数据']:[])]}
 }
 throw Error('请通过 Prompt 表单提供断言')
}
