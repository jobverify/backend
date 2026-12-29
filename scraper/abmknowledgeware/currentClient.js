import { createHash } from 'node:crypto'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CURRENT_CLIENT_SURFACE, CURRENT_SURFACE } from './currentSurface.js'
import { createPublicIntakeScraper, withCallerSignal } from './publicIntake.js'

const {homepageUrl,careersUrl,clientUrl,homepageSHA256,clientSHA256}=CURRENT_CLIENT_SURFACE
const sha=value=>createHash('sha256').update(value).digest('hex')
const bodyOf=page=>typeof page==='string'?page:page?.html??page?.text
const headersOf=page=>new Headers(page?.headers)
const mimeOf=page=>page?.contentType??headersOf(page).get('content-type')??''
const failure=(message,code='PUBLIC_HIRING_SURFACE_CHANGED')=>Object.assign(new Error('ABM Knowledgeware '+message),{code})

function checkAccess(page){
 const body=bodyOf(page)
 if([401,403,429].includes(page?.status)||headersOf(page).get('cf-mitigated')==='challenge'
  ||typeof body==='string'&&/<(?:title|h1)\b[^>]*>\s*(?:access denied|just a moment|verify you are human|request rejected|captcha|attention required)/i.test(body)){
  throw Object.assign(failure('public access restricted','PUBLIC_HIRING_ACCESS_DENIED'),{
   status:page?.status,failureKind:'public_access_denied',abortRetries:true,
  })
 }
}

function requireReviewed(page,url,digest,mime,phase){
 const html=bodyOf(page)
 if(page?.status!==200||page.url!==url||!mime.test(mimeOf(page))||typeof html!=='string'||sha(html)!==digest){
  throw failure('current public '+phase+' changed')
 }
 return{phase,url,requestedUrl:url,finalUrl:page.url,status:page.status,responseIdentity:'validated-public-http-response',
  html,sha256:digest,bytes:Buffer.byteLength(html)}
}

export async function runAbmPublisher({fetchText,fetchPage,fetchImpl=globalThis.fetch,signal,onAudit,
 now=()=>new Date().toISOString(),collectionBudgetMs=600000}={}){
 if(!Number.isSafeInteger(collectionBudgetMs)||collectionBudgetMs<=0||collectionBudgetMs>2147483647)throw new TypeError('Invalid public hiring collection budget')
 const deadline=new AbortController(),timeout=failure('public hiring collection deadline exceeded','PUBLIC_HIRING_COLLECTION_TIMEOUT')
 timeout.name='TimeoutError'
 const timer=setTimeout(()=>deadline.abort(timeout),collectionBudgetMs)
 const requestSignal=signal?AbortSignal.any([signal,deadline.signal]):deadline.signal
 const readPage=fetchText||fetchPage||(async url=>{
  const response=await boundedDeclaredPublicGet(url,{
   signal:requestSignal,timeoutMs:20000,overflowError:failure('public hiring response exceeds byte limit'),
   fetchImpl:(request,init)=>fetchImpl(request,{...init,credentials:'omit',cache:'no-store'}),
  })
  return{...response,html:new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(Buffer.from(response.bodyBase64,'base64'))}
 })
 const read=async url=>{
  const page=await withCallerSignal(()=>readPage(url,{signal:requestSignal}),requestSignal)
  checkAccess(page)
  return page
 }
 try{
  const opening=await read(homepageUrl),html=bodyOf(opening)
  if(typeof html!=='string'||sha(html)!==homepageSHA256){
   let first=true
   return await createPublicIntakeScraper(CURRENT_SURFACE).run({signal:requestSignal,onAudit,now,collectionBudgetMs,
    fetchPage:async url=>{
     if(first&&url===homepageUrl){first=false;return opening}
     return read(url)
    },
   })
  }
  const htmlType=/^text\/html(?:;|$)/i,jsType=/^(?:text|application)\/(?:javascript|ecmascript)(?:;|$)/i
  const publicPages=[requireReviewed(opening,homepageUrl,homepageSHA256,htmlType,'initial-homepage'),
   requireReviewed(await read(clientUrl),clientUrl,clientSHA256,jsType,'initial-careers-client'),
   requireReviewed(await read(homepageUrl),homepageUrl,homepageSHA256,htmlType,'closing-homepage'),
   requireReviewed(await read(clientUrl),clientUrl,clientSHA256,jsType,'closing-careers-client')]
  const stamp=now()
  if(typeof stamp!=='string'||!Number.isFinite(Date.parse(stamp)))throw failure('invalid hiring observation clock','INVALID_OBSERVATION_CLOCK')
  const observations=[{kind:'general-resume-form',url:careersUrl,sectionId:'careers',vacancy:false,country:null,postingDate:null,
   descriptionComplete:false,label:'Submit Your Career Profile',nativeIntakeTitle:'Candidate Application',method:'post',publicFileUpload:true,applicationActionPerformed:false}]
  const inventoryEvidence={status:'coverage-gap',surface:careersUrl,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
   pagesFetched:publicPages.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:stamp,reason:'public-career-profile-intake-with-unknown-vacancy-inventory'}
  const jobs=attachInventoryEvidence([],inventoryEvidence)
  attachSourceObservationEvidence(jobs,{source:CURRENT_SURFACE.source,recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false})
  await withCallerSignal(()=>onAudit?.({source:CURRENT_SURFACE.source,observations,publicPages,possibleVacancyMarkup:[],closingMatches:true,
   closingComparison:'exact-open-and-close-homepage-and-client',inventoryEvidence,productionWrites:false}),requestSignal)
  return jobs
 }finally{clearTimeout(timer)}
}
