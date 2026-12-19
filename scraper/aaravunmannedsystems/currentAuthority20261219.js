import {isDeepStrictEqual as same} from 'node:util'
import {createCurrentNativeReader} from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE='aaravunmannedsystems',ABOUT='https://aereo.io/about/',CURRENT='https://aereo.io/about-us/',BOARD='https://hire.aereonauts.aereo.io/'
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Aereo current authority: '+message),{failureKind:'coverage_gap',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const one=(items,message)=>{need(items.length===1,message);return items[0]}
function originalDocument(html,options){const doc=readNativeDocument(html,options),hasBase=node=>typeof node!=='string'&&(node.tag==='base'||node.children.some(hasBase));need(!hasBase(doc.nodes(n=>n.tag==='root')[0]),'original document base changes native navigation');return doc}
function visiblePublisher(html){
 originalDocument(html)
 // Equivalent selector expansion for two reviewed, unrelated fold03 rules.
 // The strict lightweight CSS reader cannot interpret their nested :is/:not.
 // Preserve both matching sets, all declarations and original HTML evidence.
 for(const suffix of['028','032']){
  const before=':is(#aereo-fold-03,#aereo-fold-03 *).ae-f03-s'+suffix+':not(#ae-inline#ae-inline)'
  need(html.split(before).length===(suffix==='028'?3:4),'reviewed publisher stylesheet context changed')
  html=html.replaceAll(before,'#aereo-fold-03.ae-f03-s'+suffix+':not(#ae-inline),#aereo-fold-03 .ae-f03-s'+suffix+':not(#ae-inline)')
 }
 return readVisibleNativeDocument(html,{strict:true})
}
function publisher(html){
 const doc=visiblePublisher(html),head=activeHead(html)
 need(head.titles.length===1&&head.titles[0]==='About Aereo | Our Story, Team & Operational Intelligence'&&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Aereo')&&head.metas.some(m=>m.property==='og:url'&&m.content===CURRENT),'current own publisher identity changed')
 need(doc.nodes(n=>n.tag==='a'&&doc.text(n)==='See open roles'&&n.attrs.href===BOARD).length===1,'visible current hiring-board handoff unavailable')
 return{title:head.titles[0],url:CURRENT,handoff:BOARD}
}
function date(value){const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],m=value.match(/^(\d{2})-([A-Z][a-z]{2})-(\d{4})$/);need(m&&months.includes(m[2]),'original native posting date changed');const iso=m[3]+'-'+String(months.indexOf(m[2])+1).padStart(2,'0')+'-'+m[1];need(new Date(iso).toISOString().slice(0,10)===iso,'invalid original native date');return iso}
const approvedTags=new Set(['div','p','span','strong','b','i','em','u','ul','ol','li','br','h1','h2','h3'])
const approvedAttributes=new Set(['class','id','role','aria-level','lang','xml:lang','data-contrast','data-ccp-parastyle','data-ccp-props','aria-setsize','data-leveltext','data-font','data-listid','data-list-defn-props','data-aria-posinset','data-aria-level','data-lfile-container','data-pm-slice','style'])
const approvedStyles=new Set(['font-size: 14pt;','font-size: 12pt;','background-color: rgb(236, 240, 241); color: rgb(224, 62, 45);','color: rgb(224, 62, 45);'])
const mediaCSS=/(?:url|image-set|cross-fade|element)\s*\(|(?:background(?:-image)?|mask(?:-image)?|list-style-image|content)\s*:\s*(?:var|attr)\s*\(/i
function criteriaMediaProjection(html){
 const selectors=[];let uncertain=false
 for(const block of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)){
  const css=block[1].replace(/\/\*[\s\S]*?\*\//g,'').replace(/\\([\da-f]{1,6})\s?|\\([^\r\n])/gi,(_all,hex,char)=>hex?String.fromCodePoint(Math.min(0x10ffff,parseInt(hex,16))):char)
  const rest=css.replace(/([^{}]+)\{([^{}]*)\}/g,(_all,selector,declarations)=>{
   if(mediaCSS.test(declarations)){if(selector.trim().startsWith('@'))uncertain=true;else selectors.push(selector.replace(/::?(?:before|after|marker|first-letter|first-line)\b/gi,''))}return''
  })
  if(mediaCSS.test(rest)||/@import\b/i.test(css))uncertain=true
 }
 // Only classify the matching carrier as unread. No media is fetched and no
 // original stylesheet/body is discarded. Unparsed media CSS is conservative.
 return readVisibleNativeDocument(html+'<style>'+(uncertain?'*{display:none!important}':selectors.map(selector=>selector+'{display:none!important}').join(''))+'</style>',{strict:true})
}
const nodeCount=node=>typeof node==='string'||node.inert?0:1+node.children.reduce((count,child)=>count+nodeCount(child),0)
function readableCriteria(node,projection,text){const check=n=>typeof n==='string'||!n.inert&&approvedTags.has(n.tag)&&Object.keys(n.attrs).every(key=>approvedAttributes.has(key))&&(!n.attrs.style||approvedStyles.has(n.attrs.style))&&n.children.every(check);return check(node)&&projection.nodes(n=>n.tag===node.tag&&n.attrs.class===node.attrs.class&&projection.text(n)===text&&nodeCount(n)===nodeCount(node)).length===1}
function board(html){
 const doc=originalDocument(html,{sourceRanges:true}),visible=readVisibleNativeDocument(html,{strict:true}),media=criteriaMediaProjection(html),head=activeHead(html)
 need(head.titles.length===1&&head.titles[0]==='Aereo - Current Openings','native employer board identity changed')
 const cards=doc.nodes(n=>n.tag==='div'&&/^job-\d+$/.test(n.attrs.id??''))
 need(cards.length>0&&cards.length<=10,'bounded native first-page card model changed')
 const rows=cards.map(card=>{
  const id=card.attrs.id.slice(4),title=doc.text(one(doc.nodes(n=>doc.hasClass(n,'Job-title'),card),'one original native title required'))
  need(new RegExp('\\(QC0*'+id+'\\)$').test(title),'native requisition/card identity mismatch')
  const criteria=one(doc.nodes(n=>doc.hasClass(n,'Job-Description'),card),'one complete original criteria carrier required'),criteriaText=doc.text(criteria),criteriaReadable=readableCriteria(criteria,media,criteriaText)
  const visibleCard=one(visible.nodes(n=>n.attrs.id===card.attrs.id),'native card must be visible')
  need(visible.nodes(n=>visible.hasClass(n,'Job-Description')&&visible.text(n)===criteriaText).length===1&&visible.text(visibleCard).includes(title),'full original native criteria/title not visible')
  const href=one(doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'apply_btn')&&doc.text(n)==='Apply',card),'one authored original role URL required').attrs.href,url=new URL(href,BOARD)
  need(url.origin===new URL(BOARD).origin&&!url.search&&!url.hash&&!url.username&&!url.password&&/^\/company_career\/[A-Za-z0-9_-]{43}=$/.test(url.pathname),'native role URL changed authority')
  const location=doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-location'),card),'one complete assigned location required')),posted=doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-contract-type'),card),'one native posting date required')),department=doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-industry'),card),'one original department required'))
  const india=(criteriaText.match(/\bLocation\s*:/gi)??[]).length===1&&doc.nodes(n=>n.tag==='p'&&/^Location: Bengaluru, India Department\s*: Marketing \/ Creative$/.test(doc.text(n)),criteria).length===1&&location==='Bangalore'
  return{id,title,url:url.href,location,department,postingDate:date(posted),criteriaText,criteriaHTML:html.slice(criteria.sourceOpenEnd,criteria.sourceCloseStart),india,...(!criteriaReadable?{criteriaHoldReason:'unread-criteria-media-or-format'}:{})}
 })
 need(new Set(rows.map(r=>r.id)).size===rows.length,'duplicate native role identity')
 need(rows.some(r=>/Aereo \((?:formerly|earlier known as) Aarav Unmanned Systems\)/.test(r.criteriaText)),'current native employer/rebrand identity not established')
 const more=one(doc.nodes(n=>n.tag==='a'&&n.attrs.id==='add_more_career_jobs'&&doc.text(n)==='Load More'),'original pagination declaration missing')
 return{rows,paginationDeclaration:{href:more.attrs.href,remote:more.attrs['data-remote']??null},paginationQualified:false}
}
function detail(html,row){
 const raw=originalDocument(html,{sourceRanges:true}),doc=readVisibleNativeDocument(html,{strict:true}),head=activeHead(html)
 need(head.titles.length===1&&head.titles[0]===row.title&&doc.nodes(n=>n.tag==='h1'&&doc.text(n)===row.title).length===1,'native individual role identity/title changed')
 const scope=one(doc.nodes(n=>doc.hasClass(n,'jd_page')),'complete native role body unavailable'),rawScope=one(raw.nodes(n=>raw.hasClass(n,'jd_page')),'original native role body unavailable'),original=one(raw.nodes(n=>n.tag==='div'&&n.attrs.class==='col-md-9'&&raw.text(n).length>500,rawScope),'one original full criteria carrier required'),text=raw.text(original),criteria=one(doc.nodes(n=>n.tag==='div'&&n.attrs.class==='col-md-9'&&doc.text(n)===text),'complete original native role criteria differ')
 if(!readableCriteria(original,criteriaMediaProjection(html),text))return{title:row.title,criteriaText:text,criteriaHTML:html.slice(original.sourceOpenEnd,original.sourceCloseStart),criteriaHoldReason:'unread-criteria-media-or-format'}
 need(doc.nodes(n=>n===criteria).length===1&&doc.text(scope).includes(row.criteriaText)&&text===row.criteriaText,'full native criteria not visible')
 const properties=doc.nodes(n=>n.tag==='p'&&doc.hasClass(n,'tooltip_txt')).map(n=>doc.text(n))
 need(same(properties,[row.postingDate.slice(8)+'-'+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(row.postingDate.slice(5,7))-1]+'-'+row.postingDate.slice(0,4),row.department,row.location,'Full Time']),'native same-role date/department/assigned workplace/type differ')
 need(raw.nodes(n=>n.tag==='a'&&raw.text(n)==='Apply For This Job'&&/^\/company_career\/get_application_form\?job_id=[A-Za-z0-9_%=-]+$/.test(n.attrs.href??'')).length===1,'native same-role application declaration missing')
 return{title:row.title,criteriaText:row.criteriaText,properties}
}
const model=pass=>({publisher:pass.publisher,rows:pass.board.rows.map(({url,...row})=>row),details:pass.details.map(({url,...row})=>row)})
export async function runCurrentAereo(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'original status/final URL fetchImpl required')
 need(options.maxJobs==null||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid output cap')
 if(options.maxJobs===0){const jobs=[],evidence={source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,qualifiedIndiaCount:0,acquisitionSkipped:true,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false,originalResponses:[],heldRecords:[],nativeOpeningRecords:[],nativeClosingRecords:[]};attachSourceObservationEvidence(jobs,evidence);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true});attachInventoryEvidence(jobs,{status:'coverage-gap',surface:BOARD,firstParty:false,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:0,reportedTotal:null,indiaFacetCount:null,reason:'caller-zero-output-cap-no-acquisition-no-company-inventory-observed'});return jobs}
 const allowed=new Set([ABOUT,CURRENT,BOARD]),reader=createCurrentNativeReader(options,{source:SOURCE,admitted:[[ABOUT,'html'],[CURRENT,'html'],[BOARD,'html']],learnedURL:(url,kind)=>kind==='html'&&allowed.has(url)}),originalResponses=[],passes=[]
 const audit=()=>({source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:passes[0]?.board.rows.length??0,observedVacancyCount:passes[0]?.board.rows.length??0,qualifiedIndiaCount:passes[0]?.details.filter(detail=>!detail.criteriaHoldReason).length??0,nativeOpeningRecords:passes[0]?.board.rows??[],nativeClosingRecords:passes[1]?.board.rows??[],heldRecords:(passes[0]?.board.rows??[]).flatMap(record=>{const detail=passes[0].details.find(detail=>detail.id===record.id),reason=record.criteriaHoldReason??detail?.criteriaHoldReason??(!record.india?'native-assigned-location-does-not-explicitly-name-India':null);return reason?[{record,reason,...(detail?.criteriaHoldReason?{nativeDetailObservation:detail}:{})}]:[]}),opening:passes[0]??null,closing:passes[1]??null,originalResponses,transport:reader.stats(),sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,companyIndiaTotal:null,companyGlobalTotal:null,paginationQualified:false,renderedApplicationQualified:false,holds:['declared-load-more-inventory-unqualified','unknown-country-observations-held','rendered-application-and-company-wide-inventory-unqualified']})
 const read=async(url,phase)=>{const page=await reader.read(url);originalResponses.push({...page,requestedUrl:url,phase});return page}
 try{
  for(const phase of['opening','closing']){
   try{await read(ABOUT,phase);need(false,'original About301 navigation changed')}catch(error){reader.check();const receipt=reader.stats().receipts.at(-1);if(!(receipt?.requestedUrl===ABOUT&&receipt.finalUrl===ABOUT&&receipt.status===301&&(error.status??error.httpStatus)===301&&receipt.headers.location===CURRENT))throw error}
   const own=publisher((await read(CURRENT,phase)).body),native=board((await read(BOARD,phase)).body),details=[];reader.check()
   for(const row of native.rows.filter(row=>row.india&&!row.criteriaHoldReason)){allowed.add(row.url);reader.allow(row.url,'html');const page=await read(row.url,phase);details.push({id:row.id,url:row.url,...detail(page.body,row)});reader.check()}
   passes.push({publisher:own,board:native,details})
  }
  need(same(model(passes[0]),model(passes[1])),'closing native publisher/card/detail models changed')
  const jobs=passes[1].board.rows.filter(row=>row.india&&!row.criteriaHoldReason&&!passes[1].details.find(detail=>detail.id===row.id)?.criteriaHoldReason).map(row=>({jobId:row.id,requisitionId:row.title.match(/\((QC\d+)\)$/)[1],title:row.title.replace(/ \(QC\d+\)$/,''),company:'Aereo',companyName:'Aereo',source:SOURCE,url:row.url,jobUrl:row.url,sourceUrl:row.url,applyUrl:row.url,link:row.url,location:'Bengaluru, India',country:'India',department:row.department,employmentType:'Full Time',postingDate:row.postingDate,jobDescription:row.criteriaHTML,description:row.criteriaHTML,sourceDescription:row.criteriaHTML,sourceDescriptionText:row.criteriaText,sourceNativeRecord:row,sourceNativeEmployerEvidence:'Aereo (formerly Aarav Unmanned Systems)',sourceDetailComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,sourceRenderedApplicationQualified:false}))
  const evidence=audit();if(options.maxJobs!=null)jobs.splice(options.maxJobs)
  attachSourceObservationEvidence(jobs,evidence);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true});attachInventoryEvidence(jobs,{status:'coverage-gap',surface:BOARD,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date((typeof options.now==='function'?options.now():options.now)??Date.now()).toISOString(),reason:'current-authored-Aereo-partial-native-first-page;unknown-country-pagination-and-company-inventory-held'});reader.check();return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.assign(error,{nativeCollectionEvidence:audit()});reader.check();throw error}finally{reader.close()}
}
