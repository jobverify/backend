import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {PROVIDER_METADATA} from './metadata.js'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralFlightRecords} from '../../scraper-support/utils/kulaFlight.js'
import {reconcileRecruitmentStreamedHtml} from '../../scraper-support/utils/recruitmentStreamedHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {createPublishingGapAtsScraper} from '../../scraper-support/utils/publishingGapAts.js'
import {normalizeCountry} from '../../scraper-support/shared/ashbyPairNative20261027.js'
import {attachInventoryEvidence,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const HOME='https://abnormal.ai/',CAREERS=HOME+'careers',LISTING=CAREERS+'/open-roles'
const API='https://api.ashbyhq.com/posting-api/job-board/abnormal.ai'
const ORGANIZATION='fe81b782-5549-4a83-9afd-a6148cdb877b'
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const sha=value=>createHash('sha256').update(value).digest('hex')
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Abnormal current collection: '+message),{failureKind:'parser_or_contract_error',abortRetries:true})}
const one=(values,message)=>{need(values.length===1,message);return values[0]}
const text=html=>{const doc=readNativeDocument(html);return doc.text(doc.nodes(n=>n.tag==='root')[0])}
const sorted=rows=>[...rows].sort((a,b)=>a.id.localeCompare(b.id))
const classic=node=>node.tag==='script'&&node.sourceNamespace==='html'&&!node.attrs.src
  &&!Object.hasOwn(node.attrs,'nomodule')&&/^(?:|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type||'')
const roleURL=id=>CAREERS+'/jobs/'+id
const canonical=(doc,url)=>need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'canonical declaration missing or repeated').attrs.href===url,'canonical publisher identity changed')
const locations=row=>[{location:row.location,address:row.address},...(row.secondaryLocations||[])]
const country=location=>normalizeCountry((location.address?.postalAddress||location.address||{}).addressCountry)

function qualifyHome(html){
  const doc=readNativeDocument(html)
  need(activeHead(html).titles.some(t=>t.endsWith('| Abnormal AI')),'employer identity changed')
  canonical(doc,'https://abnormal.ai')
  need(doc.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'',HOME).href===CAREERS&&doc.text(n)==='Careers').length>0,'active employer careers handoff unavailable')
}
function qualifyCareers(html){
  const doc=readNativeDocument(html)
  need(activeHead(html).titles.some(t=>t.startsWith('Careers at Abnormal AI')),'careers identity changed')
  canonical(doc,CAREERS)
  const main=one(doc.nodes(n=>n.tag==='main'),'active careers main unavailable')
  need(doc.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'',CAREERS).href===LISTING&&/open roles|all roles/i.test(doc.text(n)),main).length>0,'active open-roles handoff unavailable')
}
function flight(html,predicate){
  const doc=readNativeDocument(html,{sourceRanges:true})
  const frames=doc.nodes(classic).filter(n=>n.raw?.trim().startsWith('self.__next_f.push(')).map(n=>'<script>'+n.raw+'</script>').join('')
  const records=readLiteralFlightRecords(frames,{allowEmptyAsyncStreams:true})
  need(records,'active literal Flight data unavailable')
  const models=[]
  const walk=(value,depth=0)=>{
    need(depth<100,'native model nesting exceeds bound')
    if(!value||typeof value!=='object')return
    if(predicate(value))models.push(value)
    for(const child of Object.values(value))walk(child,depth+1)
  }
  for(const record of records.values())if(record.kind==='model')walk(record.value)
  return {model:one(models,'native recruitment model missing or ambiguous'),records}
}
function listing(html){
  need(isDeepStrictEqual(activeHead(html).titles,['Open Roles | Abnormal AI']),'listing identity changed')
  const {model}=flight(html,v=>Object.hasOwn(v,'jobs'))
  need(Array.isArray(model.jobs)&&model.jobs.length>0&&model.jobs.length<=1000,'complete native listing unavailable')
  const doc=readNativeDocument(reconcileRecruitmentStreamedHtml(html))
  const main=one(doc.nodes(n=>n.tag==='main'),'completed listing main unavailable')
  need(doc.nodes(n=>/^h[1-3]$/.test(n.tag)&&doc.text(n)==='Open Roles',main).length===1,'active listing heading unavailable')
  const rows=sorted(model.jobs),ids=new Set()
  const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href?.startsWith('/careers/jobs/'),main)
  need(links.length===rows.length,'rendered listing and native model membership differ')
  const byUrl=new Map()
  for(const link of links){
    const url=new URL(link.attrs.href,HOME).href
    need(!byUrl.has(url),'duplicate rendered role identity')
    byUrl.set(url,link)
  }
  for(const row of rows){
    need(UUID.test(row.id)&&!ids.has(row.id)&&norm(row.title)&&norm(row.location)&&norm(row.departmentName),'native listing identity or scope unavailable')
    ids.add(row.id)
    const card=byUrl.get(roleURL(row.id));need(card,'native role has no active exact detail link')
    const labels=doc.nodes(n=>n.tag==='span',card).map(n=>doc.text(n))
    need(labels.includes(norm(row.title))&&labels.includes(norm(row.location)),'rendered role title/location differs from native model')
  }
  return rows
}
function corporateRole(html,row,card){
  const doc=readNativeDocument(reconcileRecruitmentStreamedHtml(html))
  canonical(doc,roleURL(row.id))
  need(isDeepStrictEqual(activeHead(html).titles,[row.title+' | Careers | Abnormal AI']),'corporate role title changed')
  const main=one(doc.nodes(n=>n.tag==='main'),'active role main unavailable')
  need(doc.text(doc.nodes(n=>n.tag==='h1',main)[0])===norm(row.title),'active role title disagrees')
  const {model,records}=flight(html,v=>Object.hasOwn(v,'contentHtml'))
  need(model.id===row.id&&model.title===row.title&&model.location===row.location&&model.department===card.departmentName,'corporate role identity/location differs from listing')
  need(model.applyUrl===row.applyUrl,'corporate application handoff differs from native posting')
  let content=model.contentHtml
  const seen=new Set()
  while(typeof content==='string'&&/^\$[0-9a-f]+$/i.test(content)){
    const id=content.slice(1);need(!seen.has(id)&&seen.size<10,'cyclic native criteria reference');seen.add(id)
    const record=records.get(id)
    need(record&&['text','model'].includes(record.kind)&&typeof record.value==='string','native criteria reference is not text')
    content=record.value
    if(record.kind==='text')break
  }
  need(typeof content==='string'&&text(content).length>100,'full native criteria unavailable')
  need(text(content)===text(row.descriptionHtml),'corporate and native application criteria differ')
  need(doc.text(main).includes(text(content)),'complete native criteria are not in active role content')
  need(doc.nodes(n=>n.attrs.id==='ashby_embed',main).length===1&&doc.nodes(n=>n.tag==='a'&&n.attrs.href==='#apply'&&doc.text(n)==='Apply Now',main).length>0,'active application mount unavailable')
  return {model:structuredClone(model),descriptionHtml:content}
}
function application(html,row){
  const doc=readNativeDocument(html,{sourceRanges:true})
  need(isDeepStrictEqual(activeHead(html).titles,[row.title+' @ abnormal.ai']),'native application title differs')
  const script=one(doc.nodes(classic).filter(n=>/window\.__appData\s*=/.test(n.raw||'')),'active application data missing or ambiguous')
  const program=parse(script.raw,{ecmaVersion:'latest'}),assignment=program.body[0]?.expression
  need(program.body[0]?.type==='ExpressionStatement'&&assignment?.type==='AssignmentExpression'&&assignment.operator==='='
    &&assignment.left.type==='MemberExpression'&&!assignment.left.computed&&assignment.left.object.name==='window'
    &&assignment.left.property.name==='__appData'&&assignment.right.type==='ObjectExpression','native application data is not a literal assignment')
  // The observed remainder is the asset loader. Do not use a stale first
  // assignment if another inline program also reads or changes this model.
  need(!/__appData/.test(script.raw.slice(program.body[0].end))
    &&!doc.nodes(classic).some(node=>node!==script&&/__appData/.test(node.raw||'')),'additional inline application data program is unqualified')
  const app=JSON.parse(script.raw.slice(assignment.right.start,assignment.right.end))
  const org=app.organization,post=app.posting
  need(app.environment==='production'&&app.maintenanceMode===false&&app.schedulingMaintenanceMode===false,'native application is unavailable')
  need(org?.organizationId===ORGANIZATION&&org.name==='abnormal.ai'&&org.hostedJobsPageSlug==='abnormal.ai'
    &&org.publicWebsite===HOME&&org.isDemoOrg===false,'native application employer differs')
  need(post?.id===row.id&&post.title===row.title&&post.isListed===true&&post.isConfidential===false,'native application role identity or publication changed')
  need(post.locationName===row.location&&isDeepStrictEqual(post.secondaryLocationNames,(row.secondaryLocations||[]).map(v=>v.location)), 'native application workplace scope differs')
  need(post.employmentType===row.employmentType&&post.workplaceType===row.workplaceType,'native employment/workplace type differs')
  need(post.departmentName===row.department&&text(post.descriptionHtml)===text(row.descriptionHtml),'native application criteria or department differs')
  return {organization:{organizationId:org.organizationId,name:org.name,hostedJobsPageSlug:org.hostedJobsPageSlug,publicWebsite:org.publicWebsite},posting:structuredClone(post)}
}

export async function collectCurrentAbnormal(options={}){
  const stamp=(options.now||(()=>new Date().toISOString()))();need(Number.isFinite(Date.parse(stamp)),'invalid collection clock')
  const allowed=new Set([HOME,CAREERS,LISTING,API]),responses=[],failures=[]
  const transport=createBoundedPublicCareerTransport({source:PROVIDER_METADATA.source,signal:options.signal,
    fetchText:options.fetchText,fetchJson:options.fetchJson,fetchImpl:options.fetchImpl,
    timeoutMs:options.timeoutMs??180000,requestIntervalMs:options.requestIntervalMs??1000,
    allowedURL:(url,method,body)=>allowed.has(url)&&method==='GET'&&body==null})
  const {signal}=transport
  const read=async(url,json=false)=>{
    const value=await(json?transport.fetchJson(url):transport.fetchText(url))
    signal.throwIfAborted()
    const serialized=json?JSON.stringify(value):value
    need(typeof serialized==='string'&&Buffer.byteLength(serialized)<=4000000,'native response exceeds parser bound')
    responses.push({url,contentKind:json?'parsed-json-serialization':'html',bytes:Buffer.byteLength(serialized),contentSha256:sha(serialized)})
    need(responses.length<=120&&responses.reduce((sum,p)=>sum+p.bytes,0)<=64000000,'native collection exceeds bound')
    return value
  }
  const snapshot=async()=>{
    qualifyHome(await read(HOME));qualifyCareers(await read(CAREERS))
    const cards=listing(await read(LISTING)),payload=await read(API,true)
    need(payload?.apiVersion==='1'&&Array.isArray(payload.jobs)&&payload.jobs.length<=1000,'native public API schema changed')
    const mapped=await createPublishingGapAtsScraper(PROVIDER_METADATA).run({signal,fetchJson:async url=>{need(url===API,'unexpected API contract');return payload}})
    const rows=sorted(payload.jobs.filter(r=>r.isListed))
    need(isDeepStrictEqual(cards.map(r=>({id:r.id,title:r.title,location:r.location})),rows.map(r=>({id:r.id,title:r.title,location:r.location}))),'corporate listing and public API inventory differ')
    return {cards,payload,mapped,nativeScope:readInventoryEvidence(mapped)}
  }
  try{
    const opening=await snapshot(),nativeById=new Map(opening.payload.jobs.map(row=>[row.id,row])),cardsById=new Map(opening.cards.map(row=>[row.id,row]))
    if(!opening.nativeScope?.listingComplete)failures.push({stage:'native-inventory',reason:opening.nativeScope?.reason||'native inventory scope unqualified'})
    const active=opening.payload.jobs.filter(row=>row.isListed)
    const selected=active.filter(row=>locations(row).some(location=>country(location)==='India'))
    const unresolved=active.filter(row=>locations(row).some(location=>!country(location)))
    if(unresolved.length)failures.push({stage:'native-country',reason:'explicit native workplace country unavailable',ids:unresolved.map(row=>row.id)})
    need(selected.length<=40,'selected native roles exceed collection bound')
    // If the declared board has no India roles, one actual foreign application
    // still verifies the live employer tenant. Global empty listings require a
    // separately established empty-state contract and are never assumed here.
    const candidates=selected.length?selected:[active[0]]
    need(candidates.every(Boolean),'native tenant context unavailable')
    const pairs=new Map(),closingPairs=new Map()
    for(const row of candidates){allowed.add(roleURL(row.id));allowed.add(row.applyUrl)}
    const readPair=async row=>({corporate:corporateRole(await read(roleURL(row.id)),row,cardsById.get(row.id)),application:application(await read(row.applyUrl),row)})
    const qualify=async(row,target,phase)=>{
      try{target.set(row.id,await readPair(row))}
      catch(error){signal.throwIfAborted();if(error.publicReadFailure||error.status)throw error
        failures.push({stage:'native-detail',phase,id:row.id,reason:error.message})}
    }
    for(const row of candidates)await qualify(row,pairs,'opening')
    for(const row of candidates)if(pairs.has(row.id))await qualify(row,closingPairs,'closing')
    const closing=await snapshot()
    const closingInventoryMatches=isDeepStrictEqual(opening.cards,closing.cards)
      &&isDeepStrictEqual({...opening.payload,jobs:sorted(opening.payload.jobs)},{...closing.payload,jobs:sorted(closing.payload.jobs)})
    need(closingInventoryMatches,'native inventory or criteria changed during collection')
    const qualified=[]
    for(const row of candidates){
      if(!pairs.has(row.id)||!closingPairs.has(row.id))continue
      if(!isDeepStrictEqual(pairs.get(row.id),closingPairs.get(row.id))){failures.push({stage:'native-detail',phase:'closing',id:row.id,reason:'native criteria or application changed during collection'});continue}
      if(!selected.some(selectedRow=>selectedRow.id===row.id))continue
      const mapped=opening.mapped.find(job=>job.jobId===row.id)
      if(!mapped||normalizeCountry(mapped.country)!=='India'){failures.push({stage:'native-country',id:row.id,reason:'explicit India role did not map consistently'});continue}
      const pair=pairs.get(row.id),postal=(locations(row).find(location=>country(location)==='India')?.address?.postalAddress)||{}
      const locality=norm(postal.addressLocality),hasVisibleCity=locality&&norm(mapped.location).toLowerCase().includes(locality.toLowerCase())
      need(typeof row.publishedAt==='string'&&Number.isFinite(Date.parse(row.publishedAt))&&Date.parse(row.publishedAt)<=Date.parse(stamp),'native publication date unavailable or future')
      qualified.push({...mapped,source:PROVIDER_METADATA.source,company:PROVIDER_METADATA.companyName,companyDomain:'abnormal.ai',companyCareerPage:CAREERS,atsPlatform:'ashby',
        country:'India',city:hasVisibleCity?mapped.city:null,state:hasVisibleCity?mapped.state:null,
        location:mapped.location,locations:structuredClone(locations(row)),department:pair.corporate.model.department,nativeAtsDepartment:row.department,
        sourceUrl:roleURL(row.id),detailUrl:roleURL(row.id),nativeAtsUrl:row.jobUrl,applyUrl:row.applyUrl,link:row.applyUrl,
        postingDate:row.publishedAt,sourcePostingDate:row.publishedAt,originalPostingDate:null,sourceListingUpdatedAt:cardsById.get(row.id).updatedAt??null,
        jobDescription:row.descriptionHtml,sourceDescription:row.descriptionHtml,nativeDescriptionPlain:row.descriptionPlain,
        nativeSourceRecord:structuredClone(nativeById.get(row.id)),sourceNativeRole:structuredClone(pair),
        sourceCountryEvidence:{method:'explicit-native-postal-country-with-corporate-and-application-location-reconciliation',nativeLocations:structuredClone(locations(row)),countryInferredFromCity:false},
        sourceDetailComplete:true,sourceRenderedCriteriaComplete:true,sourceApplicationQualificationComplete:true,scrapedAt:stamp})
    }
    const limited=Number.isSafeInteger(options.maxJobs)&&options.maxJobs>0&&options.maxJobs<qualified.length
    const jobs=limited?qualified.slice(0,options.maxJobs):qualified,complete=failures.length===0&&!limited
    const evidence={status:complete?'complete-inventory':'coverage-gap',surface:LISTING,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,
      pagesFetched:responses.length,reportedTotal:complete?active.length:null,indiaFacetCount:complete?selected.length:null,verifiedAt:stamp,
      reason:complete?'Current employer handoff, complete corporate/API membership, explicit countries, complete selected criteria and native applications agree in opening and closing reads.':'Current native collection has unresolved role, country or output-limit conditions.'}
    const audit={source:PROVIDER_METADATA.source,publication:'employer-declared-ashby-public-board',sourceScopeComplete:complete,sourceDeclaredBoardScopeComplete:complete,
      sourceCompanyWideScopeComplete:false,sourceLifecycleCleanupVerified:complete,lifecycleCleanupAllowed:complete,
      observedListingCount:active.length,candidateDetails:active.length,selectedIndiaDetails:selected.length,
      observedIndiaListingCount:unresolved.length?null:selected.length,nonIndiaListingCount:unresolved.length?null:active.length-selected.length,
      extractedDetailJobs:jobs.length,failures,limited,closingInventoryMatches,listingPaginationComplete:true,finalInventoryReadAfterDetails:true,
      opening:{cards:opening.cards,payload:opening.payload},closing:{cards:closing.cards,payload:closing.payload},
      rolePairs:Object.fromEntries(pairs),closingRolePairs:Object.fromEntries(closingPairs),
      exclusions:active.filter(row=>!selected.some(s=>s.id===row.id)).map(row=>({id:row.id,locations:structuredClone(locations(row)),reason:unresolved.includes(row)?'unqualified-country':'explicit-non-India-native-countries'})),
      responses,inventoryEvidence:evidence,productionWrites:false}
    for(const job of jobs)Object.assign(job,{sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete})
    Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
    if(jobs.length)jobs[0].nativeCollectionEvidence=audit
    attachInventoryEvidence(jobs,evidence)
    signal.throwIfAborted();return jobs
  }finally{transport.close()}
}
