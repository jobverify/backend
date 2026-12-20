const keys=(value,names)=>value&&typeof value==='object'&&!Array.isArray(value)
 &&JSON.stringify(Object.keys(value).sort())===JSON.stringify([...names].sort())
const FIELD_GROUP={html_element:{mode:'default',context:'view',settings:{classes:'',show_empty_fields:false,id:'',label_as_html:false,element:'div',show_label:false,label_element:'h3',label_element_classes:'',attributes:'class="card__content"',effect:'none',speed:'fast'}}}
const PROCESS_TEXT='Our Application Process We’re constantly looking for talented individuals who are ready to be part of our dynamic and growing organization. Ferrero is a company with a global presence and family values. Join us! 1. Apply Complete your online application, upload your CV and include brief cover letter to help us understand your experience and interests 2. Assess Our HR team will arrange a phone or video interview if we feel your qualifications are a good match for the job 3. Interview If the first interview goes well, you’ll be invited to speak with a Ferrero manager to assess your competencies, technical aptitude and fit within our dynamic organization'

// Current public Drupal data context. The international edition is bound to
// /int/en; it is not substituted for the independent typed role country IN.
// Client tag/user metadata stays raw and uninterpreted, not browser authority.
export function isCurrentServerContext(context){
 if(!keys(context,['path','pluralDelimiter','suppressDeprecationErrors','gtag','gtm','countryCode','field_group','user']))return false
 const path=context.path
 return keys(path,['baseUrl','pathPrefix','currentPath','currentPathIsAdmin','isFront','currentLanguage'])
  &&path.baseUrl==='/int/'&&path.pathPrefix==='en/'&&/^node\/[1-9]\d*$/.test(path.currentPath)
  &&path.currentPathIsAdmin===false&&path.isFront===false&&path.currentLanguage==='en'
  &&context.countryCode==='int'&&context.pluralDelimiter==='\u0003'&&context.suppressDeprecationErrors===true
  &&JSON.stringify(context.field_group)===JSON.stringify(FIELD_GROUP)
  &&keys(context.gtag,['tagId','consentMode','otherIds','events','additionalConfigInfo'])
  &&typeof context.gtag.tagId==='string'&&typeof context.gtag.consentMode==='boolean'
  &&['otherIds','events','additionalConfigInfo'].every(k=>Array.isArray(context.gtag[k]))
  &&keys(context.gtm,['tagId','settings','tagIds'])&&Array.isArray(context.gtm.tagIds)
  &&keys(context.user,['uid','permissionsHash'])&&context.user.uid===0&&typeof context.user.permissionsHash==='string'
}

// Keep complete native role ownership and global typed authority checks.
// External client deployment bytes are not used to certify server data or
// application/browser behavior. No publisher program is evaluated here.
export function qualifyCurrentNativeEnvelope(document,article,allRaw,scripts,need){
 need(!allRaw.some(n=>n.tag==='base'),'Unreviewed raw native base URL')
 need(allRaw.filter(n=>n.tag==='script').every(n=>scripts.includes(n)),'Hidden/inert additional native authority program')
 need(!allRaw.some(n=>Object.keys(n.attrs).some(k=>/country|employer|company|organization|itemprop|itemtype/i.test(k))),'Additional typed native employer/country authority')
 const heads=allRaw.filter(n=>n.tag==='head')
 need(heads.length===1&&heads[0].children.every(n=>typeof n==='string'?!n.trim():['meta','link','title','script','style'].includes(n.tag)),'Unqualified authored head content')
 const mains=document.nodes(n=>n.tag==='main')
 need(mains.length===1,'Missing/duplicate own role main')
 const processes=allRaw.filter(n=>n.attrs.id==='block-ferrerocareers-theme-ourapplicationprocess')
 need(processes.length===1&&document.text(processes[0])===PROCESS_TEXT,'Changed complete native application-process instructions')
 const process=processes[0],checkProcess=node=>{
  if(typeof node==='string')return
  // This complete process is authored text in layout wrappers. Plain text
  // equality cannot qualify an unread image, attachment or other carrier.
  // Keep this bound to the process, not unrelated page artwork or clients.
  need(!node.inert&&['div','h2','p','h5','span'].includes(node.tag)
   &&Object.keys(node.attrs).every(name=>['id','class'].includes(name)),
  'Unqualified application-process criteria/carrier')
  node.children.forEach(checkProcess)
 }
 checkProcess(process)
 let found=false,foundProcess=false
 const check=node=>{
  if(node===article){found=true;return}
  if(node===process){foundProcess=true;return}
  if(typeof node==='string'){need(!node.trim(),'Additional authored criteria outside own role');return}
  need(!node.inert&&!['script','style','template','noscript','iframe','object','form','input','textarea','select','button','meta','link','article'].includes(node.tag),'Additional unqualified native role carrier')
  need(!node.raw?.trim(),'Additional raw native role criteria')
  node.children.forEach(check)
 }
 check(mains[0]);need(found&&foundProcess,'Own role/application process is outside native main')
 return{id:process.attrs.id,text:PROCESS_TEXT,applicationVisited:false}
}

function comparableOwner(value,expected){
 const buttons=[],dialogs=[]
 const visit=node=>{
  if(!node||typeof node!=='object')return
  if(node.tag==='button'&&node.attributes?.class?.split(/\s+/).includes('page-share-button'))buttons.push(node)
  if(node.attributes?.role==='dialog')dialogs.push(node)
  for(const child of node.children||[])visit(child)
 }
 const copy=structuredClone(value);visit(copy)
 if(buttons.length!==1||dialogs.length!==1)return null
 const id=buttons[0].attributes['data-dialog-id']
 if(!/^share-job-[1-9]\d*$/.test(id)||dialogs[0].attributes.id!==id||expected&&id!==expected)return null
 buttons[0].attributes['data-dialog-id']='BOUND_CHECKED_OWN_SHARE_DIALOG'
 dialogs[0].attributes.id='BOUND_CHECKED_OWN_SHARE_DIALOG'
 return JSON.stringify(copy)
}
export function sameCurrentOwner(owner,templates,dialog){
 const current=comparableOwner(owner,dialog)
 return current!==null&&templates?.some(template=>comparableOwner(template,null)===current)
}
