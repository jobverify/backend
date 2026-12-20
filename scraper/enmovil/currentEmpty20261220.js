import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const CURRENT_TITLE='AI Supply Chain Planning & Logistics Platform | Enmovil'
const CAREERS='https://www.enmovil.ai/careers'
const requireProof=(ok,message)=>{if(!ok)throw Error('Enmovil current empty careers proof: '+message)}
const walk=(node,visit,parent=null)=>{visit(node,parent);for(const child of node.children||[])if(typeof child!=='string')walk(child,visit,node)}
const hasRoleType=value=>{
 if(!value||typeof value!=='object')return false
 if(Array.isArray(value))return value.some(hasRoleType)
 const type=value['@type'],types=Array.isArray(type)?type:[type]
 return types.some(t=>typeof t==='string'&&/(?:^|[/#:])JobPosting$/i.test(t))
  ||Object.values(value).some(hasRoleType)
}

export const isCurrentEnmovilHomepage=html=>{
 const titles=activeHead(html).titles
 return titles.length===1&&titles[0]===CURRENT_TITLE
}

// This proves the authored, configured careers surface only. Static visibility
// covers native attributes and supported inline/style rules; scripts never run.
export function qualifyCurrentEmptyCareers(page,exposesPublicJobs){
 requireProof(page.status===200&&page.url.replace(/\/$/,'')===CAREERS,'careers status or URL changed')
 const html=page.html,head=activeHead(html)
 requireProof(head.titles.length===1&&head.titles[0]==='Careers at Enmovil | Enmovil','careers title changed')
 requireProof(!exposesPublicJobs(html),'public jobs contradiction')
 const raw=readNativeDocument(html),root=raw.nodes(n=>n.tag==='root')[0]
 walk(root,node=>{
  if(node.tag!=='script'||!['application/ld+json','application/json'].includes(node.attrs.type?.split(';')[0].trim().toLowerCase()))return
  let value
  try{value=JSON.parse(node.raw||'')}catch{throw Error('Enmovil current empty careers proof: malformed structured data')}
  requireProof(value&&typeof value==='object'&&!hasRoleType(value),'structured JobPosting or unqualified data contradicts empty careers')
 })
 const visible=readVisibleNativeDocument(html,{strict:true}),parents=new Map(),visibleRoot=visible.nodes(n=>n.tag==='root')[0];qualifyNativeRecruitingDeclarations(visible,page)
 walk(visibleRoot,(node,parent)=>parents.set(node,parent))
 const within=(node,ancestor)=>{for(let n=node;n;n=parents.get(n))if(n===ancestor)return true;return false}
 const ordinaryAncestors=node=>{for(let n=parents.get(node);n;n=parents.get(n))if(!['root','html','head','body','main','section','div'].includes(n.tag))return false;return true}
 const canonical=visible.nodes(n=>n.tag==='link'&&n.attrs.rel?.toLowerCase()==='canonical')
 requireProof(canonical.length===1&&canonical[0].attrs.href===CAREERS&&ordinaryAncestors(canonical[0]),'careers canonical context changed')
 const mains=visible.nodes(n=>n.tag==='main'),headings=visible.nodes(n=>n.tag==='h1')
 requireProof(mains.length===1&&headings.length===1&&within(headings[0],mains[0])&&ordinaryAncestors(headings[0])
  &&visible.text(headings[0])==='No open roles right now.','visible unfiltered empty heading changed')
 const descriptions=visible.nodes(n=>n.tag==='p'&&within(n,mains[0])&&ordinaryAncestors(n)
  &&visible.text(n)==="We aren't advertising open positions at the moment. To work with us, write with a short note and a link to your work.")
 requireProof(descriptions.length===1,'visible authored empty careers description changed')
 const contacts=visible.nodes(n=>n.tag==='a'&&within(n,mains[0])&&n.attrs.href==='mailto:careers@enmovil.ai?subject=Careers%20at%20Enmovil'
  &&visible.text(n)==='Write to us')
 requireProof(contacts.length===1,'general-interest careers contact changed')
 return html
}

export function attachCurrentEmptyProof(pages){
 const jobs=[]
 Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:'enmovil',
  scope:'configured-first-party-careers-authored-empty',configuredCareersScopeComplete:true,
  companyScopeComplete:false,lifecycleCleanupAllowed:false,pages}})
 return attachInventoryEvidence(jobs,{status:'verified-empty',surface:CAREERS,firstParty:true,
  listingComplete:true,pagesFetched:pages.length,reportedTotal:0,indiaFacetCount:0,
  lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),
  reason:'configured-careers-authored-empty; opening-and-closing-identical; company-scope-not-established'})
}

// An authored empty message cannot override a published role identity, a
// role-detail control or an unread recruiting frame. These declarations are
// retained as unqualified evidence; no destination is fetched or inferred.
function qualifyNativeRecruitingDeclarations(document,page){
 const declarations=[]
 for(const node of document.nodes(n=>Object.keys(n.attrs).some(key=>/^data-(?:job|vacancy|opening|requisition|role)(?:-?id|-reference)$/i.test(key))
  ||['a','button'].includes(n.tag)&&/\b(?:(?:view|see|explore|read|show)\s+(?:the\s+)?(?:role|job|vacancy|opening|position)(?:\s+details)?|(?:role|job|vacancy|opening|position)\s+details)\b/i.test(document.text(n)))){
  declarations.push({kind:'native-role-declaration',tag:node.tag,attributes:{...node.attrs},text:document.text(node)})
 }
 const recruiting=/\b(?:careers?|jobs?|vacanc(?:y|ies)|recruit(?:ment|ing)?|open(?:ings?|[-_\s]+roles?|[-_\s]+positions?))\b/i
 for(const frame of document.frames()){
  const labels=['title','aria-label','name','src'].map(key=>frame.attrs[key]||'').join(' ')
  if(recruiting.test(labels))declarations.push({kind:'unread-recruiting-frame',tag:frame.tag,attributes:{...frame.attrs}})
 }
 if(declarations.length)throw Object.assign(Error('Enmovil current empty careers proof: unqualified native recruiting declaration contradicts empty careers'),{
  nativeCollectionEvidence:{source:'enmovil',configuredCareersScopeComplete:false,companyScopeComplete:false,
   lifecycleCleanupAllowed:false,pages:[page],unqualifiedRecruitingDeclarations:declarations},
 })
}
