import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {reconcileRecruitmentStreamedHtml} from '../../scraper-support/utils/recruitmentStreamedHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {normalizeCountry} from '../../scraper-support/shared/ashbyPairNative20261027.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREERS='https://helloalma.com/careers/'
export const PARENT='https://www.springhealth.com/open-roles'
export const PARENT_API='https://www.springhealth.com/sh-app/api/jobs'
export const BOARD='https://jobs.ashbyhq.com/deaa6ad2-d184-436b-b69e-17f761da1d94'
export const NATIVE_API='https://api.ashbyhq.com/posting-api/job-board/deaa6ad2-d184-436b-b69e-17f761da1d94'
const ORG_ID='b0a54273-43f0-46b4-bb32-0d59ccd5752b'
const PROGRAMS=['489c16dbdaaccddd19499a7ca37e4aa4f392bd93a6a7f3d78da47c8e905e9398','d267cdd062f958d6f0802c8200989c44261f4f0597457fc3e829327fe07501cc']
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const sha=value=>createHash('sha256').update(value).digest('hex')
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Alma current: '+message),{failureKind:'parser_or_contract_error',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const one=(values,message)=>{need(values.length===1,message);return values[0]}
const classic=node=>node.tag==='script'&&node.sourceNamespace==='html'&&!node.attrs.src
  &&!Object.hasOwn(node.attrs,'nomodule')&&/^(?:|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type||'')
const allLocations=row=>[{location:row.location,address:row.address},...(row.secondaryLocations||[])]
const countries=row=>allLocations(row).map(location=>normalizeCountry(location.address?.postalAddress?.addressCountry))
const mentionsAlma=value=>/\bAlma\b/.test(value||'')
const explicit=row=>mentionsAlma(row.title)||row.department==='Alma'
const affiliated=row=>explicit(row)||mentionsAlma(row.descriptionPlain)
const canonical=(doc,url)=>need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'canonical missing or repeated').attrs.href===url,'canonical publisher changed')

function almaHandoff(html){
  const doc=readNativeDocument(reconcileRecruitmentStreamedHtml(html))
  canonical(doc,CAREERS)
  need(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Careers at Alma').length===1,'active Alma careers identity missing')
  need(doc.text(doc.nodes(n=>n.tag==='root')[0]).includes('Alma is joining Spring Health!'),'current Alma acquisition/handoff declaration missing')
  const link=one(doc.nodes(n=>n.tag==='a'&&n.attrs.href===PARENT&&doc.text(n)==='Careers at Spring Health'),'active current parent careers handoff missing')
  return {url:CAREERS,parentURL:link.attrs.href,label:doc.text(link)}
}

function parentProducer(html){
  const doc=readNativeDocument(html,{sourceRanges:true})
  canonical(doc,PARENT)
  need(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Open Roles').length===1,'active parent inventory heading missing')
  const schemas=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(n.raw))
  const organizations=schemas.flatMap(value=>value['@graph']||[value]).filter(value=>value['@type']==='Organization')
  need(organizations.some(org=>org.name==='Spring Health'&&org.url==='https://www.springhealth.com/'),'parent publisher identity missing')
  const programs=doc.nodes(classic).filter(node=>(node.raw||'').includes(PARENT_API)).map(node=>sha(node.raw))
  need(isDeepStrictEqual(programs,PROGRAMS),'complete declared parent jobs programs changed')
  need(doc.nodes(n=>n.attrs['fs-list-element']==='list'&&doc.hasClass(n,'open-roles__result-items')).length===1,'parent jobs output mount missing')
  return {url:PARENT,api:PARENT_API,programs}
}

function corporateRows(payload){
  need(payload&&Object.keys(payload).sort().join('|')==='locations|teams'&&Array.isArray(payload.locations)
    &&Array.isArray(payload.teams)&&payload.teams.length<=100,'parent inventory envelope changed')
  const rows=[],ids=new Set()
  for(const team of payload.teams){
    need(norm(team.name)&&['Corporate Jobs','Clinical Network'].includes(team.category)&&Array.isArray(team.roles),'parent team schema changed')
    for(const row of team.roles){
      need(typeof row.id==='string'&&!ids.has(row.id)&&norm(row.title)&&norm(row.location)&&Array.isArray(row.offices)
        &&row.offices.every(office=>norm(office.name))&&typeof row.link==='string'&&row.link===row.jobUrl,'parent role identity/location changed')
      ids.add(row.id)
      if(team.category==='Corporate Jobs')need(UUID.test(row.id)&&row.jobUrl===BOARD+'/'+row.id&&row.applyUrl===row.jobUrl+'/application','corporate role has a different native employer/identity')
      else need(row.jobUrl.startsWith('https://springhealth.my.site.com/jobposting/s/jobdescription?recordId='),'unreviewed clinical-network role endpoint')
      rows.push({...row,parentTeam:team.name,parentCategory:team.category})
    }
  }
  need(rows.length>0&&rows.length<=2000,'parent inventory empty state or size unqualified')
  return rows
}

function nativeRows(payload,rows){
  need(payload?.apiVersion==='1'&&Object.keys(payload).sort().join('|')==='apiVersion|jobs'&&Array.isArray(payload.jobs),'native inventory schema changed')
  const cards=rows.filter(row=>row.parentCategory==='Corporate Jobs'),byId=new Map(cards.map(row=>[row.id,row])),ids=new Set()
  need(cards.length===payload.jobs.length,'complete corporate/native memberships differ')
  for(const row of payload.jobs){
    const card=byId.get(row.id)
    need(card&&UUID.test(row.id)&&!ids.has(row.id)&&row.isListed===true,'native role identity/publication changed')
    ids.add(row.id)
    need(row.title===card.title&&row.jobUrl===card.jobUrl&&row.applyUrl===card.applyUrl&&row.department===card.parentTeam
      &&row.location===card.location&&Array.isArray(row.secondaryLocations),'native/corporate role fields disagree')
    need(isDeepStrictEqual(allLocations(row).map(location=>norm(location.location)),card.offices.map(office=>norm(office.name))),'native/corporate complete assigned locations disagree')
    need(typeof row.descriptionHtml==='string'&&row.descriptionHtml.length>100&&typeof row.descriptionPlain==='string'
      &&row.descriptionPlain.length>100,'complete native criteria unavailable')
  }
  return payload.jobs
}

function application(html,row){
  const doc=readNativeDocument(html,{sourceRanges:true})
  const script=one(doc.nodes(classic).filter(n=>/window\.__appData\s*=/.test(n.raw||'')),'active application data missing or ambiguous')
  const program=parse(script.raw,{ecmaVersion:'latest'}),statement=program.body[0],assignment=statement?.expression
  need(statement?.type==='ExpressionStatement'&&assignment?.type==='AssignmentExpression'&&assignment.operator==='='
    &&assignment.left.type==='MemberExpression'&&!assignment.left.computed&&assignment.left.object.name==='window'
    &&assignment.left.property.name==='__appData'&&assignment.right.type==='ObjectExpression','application data is not a literal assignment')
  need(!/__appData/.test(script.raw.slice(statement.end))&&!doc.nodes(classic).some(node=>node!==script&&/__appData/.test(node.raw||'')),'additional inline application state program')
  const data=JSON.parse(script.raw.slice(assignment.right.start,assignment.right.end)),org=data.organization,post=data.posting
  need(data.environment==='production'&&data.maintenanceMode===false&&data.schedulingMaintenanceMode===false,'native application unavailable')
  need(org?.organizationId===ORG_ID&&org.name==='Spring Health'&&org.publicWebsite==='https://www.springhealth.com/'
    &&org.hostedJobsPageSlug===BOARD.split('/').at(-1)&&org.isDemoOrg===false,'native application parent employer differs')
  need(post?.id===row.id&&post.title===row.title&&post.isListed===true&&post.isConfidential===false,'application role identity/publication changed')
  need(post.locationName===row.location&&isDeepStrictEqual(post.secondaryLocationNames,row.secondaryLocations.map(v=>v.location))
    &&post.departmentName===row.department&&post.descriptionHtml===row.descriptionHtml
    &&post.employmentType===row.employmentType&&post.workplaceType===row.workplaceType,'application full criteria/location fields differ')
  const schemas=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(n.raw))
  return {organization:{id:org.organizationId,name:org.name,website:org.publicWebsite,slug:org.hostedJobsPageSlug},posting:structuredClone(post),schemas}
}

export async function runCurrentAlma(options={}){
  options.signal?.throwIfAborted()
  const stamp=(options.now||(()=>new Date().toISOString()))();need(Number.isFinite(Date.parse(stamp)),'invalid collection clock')
  const allowed=new Set([CAREERS,PARENT,PARENT_API,NATIVE_API]),responses=[]
  const transport=createBoundedPublicCareerTransport({source:'alma',signal:options.signal,fetchImpl:options.fetchImpl,
    timeoutMs:options.timeoutMs??180000,requestIntervalMs:options.requestIntervalMs??1000,
    allowedURL:(url,method,body)=>allowed.has(url)&&method==='GET'&&body==null})
  const {signal}=transport
  const read=async(url,json=false)=>{
    const value=await(json?transport.fetchJson(url):transport.fetchText(url));signal.throwIfAborted()
    const serialized=json?JSON.stringify(value):value
    need(typeof serialized==='string'&&Buffer.byteLength(serialized)<=4000000,'native response exceeds bound')
    responses.push({url,contentKind:json?'parsed-json-serialization':'html',bytes:Buffer.byteLength(serialized),sha256:sha(serialized)})
    need(responses.length<=100&&responses.reduce((total,p)=>total+p.bytes,0)<=64000000,'collection exceeds bound')
    return value
  }
  const snapshot=async()=>{
    const almaHTML=await read(CAREERS),alma=almaHandoff(almaHTML),parentHTML=await read(PARENT),producer=parentProducer(parentHTML)
    const corporatePayload=await read(PARENT_API,true),cards=corporateRows(corporatePayload),nativePayload=await read(NATIVE_API,true)
    return {almaHTML,alma,parentHTML,producer,corporatePayload,cards,nativePayload,native:nativeRows(nativePayload,cards)}
  }
  try{
    const opening=await snapshot(),affiliates=opening.native.filter(affiliated),branded=affiliates.filter(explicit)
    need(branded.length>0,'current explicit Alma/native application sample unavailable')
    const unknown=affiliates.filter(row=>countries(row).some(value=>!value)),india=affiliates.filter(row=>countries(row).includes('India'))
    const candidates=[...new Map([branded[0],...unknown,...india].map(row=>[row.id,row])).values()]
    need(candidates.length<=20,'application verification exceeds collection bound')
    const opened=new Map(),closed=new Map()
    for(const row of candidates)allowed.add(row.applyUrl)
    for(const row of candidates)opened.set(row.id,application(await read(row.applyUrl),row))
    for(const row of candidates){const model=application(await read(row.applyUrl),row);need(isDeepStrictEqual(model,opened.get(row.id)),'closing native application changed');closed.set(row.id,model)}
    const closing=await snapshot()
    const closingInventoryMatches=isDeepStrictEqual(opening.alma,closing.alma)&&isDeepStrictEqual(opening.producer,closing.producer)
      &&isDeepStrictEqual(opening.corporatePayload,closing.corporatePayload)&&isDeepStrictEqual(opening.nativePayload,closing.nativePayload)
    need(closingInventoryMatches,'closing parent/native inventory or employer handoff changed')
    const failures=[{stage:'parent-employer-scope',reason:'The parent inventory mixes branded, shared-employer and clinical-network roles; a complete Alma-only boundary remains unqualified.'},
      ...unknown.map(row=>({stage:'native-detail',id:row.id,reason:'Alma-affiliated remote workplace lacks an explicit native country.',phase:'opening-and-closing'}))]
    const jobs=india.filter(row=>!unknown.includes(row)).map(row=>({source:'alma',company:'Alma',nativeEmployerName:'Spring Health',
      companyCareerPage:CAREERS,companyDomain:'helloalma.com',jobId:row.id,requisitionId:row.id,title:norm(row.title),country:'India',city:null,state:null,
      location:row.location,locations:structuredClone(allLocations(row)),sourceUrl:row.jobUrl,applyUrl:row.applyUrl,link:row.applyUrl,
      postingDate:row.publishedAt,originalPostingDate:null,employmentType:row.employmentType,remoteStatus:row.workplaceType,
      department:row.department,jobDescription:row.descriptionHtml,sourceDescription:row.descriptionHtml,nativeSourceRecord:structuredClone(row),
      sourceAffiliationEvidence:{brand:'Alma',nativeEmployer:'Spring Health',explicitTitleOrDepartment:explicit(row),descriptionMentionsAlma:mentionsAlma(row.descriptionPlain),corporateHandoff:opening.alma},
      sourceNativeApplication:opened.get(row.id),sourceDetailComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:stamp}))
    const limited=Number.isSafeInteger(options.maxJobs)&&options.maxJobs>0&&options.maxJobs<jobs.length
    if(limited)jobs.splice(options.maxJobs)
    const evidence={status:'coverage-gap',surface:CAREERS,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
      reportedTotal:null,indiaFacetCount:null,pagesFetched:responses.length,verifiedAt:stamp,
      reason:'Current Alma-to-Spring-Health migration is acquired; shared-employer coverage and explicit workplace-country gaps remain.'}
    const audit={source:'alma',observedAt:stamp,observedListingCount:opening.cards.length,nativePostingCount:opening.native.length,
      affiliatedRoleCount:affiliates.length,explicitBrandedRoleCount:branded.length,unresolvedCountryIds:unknown.map(row=>row.id),
      observedIndiaListingCount:unknown.length?null:india.length,candidateDetails:opening.cards.length,extractedDetailJobs:jobs.length,
      sourceScopeComplete:false,sourceCompanyWideScopeComplete:false,lifecycleCleanupAllowed:false,closingInventoryMatches,
      listingPaginationComplete:true,limited,failures,opening,closing,openingApplications:Object.fromEntries(opened),closingApplications:Object.fromEntries(closed),
      affiliatedRecords:affiliates,exclusions:opening.cards.filter(card=>!jobs.some(job=>job.jobId===card.id)&&!unknown.some(row=>row.id===card.id))
        .map(card=>({id:card.id,reason:india.some(row=>row.id===card.id)?'caller-output-limit':affiliates.some(row=>row.id===card.id)?'explicit-non-India-affiliated-native-country':'parent-role-affiliation-not-established',record:card})),
      responses,inventoryEvidence:evidence,productionWrites:false}
    attachSourceObservationEvidence(jobs,{source:'alma',recordKind:'vacancy-rows',observedRecordCount:opening.cards.length,observedVacancyCount:opening.cards.length,sourceScopeComplete:false})
    Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});if(jobs.length)jobs[0].nativeCollectionEvidence=audit
    attachInventoryEvidence(jobs,evidence)
    if(typeof options.onAudit==='function')await options.onAudit(structuredClone(audit))
    signal.throwIfAborted();return jobs
  }finally{transport.close()}
}
