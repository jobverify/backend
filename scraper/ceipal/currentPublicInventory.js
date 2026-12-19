import {createHash} from 'node:crypto'
import {activeHead,activeIframeDeclarations,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const source='ceipal',opening='https://www.ceipal.com/current-opening',career='https://www.ceipal.com/careers',contact='https://www.ceipal.com/contact'
const check=(ok,message)=>{if(!ok)throw Error('[ceipal] '+message)}
const one=(rows,message)=>{check(rows.length===1,message);return rows[0]}
const hash=value=>createHash('sha256').update(value).digest('hex')
const page=(html,title)=>{
 check(activeHead(html).titles.length===1&&activeHead(html).titles[0]===title,'current publisher page identity changed')
 check(activeIframeDeclarations(html).length===0,'additional active recruitment frame unresolved')
 return readNativeDocument(html,{sourceRanges:true})
}
const rejectAdditionalRecruitmentHandoffs=(doc,base)=>{
 const known=new Set([opening,career,contact,'mailto:apply@ceipal.com'])
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  let url;try{url=new URL(node.attrs.href,base)}catch{continue}
  if(!['https:','http:','mailto:'].includes(url.protocol))continue
  url.hash=''
  if(known.has(url.href.replace(/\/$/,'')))continue
  const recruitmentPath=/\/(?:jobs?|openings?|current-openings?|careers?)(?:\/|$)/i.test(url.pathname)
  const recruitmentLabel=/\b(?:careers?|vacancies|job openings|join our team)\b|\b(?:current|open|other|more|all|browse|view|search|see)\b.*\b(?:jobs?|roles?|positions?|openings?)\b/i.test(doc.text(node))
  const recruitmentVendor=/greenhouse|lever\.co|ashbyhq|workdayjobs|jobs\./i.test(url.hostname)
  check(!recruitmentPath&&!recruitmentLabel&&!recruitmentVendor,'additional current recruitment handoff unresolved')
 }
}
export const readCeipalOpening=html=>{
 const doc=page(html,'Ceipal Team Open Positions | Work at Ceipal | ATS & WFM | Ceipal')
 rejectAdditionalRecruitmentHandoffs(doc,opening)
 check(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==="We're Hiring").length===1,'active hiring heading missing')
 const sections=doc.nodes(n=>n.tag==='section'&&(n.attrs.class||'').split(/\s+/).some(c=>c.startsWith('section_job-')))
 check(JSON.stringify(sections.map(n=>n.attrs.class))===JSON.stringify(['section_job-introduction','section_job-overview','section_job-responsibilities','section_job-overview','section_job-cta']),'current job section inventory changed')
 const title=doc.text(one(doc.nodes(n=>n.tag==='h2',sections[0]),'one native role title required')).replace(/^Job Title:\s*/,'')
 const locationText=doc.text(one(doc.nodes(n=>n.tag==='p',sections[0]),'one native role location required'))
 check(title&&/^Location:\s*\S/.test(locationText),'native role identity or location missing')
 const location=locationText.replace(/^Location:\s*/,'')
 check(doc.nodes(n=>/^h[1-6]$/.test(n.tag)&&/^Job Title:/.test(doc.text(n))).length===1,'additional native role unresolved')
 check(JSON.stringify(sections.slice(1,4).map(n=>doc.text(one(doc.nodes(n=>n.tag==='h2',n),'native description heading missing'))))===JSON.stringify(['Overview','Primary Responsibilities','The Ideal Candidate']),'full native description sections changed')
 const sourceDescription=sections.slice(1,4).map(n=>html.slice(n.sourceStart,n.sourceEnd)).join('\n'),jobDescription=extractActiveDescription(sourceDescription)
 check(jobDescription?.length>500,'full native role description missing')
 const apply=one(doc.nodes(n=>n.tag==='a'&&n.attrs.href,sections[4]),'one native application required').attrs.href
 check(apply==='mailto:apply@ceipal.com','native employer application changed')
 const sourceNativeCountry=/,\s*India$/i.test(location)?'India':/,\s*(?:United States|USA|US)$/i.test(location)?'United States':null
 return {title,location,company:'Ceipal',source,jobId:title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),
  sourceUrl:opening,applyUrl:apply,link:apply,sourceDescription,jobDescription,description:jobDescription,
  country:sourceNativeCountry,sourceNativeCountry,countryEvidence:sourceNativeCountry?{kind:'native-role-location-country'}:null}
}
const readCareerBinding=html=>{
 const doc=page(html,'Careers at Ceipal | Join a Certified Great Place to Work® | Ceipal')
 rejectAdditionalRecruitmentHandoffs(doc,career)
 check(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Careers at Ceipal').length===1,'active employer careers identity missing')
 const links=doc.nodes(n=>n.tag==='a'&&/^(Join Our Team|View Open Positions)$/i.test(doc.text(n))).map(n=>new URL(n.attrs.href,career).href)
 check(links.length===2&&links.every(url=>url===opening),'current public openings handoff changed')
 check(doc.nodes(n=>n.tag==='a'&&n.attrs.href&&new URL(n.attrs.href,career).href===contact).length>0,'current contact corroboration handoff missing')
 return links
}
const corroborateCountry=(row,html)=>{
 const doc=page(html,'Contact Us | ATS & WFM | Ceipal'),objects=[]
 const walk=value=>{if(!value||typeof value!=='object')return;if(!Array.isArray(value))objects.push(value);Object.values(value).forEach(walk)}
 for(const node of doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')){try{walk(JSON.parse(node.raw))}catch{check(false,'current office schema malformed')}}
 const employer=one(objects.filter(n=>n['@type']==='Organization'&&n.name==='Ceipal'&&n.url==='https://www.ceipal.com'),'current employer office identity missing')
 check(Array.isArray(employer.address),'current office inventory missing')
 const place=row.location.replace(/,\s*(India|United States|USA|US)$/i,'')
 const matches=employer.address.filter(a=>a['@type']==='PostalAddress'&&place===`${a.addressLocality}, ${a.addressRegion}`)
 if(!matches.length){check(row.country,'native work country lacks exact office corroboration');return row}
 check(matches.length===1,'conflicting current office locations')
 const address=matches[0],country={US:'United States',IN:'India'}[address.addressCountry]
 check(country,'current office country unsupported')
 const renderedCountry=address.addressCountry==='US'?'USA':'India'
 const addressText=`${address.streetAddress} ${address.addressLocality}, ${address.addressRegion} ${address.postalCode} ${renderedCountry}`
 check(doc.nodes(n=>['div','p','address'].includes(n.tag)&&doc.text(n).includes(addressText)&&doc.text(n).length<400).length>0,'visible current office country conflicts with structured address')
 check(!row.country||row.country===country,'native role country contradicts employer office country')
 return {...row,country,city:address.addressLocality,state:address.addressRegion,countryEvidence:row.sourceNativeCountry?row.countryEvidence:{
  kind:'current-employer-office-city-region-match',sourceUrl:contact,nativeLocation:row.location,addressLocality:address.addressLocality,addressRegion:address.addressRegion,addressCountry:address.addressCountry,visibleAddress:addressText}}
}
export const runCurrentCeipalInventory=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],records=[]
 const transport=createBoundedPublicCareerTransport({...options,source,allowedURL:(url,method)=>[opening,career,contact].includes(url)&&method==='GET',timeoutMs:options.sourceTimeoutMs??45000})
 const read=async url=>{check(receipts.length<6,'current request bound reached');const html=await transport.fetchText(url);receipts.push({requestedURL:url,status:200,bodySHA256:hash(html),bodyBytes:Buffer.byteLength(html)});return html}
 try{
  const native=readCeipalOpening(await read(opening)),binding=readCareerBinding(await read(career)),row=corroborateCountry(native,await read(contact))
  records.push({...row,scrapedAt:observedAt})
  const closingNative=readCeipalOpening(await read(opening)),closingBinding=readCareerBinding(await read(career)),closing=corroborateCountry(closingNative,await read(contact))
  check(JSON.stringify(row)===JSON.stringify(closing)&&JSON.stringify(binding)===JSON.stringify(closingBinding),'closing public role inventory changed')
  const jobs=records.filter(r=>r.country==='India').map(r=>({...r,sourceScopeComplete:true,sourceListingComplete:true,lifecycleCleanupAllowed:true}))
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source,observedAt,records,nativePublicRecordCount:records.length,nativeExtractedRecordCount:records.length,
   publicInventoryComplete:true,sourceScopeComplete:true,countryScopeComplete:true,lifecycleCleanupAllowed:true,currentIndiaRecordCount:jobs.length,receipts},configurable:true})
  return attachInventoryEvidence(jobs,{status:'complete-inventory',surface:opening,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,
   pagesFetched:receipts.length,reportedTotal:records.length,indiaFacetCount:jobs.length,verifiedAt:observedAt,reason:'current-public-careers-handoff-native-role-full-description-office-country-and-stable-closing'})
 }catch(error){error.nativeCollectionEvidence={source,observedAt,records,receipts,publicInventoryComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false};throw error}
 finally{transport.close()}
}
