import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {readOriginalNativeCriteria} from '../../scraper-support/native-sources/currentNativeCriteria20261106.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readCurrentHingeResponse} from './currentRead.js'
import profile from './currentProfile20261219.json' with {type:'json'}

const hash=value=>createHash('sha256').update(value).digest('hex')
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)
const fail=message=>Object.assign(Error('Hinge Health India current native: '+message),{abortRetries:true,softFailure:false,failureKind:'parser_or_contract_error',lifecycleCleanupAllowed:false,sourceScopeComplete:false})
const need=(ok,message)=>{if(!ok)throw fail(message)}
const clean=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const uuid=/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/
const countryFor=value=>value==='India'||value==='IN'?'India':['US','United States'].includes(value)?'United States':value==='Canada'||value==='CA'?'Canada':null

function nativeDocument(html,expectedContext){
 const doc=readNativeDocument(html,{sourceRanges:true}),scripts=doc.nodes(n=>n.tag==='script'&&/^\s*window\.__appData\s*=/.test(n.raw??''))
 need(scripts.length===1,'missing or ambiguous original native data owner')
 const script=scripts[0]
 need(!script.inert&&!script.attrs.src&&!Object.hasOwn(script.attrs,'nomodule')&&['','text/javascript','application/javascript'].includes(script.attrs.type??''),'inactive original native program')
 need(typeof script.attrs.nonce==='string'&&/^[\w-]{20,100}$/.test(script.attrs.nonce),'native nonce declaration changed')
 const metas=doc.nodes(n=>n.tag==='meta'&&n.attrs.name==='csp-nonce')
 need(metas.length===1&&metas[0].attrs.id==='csp-nonce'&&metas[0].attrs.content===script.attrs.nonce,'native CSP nonce declarations disagree')
 const program=parse(script.raw,{ecmaVersion:'latest'}),expression=program.body[0]?.expression,init=expression?.right
 need(expression?.type==='AssignmentExpression'&&expression.operator==='='&&expression.left?.type==='MemberExpression'&&!expression.left.computed&&expression.left.object?.name==='window'&&expression.left.property?.name==='__appData'&&init?.type==='ObjectExpression','original native assignment changed')
 const app=JSON.parse(script.raw.slice(init.start,init.end)),programContext=script.raw.slice(0,init.start)+'"!ORIGINAL_APP_DATA!"'+script.raw.slice(init.end)
 const open=html.slice(script.sourceStart,script.sourceOpenEnd),normalizedOpen=open.replace('nonce="'+script.attrs.nonce+'"','nonce="!NONCE!"')
 let context=html.slice(0,script.sourceStart)+normalizedOpen+programContext+html.slice(script.sourceCloseStart)
 const metaOpen=html.slice(metas[0].sourceStart,metas[0].sourceOpenEnd)
 context=context.replace(metaOpen,metaOpen.replace('content="'+script.attrs.nonce+'"','content="!NONCE!"'))
 need(hash(context)===expectedContext&&hash(programContext)===profile.loaderSHA256,'whole original native document or loader context changed')
 need(canonical({...app,posting:null,jobBoard:null})===canonical(profile.envelope),'native organization, feature, theme or app envelope changed')
 return app
}

function corporate(html,url){
 let context=html
 if(url===profile.cultureUrl){
  // These two raw opaque support values vary between genuine acquisitions.
  // Their complete surrounding bytes stay pinned. They are not interpreted,
  // followed or recruitment authority; the support channel remains unknown.
  const patterns=[/href="\/cdn-cgi\/l\/email-protection#[a-f0-9]{62}"/g,/data-cfemail="[a-f0-9]{62}"/g]
  for(const [at,pattern]of patterns.entries()){need([...context.matchAll(pattern)].length===1,'whole corporate support context changed');context=context.replace(pattern,at===0?'href="/cdn-cgi/l/email-protection#!OPAQUE_SUPPORT!"':'data-cfemail="!OPAQUE_SUPPORT!"')}
 }
 need(hash(context)===profile.corporateContextSHA256[url],'whole corporate authority context changed: '+url)
 const doc=readVisibleNativeDocument(html,{strict:true})
 const destination=url===profile.cultureUrl?profile.careersUrl:profile.boardUrl
 const anchors=doc.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string'&&n.attrs.href.replace(/[\t\n\r ]+$/,'')===destination)
 need(anchors.length===(url===profile.careersUrl?2:1),'current literal active corporate handoff changed')
 need(anchors.every(n=>url!==profile.careersUrl||doc.text(n)==='See open positions'),'current corporate handoff text changed')
}

function records(app,payload){
 need(app.posting===null&&app.jobBoard&&Array.isArray(app.jobBoard.jobPostings)&&app.jobBoard.stealthAccess===false,'current native board model changed')
 need(canonical({...app.jobBoard,jobPostings:null})===canonical(profile.boardConstants),'unreviewed native board scope or context changed')
 need(canonical(Object.keys(payload).sort())===canonical(profile.apiKeys)&&payload.apiVersion==='1'&&Array.isArray(payload.jobs)&&payload.jobs.length<=1000,'current public feed envelope changed')
 const briefs=app.jobBoard.jobPostings,raw=payload.jobs,byId=new Map(briefs.map(r=>[r.id,r]))
 need(raw.length===briefs.length&&byId.size===briefs.length,'native board and public feed membership disagree')
 const seen=new Set()
 for(const row of raw){
  need(row&&uuid.test(row.id)&&!seen.has(row.id)&&clean(row.title)&&row.isListed===true,'invalid, duplicate or unlisted native identity');seen.add(row.id)
  need(row.jobUrl===profile.boardUrl+'/'+row.id&&row.applyUrl===row.jobUrl+'/application','native role or application URL identity changed')
  const brief=byId.get(row.id)
  need(brief&&canonical(Object.keys(brief).sort())===canonical(profile.boardRowKeys)&&brief.title===row.title&&brief.locationName===row.location&&brief.workplaceType===row.workplaceType&&brief.employmentType===row.employmentType,'native board and feed title/location/employment identity disagree')
  need(typeof row.publishedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+00:00$/.test(row.publishedAt)&&Number.isFinite(Date.parse(row.publishedAt))&&new Date(row.publishedAt).toISOString()===row.publishedAt.replace('+00:00','Z'),'invalid original native calendar date')
  need(Array.isArray(row.secondaryLocations),'invalid secondary native locations')
 }
 return raw
}

export async function runCurrentHinge(options={}){
 const started=performance.now();let signal,fetchImpl,requestTimeoutMs,sourceTimeoutMs,maxJobs,maxPages,fetchText,fetchJson;try{signal=options.signal;signal?.throwIfAborted();({fetchImpl=fetch,requestTimeoutMs=20000,sourceTimeoutMs=180000,maxJobs,maxPages,fetchText,fetchJson}=options);signal?.throwIfAborted()}catch(error){signal?.throwIfAborted();throw error}
 need(maxJobs===undefined&&maxPages===undefined,'inventory caps are unsupported')
 need(fetchText===undefined&&fetchJson===undefined,'legacy body-only transports are unsupported by current collection')
 need(Number.isSafeInteger(sourceTimeoutMs)&&sourceTimeoutMs>=1&&sourceTimeoutMs<=180000,'invalid source deadline')
 const deadline=new AbortController(),expired=new DOMException('Hinge Health India source deadline exceeded','TimeoutError'),timer=setTimeout(()=>deadline.abort(expired),Math.max(0,sourceTimeoutMs-(performance.now()-started))),combined=signal?AbortSignal.any([signal,deadline.signal]):deadline.signal
 const audit={source:'hingehealthindia',productionWrites:false,publisherProgramsExecuted:false,companyScopeQualified:false,browserExecutionQualified:false,postingApiBrowserBindingQualified:false,lifecycleCleanupAllowed:false,sourceScopeComplete:false,scopeReasons:profile.permanentHolds,requests:[],openingRecords:null,closingRecords:null,finalRecords:null,details:[],closingDetails:[],heldRecords:[]}
 let terminal=null
 const check=()=>{signal?.throwIfAborted();if(performance.now()-started>=sourceTimeoutMs&&!deadline.signal.aborted)deadline.abort(expired);combined.throwIfAborted();if(terminal)throw terminal}
 const request=async(url,maxResponseBytes)=>{
  check()
  try{const response=await readCurrentHingeResponse(url,{fetchImpl,callerSignal:signal,sourceSignal:combined,checkSource:check,timeoutMs:requestTimeoutMs,maxResponseBytes});check();audit.requests.push({url,status:response.status,responseUrl:response.responseUrl,sha256:hash(response.body)});return response.body}
  catch(error){signal?.throwIfAborted();terminal=error;throw error}
 }
 const assets=async()=>{for(let offset=0;offset<profile.assets.length;offset+=4){check();const batch=await Promise.allSettled(profile.assets.slice(offset,offset+4).map(async p=>{const body=await request(p.url,p.maxBytes);need(hash(body)===p.sha256,'whole declared programme, stylesheet, manifest or asset changed: '+p.url)}));const failure=batch.find(r=>r.status==='rejected');if(failure)throw failure.reason}}
 try{
  for(const url of [profile.cultureUrl,profile.careersUrl])corporate(await request(url),url)
  await assets()
  const boardBody=await request(profile.boardUrl),app=nativeDocument(boardBody,profile.boardContextSHA256),apiBody=await request(profile.apiUrl),raw=records(app,JSON.parse(apiBody)),byId=new Map(app.jobBoard.jobPostings.map(r=>[r.id,r]))
  audit.openingRecords=raw;audit.openingBoard=app.jobBoard;audit.organization=app.organization;audit.originalApiBodySHA256=hash(apiBody)
  const jobs=[],selected=[]
  for(const row of raw){
   check();const reviewed=profile.criteria[row.id],country=countryFor(row.address?.postalAddress?.addressCountry),secondaryCountries=row.secondaryLocations.map(r=>countryFor(r.address?.postalAddress?.addressCountry))
   if(!reviewed&&country!=='India'&&!secondaryCountries.includes('India'))continue
   const reasons=[]
   if(!reviewed)reasons.push('unreviewed-whole-native-role-criteria-context')
   if(country!=='India'||secondaryCountries.some(c=>c!=='India'))reasons.push('native-role-country-or-alternative-unqualified')
   if(canonical(Object.keys(row).sort())!==canonical(profile.roleKeys))reasons.push('unreviewed-native-schema')
   if(reviewed&&hash(JSON.stringify(row))!==reviewed.apiSHA256)reasons.push('whole-native-role-record-or-written-criteria-changed')
   if(reasons.length){audit.heldRecords.push({jobId:row.id,reasons,nativeRecord:row,publisherRecord:byId.get(row.id)});continue}
   const html=await request(row.jobUrl),detail=nativeDocument(html,reviewed.contextSHA256),posting=detail.posting
   need(detail.jobBoard===null&&posting?.id===row.id&&posting.title===row.title&&posting.descriptionHtml===row.descriptionHtml&&hash(JSON.stringify(posting))===reviewed.postingSHA256,'native detail full original criteria or role identity changed')
   const criteria=readOriginalNativeCriteria(row.descriptionHtml,fail);need(criteria.sourceDetailComplete&&hash(row.descriptionHtml)===reviewed.descriptionSHA256,'whole written native criteria require review')
   audit.details.push({id:row.id,url:row.jobUrl,sha256:hash(html),posting});selected.push({row,posting,reviewed})
   const postal=row.address.postalAddress,observedAt=new Date().toISOString()
   jobs.push({...criteria,source:'hingehealthindia',company:'Hinge Health India',companyDomain:'hingehealth.com',companyCareerPage:profile.careersUrl,atsPlatform:'ashby',jobId:row.id,requisitionId:row.id,title:row.title,location:[postal.addressLocality,postal.addressRegion,'India'].filter(Boolean).join(', '),city:postal.addressLocality??null,state:postal.addressRegion??null,country:'India',sourceNativeCountry:postal.addressCountry,sourceCountryInferredFromCity:false,sourceUrl:row.jobUrl,applyUrl:row.applyUrl,link:row.applyUrl,department:row.department,team:row.team,employmentType:'Full Time',workplaceType:row.workplaceType,isRemote:row.isRemote,postingDate:new Date(row.publishedAt).toISOString(),closingDate:null,experienceRequired:null,requiredSkills:[],publicExperienceChecked:true,sourceNativePayload:row,sourceNativeDetailPayload:posting,sourceNativePublisherPayload:byId.get(row.id),sourceCountryEvidence:{kind:'literal-native-postal-country;entire-original-role-context-reviewed',originalAddress:row.address,originalSecondaryLocations:row.secondaryLocations},sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,scrapedAt:observedAt})
  }
  for(const url of [profile.cultureUrl,profile.careersUrl])corporate(await request(url),url)
  await assets()
  const closingApp=nativeDocument(await request(profile.boardUrl),profile.boardContextSHA256),closingRaw=records(closingApp,JSON.parse(await request(profile.apiUrl)))
  audit.closingRecords=closingRaw;audit.closingBoard=closingApp.jobBoard
  need(canonical(closingApp)===canonical(app)&&canonical(closingRaw)===canonical(raw),'closing complete native board or feed changed')
  for(const {row,posting,reviewed}of selected){const html=await request(row.jobUrl),current=nativeDocument(html,reviewed.contextSHA256);need(canonical(current.posting)===canonical(posting)&&current.jobBoard===null,'closing original native full criteria or identity changed');audit.closingDetails.push({id:row.id,url:row.jobUrl,sha256:hash(html),posting:current.posting})}
  const finalApp=nativeDocument(await request(profile.boardUrl),profile.boardContextSHA256),finalRaw=records(finalApp,JSON.parse(await request(profile.apiUrl)))
  need(canonical(finalApp)===canonical(app)&&canonical(finalRaw)===canonical(raw),'final native census changed after closing details');audit.finalRecords=finalRaw;audit.finalCensusAfterClosingDetails=true
  check();audit.finishedAt=new Date().toISOString();audit.nativeRecordsObserved=raw.length;audit.qualifiedIndiaRecords=jobs.length;audit.configuredObservationReconciled=true
  Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:audit})
  return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.boardUrl,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:audit.requests.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:audit.finishedAt,reason:[...profile.permanentHolds,...(audit.heldRecords.length?['unqualified-native-roles:'+audit.heldRecords.map(r=>r.jobId).join(',')]:[])].join(';')})
 }catch(error){signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{configurable:true,value:audit});throw error}
 finally{clearTimeout(timer)}
}
