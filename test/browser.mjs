import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const port=13564,base='http://127.0.0.1:'+port,dir=fs.mkdtempSync(path.join(os.tmpdir(),'testflow-browser-'))
const server=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,PORT:String(port),TESTFLOW_DATA:dir,OPENAI_API_KEY:''}})
server.stderr.pipe(process.stderr)
let browser,page,errors=[]
async function post(action,params={}){
 return fetch(base+'/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-TestFlow':'1'},body:JSON.stringify({project:'demo',...params})})
}
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('服务未启动')})])
 const state=await (await post('state')).json()
 assert.equal((await post('review',{id:state.tasks[0].id,revision:1,checks:[true,false]})).status,400)
 assert.equal((await post('state',{project:'main'}).then(r=>r.json())).tasks.length,0)
 assert.equal((await fetch(base+'/api/state',{method:'POST',headers:{Origin:'https://example.org'}})).status,403)
 assert.equal((await fetch(base+'/data/testflow.sqlite')).status,404)
 browser=await chromium.launch({channel:'chrome'})
 page=await browser.newPage({viewport:{width:1440,height:920}})
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto(base)
 const btn=name=>page.getByRole('button',{name,exact:true})
 const click=async name=>btn(name).first().click()
 const wait=async text=>page.getByText(text,{exact:false}).first().waitFor()
 await wait('AI 测试助手')
 const engine=page.getByRole('combobox',{name:'生成方式'})
 assert.equal(await engine.inputValue(),'local')
 await page.goto(base+'/#chatgpt')
 await page.waitForFunction(()=>document.querySelector('select[aria-label=生成方式]').value==='chatgpt')
 await page.reload()
 await wait('AI 测试助手')
 assert.equal(await engine.inputValue(),'chatgpt')
 await click('模型设置')
 await wait('ChatGPT（通过 Codex）')
 await click('工作台')
 await click('支付故障排查')
 const consent=page.waitForEvent('dialog').then(async d=>{await d.dismiss();return d.message()})
 await click('开始分析')
 assert.match(await consent,/ChatGPT/)
 await engine.selectOption('local')
 await click('清空')
 console.log('ChatGPT 模式选择、刷新后保留、取消发送与切回本地模式通过')
 for(const scheme of ['dark','light'])for(const width of [360,390,768,1024,1366]){
  await page.emulateMedia({colorScheme:scheme})
  await page.setViewportSize({width,height:910})
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth&&document.querySelector('.hero').clientWidth>innerWidth*.65),'布局 '+width)
 }
 console.log('桌面和窄屏两种外观正常')
 await click('支付故障排查');await click('开始分析')
 await page.waitForSelector('section#regression')
 await wait('traceId');await wait('EXPLAIN')
 await click('人工复核')
 assert.equal(await btn('确认复核').isDisabled(),true)
 for(const checkbox of await page.locator('dialog input[type=checkbox]').all())await checkbox.check()
 await click('确认复核');await wait('已复核')
 await click('未执行')
 await click('失败')
 await page.locator('dialog textarea').fill('订单未同步')
 await click('保存执行结果')
 await btn('失败').first().waitFor()
 await click('生成报告')
 assert.match(await page.locator('dialog textarea').nth(1).inputValue(),/失败 1/)
 await page.locator('dialog textarea').nth(2).fill('1 个 P1 待修复')
 await click('生成结果');await wait('建议暂缓')
 const downloading=page.waitForEvent('download')
 await click('Excel')
 const book=await downloading
 assert.ok(fs.statSync(await book.path()).size>1024)
 console.log('四步联动、人工复核、执行、报告与 Excel 导出通过')
 await page.reload();await wait('AI 测试助手')
 await click('用例生成');await click('填入示例');await click('生成结果')
 await wait('有效验证码完成验证')
 await click('修改')
 await click('保存修改')
 await page.locator('dialog').waitFor({state:'hidden'})
 await click('知识库')
 await click('新增知识')
 await page.locator('dialog input:not([type=file])').fill('测试文档')
 await page.locator('dialog input[type=file]').setInputFiles({name:'rules.txt',mimeType:'text/plain',buffer:Buffer.from('验证码不重复')})
 await page.waitForFunction(()=>document.querySelector('dialog textarea').value==='验证码不重复')
 await click('确认发布');await wait('测试文档')
 await click('技能中心');await click('验证案例');await wait('11 / 11')
 await click('配置');await click('验证并发布');await wait('design-cases · v2')
 await click('工作台');await click('Prompt 测试');await click('填入示例');await click('生成结果');await wait('断言全部通过')
 await page.keyboard.press('Control+k')
 await page.locator('dialog input').fill('验证码')
 await page.keyboard.press('Escape')
 await click('切换项目')
 await click('我的项目')
 await wait('还没有任务')
 await page.setViewportSize({width:390,height:844})
 await click('Bug 分析');await click('填入示例');await click('生成结果');await wait('待验证原因')
 assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
 assert.deepEqual(errors,[])
 console.log('用例编辑、文件导入、技能版本、断言、搜索、项目隔离和移动端验证通过，浏览器无报错')
} catch(e){
 if(page){console.log((await page.locator('body').innerText()).slice(-900));console.log(errors)}
 throw e
} finally{
 await browser?.close();server.kill()
}

