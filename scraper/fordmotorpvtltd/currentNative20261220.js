import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {nativeDate,nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {extractSearchResults,extractJobDetail} from './script.js'
import {createCurrentReader,need,beginCurrentDeadline,captureEntryOptions,checkCurrentEntry} from './currentRead20261220.js'

export const CONFIGURED='https://www.careers.ford.com/search-jobs?acm=ALL&alrpm=1269750&ascf=%5B%7B%22key%22%3A%22ALL%22%2C%22value%22%3A%22%22%7D%5D'
export const CURRENT=CONFIGURED.replace('/search-jobs?','/en/search-jobs?')
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const hasClass=(node,name)=>(node.attrs.class??'').split(/\s+/).includes(name)
const tree=node=>[node,...node.children.filter(n=>typeof n!=='string').flatMap(tree)]
const one=(items,label)=>{need(items.length===1,'missing/ambiguous '+label);return items[0]}
const roleURL=url=>/^https:\/\/www\.careers\.ford\.com\/en\/job\/[^/?#]+\/[^/?#]+\/48560\/\d+$/.test(url)
function document(html){
 const raw=readNativeDocument(html,{sourceRanges:true}),title=decodeNativeEntities(one(raw.nodes(n=>n.tag==='title'),'page title').raw)
 if(/^(?:Just a moment\.{0,3}|Access Denied|Attention Required|Checking your browser|Verify you are human)/i.test(title.trim()))throw Object.assign(Error('Ford access challenge (HTTP200): '+title),{status:200,httpStatus:200,accessChallenge:true,abortRetries:true,softFailure:true,failureKind:'blocked_or_access_denied'})
 need(!raw.nodes(n=>n.tag==='base').length,'unreviewed native document base')
 return {raw,title,visible:readVisibleNativeDocument(html,{strict:true})}
}
function listing(html){
 const {title,visible}=document(html)
 need(title==='Search our Job Opportunities at Ford Motor Company','current native board identity changed')
 const section=one(visible.nodes(n=>n.attrs.id==='search-results'),'active search results'),list=one(visible.nodes(n=>n.attrs.id==='search-results-list'),'active results list'),members=new Set(tree(list))
 need(tree(section).includes(list)&&section.attrs['data-ajax-post-url']==='/en/search-jobs/resultspost'&&/Country:\s*India\b/.test(visible.text(list)),'current India facet unavailable')
 const number=key=>{const value=section.attrs[key];need(/^\d+$/.test(value??'')&&Number.isSafeInteger(Number(value)),'invalid native '+key);return Number(value)}
 const currentPage=number('data-current-page'),totalPages=number('data-total-pages'),total=number('data-total-job-results')
 need(currentPage===1&&totalPages>=1&&total<=100000,'unsupported current native page metadata')
 const rows=extractSearchResults(html),links=visible.nodes(n=>n.tag==='a'&&n.attrs['data-job-id']&&members.has(n))
 need(rows.length===links.length&&rows.length<=100&&total>=rows.length,'native listing count or visibility differs')
 for(const row of rows){const link=one(links.filter(n=>n.attrs['data-job-id']===row.jobId),'listed role '+row.jobId);need(roleURL(row.sourceUrl)&&row.sourceUrl.endsWith('/'+row.jobId)&&new URL(link.attrs.href,CURRENT).href===row.sourceUrl&&visible.text(link)===row.title,'native listing identity differs')}
 const unreadEmbeds=visible.nodes(n=>members.has(n)&&['iframe','object','embed'].includes(n.tag)).length
 return {rows,currentPage,totalPages,total,complete:totalPages===1&&rows.length===total&&!unreadEmbeds}
}
function posting(raw){
 const found=[];let count=0
 const visit=(value,depth=0)=>{need(++count<10000&&depth<64,'unbounded native structured data');if(!value||typeof value!=='object')return;if(Array.isArray(value)){value.forEach(v=>visit(v,depth+1));return}const types=Array.isArray(value['@type'])?value['@type']:[value['@type']];if(types.some(t=>['JobPosting','https://schema.org/JobPosting','http://schema.org/JobPosting'].includes(t)))found.push(value);for(const [key,item]of Object.entries(value))if(key!=='@context')visit(item,depth+1)}
 for(const script of raw.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'))visit(JSON.parse(script.raw))
 return one(found,'native JobPosting')
}
function fullCriteria(html,url){
 const doc=readNativeDocument(html),root=one(doc.nodes(n=>n.tag==='root'),'criteria root')
 const tags=new Set(['root','section','dl','dt','dd','div','p','span','h1','h2','h3','h4','h5','h6','ul','ol','li','br','strong','b','em','i','u','a','figure','figcaption','table','thead','tbody','tfoot','tr','th','td','blockquote','sup','sub'])
 for(const node of tree(root)){
  need(tags.has(node.tag),'unread native criteria media/element')
  for(const [key,value]of Object.entries(node.attrs))need(!/^on/i.test(key)&&!['src','srcset','hidden','inert','background'].includes(key)&&!(key==='aria-hidden'&&value==='true')&&!(key==='style'&&/(?:url\s*\(|@import|(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|content\s*:))/i.test(value)),'unread native criteria attribute/media')
  if(node.tag==='a'&&node.attrs.href){const target=new URL(node.attrs.href,url);let pathname=target.pathname;for(let i=0;i<4&&/%[a-f\d]{2}/i.test(pathname);i++){try{pathname=decodeURIComponent(pathname)}catch{break}}need(!/\.(?:pdf|docx?|rtf|odt|xlsx?|pptx?)$/i.test(pathname),'unread linked native criteria document')}
 }
 const text=doc.text(root);need(text.length>0,'missing full native criteria');return text
}
function detail(html,row,observedAt){
 const {raw,visible}=document(html),native=posting(raw),section=one(visible.nodes(n=>n.attrs['data-selector-name']==='jobdetails'),'active job details'),members=new Set(tree(section)),nodes=predicate=>visible.nodes(n=>members.has(n)&&predicate(n))
 need(section.attrs['data-org-id']==='48560'&&section.attrs['data-job-id']===row.jobId,'native detail identity differs')
 need(native.url===row.sourceUrl&&norm(native.title)===row.title&&visible.text(one(nodes(n=>n.tag==='h1'),'role heading'))===row.title,'native title/URL differs')
 need(['Ford Motor Private Limited','Ford Motor Company'].includes(native.hiringOrganization?.name),'native employer differs')
 const parsed=extractJobDetail(html,row),req=String(native.identifier?.value??'')
 need(/^\d+$/.test(req)&&parsed.requisitionId===req&&visible.text(one(nodes(n=>hasClass(n,'job-detail-job-id')),'requisition'))===req,'native requisition differs')
 const expectedApply='https://apply.ford.com/en/sites/CX_1/job/'+req+'/apply/email',apply=nodes(n=>n.tag==='a'&&n.attrs['data-selector-name']==='job-apply-link')
 need(apply.length>0&&apply.every(n=>n.attrs.href===expectedApply&&n.attrs['data-apply-url']===expectedApply&&n.attrs['data-job-id']===row.jobId)&&parsed.applyUrl===expectedApply,'native application identity differs')
 need(!/\b(?:this (?:job|position) is no longer (?:available|active)|position (?:has been|is) filled)\b/i.test(visible.text(section)),'native role visibly closed')
 const description=one(nodes(n=>hasClass(n,'ats-description')),'full visible criteria'),rawDescription=one(raw.nodes(n=>hasClass(n,'ats-description')),'original criteria')
 const rawSection=one(raw.nodes(n=>n.attrs['data-selector-name']==='jobdetails'),'original job detail context')
 fullCriteria(html.slice(rawSection.sourceStart,rawSection.sourceEnd),row.sourceUrl)
 const expectedChildren=new Set([description,nativeMetadata(section,visible,req,row.location),...nodes(n=>n.tag==='h1'||hasClass(n,'job-description__buttons'))])
 need(section.children.every(n=>typeof n==='string'?!norm(n):expectedChildren.has(n)),'unreconciled native role/application criteria context')
 need(nodes(n=>hasClass(n,'job-description__buttons')).every(n=>visible.text(n)==='Apply Now'),'unreconciled native application context')
 const schemaText=fullCriteria(native.description,row.sourceUrl),visibleHTML=html.slice(rawDescription.sourceStart,rawDescription.sourceEnd),visibleText=fullCriteria(visibleHTML,row.sourceUrl)
 need(schemaText===visibleText&&schemaText===visible.text(description),'native/visible full criteria differ')
 const posted=nativeDate(native.datePosted,{required:true}),closing=nativeDate(native.validThrough)
 need(Date.parse(posted.iso)<=Date.parse(observedAt),'future native posting date')
 need(!closing.iso||Date.parse(closing.iso)>Date.parse(observedAt),'native closing date expired')
 const locations=Array.isArray(native.jobLocation)?native.jobLocation:[native.jobLocation],worksite=visible.text(one(nodes(n=>hasClass(n,'job-detail-location')),'native work location'))
 need(locations.length===1,'native country ambiguous across multiple India/Remote locations')
 const address=locations[0]?.address,indiaWide=address?.addressCountry===''&&address.addressLocality==='India'&&address.addressRegion===''&&address.streetAddress===''&&address.postalCode===''
 need(address&&typeof address==='object'&&!Array.isArray(address)&&(indiaWide||nativeCountryName(address.addressCountry)==='India'),'native country does not establish India')
 need(writtenAddressMatches(address),'native written address contradicts India')
 const expectedLocation=indiaWide?'India':[norm(address.addressLocality),'India'].filter(Boolean).join(', ')
 need(worksite===expectedLocation&&row.location===worksite,'native/listed work location differs')
 return {native,criteriaHTML:visibleHTML,criteriaText:schemaText,location:worksite,city:indiaWide?null:norm(address.addressLocality)||null,applicationURL:expectedApply,parsed,stable:{native,worksite,applicationURL:expectedApply,criteriaText:schemaText}}
}

export function captureFordEntry(options,defaults={}){
 const entry=beginCurrentDeadline(),captured=captureEntryOptions(options,entry,{defaults}),check=()=>checkCurrentEntry(entry,captured.sourceTimeoutMs??120000,captured.signal)
 for(const key of ['maxPages','maxJobs']){check();const value=options[key];check();captured[key]=value===undefined?defaults[key]:value;check()}
 return {entry,captured}
}
export async function runCurrentFord(options,entry,{source,company}){
 const audit={source,configuredSurface:CONFIGURED,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,sourceListingComplete:false,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,opening:{board:null,details:[]},closing:{board:null,details:[]},holds:[]}
 const io=createCurrentReader(options,[[CONFIGURED,'html'],[CURRENT,'html']],{entry,maxReads:104,roleURL,redirects:{[CONFIGURED]:{status:301,target:CURRENT}}})
 let complete=false,physicalFailure=false
 try{
  need(options.now===undefined,'current native publication uses its actual observation clock')
  const observedAt=new Date().toISOString(),cap=options.maxJobs??50
  need(Number.isSafeInteger(cap)&&cap>0&&cap<=50,'invalid bounded native detail count')
  need(options.maxPages==null||options.maxPages===Number.POSITIVE_INFINITY||Number.isSafeInteger(options.maxPages)&&options.maxPages>0,'invalid native page limit')
  const opening=await cohort(audit.opening),closing=await cohort(audit.closing,opening.rows)
  const listingStable=same(opening,closing),listingComplete=listingStable&&opening.complete,jobs=[]
  audit.sourceListingComplete=listingComplete
  for(const row of opening.rows){
   const first=audit.opening.details.find(p=>p.jobId===row.jobId),last=audit.closing.details.find(p=>p.jobId===row.jobId)
   const reason=!listingStable?'native listing changed across closing':first?.qualificationError??last?.qualificationError??(!first?.model||!last?.model?'bounded native detail not read':!same(first.model.stable,last.model.stable)?'native role changed across closing':null)
   if(reason){audit.holds.push({jobId:row.jobId,sourceUrl:row.sourceUrl,reason});continue}
   const model=first.model,parsed=model.parsed,native=model.native
   jobs.push({...parsed,source,company,jobId:row.jobId,requisitionId:String(native.identifier.value),country:'India',city:model.city,location:model.location,jobDescription:model.criteriaText,jobDescriptionHtml:native.description,postingDate:native.datePosted,closingDate:native.validThrough??null,applyUrl:model.applicationURL,link:model.applicationURL,sourceUrl:row.sourceUrl,scrapedAt:observedAt,sourceNativeEmployerName:native.hiringOrganization.name,sourceNativeJobRecord:native,legalEmployer:null,sourceDetailComplete:true,sourceListingComplete:listingComplete,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
  }
  audit.transport=io.stats()
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CONFIGURED,firstParty:true,listingComplete,lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:opening.total,indiaFacetCount:null,verifiedAt:observedAt,reason:'Current configured India query and full native roles reconciled individually; raw unresolved/unread roles retained. Company totals remain unknown; lifecycle cleanup forbidden.'})
  attachSourceObservationEvidence(jobs,audit);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();complete=true;return jobs
  async function read(url){try{return await io.read(url)}catch(error){physicalFailure=true;throw error}}
  async function cohort(target,openingRows){
   const initial=await read(CONFIGURED);target.redirect={url:CONFIGURED,...initial}
   need([200,301].includes(initial.status),'configured current locale unavailable')
   const board=initial.status===301?await read(CURRENT):initial;target.board={url:initial.status===301?CURRENT:CONFIGURED,originalHTML:board.text,bodySHA256:board.sha256,status:board.status}
   const model=listing(board.text);target.board.model=model;io.check()
   if(!openingRows){audit.observedRecordCount=model.rows.length;audit.observedVacancyCount=model.rows.length}
   const requested=(openingRows??model.rows).slice(0,cap)
   for(const row of requested){
    if(!model.rows.some(r=>r.sourceUrl===row.sourceUrl))continue
    io.allowNativeDetail(row.sourceUrl);const response=await read(row.sourceUrl),packet={url:row.sourceUrl,jobId:row.jobId,originalHTML:response.text,bodySHA256:response.sha256,status:response.status};target.details.push(packet)
    try{packet.model=detail(response.text,row,observedAt);io.check()}catch(error){io.check();if(error?.accessChallenge){physicalFailure=true;throw error}packet.qualificationError=String(error?.message??error)}
   }
   return model
  }
 }catch(error){options.signal?.throwIfAborted();if(!physicalFailure)io.check();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,transport:io.stats()},configurable:true});throw error}
 finally{io.close({checkCompletion:complete||!physicalFailure})}
}

function writtenAddressMatches(address){
 for(const field of ['addressLocality','addressRegion','streetAddress'])for(const country of writtenCountries(address[field]??''))if(country!=='India')return false
 return true
}
let countryPatterns
const countryText=value=>value.normalize('NFKC').replace(/[\u2018\u2019\u02bc]/gu,"'").replace(/\p{Dash_Punctuation}/gu,'-').replace(/[^\S\r\n\u2028\u2029]+/gu,' ').replace(/[^\S\r\n\u2028\u2029]*([\p{P}\p{S}])[^\S\r\n\u2028\u2029]*/gu,'$1').toLowerCase()
function writtenCountries(value){
 if(typeof value!=='string')return []
 if(!countryPatterns){const names=new Map();for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){const name=nativeCountryName(String.fromCharCode(a,b));if(name)names.set(countryText(name),name)}const escaped=[...names.keys()].sort((a,b)=>b.length-a.length).map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));countryPatterns={names,pattern:new RegExp(escaped.join('|'),'gu')}}
 const text=countryText(value),found=[]
 for(const match of text.matchAll(countryPatterns.pattern)){const start=match.index,end=start+match[0].length,before=text.slice(Math.max(0,start-2),start),after=text.slice(end,end+4);if((start===0||/[\p{P}\p{S}\s]$/u.test(before))&&/^[^\S\r\n\u2028\u2029]*(?:$|[\p{P}\p{S}\r\n\u2028\u2029])/u.test(after)&&!/^[-']\p{L}/u.test(after))found.push(countryPatterns.names.get(match[0]))}
 return found
}

function nativeMetadata(section,visible,requisition,location){
 const elements=node=>node.children.filter(child=>typeof child!=='string')
 const plainStructure=node=>need(node.children.every(child=>typeof child!=='string'||!norm(child)),'unreconciled native metadata criteria text')
 const metadata=one(elements(section).filter(node=>node.tag==='dl'),'native role metadata')
 const fields=new Map([['job-id',['Job ID',requisition]],['category',['Category',null]],['location',['Location',location]],['work-type',['Work Type',null]]])
 plainStructure(metadata)
 const rows=elements(metadata);need(rows.length===fields.size,'unreconciled native metadata criteria fields')
 for(const row of rows){
  need(row.tag==='div','unreconciled native metadata criteria row');plainStructure(row)
  const cells=elements(row),term=one(cells.filter(node=>node.tag==='dt'),'native metadata label'),value=one(cells.filter(node=>node.tag==='dd'),'native metadata value')
  need(cells.length===2&&[term,value].every(node=>node.children.every(child=>typeof child==='string')),'unreconciled native metadata criteria content')
  const field=[...fields.keys()].find(key=>hasClass(value,'job-detail-'+key))
  need(field,'unreconciled native metadata criteria label')
  const [label,expected]=fields.get(field),text=visible.text(value)
  need(visible.text(term)===label&&text&&(expected===null||text===expected),'unreconciled native metadata criteria value')
  if(field==='work-type')need(['On-site','Hybrid','Remote'].includes(text),'unreconciled native work type criteria')
  fields.delete(field)
 }
 need(fields.size===0,'missing native metadata fields')
 return metadata
}
