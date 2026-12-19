import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {decodeHTML} from 'entities'
import {SOURCE,COMPANY,CAREERS_URL,API_URL,collectCorporateThoughtworks,corporateContract} from './script.js'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {normalizeCountry} from '../../scraper-support/shared/ashbyPairNative20261027.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const BOARD='https://jobs.ashbyhq.com/thoughtworks'
const NATIVE_API='https://api.ashbyhq.com/posting-api/job-board/thoughtworks'
const ORGANIZATION='3534b224-4edd-469b-9618-be3483bfd8c6'
const EMBED_SHA='ea43a74aa60cae3d53698b9a4a3f4fa6f74bb33001bd0c1b88b0de13d8fe67d1'
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const sha=value=>createHash('sha256').update(value).digest('hex')
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Thoughtworks current: '+message),{
  failureKind:'parser_or_contract_error',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const one=(values,message)=>{need(values.length===1,message);return values[0]}
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)
const country=value=>value==='Việt Nam'?'Vietnam':normalizeCountry(value)
const locations=row=>[{location:row.location,address:row.address},...row.secondaryLocations]
const postal=location=>location.address?.postalAddress
const text=html=>{const doc=readNativeDocument(html);return norm(decodeHTML(doc.text(doc.nodes(n=>n.tag==='root')[0])))}
const classic=node=>node.tag==='script'&&node.sourceNamespace==='html'&&!node.attrs.src
  &&!Object.hasOwn(node.attrs,'nomodule')&&/^(?:|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type||'')

// Ashby's editor contains legacy HTML as text inside paragraphs. Replace only
// those complete text paragraphs in a comparison projection. Keep all original
// corporate/API/application HTML as evidence and publish the corporate HTML.
function criteriaProjection(html){
  need(typeof html==='string'&&Buffer.byteLength(html)<=1000000,'native criteria exceed bound')
  const doc=readNativeDocument(html,{sourceRanges:true})
  const ranges=doc.nodes(n=>n.tag==='p').filter(n=>/^<(?:div|h[1-6]|p|ul|ol)\b/i.test(doc.text(n)))
    .map(node=>({start:node.sourceStart,end:node.sourceEnd,html:doc.text(node)})).sort((a,b)=>a.start-b.start)
  need(ranges.length<=20&&ranges.every((part,i)=>Number.isInteger(part.start)&&Number.isInteger(part.end)
    &&part.start<part.end&&(!i||ranges[i-1].end<=part.start)),'encoded native criteria ranges conflict')
  let projected=html
  for(const part of ranges.toReversed())projected=projected.slice(0,part.start)+part.html+projected.slice(part.end)
  const value=text(projected)
  need(value.length>=100,'complete native criteria unavailable')
  return {text:value,encodedParagraphs:ranges.length,comparisonSha256:sha(value)}
}

function qualifyEmbed(program){
  need(sha(program)===EMBED_SHA,'whole declared application embed program changed')
  // Reviewed complete SDK bytes bind the employer base URL and the corporate
  // data-jid to /{id}/application in application-form-only mode.
  need(program.includes('https://jobs.ashbyhq.com/thoughtworks')&&program.includes('application-form-only')
    &&program.includes('data-jid'),'declared native application construction unavailable')
}

function reconcileInventory(payload,corporate){
  need(record(payload)&&Object.keys(payload).sort().join('|')==='apiVersion|jobs'&&payload.apiVersion==='1'
    &&Array.isArray(payload.jobs)&&payload.jobs.length>0&&payload.jobs.length<=2000,'unqualified native inventory envelope or empty state')
  const cards=corporateContract.nativeListing(corporate),byId=new Map(cards.map(row=>[row.sourceSystemId,row])),ids=new Set()
  need(cards.length===payload.jobs.length,'corporate and native inventory counts differ')
  const mismatches=[]
  for(const row of payload.jobs){
    need(record(row)&&Object.keys(row).sort().join('|')==='address|applyUrl|department|descriptionHtml|descriptionPlain|employmentType|id|isListed|isRemote|jobUrl|location|publishedAt|secondaryLocations|team|title|workplaceType'
      &&UUID.test(row.id)&&!ids.has(row.id)&&byId.has(row.id),'native role identity/schema missing, repeated or outside corporate inventory')
    ids.add(row.id)
    need(['title','department','location','publishedAt','descriptionHtml','descriptionPlain'].every(key=>typeof row[key]==='string'&&norm(row[key]))
      &&(row.team===null||typeof row.team==='string')&&row.isListed===true&&typeof row.isRemote==='boolean'
      &&['FullTime','PartTime','Intern','Contract','Temporary'].includes(row.employmentType)
      &&['OnSite','Remote','Hybrid'].includes(row.workplaceType),'native role publication or fields unavailable')
    need(Array.isArray(row.secondaryLocations)&&row.secondaryLocations.length<=40,'native secondary location schema changed')
    need(row.jobUrl===BOARD+'/'+row.id&&row.applyUrl===row.jobUrl+'/application','native role application escapes declared employer/identity')
    const card=byId.get(row.id),all=locations(row),primaryCountry=country(card.country)
    need(primaryCountry&&norm(card.name)===norm(row.title),'corporate/native title or explicit country unavailable')
    need(Object.values(corporate.countryMapping).includes(card.country),'corporate country is outside declared country mapping')
    for(const location of all){
      const address=postal(location)
      need(record(location)&&norm(location.location)&&record(address)&&country(address.addressCountry)
        &&country(address.addressCountry)===primaryCountry,'native primary/secondary postal country differs from explicit corporate country')
      need((norm(address.addressLocality)||norm(address.addressRegion))
        &&[address.addressLocality,address.addressRegion].every(value=>value==null||typeof value==='string'),'native postal assigned address unavailable')
    }
    const assigned=[...new Set(all.map(location=>[postal(location).addressLocality,postal(location).addressRegion].filter(Boolean).map(norm).join(', ')))]
    need(assigned.join('; ')===card.location,'all corporate and native assigned addresses differ')
    const nativeMode={OnSite:'On-site',Hybrid:'Hybrid',Remote:'Remote'}[row.workplaceType]
    if(card.locationType!==nativeMode)mismatches.push({id:row.id,corporate:card.locationType,native:row.workplaceType})
  }
  return {cards,byId,selected:payload.jobs.filter(row=>country(postal(locations(row)[0]).addressCountry)==='India'),mismatches}
}

function application(html,row){
  const doc=readNativeDocument(html,{sourceRanges:true})
  need(activeHead(html).titles.length===1&&norm(activeHead(html).titles[0])===norm(row.title+' @ Thoughtworks'),'native application title differs')
  const script=one(doc.nodes(classic).filter(n=>/window\.__appData\s*=/.test(n.raw||'')),'active native application data missing or ambiguous')
  const program=parse(script.raw,{ecmaVersion:'latest'}),assignment=program.body[0]?.expression
  need(program.body[0]?.type==='ExpressionStatement'&&assignment?.type==='AssignmentExpression'&&assignment.operator==='='
    &&assignment.left.type==='MemberExpression'&&!assignment.left.computed&&assignment.left.object.name==='window'
    &&assignment.left.property.name==='__appData'&&assignment.right.type==='ObjectExpression','native application data is not a literal assignment')
  need(!/__appData/.test(script.raw.slice(program.body[0].end))
    &&!doc.nodes(classic).some(node=>node!==script&&/__appData/.test(node.raw||'')),'additional inline application data program is unqualified')
  const app=JSON.parse(script.raw.slice(assignment.right.start,assignment.right.end)),org=app.organization,post=app.posting
  need(app.environment==='production'&&app.maintenanceMode===false&&app.schedulingMaintenanceMode===false,'native application unavailable')
  need(org?.organizationId===ORGANIZATION&&org.name===COMPANY&&org.hostedJobsPageSlug==='thoughtworks'
    &&org.publicWebsite==='https://www.thoughtworks.com/'&&org.customJobsPageUrl===CAREERS_URL&&org.isDemoOrg===false,'native application employer identity differs')
  need(post?.id===row.id&&post.title===row.title&&post.isListed===true&&post.isConfidential===false,'native application role identity or publication differs')
  need(post.locationName===row.location&&isDeepStrictEqual(post.secondaryLocationNames,row.secondaryLocations.map(v=>v.location)),'native application assigned locations differ')
  need(post.employmentType===row.employmentType&&post.workplaceType===row.workplaceType
    &&post.departmentName===row.department&&post.descriptionHtml===row.descriptionHtml,'native application employment, department or full criteria differ')
  need(post.applicationDeadline===null||typeof post.applicationDeadline==='string'&&Number.isFinite(Date.parse(post.applicationDeadline)),'native application deadline invalid')
  return {organization:{organizationId:org.organizationId,name:org.name,hostedJobsPageSlug:org.hostedJobsPageSlug,
    publicWebsite:org.publicWebsite,customJobsPageUrl:org.customJobsPageUrl},posting:structuredClone(post)}
}

export async function collectCurrentThoughtworks(options={}){
  options.signal?.throwIfAborted()
  const stamp=(options.now||(()=>new Date().toISOString()))(),checkedAt=Date.parse(stamp)
  need(Number.isFinite(checkedAt),'invalid observation clock')
  const allowed=new Set([CAREERS_URL,API_URL,corporateContract.embedURL,NATIVE_API,...corporateContract.programs.map(([url])=>url)])
  const responses=[],failures=[]
  const fetchImpl=options.fetchPage?async(url,init)=>{
    const packet=await options.fetchPage(url,init)
    if(typeof packet?.body!=='string')return packet
    return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url||url})
  }:options.fetchImpl
  const transport=createBoundedPublicCareerTransport({source:SOURCE,signal:options.signal,fetchImpl,
    timeoutMs:options.timeoutMs??180000,requestIntervalMs:options.requestIntervalMs??1000,
    allowedURL:(url,method,body)=>allowed.has(url)&&method==='GET'&&body==null})
  const {signal}=transport
  const read=async(url,kind='html')=>{
    const value=await(kind==='json'?transport.fetchJson(url):kind==='js'?transport.fetchScript(url):transport.fetchText(url))
    signal.throwIfAborted()
    const serialized=kind==='json'?JSON.stringify(value):value
    need(typeof serialized==='string'&&Buffer.byteLength(serialized)<=4000000,'native response exceeds parser bound')
    responses.push({url,contentKind:kind==='json'?'parsed-json-serialization':kind,bytes:Buffer.byteLength(serialized),sha256:sha(serialized)})
    need(responses.length<=120&&responses.reduce((total,p)=>total+p.bytes,0)<=64000000,'native collection exceeds bound')
    if(url===API_URL){
      const rows=corporateContract.nativeListing(value)
      need(rows.filter(row=>row.country==='India').length<=20,'selected corporate roles exceed collection bound')
      for(const row of rows)allowed.add(CAREERS_URL+'/'+row.sourceSystemId)
    }
    return value
  }
  try{
    const partial=await collectCorporateThoughtworks({signal,now:()=>stamp,fetchPage:async url=>{
      const kind=url===API_URL?'json':corporateContract.programs.some(([program])=>program===url)?'js':'html'
      const body=await read(url,kind)
      return {url,status:200,headers:{'content-type':kind==='json'?'application/json':kind==='js'?'application/javascript':'text/html'},body:kind==='json'?JSON.stringify(body):body}
    }})
    const corporateAudit=partial.nativeCollectionEvidence,corporateOpening=corporateAudit.openingPayload
    qualifyEmbed(await read(corporateContract.embedURL,'js'))
    const opening=await read(NATIVE_API,'json'),scope=reconcileInventory(opening,corporateOpening)
    need(scope.selected.length>0,'a no-India collection requires a separately qualified native application sample')
    const partialById=new Map(partial.map(job=>[job.jobId,job]))
    const openingApps=new Map(),closingApps=new Map(),closingCorporate=new Map(),qualified=[]
    for(const row of scope.selected)allowed.add(row.applyUrl)
    for(const row of scope.selected){
      const job=partialById.get(row.id)
      need(job,'explicit native India role lacks a corporate detail')
      const projection=criteriaProjection(row.descriptionHtml)
      need(projection.text===text(job.sourceDescription),'complete corporate and native criteria differ')
      need(typeof row.publishedAt==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(row.publishedAt)
        &&Number.isFinite(Date.parse(row.publishedAt))&&Date.parse(row.publishedAt)<=checkedAt
        &&new Date(row.publishedAt).toISOString().slice(0,10)===job.postingDate.slice(0,10),'native publication date differs from corporate Date Posted')
      openingApps.set(row.id,{model:application(await read(row.applyUrl),row),criteriaComparison:projection})
    }
    for(const row of scope.selected){
      const card=scope.byId.get(row.id),job=partialById.get(row.id)
      const model=corporateContract.detailModel(await read(job.sourceUrl),card,corporateContract.assignedLocations(card,corporateOpening),checkedAt)
      const first=corporateContract.detailModel(job.sourceNativeDetail.html,card,job.locations,checkedAt)
      need(isDeepStrictEqual(first.proof,model.proof),'closing corporate role criteria or authority changed')
      closingCorporate.set(row.id,{html:model.html,criteriaHTML:model.criteria,metadata:model.metadata})
      const app=application(await read(row.applyUrl),row)
      need(isDeepStrictEqual(app,openingApps.get(row.id).model),'closing native application changed')
      closingApps.set(row.id,app)
      const nativeMode={OnSite:'On-site',Remote:'Remote',Hybrid:'Hybrid'}[row.workplaceType]
      const conflict=nativeMode!==card.locationType
      qualified.push({...job,companyDomain:'thoughtworks.com',companyCareerPage:CAREERS_URL,atsPlatform:'ashby',
        applyUrl:row.applyUrl,link:row.applyUrl,nativeAtsUrl:row.jobUrl,
        postingDate:row.publishedAt,sourcePostingDate:row.publishedAt,originalPostingDate:null,sourceListingUpdatedAt:card.updatedAt,
        closingDate:app.posting.applicationDeadline,employmentType:{FullTime:'Full Time',PartTime:'Part Time',Intern:'Intern',Contract:'Contract',Temporary:'Temporary'}[row.employmentType],
        remoteStatus:conflict?null:nativeMode,nativeAtsDepartment:row.department,nativeSourceRecord:structuredClone(row),
        sourceWorkplaceEvidence:{status:conflict?'conflicting-native-values':'agreed-native-values',corporate:card.locationType,native:row.workplaceType},
        sourceCountryEvidence:{method:'explicit-corporate-and-native-postal-countries',locations:structuredClone(locations(row)),countryInferredFromCity:false},
        sourceNativePublication:{field:'publishedAt',raw:row.publishedAt,corporateDatePosted:job.sourceNativePublication.raw,originalPublicationDateKnown:false},
        sourceNativeApplicationEvidence:{navigationTarget:'#apply-job',roleId:row.id,embedDeclaration:corporateContract.embedURL,
          embedSha256:EMBED_SHA,applicationUrl:row.applyUrl,navigationOnly:false,applicationAuthority:true,model:app},
        sourceDetailComplete:true,sourceRenderedCriteriaComplete:true,sourceApplicationQualificationComplete:true,scrapedAt:stamp})
    }
    const closingHomeHTML=await read(CAREERS_URL)
    need(isDeepStrictEqual(corporateContract.corporate(corporateAudit.homeHTML),corporateContract.corporate(closingHomeHTML)),'closing corporate producer authority changed')
    for(const {url,sha256:expected} of corporateAudit.producerPrograms)need(sha(await read(url,'js'))===expected,'closing whole corporate producer program changed')
    qualifyEmbed(await read(corporateContract.embedURL,'js'))
    const corporateClosing=await read(API_URL,'json'),closing=await read(NATIVE_API,'json')
    reconcileInventory(closing,corporateClosing)
    const closingInventoryMatches=isDeepStrictEqual(corporateOpening,corporateClosing)&&isDeepStrictEqual(opening,closing)
    need(closingInventoryMatches,'closing complete corporate/native inventory changed')
    const limited=Number.isSafeInteger(options.maxJobs)&&options.maxJobs>0&&options.maxJobs<qualified.length
    const jobs=limited?qualified.slice(0,options.maxJobs):qualified,complete=!limited
    const evidence={status:complete?'complete-inventory':'coverage-gap',surface:CAREERS_URL,firstParty:true,
      listingComplete:complete,lifecycleCleanupAllowed:complete,reportedTotal:complete?opening.jobs.length:null,
      indiaFacetCount:complete?scope.selected.length:null,pagesFetched:responses.length,verifiedAt:stamp,
      reason:complete?'Complete corporate/native membership, explicit countries, full India criteria and employer-declared native applications agree through closing reads.':'Output limit leaves the source inventory incomplete.'}
    const audit={source:SOURCE,sourceScopeComplete:complete,sourceDeclaredBoardScopeComplete:complete,sourceCompanyWideScopeComplete:false,
      sourceLifecycleCleanupVerified:complete,lifecycleCleanupAllowed:complete,observedListingCount:opening.jobs.length,
      observedIndiaListingCount:scope.selected.length,nonIndiaListingCount:opening.jobs.length-scope.selected.length,
      candidateDetails:opening.jobs.length,extractedDetailJobs:jobs.length,failures,limited,
      exclusions:opening.jobs.filter(row=>!scope.selected.includes(row)).map(row=>({id:row.id,reason:'explicit-non-India-native-countries',locations:structuredClone(locations(row))})),
      closingInventoryMatches,listingPaginationComplete:true,finalInventoryReadAfterDetails:true,producerProgramsReadAgainAtClosing:true,
      opening:{corporate:corporateOpening,native:opening},closing:{corporate:corporateClosing,native:closing},
      observations:corporateAudit.observations,openingCorporateHomeHTML:corporateAudit.homeHTML,closingCorporateHomeHTML:closingHomeHTML,
      corporateStage:corporateAudit,openingApplications:Object.fromEntries(openingApps),closingApplications:Object.fromEntries(closingApps),
      closingCorporateDetails:Object.fromEntries(closingCorporate),workplaceDiscrepancies:scope.mismatches,responses,inventoryEvidence:evidence,productionWrites:false}
    for(const job of jobs)Object.assign(job,{sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete})
    attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:opening.jobs.length,observedVacancyCount:opening.jobs.length,sourceScopeComplete:complete})
    Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
    if(jobs.length)jobs[0].nativeCollectionEvidence=audit
    attachInventoryEvidence(jobs,evidence)
    if(typeof options.onRecords==='function')await options.onRecords(structuredClone(audit.observations))
    signal.throwIfAborted()
    if(typeof options.onAudit==='function')await options.onAudit(structuredClone(audit))
    signal.throwIfAborted();return jobs
  }finally{transport.close()}
}
