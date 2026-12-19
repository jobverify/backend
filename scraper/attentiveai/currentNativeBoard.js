import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const PUBLISHER='https://www.attentive.ai/careers',ROOT='https://attentiveos.keka.com/careers/',IDENTIFIER='693c4b09-f58f-405d-a2c6-dee3227d1ea4'
const APP='https://cdn.keka.com/careers/v/2026/scripts/app/app.min.js',RENDERER=ROOT+'api/embedjobs/js/'+IDENTIFIER,ACTIVE=ROOT+'api/embedjobs/default/active/'+IDENTIFIER
const APP_SHA='e2585ba1c4a259792330b7524042e3376994836454234a6da414eb1eeaaf315f',RENDERER_SHA='176878893ddcd1a0dabb3b84d1c8a98bde7c16c6ace1af2871db06c741fa022b'
const SHELL_SHA='4c7be14c90bfcee1dee34210c941fb288115b605e8305f24b1049fa852892115',CONFIG_SHA='47ec06ea950f446687fd4c50388da24420964d9e7a808b02bd85fab39ddde8c5'
const norm=value=>String(value??'').replace(/\s+/g,' ').trim(),sha=value=>createHash('sha256').update(value).digest('hex')
const requireCurrent=(condition,message)=>{if(!condition)throw new Error('Attentive current native board: '+message)}
const bound=(value,fallback,ceiling)=>{const n=value??fallback;requireCurrent(Number.isInteger(n)&&n>0&&n<=ceiling,'invalid source bound');return n}
const isProgram=node=>node.tag==='script'&&['','text/javascript','application/javascript'].includes(node.attrs.type||'')
const roleURL=id=>ROOT+'jobdetails/'+id
const signature=rows=>JSON.stringify([...rows].sort((a,b)=>String(a.id).localeCompare(String(b.id))))

function corporateCards(html){
 const doc=readNativeDocument(html),titles=activeHead(html).titles
 requireCurrent(titles.length===1&&titles[0]==='Careers | Attentive.ai','corporate publisher identity changed')
 const cards=new Map()
 for(const node of doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'job-card'))){
  const url=node.attrs.href||'',match=url.match(/^https:\/\/attentiveos\.keka\.com\/careers\/jobdetails\/([1-9]\d*)$/)
  requireCurrent(match&&Number.isSafeInteger(Number(match[1])),'unreviewed corporate native handoff identity')
  const field=className=>{const values=doc.nodes(n=>doc.hasClass(n,className),node);requireCurrent(values.length===1&&doc.text(values[0]),'corporate role field missing or ambiguous: '+className);return doc.text(values[0])}
  const card={id:match[1],url,title:field('job-card-title'),location:field('job-meta-text'),description:field('job-disc')}
  requireCurrent(!cards.has(card.id)||JSON.stringify(cards.get(card.id))===JSON.stringify(card),'conflicting corporate cards for the same native role')
  cards.set(card.id,card)
 }
 requireCurrent(cards.size>0&&cards.size<=120,'current corporate native handoff is missing or exceeds its bound')
 return [...cards.values()]
}

function detailNavigation(html){
 const doc=readNativeDocument(html),bases=doc.nodes(n=>n.tag==='base'),portals=doc.nodes(n=>n.tag==='meta'&&n.attrs.name==='portalName')
 requireCurrent(bases.length===1&&bases[0].attrs.id==='baseHref'&&bases[0].attrs.href==='/careers/'
  &&portals.length===1&&!portals[0].attrs.content,'native portal navigation configuration changed')
 const controls=doc.nodes(n=>['a','button'].includes(n.tag)&&n.attrs.id==='all-jobs')
 requireCurrent(controls.length===1&&['View all job openings','Explore other Jobs'].includes(doc.text(controls[0]))
  &&doc.nodes(n=>isProgram(n)&&n.attrs.src===APP).length===1,'active native all-jobs client declaration missing')
 return doc
}

function portalDocument(html){
 const doc=readNativeDocument(html),scripts=doc.nodes(n=>isProgram(n)&&!n.attrs.src&&n.raw?.includes('fetch('))
 requireCurrent(doc.nodes(n=>n.attrs.id==='content-container').length===1&&scripts.length===1,'native portal shell configuration missing')
 const code=scripts[0].raw,pattern=/fetch\(\s*['"]([^'"]+careerportal\/[^'"]+\.html)['"]\)/g,declarations=[...code.matchAll(pattern)]
 requireCurrent(declarations.length===1&&sha(code.replace(pattern,"fetch('<portal-document>')"))===SHELL_SHA,'unreviewed native portal shell client')
 const url=new URL(declarations[0][1],ROOT)
 requireCurrent(url.origin==='https://attentiveos.keka.com'&&!url.search&&!url.hash
  &&new RegExp('^/ats/documents/'+IDENTIFIER+'/careerportal/[a-z0-9]+\\.html$').test(url.pathname),'native portal document identity changed')
 return url.href
}

function portalConfiguration(html){
 const doc=readNativeDocument(html),configs=doc.nodes(n=>isProgram(n)&&!n.attrs.src&&n.raw?.includes('window.khConfig'))
 requireCurrent(configs.length===1&&sha(configs[0].raw)===CONFIG_SHA
  &&doc.nodes(n=>n.attrs.id==='khembedjobs').length===1&&doc.nodes(n=>isProgram(n)&&n.attrs.src===RENDERER).length===1,'native employer/renderer configuration changed')
}

function nativeInventory(body){
 let rows;try{rows=JSON.parse(body)}catch{throw new Error('Attentive current native board: non-JSON inventory')}
 requireCurrent(Array.isArray(rows)&&rows.length<=1000,'native inventory array missing or exceeds its bound')
 const ids=new Set()
 for(const row of rows){
  requireCurrent(Number.isSafeInteger(row?.id)&&row.id>0&&!ids.has(String(row.id)),'invalid or duplicate native inventory identity')
  requireCurrent(typeof row.title==='string'&&norm(row.title).length>=3,'native inventory title missing')
  ids.add(String(row.id))
 }
 return rows
}

function nativeGeography(row){
 requireCurrent(Array.isArray(row.jobLocations)&&row.jobLocations.length>0,'native country/location array missing')
 const ids=new Set(),countries=new Set(),names=[]
 for(const location of row.jobLocations){
  requireCurrent(location&&Number.isSafeInteger(location.id)&&location.id>0&&!ids.has(location.id),'native country/location identity invalid')
  ids.add(location.id)
  requireCurrent((location.countryCode==='IN'&&location.countryName==='India')||(location.countryCode==='US'&&location.countryName==='United States'),'native country code/name is unqualified or conflicting')
  requireCurrent(typeof location.name==='string'&&norm(location.name),'native role location name missing')
  const remote=norm(location.name).match(/^Remote\s*\(([^)]+)\)$/i)
  if(remote)requireCurrent(remote[1]===(location.countryCode==='IN'?'India':'US'),'native remote country conflicts with structured geography')
  countries.add(location.countryCode);names.push(norm(location.name))
 }
 requireCurrent(countries.size===1,'mixed native country inventory requires review')
 return {code:[...countries][0],label:names.join(', '),locations:row.jobLocations,evidence:{kind:'native-country-code-name-and-visible-role-location',locations:row.jobLocations}}
}

function nativeDetail(html,id,expectedTitle){
 const doc=detailNavigation(html),descriptions=doc.nodes(n=>doc.hasClass(n,'job-description-container'))
 const allHeadings=doc.nodes(n=>n.tag==='h1')
 const closed=descriptions.length===0&&allHeadings.length===0
  &&doc.nodes(n=>n.tag==='p'&&doc.text(n)==='The Job posting is not available anymore').length===1
 if(closed)return {closed:true}
 requireCurrent(descriptions.length===1,'active full criteria container missing or ambiguous')
 const container=descriptions[0],inside=new Set(doc.nodes(()=>true,container)),titles=allHeadings.filter(n=>!inside.has(n))
 const identities=doc.nodes(n=>Object.hasOwn(n.attrs,'selectedjobid'))
 requireCurrent(titles.length===1&&doc.text(titles[0])===norm(expectedTitle)&&identities.length>0&&identities.every(n=>n.attrs.selectedjobid===id),'active detail title/requisition identity differs from its declared role')
 const labels=doc.nodes(n=>n.tag==='span'&&doc.hasClass(n,'kch-btn-label-color')).map(n=>doc.text(n)).filter(Boolean)
 requireCurrent(labels.length===2,'native role location/employment labels missing or ambiguous')
 return {closed:false,doc,container,title:doc.text(titles[0]),location:labels[0],employmentType:labels[1],description:doc.text(container)}
}

function corporateOnlyGeography(card,detail){
 const corporate=card.location==='US'?'US':card.location==='India'?'IN':null
 const explicit=/\bIndia\b/.test(detail.location)?'IN':/\b(?:US|United States)\b/.test(detail.location)?'US':null
 requireCurrent(!corporate||!explicit||corporate===explicit,'corporate-only role country conflicts with its native location')
 const code=explicit||corporate
 requireCurrent(code,'corporate-only native role country is unknown')
 return {code,label:detail.location,evidence:{kind:'current-role-owned-corporate-country-and-native-detail',corporateLocation:card.location,nativeLocation:detail.location}}
}

function completeCriteria(detail,row){
 const {doc,container}=detail,description=norm(detail.description)
 requireCurrent(description.length>=300,'full native required criteria are too short')
 if(row){
  requireCurrent(typeof row.description==='string'&&!/<(?:style|link)\b/i.test(row.description)
   &&norm(extractActiveDescription(row.description))===description,'full native criteria disagree with current inventory')
 }
 const blockTags=new Set(['p','li','div','h1','h2','h3','h4','h5','h6'])
 const hasBlock=node=>(node.children||[]).some(child=>typeof child!=='string'&&!child.inert&&(blockTags.has(child.tag)||hasBlock(child)))
 const blocks=doc.nodes(n=>blockTags.has(n.tag)&&!hasBlock(n),container).map(n=>doc.text(n)).filter(Boolean)
 const index=blocks.findIndex(text=>/^(?:Requirements for the Role|Qualifications|Skills and Qualifications)\s*:?$/i.test(text))
 requireCurrent(index>=0,'full required criteria section missing')
 const after=blocks.slice(index+1),end=after.findIndex(text=>/^(?:Preferred|Why Join Us|Why work with us)\s*:?$/i.test(text)),criteria=end<0?after:after.slice(0,end)
 requireCurrent(criteria.length>=2&&criteria.join(' ').length>=100,'full required criteria content incomplete')
 return description
}

function toJob(detail,row,card,geo,id,now){
 const jobDescription=completeCriteria(detail,row)
 let postingDate=null
 if(row?.publishedOn!=null){
  requireCurrent(typeof row.publishedOn==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(row.publishedOn)&&Number.isFinite(Date.parse(row.publishedOn))&&Date.parse(row.publishedOn)<=now.getTime(),'native posting date invalid')
  postingDate=new Date(row.publishedOn).toISOString()
 }
 const locations=geo.locations?.map(location=>location.name)||[detail.location],primary=locations[0]
 const city=/^Remote\b/i.test(primary)?null:geo.locations?.[0]?.city||null
 return {source:'attentiveai',company:'Attentive.ai',title:detail.title,jobId:id,requisitionId:row?.jobNumber||id,
  country:'India',countryCode:'IN',location:detail.location,locations,city,remoteStatus:locations.some(location=>/^Remote\b/i.test(location))?'Remote':'On-site',
  sourceUrl:roleURL(id),jobUrl:roleURL(id),applyUrl:roleURL(id),link:roleURL(id),companyCareerPage:PUBLISHER,
  department:row?.departmentName||null,employmentType:detail.employmentType,jobDescription,description:jobDescription,
  requiredSkills:Array.isArray(row?.skillNames)?row.skillNames:[],experienceRequired:row?.experience||null,postingDate,closingDate:null,
  sourceCountryEvidence:geo.evidence,sourceEmployerVerified:true,sourceDetailComplete:true,sourceDescriptionComplete:true,
  sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:new Date().toISOString()}
}

export async function runCurrentAttentive({fetchImpl=globalThis.fetch,signal,now=new Date(),maxDetails,maxJobs,maxRequests,sourceTimeoutMs}={}){
 requireCurrent(now instanceof Date&&Number.isFinite(now.getTime()),'invalid current time')
 const detailLimit=bound(maxDetails,80,120),requestLimit=bound(maxRequests,110,180),jobLimit=maxJobs==null?null:bound(maxJobs,80,120)
 const deadline=AbortSignal.timeout(bound(sourceTimeoutMs,90000,120000)),combined=signal?AbortSignal.any([signal,deadline]):deadline
 const receipts=[],heldRecords=[],unavailableNativeJobIds=[],corporateOnlyNativeJobIds=[],unknownCountryRecordIds=[],jobs=[],details=new Map()
 let requests=0,detailsRead=0,indiaRecords=0,foreignRecords=0
 combined.throwIfAborted()
 async function read(url){
  combined.throwIfAborted();requireCurrent(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{'User-Agent':'JobverifyScraper/1.0',Accept:'text/html,application/json,application/javascript'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status!==200){
   const error=buildHttpError(response,url)
   if(response.status===403||response.status===429)error.abortRetries=true
   await response.body?.cancel().catch(()=>{})
   throw error
  }
  requireCurrent(!response.url||response.url===url,'native HTTP redirect identity changed')
  const body=await response.text();combined.throwIfAborted();requireCurrent(Buffer.byteLength(body)<=6*1024*1024,'native response body bound reached')
  receipts.push({url,status:200,bodyBytes:Buffer.byteLength(body),bodySHA256:sha(body)});return body
 }
 async function readDetail(id){
  if(!details.has(id)){requireCurrent(detailsRead<detailLimit,'native detail bound reached');details.set(id,await read(roleURL(id)));detailsRead++}
  return details.get(id)
 }
 const cards=corporateCards(await read(PUBLISHER)),first=cards[0]
 detailNavigation(await readDetail(first.id))
 requireCurrent(sha(await read(APP))===APP_SHA,'unreviewed native all-jobs client contract')
 const portalURL=portalDocument(await read(ROOT)),portal=await read(portalURL);portalConfiguration(portal)
 requireCurrent(sha(await read(RENDERER))===RENDERER_SHA,'unreviewed full-inventory renderer contract')
 const identity=JSON.parse(await read(ROOT+'api/organization/default/careerportalinfo'))
 requireCurrent(identity?.name==='Attentive.ai'&&identity.shortName==='Attentive.ai'&&identity.careersPortalDomain==='attentiveos.keka.com','native employer identity is unqualified')
 const group=JSON.parse(await read(ROOT+'api/embedjobs/grouplinkstatus/'+IDENTIFIER))
 requireCurrent(group?.isGroupLinked===false,'grouped employer inventory is unqualified')
 const rows=nativeInventory(await read(ACTIVE)),byId=new Map(rows.map(row=>[String(row.id),row])),byCard=new Map(cards.map(card=>[card.id,card]))
 let publicActiveRecords=rows.length
 for(const id of new Set([...byCard.keys(),...byId.keys()])){
  const row=byId.get(id),card=byCard.get(id);let geo
  if(row){
   try{geo=nativeGeography(row);if(geo.code==='IN')indiaRecords++;else foreignRecords++}
   catch(error){unknownCountryRecordIds.push(id);heldRecords.push({id,reason:error.message});continue}
  }
  try{
   const detail=nativeDetail(await readDetail(id),id,row?.title||card.title)
   if(detail.closed){unavailableNativeJobIds.push(id);requireCurrent(!row,'active inventory row conflicts with withdrawn native detail');continue}
   if(!row){
    publicActiveRecords++;corporateOnlyNativeJobIds.push(id)
    try{geo=corporateOnlyGeography(card,detail)}catch(error){unknownCountryRecordIds.push(id);throw error}
    if(geo.code==='IN')indiaRecords++;else foreignRecords++
   }else requireCurrent(detail.location===geo.label,'visible native role location disagrees with country inventory')
   const corporateCountry=card?.location==='India'?'IN':card?.location==='US'?'US':null
   requireCurrent(!corporateCountry||corporateCountry===geo.code,'corporate/native role country conflict')
   if(geo.code==='IN')jobs.push(toJob(detail,row,card,geo,id,now))
  }catch(error){if(combined.aborted||error.abortRetries)throw error;heldRecords.push({id,reason:error.message})}
 }
 const closing=nativeInventory(await read(ACTIVE))
 requireCurrent(signature(rows)===signature(closing),'closing native inventory changed')
 requireCurrent(signature(cards)===signature(corporateCards(await read(PUBLISHER))),'closing corporate role declarations changed')
 requireCurrent(portalDocument(await read(ROOT))===portalURL,'closing native portal document changed')
 const finalPortal=await read(portalURL);portalConfiguration(finalPortal)
 requireCurrent(portal===finalPortal,'closing native portal configuration changed')
 if(jobLimit&&jobs.length>jobLimit){for(const job of jobs.splice(jobLimit))heldRecords.push({id:job.jobId,reason:'source-result-bound-reached'})}
 const complete=heldRecords.length===0&&unknownCountryRecordIds.length===0&&jobs.length===indiaRecords
 for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
 const audit={source:'attentiveai',scope:'current-corporate-declared-roles-and-delegated-full-native-board',nativeInventoryCount:rows.length,observedListingCount:cards.length,
  publicActiveRecords,indiaRecords:unknownCountryRecordIds.length?null:indiaRecords,knownIndiaRecords:indiaRecords,foreignRecords,detailsRead,
  unavailableNativeJobIds,corporateOnlyNativeJobIds,unknownCountryRecordIds,heldRecords,returnedJobs:jobs.length,observedInventoryComplete:true,
  qualifiedInventoryComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,publicRoleLinksVerified:complete,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),
  surface:PUBLISHER,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:requests,
  reportedTotal:complete&&!jobs.length?0:publicActiveRecords,indiaFacetCount:audit.indiaRecords,verifiedAt:new Date().toISOString(),
  reason:'current-declared-Keka-board-and-corporate-role-reconciliation; '+(complete?'complete-public-India-inventory':'native-records-held')})
}
