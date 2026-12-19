import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const source='appwrite',surface='https://appwrite.io/company',emptyText='No open roles right now.'
const requireProof=(condition,message)=>{if(!condition)throw Error('['+source+'] '+message)}
const hash=value=>createHash('sha256').update(value).digest('hex')
const literal=node=>node?.type==='Literal'?node.value:node?.type==='TemplateLiteral'&&!node.expressions.length?node.quasis[0].value.cooked:undefined
const property=(node,name)=>{
 const values=node?.type==='ObjectExpression'?node.properties.filter(p=>p.type==='Property'&&!p.computed&&!p.method&&(p.key.name||literal(p.key))===name):[]
 return values.length===1?values[0].value:null
}
const member=(node,name)=>node?.type==='MemberExpression'&&!node.computed&&!node.optional&&node.property.name===name&&node.object.type==='Identifier'

export const readCurrentAppwriteCareersPage=html=>{
 const head=activeHead(html),doc=readNativeDocument(html)
 requireProof(head.titles.length===1&&head.titles[0]==='Company · Appwrite'
  &&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Appwrite')
  &&head.metas.some(m=>m.property==='og:url'&&m.content===surface),'current company publisher identity missing')
 const careers=doc.nodes(n=>n.tag==='section'&&n.attrs.id==='careers')
 requireProof(careers.length===1,'active careers section missing')
 const section=careers[0]
 requireProof(doc.nodes(n=>/^h[1-6]$/.test(n.tag)&&doc.text(n)==='Open roles',section).length===1
  &&doc.nodes(n=>n.tag==='p'&&doc.text(n)===emptyText,section).length===1,'current authored careers empty state missing')
 requireProof(!doc.nodes(n=>['a','iframe','form','ul','ol'].includes(n.tag)||Object.hasOwn(n.attrs,'data-page'),section).length,'additional current recruitment channel in careers section')
 for(const anchor of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  if(!/career|jobs?|vacan|recruit|open.roles|ashbyhq|greenhouse|lever\.co|breezy\.hr/i.test(anchor.attrs.href+' '+doc.text(anchor)))continue
  const url=new URL(anchor.attrs.href,surface)
  requireProof(url.href===surface+'#careers','additional current recruitment channel: '+url.href)
 }
 const modules=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='modulepreload'
  &&/^https:\/\/cdn\.appwrite\.io\/assets\/company-[\w-]+\.js$/.test(n.attrs.href||''))
 requireProof(modules.length===1,'current company module declaration missing')
 return {surface,moduleURL:modules[0].attrs.href,sectionId:'careers',heading:'Open roles',emptyText}
}

// Inspect the declared module as syntax only. Its public component must render
// the same careers section directly from one const array with no mutation or
// alias references; a phrase or an unused empty array cannot certify a list.
export const readCurrentAppwriteCareersModule=body=>{
 const tree=parse(body,{ecmaVersion:'latest',sourceType:'module'}),nodes=[],parents=new WeakMap()
 const walk=(node,parent)=>{
  if(!node||typeof node.type!=='string')return
  nodes.push(node);parents.set(node,parent)
  for(const value of Object.values(node))if(Array.isArray(value))value.forEach(child=>walk(child,node));else if(value&&typeof value.type==='string')walk(value,node)
 };walk(tree,null)
 const descendants=(root,predicate)=>nodes.filter(n=>n.start>=root.start&&n.end<=root.end&&predicate(n))
 const declarations=tree.body.filter(n=>n.type==='VariableDeclaration').flatMap(n=>n.declarations)
 const binding=name=>{const found=declarations.filter(n=>n.id.type==='Identifier'&&n.id.name===name);return found.length===1?found[0]:null}
 const namedFunction=name=>{const found=tree.body.filter(n=>n.type==='FunctionDeclaration'&&n.id?.name===name);return found.length===1?found[0]:null}
 const exports=tree.body.filter(n=>n.type==='ExportNamedDeclaration').flatMap(n=>n.specifiers)
 const exportName=name=>{const found=exports.filter(n=>n.exported.name===name);return found.length===1?found[0].local.name:null}
 const loader=binding(exportName('loader'))?.init
 requireProof(loader?.type==='ArrowFunctionExpression'&&loader.body.type==='BlockStatement'&&loader.body.body.length===0,'current company loader is not empty')
 const wrapper=namedFunction(exportName('component')),call=wrapper?.body.body.length===1&&wrapper.body.body[0].type==='ReturnStatement'&&wrapper.body.body[0].argument
 const component=call?.type==='CallExpression'&&call.arguments[0]?.type==='Identifier'?namedFunction(call.arguments[0].name):null
 requireProof(component&&call.arguments[1]?.type==='ObjectExpression'&&!call.arguments[1].properties.length,'current company component binding unresolved')
 const conditions=descendants(component,n=>n.type==='ConditionalExpression'
  &&descendants(n.consequent,value=>literal(value)===emptyText).length===1)
 requireProof(conditions.length===1,'current careers conditional missing')
 const condition=conditions[0],check=condition.test
 requireProof(check.type==='BinaryExpression'&&check.operator==='==='&&literal(check.right)===0&&member(check.left,'length'),'native careers array condition unresolved')
 const name=check.left.object.name,array=binding(name)
 requireProof(array&&parents.get(array).kind==='const'&&array.init?.type==='ArrayExpression'&&array.init.elements.length===0,'native careers array is not empty')
 const maps=descendants(condition.alternate,n=>n.type==='CallExpression'&&member(n.callee,'map')&&n.callee.object.name===name)
 requireProof(maps.length===1,'native careers list renderer missing')
 const allowedReferences=new Set([array.id,check.left.object,maps[0].callee.object])
 requireProof(nodes.filter(n=>n.type==='Identifier'&&n.name===name).every(n=>allowedReferences.has(n)),'native careers array has additional references')
 requireProof(!nodes.some(n=>['CallExpression','NewExpression'].includes(n.type)&&n.callee.type==='Identifier'&&['eval','Function'].includes(n.callee.name)),'dynamic current module scope unresolved')
 let section=condition
 while(section&&!(section.type==='CallExpression'&&literal(section.arguments[0])==='section'))section=parents.get(section)
 const id=section&&property(section.arguments[1],'id')
 requireProof(member(id,'careers')&&literal(property(binding(id.object.name)?.init,'careers'))==='careers'
  &&descendants(section,n=>literal(n)==='Open roles').length===1,'native careers renderer section binding missing')
 return {arrayLength:0,arrayBinding:name,component:component.id.name,sectionId:'careers',loaderEmpty:true,unaliasedConstArray:true,arbitraryProgramExecution:false}
}

export const runCurrentAppwriteCareers=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],allowed=new Set([surface])
 requireProof(options.maxRequests==null||options.maxRequests>=4,'four current public reads required')
 const transport=createBoundedPublicCareerTransport({source,allowedURL:(url,method)=>allowed.has(url)&&method==='GET',fetchImpl:options.fetchImpl,
  fetchText:options.fetchText,signal:options.signal,timeoutMs:options.sourceTimeoutMs??45000,requestIntervalMs:options.requestIntervalMs??1000})
 try{
  const read=async(url,script=false)=>{
   const body=await(script?transport.fetchScript(url):transport.fetchText(url))
   receipts.push({requestedURL:url,finalURL:url,status:200,format:script?'script':'page',bodyBytes:Buffer.byteLength(body),bodySHA256:hash(body)})
   return body
  }
  const opening=readCurrentAppwriteCareersPage(await read(surface));allowed.add(opening.moduleURL)
  const module=await read(opening.moduleURL,true),rendererEvidence=readCurrentAppwriteCareersModule(module)
  const closing=readCurrentAppwriteCareersPage(await read(surface))
  requireProof(JSON.stringify(opening)===JSON.stringify(closing),'current careers declaration changed during closing read')
  const closingModule=await read(closing.moduleURL,true);readCurrentAppwriteCareersModule(closingModule)
  requireProof(hash(module)===hash(closingModule),'current careers module changed during closing read')
  const jobs=[],native={source,inventoryKind:'vacancy-rows',nativePublicRecordCount:0,sourceScopeComplete:true,
   publicInventoryComplete:true,companyGlobalTotal:null,companyIndiaTotal:null,observedAt,receipts,rendererEvidence,lifecycleCleanupAllowed:true}
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:native,configurable:true})
  Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{source,observedAt,requestCount:receipts.length,
   nativeRecords:0,returnedIndiaJobs:0,sourceScopeComplete:true,lifecycleCleanupAllowed:true,unresolved:[],receipts,failures:[],
   nativeInventoryReads:[{kind:'current-authored-public-careers-list',surface,reportedTotal:0}]},configurable:true})
  return attachInventoryEvidence(jobs,{status:'verified-empty',surface,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,
   pagesFetched:receipts.length,reportedTotal:0,indiaFacetCount:0,verifiedAt:observedAt,
   reason:'current-authored-public-careers-empty-state;declared-module-unaliased-empty-array;stable-page-and-renderer-closing-read'})
 }catch(error){
  error.recruitmentObservations={source,observedAt,requestCount:receipts.length,nativeRecords:0,returnedIndiaJobs:0,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message]}
  throw error
 }finally{transport.close()}
}
