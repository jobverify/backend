import {parse} from 'acorn'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readOwnedCurrentDocument,readOriginalNativeCriteria} from '../../scraper-support/native-sources/currentNativeCriteria20261106.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import {nativeCountryName,nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import {writtenWorksiteCountries} from './currentWrittenCountry20261219.js'
import {readCurrentCriteriaContext,qualifyCurrentCriteriaContext} from './currentCriteriaContext20261219.js'
import {need,sha} from './currentRead20261219.js'
import profile from './currentProfile20261219.json' with {type:'json'}
export const SOURCE='infocuspinnovations',COMPANY='InfoCusp Innovations'
export const HOME=profile.documents[0].url,CAREERS=profile.documents[1].url,BOARD=profile.documents[2].url,CLIENT=profile.documents[3].url
export const NATIVE_CONSUMER_DOCUMENTS=Object.freeze([profile.documents[3],...profile.additionalNativeConsumers])
const consumerPath=/^https:\/\/static\.zohocdn\.com\/recruit\/javascript\/career-website-common\.[a-f0-9]+\.js(?:[?#].*)?$/
const fail=message=>firstPartyFailure(SOURCE,message),clean=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const all=node=>[node,...node.children.filter(c=>typeof c!=='string').flatMap(all)]
const elements=node=>node.children.filter(c=>typeof c!=='string')
const one=(nodes,label)=>{need(nodes.length===1,'missing or ambiguous '+label);return nodes[0]}
const hasClass=(n,name)=>(n.attrs.class??'').split(/\s+/).includes(name)
const walkAST=(node,callback)=>{if(!node||typeof node!=='object')return;if(node.type)callback(node);for(const value of Object.values(node)){if(Array.isArray(value))value.forEach(v=>walkAST(v,callback));else if(value&&typeof value==='object')walkAST(value,callback)}}

export function readCurrentPublisher(html,kind){
 const title=kind==='home'?'Infocusp - Leading Technology Solutions':'Openings - Infocusp',url=kind==='home'?HOME:CAREERS
 readOwnedCurrentDocument(html,{failure:fail,title,canonical:url})
 const doc=readNativeDocument(html,{sourceRanges:true}),root=one(doc.nodes(n=>n.tag==='root'),'publisher document')
 const brand=one(doc.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:site_name'),'publisher brand')
 need(brand.attrs.content==='Infocusp','current publisher employer changed')
 const canonical=one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'publisher canonical');need(canonical.attrs.href===url,'current own canonical changed')
 need(doc.nodes(n=>n.tag==='a'&&[CAREERS,'/careers/openings','/careers/openings/'].includes(n.attrs.href)).length>0,'current careers declaration changed')
 if(kind==='home')return {title,canonical:canonical.attrs,brand:brand.attrs}
 const boardAnchor=one(doc.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD&&doc.text(n)==='Explore Open Positions'),'declared native board anchor')
 const programmes=doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&/\.job-toggle/.test(n.raw??''))
 const controller=one(programmes,'accordion controller')
 need(controller.attrs.type==='module'&&sha(controller.raw)===profile.controller.sha256,'whole accordion controller programme changed')
 const openingRoot=one(doc.nodes(n=>n.attrs.id==='openings-root'),'current openings owner')
 const cards=doc.nodes(n=>hasClass(n,'job-card'),openingRoot);need(cards.length>0&&cards.length<=200,'current card inventory unavailable or excessive')
 const contextQualified=readCurrentCriteriaContext(root)
 const seen=new Set(),records=[]
 for(const card of cards){
  const title=clean(card.attrs['data-title']),location=clean(card.attrs['data-locations']),raw=html.slice(card.sourceStart,card.sourceEnd),holds=[]
  let jobId=null,applyUrl=null,criteria=null
  try{
   need(title&&location&&card.tag==='div','current card identity unavailable')
   // Retain only an unambiguous, authored control identity even if that
   // control's activation context must be held below. Never invent an ID.
   const controls=[...new Set(all(card).filter(n=>n.tag==='button'&&hasClass(n,'job-toggle')&&/^job-details-\d+$/.test(n.attrs['aria-controls']??'')).map(n=>n.attrs['aria-controls']))]
   if(controls.length===1)jobId=controls[0].slice('job-details-'.length)
   const button=one(elements(card).filter(n=>n.tag==='button'&&hasClass(n,'job-toggle')),'current card button')
   const control=button.attrs['aria-controls'];need(/^job-details-\d+$/.test(control??'')&&!button.inert&&!Object.hasOwn(button.attrs,'disabled')&&button.attrs['aria-disabled']!=='true'&&button.attrs['aria-expanded']==='false','current accordion activation changed')
   jobId=control.slice('job-details-'.length)
   need(!all(card).some(n=>['template','object','iframe','script','style'].includes(n.tag)||Object.keys(n.attrs).some(k=>k.startsWith('on'))),'card delegates an unreviewed programme')
   const panel=one(elements(card).filter(n=>n.attrs.id===control&&hasClass(n,'job-details')),'owned accordion panel')
   need(all(root).filter(n=>n.attrs.id===control).length===1,'ambiguous accordion panel identity')
   need(panel.attrs['aria-hidden']==='true'&&!Object.hasOwn(panel.attrs,'hidden')&&!Object.hasOwn(panel.attrs,'inert')&&!panel.attrs.style,'unreviewed hidden panel context')
   const desc=one(all(panel).filter(n=>hasClass(n,'job-desc')),'whole card description')
   const parents=[];const find=n=>{for(const child of elements(n)){if(child===desc){parents.push(n);return true}if(find(child)){parents.push(n);return true}}return false};need(find(panel),'description owner changed')
   need(parents.every(n=>n===panel||!Object.hasOwn(n.attrs,'hidden')&&!Object.hasOwn(n.attrs,'inert')&&n.attrs['aria-hidden']!=='true'&&!n.attrs.style),'additional hidden description ancestor')
   const descriptionHTML=html.slice(desc.sourceStart,desc.sourceEnd)
   criteria=readOriginalNativeCriteria(descriptionHTML,fail);need(criteria.sourceDetailComplete,'full current card criteria unavailable')
   const application=one(all(panel).filter(n=>n.tag==='a'),'role application')
   applyUrl=application.attrs.href;const destination=new URL(applyUrl)
   need(destination.origin==='https://infocusp.zohorecruit.in'&&destination.pathname.startsWith('/jobs/Careers/'+jobId+'/')&&destination.pathname.split('/').length===5&&!destination.hash&&!destination.username&&!destination.password&&[...destination.searchParams].length===2&&destination.searchParams.get('$apply')==='true'&&destination.searchParams.get('source')==='CareerSite','role application identity or employer changed')
   need(!Object.hasOwn(application.attrs,'hidden')&&!Object.hasOwn(application.attrs,'inert')&&application.attrs['aria-hidden']!=='true','role application separately hidden')
   qualifyCurrentCriteriaContext({html,root,button,panel,description:desc,application,criteria,contextQualified})
  }catch(error){holds.push(error.message)}
  need(jobId&&!seen.has(jobId),'missing or duplicate first-party card identity');seen.add(jobId)
  records.push({jobId,title,location,applyUrl,criteria,holds,raw,attributes:card.attrs})
 }
 return {title,canonical:canonical.attrs,brand:brand.attrs,boardAnchor:{attrs:boardAnchor.attrs,text:doc.text(boardAnchor)},controller:controller.raw,records}
}

export function readCurrentBoard(html){
 const doc=readNativeDocument(html,{sourceRanges:true}),root=one(doc.nodes(n=>n.tag==='root'),'native board document'),nodes=all(root)
 need(!nodes.some(n=>n.tag==='base'),'unreviewed native board base')
 const models={}
 for(const id of ['jobs','meta','pageJson','moduleMeta']){
  const carrier=one(nodes.filter(n=>n.attrs.id===id),'native '+id+' data carrier')
  need(carrier.tag==='input'&&!carrier.inert&&carrier.attrs.type==='hidden'&&isDeepStrictEqual(Object.keys(carrier.attrs).sort(),['id','type','value']),'native carrier context changed')
  models[id]=JSON.parse(carrier.attrs.value)
 }
 need(isDeepStrictEqual(models.meta.org_info,profile.employer)&&models.meta.page_id===profile.pageId&&models.meta.page_name==='Careers'&&models.meta.list_url===BOARD.slice(0,-1)&&models.meta.portal_user?.is_loggedin===false,'native employer, board or public context changed')
 need(isDeepStrictEqual(models.pageJson,profile.staticModels.pageJson)&&isDeepStrictEqual(models.moduleMeta,profile.staticModels.moduleMeta),'native full schema or rendering configuration changed')
 const titles=doc.nodes(n=>n.tag==='title');need(titles.length===1&&titles[0].raw==='Jobs at PeoplePlus','native presentation conflict changed and requires review')
 const brand=one(doc.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:site_name'),'native employer metadata');need(brand.attrs.content===profile.employer.company_name,'native employer metadata changed')
 const client=one(doc.nodes(n=>n.tag==='script'&&consumerPath.test(n.attrs.src??'')),'native consumer client')
 need(!Object.hasOwn(client.attrs,'nomodule')&&client.attrs.type==='text/javascript'
  &&NATIVE_CONSUMER_DOCUMENTS.some(p=>p.url===client.attrs.src),'native consumer client context changed')
 const inline=doc.nodes(n=>n.tag==='script'&&!n.attrs.src),bindings=[];let calls=0
 for(const script of inline){
  const ast=parse(script.raw??'',{ecmaVersion:'latest'})
  walkAST(ast,n=>{if(n.type==='CallExpression'&&n.callee?.type==='Identifier'&&n.callee.name==='initializeJobList')calls++})
  for(const statement of ast.body){if(statement.type==='ExpressionStatement'&&statement.expression?.callee?.object?.name==='document'&&statement.expression?.callee?.property?.name==='addEventListener'&&script.raw.slice(statement.start,statement.end)===profile.boardDOMReady.source)bindings.push(statement)}
 }
 need(calls===1&&bindings.length===1,'native DOM-ready data consumer binding changed')
 need(Array.isArray(models.jobs)&&models.jobs.length>0&&models.jobs.length<=200,'native observation inventory unavailable or excessive')
 const ids=new Set()
 for(const row of models.jobs){need(row&&typeof row==='object'&&/^\d+$/.test(row.id)&&!ids.has(row.id),'invalid or duplicate native role identity');ids.add(row.id)}
 return {models,presentationTitle:titles[0].raw,employerMetadata:brand.attrs,consumerClient:client.attrs,wholeBrowserProgrammeQualified:false}
}

export function reconcileCurrentModels(publisher,native){
 const rows=native.models.jobs,byId=new Map(rows.map(r=>[r.id,r]))
 need(rows.length===publisher.records.length&&publisher.records.every(r=>byId.has(r.jobId)),'first-party and native membership identity disagree')
 const qualified=[],heldRecords=[],foreignRecords=[]
 for(const card of publisher.records){
  const row=byId.get(card.jobId),holds=[...card.holds]
  if(!isDeepStrictEqual(Object.keys(row).sort(),profile.roleKeys))holds.push('unreviewed-native-role-schema')
  if(row.Posting_Title!==card.title||row.Job_Opening_Name!==card.title)holds.push('native-title-disagrees-with-first-party-card')
  if(!Array.isArray(row.Location)||row.Location.map(clean).join(', ')!==card.location)holds.push('native-worksite-disagrees-with-first-party-card')
  if(row.Publish!==true||row.Is_Locked!==false)holds.push('native-role-is-not-publicly-published')
  if(!card.criteria?.sourceDetailComplete||clean(card.criteria.jobDescription)!==clean(row.Job_Description))holds.push('whole-native-criteria-disagree-with-first-party-card')
  try { nativeDate(row.Date_Opened,{required:true}) } catch { holds.push('native-publication-date-unqualified') }
  const country=nativeCountryName(row.Country),written=writtenWorksiteCountries({name:Array.isArray(row.Location)?row.Location.join('; '):null})
  if(!country)holds.push('native-country-unavailable-no-city-inference')
  if(country==='India'&&written.some(c=>c!=='India'))holds.push('native-country-conflicts-with-written-worksite')
  if(holds.length){heldRecords.push({jobId:card.jobId,holds,card,nativeRecord:row});continue}
  if(country!=='India'){foreignRecords.push({jobId:card.jobId,country,card,nativeRecord:row});continue}
  qualified.push({card,row})
 }
 return {qualified,heldRecords,foreignRecords}
}
