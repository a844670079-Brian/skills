import {useState as state,useEffect as effect,useRef,createContext,useContext} from 'react'
import {createRoot} from 'react-dom/client'
import {LayoutDashboard,ListChecks,History,BookOpen,Blocks,Settings2,PanelLeft,ChevronRight,ChevronDown,ChevronsUpDown,Search,CircleHelp,Sparkles,Paperclip,WandSparkles,ArrowRight,ClipboardCheck,Bug,ScrollText,Database,RefreshCcw,ChartNoAxesCombined,Braces,FolderKanban,Plus,FileText,Check,X,Copy,Cpu,ArrowLeft,FileSpreadsheet,Pencil,Printer,Play,CheckCircle2,Upload,BookOpenCheck,FlaskConical,NotebookText,FileDown,ShieldCheck,Cloud,Monitor,RotateCcw,Server,Clock3,LoaderCircle,SquarePen,PackageOpen,Workflow,ChevronLeft,Download,Layers,Lightbulb,Keyboard} from 'lucide-react'

const ctx=createContext()
const useApp=()=>useContext(ctx)
const icons={cases:ClipboardCheck,bug:Bug,logs:ScrollText,sql:Database,regression:RefreshCcw,report:ChartNoAxesCombined,prompt:Braces}
const routes={home:['工作台',LayoutDashboard],history:['任务记录',History],cases:['测试用例',ListChecks],report:['测试报告',FileText],site:['网页测试',Monitor],logquery:['日志查询',ScrollText],knowledge:['知识库',BookOpen],skills:['技能中心',Blocks],settings:['模型设置',Settings2],help:['使用指南',CircleHelp],task:['任务详情',ClipboardCheck]}
const tags={cases:'用例生成',bug:'Bug 分析',logs:'日志排查',sql:'SQL 分析',regression:'回归清单',report:'测试报告',prompt:'Prompt 测试'}
const when=t=>new Date(t).toLocaleString('sv-SE').slice(5,16)
const nameOf=x=>x.review?'已复核':'待复核'
const find=(data,id)=>data.defs.find(d=>d.id===id)
async function call(action,body={}){
 const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-TestFlow':'1'},body:JSON.stringify(body)})
 if(!r.ok)throw Error((await r.json()).error||'服务连接异常')
 return action==='xlsx'?r.blob():r.json()
}
function download(file,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function Icon({id}){const I=icons[id];return <span className={'tile '+id}><I/></span>}
function Empty({text='暂无记录'}){return <div className="empty"><PackageOpen size={32}/>{text}</div>}
function Tool({icon:I,title,children,...p}){return <button aria-label={title} title={title} className="tool" {...p}><I/>{children}</button>}
function Pill({ok,children}){return <span className={'pill '+(ok?'ok':'')}><i/>{children}</span>}
function Header({title,sub,children}){return <div className="section"><div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{children}</div>}
function Modal({close,title,children,wide=false}){
 const ref=useRef()
 effect(()=>{const d=ref.current;d.showModal();return ()=>d.close()},[])
 return <dialog className={wide?'wide':''} ref={ref} onCancel={e=>{e.preventDefault();close()}} aria-label={typeof title==='string'?title:'详情'}><div className="modal-head"><h2>{title}</h2><Tool title="关闭" icon={X} onClick={close}/></div>{children}</dialog>
}
function App(){
 const [project,setProject]=state(localStorage.project||'demo'),[data,setData]=state(),[page,setPage]=state('home'),[detail,setDetail]=state(''),[modal,show]=state(),[fold,setFold]=state(false),[busy,setBusy]=state(''),[message,setMessage]=state(''),[model,selectModel]=state(localStorage.testflowMode==='chatgpt'?'chatgpt':false),[knowledge,toggle]=state(true)
 function setModel(next){selectModel(next);localStorage.testflowMode=next==='chatgpt'?'chatgpt':'local'}
 effect(()=>{
  function selectFromLink(){
   if(location.hash!=='#chatgpt')return
   setModel('chatgpt')
   history.replaceState(null,'',location.pathname+location.search)
  }
  selectFromLink()
  window.addEventListener('hashchange',selectFromLink)
  return()=>window.removeEventListener('hashchange',selectFromLink)
 },[])
 const timer=useRef(),token=useRef(0)
 function alert(msg){clearTimeout(timer.current);setMessage(msg);timer.current=setTimeout(()=>setMessage(''),4500)}
 async function api(action,body){return call(action,{project,...body})}
 async function load(p=project){
  let n=++token.current
  try{const res=await call('state',{project:p});if(n===token.current)setData(res)}
  catch(e){if(e.message.includes('项目不存在')&&p!=='demo')change('demo');else alert(e.message)}
 }
 function go(to,id=''){setPage(to);setDetail(id);show(null);window.scrollTo(0,0)}
 function change(p){localStorage.project=p;setProject(p);setData(null);go('home')}
 effect(()=>{load()},[project])
 effect(()=>{
  function key(e){if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!modal&&!busy)show({type:'search'})}}
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)
 },[modal,busy])
 async function perform(f,label='正在保存'){
  if(busy)return
  setBusy(label)
  try{await f()}catch(e){alert(e.message)}finally{setBusy('')}
 }
 function mutate(action,body,after,msg){return perform(async()=>{
   const res=await api(action,body);await load();if(after)after(res);else show(null);alert(msg||'已保存')
 })}
 async function copy(s){try{await navigator.clipboard.writeText(s);alert('已复制到剪贴板')}catch{alert('无法复制，请允许浏览器使用剪贴板')}}
 function submit(input,copyOnly=false,forceNew=false){
  input={...input,model,knowledge}
  perform(async()=>{
   if(copyOnly)return copy((await api('copy',{input})).prompt)
   if(input.text){
    const hits=await api('preview',{input})
    if(hits[0].id==='prompt'){show({type:'form',id:'prompt',values:[input.text]});return}
   }
   if(model&&(model==='chatgpt'||!data.model.isLocal)&&!(input.id==='prompt'&&input.values?.[3]?.trim())){
    const matched=await api('preview',{input}),refs=[...new Set(matched.flatMap(x=>x.refs.map(r=>r.title)))]
    const dest=model==='chatgpt'?'ChatGPT（使用本机 Codex 登录和额度）':data.model.base+' · '+data.model.model
    if(!window.confirm('主任务材料和技能指令将发送给 '+dest+'。辅助步骤在本地完成。请先检查敏感内容。\n引用知识摘录：'+(refs.join('、')||'无')+'\n继续分析吗？'))return
   }
   const r=await api('task',{input,forceNew})
   await load();go('task',r.id)
   if(r.duplicate)alert('检测到相同任务正在生成或刚刚完成，已复用原任务，没有重复创建。')
  },copyOnly?'正在整理':'正在分析任务')
 }
 if(!data)return <div className="empty">{message||'正在打开工作台…'}</div>
 const value={data,api,project,modal,show,go,submit,perform,mutate,alert,load,copy,model,setModel,knowledge,toggle,busy,change}
 const task=data.tasks.find(t=>t.id===detail)
 const views={home:Home,history:HistoryView,cases:Cases,report:Reports,site:SiteTesting,logquery:LogQuery,skills:Skills,knowledge:Knowledge,settings:Settings,help:Guide,task:Task}
 const Page=views[page],panel={project:Projects,search:SearchBox,form:Form,asset:Asset,skill:Skill,review:Review,edit:Edit,run:Run}[modal?.type]
 const projectName=data.projects.find(p=>p.id===project)?.name
 function nav(k){
  const [title,I]=routes[k]
  return <button key={k} onClick={()=>go(k)} title={title} aria-current={page===k?'page':undefined} className={'nav '+(page===k||page==='task'&&k==='history'?'active':'')}><I/><span>{title}</span></button>
 }
 const Panel=panel
 return <ctx.Provider value={value}><div className={'shell '+(fold?'fold':'')}>
 <aside><button className="brand" onClick={()=>go('home')}><img src="/logo.svg" alt=""/><strong>TestFlow</strong></button>
 <button className="project" aria-label="切换项目" onClick={()=>show({type:'project'})} title="切换项目"><FolderKanban/><span>{projectName}</span><ChevronsUpDown size={15}/></button>
 <div className="group">工作空间</div>{['home','history','cases','report','site','logquery'].map(nav)}
 <div className="group">资源管理</div>{['knowledge','skills'].map(nav)}
 <div className="fill"/>{nav('help')}{nav('settings')}
 <div className="machine"><span className="online"/><span>本地服务运行中</span></div></aside>
 <div className="main"><header>
 <Tool icon={PanelLeft} title="展开或收起侧栏" onClick={()=>setFold(!fold)}/>
 <span className="crumb">工作空间 <ChevronRight size={15}/></span><strong>{routes[page][0]}</strong>
 <button className="mobile-project" aria-label="切换项目" onClick={()=>show({type:'project'})}><img src="/logo.svg" alt=""/>{projectName}<ChevronDown/></button>
 <div className="fill"/>
 <button className="search" aria-label="搜索" onClick={()=>show({type:'search'})}><Search/><span>搜索任务、知识…</span><kbd>Ctrl K</kbd></button>
 <Tool icon={CircleHelp} title="查看使用指南" onClick={()=>go('help')}/><div className="vline"/>
 <button className="avatar" onClick={()=>go('settings')} title="本机模型设置">QA</button>
 </header>
 <main key={page+detail}><Page task={task}/></main>
 <nav>{['home','history','cases','site','knowledge','skills'].map(nav)}</nav></div></div>
 {Panel&&<Panel key={modal.type+(modal.id||'')} {...modal} close={()=>!busy&&show(null)}/>}
 {(message||busy)&&<div popover="manual" ref={el=>{if(el&&!el.matches(':popover-open'))el.showPopover()}} role="status" className="toast">{busy&&<LoaderCircle className="spin"/>}{message||busy}</div>}
 </ctx.Provider>
}
function Projects({close}){
 const {data,project,change,perform,api}=useApp(),[name,set]=state('')
 return <Modal close={close} title="切换项目"><div className="modal-body stack">
 {data.projects.map(p=><button key={p.id} className="line" onClick={()=>change(p.id)}><FolderKanban/>{p.name}<span className="fill"/>{project===p.id&&<Check/>}</button>)}
 <p>不同项目的任务和知识相互独立。选择「我的项目」即可从空白开始。</p>
 <form className="row" onSubmit={e=>{e.preventDefault();perform(async()=>change((await api('project',{name})).id))}}><input required maxLength={32} value={name} placeholder="新项目名称" onChange={e=>set(e.target.value)}/><button className="primary"><Plus/>新建项目</button></form></div></Modal>
}
function SearchBox({close}){
 const {data,go,show}=useApp(),[q,set]=state('')
 const results=[...data.tasks.map(t=>[t.title,t.content,()=>go('task',t.id),'任务']),...data.assets.map(a=>[a.title,a.body,()=>show({type:'asset',item:a}),'知识']),...data.defs.map(d=>[d.title,d.name,()=>show({type:'form',id:d.id}),'技能'])].filter(x=>(x[0]+x[1]).toLowerCase().includes(q.toLowerCase()))
 return <Modal title="搜索当前项目" close={close}><div className="modal-body stack"><input autoFocus onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();close()}}} type="search" placeholder="查找任务、知识或技能" value={q} onChange={e=>set(e.target.value)}/>{results.slice(0,50).map(([title,,f,type],i)=><button className="line" onClick={f} key={i}><small>{type}</small>{title}</button>)}{!results.length&&<Empty text="没有匹配项"/>}</div></Modal>
}
function UploadText({onText,compact}){
 const {api,perform,alert}=useApp(),file=useRef()
 return <><input type="file" hidden ref={file} accept=".docx,.xlsx,.csv,.json,.log,.md,.txt,.sql,.yaml,.yml" onChange={e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return
  if(f.size>6*1024*1024)return alert('文件请控制在 6 MB 内')
  perform(async()=>{const url=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(f)})
   const {body}=await api('extract',{name:f.name,base64:url.split(',')[1]});onText(body,f.name);alert('已提取文件文字，请检查内容')},'正在读取文件')
 }}/><button type="button" className="soft" title="支持 Word、Excel、CSV、日志、SQL、Markdown、JSON、YAML 和文本" onClick={()=>file.current.click()}><Paperclip/>{compact?'导入文件':'添加附件'}</button></>
}
function Engine(){
 const {data,model,setModel}=useApp()
 return <label className="engine">{model?<Cloud/>:<Cpu/>}<select aria-label="生成方式" style={{width:model?'150px':'105px'}} value={model==='chatgpt'?'chatgpt':model?'model':'local'} onChange={e=>setModel(e.target.value==='chatgpt'?'chatgpt':e.target.value==='model')}><option value="local">本地规则</option><option value="chatgpt">ChatGPT (Codex)</option><option value="model">API · {data.model.model}</option></select><ChevronDown size={14}/></label>
}
function Toolbar({add,sample,submit,form=false}){
 const {knowledge,toggle,busy}=useApp()
 return <div className="toolbar"><UploadText onText={add}/><span className="vline"/>
 <button className={'soft '+(knowledge?'using':'')} aria-pressed={knowledge} onClick={()=>toggle(!knowledge)} title="使用当前项目已发布的知识"><BookOpen/>知识库<span className="switch"/></button>
 <div className="fill"/><Engine/>
 <button className="primary" onClick={()=>submit(false)} disabled={!!busy}>{form?'生成结果':'开始分析'}<ArrowRight/></button></div>
}
function Home(){
 const {data,go,show,api,submit,project,model}=useApp(),[text,set]=state(sessionStorage['draft'+project]||''),[preview,hits]=state([])
 effect(()=>{sessionStorage['draft'+project]=text;let alive=true
  const timer=setTimeout(()=>{if(!text.trim())return hits([]);api('preview',{input:{text}}).then(x=>alive&&hits(x)).catch(()=>hits([]))},250)
  return()=>{alive=false;clearTimeout(timer)}
 },[text])
 const run=copy=>submit({text},copy)
 return <>
 <section className="hero">
 <div className="plane"/>
 <h1><Sparkles/>AI 测试助手</h1><p>描述你的测试任务，助手将自动匹配技能并串联执行。</p>
 <div className="composer"><textarea value={text} maxLength={40000} aria-label="测试任务" placeholder="输入需求、Bug 现象、日志或 SQL，开始一次分析…" onChange={e=>set(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))run(false)}}/>
 <Toolbar submit={run} add={body=>set(t=>[t,body].filter(Boolean).join('\n'))}/></div>
 <div className="ideas">{!text.trim()?<><span><Lightbulb/>试试这些</span>{[['支付故障排查',data.payment],['登录用例设计','请生成测试用例。'+data.defs[0].example[0]],['慢查询分析',data.defs[3].example[0]]].map(([title,value])=><button key={title} onClick={()=>set(value)}>{title}</button>)}</>:<>
  {preview.map((x,i)=><span key={x.id} title={'命中 '+x.reasons.join('、')}>{i>0&&<ChevronRight/>}{tags[x.id]}</span>)}<div className="fill"/><button onClick={()=>run(true)}><Copy/>复制给 Codex</button><button onClick={()=>set('')}>清空</button></>}</div>
 {model&&<small>仅主任务调用一次模型，辅助任务使用本地规则。超过 6000 字的日志会节选。</small>}
 </section>
 <Header title="常用技能"><button className="link" onClick={()=>go('skills')}>全部技能<ChevronRight/></button></Header>
 <div className="cards">{data.defs.map(d=><button key={d.id} className="card" onClick={()=>show({type:'form',id:d.id})}><Icon id={d.id}/><strong>{tags[d.id]}</strong></button>)}</div>
 <Header title="最近任务"><button className="link" onClick={()=>go('history')}>查看全部<ChevronRight/></button></Header>
 <TaskList tasks={data.tasks.slice(0,5)}/>
 </>
}
function TaskList({tasks}){
 const {go}=useApp()
 return <div className="panel table">{!tasks.length?<Empty text="还没有任务，从上面的技能开始吧"/>:<>
 <div className="tr head"><span>任务名称</span><span>使用技能</span><span>生成方式</span><span>状态</span><span>创建时间</span><span/></div>
 {tasks.map(t=><button className="tr" key={t.id} onClick={()=>go('task',t.id)}>
 <div className="title"><Icon id={t.steps[0].id}/><span>{t.title}</span>{t.sample&&<em>示例</em>}</div>
 <span>{tags[t.steps[0].id]}{t.steps.length>1&&<b className="plus">+{t.steps.length-1}</b>}</span>
 <span>{t.engine}</span><span><Pill ok={t.review}>{nameOf(t)}</Pill></span><span>{when(t.created)}</span><ChevronRight/></button>)}</>}</div>
}
function HistoryView({reports=false}){
 const {data,show}=useApp(),[q,set]=state(''),[filter,choose]=state('')
 const tasks=data.tasks.filter(t=>(!reports||t.steps.some(s=>s.id==='report'))&&(!filter||nameOf(t)===filter)&&(t.title+t.content+tags[t.steps[0].id]).toLowerCase().includes(q.toLowerCase()))
 return <><Header title={reports?'测试报告':'任务记录'}>{reports&&<button className="primary" onClick={()=>show({type:'form',id:'report'})}><Plus/>生成报告</button>}</Header><div className="row filters"><input type="search" placeholder="搜索标题、内容或技能" value={q} onChange={e=>set(e.target.value)}/><select value={filter} onChange={e=>choose(e.target.value)}><option value="">全部状态</option><option>待复核</option><option>已复核</option></select></div><TaskList tasks={tasks}/></>
}
function Reports(){return <HistoryView reports/>}
function Form({id,close,values=[],forceNew=false}){
 const {data,submit,copy,alert,model}=useApp()
 const d=find(data,id),[v,set]=state(d.labels.map((_,i)=>values[i]||''))
 function edit(i,s){set(old=>old.map((x,j)=>i===j?s:x))}
 function run(c){const missing=d.labels.find((l,i)=>i<d.required&&!v[i].trim());if(missing)return alert('请填写'+missing);submit({id,values:v},c,forceNew)}
 return <Modal title={<><Icon id={id}/>{tags[id]}</>} close={close} wide><div className="modal-body stack">
 <div className="row wrap"><button className="link" onClick={()=>set(d.example)}><WandSparkles/>填入示例</button><div className="fill"/><button className="link" onClick={()=>run(true)}><Copy/>复制给 Codex</button></div>
 {d.labels.map((label,i)=><label className="field" key={label}><span>{label}{i<d.required&&<b> *</b>}</span><textarea rows={i?2:4} placeholder={d.example[i]} value={v[i]} onChange={e=>edit(i,e.target.value)}/></label>)}
 {id==='prompt'&&<p>每行写一条断言，可用「字段 route」「包含 Bug」「排除 错误」或「等于 OK」。已有响应优先，本地模式需提供响应。</p>}
 {model&&<p>最多调用一次模型，日志超过 6000 字时节选。提交前请检查敏感内容。</p>}
 </div><footer><Toolbar form submit={run} add={s=>edit(0,[v[0],s].filter(Boolean).join('\n'))}/></footer></Modal>
}

function CaseRows({t,s,q='',filter=''}){
 const {show}=useApp()
 return <div className="cases-list">{s.output.cases.map((r,i)=>{
  const run=t.execution[s.id+'-'+i]||{status:'未执行',note:''}
  if(filter&&run.status!==filter||q&&!JSON.stringify(r).toLowerCase().includes(q.toLowerCase()))return null
  return <div key={i} className="case-line">
   <details><summary><b>{r.priority}</b><small>{r.id}</small><span className="case-title">{r.title}</span><em>{r.category}</em></summary>
   <dl>{[['前置条件',r.precondition],['测试步骤',r.steps],['预期结果',r.expected],['执行备注',run.note]].map(([key,val])=>val&&<div key={key}><dt>{key}</dt><dd>{val}</dd></div>)}</dl></details>
   <button className={'run '+(run.status==='失败'?'red':run.status==='通过'?'green':'')} onClick={()=>show({type:'run',t,s,index:i,run,item:r})}>{run.status}<ChevronDown/></button>
  </div>})}</div>
}
function Run({close,t,s,index,run,item}){
 const {mutate}=useApp(),[status,set]=state(run.status),[note,write]=state(run.note)
 return <Modal close={close} title={item.title}><div className="modal-body stack"><p>操作步骤</p>{item.steps}<p>预期结果</p>{item.expected}
 <div className="row wrap">{['未执行','通过','失败','阻塞'].map(a=><button className={a===status?'primary':'outline'} key={a} onClick={()=>set(a)}>{a}</button>)}</div>
 <textarea rows={4} placeholder="记录实际结果、缺陷编号或复测说明" value={note} onChange={e=>write(e.target.value)}/></div>
 <footer><button className="primary" onClick={()=>mutate('run',{id:t.id,revision:t.revision,step:s.id,index,run:{status,note}})}>保存执行结果</button></footer></Modal>
}
function Cases(){
 const {data,go,show}=useApp(),[q,set]=state(''),[filter,choose]=state('')
 const rows=data.tasks.flatMap(t=>t.steps.filter(s=>s.output.cases?.some((r,i)=>(!filter||filter===(t.execution[s.id+'-'+i]?.status||'未执行'))&&JSON.stringify(r).toLowerCase().includes(q.toLowerCase()))).map(s=>[t,s]))
 return <><Header title="测试用例" sub="展开查看步骤和预期，点击右侧状态记录实际执行结果。"><button className="primary" onClick={()=>show({type:'form',id:'cases'})}><Plus/>生成用例</button></Header>
 <div className="row filters"><input placeholder="搜索用例内容" type="search" value={q} onChange={e=>set(e.target.value)}/><select value={filter} onChange={e=>choose(e.target.value)}><option value="">全部状态</option>{['通过','失败','阻塞','未执行'].map(x=><option key={x}>{x}</option>)}</select></div>
 {rows.map(([t,s])=><section className="panel block" key={t.id+s.id}><button className="line" onClick={()=>go('task',t.id)}><Icon id={s.id}/>{t.title}<ChevronRight/></button><CaseRows {...{t,s,q,filter}}/></section>)}{!rows.length&&<Empty/>}</>
}
function LogQuery(){
 const {api,perform,submit,show,alert}=useApp()
 const [env,environment]=state('test'),[label,field]=state('service_name'),[services,list]=state([]),[service,choose]=state('')
 const [keyword,filter]=state(''),[minutes,period]=state(15),[body,edit]=state(''),[range,time]=state(''),[note,status]=state('')
 function reset(){list([]);choose('');status('');edit('');time('')}
 function query(mode){
  if(mode==='logs'&&body&&!confirm('查询结果将替换当前预览，继续吗？'))return
  perform(async()=>{
   status('')
   try{
    const r=await api('grafana',{mode,env,label,service,keyword,minutes})
    if(mode==='services'){list(r.services);choose('');status('找到 '+r.services.length+' 个标签值，请选择查询范围');return}
    edit(r.body);time(r.range);status(r.count?'返回 '+r.count+' 条'+(r.truncated?'，仅保留末尾 40000 字':''):'没有匹配日志，请调整条件')
   }catch(e){status(e.message)}
  },'正在查询 Grafana')
 }
 return <><Header title="日志查询" sub="Grafana · Loki　按标签限定范围，返回最近 100 条匹配日志"/>
 <section className="panel block" style={{display:'grid',gap:16}}>
 <div className="row" style={{flexWrap:'wrap'}}>
 <select aria-label="日志环境" value={env} onChange={e=>{environment(e.target.value);reset()}}><option value="test">WL 测试</option><option value="us">WL 美国生产</option></select>
 <select aria-label="日志标签" value={label} onChange={e=>{field(e.target.value);reset()}}>{['service_name','service','namespace','job','container'].map(x=><option key={x}>{x}</option>)}</select>
 <button className="soft" onClick={()=>query('services')}>加载标签值</button>
 <select aria-label="标签值" value={service} onChange={e=>choose(e.target.value)}><option value="">选择标签值</option>{services.map(s=><option key={s}>{s}</option>)}</select></div>
 <div className="row" style={{flexWrap:'wrap'}}><input style={{flex:1,minWidth:180}} placeholder="UID、订单号、Trace ID 或关键词（区分大小写）" maxLength={150} value={keyword} onChange={e=>filter(e.target.value)}/>
 <select aria-label="查询时间" value={minutes} onChange={e=>period(+e.target.value)}>{[5,15,30,60,180].map(m=><option value={m} key={m}>近 {m} 分钟</option>)}</select>
 <button className="primary" disabled={!service||keyword.trim().length<2} onClick={()=>query('logs')}><Search/>查询日志</button></div>
 {note&&<div role="status">{note}</div>}
 <Header title="日志预览" sub={range||'也可以直接粘贴日志或导入文件'}><UploadText compact onText={s=>{edit(s);time('');status('')}}/></Header>
 <textarea aria-label="日志预览" style={{width:'100%',minHeight:240,fontFamily:'monospace'}} maxLength={40000} value={body} placeholder="在这里粘贴日志，或先查询 Grafana" onChange={e=>{edit(e.target.value);if(!e.target.value){time('');status('')}}}/>
 <small>查询会遮盖部分敏感信息，手动导入保留原文。请先检查并删除敏感内容，分析后输入会保存到本机任务中。外部模型可能接收日志片段。</small>
 <div className="row" style={{flexWrap:'wrap'}}><Engine/><div className="fill"/>
 <button className="soft" disabled={!body.trim()} onClick={()=>show({type:'form',id:'bug',values:['',body,range]})}>整理为 Bug</button>
 <button className="primary" disabled={!body.trim()} onClick={()=>submit({id:'logs',values:[body,'',range]})}>分析日志<ArrowRight/></button></div>
 </section></>
}

function SiteTesting(){
 const {api,perform,alert,model,data,project,load}=useApp()
 const [url,setUrl]=state(data.siteUrl),[caseText,setCase]=state(''),[snapshot,setSnapshot]=state(),[plan,setPlan]=state(),[run,setRun]=state()
 effect(()=>{setUrl(data.siteUrl)},[data.siteUrl,project])
 const connected=!!snapshot
 async function open(){
  if(!url.trim())return alert('请填写 QA 测试站的 HTTPS 地址')
  if(!window.confirm('将打开隔离的 Chrome 测试浏览器，仅访问此处配置的站点。请确认这是你有权测试的 QA 环境；账号和密码请在浏览器窗口中手动输入。'))return
  perform(async()=>{
   const saved=await api('site-config',{url:url.trim()});setUrl(saved.url);await load()
   setSnapshot(await api('site-open'));setPlan(null);setRun(null)
  },'正在打开测试浏览器')
 }
 function inspect(){perform(async()=>{setSnapshot(await api('site-inspect'));setPlan(null)},'正在读取网页')}
 function closeBrowser(){perform(async()=>{await api('site-close');setSnapshot(null);setPlan(null);setRun(null)},'正在关闭测试浏览器')}
 function generate(){
  if(!snapshot)return alert('请先打开测试浏览器并读取页面')
  if(!caseText.trim())return alert('请填写要验证的测试目标')
  if(!model)return alert('请先切换到 ChatGPT 或 API 模型；本地规则不能安全规划网页操作')
  const destination=model==='chatgpt'?'ChatGPT（Codex）':data.model.isLocal?'本机 API 模型':data.model.base+' · '+data.model.model
  if(!window.confirm('当前页面的可见文字和测试目标将发送给 '+destination+' 生成步骤。密码、验证码字段和输入框当前值不会读取；请勿在测试目标中填写账号密码。继续吗？'))return
  perform(async()=>{setPlan(await api('site-plan',{caseText,model}));setRun(null)},'正在生成网页测试步骤')
 }
 async function follow(result){
  setRun(result)
  if(result.status==='awaiting-confirmation'){
   const pending=result.pending
   const approved=window.confirm('第 '+pending.index+' 步需要你确认：\n'+pending.description+'\n\n'+pending.reason+'\n\n确认这是 QA 环境中的预期操作后，是否继续？')
   const next=await api('site-resume',{runId:result.id,approve:approved})
   return follow(next)
  }
 }
 function execute(){
  if(!plan)return
  if(!window.confirm('开始运行此计划？普通步骤会自动执行；提交、删除、保存、支付等关键操作会暂停并逐项询问。'))return
  perform(async()=>follow(await api('site-run',{planId:plan.id})),'正在执行网页测试')
 }
 return <>
 <Header title="网页测试" sub="在隔离的 Chrome 中查看 QA 页面，并运行经过校验的有限操作。"/>
 <section className="panel block stack">
  <label className="field">QA 测试站 HTTPS 地址<input value={url} maxLength={1000} placeholder="https://qa.example.com/" onChange={e=>setUrl(e.target.value)}/></label>
  <div className="row wrap"><button className="primary" onClick={open}>打开浏览器并登录<ArrowRight/></button><button className="outline" disabled={!connected} onClick={inspect}>重新读取页面</button><button className="outline" disabled={!connected} onClick={closeBrowser}>关闭测试浏览器</button></div>
  <p>首次打开会启动独立 Chrome 窗口。请在该窗口手动登录，TestFlow 不接收或保存密码。浏览器会话保存在本机 data/web-test-profile；导航限制在当前配置的域名。</p>
 </section>
 {snapshot&&<section className="panel block stack">
  <div><h3>{snapshot.title||'当前网页'}</h3><p className="meta">{snapshot.url}</p></div>
  <details><summary>页面可读文字（最多 12000 字）</summary><pre className="site-text">{snapshot.text||'页面暂无可读文字'}</pre></details>
  <details><summary>可操作控件（{snapshot.controls.length}）</summary><div className="site-controls">{snapshot.controls.map((c,i)=><span key={i}>{c.role} · {c.name}{c.disabled?' · 禁用':''}</span>)}</div></details>
 </section>}
 <section className="panel block stack">
  <label className="field">测试目标<textarea rows={4} maxLength={5000} value={caseText} placeholder="描述要验证的场景和预期结果；不要填写密码、验证码或令牌。认证请先在上方的独立浏览器中手动完成。" onChange={e=>setCase(e.target.value)}/></label>
  <div className="row wrap"><Engine/><button className="primary" disabled={!snapshot||!model} onClick={generate}>读取页面并生成测试步骤<WandSparkles/></button>{!model&&<span className="meta">网页步骤需要 ChatGPT 或 API 模型</span>}</div>
 </section>
 {plan&&<section className="panel block stack">
  <div><h3>待执行计划 · {plan.title||'页面测试'}</h3><p className="meta">页面变化后需重新读取并生成计划。</p></div>
  <ol className="site-steps">{plan.steps.map((step,i)=><li key={i}>{step.description}{step.sensitive&&<em>执行前需确认</em>}</li>)}</ol>
  <div className="row wrap"><button className="primary" disabled={!!run&&['completed','cancelled','failed'].includes(run.status)} onClick={execute}>开始执行<Play/></button>{run&&<Pill ok={run.status==='completed'}>{({completed:'已完成',cancelled:'已取消',failed:'失败','awaiting-confirmation':'等待确认',running:'执行中'})[run.status]||run.status}</Pill>}</div>
  {run&&<div className="site-results">{run.results.map(r=><div key={r.index}><Pill ok={r.status==='passed'}>第 {r.index} 步 · {r.status==='passed'?'通过':'失败'}</Pill>　{r.description}</div>)}</div>}
 </section>}
 {data.siteRuns.length>0&&<><Header title="最近执行记录"/><section className="panel site-results">{data.siteRuns.slice(0,10).map(item=><div key={item.id}><Pill ok={item.status==='completed'}>{item.status==='completed'?'已完成':item.status==='cancelled'?'已取消':item.status==='failed'?'失败':item.status==='interrupted'?'服务重启，需重新生成':'等待确认'}</Pill>　{new Date(item.started).toLocaleString()}　{item.url}　{item.results.length}/{item.steps.length} 步</div>)}</section></>}
 </>
}
function Edit({t,s,close}){
 const {alert,mutate}=useApp(),[output,set]=state(s.output),[cases,write]=state(JSON.stringify(s.output.cases,null,2))
 function save(){
  let out={...output}
  if(cases!==undefined){try{out.cases=JSON.parse(cases)}catch{return alert('请检查用例 JSON 格式')}}
  mutate('edit',{id:t.id,revision:t.revision,step:s.id,output:out})
 }
 return <Modal close={close} wide title="修改草稿"><div className="modal-body stack">
 <p>多条内容每行一项。用例按 JSON 数组编辑，保存时检查必填字段。</p>
 {Object.entries(output).map(([k,v],i)=>k==='related_history_bugs'?null:<label className="field" key={k}>{labels[k]}<textarea rows={k==='cases'?12:2} value={k==='cases'?cases:Array.isArray(v)?v.join('\n'):v} onChange={e=>k==='cases'?write(e.target.value):set({...output,[k]:Array.isArray(v)?e.target.value.split('\n').filter(Boolean):e.target.value})}/></label>)}</div><footer><button className="primary" onClick={save}>保存修改</button></footer></Modal>
}
function Review({t,close}){
 const {mutate,data}=useApp(),[checks,set]=state([]),[note,write]=state('')
 return <Modal title="人工复核" close={close}><div className="modal-body stack">
 <p>请检查所有步骤。确认后锁定分析内容，仍可记录用例执行状态。</p>
 {data.checks.map((x,i)=><label key={x} className="row"><input type="checkbox" checked={!!checks[i]} onChange={e=>set(data.checks.map((_,j)=>j===i?e.target.checked:!!checks[j]))}/>{x}</label>)}
 <textarea rows={3} value={note} placeholder="复核备注" onChange={e=>write(e.target.value)}/></div><footer><button className="primary" disabled={!data.checks.every((_,i)=>checks[i])} onClick={()=>mutate('review',{id:t.id,revision:t.revision,checks,note},null,'复核完成')}>确认复核</button></footer></Modal>
}
const labels={cases:'用例列表',risk_level:'风险等级',risk_reason:'定级依据',human_review_points:'人工复核点',need_more_info:'需补充信息',phenomenon:'问题现象',affected_modules:'影响模块',possible_causes:'待验证原因',recommended_logs:'日志方向',recommended_sql:'查询方向',related_history_bugs:'相似缺陷',regression_scope:'回归范围',summary:'异常摘要',timeline:'事件记录',keywords:'异常关键词',suggestions:'排查建议',risks:'风险点',where_review:'过滤条件',index_advice:'索引分析',join_sort:'关联与排序',explain_suggestions:'执行计划验证',conclusion:'风险建议',overview:'概述',execution:'执行情况',defects:'缺陷分布',response:'实际响应',checks:'断言结果',decision:'检查结论'}
function markdown(t){
 let lines=['# '+t.title,t.engine+' · '+nameOf(t),t.review?.note||'','## 任务输入',t.content]
 for(const s of t.steps){
  lines.push('## '+tags[s.id]+' v'+s.version,'知识参考 '+(s.refs.map(r=>r.title+' v'+r.version).join('、')||'无'))
  for(const [k,v] of Object.entries(s.output)){
   lines.push('### '+labels[k])
   if(k==='cases')v.forEach((c,i)=>{const run=t.execution[s.id+'-'+i]
    lines.push('#### '+[c.id,c.priority,c.title,c.category].join(' '),'前置条件　'+c.precondition,'操作　'+c.steps,'预期　'+c.expected,'执行　'+(run?.status||'未执行')+' '+(run?.note||''))})
   else lines.push(Array.isArray(v)?v.map(x=>'- '+x).join('\n')||'无':v)
  }
 }
 return lines.join('\n\n')
}
function reportData(t,s){
 const counts={通过:0,失败:0,阻塞:0,未执行:0}
 const notes=[]
 s.output.cases.forEach((c,i)=>{const r=t.execution[s.id+'-'+i];counts[r?.status||'未执行']++;if(['失败','阻塞'].includes(r?.status))notes.push(c.id+' '+c.title+' '+r.status+' '+r.note)})
 return [t.title+' · 回归执行','总计 '+s.output.cases.length+'，'+Object.entries(counts).map(([k,v])=>k+' '+v).join('，')+'\n'+notes.join('\n'),'']
}
function Task({task:t}){
 const {go,show,perform,api,copy,submit}=useApp()
 if(!t)return <Empty/>
 const md=markdown(t)
 return <>
 <div className="row wrap noprint"><button className="link" onClick={()=>go('history')}><ArrowLeft/>任务记录</button><span className="fill"/>
 <button className="outline" onClick={()=>copy(md)}><Copy/>复制</button>
 <button className="outline" onClick={()=>download(new Blob([md]),t.title+'.md')}><FileDown/>Markdown</button>
 <button className="outline" onClick={()=>perform(async()=>download(await api('xlsx',{id:t.id}),t.title+'.xlsx'),'正在导出')}><FileSpreadsheet/>Excel</button>
 <Tool title="打印或保存 PDF" icon={Printer} onClick={()=>window.print()}/></div>
 <Header title={t.title} sub={when(t.created)+' · '+t.engine+' · '+nameOf(t)}>{!t.review&&<button className="primary" onClick={()=>show({type:'review',t})}><ShieldCheck/>人工复核</button>}</Header>
 <section className="panel block">
 <div className="row wrap">{t.steps.map((s,i)=><button key={s.id} className="link" onClick={()=>document.getElementById(s.id)?.scrollIntoView({block:'start'})}>{i>0&&<ChevronRight/>}{i+1}. {tags[s.id]}</button>)}</div>
 <details><summary>原始输入与复核记录</summary><div className="text">{t.content}</div>{t.review&&<p>复核时间 {when(t.review.date)}　{t.review.note}</p>}</details>
 <div className="row wrap noprint"><button className="soft" onClick={()=>submit(t.input,true)}><Copy/>复制给 Codex</button><button className="soft" onClick={()=>t.input.id?show({type:'form',id:t.input.id,values:t.input.values,forceNew:true}):submit(t.input,false,true)}><RotateCcw/>重新生成</button>
 <button className="soft" onClick={()=>show({type:'asset',item:{title:t.title,body:md,category:({cases:'历史用例',regression:'历史用例',bug:'历史缺陷',logs:'日志规范',sql:'表结构'})[t.steps[0].id]||'需求文档'}})}><BookOpen/>整理为知识</button></div></section>
 {t.steps.map((s,i)=><section id={s.id} className="panel block" key={s.id}>
 <div className="row wrap"><Icon id={s.id}/><h3>{i+1}. {tags[s.id]}</h3><em>{s.output.risk_level}</em><div className="fill"/>
 {!t.review&&<button className="link" onClick={()=>show({type:'edit',s,t})}><Pencil/>修改</button>}
 {s.output.cases&&<button className="outline" onClick={()=>show({type:'form',id:'report',values:reportData(t,s)})}>生成报告</button>}</div>
 <p className="meta">命中依据　{s.reasons.join('、')}　·　{s.engine||t.engine}　·　{s.skill} v{s.version}{s.edited?' · 人工修改':''}</p>
 <dl>{Object.entries(s.output).map(([k,v])=>k==='cases'?<CaseRows key={k} {...{t,s}}/>:k!=='risk_level'&&<div key={k}><dt>{labels[k]}</dt><dd>{Array.isArray(v)?v.length?v.map((x,j)=><div key={j}>{x}</div>):'无':v}</dd></div>)}</dl>
 <details><summary>{s.refs.length?'已引用 '+s.refs.length+' 条项目知识':'未引用项目知识'} · 查看依据与技能版本</summary>
 {s.refs.map(r=><div className="text" key={r.id}><strong>{r.title} v{r.version}</strong>　命中 {r.matches.join('、')}<p>{r.excerpt}</p></div>)}
 <div className="text">{s.instructions}</div></details></section>)}</>
}
function Knowledge(){
 const {data,show}=useApp(),[q,set]=state(''),[cat,choose]=state('')
 const assets=data.assets.filter(a=>(!cat||cat===a.category)&&(a.body+a.title).toLowerCase().includes(q.toLowerCase()))
 return <><Header title="知识库" sub="任务只检索当前项目中已发布的记录。修改知识不会改变历史任务的引用。"><button className="primary" onClick={()=>show({type:'asset'})}><Plus/>新增知识</button></Header>
 <div className="row filters"><input type="search" value={q} placeholder="搜索标题或正文" onChange={e=>set(e.target.value)}/><select value={cat} onChange={e=>choose(e.target.value)}><option value="">全部分类</option>{data.categories.map(x=><option key={x}>{x}</option>)}</select></div>
 <div className="panel">{!assets.length&&<Empty/>}{assets.map(a=><button key={a.id} className="asset" onClick={()=>show({type:'asset',item:a})}><NotebookText/><div><strong>{a.title}</strong><p>{a.category} · v{a.version}　{a.body.slice(0,70)}</p></div><Pill ok={a.published}>{a.published?'已发布':'草稿'}</Pill><ChevronRight/></button>)}</div></>
}
function Asset({item={},close}){
 const {data,mutate}=useApp(),[x,set]=state({title:'',category:data.categories[0],body:'',...item})
 return <Modal title={item.id?'编辑知识':'新增知识'} close={close} wide><div className="modal-body stack">
 <label className="field">分类<select value={x.category} onChange={e=>set({...x,category:e.target.value})}>{data.categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label className="field">标题<input value={x.title} onChange={e=>set({...x,title:e.target.value})}/></label>
 <label className="field">正文<textarea rows={10} value={x.body} onChange={e=>set({...x,body:e.target.value})}/></label>
 <UploadText compact onText={(s,name)=>set({...x,title:x.title||name,body:x.body?x.body+'\n'+s:s})}/>
 <p>存为草稿会将当前条目从检索中移除。确认事实和敏感信息后再发布。</p></div>
 <footer>{[false,true].map(published=><button key={String(published)} className={published?'primary':'outline'} onClick={()=>mutate('asset',{item:{...x,published}})}>{published?'确认发布':'存为草稿'}</button>)}</footer></Modal>
}
function Skills(){
 const {data,show,perform,api}=useApp(),[result,set]=state()
 return <><Header title="技能中心" sub="管理七个技能的触发词与模型指令。技能配置供所有项目使用。"><button className="primary" onClick={()=>perform(async()=>set(await api('verify')),'正在运行案例')}><Play/>验证案例</button></Header>
 {result&&<section className="panel block"><h3>本地验证 · {result.filter(x=>x.ok).length} / {result.length} 通过</h3><div className="row wrap meta">{result.map(r=><Pill key={r.label} ok={r.ok}>{r.label} {r.ok?'通过':'失败'}</Pill>)}</div></section>}
 <div className="panel">{data.defs.map(d=><div className="asset" key={d.id}><Icon id={d.id}/><div><strong>{tags[d.id]}　<small>{d.name} · v{d.version}</small></strong><p>{d.description}</p></div><button className="soft" onClick={()=>show({type:'skill',d})}>配置</button><button className="link" onClick={()=>show({type:'form',id:d.id})}>使用<ChevronRight/></button></div>)}</div></>
}
function Skill({d,close}){
 const {mutate}=useApp(),[text,set]=state(d.instructions),[words,edit]=state(d.words.join('，'))
 return <Modal title={tags[d.id]+' · v'+d.version} close={close} wide><div className="modal-body stack">
 <label className="field">触发词（以逗号分隔）<textarea rows={2} value={words} onChange={e=>edit(e.target.value)}/></label>
 <label className="field">模型指令<textarea rows={9} value={text} onChange={e=>set(e.target.value)}/></label>
 <p>输出字段　{d.fields.join('、')}</p><p>本地验证检查路由、字段和支付场景，指令变更只影响模型和复制的提示词。发布前请自行复核语义。</p>
 <UploadText compact onText={body=>set(body.replace(/^---[\s\S]*?\n---\s*/,''))}/></div>
 <footer><button className="outline" onClick={()=>download(new Blob(['---\nname: '+d.name+'\ndescription: '+d.description+'\n---\n\n'+text]),'SKILL.md')}>导出 SKILL.md</button><button className="primary" onClick={()=>mutate('skill',{id:d.id,version:d.version,words:words.split(/[，,\n]+/).filter(Boolean),instructions:text},null,'案例通过，技能已发布')}>验证并发布</button></footer></Modal>
}
function Settings(){
 const {data,mutate,api,perform,alert,model,setModel,go}=useApp(),[x,set]=state({...data.model,key:'',clear:false})
 const [session,update]=state()
 function check(refresh){update(null);api('chatgpt-status',{refresh}).then(update).catch(()=>update({error:true}))}
 effect(()=>{check(false)},[])
 return <><Header title="模型设置" sub="初次使用默认本地规则。可以在任务输入框右下角切换生成方式。"/>
 <section className="panel block stack">
 <div className="row wrap"><Cloud/><h3>ChatGPT（通过 Codex）</h3><Pill ok={session?.ready}>{!session?'正在检查':session.error?'检查失败':session.ready?'已登录':session.installed?'未登录 ChatGPT':'未找到 Codex'}</Pill></div>
 <p>使用当前 Windows 用户在 Codex 中登录的 ChatGPT 账号。任务会消耗该账号的 Codex 用量，无需填写 API Key。TestFlow 不保存登录令牌。只对主任务使用模型，不会自动切换到 API。</p>
 {session&&!session.ready&&<p>请打开本机 Codex，选择通过 ChatGPT 登录，然后刷新登录状态。</p>}
 <div className="row wrap"><button className="primary" disabled={!session?.ready} onClick={()=>{setModel('chatgpt');go('home')}}>{model==='chatgpt'?'返回工作台使用 ChatGPT':'使用 ChatGPT'}</button>
 <button className="outline" onClick={()=>check(true)}>刷新登录状态</button>
 {model&&<button className="outline" onClick={()=>{setModel(false);alert('已切回本地规则')}}>切回本地规则</button>}</div></section>
 <section className="panel block stack"><h3>OpenAI 兼容接口（独立选项）</h3>
 <p>填写兼容 Chat Completions 的基础地址，支持 HTTPS 和本机 HTTP。密钥经当前 Windows 用户的 DPAPI 加密保存。</p>
 <label className="field">接口地址<input value={x.base} onChange={e=>set({...x,base:e.target.value})}/></label>
 <label className="field">模型名称<input value={x.model} onChange={e=>set({...x,model:e.target.value})}/></label>
 <label className="field">API Key<input type="password" autoComplete="new-password" value={x.key} placeholder={data.model.env?'使用系统环境变量，额度需自行确认':data.model.hasKey?'已保存，留空保持不变':'本机免密服务可留空'} onChange={e=>set({...x,key:e.target.value})}/></label>
 <label className="row"><input type="checkbox" checked={x.clear} onChange={e=>set({...x,clear:e.target.checked})}/>清除已保存的密钥</label>
 <p>更换接口地址不会带入旧密钥。连接测试会向已保存的模型发送一条简短消息，可能产生费用。</p>
 <div className="row wrap"><button className="outline" onClick={()=>mutate('settings',{config:x},r=>{set({...r,key:'',clear:false});if(model===true)setModel(false)})}>保存接口设置</button>
 <button className="outline" onClick={()=>perform(async()=>{await api('ping');alert('模型连接成功')},'正在测试已保存的配置')}>测试已保存的连接</button></div></section></>
}
function Guide(){
 const {go}=useApp()
 return <><Header title="使用指南"/><section className="panel block stack">
 {[
 ['01　开始新任务','左上角切换到「我的项目」，输入描述或选择技能。Ctrl + Enter 提交，Ctrl + K 搜索。支持导入不超过 6 MB 的 DOCX、XLSX、TXT、日志、SQL、JSON、YAML、CSV 和 Markdown。提取文本限 40000 字。'],
 ['02　选择生成方式','本地规则根据关键词和固定场景生成初稿，支付和验证码有专项规则。其他需求请修改通用用例。选择模型后仅主任务调用一次，最多引用两段各 450 字的知识。长日志自动节选。请先脱敏。也可以复制给 Codex 手动分析。'],
 ['03　执行与复核','在任务详情核对每一步的证据。先修改草稿，再记录执行状态和备注。点击生成报告，补充真实缺陷统计。复核后锁定分析，仍能记录执行进度。相同任务短时间重复提交会复用已有记录；要主动重跑，请用任务详情里的「重新生成」。导出时会注明复核状态。'],
 ['04　沉淀项目知识','将有效经验整理为知识并人工发布。知识库按关键词检索，每步最多四条。技能中心可调整触发词和模型指令，发布前自动验证本地案例。'],
 ['05　网页测试','在「网页测试」配置授权的 QA HTTPS 地址，用隔离 Chrome 手动登录。生成步骤前会确认页面文字发送给当前模型；密码框和值不读取。执行只允许受限动作，提交、删除等关键步骤需逐项确认。登录会话保存在本机 data/web-test-profile，请妥善保护。'],
 ['06　数据与备份','本机单用户使用，数据存放于 data/testflow.sqlite。任务包含原始输入，请妥善保管。关闭服务后复制整个 data 文件夹即可备份。密钥与当前 Windows 账户绑定。']].map(([title,p])=><div key={title}><h3>{title}</h3><p>{p}</p></div>)}
 <div className="row wrap"><button className="primary" onClick={()=>go('home')}>返回工作台</button><button className="outline" onClick={()=>go('settings')}>配置模型</button><button className="outline" onClick={()=>go('report')}>查看报告</button></div></section></>
}
createRoot(document.getElementById('app')).render(<App/>)


