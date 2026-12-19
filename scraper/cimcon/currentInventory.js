import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const CAREERS='https://cimcon.com/about-us/careers/',CONTACT='https://cimcon.com/about-us/contact/',REFERRAL='https://cimcon.com/referrals/'
const requireProof=(condition,message)=>{if(!condition)throw Error('CIMCON current inventory: '+message)}
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const address=value=>norm(value).replace(/\bRoad\b/g,'Rd').replace(/,?\s*Ste 2H,?/g,'').replace(/,/g,'').replace(/\s+/g,' ')

function publisher(html){
 const doc=readNativeDocument(html),head=activeHead(html)
 requireProof(head.metas.some(m=>m.property==='og:site_name'&&m.content==='Cimcon'),'publisher identity changed')
 return doc
}

function careers(html){
 const doc=publisher(html),heading=doc.nodes(n=>n.tag==='h3'&&doc.text(n)==='Current Openings')
 requireProof(heading.length===1&&doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Careers').length===1,'active current openings heading missing')
 const sections=doc.nodes(n=>n.tag==='section'&&doc.nodes(child=>child===heading[0],n).length===1)
 requireProof(sections.length===1,'current openings section is ambiguous')
 const section=sections[0],paragraphs=doc.nodes(n=>n.tag==='p',section)
 const roles=paragraphs.filter(n=>doc.nodes(child=>child.tag==='strong',n).length)
 requireProof(paragraphs.length===3&&roles.length===1,'current opening inventory differs from the reviewed single role')
 const strong=doc.nodes(n=>n.tag==='strong',roles[0])
 requireProof(strong.length===1&&doc.text(strong[0]).length>=5,'current opening title missing')
 const title=doc.text(strong[0]),description=doc.text(roles[0]),location=description.match(/\(work in ([^)]+)\)/)?.[1]
 requireProof(location==='Westford, MA','current role country/address requires review')
 requireProof(description.includes('Requires Bachelor+12 months relevant experience.')&&description.includes('Required experience must include')
  &&description.includes('Will accept foreign educational equivalent of required degree.'),'complete current role criteria missing')
 const mailing=paragraphs.find(n=>doc.text(n).startsWith('Send resume to:'))
 requireProof(mailing&&address(doc.text(mailing)).endsWith('234 Littleton Rd Westford MA 01886'),'role-owned mailing address is missing or different')
 const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href)
 requireProof(links.some(n=>n.attrs.href===CONTACT)&&links.some(n=>n.attrs.href===REFERRAL),'current office/referral declarations missing')
 const recruitment=links.filter(n=>/careers?|jobs?|vacanc|openings|greenhouse|lever\.co|breezy|workable|ashby/i.test(n.attrs.href+' '+doc.text(n)))
 requireProof(recruitment.every(n=>n.attrs.href===CAREERS),'additional public recruitment channel requires review')
 requireProof(!doc.nodes(n=>['iframe','form','select','input','button','script'].includes(n.tag),section).length
  &&!doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'&&/JobPosting/.test(n.raw||'')).length,'additional public opening inventory requires review')
 return {title,description,location,address:address(doc.text(mailing)),officeURL:CONTACT,referralURL:REFERRAL}
}

function office(html,role){
 const doc=publisher(html)
 const addresses=doc.nodes(n=>n.tag==='p'&&doc.text(n).includes('Westford, MA 01886, USA'))
 requireProof(addresses.length===1,'explicit matching office country/address missing')
 const text=doc.text(addresses[0])
 requireProof(address(text).includes('234 Littleton Rd Westford MA 01886 USA')&&role.location==='Westford, MA','current role and office address differ')
 return {countryCode:'US',country:'USA',address:text}
}

function referral(html,role){
 const doc=publisher(html),rows=doc.nodes(n=>n.tag==='p'&&/\(work in [^)]+\)/.test(doc.text(n)))
 requireProof(rows.length===1,'referral vacancy inventory differs')
 const text=doc.text(rows[0])
 requireProof(text.includes('Technical positions eligible for our referral program include the following:')
  &&text.includes(role.description)&&address(text).includes('234 Littleton Rd Westford MA 01886'),'referral title, criteria or role-owned address differs')
 return {text}
}

export async function verifyCurrentCimconIndiaZero(careersHtml,{fetchText,now}){
 const receipts=[]
 const record=(url,body)=>{receipts.push({url,status:200,bodyBytes:Buffer.byteLength(body),bodySHA256:createHash('sha256').update(body).digest('hex')});return body}
 const snapshot=async html=>{
  const role=careers(record(CAREERS,html))
  const country=office(record(CONTACT,await fetchText(CONTACT)),role)
  const related=referral(record(REFERRAL,await fetchText(REFERRAL)),role)
  return {role,country,related}
 }
 const opening=await snapshot(careersHtml)
 let closing
 try{closing=await snapshot(await fetchText(CAREERS))}catch(error){error.message='CIMCON closing proof: '+error.message;throw error}
 requireProof(JSON.stringify(opening)===JSON.stringify(closing),'closing current inventory changed')
 const jobs=[],observedAt=new Date(now()).toISOString()
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:'cimcon',nativePublicRecordCount:1,nativeRecordCount:1,indiaRecordCount:0,countryCounts:{US:1},
  publicInventoryComplete:true,sourceScopeComplete:true,lifecycleCleanupAllowed:true,closingInventoryStable:true,
  countryEvidence:{kind:'vacancy-owned-location-and-mailing-address-matched-to-current-official-contact-country',...opening.country},
  currentRole:opening.role,referralInventoryReconciled:true,observedAt,receipts},configurable:true})
 return attachInventoryEvidence(jobs,{status:'verified-empty',surface:CAREERS,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,
  pagesFetched:receipts.length,reportedTotal:0,indiaFacetCount:0,verifiedAt:observedAt,
  reason:'Complete current public careers and referral inventory; one vacancy with matching role/office USA address; zero India roles; stable closing reads.'})
}
