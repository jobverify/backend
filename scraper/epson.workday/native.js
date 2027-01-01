import {baseline,parseNative,HOME,CAREERS,digest} from './parser.js'
import {createNativeTransport,validateURL,redirectTarget,MAX_BODY_BYTES,MAX_REDIRECTS} from './transport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const data=(value,key)=>{for(let d=0;value&&typeof value==='object'&&d<5;d++){try{const p=Object.getOwnPropertyDescriptor(value,key);if(p)return p.value;value=Object.getPrototypeOf(value)}catch{return undefined}}}
const message=v=>typeof v==='string'?v.slice(0,4096).replace(/https?:\/\/[^\s<>]+/gi,'[url]').replace(/\b(?:Bearer|Basic)\s+\S+/gi,'[redacted]').replace(/(["']?)\b(?:authorization|cookie|set-cookie|password|secret|api[-_]?key|(?:(?:access|refresh|id)[-_]?)?token)\1\s*[:=]\s*(?:"(?:\\.|[^"\\])*(?:"|$)|'(?:\\.|[^'\\])*(?:'|$)|[^\s,;}]+)/gi,'[redacted]').replace(/<[^>]*>[\s\S]*?(?:<\/[^>]*>|$)/g,'[markup]').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,320)||null:null
export function errorSummary(error,depth=0,seen=new Set()){if(typeof error==='string')return {name:null,message:message(error),code:null,cause:null};if(!error||typeof error!=='object'||seen.has(error)||depth>2)return null;seen.add(error);const name=data(error,'name'),code=data(error,'code');return {name:typeof name==='string'&&name.length<=80&&/^[A-Za-z][A-Za-z0-9_.]*$/.test(name)?name:null,message:message(data(error,'message')),code:typeof code==='string'&&code.length<=80&&/^[A-Z][A-Z0-9_]*$/.test(code)?code:null,cause:depth<2?errorSummary(data(error,'cause'),depth+1,seen):null}}
const failure=(stage,error)=>({stage,...(errorSummary(error)??{name:null,message:null,code:null,cause:null})})
export async function collect(options={}){const transport=options.transport??createNativeTransport(options),r=baseline(),documents={};for(const initial of [HOME,CAREERS]){let current=initial;const visited=new Set();for(let hop=0;hop<=MAX_REDIRECTS;hop++){const stage=initial===HOME?'regional-home':'regional-careers';try{validateURL(current);if(visited.has(current))throw Error('Redirect loop');visited.add(current);options.signal?.throwIfAborted();const response=await transport(current,{method:'GET',redirect:'manual',credentials:'omit',headers:{Accept:'text/html',...(options.fresh?{'Cache-Control':'no-cache'}:{})},timeoutSeconds:20});if(!response||!Buffer.isBuffer(response.body)&&!(response.body instanceof Uint8Array)||!response.headers||Array.isArray(response.headers)||!Number.isInteger(response.status))throw Error('Invalid transport response types');const body=Buffer.from(response.body),headers=Object.fromEntries(Object.entries(response.headers).map(([k,v])=>[k.toLowerCase(),v]));if(Object.keys(headers).length!==Object.keys(response.headers).length)throw Error('Duplicate response header casing');r.retainedResponses.push({url:current,responseURL:response.url,status:response.status,bodyComplete:response.bodyComplete,bodyBytes:body.length,bodySHA256:digest(body),rawBodyHex:body.toString('hex'),provenance:response.provenance??null});if(response.url!==current)throw Error('Transport followed redirect or returned a different URL');if(body.length>MAX_BODY_BYTES||response.bodyComplete!==true)throw Error('Incomplete or oversized body');if([301,302,303,307,308].includes(response.status)){if(hop===MAX_REDIRECTS)throw Error('Redirect depth disallowed');current=redirectTarget(current,headers.location);continue}if(response.status!==200||typeof headers['content-type']!=='string'||headers['content-type'].split(';')[0].trim().toLowerCase()!=='text/html')throw Error('HTTP '+response.status+' non-200 HTML response');const document=new TextDecoder('utf-8',{fatal:true}).decode(body);if(!document.trim())throw Error('Empty HTML response');documents[initial]=document;break}catch(error){r.errors.push({code:'upstream-unknown',url:current,type:data(error,'name')});r.failures.push(failure(stage,error));return r}}}const parsed=parseNative(documents[HOME],documents[CAREERS]);parsed.retainedResponses=r.retainedResponses;parsed.observedListingCount=parsed.observedArticleCount;parsed.jobs=parsed.roles;for(const e of parsed.errors)parsed.failures.push({stage:'native-parser',name:'EpsonShapeError',message:e.code,code:'EPSON_SHAPE_UNKNOWN',cause:null});return parsed}
export function toJobs(result){return result.roles.map(role=>({id:null,jobId:null,requisitionId:null,title:role.title,company:'Epson',source:'epson',sourceUrl:role.observedPublicRoleFragment,
 applyUrl:role.nativeApplicationURL,link:role.nativeApplicationURL,nativeApplicationURL:role.nativeApplicationURL,persistenceApplicationFallbackURL:role.observedPublicRoleFragment,applicationURLPolicy:'native-mailto;existing-saver-HTTP-source-fallback',applicationVisited:false,
 jobDescription:role.fullDescriptionText,jobDescriptionHtml:role.fullDescriptionHTML,sourceDescription:role.fullDescriptionText,sourceDescriptionHTML:role.fullDescriptionHTML,
 location:role.locationOriginal,city:role.sitesOriginal[0],country:role.countryEvidence.country,isIndia:role.countryEvidence.country==='India',jobLocations:role.sitesOriginal.map(city=>({city,country:role.countryEvidence.country})),
 nativeFacts:role,nativeCollectionEvidence:result,rawArticleHTML:role.rawArticleHTML,nativePublicJobId:null,nativeRequisitionId:null,nativePublication:null,firstEverPublication:null,nativeClosingDate:null,explicitLifecycleStatus:null,nativeLegalEmployer:null,
 postingDate:null,postedAt:null,originalPublicationDate:null,legalEmployer:null,lifecycle:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,publicEligibility:null}))}
function qualifiedRegionalRoles(r) {
 // A fully parsed sibling's unresolved country does not invalidate another
 // complete own role. Keep every original article/error, and admit only the
 // parser's independently qualified India models. Publisher, criterion,
 // schema, application, pagination and document failures remain fail closed.
 const qualified=r.roles.filter(role=>role.countryEvidence.country==='India')
 const isolatedCountryHolds=r.roles.length===r.observedArticleCount&&qualified.length>0&&r.errors.length>0&&r.errors.every(error=>error.code==='country-unverified-or-conflicting'&&Number.isInteger(error.articleIndex)&&r.roles[error.articleIndex]?.countryEvidence.country!== 'India')
 if(r.status!=='retained-native-shape-valid'&&!isolatedCountryHolds){
  throw Object.assign(new Error('Epson native collection incomplete; cleanup forbidden'),{code:'EPSON_NATIVE_INCOMPLETE',nativeEvidence:r})
 }
 return qualified
}

function regionalRoster(result) {
 return JSON.stringify(result.roles.map(role => [
  role.observedPublicRoleFragment, role.nativeCMSComponentId, role.title, role.sitesOriginal,
  role.countryEvidence, role.nativeApplicationURL, role.fullDescriptionTextSHA256, role.fullDescriptionHTMLSHA256,
 ]).sort((left, right) => left[0].localeCompare(right[0])))
}

export async function runNative(options = {}) {
 const r = await collect(options)
 const qualified = qualifiedRegionalRoles(r)
 const closing = await collect({ ...options, fresh: true })
 options.signal?.throwIfAborted()
 qualifiedRegionalRoles(closing)
 r.closingRetainedResponses = closing.retainedResponses
 r.closingRosterMatches = regionalRoster(r) === regionalRoster(closing)
 if (!r.closingRosterMatches) {
  throw Object.assign(new Error('Epson regional roster changed during collection'), {
   code: 'EPSON_NATIVE_INCOMPLETE', nativeEvidence: r,
  })
 }
 r.heldRoles=r.roles.flatMap((role,articleIndex)=>role.countryEvidence.country==='India'?[]:[{articleIndex,reason:'native-role-country-unqualified-or-conflicting',role}])
 r.qualifiedRegionalRoleCount=qualified.length
 const listingComplete = r.errors.length === 0 && r.roles.length === r.observedArticleCount
 const jobs = toJobs(r).filter(job => job.country === 'India')
  .map(job => ({ ...job, sourceListingComplete: listingComplete, sourceDetailComplete: true }))
 attachInventoryEvidence(jobs, {
  status: listingComplete ? 'complete-inventory' : 'coverage-gap',
  surface: CAREERS, firstParty: true, listingComplete, lifecycleCleanupAllowed: false,
  pagesFetched: r.retainedResponses.length + closing.retainedResponses.length,
  reportedTotal: listingComplete ? r.observedArticleCount : null,
  indiaFacetCount: listingComplete ? qualified.length : null,
  verifiedAt: listingComplete ? new Date().toISOString() : null,
  reason: listingComplete ? 'epson-reconciled-public-regional-india-roster' : 'epson-native-role-country-unqualified',
 })
 Object.defineProperty(jobs,Symbol.for('jobverify.epson-native-evidence'),{value:r})
 return jobs
}
