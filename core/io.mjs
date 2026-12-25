import ExcelJS from 'exceljs'
import mammoth from 'mammoth'
import {unzipSync,zipSync} from 'fflate'
import {spawnSync} from 'node:child_process'
import {defaultBase,modelURL} from './engine.mjs'
import {fields, definitions} from './catalog.mjs'

function dpapi(input,encrypt){
 if(process.platform!=='win32')throw Error('此系统仅支持通过环境变量设置密钥')
 const op=encrypt?'[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($value),$null,0))':'[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($value),$null,0))'
 const p=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','Add-Type -AssemblyName System.Security; $value=[Console]::In.ReadToEnd(); '+op],{input,windowsHide:true,encoding:'utf8',timeout:10000})
 if(p.status||!p.stdout.trim())throw Error('系统密钥存储不可用，请检查当前 Windows 用户')
 return p.stdout.trim()
}
export function config(saved={},edit){
 if(edit){
  let base=modelURL(edit.base),model=edit.model.trim()
  if(!model||model.length>160)throw Error('请填写模型名称')
  const secret=edit.clear?'':edit.key?dpapi(edit.key.trim(),true):base===saved.base?saved.secret:''
  return {base,model,secret}
 }
 const base=saved.base||defaultBase,model=saved.model||'gpt-4.1-mini'
 const env=base===defaultBase&&!!process.env.OPENAI_API_KEY
 return {base,model,env:!!env&&!saved.secret,hasKey:!!(env||saved.secret),isLocal:['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname)}
}
export function provider(saved){
 const c=config(saved)
 if(!c.hasKey&&!c.isLocal)throw Error('请先在模型设置中配置密钥')
 return {...c,key:saved.secret?dpapi(saved.secret,false):c.env?process.env.OPENAI_API_KEY:''}
}
function normalizeSpreadsheetXml(xml){
 const namespaces=[...xml.matchAll(/\bxmlns:([A-Za-z_][\w.-]*)=["']([^"']+)["']/g)]
  .filter(([, ,uri])=>uri==='http://schemas.openxmlformats.org/spreadsheetml/2006/main'||uri==='http://schemas.openxmlformats.org/drawingml/2006/main')
  .map(([,prefix])=>prefix.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))
 if(!namespaces.length)return xml
 return xml.replace(new RegExp(`<(/?)(?:${namespaces.join('|')}):([A-Za-z_][\\w.-]*)(?=[\\s/>])`,'g'),'<$1$2')
}
function normalizeXlsx(bytes){
 const files=unzipSync(bytes),decoder=new TextDecoder(),encoder=new TextEncoder()
 for(const [name,data] of Object.entries(files)){
  if(/\.xml$/i.test(name)){
   const xml=decoder.decode(data),normalized=normalizeSpreadsheetXml(xml)
   if(normalized!==xml)files[name]=encoder.encode(normalized)
  }else if(/^xl\/worksheets\/_rels\/sheet\d+\.xml\.rels$/i.test(name)){
   const xml=decoder.decode(data),normalized=xml.replace(/Target=(["'])\/xl\/tables\//g,'Target=$1../tables/')
   if(normalized!==xml)files[name]=encoder.encode(normalized)
  }
 }
 return zipSync(files)
}
export async function extract(name,bytes){
 let body=''
 if(/\.(docx|xlsx)$/i.test(name)){
  let size=0,count=0
  unzipSync(bytes,{filter:f=>{size+=f.originalSize;if(size>32e6||++count>1500)throw Error('文档解压后过大，请拆分');return false}})
  if(/\.docx$/i.test(name))body=(await mammoth.extractRawText({buffer:bytes})).value
  else{
   const book=new ExcelJS.Workbook()
   await book.xlsx.load(normalizeXlsx(bytes))
   for(const sheet of book.worksheets){
    body+=sheet.name+'\n'
    sheet.eachRow(row=>{if(body.length>40000)throw Error('表格提取内容超过 40000 字，请拆分');body+=row.values.slice(1).map(x=>x?.richText?x.richText.map(a=>a.text).join(''):x?.text||x?.result||String(x??'')).join('\t')+'\n'})
   }
  }
 }else if(/\.(txt|log|md|json|csv|sql|yaml|yml)$/i.test(name)) body=bytes.toString('utf8')
 else throw Error('支持文本、日志、SQL、Markdown、JSON、CSV、YAML、Word 和 Excel')
 if(!body.trim()||body.length>40000)throw Error('没有可读文字或超过 40000 字，请拆分文件')
 return {body:body.trim()}
}
export async function workbook(task){
 const book=new ExcelJS.Workbook()
 for(const s of task.steps){
  const ws=book.addWorksheet(definitions[s.id].title)
  const rows=s.output.cases
  ws.columns=(rows?[14,30,11,14,32,42,42,13,32]:[24,100]).map(width=>({width}))
  ws.addRow([task.review?'已复核':'待复核',task.title,task.engine])
  if(rows){
   ws.addRow(['编号','用例标题','优先级','分类','前置条件','执行步骤','预期结果','执行状态','备注'])
   for(const [i,row] of rows.entries()){
    const run=task.execution[s.id+'-'+i]||{}
    ws.addRow([row.id,row.title,row.priority,row.category,row.precondition,row.steps,row.expected,run.status||'未执行',run.note||''])
   }
  }else ws.addRow(['字段','内容'])
  for(const [key,value] of Object.entries(s.output))if(key!=='cases')ws.addRow([fields[key],Array.isArray(value)?value.join('\n'):value])
  ws.eachRow((r,i)=>{r.alignment={vertical:'middle',wrapText:true};r.height=i<3?32:72
   if(i===2){r.font={color:{argb:'FFFFFFFF'},bold:true};r.eachCell(c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF465BC5'}})}})
  ws.views=[{state:'frozen',ySplit:2}]
 }
 return Buffer.from(await book.xlsx.writeBuffer())
}
