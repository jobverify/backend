import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const ORIGIN='https://bytexl.ai',PAGE=ORIGIN+'/careers'
const need=(value,message)=>{if(!value)throw Error('byteXL current migration: '+message)}
const one=(rows,label)=>{need(rows.length===1,'one active '+label+' required');return rows[0]}
const hash=body=>createHash('sha256').update(body).digest('hex')
function document(html,url,title){
 const doc=readNativeDocument(html),parents=new Map()
 const visit=node=>{for(const child of node.children??[])if(typeof child!=='string'){parents.set(child,node);visit(child)}}
 visit(doc.nodes(n=>n.tag==='root')[0])
 need(activeHead(html).titles.length===1&&activeHead(html).titles[0]===title,'native page title changed')
 need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'canonical').attrs.href===url,'native canonical changed')
 return {doc,parents,main:one(doc.nodes(n=>n.tag==='main'),'main content')}
}

export function readCurrentByteXLCards(html){
 const {doc,parents,main}=document(html,PAGE,'Careers | byteXL')
 const section=one(doc.nodes(n=>n.attrs.id==='openings',main),'openings section')
 one(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Current Openings',section),'current openings heading')
 const cards=doc.nodes(n=>n.tag==='h3',section),rows=[],ids=new Set()
 need(cards.length>0&&cards.length<=100,'current role count missing or exceeds its bound')
 for(const heading of cards){
  const card=parents.get(heading),title=doc.text(heading)
  const anchor=one(doc.nodes(n=>n.tag==='a'&&n.attrs.href,card),'detail link')
  need(/^\/careers\/[a-z0-9-]+$/.test(anchor.attrs.href),'native detail route changed')
  const id=anchor.attrs.href.split('/').at(-1);need(!ids.has(id),'duplicate native role identity');ids.add(id)
  rows.push({id,title,sourceUrl:ORIGIN+anchor.attrs.href,summary:doc.nodes(n=>n.tag==='p',card).map(n=>doc.text(n)).join(' ')})
 }
 return rows
}

function detail(html,listing){
 const {doc,parents,main}=document(html,listing.sourceUrl,listing.title+' | byteXL')
 const heading=one(doc.nodes(n=>n.tag==='h1',main),'native role title')
 need(doc.text(heading)===listing.title,'native role title disagrees with listing')
 const header=parents.get(heading),metadata=one(doc.nodes(n=>n.tag==='dl',header),'role metadata')
 const fields=new Map()
 for(const label of doc.nodes(n=>n.tag==='dt',metadata)){
  const key=doc.text(label).replace(/\s*:\s*$/,'')
  need(!fields.has(key),'duplicate native metadata field')
  fields.set(key,doc.text(one(doc.nodes(n=>n.tag==='dd',parents.get(label)),'metadata value')))
 }
 const descriptionContainer=one(doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'pt-14')&&doc.hasClass(n,'pb-16'),main),'complete native description')
 const criteria=doc.nodes(n=>/^h[23]$/.test(n.tag)&&/^(?:Qualifications:|What We're Looking For|What makes you a great fit)$/.test(doc.text(n)),descriptionContainer)
 need(criteria.length===1,'native required criteria heading missing or ambiguous')
 const children=descriptionContainer.children.filter(n=>typeof n!=='string'),start=children.indexOf(criteria[0])
 const next=children.slice(start+1).findIndex(n=>n.tag==='h2')
 const required=children.slice(start+1,next<0?undefined:start+1+next)
 need(required.some(n=>n.tag==='ul'&&doc.nodes(x=>x.tag==='li',n).length>=2),'complete native required criteria missing')
 const description=children.map(n=>doc.text(n)).join('\n\n');need(description.length>=300,'native description is incomplete')
 const apply=one(doc.nodes(n=>n.tag==='a'&&doc.text(n)==='Email your application',main),'native application link')
 const applyUrl=new URL(apply.attrs.href,listing.sourceUrl)
 need(applyUrl.origin===ORIGIN&&applyUrl.pathname==='/cdn-cgi/l/email-protection'&&/^#[0-9a-f]+$/i.test(applyUrl.hash),'native application handoff changed')
 const location=fields.get('Location')||null,country=location&&/\bIndia\b/.test(location)?'India':null
 return {...listing,description,location,country,applyUrl:applyUrl.href,experienceRequired:fields.get('Experience')||null,employmentType:fields.get('Type')||null,
  postingDate:null,closingDate:null,city:null}
}

export async function collectCurrentByteXL(homepage,{fetchPage,now,maxJobs}){
 need(homepage.url===ORIGIN+'/'&&homepage.status===200,'current corporate redirect identity changed')
 const home=readNativeDocument(homepage.html)
 need(home.nodes(n=>n.tag==='a'&&n.attrs.href==='/careers'&&/^Careers(?:$|\s)/.test(home.text(n))).length>0,'new corporate careers declaration missing')
 const receipts=[{url:homepage.url,status:200,bodySHA256:hash(homepage.html)}],heldRecords=[],currentDetails=[],jobs=[]
 const read=async url=>{
  const page=await fetchPage(url)
  if(page.status!==200)throw Object.assign(Error('byteXL native HTTP '+page.status+' for '+url),{status:page.status,abortRetries:true,lifecycleCleanupAllowed:false})
  need(page.url===url&&typeof page.html==='string'&&Buffer.byteLength(page.html)<=4*1024*1024,'native response identity or size changed')
  receipts.push({url,status:200,bodySHA256:hash(page.html)});return page.html
 }
 const listings=readCurrentByteXLCards(await read(PAGE))
 for(const listing of listings){
  const html=await read(listing.sourceUrl);let row
  try{row=detail(html,listing)}catch(error){heldRecords.push({id:listing.id,reason:error.message});continue}
  currentDetails.push(row)
  if(!row.country){heldRecords.push({id:row.id,reason:'native job country missing'});continue}
  jobs.push({source:'bytexl',company:'byteXL',title:row.title,jobId:row.id,requisitionId:row.id,country:row.country,location:row.location,city:null,
   sourceUrl:row.sourceUrl,jobUrl:row.sourceUrl,link:row.sourceUrl,applyUrl:row.applyUrl,companyCareerPage:PAGE,companyDomain:'bytexl.ai',
   jobDescription:row.description,description:row.description,experienceRequired:row.experienceRequired,employmentType:row.employmentType,
   postingDate:null,closingDate:null,scrapedAt:now(),sourceDetailComplete:true,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false})
 }
 need(JSON.stringify(readCurrentByteXLCards(await read(PAGE)))===JSON.stringify(listings),'closing native listing changed')
 if(Number.isInteger(maxJobs)&&maxJobs>0&&jobs.length>maxJobs)for(const job of jobs.splice(maxJobs))heldRecords.push({id:job.jobId,reason:'source result bound'})
 const audit={source:'bytexl',observedNativeRecords:listings.length,unknownCountryRecords:currentDetails.filter(r=>!r.country).length,currentDetails,heldRecords,receipts,
  publicInventoryComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,closingObservedCardsMatched:true}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:jobs.length?'discovery-only':'coverage-gap',surface:PAGE,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
  reportedTotal:listings.length,indiaFacetCount:null,pagesFetched:receipts.length,verifiedAt:now(),reason:'current-corporate-domain-migration-and-native-detail-extraction;unqualified-role-country-or-inventory-coverage'})
}
