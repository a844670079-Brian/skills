import {createHash} from 'node:crypto'

export const taskDedupeWindowMs=2*60*1000

export function taskFingerprint(input,content,steps){
 const payload={
  title:String(input?.title||'').trim(),
  content:String(content||'').trim(),
  skill:input?.id||null,
  values:(input?.values||[]).map(value=>String(value).trim()),
  model:input?.model==='chatgpt'?'chatgpt':input?.model===true,
  knowledge:input?.knowledge!==false,
  steps:(steps||[]).map(step=>({
   id:step.id,
   version:step.version,
   refs:(step.refs||[]).map(ref=>[ref.id,ref.version])
  }))
 }
 return createHash('sha256').update(JSON.stringify(payload)).digest('hex')
}

export function findRecentDuplicate(tasks,fingerprint,now=Date.now()){
 return tasks.find(task=>{
  if(task.sample)return false
  const age=now-task.created
  if(age<0||age>taskDedupeWindowMs)return false
  const key=task.dedupeKey||taskFingerprint(task.input,task.content,task.steps)
  return key===fingerprint
 })
}
