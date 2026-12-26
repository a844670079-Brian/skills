import test from 'node:test'
import assert from 'node:assert/strict'
import {grafana,redact} from '../core/grafana.mjs'
const args={env:'us',label:'service',service:'gateway',keyword:'error" |= "foo',minutes:15}
test('Grafana escapes literal filters and excludes labels and credentials',async()=>{
 const r=await grafana(args,async(env,run)=>run(async(name,p)=>{
  if(name==='list_datasources')return {datasources:[{type:'loki',uid:'test'}]}
  assert.equal(p.logql,'{service="gateway"} |= '+JSON.stringify(args.keyword))
  return {data:[{timestamp:'now',line:'ERROR token=private',labels:{secret:'private'}},{timestamp:'before',line:'ERROR timeout'}]}
 }))
 assert.match(r.body,/^before ERROR timeout/)
 assert.doesNotMatch(r.body,/private/)
 assert.doesNotMatch(redact('OTP: 654321 phone 13800138000'),/654321|13800138000/)
})
test('Grafana rejects arbitrary environments and labels before connecting',async()=>{
 for(const patch of [{env:'custom'},{label:'bad'},{minutes:999}])await assert.rejects(grafana({...args,...patch},()=>assert.fail()),{name:'ZodError'})
})
