import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import profile from './currentPublication20261218.json' with {type:'json'}
import currentPublication from './currentPublication20261228.json' with {type:'json'}
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {createCurrentNativeReader} from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE='amantra',APPLY='mailto:careers@amantra.ai',COLLECTION='5b7baaef-20db-4073-b964-f18593ab0e60'
const publications=[profile,currentPublication]
const sha=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const need=(condition,message)=>{if(!condition)throw Object.assign(Error('Amantra current native: '+message),{failureKind:'coverage_gap',abortRetries:true})}
const one=(values,label)=>{need(values.length===1,'expected one '+label);return values[0]}
const children=node=>node.children.filter(child=>typeof child!=='string')
const descendants=(node,predicate)=>[...(predicate(node)?[node]:[]),...children(node).flatMap(child=>descendants(child,predicate))]
const fields=['uU1sDf1vu','pe_GD9PDy','u4oguBZ3m','mT_n4gv7o','IdDDF5H3t','tz6zmjGXR','dNP5QCCiB','PBeNMV6cH','oc_ibqW7_','EGyA5EBet','IutmtmGv2','HUIMFrPpx','Sx3PoQ_ko','dtd_fUmip']
const sections=[['EGyA5EBet','About us'],['IutmtmGv2','Responsibilities'],['HUIMFrPpx','Requirements'],['Sx3PoQ_ko','Preferred Qualifications'],['dtd_fUmip','How to Apply']]
// Literal labels in the independently acquired, hash-qualified native enum client.
const enums={tz6zmjGXR:{saImCMs2D:'Full-time',k8dzuqyuK:'Part-time'},PBeNMV6cH:{ag7rQIB24:'Remote',HOWMHIWZp:'On-site',Mu7dDcxWg:'Hybrid'},oc_ibqW7_:{vcMh9G7mL:'Engineering',fYwoWKCoA:'Engineering Manager',yHlqGgsEE:'Design',oJDfM1xUu:'Marketing',FXXfuSlQo:'HR Administration',vOLEcwWHC:'C-Suite Level',NrDRi7PZX:'Quality Assurance',tKa3U5OWz:'IT Support',meHsCCwBX:'Project Management',zRVYoMYMO:'BDM',AaoZIyedV:'BDE',o1xh_FE10:'Option 12'}}
const slugOf=url=>new URL(url).pathname.slice('/careers/'.length)
const rolePageTitle=(title,publication)=>publication===currentPublication?title+': Careers at Amantra':'Amantra - '+title

function nativeTree(html){return readNativeDocument(html,{sourceRanges:true})}
function visibleTree(html,doc){
 const ranges=[]
 const inspect=(node,foreign=false)=>{
  foreign||=['math','svg'].includes(node.tag)
  if(node.tag==='template'&&!foreign){ranges.push([node.sourceStart,node.sourceEnd??html.length]);return}
  children(node).forEach(child=>inspect(child,foreign))
 }
 inspect(doc.nodes(node=>node.tag==='root')[0])
 let projected=html
 for(const[start,end]of ranges.reverse())projected=projected.slice(0,start)+' '.repeat(end-start)+projected.slice(end)
 return readVisibleNativeDocument(projected,{strict:true})
}
function carriers(doc,url){
 const entries=[],data=[]
 const walk=(node,path=[],foreign=false)=>{
  foreign||=['math','svg'].includes(node.tag)
  if(node.tag==='template'&&!foreign)return
  need(!['iframe','object','embed','base'].includes(node.tag)&&!Object.keys(node.attrs).some(key=>/^on/i.test(key)),'unreviewed active element or event handler')
  if(['base','link','style','script'].includes(node.tag)){
   const attrs={...node.attrs}
   if(node.tag==='link'&&attrs.rel==='canonical'&&attrs.href===url)attrs.href='<CANONICAL>'
   const isData=node.tag==='script'&&['application/ld+json','framer/handover'].includes(attrs.type)
   if(isData){need(!foreign,'foreign data carrier');data.push(node)}
   entries.push({tag:node.tag,path,foreign,inert:node.inert===true,attrs:Object.fromEntries(Object.entries(attrs).sort(([a],[b])=>a.localeCompare(b))),...(['style','script'].includes(node.tag)?{rawSHA256:isData?'<QUALIFIED_DATA>':sha(node.raw??'')}:{})})
  }
  children(node).forEach(child=>walk(child,[...path,node.tag],foreign))
 }
 walk(doc.nodes(node=>node.tag==='root')[0])
 return{fingerprint:sha(JSON.stringify(entries)),data}
}
// This is the finite data-only handover graph, not executable JavaScript.
function handoverGraph(raw,publication){
 const graph=JSON.parse(raw);need(Array.isArray(graph)&&graph.length>0&&graph.length<=1000,'invalid native handover graph')
 const busy=new Set(),cache=new Map();let visits=0
 const decode=index=>{
  need(Number.isSafeInteger(index)&&index>=0&&index<graph.length&&++visits<5000,'invalid native graph reference')
  need(!busy.has(index),'cyclic native handover graph');if(cache.has(index))return cache.get(index)
  busy.add(index);const value=graph[index];let result
  if(typeof value==='string'||value===null||typeof value==='boolean')result=value
  else if(Array.isArray(value)){
   if(value[0]==='Map'){
    need(value.length%2===1,'invalid native map');result=new Map()
    for(let i=1;i<value.length;i+=2){const key=decode(value[i]);need(typeof key==='string'&&!result.has(key),'duplicate native map key');result.set(key,decode(value[i+1]))}
   }else result=value.map(decode)
  }else{
   need(plain(value),'unsupported native graph value');result={}
   for(const[key,ref]of Object.entries(value)){need(!['__proto__','constructor','prototype'].includes(key),'unsafe native graph key');result[key]=decode(ref)}
  }
  busy.delete(index);cache.set(index,result);return result
 }
 const decoded=decode(0),hasEmptyCurrentRoot=publication===currentPublication
 need(plain(decoded)&&isDeepStrictEqual(Object.keys(decoded),hasEmptyCurrentRoot?['0','1','2']:['0','1'])
  &&decoded[0] instanceof Map&&decoded[1] instanceof Map
  &&(!hasEmptyCurrentRoot||decoded[2] instanceof Map&&decoded[2].size===0),'native handover roots changed')
 return{graph,decoded}
}
function qualifyPage(html,url,kind,expectedPublication){
 const doc=nativeTree(html),publication=carriers(doc,url)
 const reviewed=publications.find(candidate=>(!expectedPublication||candidate===expectedPublication)
  &&candidate.fingerprints[kind].includes(publication.fingerprint))
 need(reviewed,'publisher script/style/carrier declarations changed')
 const canonical=one(doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical'),'native canonical')
 need(canonical.attrs.href===url,'canonical identity changed')
 const visible=visibleTree(html,doc),main=one(visible.nodes(node=>node.tag==='div'&&node.attrs.id==='main'),'visible native page root')
 const hydration=JSON.parse(main.attrs['data-framer-hydrate-v2'])
 need(hydration.localeId==='default'&&hydration.routeId===({home:'augiA20Il',careers:'iRq0E9Haq',detail:'EuCvzxr0v'}[kind]),'native route identity changed')
 need(one(doc.nodes(node=>node.tag==='meta'&&node.attrs.name==='framer-search-index'),'declared search index').attrs.content===reviewed.index,'declared search index changed')
 const schemas=publication.data.filter(node=>node.attrs.type==='application/ld+json').map(node=>JSON.parse(node.raw))
 need(schemas.some(schema=>schema['@type']==='Organization'&&schema.name==='Amantra AI'&&schema.url==='https://www.amantra.ai'),'native publisher identity changed')
 const graph=handoverGraph(one(publication.data.filter(node=>node.attrs.type==='framer/handover'),'data-only handover carrier').raw,reviewed)
 return{doc,visible,hydration,schemas,publication:reviewed,...graph,html}
}
function qualifyHome(html,publication){
 const page=qualifyPage(html,profile.home,'home',publication)
 const title=page.publication===currentPublication?'Enterprise AI Agents in Your Cloud or Office | Amantra':'AI Agents for Enterprise | Agentic AI Platform | Amantra'
 need(isDeepStrictEqual(activeHead(html).titles,[title]),'homepage title changed')
 need(page.visible.nodes(node=>node.tag==='a'&&new URL(node.attrs.href??'',profile.home).href===profile.careers&&page.visible.text(node)==='Careers').length>0,'visible employer careers handoff missing')
 return page
}
export function qualifyAmantraHome(html){
 const page=qualifyHome(html)
 return{url:profile.home,routeId:page.hydration.routeId}
}
export function qualifyAmantraCareers(html,publication){
 const page=qualifyPage(html,profile.careers,'careers',publication),{visible}=page
 const title=page.publication===currentPublication?'Careers at Amantra: Build Agentic AI':'Join Our AI Innovation Team | Amantra'
 need(isDeepStrictEqual(activeHead(html).titles,[title]),'careers title changed')
 need(page.decoded[0].size===0,'careers native query changed')
 const section=one(visible.nodes(node=>node.tag==='div'&&node.attrs.id==='roles'),'visible roles section')
 const container=one(descendants(section,node=>node.tag==='div'&&node.attrs['data-framer-name']==='roles'),'native role cards container')
 const cards=children(container).map(node=>{
  need(node.tag==='a'&&node.attrs['data-framer-name']==='card'&&!node.inert,'unqualified role card')
  const url=new URL(node.attrs.href,profile.careers).href,declared=profile.cards.find(card=>card.url===url)
  need(declared,'role not bound to reviewed native listing client')
  need(page.decoded[1].get('getSlugByRecordId|HpGLtCum5|default|'+declared.id)===slugOf(url),'card native collection ID mismatch')
  const own=children(node);need(own.length===2&&own[0].attrs['data-framer-name']==='div'&&own[1].attrs['data-framer-name']==='meta','native card layout changed')
  const title=visible.text(one(descendants(own[0],child=>child.tag==='h4'),'card heading'))
  const summary=visible.text(one(descendants(own[0],child=>child.tag==='p'),'card summary'))
  const allMeta=children(own[1]),meta=allMeta.filter(child=>child.attrs['data-framer-name']!=='Spacer')
  need(allMeta.length-meta.length<=1&&allMeta.filter(child=>child.attrs['data-framer-name']==='Spacer').every(child=>children(child).length===0&&!visible.text(child)),'unqualified card spacer content')
  need(meta.length===4&&meta.every(child=>child.attrs['data-framer-name']==='tag'),'native card metadata changed')
  const [department,workplaceType,location,employmentType]=meta.map(child=>visible.text(child))
  need([title,summary,department,workplaceType,location,employmentType].every(Boolean),'hidden or incomplete native card')
  return{url,id:declared.id,title,summary,department,workplaceType,location,employmentType}
 })
 need(cards.length>0&&cards.length<=profile.cards.length&&new Set(cards.map(card=>card.url)).size===cards.length,'ambiguous native advertised role set')
 need(visible.nodes(node=>node.tag==='a'&&node.attrs['data-framer-name']==='card').length===cards.length,'unaccounted native role cards')
 return{cards,declaredCount:5,countMatched:cards.length===5,graph:page.graph}
}
function qualifyIndex(body,cards,publication){
 const index=JSON.parse(body);need(plain(index)&&Object.keys(index).length<=1000,'native search index shape changed')
 for(const card of cards){const path=new URL(card.url).pathname,record=index[path];need(plain(record)&&record.url===path&&record.title===rolePageTitle(card.title,publication)&&isDeepStrictEqual(record.h1,[card.title]),'search index role identity mismatch')}
 return{unadvertisedIndexPaths:Object.keys(index).filter(key=>key.startsWith('/careers/')&&!cards.some(card=>new URL(card.url).pathname===key)).sort(),nativeCareersIndex:Object.fromEntries(Object.entries(index).filter(([key])=>key==='/careers'||key.startsWith('/careers/')))}
}
const expectedQuery=slug=>({from:COLLECTION,select:fields.map(name=>({collection:'EuCvzxr0v',name,type:'Identifier'})),where:{type:'BinaryOperation',operator:'==',left:{type:'TypeCast',value:{type:'Identifier',name:'u4oguBZ3m',collection:'EuCvzxr0v'},dataType:'STRING'},right:{type:'LiteralValue',value:slug}}})
function richText(value){
 need(plain(value)&&isDeepStrictEqual(Object.keys(value).sort(),['collectionId','pointer'])&&value.collectionId===COLLECTION+'default'&&typeof value.pointer==='string','native rich text reference changed')
 let count=0
 const text=(node,depth=0)=>{
  need(Array.isArray(node)&&depth<=40&&++count<=5000,'invalid native rich text tree')
  if(node[0]===5){need(node.length===2&&typeof node[1]==='string','invalid native text leaf');return node[1]}
  if(node[0]===1)return node.slice(1).map(child=>text(child,depth+1)).join(' ')
  if(node[0]===2){need(node.length===3&&isDeepStrictEqual(node[1],{openInNewTab:false,smoothScroll:false,relValues:[],motionChild:true,nodeId:'HpGLtCum5',scopeId:'contentManagement'}),'unreviewed native rich text link');return text(node[2],depth+1)}
  need(node[0]===4&&['ul','ol','li','p','a','strong','em','span','br'].includes(node[1]),'unqualified native criteria media or markup')
  need(node[2]===null||plain(node[2])&&Object.entries(node[2]).every(([key,value])=>key==='dir'&&value==='auto'||key==='data-preset-tag'&&value==='p'),'unreviewed native criteria attributes')
  return node.slice(3).map(child=>text(child,depth+1)).join(' ')
 }
 return norm(text(JSON.parse(value.pointer)))
}
function dateValue(value,stamp,closing=false){
 if(value==='')return null
 const match=/^(January|February|March|April|May|June|July|August|September|October|November|December) ([1-9]|[12]\d|3[01]), (20\d{2})$/.exec(value)
 need(match,'unqualified original role date')
 const month=['January','February','March','April','May','June','July','August','September','October','November','December'].indexOf(match[1])+1
 const iso=match[3]+'-'+String(month).padStart(2,'0')+'-'+match[2].padStart(2,'0'),parsed=new Date(iso+'T00:00:00.000Z')
 need(!Number.isNaN(parsed.valueOf())&&parsed.toISOString().slice(0,10)===iso,'invalid native calendar date')
 need(closing?iso>=stamp.slice(0,10):iso<=stamp.slice(0,10),'expired or future native role date')
 return iso
}
function criteriaMarkup(node,html,vocabulary=profile.criteriaAttributes){
 const walk=current=>{
  const allowed=vocabulary[current.tag]
  need(allowed&&!current.inert&&Object.entries(current.attrs).every(([key,value])=>allowed[key]?.includes(value)),'unqualified rendered criteria media, CSS, or attributes')
  children(current).forEach(walk)
 }
 walk(node);need(Number.isSafeInteger(node.sourceStart)&&Number.isSafeInteger(node.sourceEnd),'missing native criteria source range')
 return html.slice(node.sourceStart,node.sourceEnd)
}
export function qualifyAmantraDetail(html,card,stamp,publication){
 const page=qualifyPage(html,card.url,'detail',publication),{visible,hydration,decoded}=page,slug=slugOf(card.url)
 need(isDeepStrictEqual(activeHead(html).titles,[rolePageTitle(card.title,page.publication)]),'detail title identity mismatch')
 need(hydration.collectionItemId===card.id&&isDeepStrictEqual(hydration.pathVariables,{u4oguBZ3m:slug}),'detail native collection identity mismatch')
 need(decoded[0].size===1,'unexpected native detail queries')
 const [key,rows]=[...decoded[0]][0];need(key.endsWith('default'),'native query locale changed')
 const query=JSON.parse(key.slice(0,-7));need(isDeepStrictEqual(query,expectedQuery(slug)),'native own-role query changed')
 const model=one(rows,'own native role');need(plain(model)&&isDeepStrictEqual(Object.keys(model).sort(),[...fields].sort()),'selected native role fields changed')
 const values={}
 for(const field of fields){
  const item=model[field],type=enums[field]?'enum':sections.some(([key])=>key===field)&&field!=='EGyA5EBet'?'richtext':'string'
  if(field==='Sx3PoQ_ko'&&item===null){values[field]='';continue}
  need(plain(item)&&isDeepStrictEqual(Object.keys(item).sort(),['type','value'])&&item.type===type,'native role type changed')
  if(type==='richtext')values[field]=richText(item.value)
  else{need(typeof item.value==='string','native role text missing');values[field]=type==='enum'?enums[field][item.value]:item.value;need(typeof values[field]==='string','unknown native enum')}
 }
 need(values.u4oguBZ3m===slug&&values.uU1sDf1vu===card.title&&values.pe_GD9PDy===card.summary,'list/detail title or summary conflict')
 for(const[field,name]of [['tz6zmjGXR','employmentType'],['PBeNMV6cH','workplaceType'],['oc_ibqW7_','department'],['dNP5QCCiB','location']])need(norm(values[field])===card[name],'list/detail '+name+' conflict')
 const bare=card.url.replace('https://www.','https://'),schema=one(page.schemas.flatMap(value=>Array.isArray(value['@graph'])?value['@graph']:[]).filter(value=>value['@type']==='JobPosting'),'native JobPosting')
 need(isDeepStrictEqual(Object.keys(schema).sort(),['@type','@id','title','description',...(values.mT_n4gv7o?['datePosted']:[]),'hiringOrganization','jobLocation','url'].sort()),'unreviewed native JobPosting fields')
 need(schema['@id']===bare+'#jobposting'&&schema.url===bare&&schema.title===card.title&&schema.description===card.summary&&(schema.datePosted??'')===values.mT_n4gv7o,'native structured role identity/date conflict')
 need(isDeepStrictEqual(schema.hiringOrganization,{'@type':'Organization',name:'Amantra',sameAs:'https://amantra.ai'})&&isDeepStrictEqual(schema.jobLocation,{'@type':'Place',address:{'@type':'PostalAddress',addressLocality:card.location}}),'native employer or role locality conflict')
 const root=one(visible.nodes(node=>node.tag==='div'&&node.attrs['data-framer-name']==='Rich text'),'complete native criteria root'),blocks=children(root)
 criteriaMarkup(one(page.doc.nodes(node=>node.tag==='div'&&node.attrs['data-framer-name']==='Rich text'),'original complete criteria root'),html,profile.criteriaLayoutAttributes)
 need(blocks.length===6,'unaccounted native criteria section')
 const rendered=sections.map(([field,label],index)=>{
  const block=blocks[index],parts=children(block)
  need(block.tag==='div'&&block.attrs['data-framer-name']===String(index+1).padStart(2,'0')&&parts.length===2,'native criteria section layout changed')
  need(parts[0].attrs['data-framer-name']==='Heading'&&visible.text(parts[0])===label,'native criteria heading missing')
  const native=parts[1];need(native.attrs['data-framer-name']===label&&native.attrs['data-framer-component-type']==='RichTextContainer','native criteria field missing')
  need(one(visible.nodes(node=>node.attrs['data-framer-name']===label&&node.attrs['data-framer-component-type']==='RichTextContainer'),'visible '+label)===native,'criteria visibility changed')
  const original=one(page.doc.nodes(node=>node.attrs['data-framer-name']===label&&node.attrs['data-framer-component-type']==='RichTextContainer'),'original '+label)
  const rawHTML=criteriaMarkup(original,html),text=visible.text(native)
  need(norm(text)===norm(values[field]),'complete rendered/native criteria mismatch: '+label)
  need(label==='Preferred Qualifications'||text.length>=30,'incomplete native criteria: '+label)
  return{field,label,text,rawHTML}
 })
 need(blocks[5].tag==='a'&&blocks[5].attrs.href===APPLY&&visible.text(blocks[5])==='Apply by email','native criteria application declaration changed')
 const apply=visible.nodes(node=>node.tag==='a'&&node.attrs['data-framer-name']==='Apply by email')
 need(apply.length===2&&apply.every(node=>node.attrs.href===APPLY&&visible.text(node)==='Apply by email'),'current application destination mismatch')
 // Only source-native India or this exact Indian city qualifies the five reviewed cards.
 need(card.location==='India'||card.location==='Indore'&&card.workplaceType==='On-site','native role country remains unknown')
 const countryEvidence={basis:card.location==='India'?'explicit-native-country':'exact-native-indian-city',nativeLocation:card.location,country:'India',inferred:card.location!=='India',sourceUrl:card.url}
 const postingDate=dateValue(values.mT_n4gv7o,stamp),closingDate=dateValue(values.IdDDF5H3t,stamp,true)
 const description=rendered.map(section=>'<h2>'+section.label+'</h2>'+section.rawHTML).join('\n')
 return{source:SOURCE,company:'Amantra',companyName:'Amantra',companyDomain:'amantra.ai',companyCareerPage:profile.careers,atsPlatform:'official-company-careers',
  title:card.title,department:card.department,location:card.location,city:card.location==='Indore'?'Indore':null,country:'India',countryEvidence,sourceCountryEvidence:countryEvidence,
  jobId:card.id,requisitionId:card.id,sourceUrl:card.url,applyUrl:APPLY,link:APPLY,employmentType:card.employmentType,workplaceType:card.workplaceType,
  postingDate,closingDate,jobDescription:description,sourceDescription:description,sourceDetailComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:stamp,
  sourceNativeRole:{card,query,model,hydration,schema,graph:page.graph,criteria:rendered,nativeDates:{posting:values.mT_n4gv7o,closing:values.IdDDF5H3t}}}
}
function completionGuard(options){
 const started=performance.now(),budget=options.sourceTimeoutMs??180000,signal=options.signal
 need(Number.isSafeInteger(budget)&&budget>0&&budget<=180000,'invalid source deadline')
 const reason=new DOMException('amantra source deadline exceeded','TimeoutError')
 const guard={notified:false,check(){signal?.throwIfAborted();if(performance.now()-started>=budget)throw reason},
  async publish(audit){
   guard.check()
   if(!options.onAudit)return
   guard.notified=true
   let result
   try{result=options.onAudit(structuredClone(audit))}catch(error){guard.check();throw error}
   // Own the returned rejection before a synchronous callback cancellation or
   // elapsed-budget checkpoint can throw and leave this promise unobserved.
   const pending=Promise.resolve(result);pending.catch(()=>{})
   guard.check()
   await new Promise((resolve,reject)=>{
    let settled=false
    const finish=(fn,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);fn(value)}
    const abort=()=>finish(reject,signal.reason)
    const timer=setTimeout(()=>finish(reject,signal?.aborted?signal.reason:reason),Math.max(1,budget-(performance.now()-started)))
    signal?.addEventListener('abort',abort,{once:true})
    pending.then(value=>finish(resolve,value),error=>finish(reject,error))
    if(signal?.aborted)abort()
   }).catch(error=>{guard.check();throw error})
   guard.check()
  },
  failureAudit(audit){
   if(guard.notified||!options.onAudit)return
   guard.notified=true
   // Diagnostics cannot replace an already-known transport/qualification error
   // or delay its propagation. Caller cancellation still wins after invocation.
   try{Promise.resolve(options.onAudit(structuredClone(audit))).catch(()=>{})}catch{}
  },
 }
 return guard
}
async function finish(jobs,audit,reader,completion){
 Object.assign(audit,reader?reader.stats():{requests:0,decodedBytes:0,receipts:[]})
 attachInventoryEvidence(jobs,{status:'coverage-gap',firstParty:true,surface:profile.careers,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:audit.requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:audit.verifiedAt,reason:'Current advertised roles only; unadvertised native index records and company-wide inventory remain unqualified'})
 attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:audit.observedRecordCount,observedVacancyCount:audit.observedRecordCount,sourceScopeComplete:false})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:audit})
 await completion.publish(audit);completion.check();reader?.check();return jobs
}
export async function runCurrentAmantra(options={}){
 options.signal?.throwIfAborted()
 need(options.maxJobs===undefined||options.maxJobs===null||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid maxJobs')
 need(options.roleUrlsToFetch===undefined||options.roleUrlsToFetch===null||Array.isArray(options.roleUrlsToFetch)&&options.roleUrlsToFetch.every(url=>profile.cards.some(card=>card.url===url))&&new Set(options.roleUrlsToFetch).size===options.roleUrlsToFetch.length,'unbound requested role subset')
 const stamp=(options.now??(()=>new Date().toISOString()))();need(typeof stamp==='string'&&!Number.isNaN(Date.parse(stamp)),'invalid collection clock')
 const completion=completionGuard(options)
 const audit={source:SOURCE,publication:'current-employer-declared-Framer',verifiedAt:stamp,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,declaredBoardComplete:false,observedRecordCount:0,unadvertisedIndexPaths:[],holds:[],snapshots:[],details:[]}
 if(options.maxJobs===0||options.roleUrlsToFetch?.length===0)return finish([],audit,null,completion)
 const publicationAssets=publications.flatMap(({index,programs})=>[index,...programs.map(({url})=>url)])
 const allowed=new Set([profile.careers,...publicationAssets,...profile.cards.map(card=>card.url)])
 const reader=createCurrentNativeReader(options,{source:SOURCE,admitted:[[profile.home,'html']],learnedURL:url=>allowed.has(url)})
 const read=async(url,kind)=>{if(url!==profile.home)reader.allow(url,kind);return reader.read(url)}
 let publication
 const snapshot=async phase=>{
  const home=await read(profile.home,'html');publication=qualifyHome(home.body,publication).publication
  const careers=await read(profile.careers,'html'),listing=qualifyAmantraCareers(careers.body,publication),programs=[]
  for(const program of publication.programs){const packet=await read(program.url,'javascript');need(packet.sha256===program.sha256&&Buffer.byteLength(packet.body)===program.bytes,'native client changed: '+program.url);programs.push({url:packet.url,sha256:packet.sha256})}
  const index=await read(publication.index,'json'),indexed=qualifyIndex(index.body,listing.cards,publication)
  const result={phase,home:{sha256:home.sha256},careers:{sha256:careers.sha256,rawHTML:careers.body},listing,programs,index:{sha256:index.sha256,...indexed}}
  audit.snapshots.push(result);return result
 }
 const detail=async(card,phase)=>{
  const packet=await read(card.url,'html'),record={phase,url:card.url,sha256:packet.sha256,rawHTML:packet.body};audit.details.push(record)
  try{const job=qualifyAmantraDetail(packet.body,card,stamp,publication);record.qualified=true;return job}
  catch(error){record.qualified=false;record.hold=error.message;audit.holds.push({phase,url:card.url,reason:error.message});return null}
 }
 const jobs=[]
 try{
  const opening=await snapshot('opening');audit.observedRecordCount=opening.listing.cards.length;audit.unadvertisedIndexPaths=opening.index.unadvertisedIndexPaths
  let selected=opening.listing.cards.filter(card=>!options.roleUrlsToFetch||options.roleUrlsToFetch.includes(card.url))
  if(Number.isSafeInteger(options.maxJobs))selected=selected.slice(0,options.maxJobs)
  const opened=new Map()
  for(const card of selected){const job=await detail(card,'opening');if(job)opened.set(card.url,job)}
  const closing=await snapshot('closing'),closed=new Map()
  for(const card of selected){
   const current=closing.listing.cards.find(row=>row.url===card.url)
   if(!isDeepStrictEqual(current,card)){audit.holds.push({phase:'closing',url:card.url,reason:'advertised card disappeared or changed'});continue}
   const job=await detail(current,'closing'),prior=opened.get(card.url)
   if(job&&prior&&isDeepStrictEqual(job,prior))closed.set(card.url,job)
   else if(job&&prior)audit.holds.push({phase:'closing',url:card.url,reason:'complete own-role payload changed'})
  }
  const finalPage=await read(profile.careers,'html'),finalList=qualifyAmantraCareers(finalPage.body,publication),finalIndex=await read(publication.index,'json'),indexed=qualifyIndex(finalIndex.body,finalList.cards,publication)
  audit.snapshots.push({phase:'final',careers:{sha256:finalPage.sha256,rawHTML:finalPage.body},listing:finalList,index:{sha256:finalIndex.sha256,...indexed}})
  audit.unadvertisedIndexPaths=[...new Set([...audit.unadvertisedIndexPaths,...indexed.unadvertisedIndexPaths])].sort()
  for(const [url,job]of closed){if(isDeepStrictEqual(finalList.cards.find(card=>card.url===url),job.sourceNativeRole.card))jobs.push(job);else audit.holds.push({phase:'final',url,reason:'advertised card disappeared or changed after detail closure'})}
  audit.declaredBoardComplete=opening.listing.countMatched&&closing.listing.countMatched&&finalList.countMatched&&jobs.length===opening.listing.cards.length&&audit.holds.length===0
  return await finish(jobs,audit,reader,completion)
 }catch(error){
  if(options.signal?.aborted)throw options.signal.reason
  Object.assign(audit,reader.stats());audit.error={message:error?.message??String(error),name:error?.name??typeof error,...(error?.status!==undefined?{status:error.status}:{})}
  completion.failureAudit(audit);if(options.signal?.aborted)throw options.signal.reason
  if(error&&typeof error==='object'&&Object.isExtensible(error)){error.nativeCollectionEvidence=audit;error.abortRetries=true}
  throw error
 }finally{reader.close()}
}
