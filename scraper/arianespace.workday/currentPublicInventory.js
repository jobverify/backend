import {createHash} from 'node:crypto'
import {readNativeDocument,activeHead,activeRecruitmentNavigationDeclarations} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const source='arianespace',career='https://www.arianespace.com/careers/',board='https://talent.arianespace.com/jobs'
const check=(ok,message)=>{if(!ok)throw Error('[arianespace] '+message)}
const one=(items,message)=>{check(items.length===1,message);return items[0]}
const digest=value=>createHash('sha256').update(value).digest('hex')
const activeFrame=node=>node.activeFrame||!node.inert&&node.children.some(child=>typeof child!=='string'&&activeFrame(child))
const document=(html,title)=>{
 check(JSON.stringify(activeHead(html).titles)===JSON.stringify([title]),'current publisher identity changed')
 const doc=readNativeDocument(html)
 check(!activeFrame(doc.nodes(n=>n.tag==='root')[0]),'additional active recruitment frame unresolved')
 check(activeRecruitmentNavigationDeclarations(html).every(item=>[career,board].includes(item.href)),'additional active recruitment navigation handoff unresolved')
 return doc
}
const checkHandoffs=(doc,base)=>{
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  let url;try{url=new URL(node.attrs.href,base)}catch{continue}
  if(!['https:','http:'].includes(url.protocol))continue
  url.hash=''
  const label=doc.text(node),known=[career,board].includes(url.href)
  const openingPath=/\/(?:jobs?|careers?|vacancies|openings?)(?:\/|$)/i.test(url.pathname)
  const openingLabel=/\b(?:open positions|open roles|other openings|job offers|view all jobs|offres d'emploi)\b/i.test(label)
  check(known||!openingPath&&!openingLabel,'additional public recruitment handoff or vacancy inventory unresolved')
 }
}
export const readCurrentArianespaceBinding=html=>{
 const doc=document(html,'Propel your career to new horizons')
 checkHandoffs(doc,career)
 check(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='JOIN THE EUROPEAN SPACE ADVENTURE').length===1,'current employer careers heading changed')
 const links=doc.nodes(n=>n.tag==='a'&&doc.text(n)==='Discover our job offers')
 check(links.length===1&&new URL(links[0].attrs.href,career).href===board,'current public openings handoff changed')
 return {officialURL:career,nativeURL:board,label:'Discover our job offers'}
}
export const readCurrentArianespaceEmpty=html=>{
 const doc=document(html,"Offres d'emploi disponibles - Arianespace")
 checkHandoffs(doc,board)
 check(doc.nodes(n=>n.tag==='a'&&n.attrs.href==='http://www.arianespace.com'&&doc.text(n)==='arianespace.com').length>0,'native employer reciprocal home binding missing')
 const frame=one(doc.nodes(n=>n.tag==='turbo-frame'&&n.attrs.id==='jobs_list'),'one native jobs frame required')
 check(!frame.attrs.src,'deferred jobs frame unresolved')
 check(doc.nodes(n=>n.attrs?.['data-section-name']==='jobs').length===1,'additional native inventory section unresolved')
 const form=one(doc.nodes(n=>n.tag==='form'&&n.attrs.id==='blocks-jobs-filters-form',frame),'native unfiltered search form missing')
 check(form.attrs.method==='get'&&form.attrs.action==='/jobs'&&form.attrs['data-turbo-frame']==='jobs_list','native filter contract changed')
 const query=one(doc.nodes(n=>n.tag==='input'&&n.attrs.name==='query',form),'native unfiltered query control missing')
 check(!query.attrs.value,'filtered inventory cannot qualify empty')
 const selected=doc.nodes(n=>n.tag==='option'&&Object.hasOwn(n.attrs,'selected')&&n.attrs.value,form)
 check(selected.length===0,'selected country, department or remote filter cannot qualify empty')
 for(const input of doc.nodes(n=>n.tag==='input'&&n.attrs.name,form)){
  check(input.attrs.name==='split_view'||!input.attrs.value,'native nonempty search filter unresolved')
 }
 check(doc.nodes(n=>n.tag==='h3'&&doc.text(n)==='Aucune offre pour le moment',frame).length===1,'current active authored empty state missing')
 check(doc.nodes(n=>n.tag==='a'&&(/\bnext\b/i.test(n.attrs.rel||'')||/\b(?:next|suivant|load more)\b/i.test(doc.text(n)))).length===0,'additional inventory pagination unresolved')
 return {employer:'Arianespace',surface:board,emptyMessage:'Aucune offre pour le moment',reportedTotal:0,unfiltered:true}
}
export const runCurrentArianespaceInventory=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[]
 const transport=createBoundedPublicCareerTransport({...options,source,allowedURL:(url,method)=>[career,board].includes(url)&&method==='GET',timeoutMs:options.sourceTimeoutMs??45000})
 const read=async url=>{check(receipts.length<4,'current read bound exceeded');const html=await transport.fetchText(url);receipts.push({requestedURL:url,status:200,bodyBytes:Buffer.byteLength(html),bodySHA256:digest(html)});return html}
 try{
  const binding=readCurrentArianespaceBinding(await read(career)),inventory=readCurrentArianespaceEmpty(await read(board))
  const closingBinding=readCurrentArianespaceBinding(await read(career)),closingInventory=readCurrentArianespaceEmpty(await read(board))
  check(JSON.stringify(binding)===JSON.stringify(closingBinding)&&JSON.stringify(inventory)===JSON.stringify(closingInventory),'closing public inventory changed')
  const jobs=[]
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source,observedAt,records:[],nativePublicRecordCount:0,nativeExtractedRecordCount:0,currentIndiaRecordCount:0,
   publicInventoryComplete:true,sourceScopeComplete:true,countryScopeComplete:true,lifecycleCleanupAllowed:true,binding,inventory,receipts},configurable:true})
  return attachInventoryEvidence(jobs,{status:'verified-empty',surface:board,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,pagesFetched:receipts.length,
   reportedTotal:0,indiaFacetCount:0,verifiedAt:observedAt,reason:'current-official-careers-handoff-unfiltered-native-authored-empty-and-stable-closing'})
 }finally{transport.close()}
}
