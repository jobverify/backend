import {isDeepStrictEqual as equal} from 'node:util'
import {readNativeDocument,activeHead,activeIframeDeclarations,activeRecruitmentNavigationDeclarations} from '../../scraper-support/utils/activeNativeHtml.js'
import {hasClientDocumentBase} from '../../scraper-support/utils/reviewedClientProgram.js'
import {wholeHeldModel,check} from './currentModels20261117.js'
import {currentFlightDocument,currentFlightData} from './currentFlight20261206.js'
import {comparableCorporateDocuments} from './homepageAuthority20261206.js'
import {requireReviewedActiveContext} from './currentActiveContext20261219.js'
import {writtenWorksiteCountries} from './currentWrittenCountry20261219.js'

const ROOT='https://zeoncharging.com/',LISTING=ROOT+'careers'
export const currentDetailURL=value=>{
 try{
  const url=new URL(value)
  return url.origin===ROOT.slice(0,-1)&&/^\/careers\/[a-z0-9]+(?:-[a-z0-9]+)*-[1-9]\d*$/.test(url.pathname)
   &&!url.search&&!url.hash&&!url.username&&!url.password
 }catch{return false}
}
const postings=doc=>doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')
 .flatMap(n=>{const value=JSON.parse(n.raw);return Array.isArray(value)?value:[value]})
 .filter(value=>value?.['@type']==='JobPosting')
const canonical=(doc,url)=>{
 const nodes=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 return nodes.length===1&&nodes[0].attrs.href===url
}
const plain=html=>{const doc=readNativeDocument(html);return doc.text(doc.nodes(n=>n.tag==='root')[0])}
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)
 &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value

// Finite original native context for the Dec19 deployment. Vacancy data stays
// independently qualified; executable/style/delegation carriers never become
// acceptable merely because the same unknown content appears twice.
export function currentNativeAuthority(page){
 requireReviewedActiveContext(page)
 const doc=readNativeDocument(page.text),scripts=[],flightContexts=new Set(),styles=[],links=[],handlers=[],embeds=[],forms=[],anchors=[]
 const visit=(node,ancestors=[])=>{
  if(node.tag==='template'){
   check(!ancestors.some(tag=>['math','svg','foreignobject','annotation-xml'].includes(tag)),'current native authority unreviewed foreign template context')
   return
  }
  const path=[...ancestors,node.tag]
  if(node.tag==='script'){
   if((node.raw??'').startsWith('self.__next_f.push('))flightContexts.add(JSON.stringify({path,attrs:node.attrs}))
   else{let roleSchema=false,raw=node.raw??'';if(node.attrs.type==='application/ld+json'){try{const value=JSON.parse(node.raw);roleSchema=[value].flat().some(row=>row?.['@type']==='JobPosting');if(roleSchema)raw=JSON.stringify(Array.isArray(value)?value.map(row=>row?.['@type']==='JobPosting'?null:row):null)}catch{/* Raw malformed data remains bound. */}}
    scripts.push({path,attrs:node.attrs,raw,roleSchema})}
  }
  if(node.tag==='style')styles.push({path,attrs:node.attrs,raw:node.raw??''})
  if(node.tag==='link'&&(node.attrs.rel==='stylesheet'||node.attrs.as==='style'))links.push({path,attrs:node.attrs})
  if(Object.keys(node.attrs).some(key=>/^on[a-z]/i.test(key)))handlers.push({path,attrs:node.attrs})
  if(['iframe','object','embed'].includes(node.tag))embeds.push({path,attrs:node.attrs})
  if(node.tag==='form')forms.push({path,attrs:node.attrs})
  if(node.tag==='a')anchors.push({path,attrs:node.attrs,text:doc.text(node)})
  for(const child of node.children)if(typeof child!=='string')visit(child,path)
 }
 visit(doc.nodes(node=>node.tag==='root')[0]);currentFlightData(page.text)
 return{scripts,flightContexts:[...flightContexts].sort(),styles,links,handlers,embeds,forms,anchors}
}

// The publisher moved complete JobPosting data from the listing to separately
// declared detail pages. Every card, detail, schema and native form stays bound
// to the same role. Eighteen details plus forms fit the existing 96-read bound.
export async function currentDetailedVacancies(io,listing,nativeAuthorities){
 const authority=page=>{if(nativeAuthorities)check(Object.hasOwn(nativeAuthorities,page.url)&&equal(currentNativeAuthority(page),nativeAuthorities[page.url]),'current native authority carrier changed or unreviewed surface')}
 authority(listing)
 const doc=readNativeDocument(listing.text)
 check(!hasClientDocumentBase(listing.text)&&canonical(doc,LISTING)
  &&equal(activeHead(listing.text).titles,['EV Charging Jobs in India | Careers at Zeon Charging']),
 'current detail listing identity')
 check(postings(doc).length===0,'unexpected duplicate listing JobPosting carrier')
 const cards=doc.nodes(n=>n.tag==='article'),seen=new Set(),records=[],details=[]
 check(cards.length>0&&cards.length<=18,'bounded current detail card inventory')
 for(const card of cards){
  const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href,card)
   .map(n=>({url:new URL(n.attrs.href,LISTING).href,text:doc.text(n)}))
  const detailLinks=links.filter(n=>currentDetailURL(n.url)),urls=[...new Set(detailLinks.map(n=>n.url))]
  check(detailLinks.length===2&&urls.length===1,'one declared native detail per card')
  const url=urls[0],id=/-([1-9]\d*)$/.exec(new URL(url).pathname)[1]
  const applyUrl=ROOT+'forms/apply_job?job_id='+id
  const headings=doc.nodes(n=>n.tag==='h3',card)
  check(!seen.has(id)&&headings.length===1&&links.length===3
   &&links.filter(n=>n.url===applyUrl).length===1
   &&detailLinks.some(n=>n.text===doc.text(headings[0])), 'current card detail/application identity')
  seen.add(id)
  const title=doc.text(headings[0]),page=await io.read(url),detail=readNativeDocument(page.text);authority(page)
  const schemas=postings(detail),articles=detail.nodes(n=>n.tag==='article')
  check(!hasClientDocumentBase(page.text)&&canonical(detail,url)&&schemas.length===1&&articles.length===1,
   'current detail document identity')
  const schema=schemas[0],article=articles[0]
  const titleNodes=detail.nodes(n=>n.tag==='h1',article)
  const applications=detail.nodes(n=>n.tag==='a'&&n.attrs.href&&new URL(n.attrs.href,url).href===applyUrl,article)
  check(schema.identifier?.value===id&&schema.title===title&&schema.url===url
   &&titleNodes.length===1&&detail.text(titleNodes[0])===title&&applications.length===1,
   'current detail schema/card/application identity')
  check(typeof schema.description==='string'&&schema.description.length>150
   &&detail.text(article).includes(plain(schema.description)), 'complete native detail criteria correspondence')
  const locations=[schema.jobLocation].flat(),countries=locations.map(row=>row?.address?.addressCountry)
  const india=countries.length>0&&countries.every(country=>country==='IN')
  records.push({nativeId:id,jobId:id,requisitionId:id,recordKind:'vacancy',title,sourceUrl:url,applyUrl,
   country:india?'India':null,sourceNativeCountry:india?'IN':null,sourceDescription:schema.description,
   sourceDetailComplete:false,sourceApplicationQualified:false,sourceEmployerQualified:false,sourcePublicationQualified:false,
   publishedEmployer:schema.hiringOrganization??null,originalSchema:schema,originalVisibleCard:structuredClone(card),
   originalVisibleDetail:structuredClone(article),criteriaBrowserEquivalenceComplete:false})
  details.push(wholeHeldModel(page))
 }
 check(activeIframeDeclarations(listing.text).length===0,'additional active recruitment frame leaves public scope unresolved')
 check(activeRecruitmentNavigationDeclarations(listing.text).length===0,'additional native navigation leaves public scope unresolved')
 check(doc.nodes(n=>/^h[1-6]$/.test(n.tag)&&doc.text(n)==='Open Positions').length===1,'active whole public openings heading')
 const known=new Set([LISTING,...records.flatMap(row=>[row.sourceUrl,row.applyUrl])])
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const url=new URL(node.attrs.href,LISTING);url.hash=''
  if(/careers?|\bjobs?\b|open positions?|vacanc|\bapply\b/i.test(doc.text(node))||/\/(?:careers?|jobs?)(?:\/|$)/i.test(url.pathname))
   check(known.has(url.href),'additional public recruitment handoff leaves scope unresolved')
 }
 check(doc.nodes(n=>['a','link'].includes(n.tag)&&/\bnext\b/.test(n.attrs.rel??'')||['button','a'].includes(n.tag)&&/^(?:load|show) more(?: jobs| positions)?$|^next(?: page)?$/i.test(doc.text(n))).length===0,'public native pagination remains unresolved')
 return {records,details,publicInventoryComplete:true}
}

function completeCriteria(html){
 const doc=readNativeDocument(html),root=doc.nodes(n=>n.tag==='root')[0]
 // All observed current full criteria are ordinary authored text/list markup.
 // Unread media, CSS, raw/inert content or unknown attributes cannot supply
 // a complete criteria proof; the caller retains the entire original row.
 const tags=new Set(['root','p','div','section','article','h1','h2','h3','h4','h5','h6','ul','ol','li','strong','b','em','i','br'])
 const readable=node=>!node.inert&&!node.nativeTagUnqualified&&tags.has(node.tag)
  &&Object.keys(node.attrs).length===0&&node.children.every(child=>typeof child==='string'||readable(child))
 if(!readable(root))return false
 const nodes=root.children.filter(n=>typeof n==='string'?n.trim():!n.inert)
 const headings=nodes.map((n,i)=>typeof n!=='string'&&/^h[1-6]$/.test(n.tag)
  &&/^(?:Requirements|Required Skills|Eligibility Criteria|Candidate Requirements)$/i.test(doc.text(n))?i:-1).filter(i=>i>=0)
 if(headings.length!==1)return false
 const after=nodes.slice(headings[0]+1),end=after.findIndex(n=>typeof n!=='string'&&/^h[1-6]$/.test(n.tag))
 const section=end<0?after:after.slice(0,end)
 if(section.length!==1||typeof section[0]==='string'||!['ul','ol'].includes(section[0].tag))return false
 const items=section[0].children.filter(n=>typeof n==='string'?n.trim():!n.inert)
 return items.length>0&&items.every(n=>typeof n!=='string'&&n.tag==='li'&&doc.text(n).length>=20
  &&!/\b(?:preview|truncated|read more|view full)\b|\b(?:criteria|requirements?|description|details)\s+(?:are\s+)?(?:available|provided)\s+(?:on|upon)\s+request\b/i.test(doc.text(n)))
}

export function qualifyCurrentDetails(opening,closing){
 const comparable=model=>({...model,documents:comparableCorporateDocuments(model.documents),applications:[],details:[]})
 check(equal(comparable(opening),comparable(closing))
  &&opening.details.length===closing.details.length&&opening.details.every((page,index)=>
   page.url===closing.details[index].url&&equal(currentFlightDocument(page.fullNativeHTML),currentFlightDocument(closing.details[index].fullNativeHTML))),
  'whole current publisher, listing, detail, record or declared programme closing changed')
 const about=opening.documents.find(page=>page.url===ROOT+'about_us')
 const organizations=about.fullJSONModels.flatMap(row=>[row.value].flat()).filter(row=>row?.['@type']==='Organization')
 const aboutDoc=readNativeDocument(about.fullNativeHTML)
 check(organizations.length===1&&organizations[0].name==='Zeon Charging'
  &&organizations[0].legalName==='Zeon Electric Private Limited'&&organizations[0].url===ROOT.slice(0,-1)
  &&aboutDoc.nodes(n=>n.tag==='p'&&aboutDoc.text(n).includes('Zeon Electric Pvt Ltd')).length>0,
 'current own brand and legal employer binding')
 const jobs=[],heldRecords=[]
 for(const record of opening.records){
  const schema=record.originalSchema,employer=schema.hiringOrganization,locations=[schema.jobLocation].flat()
  const hold=reason=>heldRecords.push({...record,holdReason:reason})
  if(/\bZeon\s+International\b/i.test(plain(schema.description))){hold('native-description-publishes-different-employer');continue}
  const writtenCountries=locations.flatMap(writtenWorksiteCountries)
  if(writtenCountries.some(country=>country!=='India')){heldRecords.push({...record,holdReason:'native-written-worksite-country-contradicts-typed-India',nativeWrittenWorksiteCountries:[...new Set(writtenCountries)]});continue}
  if(schema['@context']!=='https://schema.org'||employer?.['@type']!=='Organization'
   ||employer.name!=='Zeon Charging'||employer.sameAs!==ROOT.slice(0,-1)||schema.identifier?.name!=='Zeon Charging'
   ||!locations.length||locations.length>16||!locations.every(row=>row?.['@type']==='Place'
    &&row.address?.['@type']==='PostalAddress'&&row.address.addressCountry==='IN'
    &&[row.address.addressLocality,row.address.addressRegion].some(v=>typeof v==='string'&&v.trim()))
   ||schema.employmentType!=='FULL_TIME'||!validDate(schema.datePosted)
   ||schema.validThrough!=null&&(!validDate(schema.validThrough)||schema.validThrough<schema.datePosted)
   ||!completeCriteria(schema.description)){
   hold('native-employer-country-date-or-full-criteria-unqualified');continue
  }
  const first=opening.applications.filter(row=>row.nativeId===record.nativeId)
  const last=closing.applications.filter(row=>row.nativeId===record.nativeId)
  if(first.length!==1||last.length!==1||!equal(first[0],last[0])){
   hold('native-own-application-closing-not-reconciled');continue
  }
  const cities=[...new Set(locations.map(row=>row.address.addressLocality).filter(v=>typeof v==='string'&&v.trim()))]
  const location=locations.map(row=>[row.address.addressLocality,row.address.addressRegion].filter(Boolean).join(', ')).join('; ')
  jobs.push({...record,company:'Zeon Electric Pvt Ltd',source:'zeoncharging',city:locations.length===1&&cities.length===1?cities[0]:null,
   location,country:'India',link:record.sourceUrl,jobDescription:schema.description,postingDate:schema.datePosted,
   ...(schema.validThrough==null?{}:{closingDate:schema.validThrough}),employmentType:schema.employmentType,
   nativeJobPosting:schema,nativeApplicationForm:first[0].originalApplicationForm,
   sourceDetailComplete:true,sourceEmployerQualified:true,sourcePublicationQualified:true,
   sourceApplicationQualified:false,applicationSubmitted:false,
   criteriaAuthority:'current-first-party-detail-JobPosting-visible-criteria-and-matching-application-identity',
   criteriaBrowserEquivalenceComplete:false})
 }
 return {jobs,heldRecords,closingFullNativeModelsMatch:equal(opening,closing),closingResolvedNativeModelsMatch:true,qualifiedRoleModelsClosingMatch:true}
}
