import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentProgramProfile} from '../../scraper-support/utils/recruitmentProgramProfile.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'

const source='ankr',home='https://www.ankr.com/',surface='https://ankr-pbc.breezy.hr/'
const hash=value=>createHash('sha256').update(value).digest('hex')
const requireProof=(condition,message)=>{if(!condition)throw Error('['+source+'] '+message)}
const englishEmpty="Sorry, we don't currently have any open positions."
const reviewedShareProgram='a1ddde56cda606467de9871984580ec263c49cf7d7492134be9a904ed82f0a19'
const profiles={
 'polyglot.min.js':'a32e0012e84e0f3e8528500fb9fd9831e959cf62a19fb1ddacd0a5a2283cd7c7',
 'translate.breezy.js':'1603a7373bae578ac4eb5e243d37a86d08f5908ff95aa33294840c99a643b2cd',
 'index.js':'394e4336b3d121c6602b9e8c351bc6f732a232e989101c5f38f85e3aab00599f',
 'portal-behaviors.js':'9e5e7853829a3a019a0fcde0b1484f66fc238031a1a3f0168cf10b53f0ac30c2',
}
const conditional=node=>Object.keys(node.attrs).some(key=>/^(?:(?:data-|x-)?ng[-:_](?:if|show|hide|repeat|switch|class|style|include|bind)|v-(?:if|else|show|for|bind|html|text)|th-(?:if|unless|each)|[:@])/.test(key))
const unconditional=(root,target)=>{
 const visit=(node,uncertain)=>{
  const next=uncertain||node.inert||conditional(node)
  if(node===target)return !next
  for(const child of node.children)if(typeof child!=='string'){const found=visit(child,next);if(found!==null)return found}
  return null
 };return visit(root,false)===true
}
const onlyChild=(parent,child)=>parent.children.filter(c=>typeof c!=='string').length===1
 &&parent.children.includes(child)&&parent.children.every(c=>typeof c!=='string'||!c.trim())

export const readCurrentAnkrHandoff=html=>{
 const doc=readNativeDocument(html),head=activeHead(html)
 const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href&&/\b(?:careers?|jobs?|vacancies)\b|breezy\.hr|ashbyhq|greenhouse|lever\.co/i.test(doc.text(n)+' '+n.attrs.href))
 requireProof(head.titles.length===1&&head.titles[0]==='Ankr | The Fastest Web3 Infrastructure'
  &&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Ankr')&&links.length>0
  &&links.every(n=>doc.text(n)==='Careers'&&n.attrs.href===surface),'current corporate careers handoff missing or changed')
 return {officialURL:home,nativeURL:surface,bindingMethod:'runtime-current-careers-link',matchedLinks:[surface],verified:true}
}

export const readCurrentAnkrPortal=html=>{
 const doc=readNativeDocument(html),head=activeHead(html),root=doc.nodes(n=>n.tag==='root')[0],bodies=doc.nodes(n=>n.tag==='body')
 const names=doc.nodes(n=>n.tag==='h2'&&doc.hasClass(n,'company-name'))
 const canonicals=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 requireProof(bodies.length===1&&doc.hasClass(bodies[0],'breezy-portal-simple')&&doc.hasClass(bodies[0],'breezy-portal')
  &&names.length===1&&doc.text(names[0])==='Ankr PBC'&&unconditional(root,names[0])
  &&head.titles.length===1&&head.titles[0]==='Openings at Ankr PBC'
  &&head.metas.some(m=>m.name==='breezy-doc-title'&&m.content==='Ankr PBC')
  &&canonicals.length===1&&canonicals[0].attrs.href===surface,'native employer identity missing or changed')
 const localized=doc.hasClass(bodies[0],'polygotLoaded')&&doc.hasClass(bodies[0],'english')
  &&doc.nodes(n=>n.tag==='html'&&n.attrs.lang==='en').length===1
 const marker=localized?englishEmpty:'%LABEL_NO_POSITIONS%'
 const headingMarker=localized?'Our Openings':'%HEADER_OUR_OPENINGS%'
 const lists=doc.nodes(n=>doc.hasClass(n,'positions-container')),empty=doc.nodes(n=>doc.hasClass(n,'no-positions-container'))
 const headings=doc.nodes(n=>n.tag==='h2'&&doc.hasClass(n,'polygot')&&doc.text(n)===marker)
 const opening=doc.nodes(n=>n.tag==='h1'&&doc.hasClass(n,'polygot')&&doc.text(n)===headingMarker)
 requireProof(lists.length===1&&empty.length===1&&headings.length===1&&opening.length===1
  &&onlyChild(lists[0],empty[0])&&onlyChild(empty[0],headings[0])
  &&headings[0].children.every(c=>typeof c==='string')
  &&[lists[0],empty[0],headings[0],opening[0]].every(n=>unconditional(root,n)),'active unconditional empty contract missing or changed')
 if(localized){
  const visible=readVisibleNativeDocument(html,{strict:true})
  requireProof(visible.nodes(n=>n.tag==='h2'&&visible.hasClass(n,'polygot')&&visible.text(n)===englishEmpty).length===1,
   'localized empty inventory statement is not visible')
 }
 const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href),allowed=new Set([
  'https://www.ankr.com/about/our-purpose/','http://www.ankr.com/',
  'https://breezy.hr/m/portal?utm_source=Portal&utm_medium=Referral&utm_campaign=Portal',
 ])
 requireProof(links.length===3&&links.every(n=>allowed.has(new URL(n.attrs.href,surface).href))
  &&links.some(n=>new URL(n.attrs.href,surface).href==='http://www.ankr.com/'&&doc.text(n)==='View the Ankr PBC website')
  &&!doc.nodes(n=>['iframe','form','select','input','button'].includes(n.tag)||n.tag==='script'&&n.attrs.type==='application/ld+json').length,
 'additional public vacancy or channel, filter, pagination or missing corporate backlink')
 const legacyProgram=/^https:\/\/assets-cdn\.breezy\.hr\/breezy-portal\/javascripts\/v3\/(?:polyglot.min|translate.breezy|index)\.js\?v=[\w-]+$/
 const localizedProgram=/^https:\/\/assets-cdn\.breezy\.hr\/breezy-portal\/javascripts\/v3\/portal-behaviors\.js\?v=[\w-]+$/
 const programs=doc.nodes(n=>n.tag==='script'&&(localized?localizedProgram:legacyProgram).test(n.attrs.src||''))
 const declaredScripts=doc.nodes(n=>n.tag==='script'&&n.attrs.src)
 const telemetry=/^https:\/\/assets-cdn\.breezy\.hr\/breezy-portal\/javascripts\/v3\/(?:web-vitals\.iife|rum)\.js\?v=[\w-]+$/
 if(localized){
  const inline=doc.nodes(n=>n.tag==='script'&&!n.attrs.src)
  requireProof(declaredScripts.every(n=>localizedProgram.test(n.attrs.src)||telemetry.test(n.attrs.src)),
   'additional localized native program declaration requires current review')
  requireProof(programs.length===1&&Object.hasOwn(programs[0].attrs,'defer')&&!programs[0].attrs.type,
   'current localized portal behavior declaration changed')
  requireProof(inline.every(n=>n.attrs.type==='template/html'&&n.attrs.id==='popover_template'
   ||!n.attrs.type&&recruitmentProgramProfile(parse(n.raw,{ecmaVersion:'latest'}),{})===reviewedShareProgram),
   'additional inline native program declaration requires current review')
 }else{
  requireProof(declaredScripts.every(n=>legacyProgram.test(n.attrs.src)||telemetry.test(n.attrs.src)
   ||/^https:\/\/assets-cdn\.breezy\.hr\/breezy-portal\/dependencies\/20170112\/(?:jquery|tooltip|popover|smoothscroll|fancybox\/source\/jquery.fancybox.pack)\.js$/.test(n.attrs.src)
   ||n.attrs.src==='https://platform-api.sharethis.com/js/sharethis.js#property=643ef4e9c1f1cd00199ca696&product=sop'),
  'additional native program declaration requires current review')
  requireProof(programs.length===3&&programs.every(n=>!n.attrs.type||n.attrs.type==='text/javascript')
   &&programs.map(n=>new URL(n.attrs.src).pathname.split('/').at(-1)).join(',')==='polyglot.min.js,translate.breezy.js,index.js'
   &&programs[1].attrs.id==='translateScript'&&!programs[1].attrs['data-lang'],'current native program declarations changed')
 }
 const description=doc.nodes(n=>n.tag==='p'&&doc.text(n).includes('Asphere')).map(n=>doc.text(n)).join(' ')
 return {nativeURL:surface,nativePublisher:'Ankr PBC',corporateBacklinks:links.filter(n=>new URL(n.attrs.href).hostname==='www.ankr.com').map(n=>n.attrs.href),
  legalRelationshipInferred:false,descriptionExcerpt:description.slice(0,700),programURLs:programs.map(n=>n.attrs.src),
  marker,headingMarker,localizedEnglish:localized?englishEmpty:null,unfiltered:true,observedRoleLinks:0}
}

// Reviewed complete programs translate an SSR empty token and handle filters by
// URL navigation. They do not fetch a vacancy inventory. Inspect ASTs, never run
// downloaded programs. The English phrase is read from the publisher's table.
export const readCurrentAnkrProgram=(body,url)=>{
 const name=new URL(url).pathname.split('/').at(-1),tree=parse(body,{ecmaVersion:'latest'})
 requireProof(profiles[name]&&recruitmentProgramProfile(tree,{})===profiles[name],'reviewed native program contract changed: '+name)
 const result={name,programProfile:profiles[name],arbitraryProgramExecution:false}
 if(name==='translate.breezy.js'){
  const visit=node=>{
   if(!node||!node.type)return
   if(node.type==='VariableDeclarator'&&node.id.name==='TRANSLATIONS'){
    const english=node.init.properties.find(p=>p.key.name==='en')
    result.englishText=english.value.properties.find(p=>p.key.value==='%LABEL_NO_POSITIONS%').value.value
    result.englishHeading=english.value.properties.find(p=>p.key.value==='%HEADER_OUR_OPENINGS%').value.value
   }
   for(const value of Object.values(node))if(Array.isArray(value))value.forEach(visit);else if(value?.type)visit(value)
  };visit(tree)
  requireProof(result.englishText===englishEmpty&&result.englishHeading==='Our Openings','current native English empty-state translation missing')
 }
 return result
}

export const runCurrentAnkrNativeEmpty=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],allowed=new Set([home])
 requireProof(options.maxRequests==null||options.maxRequests>=6,'at least six current public reads required')
 const transport=createBoundedPublicCareerTransport({source,allowedURL:(url,method)=>allowed.has(url)&&method==='GET',fetchImpl:options.fetchImpl,
  fetchText:options.fetchText,signal:options.signal,timeoutMs:options.sourceTimeoutMs??45000,requestIntervalMs:options.requestIntervalMs??1000})
 try{
  const read=async(url,script=false)=>{
   const body=await(script?transport.fetchScript(url):transport.fetchText(url))
   receipts.push({requestedURL:url,finalURL:url,status:200,format:script?'script':'page',bodyBytes:Buffer.byteLength(body),bodySHA256:hash(body)})
   return body
  }
  const snapshot=async()=>{
   const handoff=readCurrentAnkrHandoff(await read(home));allowed.add(handoff.nativeURL)
   const declaration=readCurrentAnkrPortal(await read(handoff.nativeURL)),programs=[]
   requireProof(options.maxRequests==null||options.maxRequests>=2*(2+declaration.programURLs.length),'current public read budget is too small for matching snapshots')
   for(const url of declaration.programURLs){allowed.add(url);programs.push(readCurrentAnkrProgram(await read(url,true),url))}
   return {handoff,declaration,programs}
  }
  const opening=await snapshot(),closing=await snapshot()
  requireProof(JSON.stringify(opening)===JSON.stringify(closing),'current public inventory declaration changed during closing read')
  const emptyState={marker:opening.declaration.marker,
   englishText:opening.declaration.localizedEnglish??opening.programs.find(p=>p.name==='translate.breezy.js').englishText,
   translationEvidence:opening.declaration.localizedEnglish?'current-rendered-English-statement-and-reviewed-portal-behavior'
    :'current-declared-publisher-English-table-and-reviewed-DOMContentLoaded-program',observedRoleLinks:0,reportedTotal:0}
  const jobs=[],native={source,inventoryKind:'vacancy-rows',nativePublicRecordCount:0,sourceScopeComplete:true,publicInventoryComplete:true,
   lifecycleCleanupAllowed:true,companyGlobalTotal:null,companyIndiaTotal:null,indiaRecordCount:0,observedAt,receipts,...opening,emptyState}
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:native,configurable:true})
  Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{source,observedAt,requestCount:receipts.length,
   nativeRecords:0,returnedIndiaJobs:0,sourceScopeComplete:true,lifecycleCleanupAllowed:true,unresolved:[],receipts,failures:[],exclusions:[],
   nativeInventoryReads:[{kind:'current-bound-native-breezy-simple-portal-empty',surface,reportedTotal:0}]},configurable:true})
  return attachInventoryEvidence(jobs,{status:'verified-empty',surface,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,
   pagesFetched:receipts.length,reportedTotal:0,indiaFacetCount:0,verifiedAt:observedAt,
   reason:'current-bidirectional-employer-handoff;active-unfiltered-native-English-empty-state;reviewed-program-and-stable-closing-reads'})
 }catch(error){
  error.recruitmentObservations={source,observedAt,requestCount:receipts.length,nativeRecords:0,returnedIndiaJobs:0,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message]};throw error
 }finally{transport.close()}
}
