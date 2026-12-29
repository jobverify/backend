import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const PUBLISHER='https://www.c5i.ai/careers/',TERMS='https://www.c5i.ai/terms-of-use/',AJAX='https://www.c5i.ai/wp-admin/admin-ajax.php'
const CLIENT_SHA='8d6d75b3a9b79f5c98cee4c2747d151f87fc1f6f9499f4c450909a46d40ae6b1'
// These are the existing source's ordinary anonymous HTTP headers. No challenge
// response, cookie, application submission, or analytics request is executed.
const HEADERS={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',Accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'}
const sha=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const requireCurrent=(condition,message)=>{if(!condition)throw new Error('C5i current native inventory: '+message)}
const bound=(value,fallback,ceiling)=>{const n=value??fallback;requireCurrent(Number.isInteger(n)&&n>0&&n<=ceiling,'invalid source bound');return n}
const rawChildren=node=>(node.children||[]).filter(child=>typeof child!=='string')
const configText=node=>norm((node.children||[]).map(child=>typeof child==='string'?child:configText(child)).join(' '))
function structure(root,predicate){
 const result=[]
 function visit(node,parent){if(predicate(node))result.push({node,parent});for(const child of rawChildren(node))visit(child,node)}
 visit(root);return result
}
function activatedConfiguration(root,predicate){
 const result=[]
 function visit(node,parent){
  // The controller changes only the country root's display property. It does
  // not activate templates or independently hidden descendants of that root.
  if(node!==root&&(['template','noscript','script','style','object','iframe'].includes(node.tag)
   ||Object.hasOwn(node.attrs,'hidden')||Object.hasOwn(node.attrs,'inert')||norm(node.attrs['aria-hidden']).toLowerCase()==='true'
   ||/(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\s*(?:!important)?\s*(?:;|$)/i.test(node.attrs.style||'')))return
  if(predicate(node))result.push({node,parent})
  for(const child of rawChildren(node))visit(child,node)
 }
 visit(root);return result
}

function publisherConfig(html,maxCities){
 const doc=readNativeDocument(html),titles=activeHead(html).titles
 requireCurrent(titles.length===1&&titles[0]==='C5i Careers'
  &&doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Careers with C5i').length===1
  &&doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Find Your Flourish. Ignite Your Impact.').length===1,'publisher employer identity is unqualified')
 requireCurrent(doc.nodes(n=>n.tag==='a'&&n.attrs.href===TERMS).length>0,'publisher legal identity link missing')
 const scripts=doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&['','text/javascript','application/javascript'].includes(n.attrs.type||'')&&n.raw?.includes('function fetchCity('))
 requireCurrent(scripts.length===1,'active native client declaration missing or ambiguous')
 const code=scripts[0].raw,nonces=[...code.matchAll(/const nonce = "([a-f0-9]+)";/g)]
 requireCurrent(nonces.length===1&&sha(code.replace(/const nonce = "[a-f0-9]+";/,'const nonce = "<nonce>";'))===CLIENT_SHA,'unreviewed native client contract')
 const selects=doc.nodes(n=>n.tag==='select'&&n.attrs.id==='countrySelect')
 requireCurrent(selects.length===1,'native country configuration missing or ambiguous')
 const options=doc.nodes(n=>n.tag==='option'&&n.attrs.value,selects[0]).map(n=>({slug:n.attrs.value,country:doc.text(n)}))
 requireCurrent(options.length>=1&&options.length<=2&&new Set(options.map(o=>o.slug)).size===options.length
  &&options.some(o=>o.slug==='india'&&o.country==='India')
  &&options.every(o=>(o.slug==='india'&&o.country==='India')
   ||(o.slug==='united-states'&&o.country==='United States')),'native country configuration is unqualified')
 // The pinned active controller deliberately sets these display:none blocks to
 // block when their country is selected. Inspect their raw tree only as its
 // country/city configuration; inactive content never supplies a role or JD.
 const root=doc.nodes(()=>true)[0],blocks=structure(root,n=>n.tag==='div'&&doc.hasClass(n,'country-block'))
 requireCurrent(blocks.length===options.length,'native country block configuration does not reconcile')
 const cities=[],seenCountries=new Set(),seenCities=new Set()
 for(const {node:block,parent} of blocks){
  const option=options.find(o=>o.slug===block.attrs['data-country'])
  requireCurrent(option&&!seenCountries.has(option.slug)&&parent&&!parent.inert&&block.attrs.class==='country-block'
   &&/^\s*display\s*:\s*none\s*;?\s*$/i.test(block.attrs.style||'')&&!Object.hasOwn(block.attrs,'hidden')
   &&!Object.hasOwn(block.attrs,'inert')&&block.attrs['aria-hidden']!=='true','native country block configuration is unqualified')
  seenCountries.add(option.slug)
  const tabs=activatedConfiguration(block,n=>n.tag==='button'&&doc.hasClass(n,'nav-link')&&n.attrs['data-city'])
  requireCurrent(tabs.length>0,'native country has no declared city inventory')
  const local=new Set()
  for(const {node:tab} of tabs){
   const city=tab.attrs['data-city']
   requireCurrent(/^[A-Za-z -]{1,70}$/.test(city)&&configText(tab)===city&&tab.attrs['data-bs-toggle']==='pill'
    &&!Object.hasOwn(tab.attrs,'hidden')&&!Object.hasOwn(tab.attrs,'inert')&&!seenCities.has(city),'native city configuration is unqualified')
   seenCities.add(city);local.add(city);cities.push({city,country:option.country})
  }
  const wraps=activatedConfiguration(block,n=>n.tag==='div'&&doc.hasClass(n,'jobs-wrap'))
  requireCurrent(wraps.length>=tabs.length&&wraps.every(({node})=>local.has(node.attrs['data-city']))
   &&[...local].every(city=>wraps.some(({node})=>node.attrs['data-city']===city)),'native city inventory containers do not reconcile')
 }
 requireCurrent(cities.length<=maxCities,'native city bound reached')
 return {nonce:nonces[0][1],cities}
}

function qualifyIdentity(html){
 const doc=readNativeDocument(html),titles=activeHead(html).titles,text=doc.text(doc.nodes(()=>true)[0])
 requireCurrent(titles.length===1&&titles[0]==='Terms of Use | C5i'
  &&text.includes('This site (c5i.ai) is owned and operated by Course5 Intelligence.')
  &&text.includes('the terms C5i, Course5, and Course5 Intelligence should be considered synonymous'),'current Course5 Intelligence / C5i employer alias identity is unqualified')
}

function parseCity(body,context){
 let response;try{response=JSON.parse(body)}catch{throw new Error('C5i current native inventory: response is not JSON')}
 const data=response?.data?.data
 requireCurrent(response?.success===true&&response.data?.code===200&&data&&Array.isArray(data.careersJobsList),'native inventory array missing')
 requireCurrent(Number.isInteger(data.count)&&data.count>=data.careersJobsList.length&&data.count<=1000&&typeof data.hasNext==='boolean'
  &&(data.hasNext?typeof data.offsetToken==='string'&&data.offsetToken.length>0:data.offsetToken===null&&data.count===data.careersJobsList.length),'native inventory count or pagination does not reconcile')
 const ids=new Set()
 for(const row of data.careersJobsList){
  requireCurrent(Number.isSafeInteger(row.requisitionId)&&row.requisitionId>0&&!ids.has(row.requisitionId),'invalid or duplicate native requisition identity')
  requireCurrent(typeof row.requisitionTitle==='string'&&norm(row.requisitionTitle).length>=3,'native role title is unqualified')
  ids.add(row.requisitionId)
 }
 return {...context,rows:data.careersJobsList,count:data.count,hasNext:data.hasNext,offsetToken:data.offsetToken}
}
const pageSignature=pages=>JSON.stringify(pages.map(page=>({...page,rows:[...page.rows].sort((a,b)=>a.requisitionId-b.requisitionId)})))
function qualifyOffice(row,context){
 requireCurrent(Array.isArray(row.officeLocationNames)&&row.officeLocationNames.length>0
  &&row.officeLocationNames.every(office=>typeof office==='string'&&norm(office))
  &&row.officeLocationNames.flatMap(office=>office.split(/[/,|]/).map(norm)).includes(context.city),'native role office conflicts with its explicit country/city inventory context')
}
function sourceDate(value,name,now){
 if(value==null)return undefined
 requireCurrent(Number.isSafeInteger(value)&&value>0&&value<=now.getTime(),`native ${name} is invalid`)
 return new Date(value).toISOString()
}

function qualifyDetail(html,row,context,now){
 const doc=readNativeDocument(html,{sourceRanges:true}),titles=activeHead(html).titles
 requireCurrent(titles.length===1&&/^Career apply [–-] C5i$/.test(titles[0])
  &&doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Hiring Now at C5i').length===1,'current role employer identity is unqualified')
 const descriptions=doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'job-description'))
 requireCurrent(descriptions.length===1,'active full description container missing or ambiguous')
 const container=descriptions[0],root=doc.nodes(()=>true)[0],parent=structure(root,n=>n===container)[0]?.parent
 requireCurrent(parent&&!parent.inert&&doc.nodes(n=>n.tag==='h2',parent).map(n=>doc.text(n))[0]===norm(row.requisitionTitle),'visible role title differs from the native inventory')
 const ids=doc.nodes(n=>n.tag==='input'&&n.attrs.name==='requisitionId',parent)
 requireCurrent(ids.length===1&&ids[0].attrs.value===String(row.requisitionId),'native detail requisition identity differs from current listing')
 requireCurrent(Number.isInteger(container.sourceOpenEnd)&&Number.isInteger(container.sourceCloseStart),'full description container is unterminated')
 const children=rawChildren(container).filter(n=>!n.inert),required=/^(?:Must-Have Skills & Experience|Qualifications \(Skills\/Competencies\)|Candidate Profile|Required Skills(?: & (?:Qualifications|Experience))?)\s*:?$/i
 const requiredIndex=children.findIndex(n=>required.test(doc.text(n)))
 const criteria=requiredIndex<0?'':children.slice(requiredIndex+1).map(n=>doc.text(n)).find(Boolean)
 const descriptionHtml=html.slice(container.sourceOpenEnd,container.sourceCloseStart),description=extractActiveDescription(descriptionHtml)
 requireCurrent(description&&description.length>=300&&criteria&&criteria.length>=100&&!/lorem ipsum/i.test(description),'full required criteria are incomplete')
 for(const node of doc.nodes(n=>['p','li'].includes(n.tag),container)){
  const match=doc.text(node).match(/^(?:(?:Job|Work)\s+)?Location\s*:\s*(.+)$/i)
  if(match)requireCurrent(match[1].split(/[,/|]/).map(norm).every(value=>value==='India'||value===context.city),'explicit detail location/country conflicts or remains unqualified')
 }
 const sourceCreatedDate=sourceDate(row.createdDate,'createdDate',now),sourceApprovedDate=sourceDate(row.approvedDate,'approvedDate',now)
 if(sourceCreatedDate&&sourceApprovedDate)requireCurrent(row.createdDate<=row.approvedDate,'native creation and approval dates conflict')
 const url='https://www.c5i.ai/career-apply/?job-id='+row.requisitionId
 return {jobId:String(row.requisitionId),title:norm(row.requisitionTitle),company:'C5i',companyName:'C5i',source:'course5i',
  country:'India',countryCode:'IN',location:row.officeLocationNames.join(', '),jobUrl:url,url,applyUrl:url,
  description,descriptionHtml,sourceDescription:descriptionHtml,employmentType:row.employmentType,
  ...(sourceCreatedDate?{sourceCreatedDate}:{}),...(sourceApprovedDate?{sourceApprovedDate}:{}),
  sourceListingUrl:PUBLISHER,sourceDetailUrl:url,sourceEmployerVerified:true,sourceCountryVerified:true,sourceDescriptionComplete:true,
  sourceCountryEvidence:{country:context.country,city:context.city,publisher:PUBLISHER},
  sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false}
}

export async function runCurrentCourse5i({fetchImpl=globalThis.fetch,signal,now=new Date(),maxDetails,maxCities,maxRequests,sourceTimeoutMs}={}){
 requireCurrent(now instanceof Date&&Number.isFinite(now.getTime()),'invalid current time')
 const detailLimit=bound(maxDetails,60,100),cityLimit=bound(maxCities,12,24),requestLimit=bound(maxRequests,80,160)
 const deadline=AbortSignal.timeout(bound(sourceTimeoutMs,90000,180000)),combined=signal?AbortSignal.any([signal,deadline]):deadline
 const receipts=[],heldRecords=[],jobs=[];let requests=0,detailsRead=0
 combined.throwIfAborted()
 async function read(url,form){
  combined.throwIfAborted();requireCurrent(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:form?'POST':'GET',body:form,headers:HEADERS,credentials:'omit',redirect:'error',signal:AbortSignal.any([combined,AbortSignal.timeout(18000)])})
  requireCurrent(response.status===200,`native HTTP ${response.status}`)
  requireCurrent(!response.url||response.url===url,'native request redirected unexpectedly')
  const body=await response.text();requireCurrent(Buffer.byteLength(body)<=6*1024*1024,'native body bound reached')
  receipts.push({url,method:form?'POST':'GET',city:form?.get('city'),status:200,bodySHA256:sha(body),bodyBytes:Buffer.byteLength(body)})
  return body
 }
 const config=publisherConfig(await read(PUBLISHER),cityLimit)
 qualifyIdentity(await read(TERMS))
 async function inventory(){
  const pages=[],ids=new Set()
  for(const context of config.cities){
   const form=new FormData();form.append('action','c5i_jobs_by_city');form.append('nonce',config.nonce);form.append('city',context.city)
   const page=parseCity(await read(AJAX,form),context)
   for(const row of page.rows){requireCurrent(!ids.has(row.requisitionId),'duplicate requisition across native country inventories');ids.add(row.requisitionId)}
   pages.push(page)
  }
  return pages
 }
 const opening=await inventory()
 let foreignRecords=0
 for(const page of opening)for(const row of page.rows){
  try{qualifyOffice(row,page)}catch(error){heldRecords.push({id:String(row.requisitionId),reason:error.message});continue}
  if(page.country!=='India'){foreignRecords++;continue}
  if(detailsRead>=detailLimit){heldRecords.push({id:String(row.requisitionId),reason:'detail-bound-reached'});continue}
  const detail=await read('https://www.c5i.ai/career-apply/?job-id='+row.requisitionId);detailsRead++
  try{jobs.push(qualifyDetail(detail,row,page,now))}catch(error){heldRecords.push({id:String(row.requisitionId),reason:error.message})}
 }
 const closing=await inventory()
 requireCurrent(pageSignature(opening)===pageSignature(closing),'closing native inventory membership changed')
 const finalConfig=publisherConfig(await read(PUBLISHER),cityLimit)
 requireCurrent(JSON.stringify(config.cities)===JSON.stringify(finalConfig.cities),'closing native country configuration changed')
 const observedInventoryComplete=opening.every(page=>!page.hasNext),observedRecords=opening.reduce((total,page)=>total+page.rows.length,0)
 const indiaRecords=opening.filter(page=>page.country==='India').reduce((total,page)=>total+page.rows.length,0)
 const complete=observedInventoryComplete&&heldRecords.length===0&&jobs.length===indiaRecords
 for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
 const remainingConditions=[...(!observedInventoryComplete?['native-next-page-contract-unqualified']:[]),...(heldRecords.length?['native-records-held']:[])]
 const evidence={source:'course5i',surface:PUBLISHER,nativeContract:'publisher-declared-c5i-jobs-by-city',employerAliasVerified:true,
  reportedTotal:observedInventoryComplete?observedRecords:null,observedRecords,indiaRecords,foreignRecords,observedInventoryComplete,qualifiedInventoryComplete:complete,
  countryInventories:opening.map(({city,country,count,hasNext,offsetToken})=>({city,country,count,hasNext,offsetToken})),
  detailsRead,heldRecords,returnedJobs:jobs.length,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,
  scope:'current-employer-declared-public-country-and-city-inventory',remainingConditions,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),
  surface:PUBLISHER,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:requests,
  reportedTotal:complete&&!jobs.length?0:evidence.reportedTotal,indiaFacetCount:indiaRecords,verifiedAt:new Date().toISOString(),
  reason:'current-native-city-inventory; '+(complete?'complete-declared-public-India-inventory':remainingConditions.join('; '))})
}
