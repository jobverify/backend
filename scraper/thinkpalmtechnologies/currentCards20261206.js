import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {authoredNativeLines} from '../../scraper-support/native-sources/firstPartyNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const PAGE='https://thinkpalm.com/company/careers/',ORIGIN='https://thinkpalm.com'
const need=(ok,message)=>{if(!ok)throw Error('ThinkPalm current native cards: '+message)}
const one=(nodes,label)=>{need(nodes.length===1,'one active '+label+' required');return nodes[0]}
const sha=html=>createHash('sha256').update(html).digest('hex')
const titleKey=text=>text.replace(/[–—]/g,'-').replace(/\s+/g,' ').trim()
const canonical=(doc,url)=>need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'canonical').attrs.href===url,'native canonical changed')

export function readCurrentThinkPalmCards(html){
 const doc=readNativeDocument(html);canonical(doc,PAGE)
 need(activeHead(html).titles[0]==='ThinkPalm Careers | Job Openings | Work Culture and Values','listing title changed')
 const all=one(doc.nodes(n=>n.attrs.id==='pills-all'&&n.attrs.role==='tabpanel'),'all-location listing tab')
 need(doc.hasClass(all,'active'),'all-location listing tab is not active')
 const cards=doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'job_wrapper'),all),ids=new Set()
 need(cards.length>0&&cards.length<=60,'native listing count missing or over bound')
 return cards.map(card=>{
  const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href,card),name=one(links.filter(n=>doc.text(n)!=='Apply'),'native role link')
  need(links.length===2&&links.every(n=>n.attrs.href===name.attrs.href),'native role/application identity changed')
  const sourceUrl=new URL(name.attrs.href,PAGE)
  need(sourceUrl.origin===ORIGIN&&/^\/jobs\/[a-z0-9-]+\/$/.test(sourceUrl.pathname)&&!sourceUrl.search&&!sourceUrl.hash,'native detail route changed')
  const location=doc.text(one((card.children??[]).filter(n=>typeof n==='object'&&n.tag==='span'&&!doc.nodes(a=>a.tag==='a',n).length),'native location'))
  const id=sourceUrl.pathname.split('/').filter(Boolean).at(-1);need(location&&!ids.has(id),'missing location or duplicate native identity');ids.add(id)
  return {id,title:doc.text(name),location,sourceUrl:sourceUrl.href}
 })
}

function readDetail(html,card){
 const doc=readNativeDocument(html);canonical(doc,card.sourceUrl)
 const area=one(doc.nodes(n=>doc.hasClass(n,'sjb-detail')),'native job details')
 const title=doc.text(one(doc.nodes(n=>n.tag==='span'&&doc.hasClass(n,'job-title'),area),'native role title'))
 need(title===card.title&&titleKey(activeHead(html).titles[0].replace(/\s+-$/,''))===titleKey(title),'native title disagrees with listing')
 const location=doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-location'),area),'native job location'))
 need(location===card.location,'native job location disagrees with listing')
 const node=one(doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'job-description'),area),'complete native description')
 const description=authoredNativeLines(node).join('\n').trim()
 need(description.length>=250&&/Educational Qualification/.test(description)&&/Core Skills|Primary Skill|Core Requirements/.test(description),'complete native required criteria missing')
 const form=one(doc.nodes(n=>n.tag==='form'&&n.attrs.id==='sjb-application-form',area),'native job application form')
 const nativeId=one(doc.nodes(n=>n.tag==='input'&&n.attrs.name==='job_id',form),'native job identifier').attrs.value
 need(/^\d+$/.test(nativeId)&&doc.hasClass(form,'sjb-job-'+nativeId),'native application identity changed')
 return {...card,nativeId,description,country:/\bIndia\b/.test(location)?'India':null,
  employmentType:doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-type'),area),'native employment type')),
  nativePostingText:doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-date'),area),'native posting text')),
  postingDate:null,closingDate:null,applyUrl:card.sourceUrl}
}

export async function collectCurrentThinkPalm(opening,{fetchText,now=()=>new Date().toISOString(),maxJobs=null}={}){
 const cards=readCurrentThinkPalmCards(opening),currentDetails=[],heldRecords=[],jobs=[],receipts=[{url:PAGE,bodySHA256:sha(opening)}]
 for(const card of cards){
  const html=await fetchText(card.sourceUrl);need(typeof html==='string'&&Buffer.byteLength(html)<=4e6,'native detail body bound')
  receipts.push({url:card.sourceUrl,bodySHA256:sha(html)})
  let row;try{row=readDetail(html,card)}catch(error){heldRecords.push({id:card.id,sourceUrl:card.sourceUrl,reason:error.message});continue}
  currentDetails.push(row)
  if(!row.country){heldRecords.push({id:row.id,sourceUrl:row.sourceUrl,reason:'native job country missing'});continue}
  jobs.push({source:'thinkpalmtechnologies',company:'ThinkPalm Technologies',title:row.title,jobId:row.nativeId,requisitionId:row.nativeId,
   sourceUrl:row.sourceUrl,jobUrl:row.sourceUrl,applyUrl:row.applyUrl,link:row.applyUrl,location:row.location,country:row.country,city:null,
   jobDescription:row.description,description:row.description,employmentType:row.employmentType,postingDate:null,closingDate:null,scrapedAt:now(),
   sourceDetailComplete:true,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false})
 }
 const closing=await fetchText(PAGE)
 need(JSON.stringify(readCurrentThinkPalmCards(closing))===JSON.stringify(cards),'closing native listing changed')
 receipts.push({url:PAGE,bodySHA256:sha(closing)})
 if(Number.isInteger(maxJobs)&&maxJobs>=0&&jobs.length>maxJobs)for(const job of jobs.splice(maxJobs))heldRecords.push({id:job.jobId,sourceUrl:job.sourceUrl,reason:'caller result bound'})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:'thinkpalmtechnologies',observedNativeRecords:cards.length,fullCriteriaRecords:currentDetails.length,
  unknownCountryRecords:currentDetails.filter(row=>!row.country).length,currentDetails,heldRecords,receipts,closingObservedCardsMatched:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false}})
 return attachInventoryEvidence(jobs,{status:jobs.length?'discovery-only':'coverage-gap',surface:PAGE,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
  reportedTotal:cards.length,indiaFacetCount:null,pagesFetched:receipts.length,verifiedAt:now(),reason:'current-native-cards-and-complete-required-criteria;native-job-country-or-inventory-scope-unqualified'})
}
