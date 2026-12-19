import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,activeRecruitmentNavigationDeclarations} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeCountryName,nativeLocationCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {readNativeStatusTextBlocks} from '../../scraper-support/utils/sourceAvailability.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {publicationPage,publicationRole,currentPublicationProtocol as protocol} from './currentPublished20261119.js'

const C=protocol.config,origin=new URL(C.board).origin
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Providence current inventory: '+message),{abortRetries:true})}
const one=(values,label)=>{need(values.length===1,'unique '+label+' unavailable');return values[0]}
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const corporatePaths=new Set(['/','/experienced-professionals/','/early-careers/','/thrive/','/join-us/','/careers.html','/equal-opportunity-policy/'])
const isDisabled=n=>Object.hasOwn(n.attrs,'disabled')||n.attrs['aria-disabled']==='true'
const rawFrames=node=>[...(node.activeFrame?[node.attrs]:[]),...(node.children??[]).filter(child=>typeof child==='object').flatMap(rawFrames)]

function knownNavigation(url){
 if(url.protocol!=='https:'||url.username||url.password||url.port)return false
 if(['www.providence.in','providence.in'].includes(url.hostname)&&corporatePaths.has(url.pathname)&&!url.search)return true
 return url.origin===origin&&(url.pathname==='/'||url.pathname==='/search/'||/^\/job\/[^/]+\/\d+\/$/.test(url.pathname)||/^\/talentcommunity\/apply\/\d+\/$/.test(url.pathname))
}

function criteriaReferences(d){
 const references=new Map()
 const walk=parent=>{
  for(let index=0;index<(parent.children??[]).length;index++){
   const child=parent.children[index]
   if(typeof child!=='object')continue
   if(child.tag==='a'&&child.attrs.href&&Object.keys(child.attrs).every(key=>key==='href')){
    let target;try{target=new URL(child.attrs.href)}catch{target=null}
    if(target?.protocol==='https:'&&!target.username&&!target.password&&child.attrs.href.endsWith(')')&&d.text(child)===child.attrs.href){
     const hostname=target.hostname.replace(/^www\./,''),marker='[\\['+hostname+'\\]]('
     const prefix=parent.children.slice(0,index).map(node=>typeof node==='string'?node:d.text(node)).join('')
     if(prefix.trimEnd().endsWith(marker))references.set(child,{kind:'source-authored-inline-criteria-citation',href:child.attrs.href,text:d.text(child),marker,context:d.text(parent)})
    }
   }
   walk(child)
  }
 }
 for(const description of d.nodes(n=>n.attrs.itemprop==='description'))walk(description)
 return references
}

function scope(html,url,{listing=false,roleURLs=new Set()}={}){
 const d=readNativeDocument(html),root=one(d.nodes(n=>n.tag==='root'),'native document root')
 need(rawFrames(root).length===0,'additional active iframe inventory declaration is unreviewed')
 need(activeRecruitmentNavigationDeclarations(html).length===0,'additional active recruitment navigation is unreviewed')
 const navigation=[],references=criteriaReferences(d)
 for(const anchor of d.nodes(n=>n.tag==='a'&&n.attrs.href&&!isDisabled(n))){
  if(references.has(anchor))continue
  const target=new URL(anchor.attrs.href,url),text=d.text(anchor)
  const declaredPath=anchor.attrs.href.startsWith('#')?'':target.pathname
  if(!/career|recruit|vacan|openings?|positions?|\bjobs?\b|opportunit/i.test(declaredPath+' '+text))continue
  need(!Object.keys(anchor.attrs).some(k=>/^on/i.test(k))&&knownNavigation(target),'additional active recruitment handoff is unreviewed: '+target.href)
  if(target.origin===origin&&/^\/job\//.test(target.pathname))need(roleURLs.has(target.origin+target.pathname),'additional uncounted native role link: '+target.href)
  if(target.origin===origin&&/^\/talentcommunity\/apply\//.test(target.pathname)){
   const id=/^\/talentcommunity\/apply\/(\d+)\/$/.exec(target.pathname)?.[1]
   need(id&&[...roleURLs].some(href=>new URL(href).pathname.endsWith('/'+id+'/')),'additional uncounted native application role: '+target.href)
  }
  navigation.push({href:target.href,text})
 }
 let search=null
 if(listing){
  const forms=d.nodes(n=>n.tag==='form'&&['keywordsearch','searchfilter'].includes(n.attrs.name))
  need(forms.length===2,'native unfiltered search forms unavailable')
  search=forms.map(form=>{
   const target=new URL(form.attrs.action,url)
   need(target.origin===origin&&target.pathname==='/search/'&&!target.search&&form.attrs.method==='get','native search form route changed')
   const fields=d.nodes(n=>['input','select','textarea'].includes(n.tag)&&n.attrs.name,form).map(n=>({name:n.attrs.name,value:n.attrs.value??'',tag:n.tag}))
   const expected=form.attrs.name==='keywordsearch'?['createNewAlert','q']:['q','q2','alertId']
   need(fields.length===expected.length&&expected.every(name=>fields.filter(f=>f.name===name).length===1),'native search filter fields changed')
   need(fields.every(f=>f.tag==='input'&&(f.name==='createNewAlert'?f.value==='false':f.value==='')),'native search inventory is filtered')
   return {name:form.attrs.name,action:target.href,fields}
  })
  need(navigation.some(link=>link.href===C.board&&link.text==='View All Jobs'),'native View All Jobs declaration unavailable')
 }
 return {navigation,search,authoredCriteriaReferences:[...references.values()]}
}

export function readRoleCountry(html,row){
 protocol.account(html)
 const d=readNativeDocument(html),owner=one(d.nodes(n=>/^https?:\/\/schema\.org\/JobPosting$/.test(n.attrs.itemtype??'')),'own JobPosting')
 need(one(d.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'own canonical').attrs.href===row.url,'native role canonical identity differs')
 need(d.text(one(d.nodes(n=>n.attrs.itemprop==='title',owner),'own title'))===row.title,'native role title differs')
 const employer=one(d.nodes(n=>n.attrs.itemprop==='hiringOrganization',owner),'own employer')
 need((employer.attrs.content??d.text(employer))==='Providence','native employer differs')
 const addresses=d.nodes(n=>n.attrs.itemprop==='jobLocation',owner).map(place=>{
  need(/^https?:\/\/schema\.org\/Place$/.test(place.attrs.itemtype??''),'native workplace is not typed')
  const address=one(d.nodes(n=>n.attrs.itemprop==='address',place),'own PostalAddress')
  need(/^https?:\/\/schema\.org\/PostalAddress$/.test(address.attrs.itemtype??''),'native address is not typed')
  const field=name=>one(d.nodes(n=>n.tag==='meta'&&n.attrs.itemprop===name,address),'own '+name).attrs.content
  const rawCountry=field('addressCountry'),country=nativeCountryName(rawCountry),city=field('addressLocality')
  need(country&&city,'native country is unknown or workplace missing')
  need(row.alternatives.some(a=>a.parts[0]===city),'native listing/detail city differs')
  return {rawCountry,country,city,region:d.nodes(n=>n.tag==='meta'&&n.attrs.itemprop==='addressRegion',address)[0]?.attrs.content??null,originalTree:structuredClone(place)}
 })
 need(addresses.length>0,'native own country unavailable')
 const country=one([...new Set(addresses.map(a=>a.country))],'native workplace country')
 need(!row.countryConflict&&row.alternatives.every(a=>!a.country||a.country===country),'native listing/detail country conflict')
 for(const [name,value]of Object.entries(row.originalTree.attrs))if(['data-country','data-country-code'].includes(name))need(nativeCountryName(value)===country,'native row country conflict')
 for(const field of d.nodes(n=>['country','countryCode','workCountry','workplaceCountry','addressCountry'].includes(n.attrs.itemprop),owner))need(nativeCountryName(field.attrs.content??d.text(field))===country,'native role country field conflict')
 for(const block of readNativeStatusTextBlocks(owner)){
  const explicit=/^(?:(?:job|work|workplace)\s+)?country\s*:\s*(.+)$/i.exec(norm(block))
  if(explicit)need(nativeCountryName(explicit[1])===country,'native authored country conflict')
  const location=/^(?:(?:job|work)\s+)?(?:location|workplace)\s*[:-]\s*(.+)$/i.exec(norm(block))
  if(location){const declared=nativeLocationCountryName(location[1]);need(!declared||declared===country,'native authored workplace country conflict')}
 }
 return {id:row.id,title:row.title,url:row.url,country,addresses,employer:'Providence',sourceNativeCountry:addresses.map(a=>a.rawCountry),evidenceKind:'own-JobPosting-typed-PostalAddress',originalOwnerTree:structuredClone(owner)}
}

export async function runCompleteCurrentInventory(options={}){
 options.signal?.throwIfAborted()
 need(!options.fetchText&&!options.fetchJson,'original HTTP response metadata is required')
 const allowed=new Set([C.corporate,C.extraCorporate,C.board]),io=protocol.reader(options,allowed)
 const clock=typeof options.now==='function'?options.now:()=>options.now??new Date().toISOString()
 const startedAt=clock(),opening=[],closing=[],pages=[],held=[],excludedForeign=[],jobs=[],details=[],unavailable=[]
 const check=()=>{options.signal?.throwIfAborted();io.signal.throwIfAborted()}
 const read=async url=>{
  check();allowed.add(url);const packet=await io.read(url)
  if(packet.headers['cf-mitigated']==='challenge'||/<title[^>]*>\s*(?:Just a moment|Access denied|Robot Check|Verify you are human)/i.test(packet.text)){
   io.denied.add(new URL(url).origin);throw Object.assign(Error('Native challenge response; origin stopped'),{nativeUnavailable:true,status:packet.status})
  }
  return packet
 }
 async function publisher(){
  const corporate=await read(C.corporate),extra=protocol.needsExtraCorporate(corporate.text)?await read(C.extraCorporate):null
  return {...protocol.publisher(corporate.text,extra?.text??null),corporateScope:scope(corporate.text,C.corporate),careersScope:extra?scope(extra.text,C.extraCorporate):null}
 }
 let publisherOpening,publisherClosing,listingClosingComplete=false,total=null
 try{
  publisherOpening=await publisher()
  let url=C.board
  const ids=new Set(),pageURLs=new Set()
  for(let n=0;url&&n<40;n++){
   need(!pageURLs.has(url),'duplicate native listing page');pageURLs.add(url)
   const packet=await read(url),offset=Number(new URL(url).searchParams.get('startrow')??0),page=publicationPage(packet.text,url,{offset}),nativeScope=scope(packet.text,url,{listing:true,roleURLs:new Set(page.rows.map(row=>row.url))})
   need(total===null||total===page.total,'native listing total changed');total=page.total
   need(offset===opening.length,'native listing offset gap')
   for(const row of page.rows){need(!ids.has(row.id),'duplicate native role identity');ids.add(row.id);opening.push(row)}
   pages.push({url,offset,page,nativeScope,observedAt:packet.startedAt})
   url=page.nextUrls[0]??null
  }
  const listingComplete=!url&&opening.length===total
  need(listingComplete,'native listing pagination is incomplete')
  // One full original own-role read per advertised row, followed by the complete
  // closing listing. No paired-detail observation is asserted by this contract.
  for(const row of opening){
   check()
   if(io.denied.has(origin)){held.push({id:row.id,stage:'detail',reason:'not read after native origin denial'});continue}
   try{
    const packet=await read(row.url),country=readRoleCountry(packet.text,row)
    const ownScope=scope(packet.text,row.url,{roleURLs:new Set(opening.map(record=>record.url))})
    details.push({id:row.id,observedAt:packet.startedAt,sha256:packet.sha256,countryModel:country})
    if(country.country!=='India'){excludedForeign.push(country);continue}
    const job=publicationRole(packet.text,row,{observedAt:clock()})
    need(job.sourceDescription&&job.sourceRawDescriptionHtml,'native full criteria missing')
    need(!job.sourceHiddenCriteriaUnreviewed,'native hidden criteria are unreviewed')
    Object.assign(job,{sourceDetailComplete:true,sourceDetailStatus:'complete',sourceDetailFailureKind:null,sourcePublicationDateComplete:Boolean(job.postingDate),sourceNativeCountry:country.addresses.length===1?country.addresses[0].rawCountry:country.addresses.map(a=>a.rawCountry),sourceCountryEvidence:{kind:country.evidenceKind,addresses:country.addresses,country:country.country,cityNormalizationUsed:false},sourceAuthoredCriteriaReferences:ownScope.authoredCriteriaReferences,sourceDetailObservedAt:packet.startedAt,sourceDetailObservationCount:1,sourceNativeRoleModels:[{phase:'observed',observedAt:packet.startedAt,originalModel:job.sourceNativeObservedRole}],sourceClosingQualified:false,sourcePublicationClosingQualified:false,publicationClosingQualified:false,detailClosingQualified:false,sourceDetailClosingQualified:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,scrapedAt:clock()})
    jobs.push(job)
   }catch(error){check();held.push({id:row.id,stage:'detail',reason:error.message,status:error.status??null})}
  }
  if(io.denied.has(origin))unavailable.push({stage:'closing-listing',reason:'not read after native origin denial'})
  else{
   for(const original of pages){
    try{
     const packet=await read(original.url),page=publicationPage(packet.text,original.url,{offset:original.offset}),nativeScope=scope(packet.text,original.url,{listing:true,roleURLs:new Set(page.rows.map(row=>row.url))})
     need(same(page,original.page)&&same(nativeScope,original.nativeScope),'closing native listing inventory changed')
     closing.push(...page.rows)
    }catch(error){check();if(!error.nativeUnavailable)throw error;unavailable.push({stage:'closing-listing',reason:error.message,status:error.status??null});break}
   }
   listingClosingComplete=closing.length===opening.length
  }
  publisherClosing=await publisher()
  need(same(publisherOpening,publisherClosing),'closing corporate recruitment handoff changed')
  for(let i=jobs.length-1;i>=0;i--){
   const job=jobs[i]
   try{protocol.rowConstraints(job.sourceNativeRecord,clock());protocol.constraints([{key:'datePosted',value:job.postingDate},...(job.sourceNativeDates.recognizedExpiryFields??[]).map(field=>({key:'validThrough',value:field.raw}))].filter(p=>p.value!=null),[],clock())}
   catch(error){held.push({id:job.jobId,stage:'final-availability',reason:error.message});jobs.splice(i,1)}
  }
  const sliced=Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0&&options.maxJobs<jobs.length
  const result=sliced?jobs.slice(0,options.maxJobs):jobs
  const complete=listingComplete&&listingClosingComplete&&held.length===0&&unavailable.length===0&&jobs.length+excludedForeign.length===total&&!sliced
  const completedAt=clock()
  for(const job of result)Object.assign(job,{sourceClosingQualified:listingClosingComplete,sourcePublicationClosingQualified:listingClosingComplete,publicationClosingQualified:listingClosingComplete,sourceScopeComplete:complete,sourceListingComplete:complete,lifecycleCleanupAllowed:complete,sourceInventoryObservationInterval:{startedAt,completedAt},sourceDetailStability:'one-original-detail-observation; whole-listing-and-publisher-closed-after-details'})
  const audit={source:C.source,publicInventoryComplete:complete,configuredScope:'current employer-declared careers.providence.in public inventory; explicit India workplaces',publisherOpening,publisherClosing,nativeOpeningInventory:opening,nativeClosingInventory:closing,nativeRoleModels:details,held,excludedForeign,optionalEnrichmentUnavailable:unavailable,pages:pages.map(p=>({url:p.url,offset:p.offset,total:p.page.total,ids:p.page.rows.map(r=>r.id)})),originalResponses:io.receipts,listingOpeningPaginationComplete:listingComplete,listingClosingPaginationComplete:listingClosingComplete,sourceScopeComplete:complete,sourceListingComplete:complete,lifecycleCleanupAllowed:complete,nativeReportedTotal:total,nativeIndiaCount:jobs.length,nativeForeignCount:excludedForeign.length,companyGlobalTotal:null,companyIndiaTotal:null,observationInterval:{startedAt,completedAt},fullDetailsReadOnce:true,pairedFullDetailStabilityVerified:false,applicationsSubmitted:false,applicationExecutionVerified:false,truncatedByMaxJobs:sliced}
  if(!complete)attachSourceObservationEvidence(result,{source:C.source,recordKind:'vacancy-rows',observedRecordCount:opening.length,observedVacancyCount:opening.length,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
  Object.defineProperty(result,'nativeCollectionEvidence',{value:audit,configurable:true})
  if(options.onAudit){let listener;try{await Promise.race([Promise.resolve().then(()=>options.onAudit(structuredClone(audit))),new Promise((_,reject)=>{listener=()=>reject(io.signal.reason);io.signal.addEventListener('abort',listener,{once:true});if(io.signal.aborted)listener()})])}finally{if(listener)io.signal.removeEventListener('abort',listener)}}
  check()
  return attachInventoryEvidence(result,{status:complete?'complete-inventory':'coverage-gap',surface:C.board,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:io.receipts.length,reportedTotal:listingComplete?total:null,indiaFacetCount:complete?jobs.length:null,verifiedAt:completedAt,reason:complete?'complete-current-native-public-inventory; all-own-details-once; explicit-country; full-listing-and-publisher-closing':'current-native-public-inventory-has-concrete-detail-country-closing-or-truncation-holds'})
 }finally{io.close()}
}
