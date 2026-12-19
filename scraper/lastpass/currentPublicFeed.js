import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentProgramProfile} from '../../scraper-support/utils/recruitmentProgramProfile.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const source='lastpass',surface='https://www.lastpass.com/company/careers'
const mainProfile='f23e0f4587739217a5d7ab238ecbbdd8920a72c276348671caec382c2564184e'
const chunkProfile='0fe15520dcf3ba21e95447d254afe7dda6c00d52769efef68533d60bef5139cf'
const norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const hash=value=>createHash('sha256').update(value).digest('hex')
const requireProof=(condition,message)=>{if(!condition)throw Error('['+source+'] '+message)}
const countries=new Set(['US','Canada','Hungary','Portugal','Australia','Germany','Ireland','UK','India'])
const syntax=body=>{
 const tree=parse(body,{ecmaVersion:'latest'}),nodes=[]
 const walk=node=>{if(!node||typeof node.type!=='string')return;nodes.push(node)
  for(const value of Object.values(node))if(Array.isArray(value))value.forEach(walk);else if(value?.type)walk(value)
 };walk(tree);return {tree,nodes}
}

export const readCurrentLastpassCareers=html=>{
 const head=activeHead(html),doc=readNativeDocument(html)
 requireProof(head.titles.length===1&&head.titles[0]==='Join us to help people secure their digital lives - LastPass Careers'
  &&head.metas.some(m=>m.property==='og:url'&&m.content===surface),'current LastPass careers identity missing')
 const widgets=doc.nodes(n=>n.attrs['data-module']==='career-listing')
 requireProof(widgets.length===1&&doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Current job openings',widgets[0]).length===1
  &&doc.nodes(n=>doc.hasClass(n,'career-listing__jobs'),widgets[0]).length===1,'active current careers widget missing')
 requireProof(!doc.nodes(n=>['a','iframe','form'].includes(n.tag),widgets[0]).length,'additional active widget channel unresolved')
 const selectors=doc.nodes(n=>n.tag==='select',widgets[0])
 requireProof(selectors.length===2&&selectors.every(n=>{const options=doc.nodes(o=>o.tag==='option',n);return options.length===1&&options[0].attrs.value==='all'}),'native public widget is filtered')
 const languages=new Set(['English','Español','Deutsch','Français','Italiano','Nederlands','Português'])
 for(const anchor of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  if(!/career|jobs?|vacan|recruit|greenhouse|lever\.co|ashby|breezy/i.test(anchor.attrs.href+' '+doc.text(anchor)))continue
  const url=new URL(anchor.attrs.href,surface),label=doc.text(anchor)
  const alternate=url.origin==='https://www.lastpass.com'&&/^\/(?:es|de|fr|it|nl|pt)\/company\/careers$/.test(url.pathname)&&languages.has(label)&&!url.search&&!url.hash
  const information=url.href===surface+'/candidate-journey'&&label==='Explore the candidate journey'
  requireProof(url.href===surface||alternate||information,'additional current employer recruitment channel: '+url.href)
 }
 const scripts=doc.nodes(n=>n.tag==='script'&&/^\/assets\/js\/main\.js\?t=\d+$/.test(n.attrs.src||'')
  &&(!n.attrs.type||['text/javascript','application/javascript'].includes(n.attrs.type)))
 requireProof(scripts.length===1,'current main renderer declaration missing')
 return {surface,mainURL:new URL(scripts[0].attrs.src,surface).href,widget:'career-listing',unfiltered:true}
}

// Parse the currently declared programs as syntax. The complete AST profiles
// bind the production override, lazy module and fetch control flow; development
// Greenhouse literals and the superseded inline /dist/ base are not endpoints.
export const readCurrentLastpassMain=body=>{
 const {tree,nodes}=syntax(body)
 requireProof(recruitmentProgramProfile(tree,{})===mainProfile,'current main renderer contract changed')
 const assignments=nodes.filter(n=>n.type==='AssignmentExpression'&&n.operator==='='&&n.left.type==='MemberExpression'
  &&n.left.object.name==='window'&&n.left.property.name==='resourceBaseUrl'&&n.right.type==='ConditionalExpression')
 requireProof(assignments.length===1&&assignments[0].right.alternate.value==='/assets/','current production resource-base override missing')
 const maps=nodes.filter(n=>n.type==='Property'&&n.key.value==='7518').map(n=>n.value.value)
 requireProof(maps.length===2&&maps[0]==='career-listing-career-listing'&&/^[a-f0-9]+$/.test(maps[1]),'current careers lazy module mapping missing')
 return {resourceBase:assignments[0].right.alternate.value,chunkURL:new URL('js/'+maps[0]+'.js?v='+maps[1],'https://www.lastpass.com'+assignments[0].right.alternate.value).href,
  mainProgramProfile:mainProfile,method:'current-production-runtime-base-and-lazy-module-map',arbitraryProgramExecution:false}
}

export const readCurrentLastpassChunk=body=>{
 const {tree,nodes}=syntax(body)
 requireProof(recruitmentProgramProfile(tree,{})===chunkProfile,'current careers renderer contract changed')
 const endpoint=name=>{
  const declarations=nodes.filter(n=>n.type==='VariableDeclarator'&&n.id.name===name&&n.init?.type==='ConditionalExpression')
  requireProof(declarations.length===1,'current production feed declaration missing')
  const path=declarations[0].init.alternate.value
  requireProof(/^\/lpapi\/marketing\/get(?:jobs|offices)$/.test(path),'current production feed outside expected authority')
  return new URL(path,surface).href
 }
 return {jobsURL:endpoint('jobsUrl'),officesURL:endpoint('officesUrl'),chunkProgramProfile:chunkProfile,
  unfilteredPublicFeed:true,clientPagination:false,developmentEndpointUsed:false,arbitraryProgramExecution:false}
}

export const readCurrentLastpassFeed=(payload,officePayload)=>{
 requireProof(payload&&Object.keys(payload).every(k=>['jobs','meta'].includes(k))&&Array.isArray(payload.jobs)&&payload.jobs.length<=2000
  &&payload.meta&&Object.keys(payload.meta).every(k=>k==='total'),'native public feed contract missing or paginated')
 requireProof(Number.isSafeInteger(payload.meta.total)&&payload.meta.total===payload.jobs.length,'native public total mismatch')
 requireProof(officePayload&&Object.keys(officePayload).every(k=>k==='offices')&&Array.isArray(officePayload.offices),'native offices contract missing')
 const byId=new Map(),officeById=new Map(),officeRows=[]
 for(const row of payload.jobs){
  requireProof(row&&Number.isSafeInteger(row.id)&&row.id>0&&!byId.has(row.id)&&norm(row.title)
   &&row.absolute_url==='https://job-boards.greenhouse.io/lastpass/jobs/'+row.id,'native role identity missing or duplicated')
  requireProof(row.company_name==='LastPass','native employer mismatch')
  requireProof(Array.isArray(row.offices)&&Array.isArray(row.departments)&&row.departments.length>0,'native role office/department scope missing')
  byId.set(row.id,row)
 }
 for(const office of officePayload.offices){
  requireProof(Number.isSafeInteger(office.id)&&!officeById.has(office.id)&&norm(office.name)&&Array.isArray(office.departments),'native office identity invalid')
  officeById.set(office.id,office)
  for(const department of office.departments){
   requireProof(Array.isArray(department.jobs),'native office jobs missing')
   for(const row of department.jobs){
    const job=byId.get(row.id)
    requireProof(job&&norm(row.title)===norm(job.title)&&row.company_name===job.company_name&&row.absolute_url===job.absolute_url
     &&row.location?.name===job.location?.name&&job.offices.some(o=>o.id===office.id)
     &&job.departments.some(d=>d.id===department.id),'office/role identity reconciliation failed')
    officeRows.push({officeId:office.id,jobId:job.id})
   }
  }
 }
 const records=[],nonVacancyRecords=[]
 for(const row of payload.jobs){
  const location=norm(row.location?.name)
  requireProof(location,'native location missing')
  let nativeCountries,countryEvidence
  if(row.offices.length){
   nativeCountries=row.offices.map(office=>{
    const name=norm(office.name),declared=officeById.get(office.id)
    requireProof(countries.has(name),'native country unresolved: '+name)
    requireProof(name!=='India'&&!/\bIndia\b/i.test(location),'India roles require current extraction; zero-India proof refused')
    requireProof(declared&&norm(declared.name)===name&&officeRows.some(entry=>entry.officeId===office.id&&entry.jobId===row.id),'office/role identity reconciliation failed')
    return name
   })
   countryEvidence='current-native-country-office-and-role-id-reconciliation'
   if(/^Remote - /.test(location))requireProof(location.slice(9).split('/').every(c=>nativeCountries.includes(c)),'native country conflicts with location label')
  }else{
   requireProof(/^Remote - /.test(location),'native country unresolved: '+location)
   nativeCountries=location.slice(9).split('/')
   requireProof(nativeCountries.length>0&&nativeCountries.every(c=>countries.has(c)),'native country unresolved: '+location)
   requireProof(!nativeCountries.includes('India'),'India roles require current extraction; zero-India proof refused')
   countryEvidence='explicit-native-location-country-labels'
  }
  const record={jobId:row.id,title:norm(row.title),sourceUrl:row.absolute_url,location,nativeCountries:[...new Set(nativeCountries)],countryEvidence,
   nativeOfficeEvidence:structuredClone(row.offices),nativeRecordSHA256:hash(JSON.stringify(row))}
  if(record.title==='Join Our Talent Community'){
   requireProof(typeof row.content==='string'&&row.content.includes('we’ll reach out when opportunities that match your skills and interests open up.'),'native talent-community purpose changed')
   nonVacancyRecords.push({...record,reason:'explicit-future-talent-community'})
  }else records.push(record)
 }
 return {nativeRecordCount:payload.jobs.length,records:records.sort((a,b)=>a.jobId-b.jobId),nonVacancyRecords,
  officesPayloadSHA256:hash(JSON.stringify(officePayload))}
}

export const runCurrentLastpassPublicFeed=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],allowed=new Set([surface])
 requireProof(options.maxRequests==null||options.maxRequests>=10,'ten current public reads required')
 const transport=createBoundedPublicCareerTransport({source,allowedURL:(url,method)=>allowed.has(url)&&method==='GET',fetchImpl:options.fetchImpl,
  fetchText:options.fetchText,fetchJson:options.fetchJson,signal:options.signal,timeoutMs:options.sourceTimeoutMs??45000,requestIntervalMs:options.requestIntervalMs??1000})
 let opening={nativeRecordCount:0,records:[],nonVacancyRecords:[]}
 try{
  const read=async(url,format='page')=>{
   const value=await(format==='json'?transport.fetchJson(url):format==='script'
    ?transport.fetchScript(url,{headers:{Accept:'application/javascript,application/x-javascript,text/javascript'}}):transport.fetchText(url))
   const bytes=typeof value==='string'?value:JSON.stringify(value)
   receipts.push({requestedURL:url,finalURL:url,status:200,format,bodyBytes:Buffer.byteLength(bytes),
    ...(format==='json'?{parsedPayloadSHA256:hash(bytes)}:{bodySHA256:hash(bytes)})});return value
  }
  const phase=async()=>{
   const page=readCurrentLastpassCareers(await read(surface));allowed.add(page.mainURL)
   const main=readCurrentLastpassMain(await read(page.mainURL,'script'));allowed.add(main.chunkURL)
   const renderer=readCurrentLastpassChunk(await read(main.chunkURL,'script'));allowed.add(renderer.jobsURL);allowed.add(renderer.officesURL)
   const feed=readCurrentLastpassFeed(await read(renderer.jobsURL,'json'),await read(renderer.officesURL,'json'))
   return {page,main,renderer,feed}
  }
  const first=await phase();opening=first.feed
  const closing=await phase()
  requireProof(JSON.stringify(first)===JSON.stringify(closing),'native inventory changed during closing read')
  const jobs=[],native={source,inventoryKind:'public-native-records',nativePublicRecordCount:opening.nativeRecordCount,vacancyCount:opening.records.length,
   sourceScopeComplete:true,publicInventoryComplete:true,lifecycleCleanupAllowed:true,companyGlobalTotal:null,companyIndiaTotal:null,indiaRecordCount:0,
   observedAt,receipts,publisherDeclaration:first.page,mainDeclaration:first.main,rendererDeclaration:first.renderer,
   nonIndiaRecords:opening.records,nonVacancyRecords:opening.nonVacancyRecords,officesPayloadSHA256:opening.officesPayloadSHA256}
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:native,configurable:true})
  Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{source,observedAt,requestCount:receipts.length,
   nativeRecords:opening.nativeRecordCount,returnedIndiaJobs:0,sourceScopeComplete:true,lifecycleCleanupAllowed:true,unresolved:[],receipts,failures:[],
   nativeInventoryReads:[{kind:'current-production-jobs-and-offices',surface:first.renderer.jobsURL,reportedTotal:opening.nativeRecordCount}],
   exclusions:[...opening.nonVacancyRecords.map(row=>({jobId:row.jobId,reason:row.reason})),...opening.records.map(row=>({jobId:row.jobId,reason:'explicit-native-non-india-countries'}))]},configurable:true})
  return attachInventoryEvidence(jobs,{status:opening.nativeRecordCount?'complete-inventory':'verified-empty',surface,firstParty:true,listingComplete:true,
   lifecycleCleanupAllowed:true,pagesFetched:receipts.length,reportedTotal:opening.nativeRecordCount,indiaFacetCount:0,verifiedAt:observedAt,
   reason:'current-production-loader-and-native-proxy;complete-public-total;country-office-role-identities-reconciled;stable-closing-page-programs-jobs-and-offices'})
 }catch(error){
  error.recruitmentObservations={source,observedAt,requestCount:receipts.length,nativeRecords:opening.nativeRecordCount,returnedIndiaJobs:0,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message]};throw error
 }finally{transport.close()}
}
