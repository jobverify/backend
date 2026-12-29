import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {appData} from '../../scraper-support/native-sources/declaredAshby/nativeData.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,currentFailureWithEvidence} from './currentRead20261120.js'
import {flightDocument} from './data20261107.js'
const ROOT='https://cribl.io/careers/',REQ='https://cribl.io/api/careers/requisitions/'
const boardURL = tenant => 'https://jobs.ashbyhq.com/' + tenant
const feedURL = tenant => 'https://api.ashbyhq.com/posting-api/job-board/' + tenant + '?includeCompensation=true'
const openingComponent = { url: 'https://cribl.io/_next/static/immutable/chunks/43s84h4fxq2k5.js', bytes: 69223, sha256: 'ce1d53a286190557112656d884ebc2fef0f90de8027cfe7aa4d8ce17e8b2d245' }
const programCohorts = [
 { tenant: '93226790-dcd0-4630-98ca-1c079e437a36', programmes: [openingComponent, { url: 'https://cribl.io/_next/static/immutable/chunks/3lpm1bmq4_iy_.js', bytes: 164611, sha256: 'd5bbdd6bee688a5422ba731520941d58df4c9e13e76fa13630019a12872fd118' }] },
 { tenant: 'cribl', programmes: [openingComponent, { url: 'https://cribl.io/_next/static/immutable/chunks/0wfeg4bx96nrz.js', bytes: 164580, sha256: '90447da0d1a23dd005e0a88707a64a4fcfd420a29bf4353a2135388d1bc9f68f' }] },
]
const programURLs = new Set(programCohorts.flatMap(({ programmes }) => programmes.map(programme => programme.url)))
const nativeURLs = new Set(programCohorts.flatMap(({ tenant }) => [boardURL(tenant), feedURL(tenant)]))
const need=(v,message)=>{if(!v)throw firstPartyFailure('cribl','Cribl current Ashby: '+message,{failureKind:'parser_or_contract_error'})},uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v),same=(a,b)=>isDeepStrictEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)))
const originalProgrammeCarrier=node=>!node.inert&&Object.keys(node.attrs).every(key=>['src','async','nonce'].includes(key))
function declaration(html){const f=flightDocument(html),owners=f.elements.filter(e=>e[3]?.sectionId==='open-roles');need(owners.length===1,'one original openings owner required');const owner=owners[0],binding=f.imports.get(owner[1]?.slice(2));need(Array.isArray(binding)&&binding[0]===656347&&binding[2]==='default','original openings component changed');return{owner,binding,paths:binding[1].map(path=>new URL(f.resolve(path),ROOT).href)}}
export function hasCurrentAshby(html){return declaration(html).paths.some(path=>programURLs.has(path))}
function publisher(html){
 const value=declaration(html),d=readNativeDocument(html),canonical=d.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 need(canonical.length===1&&canonical[0].attrs.href===ROOT&&activeHead(html).titles.includes('Careers Homepage | Cribl'),'current own publisher changed')
 need(d.nodes(n=>n.tag==='section'&&n.attrs.id==='open-roles').length===1&&same(value.owner[3],{sectionId:'open-roles',paddingTop:null,paddingBottom:null}),'active default unfiltered openings owner changed')
 const declared = value.paths.filter(path => programURLs.has(path))
 const cohorts = programCohorts.filter(({ programmes }) => declared.length === programmes.length && programmes.every(programme => declared.includes(programme.url)))
 need(cohorts.length===1,'current declared connected programme missing/inert/ambiguous')
 const [{ programmes, tenant }] = cohorts
 for (const { url } of programmes) {
  const nodes=d.nodes(n=>n.tag==='script'&&n.attrs.src&&new URL(n.attrs.src,ROOT).href===url)
  need(nodes.length===1&&originalProgrammeCarrier(nodes[0]),'current declared connected programme missing/inert/ambiguous')
 }
 return{publisher:'Cribl',owner:value.owner,component:value.binding,declaredProgrammePaths:value.paths,programmes,tenantPublicJobBoardID:tenant}
}
function native(boardHTML,feedText,reqText){const model=appData(readNativeDocument(boardHTML)),org=model.organization,feed=readLiteralModel(feedText).value,requisitions=readLiteralModel(reqText).value
 need(model.environment==='production'&&model.maintenanceMode===false&&model.schedulingMaintenanceMode===false&&model.posting===null&&model.routerPrefix==='/'&&org?.name==='Cribl'&&org.organizationId==='909c3a58-e159-4c33-9c29-1b716f9824b2'&&org.hostedJobsPageSlug==='cribl'&&org.publicWebsite==='https://cribl.io/'&&org.isDemoOrg===false,'current native employer/account/availability changed')
 need(feed?.apiVersion==='1'&&same(Object.keys(feed).sort(),['apiVersion','jobs'])&&Array.isArray(feed.jobs)&&feed.jobs.length>0&&feed.jobs.length<=1000,'full nonempty feed/pagination contract changed')
 const board=model.jobBoard,ids=new Set();need(board?.stealthAccess===false&&Array.isArray(board.jobPostings)&&board.jobPostings.length===feed.jobs.length,'native board/feed full membership differs')
 for(const row of feed.jobs){need(uuid(row.id)&&!ids.has(row.id)&&typeof row.title==='string'&&row.title.trim()&&typeof row.isListed==='boolean'&&row.jobUrl==='https://jobs.ashbyhq.com/cribl/'+row.id&&row.applyUrl===row.jobUrl+'/application'&&Array.isArray(row.secondaryLocations)&&row.secondaryLocations.length<=64&&typeof row.descriptionHtml==='string'&&typeof row.descriptionPlain==='string','native full posting identity/content/location contract changed');ids.add(row.id);const brief=board.jobPostings.filter(b=>b.id===row.id);need(brief.length===1&&brief[0].title===row.title&&brief[0].locationName===row.location&&same(brief[0].secondaryLocations.map(p=>p.locationName),row.secondaryLocations.map(p=>p.location)),'native board/feed posting correspondence changed')}
 need(requisitions&&typeof requisitions==='object'&&!Array.isArray(requisitions)&&Object.entries(requisitions).every(([id,value])=>uuid(id)&&typeof value==='string'&&value.length>0&&value.length<128),'current original requisition mapping malformed')
 return{nativeModel:model,feed,requisitions}
}
export async function runCurrentAshby(options,openingPacket,{sourceDeadline=null,callerSignal=options.signal}={}){
 // The initial publisher response already consumed one request in the outer
 // reader. Its signal also preserves the original whole-source deadline.
 const remainingBytes=(options.maxTotalBytes??32*1024*1024)-Buffer.from(openingPacket.bodyBase64,'base64').length
 const reader=createCurrentReader({...options,maxRequests:(options.maxRequests??12)-1,maxTotalBytes:remainingBytes},url=>url===ROOT||url===REQ||nativeURLs.has(url)||programURLs.has(url),{requestCeiling:12,sourceDeadline}),responses=[openingPacket],at=(typeof options.now==='function'?options.now():options.now)??new Date().toISOString()
 const read=async(url,kind,phase)=>{const p=await reader.read(url,{kind,phase});responses.push({...p,requestedUrl:url,phase});return p}
 try{const passes=[];for(const phase of ['opening','closing']){
  const own=phase==='opening'?openingPacket:await read(ROOT,'html',phase),authority=publisher(own.text)
  reader.check()
  for(const programme of authority.programmes){const p=await read(programme.url,'javascript',phase);need(p.sha256===programme.sha256&&Buffer.from(p.bodyBase64,'base64').length===programme.bytes,'complete connected programme bytes changed')}
  const tenant = authority.tenantPublicJobBoardID
  const board=await read(boardURL(tenant),'html',phase),feed=await read(feedURL(tenant),'json',phase),requisitions=await read(REQ,'json',phase),model=native(board.text,feed.text,requisitions.text);reader.check();passes.push({authority,...model})
 }
 need(same(passes[0],passes[1]),'closing publisher/native full records/requisitions changed');reader.check()
 const jobs=[],audit={source:'cribl',scopeDisposition:'current-declared-Ashby-native-observations',openingPublisher:passes[0].authority,closingPublisher:passes[1].authority,nativeOpeningFeed:passes[0].feed,nativeClosingFeed:passes[1].feed,nativeOpeningModel:passes[0].nativeModel,nativeClosingModel:passes[1].nativeModel,originalRequisitions:passes[0].requisitions,observedRecordCount:passes[0].feed.jobs.length,observedVacancyCount:0,currentNativeClientDataflowQualified:true,openingClosingNativeModelsEqual:true,qualifiedNativeVacancyObservationCount:0,nativeVacancyCountUnknown:true,roleDetailOrApplicationQualified:false,nativeCountriesInferred:false,allOriginalCriteriaRetained:true,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,verifiedEmpty:false,programmesExecuted:false,originalResponses:responses}
 attachSourceObservationEvidence(jobs,{source:'cribl',recordKind:'mixed',observedRecordCount:audit.observedRecordCount,observedVacancyCount:0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});if(options.onAudit)await reader.callback(options.onAudit,structuredClone(audit));reader.check();const result=attachInventoryEvidence(jobs,{status:'coverage-gap',surface:ROOT,firstParty:true,listingComplete:false,pagesFetched:responses.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:at,lifecycleCleanupAllowed:false,reason:'current-declared-Ashby-complete-original-observations-and-requisition-mapping-reconciled;unknown-workplace-countries-and-full-role/application-scope-held;no-India-or-company-zero'});reader.check();return result
 }catch(error){throw currentFailureWithEvidence(error,reader,callerSignal,{source:'cribl',originalResponses:responses,nativeTransport:reader.stats(),sourceScopeComplete:false,lifecycleCleanupAllowed:false})}finally{reader.close()}
}
