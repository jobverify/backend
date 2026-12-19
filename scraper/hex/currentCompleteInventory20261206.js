import {parse} from 'acorn'
import {isDeepStrictEqual} from 'node:util'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {currentReader} from './currentRead20261120.js'
import {need,one,norm,nativeCountryName,writtenPlaceCountries} from './currentFacts20261120.js'
import {CAREERS,runCurrentHex,readCurrentHexInventory,inspectCurrentHexRole,qualifyHexNativeFeedCriteria,qualifyHexNativeRoleFields} from './currentPublished20261120.js'

const BOARD='https://jobs.ashbyhq.com/hex',FEED='https://api.ashbyhq.com/posting-api/job-board/hex'
const UUID=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i
const json=value=>JSON.parse(JSON.stringify(value)),same=(a,b)=>isDeepStrictEqual(json(a),json(b))
const sorted=rows=>[...rows].sort((a,b)=>a.id.localeCompare(b.id))
const functionTypes=new Set(['FunctionExpression','ArrowFunctionExpression','FunctionDeclaration'])
const children=node=>Object.values(node).flatMap(value=>(Array.isArray(value)?value:[value]).filter(value=>value&&typeof value==='object'&&typeof value.type==='string'))
function* walk(node,{owned=false}={}){yield node;for(const child of children(node))if(!owned||!functionTypes.has(child.type))yield*walk(child,{owned})}
const propertyName=node=>node?.computed?null:node?.key?.name??node?.key?.value
const member=(node,object,name)=>node?.type==='MemberExpression'&&!node.computed&&node.object?.name===object&&node.property?.name===name

function modules(programmes){
 const found=new Map()
 for(const programme of programmes){
  const tree=parse(programme.text,{ecmaVersion:'latest'})
  const push=one(tree.body.filter(s=>s.type==='ExpressionStatement'&&s.expression.type==='CallExpression'
   &&s.expression.callee?.property?.name==='push'),'declared native programme registration').expression
  need(programme.text.slice(push.callee.object.start,push.callee.object.end).includes('globalThis.TURBOPACK'),'native programme registry differs')
  need(push.arguments.length===1&&push.arguments[0].type==='ArrayExpression','native module registry malformed')
  let ids=[]
  for(const node of push.arguments[0].elements.slice(1)){
   if(node?.type==='Literal'&&Number.isSafeInteger(node.value)){ids.push(node.value);continue}
   need(node&&functionTypes.has(node.type)&&ids.length&&[1,3].includes(node.params.length)&&node.params.every(parameter=>parameter.type==='Identifier'),'native module declaration changed')
   for(const id of ids){need(!found.has(id),'ambiguous declared native module');found.set(id,{node,url:programme.url})}
   ids=[]
  }
  need(ids.length===0,'unresolved native module declaration')
 }
 return found
}

export function readHexNativeDeclaration(programmes){
 const registry=modules(programmes),candidates=[]
 for(const module of new Set([...registry.values()].map(value=>value.node))){
  for(const node of walk(module.body))if(node.type==='Property'&&propertyName(node)==='ashbyBaseJobBoardUrl')candidates.push({module,node})
 }
 const {module,node}=one(candidates,'declared native board template'),template=node.value
 need(module.params.length===1,'native account consumer module context differs')
 need(template.type==='TemplateLiteral'&&template.quasis.map(part=>part.value.cooked).join('|')==='|/|'
  &&template.expressions.length===2,'native board URL template differs')
 const [origin,account]=template.expressions
 need(origin.type==='Identifier'&&account.type==='MemberExpression'&&!account.computed&&account.object.type==='Identifier','native account binding differs')
 const declarations=[...walk(module.body,{owned:true})].filter(n=>n.type==='VariableDeclarator'&&n.id.type==='Identifier')
 const binding=name=>one(declarations.filter(n=>n.id.name===name),'native account lexical binding').init
 need(binding(origin.name)?.value==='https://jobs.ashbyhq.com','declared native origin differs')
 const imported=binding(account.object.name)
 need(imported?.type==='CallExpression'&&member(imported.callee,module.params[0].name,'i')
  &&imported.arguments.length===1&&Number.isSafeInteger(imported.arguments[0].value),'declared native account import differs')
 const target=registry.get(imported.arguments[0].value)
 need(target&&target.node.params.length===1,'declared native account module unavailable')
 const statements=target.node.body.body.filter(s=>!(s.type==='ExpressionStatement'&&s.expression.value==='use strict'))
 need(statements.length===1,'native account module is not an immutable declaration')
 const exported=statements[0].expression
 need(exported?.type==='CallExpression'&&member(exported.callee,target.node.params[0].name,'s')
  &&exported.arguments.length===1&&exported.arguments[0].type==='ArrayExpression','native account export differs')
 const values=exported.arguments[0].elements
 need(values.length===3&&values[0]?.value===account.property.name&&values[1]?.value===0&&values[2]?.value==='hex','native declared account changed')
 return{boardURL:BOARD,feedURL:FEED,account:'hex',executed:false,accountProgrammeURL:target.url,
  accountModuleId:imported.arguments[0].value,accountExport:account.property.name,
  consumerProgrammeURL:[...registry.values()].find(value=>value.node===module).url}
}

function nativeBoard(html){
 const head=activeHead(html)
 need(head.titles.length===1&&/\bHex\b/.test(head.titles[0]),'native board publisher title differs')
 const scripts=readNativeDocument(html).nodes(n=>n.tag==='script'&&!n.attrs.src&&!n.inert&&!n.inactive&&(n.raw??'').includes('__appData'))
 const script=one(scripts,'original native board data carrier'),tree=parse(script.raw,{ecmaVersion:'latest'})
 const assignment=one(tree.body.filter(s=>s.type==='ExpressionStatement'&&s.expression.type==='AssignmentExpression'
  &&s.expression.operator==='='&&member(s.expression.left,'window','__appData')),'original native board assignment').expression
 const model=readLiteralModel(script.raw.slice(assignment.right.start,assignment.right.end)).value,organization=model.organization,board=model.jobBoard
 need(model.environment==='production'&&model.maintenanceMode===false&&model.schedulingMaintenanceMode===false&&model.posting===null,'native board publication state differs')
 need(organization?.name==='Hex'&&organization.hostedJobsPageSlug==='hex'&&organization.isDemoOrg===false&&UUID.test(organization.organizationId)
  &&['https://hex.tech/','https://hex.tech'].includes(organization.publicWebsite),'native board publisher/account/backlink differs')
 need(organization.customJobsPageUrl==null||['https://hex.tech/careers','https://hex.tech/careers/'].includes(organization.customJobsPageUrl),'native custom careers binding differs')
 need(board?.stealthAccess===false&&Array.isArray(board.jobPostings),'native public board inventory unavailable')
 return model
}

export function qualifyHexNativeInventory({boardHtml,feedText,own,observedAt}){
 const model=nativeBoard(boardHtml),feed=readLiteralModel(feedText).value
 need(feed?.apiVersion==='1'&&Array.isArray(feed.jobs)&&feed.jobs.length>0&&feed.jobs.length<=108,'native complete feed unavailable')
 need(feed.jobs.length===own.roles.length&&model.jobBoard.jobPostings.length===own.roles.length,'native/corporate public inventory count differs')
 const ownIds=own.roles.map(role=>role.nativeApplicationSelector?.nativeSelectorID)
 need(ownIds.every(id=>UUID.test(id))&&new Set(ownIds).size===ownIds.length,'corporate native role identities unavailable')
 need(new Set(feed.jobs.map(row=>row.id)).size===feed.jobs.length&&new Set(model.jobBoard.jobPostings.map(row=>row.id)).size===feed.jobs.length,'duplicate native inventory identity')
 const roles=feed.jobs.map(record=>{
  const corporate=one(own.roles.filter(role=>role.nativeApplicationSelector.nativeSelectorID===record.id),'native role/corporate identity')
  const brief=one(model.jobBoard.jobPostings.filter(row=>row.id===record.id),'native board/feed identity')
  need(UUID.test(record.id)&&record.isListed===true&&norm(record.title)===corporate.title&&norm(brief.title)===corporate.title,'native role title/publication differs')
  need(record.jobUrl===BOARD+'/'+record.id&&record.applyUrl===record.jobUrl+'/application','native same-tenant role/application URL differs')
  need(record.publishedAt===corporate.nativeJobPosting.datePosted,'native/corporate publication date differs')
  need(Array.isArray(record.secondaryLocations)&&Array.isArray(brief.secondaryLocations)&&brief.locationName===record.location
   &&same(brief.secondaryLocations.map(row=>row.locationName).sort(),record.secondaryLocations.map(row=>row.location).sort()),'native board/feed workplace alternatives differ')
  const places=[{location:record.location,address:record.address},...record.secondaryLocations]
  const countries=[...new Set(places.map(place=>{
   const address=place.address?.postalAddress??place.address,country=nativeCountryName(address?.addressCountry)
   need(country&&country!=='India'&&typeof place.location==='string'&&!/\b(?:worldwide|anywhere|global|APAC|EMEA)\b/i.test(place.location),'native explicit workplace is India or unresolved')
   for(const label of[place.location,address.addressLocality,address.addressRegion,address.streetAddress].filter(value=>value!=null))need(writtenPlaceCountries(label).every(value=>value===country),'native workplace text contradicts typed country')
   return country
  }))]
  need(same([...countries].sort(),[...corporate.countries].sort()),'native/corporate workplace countries differ')
  qualifyHexNativeRoleFields(brief,corporate,observedAt,[corporate.url,record.jobUrl,record.applyUrl])
  const description=qualifyHexNativeFeedCriteria(record,corporate,observedAt)
  return{id:record.id,title:corporate.title,countries,corporateURL:corporate.url,description,nativeRecord:structuredClone(record)}
 })
 return{organization:structuredClone(model.organization),nativeBoard:structuredClone(model),nativeFeed:structuredClone(feed),roles}
}

function scriptURLs(html){return readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.src&&!n.inert&&!n.inactive).map(n=>new URL(n.attrs.src,CAREERS).href)}
function declaredProgrammes(home,role){
 const common=new Set(scriptURLs(home)),urls=scriptURLs(role).filter(url=>!common.has(url))
 need(urls.length>0&&urls.length<=4&&new Set(urls).size===urls.length&&urls.every(url=>/^https:\/\/hex\.tech\/_next\/static\/immutable\/chunks\/[^/?#]+\.js$/.test(url)),'current role-only native programme declarations changed')
 return urls
}
const ownMembership=inventory=>inventory.cards.map(({url,title,location})=>({url,title,location})).sort((a,b)=>a.url.localeCompare(b.url))
const priorMembership=observation=>observation.inventory.rows.map(({url,title,location})=>({url,title,location})).sort((a,b)=>a.url.localeCompare(b.url))
const feedSnapshot=feed=>({...feed,jobs:sorted(feed.jobs)})

export async function runCompleteHexInventory(options={}){
 options.signal?.throwIfAborted()
 const timeout=options.sourceTimeoutMs??350000
 need(Number.isSafeInteger(timeout)&&timeout>0&&timeout<=350000,'invalid complete Hex deadline')
 const controller=new AbortController(),signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal
 const timer=setTimeout(()=>controller.abort(new DOMException('Complete Hex deadline','TimeoutError')),timeout)
 let io
 try{
  const observedAt=new Date((typeof options.now==='function'?options.now():options.now)??new Date()).toISOString()
  const projection=await runCurrentHex({...options,now:observedAt,signal,onAudit:undefined}),prior=projection.nativeCollectionEvidence
  io=currentReader([],['https://hex.tech','https://jobs.ashbyhq.com','https://api.ashbyhq.com'],{...options,signal})
  if(!prior.configuredOwnListingComplete){if(options.onAudit)await io.callback(options.onAudit,structuredClone(prior));signal.throwIfAborted();return projection}
  need(projection.length===0&&prior.observations.length===2,'complete own India projection unavailable')
  const closing=prior.observations[1],role=closing.roles[0],row=closing.inventory.rows.find(row=>row.url===role.url)
  const lastResponse=url=>prior.originalResponses.findLast(packet=>packet.status===200&&packet.requestedUrl===url)
  const homePacket=lastResponse(CAREERS),rolePacket=lastResponse(role.url)??lastResponse(role.url.replace(/%26/gi,'&'))
  need(homePacket&&rolePacket,'original role/declaration responses unavailable')
  const body=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8'),programmeURLs=declaredProgrammes(body(homePacket),body(rolePacket))
  const read=async(url,kind='html')=>{io.allow(url);need(io.receipts.length<16,'complete reconciliation exceeds request bound');return io.read(url,{kind})}
  const programmes=[]
  for(const url of programmeURLs)programmes.push({url,text:(await read(url,'program')).text})
  const nativeDeclaration=readHexNativeDeclaration(programmes),nativeSnapshots=[]
  for(const phase of['opening','closing']){
   const board=await read(nativeDeclaration.boardURL),feed=await read(nativeDeclaration.feedURL,'json')
   nativeSnapshots.push({phase,...qualifyHexNativeInventory({boardHtml:board.text,feedText:feed.text,own:closing,observedAt})})
  }
  need(same(feedSnapshot(nativeSnapshots[0].nativeFeed),feedSnapshot(nativeSnapshots[1].nativeFeed)),'closing native full inventory/criteria changed')
  const finalRole=await read(rolePacket.requestedUrl)
  need(same(inspectCurrentHexRole(finalRole.text,row,{observedAt}),role),'final own binding role changed')
  for(const programme of programmes)need((await read(programme.url,'program')).text===programme.text,'closing native producer programme changed')
  const finalHome=await read(CAREERS),inventory=readCurrentHexInventory(finalHome.text,{observedAt})
  need(same(ownMembership(inventory),priorMembership(closing)),'final corporate inventory changed')
  need(same(declaredProgrammes(finalHome.text,finalRole.text),programmeURLs),'final corporate/native producer declarations changed')
  const finalFeed=readLiteralModel((await read(FEED,'json')).text).value
  need(same(feedSnapshot(finalFeed),feedSnapshot(nativeSnapshots[1].nativeFeed)),'final native inventory changed after role/producer reads')
  const evidence={status:'verified-empty',surface:CAREERS,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,
   pagesFetched:prior.originalResponses.length+io.receipts.length,reportedTotal:0,indiaFacetCount:0,verifiedAt:observedAt,
   reason:'Complete current corporate public inventory reconciles by identity, title, publication and explicit foreign workplaces with the declared native board and full criteria; final inventories and producer declarations rechecked; no India roles.'}
  const audit={...prior,originalResponses:[...prior.originalResponses,...structuredClone(io.receipts)],nativeDeclaration,nativeSnapshots,
   sourceScopeComplete:true,sourceListingComplete:true,sourceDeclaredBoardScopeComplete:true,sourceCompanyWideScopeComplete:false,
   lifecycleCleanupAllowed:true,observedListingCount:closing.roles.length,observedIndiaListingCount:0,closingInventoryMatches:true,
   finalInventoryReadAfterDetails:true,finalNativeFeed:finalFeed,failures:[],inventoryEvidence:evidence,
   configuredScope:'Current employer-declared corporate/native public Hex inventory; no company-wide, browser-execution or application-submission claim.'}
  const jobs=[]
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});attachInventoryEvidence(jobs,evidence)
  if(options.onAudit)await io.callback(options.onAudit,structuredClone(audit))
  signal.throwIfAborted();return jobs
 }finally{io?.close();clearTimeout(timer);controller.abort()}
}
