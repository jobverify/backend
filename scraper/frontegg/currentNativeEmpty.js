import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentProgramProfile} from '../../scraper-support/utils/recruitmentProgramProfile.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const source='frontegg',surface='https://frontegg.com/careers'
const emptyText="We don't have any open positions at this time. Please visit again soon."
const hash=value=>createHash('sha256').update(value).digest('hex')
const requireProof=(condition,message)=>{if(!condition)throw Error('['+source+'] '+message)}
const profile=body=>recruitmentProgramProfile(parse(body,{ecmaVersion:'latest'}),{})
const profiles={
 'career-v5.js':'305caf371fbc9241270d0e5c313a425c8255bad07b5015272b352352bef77917',
 'comeet-config.js':'87477659355dae72b7ddadc46a4ea242306a28af2a26269d785573a26823563b',
 'comeet.js':'68b41b6c0f06ef0adf68aaeb600fbef0a34ae8eafc3a531b2d49c084c92a2a64',
 // The reviewed SDKs enumerate document.scripts and require an explicit
 // comeet-* widget before loading recruitment content. See SDK-review-20261220.md.
 'api.js':[
  '4fabdab1dad9ad4c833e6ce9d412d7a8e7ceded50b2ef51519171d105e88d348',
  '90723306d685dc3a348b04e91567c26680fb4864859f84978b7fff178902bb7f',
  // rc-318-10 differs from rc-317-11 only in the versionName literal.
  '222ad26bf75a7a98f6ee8ebb71c3d960f9f8bb7739632afeb7664acd3a8f42be',
 ],
}
const inlineProfiles=[
 '278221cdd265fe57db5c4c6edadc78d0df5656b4dd4e3ae92f71f39e164ab0eb',
 '3b6547ece23720c944674638ef298d139b2c639871c93bcb36d06bb7b47da470',
 '5faef37bcbdce2c341431ba56f0996587bf0c379b18153cbb80a91a6d14d2c7a',
 'b2b5ebdd74e4a4e2dc6bbf4e5e8d19c161a4da06c275dcdcb4a822e9800459a7',
 '1c64b402ca49750eedf59b5b9c3d2daba2b45bda6bb75f22297d593c3c5dcb96',
 '8a89c1ecaf0f8f8ce8277b9ec05e534d9b1af5247ae2853fe9b712976267416c',
]
const declaredPrograms=[
 '/js/signup-link-enhancer.js',
 '/_astro/WebVitals.astro_astro_type_script_index_0_lang.B4sr6Sgz.js',
 '/wp-content/themes/frontegg/js/jquery.min.js?v=8fb8fee4fc',
 '/wp-runtime/cookie-law-info-config.js?v=bbe755c54b',
 '/wp-content/plugins/cookie-law-info/legacy/public/js/cookie-law-info-public.js?v=47396413d3',
 '/wp-content/themes/frontegg/js/jquery-migrate.min.js?v=ebc1f400b9',
 '/wp-content/themes/frontegg/js/init-when-visible.js?v=55877287ed',
 '/wp-content/themes/frontegg/js/general-2.js?v=41337fce6b',
 '/wp-content/themes/frontegg/js/aos.js?v=70b4897108',
 '/wp-content/themes/frontegg/js/career-v5.js?v=189ea17bbb',
 '/wp-runtime/comeet-config.js?v=8d223cc026',
 '/wp-content/plugins/comeet-wp-plugin-Version-2.3.1/js/comeet.js?v=33807ed34c',
]
const conditional=node=>Object.keys(node.attrs).some(key=>/^(?:(?:data-|x-)?ng[-:_](?:if|show|hide|repeat|switch|class|style|include|bind)|v-(?:if|else|show|for|bind|html|text)|th-(?:if|unless|each)|[:@])/.test(key))
const unconditional=(root,target)=>{
 const visit=(node,uncertain)=>{
  const next=uncertain||node.inert||conditional(node)
  if(node===target)return !next
  for(const child of node.children)if(typeof child!=='string'){const found=visit(child,next);if(found!==null)return found}
  return null
 };return visit(root,false)===true
}
const walk=(node,visit)=>{
 if(!node||typeof node!=='object')return
 visit(node)
 for(const value of Object.values(node))if(Array.isArray(value))value.forEach(child=>walk(child,visit));else if(value&&typeof value==='object')walk(value,visit)
}

export const readCurrentFronteggPage=html=>{
 const doc=readNativeDocument(html),head=activeHead(html),root=doc.nodes(n=>n.tag==='root')[0]
 const metadata=name=>head.metas.filter(m=>m.property===name).map(m=>m.content)
 const canonicals=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 requireProof(head.titles.length===1&&head.titles[0]==='Careers at Frontegg | Open Roles in Identity & AI Security'
  &&JSON.stringify(metadata('og:site_name'))==='["Frontegg"]'&&JSON.stringify(metadata('og:url'))===JSON.stringify([surface])
  &&canonicals.length===1&&canonicals[0].attrs.href===surface
  &&doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Careers at Frontegg').length===1,'current publisher identity missing or changed')
 const lists=doc.nodes(n=>n.attrs.id==='positions'),heading=lists.length===1&&doc.nodes(n=>n.tag==='h3',lists[0])
 const wrappers=lists.length===1&&doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'comeet-outer-wrapper'),lists[0])
 const list=lists[0],stray=list?.children.filter(c=>typeof c==='string').join(' ').replace(/\s+/g,' ').trim()
 requireProof(list&&heading.length===1&&wrappers.length===1&&doc.text(heading[0])==='Current openings'
  &&doc.text(wrappers[0])===emptyText&&wrappers[0].children.every(c=>typeof c==='string')
  &&doc.nodes(()=>true,list).length===3&&['','Array'].includes(stray)
  &&[list,heading[0],wrappers[0]].every(n=>unconditional(root,n)),'active unconditional empty openings contract missing or changed')
 const rawNodes=[]
 // The SDK reads document.scripts, including scripts under hidden ancestors.
 // Active-only traversal is appropriate for the authored list, not activation.
 walk(root,node=>{if(node.tag)rawNodes.push(node)})
 requireProof(!rawNodes.some(n=>n.tag==='script'&&/^comeet-/.test(n.attrs.type||'')),'current SDK activation requires its own inventory verification')
 requireProof(!rawNodes.some(n=>n.tag==='iframe'),'additional current recruitment channel: iframe')
 for(const anchor of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  if(!/career|jobs?|vacan|recruit|comeet|positions|ashbyhq|greenhouse|lever\.co/i.test(anchor.attrs.href+' '+doc.text(anchor)))continue
  const url=new URL(anchor.attrs.href,surface)
  requireProof(url.href===surface||url.href===surface+'#positions','additional current recruitment channel or current vacancy: '+url.href)
 }
 const scripts=rawNodes.filter(n=>n.tag==='script'),external=scripts.filter(n=>n.attrs.src)
 requireProof(JSON.stringify(external.map(n=>n.attrs.src))===JSON.stringify(declaredPrograms),'additional current program or changed declared client requires review')
 const inline=scripts.filter(n=>!n.attrs.src&&n.attrs.type!=='application/ld+json')
 requireProof(JSON.stringify(inline.map(n=>profile(n.raw||'')))===JSON.stringify(inlineProfiles),'current inline program contract changed')
 for(const script of scripts.filter(n=>n.attrs.type==='application/ld+json')){
  walk(JSON.parse(script.raw),node=>requireProof(![node['@type']].flat().includes('JobPosting'),'additional current vacancy structured data'))
 }
 return {surface,publisher:'Frontegg',sectionId:'positions',heading:'Current openings',emptyText,strayArrayText:stray,
  programURLs:external.slice(-3).map(n=>new URL(n.attrs.src,surface).href),inlineProgramProfiles:inlineProfiles,
  sdkActivationNodes:0,observedRoleLinks:0,unfiltered:true}
}

// Current career code scrolls to the SSR list. The plugin loads this exact SDK;
// it embeds only declared comeet-* script widgets, absent on the current page.
// Inspect complete program ASTs, never execute retrieved code or infer an API.
export const readCurrentFronteggProgram=(body,url)=>{
 const name=new URL(url).pathname.split('/').at(-1),tree=parse(body,{ecmaVersion:'latest'}),fingerprint=recruitmentProgramProfile(tree,{})
 requireProof(profiles[name]&&[profiles[name]].flat().includes(fingerprint),'reviewed current program contract changed: '+name)
 const result={name,programProfile:fingerprint,arbitraryProgramExecution:false}
 if(name==='comeet.js'){
  const declarations=[]
  walk(tree,node=>{
   if(node.type==='AssignmentExpression'&&node.left.type==='MemberExpression'&&node.left.object.name==='js'
    &&node.left.property.name==='src'&&node.right.type==='Literal')declarations.push(node.right.value)
  })
  requireProof(declarations.length===1&&declarations[0]==='//www.comeet.co/careers-api/api.js','current SDK declaration missing')
  result.sdkURL=new URL(declarations[0],url).href
 }
 if(name==='api.js')result.activation={collection:'document.scripts',types:['comeet-applyform','comeet-social','comeet-socialform','comeet-careers'],currentNodes:0,implicitInventoryRequest:false}
 return result
}

export const runCurrentFronteggNativeEmpty=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],allowed=new Set([surface])
 requireProof(options.maxRequests==null||options.maxRequests>=10,'ten current public reads required')
 const transport=createBoundedPublicCareerTransport({source,allowedURL:(url,method)=>allowed.has(url)&&method==='GET',fetchImpl:options.fetchImpl,
  fetchText:options.fetchText,signal:options.signal,timeoutMs:options.sourceTimeoutMs??45000,requestIntervalMs:options.requestIntervalMs??1000})
 try{
  const read=async(url,script=false)=>{
   const body=await(script?transport.fetchScript(url):transport.fetchText(url))
   receipts.push({requestedURL:url,finalURL:url,status:200,format:script?'script':'page',bodyBytes:Buffer.byteLength(body),bodySHA256:hash(body)})
   return body
  }
  const snapshot=async()=>{
   const declaration=readCurrentFronteggPage(await read(surface)),programs=[]
   for(const url of declaration.programURLs){allowed.add(url);programs.push(readCurrentFronteggProgram(await read(url,true),url))}
   const sdkURL=programs.find(p=>p.sdkURL)?.sdkURL
   requireProof(sdkURL,'current declared SDK missing');allowed.add(sdkURL)
   programs.push(readCurrentFronteggProgram(await read(sdkURL,true),sdkURL))
   return {declaration,programs}
  }
  const opening=await snapshot(),closing=await snapshot()
  requireProof(JSON.stringify(opening)===JSON.stringify(closing),'current public inventory changed during closing reads')
  const jobs=[],native={source,inventoryKind:'vacancy-rows',nativePublicRecordCount:0,sourceScopeComplete:true,publicInventoryComplete:true,
   lifecycleCleanupAllowed:true,companyGlobalTotal:null,companyIndiaTotal:null,indiaRecordCount:0,observedAt,receipts,...opening}
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:native,configurable:true})
  Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{source,observedAt,requestCount:receipts.length,
   nativeRecords:0,returnedIndiaJobs:0,sourceScopeComplete:true,lifecycleCleanupAllowed:true,unresolved:[],receipts,failures:[],exclusions:[],
   nativeInventoryReads:[{kind:'current-authored-public-careers-empty',surface,reportedTotal:0}]},configurable:true})
  return attachInventoryEvidence(jobs,{status:'verified-empty',surface,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,
   pagesFetched:receipts.length,reportedTotal:0,indiaFacetCount:0,verifiedAt:observedAt,
   reason:'current-publisher-bound-unfiltered-empty-state;reviewed-declared-clients-and-inactive-SDK-widgets;stable-page-and-program-closing-reads'})
 }catch(error){
  error.recruitmentObservations={source,observedAt,requestCount:receipts.length,nativeRecords:0,returnedIndiaJobs:0,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message]};throw error
 }finally{transport.close()}
}
