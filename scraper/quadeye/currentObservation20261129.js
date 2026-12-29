import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {clientScriptDeclarations,hasClientDocumentBase} from '../../scraper-support/utils/reviewedClientProgram.js'
import {readLiteralFlightRecords} from '../../scraper-support/utils/kulaFlight.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const profile=JSON.parse(readFileSync(new URL('./currentProfile20261129.json',import.meta.url),'utf8'))
const currentProfile=JSON.parse(readFileSync(new URL('./currentProfile20261219.json',import.meta.url),'utf8'))
// December 28 replaced one listing renderer and two stylesheets. The original
// query and request modules remain byte-identical.
const priorListingPath=new URL(currentProfile.listingProgramURL).pathname
const currentListingPath='/_next/static/chunks/0bepvbb8xvflo.js'
const currentListingAsset={url:currentProfile.origin+currentListingPath,kind:'js',bytes:26198,
 sha256:'f687ce2440298210ea93f1399a3a7c5c84ac6165fa9b88e039075c38ddc43f03'}
const currentAssets=new Map([
 [priorListingPath,currentListingAsset],
 ['/_next/static/chunks/2jct32mkzgbv2.css',{url:currentProfile.origin+'/_next/static/chunks/36_1crl6dg4sl.css',
  kind:'css',bytes:125726,sha256:'bb9a1a77eadec4c2349a5c43fa1475ff8891d4dc60745c74c3fe0a6c44db92b8'}],
 ['/_next/static/chunks/3fumk05f1oy65.css',{url:currentProfile.origin+'/_next/static/chunks/0jwr_k15wkm3h.css',
  kind:'css',bytes:29507,sha256:'ae64a448e4939cc305b41f3166d19ec3fe067dce2ed6fbfb00e1c974e679df57'}],
])
const currentDeployment={
 ...currentProfile,
 reviewedAt:'2026-12-28T18:26:26.654Z',
 listingProgramURL:currentListingAsset.url,
 assets:currentProfile.assets.map(asset=>currentAssets.get(new URL(asset.url).pathname)??asset),
 plan:{
  ...currentProfile.plan,
  scripts:currentProfile.plan.scripts.map(script=>script.src===priorListingPath?{...script,src:currentListingPath}:script),
  styles:currentProfile.plan.styles.map(style=>currentAssets.has(style.href)
   ?{...style,href:new URL(currentAssets.get(style.href).url).pathname}:style),
  imports:currentProfile.plan.imports.map(entry=>entry[0]===66308
   ?[entry[0],entry[1].map(path=>path===priorListingPath?currentListingPath:path),...entry.slice(2)]
   :entry),
  flightPrograms:currentProfile.plan.flightPrograms.map(entry=>entry[3]?.src===priorListingPath
   ?[...entry.slice(0,3),{...entry[3],src:currentListingPath},...entry.slice(4)]:entry),
 },
}
const reviewedProfiles=[profile,currentProfile,currentDeployment]
const sha=value=>createHash('sha256').update(value).digest('hex')
const fail=(ok,message)=>{if(!ok)throw Object.assign(Error('Quadeye current publisher observation: '+message),{
 failureKind:'parser_or_contract_error',softFailure:false,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
})}
const one=(values,label)=>{fail(values.length===1,'unique '+label);return values[0]}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const walk=function*(value){
 if(!value||typeof value!=='object')return
 yield value
 for(const child of Object.values(value))if(Array.isArray(child)){for(const node of child)yield*walk(node)}else if(child&&typeof child==='object')yield*walk(child)
}
const key=value=>value?.type==='Identifier'?value.name:value?.value
const member=(value,object,property)=>value?.type==='MemberExpression'&&!value.computed&&value.object?.name===object&&value.property?.name===property
const target=value=>value?.type==='SequenceExpression'&&value.expressions.length===2&&value.expressions[0]?.value===0?value.expressions[1]:value
const property=(object,name)=>one(object.properties.filter(value=>value.type==='Property'&&!value.computed&&key(value.key)===name),'property '+name).value
const parseFunction=source=>parse('('+source+')',{ecmaVersion:'latest',sourceType:'script'}).body[0].expression

export const currentQuadeyeObservationURLs=[...new Set(reviewedProfiles.flatMap(review=>review.assets.map(asset=>asset.url)))]
// This chooses a finite review path; the complete carrier and every original
// programme still have to pass admission before any API observation is read.
const selectedProfiles=html=>reviewedProfiles.filter(review=>clientScriptDeclarations(html).some(node=>node.attrs.src===new URL(review.listingProgramURL).pathname))
export const isCurrentQuadeyeObservation=html=>selectedProfiles(html).length>0

function carrier(html,profile){
 fail(!hasClientDocumentBase(html),'unreviewed document base')
 const doc=readNativeDocument(html),root=one(doc.nodes(node=>node.tag==='root'),'native document'),styles=[]
 const inspect=(node,namespace='html')=>{
  if(node.tag==='template'||node.tag==='object')return
  if(node.tag==='svg'||node.tag==='math')namespace=node.tag
  fail(!(node.tag==='script'&&namespace!=='html'),'unreviewed foreign program')
  fail(!Object.keys(node.attrs).some(name=>/^on[a-z]/i.test(name)),'unreviewed inline event program')
  fail(node.tag!=='style','unreviewed inline stylesheet')
  if(node.tag==='link'&&node.attrs.rel==='stylesheet')styles.push(node.attrs)
  for(const child of node.children)if(typeof child==='object')inspect(child,namespace==='svg'&&['foreignobject','desc','title'].includes(node.tag)?'html':namespace)
 }
 inspect(root)
 const programmes=clientScriptDeclarations(html),frames=[],bootstrap=[]
 for(const node of programmes.filter(node=>!node.attrs.src)){
  fail(Object.keys(node.attrs).length===0,'inline declaration attributes')
  if(node.raw.startsWith('self.__next_f.push(')){
   const match=/^self\.__next_f\.push\(([\s\S]*)\);?$/.exec(node.raw)
   let value;try{value=JSON.parse(match?.[1])}catch{}
   fail(Array.isArray(value)&&value.length===2&&value[0]===1&&typeof value[1]==='string','literal Flight program')
   frames.push('<script>'+node.raw+'</script>')
  }else bootstrap.push(sha(node.raw))
 }
 const records=readLiteralFlightRecords(frames.join(''));fail(records instanceof Map,'literal Flight records')
 const imports=[...records.values()].filter(value=>value.raw.startsWith('I')).map(value=>JSON.parse(value.raw.slice(1))).sort((left,right)=>JSON.stringify(left).localeCompare(JSON.stringify(right)))
 const plan={scripts:programmes.filter(node=>node.attrs.src).map(node=>node.attrs),styles,imports,bootstrapSHA256:bootstrap,flightPrograms:[]}
 const visit=value=>{
  if(!value||typeof value!=='object')return
  if(Array.isArray(value)&&value[0]==='$'&&value[1]==='script'&&value[3]?.type!=='application/ld+json')plan.flightPrograms.push(value)
  for(const child of Object.values(value))visit(child)
 }
 for(const value of records.values())visit(value.value)
 fail(isDeepStrictEqual(plan,profile.plan),'full current program declaration/import profile changed')
 fail(isDeepStrictEqual(activeHead(html).titles,['HFT, Quant & Software Engineering Jobs in India | Quadeye Careers']),'native careers title changed')
 const schemas=[]
 const schema=value=>{if(Array.isArray(value))value.forEach(schema);else if(plain(value)){schemas.push(value);if(value['@graph'])schema(value['@graph'])}}
 for(const node of doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'))schema(JSON.parse(node.raw))
 const publisher=one(schemas.filter(value=>value['@type']==='Organization'),'publisher Organization')
 fail(isDeepStrictEqual(publisher,profile.publisherOrganization),'native publisher identity changed')
 const [primaryKey]=one([...records].filter(([,value])=>value.raw.startsWith('I')&&JSON.parse(value.raw.slice(1))[0]===66308),'native listing module')
 const references=[]
 const reference=(value,parent)=>{
  if(value==='$L'+primaryKey)references.push(parent)
  if(value&&typeof value==='object')for(const child of Object.values(value))reference(child,value)
 }
 for(const value of records.values())reference(value.value)
 const activated=one(references,'activated native listing component')
 fail(Array.isArray(activated)&&isDeepStrictEqual(activated.slice(0,3),['$','$L'+primaryKey,null])&&activated[3]?.meta?.StaticNameURL==='jobs','native listing activation changed')
 return {publisher,plan}
}

function registered(source,id){
 const tree=parse(source,{ecmaVersion:'latest',sourceType:'script'}),matches=[]
 const registry=value=>member(value,'globalThis','TURBOPACK')
 for(const node of walk(tree)){
  if(node.type!=='CallExpression'||node.callee.type!=='MemberExpression'||node.callee.computed||node.callee.property.name!=='push')continue
  const owner=node.callee.object
  if(!(owner.type==='LogicalExpression'&&owner.operator==='||'&&registry(owner.left)))continue
  fail(node.arguments.length===1&&node.arguments[0].type==='ArrayExpression','native registration shape')
  let ids=[]
  for(const value of node.arguments[0].elements.slice(1)){
   if(value?.type==='Literal'&&Number.isSafeInteger(value.value)){ids.push(value.value);continue}
   if(['ArrowFunctionExpression','FunctionExpression'].includes(value?.type)){
    if(ids.includes(id))matches.push(source.slice(value.start,value.end));ids=[]
   }else fail(value?.type==='ObjectExpression'&&ids.length===0,'unreviewed native registration element')
  }
  fail(ids.length===0,'incomplete native registration')
 }
 return one(matches,'registered native module '+id)
}
function exported(source,id,name){
 const root=parseFunction(source),loader=root.params[0].name,values=[]
 for(const node of walk(root)){
  if(node.type!=='CallExpression'||!member(node.callee,loader,'s')||!(node.arguments.length===1||node.arguments[1]?.value===id))continue
  const array=node.arguments[0];if(array?.type!=='ArrayExpression')continue
  for(let index=0;index<array.elements.length;index+=3)if(array.elements[index]?.value===name){fail(array.elements[index+1]?.value===0,'native export kind');values.push(array.elements[index+2])}
 }
 return one(values,'native export '+name)
}
function proveRead(programmes,profile){
 const clientSource=registered(programmes.get(profile.queryProgramURL),81088),client=parseFunction(clientSource),loader=client.params[0].name
 const imports=new Map([...walk(client)].filter(node=>node.type==='VariableDeclarator'&&node.id.type==='Identifier'&&node.init?.type==='CallExpression'&&member(node.init.callee,loader,'i')).map(node=>[node.id.name,node.init.arguments[0]?.value]))
 fail(isDeepStrictEqual(Object.fromEntries(imports),{t:73313,r:548}),'native query imports changed')
 const call=one([...walk(client)].filter(node=>node.type==='CallExpression'&&member(target(node.callee),'t','createApi')),'native query factory')
 fail(call.arguments.length===1,'native query factory arguments')
 const options=call.arguments[0],base=property(options,'baseQuery'),endpoints=property(options,'endpoints')
 fail(property(options,'reducerPath').value==='ZohoRecruitAPI'&&base.type==='CallExpression'&&member(target(base.callee),'r','cookieBaseQuery')&&base.arguments.length===1&&base.arguments[0].value==='/api/zoho-recruit','native public query base changed')
 fail(endpoints.type==='ArrowFunctionExpression'&&endpoints.params.length===1,'native endpoint factory')
 const query=property(endpoints.body,'getJobOpenings')
 fail(query.type==='CallExpression'&&member(query.callee,endpoints.params[0].name,'query')&&query.arguments.length===1,'native query producer changed')
 const descriptor=property(query.arguments[0],'query')
 fail(descriptor.type==='ArrowFunctionExpression'&&descriptor.body.type==='Literal'&&descriptor.body.value==='/job-openings','native read-only query descriptor changed')
 const wrapperSource=registered(programmes.get(profile.requestProgramURL),548),wrapper=exported(wrapperSource,548,'cookieBaseQuery')
 fail(wrapper.type==='FunctionExpression'&&wrapper.params.length===2&&wrapper.params[1].type==='AssignmentPattern'&&wrapper.params[1].right.type==='ObjectExpression'&&wrapper.params[1].right.properties.length===0,'native wrapper defaults changed')
 const returned=one(wrapper.body.body.filter(node=>node.type==='ReturnStatement'),'native wrapper return').argument
 fail(returned.type==='CallExpression'&&member(target(returned.callee),'t','fetchBaseQuery')&&returned.arguments.length===1,'native read wrapper changed')
 const config=returned.arguments[0]
 fail(config.type==='ObjectExpression'&&isDeepStrictEqual(config.properties.map(node=>node.type==='SpreadElement'?'...'+node.argument.name:key(node.key)),['baseUrl','credentials','...r'])&&property(config,'baseUrl').name===wrapper.params[0].name&&property(config,'credentials').value==='include','native request defaults changed')
 const wrapperModule=parseFunction(wrapperSource),requestImport=one([...walk(wrapperModule)].filter(node=>node.type==='VariableDeclarator'&&node.id.name==='t'&&node.init?.type==='CallExpression'&&member(node.init.callee,wrapperModule.params[0].name,'i')),'native request library import')
 fail(requestImport.init.arguments[0]?.value===64722,'native request library binding changed')
 const requestSource=registered(programmes.get(profile.requestProgramURL),64722),request=exported(requestSource,64722,'fetchBaseQuery')
 fail(request.type==='FunctionExpression'&&sha(requestSource.slice(request.start-1,request.end-1))===profile.readDeclaration.completeFetchBaseQueryFunctionSHA256,'complete reviewed native request producer changed')
 const routeSource=registered(programmes.get(profile.listingProgramURL),66308),route=parseFunction(routeSource),view=exported(routeSource,66308,'default')
 const queryImport=one([...walk(route)].filter(node=>node.type==='VariableDeclarator'&&node.id.type==='Identifier'&&node.init?.type==='CallExpression'&&member(node.init.callee,route.params[0].name,'i')&&node.init.arguments[0]?.value===81088),'listing query import')
 const hook=one([...walk(view)].filter(node=>node.type==='CallExpression'&&member(target(node.callee),queryImport.id.name,'useGetJobOpeningsQuery')),'exported listing query hook')
 fail(hook.arguments.length===0,'native listing query arguments changed')
 const binding=one([...walk(view)].filter(node=>node.type==='VariableDeclarator'&&node.id.type==='ObjectPattern'&&node.init===hook),'native query result')
 const data=one(binding.id.properties.filter(node=>key(node.key)==='data'),'native query data').value.name
 const viewerCall=one([...walk(view)].filter(node=>node.type==='CallExpression'&&node.arguments[0]?.type==='Identifier'&&node.arguments[1]?.type==='ObjectExpression'&&node.arguments[1].properties.some(value=>key(value.key)==='JobData'&&value.value?.name===data)),'native listing data flow')
 // Resolve the renderer in its declaring module scope. The current compiler
 // reuses that identifier inside nested functions; those are separate bindings.
 const viewer=one(route.body.body.filter(node=>node.type==='VariableDeclaration').flatMap(node=>node.declarations)
  .filter(node=>node.id.name===viewerCall.arguments[0].name),'native listing renderer').init
 fail(viewer.type==='ArrowFunctionExpression','native listing renderer changed')
 const parameter=one(viewer.params[0].properties.filter(node=>key(node.key)==='JobData'),'native listing data parameter').value.name
 fail([...walk(viewer)].filter(node=>node.type==='VariableDeclarator'&&node.init?.type==='LogicalExpression'&&node.init.operator==='||'&&node.init.left.type==='ChainExpression'&&member(node.init.left.expression,parameter,'data')&&node.init.right.type==='ArrayExpression'&&node.init.right.elements.length===0).length===1,'native API/listing collection binding changed')
 return {...profile.readDeclaration,browserEquivalenceComplete:false,handlerEquivalenceComplete:false}
}

function observations(payload,profile){
 fail(plain(payload)&&payload.success===true&&Array.isArray(payload.data)&&payload.data.length<=200&&Object.keys(payload).every(name=>['success','data','cached'].includes(name))&&(!Object.hasOwn(payload,'cached')||typeof payload.cached==='boolean'),'native publisher inventory envelope changed')
 const seen=new Set()
 return payload.data.map(row=>{
  // These are current publisher-local observations. This never certifies a
  // short local ID as a Zoho requisition, or a workplace label as a country.
  fail(plain(row)&&typeof row.id==='string'&&/^[1-9]\d{0,23}$/.test(row.id)&&!seen.has(row.id)&&typeof row.Posting_Title==='string'&&row.Posting_Title.trim(),'invalid or duplicate publisher observation identity')
  seen.add(row.id)
  return {nativePublisherId:row.id,nativeRequisitionId:null,nativeRecord:structuredClone(row),country:null,postingDate:null,
   nativeRequisitionIdentityQualified:false,nativeCountryQualified:false,sourceRenderedCriteriaComplete:false,lifecycleCleanupAllowed:false,
   unreviewedNativeFields:Object.keys(row).filter(name=>!profile.allowedNativeFields.includes(name)),
   reasons:['publisher-local-id-not-qualified-as-Zoho-requisition','current-Zoho-account-binding-unqualified','native-country-date-and-criteria-model-unqualified']}
 })
}

export async function readCurrentQuadeyeRound(io,prefetched){
  const root=prefetched??await io.read(profile.listingURL),selected=one(selectedProfiles(root.text),'reviewed current publisher cohort'),publisher=carrier(root.text,selected),programmes=new Map(),assets=[]
  const review=selected
  for(const spec of review.assets){
   const packet=await io.read(spec.url,spec.kind)
   fail(packet.bodyBytes===spec.bytes&&packet.bodySHA256===spec.sha256&&sha(packet.text)===spec.sha256,'complete declared program/stylesheet bytes changed '+spec.url)
   programmes.set(spec.url,packet.text);assets.push({url:spec.url,bytes:spec.bytes,sha256:spec.sha256})
  }
  const declaration=proveRead(programmes,review);io.check()
  const payload=(await io.read(review.inventoryURL,'json')).value,records=observations(payload,review);io.check()
  return {publisher,assets,declaration,payload,records}
}

export {registered as readQuadeyeRegisteredModule}

export async function runCurrentQuadeyeObservation(io,first,options){
 const opening=await readCurrentQuadeyeRound(io,first),closing=await readCurrentQuadeyeRound(io)
 fail(isDeepStrictEqual(opening.payload.data,closing.payload.data)&&isDeepStrictEqual(opening.publisher,closing.publisher)&&isDeepStrictEqual(opening.assets,closing.assets)&&isDeepStrictEqual(opening.records,closing.records),'closing complete native publisher payload changed')
 io.check()
 const jobs=[],count=opening.records.length,verifiedAt=new Date().toISOString()
 const observation={source:'quadeye',recordKind:'vacancy-rows',observedRecordCount:count,observedVacancyCount:count,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null}
 attachSourceObservationEvidence(jobs,observation)
 const audit={...jobs.nativeCollectionEvidence,...observation,...profile.scope,records:opening.records,observedGlobalRecords:count,
  confirmedIndiaRecords:0,confirmedForeignRecords:0,unresolvedCountryRecords:count,fullEligibleIndiaRecords:0,
  nativeOpeningInventory:opening.payload,nativeClosingInventory:closing.payload,nativePublisher:opening.publisher.publisher,
  nativeReadDeclaration:opening.declaration,openingAssets:opening.assets,closingAssets:closing.assets,retainedResponses:structuredClone(io.receipts),
  observedPayloadPairReconciled:true,nativeClosingReconciled:false,sourceScopeComplete:false,sourceListingComplete:false,
  verifiedAt,reasons:['current-native-publisher-observations-retained','Zoho-account-and-requisition-model-unqualified','country-date-full-criteria-availability-browser-application-and-company-scope-unqualified']}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 Object.defineProperty(jobs,'nativeInventoryEvidence',{value:audit,configurable:true})
 Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{...observation,nativeRecords:count,lifecycleCleanupAllowed:false}})
 io.check()
 return attachInventoryEvidence(jobs,{status:'discovery-only',surface:profile.listingURL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
  pagesFetched:io.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt,reason:'paired-finite-current-publisher-observations;Zoho-account-requisition-country-criteria-browser-application-and-company-scope-unqualified'})
}
