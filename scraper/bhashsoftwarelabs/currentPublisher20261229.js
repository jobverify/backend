import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE='bhashsoftwarelabs'
export const HOME='https://bhashsoftware.com/'
export const CAREERS='https://bhashsoftware.com/careers'
const accessStatuses=new Set([401,402,403,406,407,429,451,999])
const challengeHTML=/<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap=(message,fields={})=>firstPartyFailure(SOURCE,message,{source:SOURCE,code:'BHASH_PUBLISHER_COVERAGE_GAP',partial:true,
  sourceScopeComplete:false,sourceListingComplete:false,failureKind:'surface_drift_or_fail_closed',...fields})
const need=(ok,message)=>{if(!ok)throw gap(message)}
const inventory=(pagesFetched,firstParty,reason)=>normalizeInventoryEvidence({status:'coverage-gap',surface:CAREERS,firstParty,listingComplete:false,
  lifecycleCleanupAllowed:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})

function publisher(page,url,status){
  const doc=readNativeDocument(page),{titles}=activeHead(page),text=doc.text(doc.nodes(node=>node.tag==='root')[0])
  const titlesExpected=status===200?'Bhash Softwares':'Page not found \u2013 Bhash Softwares'
  const canonicals=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel??'').split(/\s+/).includes('canonical')).map(node=>node.attrs.href)
  const contact=/\binfo@bhashsoftware\.com\b/i.test(text)||doc.nodes(node=>node.tag==='a'&&node.attrs.href==='mailto:info@bhashsoftware.com').length>0
  const missingHeading=doc.nodes(node=>node.tag==='h2'&&doc.text(node)==='404').length>0
  need(titles.length===1&&titles[0]===titlesExpected&&contact&&(status===200?isDeepStrictEqual(canonicals,[url])
    : canonicals.length===0&&missingHeading&&/\bOops!?\s+Page Not Found\b/i.test(text)), 'Bhash publisher or the branded Careers response changed')
  const links=doc.nodes(node=>node.tag==='a'&&node.attrs.href&&URL.canParse(node.attrs.href,url))
  const here=new URL(url)
  const recruitment=links.some(node=>{
    const target=new URL(node.attrs.href,url)
    return /\b(?:careers?|job openings?|vacancies|join our team|view jobs|apply now)\b/i.test(doc.text(node))
      || (target.origin!==here.origin||target.pathname!==here.pathname)&&/\/(?:careers?|jobs?)(?:\/|$)/i.test(target.pathname)
  })
  const otherRecruitment=doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'&&/\bJobPosting\b/.test(node.raw??'')).length
    ||doc.nodes(node=>node.tag==='form'&&/apply|application|candidate/i.test(node.attrs.action??'')).length
    ||activeIframeDeclarations(page).length||activeRecruitmentNavigationDeclarations(page).length
  need(!recruitment&&!otherRecruitment,'The current Bhash publisher declares recruitment evidence that requires review')
  return{url,status,title:titles[0],contactVerified:true,recruitmentDeclared:false}
}

export async function runCurrentBhash(options={}){
  options.signal?.throwIfAborted()
  const sourceTimeoutMs=options.sourceTimeoutMs??30000,requestTimeoutMs=options.requestTimeoutMs??15000
  if(!Number.isSafeInteger(sourceTimeoutMs)||sourceTimeoutMs<1||sourceTimeoutMs>60000
    ||!Number.isSafeInteger(requestTimeoutMs)||requestTimeoutMs<1||requestTimeoutMs>15000)throw RangeError('Invalid Bhash publisher read deadline')
  const signal=AbortSignal.any([AbortSignal.timeout(sourceTimeoutMs),...(options.signal?[options.signal]:[])])
  const fetchImpl=options.fetchImpl??globalThis.fetch,receipts=[]
  let decodedBytes=0,nextStart=0,firstParty=false

  const read=async (url,expected,phase)=>{
    signal.throwIfAborted()
    if(nextStart>performance.now())await delay(nextStart-performance.now(),undefined,{signal})
    nextStart=performance.now()+500
    const receipt={requestedUrl:url,phase,bodyComplete:false}
    receipts.push(receipt)
    const packet=await boundedDeclaredPublicGet(url,{signal,timeoutMs:requestTimeoutMs,overflowError:gap('Bhash original response exceeded the byte ceiling'),
      fetchImpl:async(input,init)=>{
        const response=await fetchImpl(input,{...init,credentials:'omit',headers:{...init.headers,Accept:'text/html'}})
        try {
          init.signal.throwIfAborted()
          const location=response.headers.get('location')
          const login=location&&URL.canParse(location,url)&&/\b(?:login|sign[ -]?in|authwall|checkpoint)\b/i.test(new URL(location,url).pathname)
          const challenge=isHttpAccessChallenge(response)||Boolean(login),status=response.status
          const retryAfter=response.headers.get('retry-after')
          Object.assign(receipt,{status,finalUrl:response.url,accessChallenge:challenge,retryAfter})
          const held=challenge||accessStatuses.has(status)
          if(held||status!==expected||response.url!==url||response.redirected){
            throw gap(`Unexpected Bhash publisher HTTP ${status}`,{status,httpStatus:status,requestedUrl:url,responseUrl:response.url,accessChallenge:challenge,
              retryAfter,failureKind:held?'blocked_or_access_denied':status>=500?'network_or_timeout':'surface_drift_or_fail_closed'})
          }
          need(/^text\/html(?:;|$)/i.test(response.headers.get('content-type')??''),'The Bhash publisher response MIME changed')
          return response
        }catch(error){void disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
      }})
    const body=Buffer.from(packet.bodyBase64,'base64')
    decodedBytes+=body.length
    need(decodedBytes<=4*1024*1024,'Bhash source exceeded its aggregate byte budget')
    Object.assign(receipt,{bodyComplete:true,bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')})
    const html=new TextDecoder('utf8',{fatal:true}).decode(body)
    if(challengeHTML.test(html)){
      receipt.accessChallenge=true
      throw gap('Bhash publisher returned an access challenge',{status:expected,httpStatus:expected,requestedUrl:url,responseUrl:url,
        accessChallenge:true,failureKind:'blocked_or_access_denied'})
    }
    return publisher(html,url,expected)
  }

  try {
    const openingHome=await read(HOME,200,'opening')
    firstParty=true
    const openingCareers=await read(CAREERS,404,'opening')
    const closingHome=await read(HOME,200,'closing')
    const closingCareers=await read(CAREERS,404,'closing')
    need(isDeepStrictEqual([openingHome,openingCareers],[closingHome,closingCareers]),'Bhash employer or the branded 404 changed between reads')
    const jobs=[]
    attachInventoryEvidence(jobs,inventory(receipts.length,true,'official Bhash homepage and branded Careers HTTP 404 leave vacancy totals unknown'))
    Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:SOURCE,home:openingHome,careers:openingCareers,
      receipts,decodedBytes,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false}})
    return jobs
  }catch(error){
    options.signal?.throwIfAborted()
    const result=error?.code==='BHASH_PUBLISHER_COVERAGE_GAP'||error?.name==='TimeoutError'?error:gap('Bhash native public document is unavailable')
    Object.assign(result,{softFailure:true,abortRetries:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(receipts.length,firstParty,result.message),
      nativeCollectionEvidence:{source:SOURCE,receipts,decodedBytes,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false}})
    throw result
  }
}
