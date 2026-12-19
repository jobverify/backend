import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentProgramProfile} from '../../scraper-support/utils/recruitmentProgramProfile.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const PAGE='https://cloudstrats.ai/careers/',DEMO='https://cloudstrats.ai/static/assets/js/demo.js'
const PROFILE='57ae0af262fc4b2aaba561c300192eab79abc7c4cfb6ad883cdce174a5ceb526'
const need=(condition,message)=>{if(!condition)throw Error('Cloudstrats current inventory: '+message)}
const one=(rows,message)=>{need(rows.length===1,message);return rows[0]}
const hash=body=>createHash('sha256').update(body).digest('hex')
const route=(href,kind)=>{
 const url=new URL(href,PAGE)
 need(url.origin==='https://cloudstrats.ai'&&!url.search&&!url.hash&&new RegExp('^/'+kind+'/[1-9][0-9]*/$').test(url.pathname),'role URL identity changed')
 return url.href
}

// Inspect the state reached by the current declared View Jobs control. The
// complete current demo.js program is separately verified before this state is
// used for collection. Other hidden/template content stays excluded.
export function readCurrentCloudstratsCards(html){
 const initial=readNativeDocument(html)
 const control=one(initial.nodes(n=>n.tag==='a'&&n.attrs.id==='viewJobsBtn'),'active View Jobs control missing')
 need(control.attrs.onclick==='showJobs()'&&initial.text(control)==='View Jobs','current View Jobs declaration changed')
 const boundary=/<div id="jobList" style="display: none;">/g
 need([...html.matchAll(boundary)].length===1,'current job list activation boundary changed')
 const doc=readNativeDocument(html.replace(boundary,'<div id="jobList">'))
 const list=one(doc.nodes(n=>n.attrs.id==='jobList'),'current job list missing')
 const cards=doc.nodes(n=>doc.hasClass(n,'card-body'),list),ids=new Set(),rows=[]
 need(cards.length>0&&cards.length<=100,'current card inventory is empty or exceeds its bound')
 for(const card of cards){
  const title=doc.text(one(doc.nodes(n=>n.tag==='h5'&&doc.hasClass(n,'card-title'),card),'current card title missing'))
  const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href,card)
  const detailURLs=[...new Set(links.filter(n=>/^\/job\//.test(n.attrs.href)).map(n=>route(n.attrs.href,'job')))]
  const applies=links.filter(n=>/^\/apply\//.test(n.attrs.href)).map(n=>route(n.attrs.href,'apply'))
  need(detailURLs.length===1&&applies.length===1,'current card detail/application identity missing')
  const id=new URL(detailURLs[0]).pathname.split('/')[2]
  need(!ids.has(id)&&new URL(applies[0]).pathname==='/apply/'+id+'/','current card identity duplicated or conflicting');ids.add(id)
  const type=doc.text(one(doc.nodes(n=>n.tag==='p'&&/^Type:/.test(doc.text(n)),card),'current employment type missing')).replace(/^Type:\s*/,'')
  rows.push({id,title,detailUrl:detailURLs[0],applyUrl:applies[0],employmentType:type,
   summary:doc.nodes(n=>n.tag==='p'&&doc.hasClass(n,'card-text'),card).map(n=>doc.text(n)).join(' ')})
 }
 return rows
}

function currentProgram(html,code){
 const doc=readNativeDocument(html)
 need(doc.nodes(n=>n.tag==='script'&&n.attrs.src==='/static/assets/js/demo.js').length===1,'current visibility program declaration missing')
 need(recruitmentProgramProfile(parse(code,{ecmaVersion:'latest'}),{})===PROFILE,'unreviewed current visibility/loading program')
}

function currentDetail(html,listing){
 const doc=readNativeDocument(html),card=one(doc.nodes(n=>doc.hasClass(n,'job-card')),'native detail container missing')
 const title=doc.text(one(doc.nodes(n=>n.tag==='h2',card),'native detail title missing'))
 need(title===listing.title,'native detail title differs from listing')
 const apply=doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'btn-apply'),card)
 need(apply.length===1&&route(apply[0].attrs.href,'apply')===listing.applyUrl,'native application identity differs from listing')
 const meta=one(doc.nodes(n=>doc.hasClass(n,'job-meta'),card),'native detail metadata missing')
 const values=doc.nodes(n=>n.tag==='p',meta).map(n=>doc.text(n))
 need(values.filter(v=>/^Type:/.test(v)).length===1&&values.find(v=>/^Type:/.test(v)).replace(/^Type:\s*/,'')===listing.employmentType,'native employment type differs')
 const dates=values.filter(v=>/^Posted:/.test(v)),posted=dates[0]?.replace(/^Posted:\s*/,'')
 need(dates.length===1&&/^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(posted),'native posting date missing')
 const date=new Date(posted+' UTC');need(Number.isFinite(date.getTime()),'native posting date invalid')
 const sections=doc.nodes(n=>doc.hasClass(n,'job-section'),card).map(section=>({heading:doc.text(one(doc.nodes(n=>n.tag==='h5',section),'native section heading missing')),text:doc.text(section)}))
 need(sections.filter(s=>s.heading==='Job Description').length===1,'native description missing')
 const requirements=sections.filter(s=>s.heading==='Requirements'),description=sections.map(s=>s.text).join('\n\n')
 const locationRows=values.filter(v=>/^Location:/.test(v)),location=locationRows.length===1?locationRows[0].replace(/^Location:\s*/,''):null
 const country=location&&/\bIndia$/.test(location)?'India':null
 return {...listing,description,postingDate:date.toISOString(),location,country,
  fullCriteria:requirements.length===1&&requirements[0].text.length>=100&&description.length>=300}
}

export async function collectCurrentCloudstrats(html,{fetchText,now}){
 const receipts=[{url:PAGE,status:200,bodySHA256:hash(html)}],heldRecords=[],currentDetails=[],jobs=[]
 const read=async url=>{const body=await fetchText(url,{attempts:1});need(typeof body==='string'&&Buffer.byteLength(body)<=4*1024*1024,'response body exceeds bound');receipts.push({url,status:200,bodySHA256:hash(body)});return body}
 const code=await read(DEMO);currentProgram(html,code)
 const listings=readCurrentCloudstratsCards(html)
 for(const listing of listings){
  // Transport failures stop collection immediately; only native-data gaps can
  // be held while other already-declared roles are inspected.
  const detailHTML=await read(listing.detailUrl)
  let detail
  try{detail=currentDetail(detailHTML,listing)}catch(error){heldRecords.push({id:listing.id,reason:error.message});continue}
  currentDetails.push(detail)
  if(!detail.country||!detail.fullCriteria){heldRecords.push({id:listing.id,reason:[!detail.country?'native job country missing':null,!detail.fullCriteria?'full native required criteria missing':null].filter(Boolean).join('; ')});continue}
  jobs.push({source:'cloudstratstechnologies',company:'Cloudstrats Technologies',title:detail.title,jobId:detail.id,requisitionId:detail.id,
   location:detail.location,country:detail.country,city:null,jobDescription:detail.description,description:detail.description,
   postingDate:detail.postingDate,closingDate:null,employmentType:detail.employmentType,sourceUrl:detail.detailUrl,jobUrl:detail.detailUrl,
   applyUrl:detail.applyUrl,link:detail.detailUrl,companyCareerPage:PAGE,scrapedAt:now(),sourceDetailComplete:true,
   sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false})
 }
 const closing=await read(PAGE)
 need(JSON.stringify(readCurrentCloudstratsCards(closing))===JSON.stringify(listings),'closing card inventory changed')
 const closingProgram=await read(DEMO);currentProgram(closing,closingProgram)
 need(closingProgram===code,'closing visibility program changed')
 const audit={source:'cloudstratstechnologies',observedNativeRecords:listings.length,fullCriteriaRecords:currentDetails.filter(r=>r.fullCriteria).length,
  unknownCountryRecords:currentDetails.filter(r=>!r.country).length,currentDetails,heldRecords,receipts,closingObservedCardsMatched:true,
  publicInventoryComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:PAGE,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
  pagesFetched:receipts.length,reportedTotal:listings.length,indiaFacetCount:null,verifiedAt:now(),
  reason:'current-native-card-and-full-detail-extraction;role-country-or-required-criteria-missing;complete-India-inventory-unqualified'})
}
