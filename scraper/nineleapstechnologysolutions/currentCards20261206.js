import {createHash} from 'node:crypto'
import {activeHead,activeIframeDeclarations,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {authoredNativeLines} from '../../scraper-support/native-sources/firstPartyNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const PAGE='https://www.nineleaps.com/jobs/',ORIGIN='https://www.nineleaps.com'
const need=(ok,message)=>{if(!ok)throw Error('Nineleaps current native cards: '+message)}
const one=(nodes,label)=>{need(nodes.length===1,'one active '+label+' required');return nodes[0]}
const sha=html=>createHash('sha256').update(html).digest('hex')
const canonical=(doc,url)=>need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'canonical').attrs.href===url,'native canonical changed')

function officeForCity(doc,location){
 const footers=doc.nodes(n=>n.tag==='footer')
 if(footers.length!==1)return null
 const offices=doc.nodes(n=>n.tag==='li',footers[0]).flatMap(node=>{
  const fields=doc.nodes(n=>n.tag==='span',node).map(n=>doc.text(n)).filter(Boolean)
  if(fields.length!==2||fields[0]!==location)return []
  return [{city:fields[0],country:fields[1].replace(/^HQ,\s*/,''),nativeText:doc.text(node)}]
 })
 // Match the role's exact city to the publisher's office declaration. A
 // company's general home country or another office is not role evidence.
 return offices.length===1&&offices[0].country==='India'?offices[0]:null
}

export function readCurrentNineleapsCards(html){
 const doc=readNativeDocument(html);canonical(doc,PAGE)
 need(activeIframeDeclarations(html).length===0,'additional active recruitment frame unresolved')
 need(activeHead(html).titles[0]==='Nineleaps Jobs & Open Roles in Bengaluru','native listing title changed')
 const wrapper=one(doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'jobs-wrapper')),'jobs wrapper')
 const total=Number(doc.text(one(doc.nodes(n=>n.tag==='h2'&&/^Open Jobs \(\d+\)$/.test(doc.text(n))),'native advertised count')).match(/\d+/)[0])
 const cards=(wrapper.children??[]).filter(n=>typeof n==='object'&&n.tag==='div'),ids=new Set()
 need(cards.length===total&&total>0&&total<=60,'native listing count does not reconcile')
 const rows=cards.map(card=>{
  const title=doc.text(one(doc.nodes(n=>n.tag==='h3',card),'native card title'))
  const link=one(doc.nodes(n=>n.tag==='a'&&doc.text(n)==='View Details',card),'native detail link'),sourceUrl=new URL(link.attrs.href,PAGE)
  need(sourceUrl.origin===ORIGIN&&/^\/job\/[a-z0-9-]+\/$/.test(sourceUrl.pathname)&&!sourceUrl.search&&!sourceUrl.hash,'native detail route changed')
  const spans=doc.nodes(n=>n.tag==='span',card).map(n=>doc.text(n)).filter(Boolean)
  need(spans.length===2&&/years?$/i.test(spans[1]),'native location/experience metadata changed')
  const id=sourceUrl.pathname.split('/').filter(Boolean).at(-1);need(!ids.has(id),'duplicate native identity');ids.add(id)
  return {id,title,location:spans[0],experienceRequired:spans[1],sourceUrl:sourceUrl.href,nativeOffice:officeForCity(doc,spans[0])}
 })
 const declared=[...new Set(doc.nodes(n=>n.tag==='a'&&n.attrs.href).map(n=>new URL(n.attrs.href,PAGE).href).filter(url=>url.startsWith(ORIGIN+'/job/')))].sort()
 need(JSON.stringify(declared)===JSON.stringify(rows.map(row=>row.sourceUrl).sort()),'additional native role handoff unresolved')
 need(doc.nodes(n=>n.tag==='a'&&/\bnext\b/.test(n.attrs.rel??'')||n.tag==='nav'&&/pagination/i.test(n.attrs['aria-label']??'')).length===0,'native pagination unresolved')
 return rows
}

function readDetail(html,card){
 const doc=readNativeDocument(html);canonical(doc,card.sourceUrl)
 need(activeIframeDeclarations(html).length===0,'additional active recruitment frame unresolved')
 const title=doc.text(one(doc.nodes(n=>n.tag==='h1'&&doc.hasClass(n,'hero-title')),'native detail title'))
 need(title===card.title&&activeHead(html).titles[0]===title+' | Nineleaps','native title disagrees with listing')
 const hero=one(doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'hero-div')),'native role metadata')
 need(doc.text(one(doc.nodes(n=>n.tag==='p',hero),'native role location and experience'))===card.location+' '+card.experienceRequired,'native detail geography/experience disagrees with listing')
 const section=one(doc.nodes(n=>n.tag==='section'&&doc.hasClass(n,'website-section')&&doc.hasClass(n,'bg-white')&&doc.nodes(h=>h.tag==='h2'&&doc.text(h)==='Role Overview',n).length===1),'full native description section')
 const descriptionNode=one((section.children??[]).filter(n=>typeof n==='object'&&n.tag==='div'&&doc.hasClass(n,'max-w-7xl')&&doc.nodes(h=>h.tag==='h2'&&doc.text(h)==='Role Overview',n).length===1),'full native description content')
 one(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Key Responsibilities',descriptionNode),'native responsibilities')
 const criteria=one(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='What We’re Looking For',descriptionNode),'native required criteria')
 const parent=one(doc.nodes(n=>(n.children??[]).includes(criteria),descriptionNode),'native criteria parent')
 const children=parent.children.filter(n=>typeof n==='object'),start=children.indexOf(criteria),next=children.slice(start+1).findIndex(n=>n.tag==='h2')
 const required=children.slice(start+1,next<0?undefined:start+1+next)
 need(required.some(n=>n.tag==='ul'&&doc.nodes(li=>li.tag==='li',n).length>=2),'native required criteria list is incomplete')
 const description=authoredNativeLines(descriptionNode).join('\n').trim();need(description.length>=300,'native full description incomplete')
 const apply=one(doc.nodes(n=>n.tag==='a'&&n.attrs.id==='apply-btn'&&doc.text(n)==='Apply To This Job',section),'native application link')
 need(apply.attrs.href==='#assessment','native application target changed')
 const nativeOffice=officeForCity(doc,card.location),sourceNativeCountry=/\bIndia\b/.test(card.location)?'India':null
 const officeCountry=card.nativeOffice?.country==='India'&&nativeOffice?.country==='India'?'India':null
 const country=sourceNativeCountry??officeCountry
 return {...card,description,sourceNativeCountry,country,nativeOffice,
  countryEvidence:sourceNativeCountry?'native-role-location':officeCountry?'matching-native-office-city-country':null,
  applyUrl:new URL(apply.attrs.href,card.sourceUrl).href,postingDate:null,closingDate:null}
}

export async function collectCurrentNineleaps(opening,{fetchText,now=()=>new Date().toISOString()}={}){
 const cards=readCurrentNineleapsCards(opening),currentDetails=[],heldRecords=[],jobs=[],receipts=[{url:PAGE,bodySHA256:sha(opening)}]
 for(const card of cards){
  const html=await fetchText(card.sourceUrl);need(typeof html==='string'&&Buffer.byteLength(html)<=4e6,'native detail body bound')
  receipts.push({url:card.sourceUrl,bodySHA256:sha(html)})
  let row;try{row=readDetail(html,card)}catch(error){heldRecords.push({id:card.id,sourceUrl:card.sourceUrl,reason:error.message});continue}
  currentDetails.push(row)
  if(!row.country){heldRecords.push({id:row.id,sourceUrl:row.sourceUrl,reason:'native job country missing'});continue}
  jobs.push({source:'nineleapstechnologysolutions',company:'Nineleaps Technology Solutions',title:row.title,jobId:row.id,requisitionId:row.id,
   sourceUrl:row.sourceUrl,jobUrl:row.sourceUrl,applyUrl:row.applyUrl,link:row.applyUrl,location:row.location,country:row.country,city:row.nativeOffice?.city??null,
   sourceNativeCountry:row.sourceNativeCountry,countryEvidence:row.countryEvidence,nativeOfficeEvidence:row.nativeOffice,
   jobDescription:row.description,description:row.description,experienceRequired:row.experienceRequired,postingDate:null,closingDate:null,scrapedAt:now(),
   sourceDetailComplete:true,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false})
 }
 const closing=await fetchText(PAGE)
 need(JSON.stringify(readCurrentNineleapsCards(closing))===JSON.stringify(cards),'closing native listing changed')
 receipts.push({url:PAGE,bodySHA256:sha(closing)})
 const complete=heldRecords.length===0&&currentDetails.length===cards.length&&jobs.length===cards.length
 for(const job of jobs)Object.assign(job,{sourceScopeComplete:complete,sourceListingComplete:complete,lifecycleCleanupAllowed:complete})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:'nineleapstechnologysolutions',observedNativeRecords:cards.length,fullCriteriaRecords:currentDetails.length,
  unknownCountryRecords:currentDetails.filter(row=>!row.country).length,currentDetails,heldRecords,receipts,closingObservedCardsMatched:true,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete}})
 return attachInventoryEvidence(jobs,{status:complete?'complete-inventory':jobs.length?'discovery-only':'coverage-gap',surface:PAGE,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,
  reportedTotal:cards.length,indiaFacetCount:complete?jobs.length:null,pagesFetched:receipts.length,verifiedAt:now(),reason:complete?'complete-native-role-census-and-required-criteria;exact-publisher-office-country-corroboration':'current-native-cards-and-complete-required-criteria;native-job-country-or-inventory-scope-unqualified'})
}
