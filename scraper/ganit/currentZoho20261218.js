import {readOriginalNativeCriteria} from '../../scraper-support/native-sources/currentNativeCriteria20261106.js'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const CORPORATE='https://www.ganitinc.com/careers',BOARD='https://careers.ganitinc.com/jobs/Careers',COMPANY='Ganit Business Solutions Pvt Ltd'
const PROGRAM='https://static.zohocdn.com/recruit/javascript/career-website-common.11c660ed9c1aa8a0d7ce33fe771a41f8.js',PROGRAM_SHA='247f6bd23192b3861379d208dd9d7b6bc7d1205da665757e99063b0ad69ca05b'
const BOARD_CONTEXT='2f4042892a3218dd1a1867ad86337b3907f26d123a816f6227e239b224ea5c3c',DETAIL_CONTEXT='c55a714eac42e3ab0671da151dae3e8aa5581b7e9bf1e474655997fcdeb45237'
const sha=s=>createHash('sha256').update(s).digest('hex'),copy=v=>JSON.parse(JSON.stringify(v)),need=(ok,message)=>{if(!ok)throw Object.assign(Error('Ganit declared Zoho: '+message),{failureKind:'parser_or_contract_error',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
export const ganitZohoURLAllowed=(value,kind)=>{
 const u=new URL(value)
 return kind==='javascript'&&value===PROGRAM||kind==='html'&&(value===BOARD||u.origin==='https://careers.ganitinc.com'&&/^\/jobs\/Careers\/\d{8,30}\/[^/?#]+$/.test(u.pathname)&&u.search==='?source=CareerSite')
}
const data=n=>n&&(n.type==='Literal'&&!n.regex||n.type==='ArrayExpression'&&n.elements.every(data)||n.type==='ObjectExpression'&&n.properties.every(p=>p.type==='Property'&&!p.computed&&p.kind==='init'&&data(p.value))||n.type==='UnaryExpression'&&['-','+','!'].includes(n.operator)&&data(n.argument)||n.type==='Identifier'&&n.name==='undefined'||n.type==='CallExpression'&&n.callee.type==='MemberExpression'&&!n.callee.computed&&n.callee.object.name==='JSON'&&n.callee.property.name==='parse'&&n.arguments.length===1&&n.arguments[0].type==='Literal'&&typeof n.arguments[0].value==='string')
const literal=node=>{
 need(data(node),'nonliteral native data initializer')
 if(node.type==='Literal')return node.value
 if(node.type==='ArrayExpression')return node.elements.map(literal)
 if(node.type==='CallExpression')return readLiteralModel(node.arguments[0].value).value
 if(node.type==='ObjectExpression'){
  const entries=node.properties.map(p=>[p.key.value??p.key.name,literal(p.value)]),keys=entries.map(([key])=>key)
  need(new Set(keys).size===keys.length&&!keys.some(k=>['__proto__','constructor','prototype'].includes(k)),'duplicate or unsafe native data key')
  return Object.fromEntries(entries)
 }
 need(false,'unsupported native model data type')
}
function corporateBinding(html){
 const d=readNativeDocument(html,{sourceRanges:true}),visible=readVisibleNativeDocument(html,{strict:true}),links=visible.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD&&visible.text(n)==='Open roles')
 const visit=node=>{if(typeof node==='string'||node.tag==='template'&&node.sourceNamespace==='html')return;need(!['base','iframe','frame','frameset','object','embed'].includes(node.tag)&&!Object.hasOwn(node.attrs,'srcdoc')&&!(node.tag==='meta'&&(node.attrs['http-equiv']??'').toLowerCase()==='refresh'),'unreviewed delegated corporate document');for(const child of node.children??[])visit(child)}
 visit(d.nodes(n=>n.tag==='root')[0])
 return links.length===2&&d.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===CORPORATE+'/').length===1
}
// Inspect original browser-active carriers independently of visual visibility.
// Pin complete AST behavior, including literal behavior/configuration switches.
// Only top-level jobs/meta are decoded as server data. The known form-token
// initializer is ignored without extracting/returning/reusing its value; these
// listing GETs use no token. Other browser producers remain unqualified.
function nativeModel(html,url){
 const d=readNativeDocument(html,{sourceRanges:true}),items=[],values=new Map(),put=(name,value)=>{need(!values.has(name),'duplicate original native '+name+' data carrier');values.set(name,value)}
 const visit=node=>{
  if(typeof node==='string')return
  if(node.tag==='template'&&node.sourceNamespace==='html')return
  need(!['iframe','frame','frameset','object','embed'].includes(node.tag)&&!Object.hasOwn(node.attrs,'srcdoc')&&!(node.tag==='meta'&&(node.attrs['http-equiv']??'').toLowerCase()==='refresh'),'unreviewed delegated native document')
  if(node.tag==='input'&&['meta','jobs'].includes(node.attrs.id)){
   need(url===BOARD&&node.sourceNamespace==='html'&&node.attrs.type==='hidden'&&Object.keys(node.attrs).sort().join(',')==='id,type,value','original native list data carrier changed')
   put(node.attrs.id,readLiteralModel(node.attrs.value).value)
  }
  if(node.tag==='base'||node.tag==='script'){
   let program
   if(node.tag==='script'&&!node.attrs.src){
    const ast=parse(node.raw??'',{ecmaVersion:'latest'})
    for(const statement of ast.body)if(statement.type==='VariableDeclaration')for(const dec of statement.declarations)if(dec.id.type==='Identifier'&&['jobs','meta','csrfToken'].includes(dec.id.name)&&data(dec.init)){
     if(['jobs','meta'].includes(dec.id.name)){
      need(url!==BOARD&&node.sourceNamespace==='html'&&!Object.hasOwn(node.attrs,'nomodule')&&['','text/javascript'].includes(node.attrs.type??''),'original active detail data declaration changed')
      if(dec.id.name==='jobs')need(dec.init.type==='CallExpression','original literal JSON.parse jobs declaration changed')
      put(dec.id.name,literal(dec.init))
     }
     else need(dec.init.type==='Literal'&&typeof dec.init.value==='string','original unused form-token initializer shape changed')
     dec.init={type:'ReviewedServerLiteralData'}
    }
    program=sha(JSON.stringify(ast,(key,value)=>['start','end','raw'].includes(key)?undefined:value))
   }
   items.push({tag:node.tag,namespace:node.sourceNamespace,attrs:Object.fromEntries(Object.entries(node.attrs).sort(([a],[b])=>a.localeCompare(b))),...(program?{program}:{})})
  }
  for(const child of node.children??[])visit(child)
 }
 visit(d.nodes(n=>n.tag==='root')[0])
 need(sha(JSON.stringify(items))===(url===BOARD?BOARD_CONTEXT:DETAIL_CONTEXT),'finite original browser-active declaration/program context changed')
 const meta=values.get('meta'),jobs=values.get('jobs')
 need(meta&&!Object.hasOwn(meta,'external_url'),'unreviewed external native public route branch')
 need(meta?.org_info?.id==='246796000000397331'&&meta.org_info.company_name===COMPANY&&meta.org_info.website==='www.ganitinc.com'&&meta.org_info.type==='internal'&&meta.org_info.hide_company_name===false&&meta.employee_portal===false&&meta.page_id==='246796000000397472'&&meta.page_name==='Careers'&&meta.list_url===BOARD&&meta.source==='CareerSite'&&meta.portal_user?.is_loggedin===false&&meta.date_format==='MM/dd/yyyy','native exact employer/page authority changed')
 need(Array.isArray(jobs)&&jobs.length<=100&&jobs.every(r=>r&&/^\d{8,30}$/.test(r.id)&&typeof r.Posting_Title==='string'&&r.Posting_Title.trim()&&typeof r.Publish==='boolean'&&typeof r.Is_Locked==='boolean')&&new Set(jobs.map(r=>r.id)).size===jobs.length,'native identity/state array changed')
 if(url!==BOARD)need(meta.detail_url===url&&jobs.length===1&&activeHead(html).titles.some(title=>title===COMPANY+' - '+jobs[0].Posting_Title+' in '+jobs[0].City),'native detail route/title authority changed')
 return{meta:copy(meta),jobs:copy(jobs)}
}
// Exact reviewed getJobViewUrl public helper; the complete producer program is
// pinned before this projection, and native detail_url must agree on each read.
// eslint-disable-next-line no-useless-escape -- Preserve the reviewed native helper character class.
const detailURL=row=>BOARD+'/'+row.id+'/'+encodeURIComponent(row.Posting_Title.replace(/["\~`!@#$%^&\*\(\)=+\[\]\{\}\|:;<>\\\/,\.\?'\s]+/g,'-'))+'?source=CareerSite'
// Exact original rich-text formatting from the reviewed current native details.
// Unknown style/attribute behavior is held instead of interpreting a CSS subset.
const CRITERIA_STYLES=new Set([
 'font-size:24px',
 'font-family:arial, helvetica, sans-serif, sans-serif',
 'font-style:normal; letter-spacing:normal; orphans:2; text-indent:0px; text-transform:none; widows:2; word-spacing:0px; white-space:normal; background-color:rgb(255, 255, 255); text-align:left; color:rgb(0, 0, 0) !important',
 'border:0px; font-style:inherit; font-variant:inherit; font-weight:inherit; font-stretch:inherit; font-size:12pt; line-height:inherit; font-family:Aptos; font-size-adjust:inherit; margin:0px; padding:0px; vertical-align:baseline; color:inherit',
 'color:rgb(36, 36, 36); font-size:15px; font-style:normal; font-weight:400; letter-spacing:normal; orphans:2; text-indent:0px; text-transform:none; widows:2; word-spacing:0px; white-space:normal; background-color:rgb(255, 255, 255); text-align:left',
 'border:0px; font-style:inherit; font-variant:inherit; font-weight:inherit; font-stretch:inherit; font-size:12pt; line-height:inherit; font-family:Aptos; font-size-adjust:inherit; margin:0px; padding:0px; vertical-align:baseline; color:rgb(0, 0, 0) !important',
 'font-family:Aptos; font-size:12pt; color:rgb(0, 0, 0) !important',
 'margin-top:0px',
 'border:0px; font:inherit; margin:0px; padding:0px; vertical-align:baseline; color:inherit; text-transform:none',
])
function criteriaFor(row){
 const doc=readNativeDocument(row.Job_Description??''),visit=node=>{
  if(typeof node==='string')return
  need(['root','span','div','h1','br','h3','h2','ul','li','b','p','h4'].includes(node.tag),'unreviewed native criteria element')
  for(const[name,value]of Object.entries(node.attrs))need(name==='style'&&CRITERIA_STYLES.has(value)||name==='id'&&['spandesc','spanreq'].includes(value)||name==='class'&&['size','font','x_ms-outlook-mobile-reference-message x_skipProofing'].includes(value),'unreviewed native criteria presentation attribute/style')
  need(!['img','picture','source','video','audio','track','canvas','svg','math'].includes(node.tag),'unread native detail criteria media')
  need(!(node.tag==='a'&&(Object.hasOwn(node.attrs,'download')||/\.(?:pdf|docx?|pptx?|xlsx?|png|jpe?g|webp)(?:[?#]|$)/i.test(node.attrs.href??''))),'unread native detail criteria attachment')
  for(const child of node.children??[])visit(child)
 }
 visit(doc.nodes(n=>n.tag==='root')[0])
 const value=readOriginalNativeCriteria(row.Job_Description,message=>Error('Ganit native detail criteria: '+message));need(value.sourceDetailComplete,'full original native detail criteria unavailable');return value
}
const day=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?value:null}
// Exclusion only: a country explicitly named in a geographic field cannot be
// overridden by the typed India field. Never infer a country from a bare city
// or assign one state to the producer's genuine comma-separated city list.
const geographyWords=value=>' '+String(value??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '
const foreignCountryLabels=(()=>{
 const display=new Intl.DisplayNames(['en'],{type:'region'}),names=new Set(['United States of America','US','USA','U.S.','U.S.A.','UK','U.K.','UAE','Great Britain'])
 for(let first=65;first<=90;first++)for(let second=65;second<=90;second++){const code=String.fromCharCode(first,second),name=display.of(code);if(code!=='IN'&&name&&name!==code)names.add(name)}
 return[...new Set([...names].map(geographyWords))]
})()
const contradictsIndia=row=>['City','State','Country'].some(field=>foreignCountryLabels.some(label=>geographyWords(row[field]).includes(label)))
export async function readDeclaredGanitZoho(options,{first,reader,deadline}){
 if(!corporateBinding(first.body))return{legacyHTML:first.body}
 reader.check();reader.allow(BOARD,'html');reader.allow(PROGRAM,'javascript')
 const snapshot=async()=>{
  const board=nativeModel((await reader.read(BOARD)).body,BOARD)
  const program=await reader.read(PROGRAM);need(Buffer.byteLength(program.body)===2398675&&sha(program.body)===PROGRAM_SHA,'complete current public native route program changed')
  const details=[]
  for(const row of board.jobs){
   const url=detailURL(row);reader.allow(url,'html');const detail=nativeModel((await reader.read(url)).body,url),full=detail.jobs[0]
   for(const field of ['id','Posting_Title'])need(isDeepStrictEqual(row[field],full[field]),'native list/detail identity changed')
   const unreconciledFields=['Publish','Is_Locked','Date_Opened','City','State','Country'].filter(field=>!isDeepStrictEqual(row[field],full[field]))
   details.push({url,model:detail,unreconciledFields})
  }
  reader.check();return{board,details}
 }
 const opening=await snapshot();need(corporateBinding((await reader.read(CORPORATE)).body),'closing active exact corporate handoff changed');const closing=await snapshot()
 need(isDeepStrictEqual(opening,closing),'complete opening/closing native records or employer metadata changed')
 const checkedAt=new Date((options.now??(()=>new Date().toISOString()))()).toISOString(),jobs=[],observations=[]
 for(const {url,model,unreconciledFields} of opening.details){
  reader.check()
  const row=model.jobs[0],listing=opening.board.jobs.find(r=>r.id===row.id),postingDate=day(row.Date_Opened),geographyFailure=contradictsIndia(row)||contradictsIndia(listing)?'explicit-foreign-country-in-native-geography':null,india=row.Country==='India'&&listing.Country==='India'&&!geographyFailure,active=row.Publish===true&&row.Is_Locked===false&&listing.Publish===true&&listing.Is_Locked===false
  let criteria,criteriaFailure=null
  try{criteria=criteriaFor(row)}catch(error){reader.check();criteriaFailure=error.message}
  const complete=Boolean(criteria?.sourceDetailComplete)&&Boolean(postingDate)&&unreconciledFields.length===0&&!geographyFailure
  observations.push({nativeRoleId:row.id,sourceUrl:url,nativeListingRecord:listing,nativeSourceRecord:row,nativeEmployerModel:model.meta,active,country:india?'India':null,sourceDetailComplete:complete,unreconciledFields,criteriaFailure,...(geographyFailure?{geographyFailure}:{})})
  if(!active||!india||!complete)continue
  jobs.push({source:'ganit',company:'Ganit',companyDomain:'ganitinc.com',companyCareerPage:CORPORATE,atsPlatform:'zohorecruit',title:row.Posting_Title,jobId:row.id,requisitionId:row.id,sourceUrl:url,applyUrl:url,link:url,location:[row.City,row.Country].filter(Boolean).join(', '),city:/[,;|]/.test(row.City??'')?null:row.City??null,country:'India',nativeCountry:row.Country,nativeCity:row.City??null,nativeState:row.State??null,postingDate,nativeDateOpened:row.Date_Opened,postingDatePrecision:'day',closingDate:null,employmentType:row.Job_Type??null,experienceRequired:row.Work_Experience??null,requiredSkills:[],minimumQualification:null,preferredQualification:null,...criteria,nativeDescriptionHtml:row.Job_Description,nativeDescriptionSHA256:sha(row.Job_Description),nativeSourceRecord:row,nativeListingRecord:listing,nativeEmployerModel:model.meta,sourceDetailComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:checkedAt})
 }
 const cap=options.maxJobs??null;need(cap===null||Number.isSafeInteger(cap)&&cap>=0,'invalid caller role cap');const selected=cap===null?jobs:jobs.slice(0,cap)
 const audit={source:'ganit',surface:BOARD,checkedAt,observations,opening,closing,closingReconciled:true,nativeProducerComplete:false,companyInventoryComplete:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,publicNativeRouteProgramSHA256:PROGRAM_SHA,websiteProgramExecuted:false,browserRenderingQualified:false,reason:'Declared native public list and full literal detail records reconciled; continuation/API/browser producers and employer-wide inventory remain unqualified',transport:reader.stats()}
 const observe=async callback=>{if(!callback)return;reader.check();let timer,abort;try{await Promise.race([Promise.resolve().then(()=>callback()),new Promise((_,reject)=>{abort=()=>reject(options.signal.reason);options.signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{try{reader.check();reject(new DOMException('Ganit original source deadline exceeded','TimeoutError'))}catch(e){reject(e)}},Math.max(1,deadline-performance.now()))})]);reader.check()}finally{clearTimeout(timer);options.signal?.removeEventListener('abort',abort)}}
 await observe(options.onRecords?()=>options.onRecords(copy(observations)):null);await observe(options.onAudit?()=>options.onAudit(copy(audit)):null)
 attachInventoryEvidence(selected,{status:'coverage-gap',surface:BOARD,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:audit.transport.requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:checkedAt,reason:audit.reason})
 attachSourceObservationEvidence(selected,{source:'ganit',recordKind:'vacancy-rows',observedRecordCount:observations.length,observedVacancyCount:observations.filter(r=>r.active).length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
 Object.defineProperty(selected,'nativeCollectionEvidence',{value:copy(audit),configurable:true});reader.check();return{jobs:selected}
}
