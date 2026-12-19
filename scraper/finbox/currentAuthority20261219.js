import {createHash} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'
import {createCurrentNativeReader} from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE='finbox',CAREERS='https://www.finbox.in/careers',BOARD='https://jobs.reczee.com/finbox/job-embed',API='https://app.reczee.com/api/v1/'
const COMPANY=API+'company/get-careers-page-details?company_slug=finbox',LIST=API+'requisitions/get-open-requisitions?company_slug=finbox'
const VENDOR='https://app.reczee.com/react-static/static/js/8.bbe2e969.chunk.js',MAIN='https://app.reczee.com/react-static/static/js/main.78f87bc2.chunk.js'
// Reviewed original webpack cohort: module16 API base/v1; module17 export c
// performs GET; Rs embeds the complete returned requisitions array; co binds
// /:companySlug/:requisitionSlug/apply and from-slug; module167 renders the full
// job_description as HTML without truncation. No authenticated routes are read.
const HASHES=new Map([[VENDOR,'85f807d0bb7f6a55e0d94be3bb8ce0edde70ae15bc4708f2dbcadc76cafea89b'],[MAIN,'1708e4df433151d271bb3144129ad122099901e340d2a5e2be0b7325d11d0ea7']])
// Optional original telemetry carrier observed in the fresh public board. It
// supplies no native authority; pin its complete original opening tag/context.
const TELEMETRY_OPEN_SHA256='28eae2dbfef861b788a5cdda7c8c5d9838816c2c927266c68999639333ea80e2'
const BOOT='7a5a3dda4af0ec2e384209c66f1f589b4de5294a6fc4af4d61080abf8e1a87b1'
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('FinBox current authority: '+message),{failureKind:'coverage_gap',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const one=(items,message)=>{need(items.length===1,message);return items[0]}
const hash=value=>createHash('sha256').update(value).digest('hex')
const canonicalNativeDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value
function original(html){
 const doc=readNativeDocument(html,{sourceRanges:true}),entries=[]
 const walk=(node,path)=>{if(typeof node==='string')return;entries.push({node,path});for(const child of node.children)walk(child,[...path,node.tag])}
 walk(doc.nodes(n=>n.tag==='root')[0],[])
 need(!entries.some(e=>e.node.tag==='base'),'document base changes original authority')
 return{doc,entries}
}
function publisher(html){
 const source=original(html)
 const doc=readVisibleNativeDocument(html,{strict:true}),head=activeHead(html)
 need(same(head.titles,['Careers | FinBox']),'current own publisher title changed')
 need(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===CAREERS).length===1,'own publisher canonical changed')
 need(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==="Revolutionize finance with a team that's shaping the future of fintech.").length===1,'visible employer careers heading changed')
 const frames=doc.frames().filter(n=>n.attrs.src===BOARD&&!Object.hasOwn(n.attrs,'srcdoc')&&n.attrs.sandbox?.split(/\s+/).includes('allow-scripts'))
 need(frames.length===1&&source.entries.filter(e=>e.node.activeFrame&&e.node.attrs.src===BOARD&&!e.path.some(tag=>['math','svg','template','object','noscript'].includes(tag))).length===1,'one visible current Reczee iframe handoff required')
 return{url:CAREERS,title:head.titles[0],handoff:BOARD,iframe:structuredClone(frames[0].attrs)}
}
function shell(html,row){
 const {entries}=original(html),head=activeHead(html),bodyPath=['root','html','body'],headPath=['root','html','head']
 need(same(head.titles,[row?row.title+' - FinBox':'Reczee']),'native public detail/board title changed')
 need(entries.filter(e=>same(e.path,bodyPath)&&!e.node.inert&&html.slice(e.node.sourceStart,e.node.sourceOpenEnd)==='<div id="root">').length===1&&readVisibleNativeDocument(html,{strict:true}).nodes(n=>n.tag==='div'&&n.attrs.id==='root').length===1,'original visible HTML rendering root carrier changed')
 const scripts=entries.filter(e=>e.node.tag==='script')
 const telemetry=scripts.filter(e=>same(e.path,bodyPath)&&!e.node.inert&&e.node.raw===''&&hash(html.slice(e.node.sourceStart,e.node.sourceOpenEnd))===TELEMETRY_OPEN_SHA256)
 need(telemetry.length<=1&&scripts.length===4+telemetry.length,'original native script carrier cohort changed')
 const executable=scripts.filter(e=>same(e.path,bodyPath)&&!e.node.inert)
 const boot=one(executable.filter(e=>html.slice(e.node.sourceStart,e.node.sourceOpenEnd)==='<script>'),'one original bare HTML bootstrap script carrier required')
 need(hash(boot.node.raw)===BOOT,'native bootstrap client changed')
 for(const url of[VENDOR,MAIN])need(executable.filter(e=>html.slice(e.node.sourceStart,e.node.sourceOpenEnd)==='<script src="'+url+'">'&&e.node.attrs.src===url).length===1,'original active HTML client script carrier changed')
 const schema=one(scripts.filter(e=>same(e.path,headPath)&&!e.node.inert&&html.slice(e.node.sourceStart,e.node.sourceOpenEnd)==='<script type="application/ld+json">'),'one original HTML head schema carrier required').node.raw
 if(!row){need(schema==='','unexpected board schema needs review');return{url:BOARD,title:head.titles[0],bootstrapSHA256:BOOT,clients:[...HASHES].map(([url,sha256])=>({url,sha256}))}}
 let value;try{value=JSON.parse(schema)}catch{need(false,'native detail schema is not original JSON')}
 need(value['@type']==='JobPosting'&&value['@context']==='https://schema.org/'&&value.title===row.title&&value.description===row.raw.job_description&&value.identifier?.value===row.id&&value.identifier?.name==='Reczee'&&value.datePosted===row.raw.posted_on&&value.hiringOrganization?.name==='FinBox','native detail schema employer/criteria/date disagrees')
 need(value.employmentType==='FULL_TIME'&&row.raw.job_type==='full_time'&&value.applicantLocationRequirements?.name==='India'&&same(value.jobLocation?.map(p=>({city:p.address?.addressLocality,country:p.address?.addressCountry})),row.raw.locations.map(p=>({city:p.city,country:p.country}))),'native detail schema worksite/type disagrees')
 return{url:row.url,title:head.titles[0],rawSchema:value,bootstrapSHA256:BOOT}
}
function company(value){
 const c=value?.data?.company
 need(c?.name==='FinBox'&&c.slug==='finbox'&&c.website_url==='https://finbox.in/'&&c.careers_page_active===true&&c.social_links?.linkedin==='https://www.linkedin.com/company/finbox-in/'&&(!Object.hasOwn(c,'id')||c.id===648),'native company/employer reciprocal identity changed')
 return c
}
const tags=new Set(['h2','h3','p','strong','b','em','i','ul','ol','li','br'])
function fullCriteria(html){
 if(typeof html!=='string'||!html.trim())return null
 const raw=readNativeDocument(html,{sourceRanges:true}),root=raw.nodes(n=>n.tag==='root')[0]
 const readable=node=>typeof node==='string'||!node.inert&&tags.has(node.tag)&&Object.keys(node.attrs).length===0&&node.children.every(readable)
 if(!root.children.every(readable))return null
 const visible=readVisibleNativeDocument(html,{strict:true}),text=visible.text(visible.nodes(n=>n.tag==='root')[0])
 // The source has authored complete role/responsibility sections, not cards.
 if(text!==raw.text(root)||!raw.nodes(n=>/^h[23]$/.test(n.tag)&&/^About the Role:?$/i.test(raw.text(n))).length||!raw.nodes(n=>/^h[23]$/.test(n.tag)&&/^Key Responsibilities$/i.test(raw.text(n))).length)return null
 return text
}
function records(payload){
 need(Array.isArray(payload?.data?.requisitions)&&payload.data.requisitions.length<=20,'bounded native requisitions array changed')
 const rows=payload.data.requisitions.map(raw=>{
  need(Number.isSafeInteger(raw.id)&&raw.id>0&&typeof raw.slug==='string'&&/^[A-Za-z0-9]{5}$/.test(raw.slug),'native requisition identity changed')
  need(raw.company_id===648&&raw.company?.id===648&&raw.company?.name==='FinBox'&&raw.company?.approved===true&&raw.department?.company_id===648,'native company/employer record disagrees')
  const reasons=[],title=raw.designation
  if(typeof title!=='string'||!title.trim()||raw.title!==title)reasons.push('contradictory-native-title')
  if(raw.open_for_careers_page!==true||raw.open_for_applications===false)reasons.push('native-role-not-publicly-open')
  if(!Array.isArray(raw.locations)||!raw.locations.length||raw.locations.some(p=>typeof p.city!=='string'||!p.city.trim()||p.country!=='India'||p.country_code!=='IN'))reasons.push('assigned-worksites-not-all-explicit-India-IN')
  if(!canonicalNativeDate(raw.posted_on))reasons.push('original-posting-date-unavailable')
  if(raw.job_type!=='full_time'||raw.job_type_display!=='Full-time')reasons.push('unreviewed-native-employment-type')
  const text=fullCriteria(raw.job_description);if(!text)reasons.push('unread-or-incomplete-native-criteria')
  return{id:raw.id,slug:raw.slug,title,url:'https://jobs.reczee.com/finbox/'+raw.slug+'/apply',detailURL:API+'requisitions/from-slug/'+raw.slug+'?company_slug=finbox',raw:structuredClone(raw),criteriaText:text,holdReasons:reasons}
 })
 need(new Set(rows.map(r=>r.id)).size===rows.length&&new Set(rows.map(r=>r.slug)).size===rows.length,'duplicate native requisition identity')
 return rows
}
export async function runCurrentFinBox(options={}){
 options.signal?.throwIfAborted()
 if(options.maxJobs!=null&&(!Number.isSafeInteger(options.maxJobs)||options.maxJobs<0))throw RangeError('Invalid FinBox maxJobs')
 need(!options.fetchText&&!options.fetchJson&&!options.fetchPage,'original status/final URL fetchImpl required')
 const allowed=new Set(),originalResponses=[],passes=[]
 const reader=createCurrentNativeReader(options,{source:SOURCE,admitted:[[CAREERS,'html']],learnedURL:url=>allowed.has(url)})
 const changedRecords=[]
 const audit=()=>({source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:passes[0]?.rows.length??0,observedVacancyCount:passes[0]?.rows.length??0,qualifiedIndiaCount:passes[1]?.rows.filter(r=>!r.holdReasons.length&&passes[0]?.rows.some(o=>o.id===r.id&&same(o.raw,r.raw))&&passes.every(pass=>pass.details.some(d=>d.id===r.id))).length??0,opening:passes[0]??null,closing:passes[1]??null,heldRecords:(passes[0]?.rows??[]).filter(r=>r.holdReasons.length).map(r=>({id:r.id,reasons:r.holdReasons,raw:r.raw})),changedRecords,originalResponses,transport:reader.stats(),sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,renderedApplicationQualified:false,holds:['company-wide-native-inventory-and-other-publisher-channels-not-qualified','rendered-application-not-qualified']})
 const admit=(url,kind)=>{allowed.add(url);reader.allow(url,kind)}
 const read=async(url,phase)=>{const page=await reader.read(url);originalResponses.push({...page,phase,requestedUrl:url});return page}
 const finish=jobs=>{const evidence=audit();attachSourceObservationEvidence(jobs,evidence);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true});attachInventoryEvidence(jobs,{status:'coverage-gap',surface:BOARD,firstParty:passes.length>0,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date((typeof options.now==='function'?options.now():options.now)??Date.now()).toISOString(),reason:'current-native-vacancy-observations-without-company-wide-scope-proof'});reader.check();return jobs}
 try{
  if(options.maxJobs===0)return finish([])
  for(const phase of['opening','closing']){
   const pass={phase,rows:[],details:[]};passes.push(pass)
   pass.publisher=publisher((await read(CAREERS,phase)).body);admit(BOARD,'html')
   pass.board=shell((await read(BOARD,phase)).body)
   for(const url of[VENDOR,MAIN]){admit(url,'javascript');const client=await read(url,phase);need(client.sha256===HASHES.get(url),'reviewed native client hash changed')}
   admit(COMPANY,'json');admit(LIST,'json')
   pass.rawCompany=JSON.parse((await read(COMPANY,phase)).body);pass.company=company(pass.rawCompany)
   pass.rawListing=JSON.parse((await read(LIST,phase)).body);pass.rows=records(pass.rawListing)
   for(const row of pass.rows.filter(r=>!r.holdReasons.length)){
    if(phase==='closing'&&!passes[0].rows.some(opening=>opening.id===row.id&&same(opening.raw,row.raw)))continue
    admit(row.url,'html');admit(row.detailURL,'json')
    const page=shell((await read(row.url,phase)).body,row),rawDetail=JSON.parse((await read(row.detailURL,phase)).body)
    need(same(rawDetail.data?.requisition,row.raw)&&same(rawDetail.data?.company_details,pass.company),'native individual detail model/company/criteria disagrees with listing')
    pass.details.push({id:row.id,page,rawDetail});reader.check()
   }
   reader.check()
  }
  need(same(passes[0].publisher,passes[1].publisher)&&same(passes[0].company,passes[1].company),'closing publisher/company authority changed')
  for(const row of passes[0].rows){const closing=passes[1].rows.find(r=>r.id===row.id);if(!closing||!same(row.raw,closing.raw))changedRecords.push({id:row.id,reason:closing?'native-closing-model-changed':'native-closing-record-removed',opening:row.raw,closing:closing?.raw??null})}
  const jobs=passes[1].rows.filter(row=>!row.holdReasons.length&&passes[0].rows.some(o=>o.id===row.id&&!o.holdReasons.length&&same(o.raw,row.raw))&&passes.every(p=>p.details.some(d=>d.id===row.id))).map(row=>({jobId:String(row.id),requisitionId:row.slug,title:row.title,company:'FinBox',companyName:'FinBox',source:SOURCE,sourceUrl:row.url,jobUrl:row.url,url:row.url,applyUrl:row.url,link:row.url,location:row.raw.locations.map(p=>p.city+', '+p.country).join('; '),country:'India',city:row.raw.locations.length===1?row.raw.locations[0].city:undefined,locations:structuredClone(row.raw.locations),department:row.raw.department.title,employmentType:row.raw.job_type_display,experienceRequired:Array.isArray(row.raw.experience_range)?row.raw.experience_range.join('-')+' years':null,postingDate:row.raw.posted_on,jobDescription:row.raw.job_description,description:row.raw.job_description,sourceDescription:row.raw.job_description,sourceDescriptionText:row.criteriaText,sourceNativeRecord:row.raw,sourceNativeEmployerEvidence:{companyId:648,slug:'finbox',publisher:CAREERS,reciprocalWebsite:passes[1].company.website_url},sourceDetailComplete:true,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,sourceRenderedApplicationQualified:false}))
  if(options.maxJobs!=null)jobs.splice(options.maxJobs)
  return finish(jobs)
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.assign(error,{nativeCollectionEvidence:audit()});reader.check();throw error}finally{reader.close()}
}



