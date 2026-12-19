import {createHash} from 'node:crypto'
import {activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const HOME='https://amicorp.com/',CAREERS=HOME+'ami-news/careers/',SOURCE='amicorp'
const norm=v=>String(v??'').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim()
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const need=(ok,reason)=>{if(!ok)throw Object.assign(Error('Amicorp current collection: '+reason),{failureKind:'coverage_gap',abortRetries:true})}
const signature=rows=>[...rows].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
const display=new Intl.DisplayNames(['en'],{type:'region'}),countries=new Map()
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){
 const code=String.fromCharCode(a,b),name=display.of(code)
 if(name&&name!==code&&!['ZZ','EU','UN','XA','XB','QO'].includes(code)){countries.set(code.toLowerCase(),name);countries.set(name.toLowerCase(),name)}
}
countries.set('uk','United Kingdom');countries.set('uae','United Arab Emirates');countries.set('hong kong sar','Hong Kong SAR China');countries.set('hong kong','Hong Kong SAR China')
const cardCountry=card=>{
 const advertised=norm(card.subtitle).match(/^(?:JD\d*\s*-\s*)?(.+?)\s*-\s*(\d{1,2}\s+[a-z]{3}\s+\d{4})$/i)
 const place=advertised?.[1],parts=place?.match(/^(.*?)\s*\(([^)]+)\)$/)??place?.match(/^(.*),\s*([^,]+)$/)
 return parts?countries.get(norm(parts[2]).toLowerCase())??null:null
}

export async function collectCurrentAmicorp({initialHtml,read,signal,maxJobs,now,onAudit,wait},helpers){
 const receipts=[{url:CAREERS,sha256:createHash('sha256').update(initialHtml).digest('hex'),bytes:Buffer.byteLength(initialHtml)}]
 const readCurrent=async url=>{
  signal.throwIfAborted();need(receipts.length<120,'public request limit exceeded')
  const body=await read(url);need(typeof body==='string'&&Buffer.byteLength(body)<=4000000,'public response exceeded its bound')
  receipts.push({url,sha256:createHash('sha256').update(body).digest('hex'),bytes:Buffer.byteLength(body)})
  need(receipts.reduce((sum,r)=>sum+r.bytes,0)<=32000000,'public collection byte limit exceeded');return body
 }
 const qualifyHome=async()=>{
  const html=await readCurrent(HOME),doc=readVisibleNativeDocument(html,{strict:true})
  need(activeHead(html).titles.some(t=>/^Amicorp\b/.test(t))
   &&doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===HOME).length===1
   &&doc.nodes(n=>n.tag==='a'&&n.attrs.href===CAREERS&&/^Careers\b/.test(doc.text(n))).length>0,'current homepage employer/careers handoff changed')
 }
 const cards=html=>{
  const doc=readVisibleNativeDocument(html,{strict:true}),raw=helpers.extractCareerListings(html,{preserveDuplicates:true})
  need(raw.length===doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'gem-infotext-wrap')).length,'unqualified or ambiguous current native cards')
  need(raw.length>0&&raw.length<=500,'current native cards unavailable or exceed bound')
  return raw
 }
 let cmsURL=null
 const inventory=async html=>{
  const doc=readVisibleNativeDocument(html,{strict:true}),head=activeHead(html)
  need(head.titles.includes('Careers - Amicorp')&&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Amicorp')
   &&doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===CAREERS).length===1,'current active employer careers identity changed')
  const declared=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='alternate'&&n.attrs.type==='application/json'&&n.attrs.title==='JSON')
  need(declared.length===1&&/^https:\/\/amicorp\.com\/wp-json\/wp\/v2\/pages\/[1-9]\d*$/.test(declared[0].attrs.href),'current declared public CMS identity changed')
  const url=declared[0].attrs.href
  need(cmsURL===null||cmsURL===url,'public CMS declaration changed during collection');cmsURL=url
  let model
  try{model=JSON.parse(await readCurrent(url))}catch(error){signal.throwIfAborted();throw error}
  need(model?.id===Number(url.split('/').at(-1))&&model.link===CAREERS&&model.status==='publish'&&model.type==='page'
   &&model.title?.rendered==='Careers'&&model.content?.protected===false&&typeof model.content.rendered==='string'
   &&model._links?.self?.length===1&&model._links.self[0].href===url,'public CMS employer page publication changed')
  const visible=cards(html),published=cards(model.content.rendered)
  need(equal(signature(visible),signature(published)),'current public CMS and visible cards disagree')
  return visible
 }
 await qualifyHome();const opening=await inventory(initialHtml)
 const grouped=new Map()
 for(const row of opening){const rows=grouped.get(row.sourceUrl)??[];rows.push(row);grouped.set(row.sourceUrl,rows)}
 const duplicateCardConflicts=[...grouped].filter(([,rows])=>new Set(rows.map(r=>JSON.stringify(r))).size>1).map(([sourceUrl,rows])=>({sourceUrl,cards:rows}))
 const unique=[...grouped.values()].map(rows=>rows[0]),unknownCountry=unique.filter(row=>!cardCountry(row))
 const india=unique.filter(row=>cardCountry(row)==='India')
 const selected=Number.isSafeInteger(maxJobs)&&maxJobs>0?india.slice(0,maxJobs):india,limited=selected.length<india.length
 const failures=[],failureEvents=[],firstJobs=new Map(),lastJobs=new Map(),bad=new Set(duplicateCardConflicts.map(r=>r.sourceUrl))
 const recordFailure=(row,phase,failure)=>{
  bad.add(row.sourceUrl);const event={stage:'native-detail',phase,sourceUrl:row.sourceUrl,...failure};failureEvents.push(event)
  const prior=failures.find(f=>f.sourceUrl===row.sourceUrl)
  if(prior){if(!prior.phases.includes(phase))prior.phases.push(phase)}else failures.push({...event,phases:[phase]})
 }
 const observe=async(rows,phase)=>{
  for(const listing of rows){
   signal.throwIfAborted()
   // Transport failures propagate and stop acquisition. Parser failures retain
   // the affected record while other advertised roles can still be collected.
   const html=await readCurrent(listing.sourceUrl)
   try{
    const job=helpers.extractJobDetail({listing,html})
    ;(phase==='opening'?firstJobs:lastJobs).set(listing.sourceUrl,job)
    if(job.sourceDetailComplete!==true)recordFailure(listing,phase,{nativeJobId:job.jobId,failureKind:job.sourceDetailFailureKind??'native-detail-unqualified',identityEvidence:job.rawNativeRoleEvidence})
    if(phase==='closing'&&firstJobs.has(listing.sourceUrl)&&!equal(firstJobs.get(listing.sourceUrl),job))
     recordFailure(listing,phase,{nativeJobId:job.jobId,failureKind:'native-closing-detail-changed'})
   }catch(error){
    signal.throwIfAborted()
    recordFailure(listing,phase,{nativeJobId:error.nativeJobId??null,
     failureKind:error.code==='AMICORP_NATIVE_PUBLICATION_DATE_CONFLICT'?'native-publication-date-conflict':'native-detail-unqualified',
     message:error.message,...(error.listingDate?{listingDate:error.listingDate,detailDate:error.detailDate}:{})})
   }
  }
 }
 await observe(selected,'opening');await qualifyHome()
 const beforeClosing=await inventory(await readCurrent(CAREERS)),beforeByURL=new Map(beforeClosing.map(row=>[row.sourceUrl,row]))
 const closingSelected=selected.filter(row=>{
  const same=equal(row,beforeByURL.get(row.sourceUrl))
  if(!same)recordFailure(row,'closing',{failureKind:'native-closing-role-removed-or-changed'})
  return same
 })
 await observe(closingSelected,'closing')
 const closing=await inventory(await readCurrent(CAREERS)),finalByURL=new Map(closing.map(row=>[row.sourceUrl,row]))
 const closingInventoryMatches=equal(signature(opening),signature(beforeClosing))&&equal(signature(opening),signature(closing))
 let jobs=selected.flatMap(row=>{
  const job=lastJobs.get(row.sourceUrl),member=equal(row,finalByURL.get(row.sourceUrl))
  if(!member)recordFailure(row,'final',{failureKind:'native-final-role-removed-or-changed'})
  return job&&member&&firstJobs.has(row.sourceUrl)&&!bad.has(row.sourceUrl)?[job]:[]
 })
 const complete=closingInventoryMatches&&!limited&&!failures.length&&!unknownCountry.length&&!duplicateCardConflicts.length&&jobs.length===india.length
 const stamp=now(),evidence={status:complete?'complete-inventory':'coverage-gap',surface:CAREERS,firstParty:true,listingComplete:complete,
  lifecycleCleanupAllowed:complete,pagesFetched:receipts.length,reportedTotal:complete?unique.length:null,indiaFacetCount:complete?jobs.length:null,
  verifiedAt:stamp,reason:'Current employer-declared public CMS content reconciled with all visible native cards, opening and closing full India role details, and final card membership; unresolved native identity/date/country or duplicate-card conflicts retain a hold.'}
 const audit={source:SOURCE,publication:'current-corporate-declared-public-WordPress-page',cmsURL,observedNativeCardCount:opening.length,uniqueNativeCardCount:unique.length,
  observedIndiaCardCount:india.length,candidateDetails:selected.length,extractedDetailJobs:jobs.length,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,
  sourceCompanyWideScopeComplete:false,closingInventoryMatches,listingPaginationComplete:closingInventoryMatches&&!limited,finalInventoryReadAfterDetails:true,limited,unknownCountry,duplicateCardConflicts,
  opening,beforeClosing,closing,observedDetails:[...lastJobs.values()],jobs:jobs.map(j=>({id:j.jobId})),exclusions:[],failures,failureEvents,responses:receipts,inventoryEvidence:evidence,productionWrites:false}
 jobs=jobs.map(job=>({...job,source:SOURCE,link:job.applyUrl,scrapedAt:stamp,sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete}))
 if(jobs.length)jobs[0].nativeCollectionEvidence=audit
 attachInventoryEvidence(jobs,evidence)
 if(!complete)attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:opening.length,observedVacancyCount:opening.length,sourceScopeComplete:false})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 if(onAudit)await wait(onAudit(audit));signal.throwIfAborted();return jobs
}
