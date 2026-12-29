import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead,activeIframeDeclarations,activeRecruitmentNavigationDeclarations,readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence,normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE='aquera'
export const HOMEPAGE_URL='https://aquera.com/'
export const CAREERS_PAGE_URL='https://aquera.com/careers'
const missingCanonical='https://aquera.com/404'
const title='Aquera | HR & Identity Integration Platform as a Service'
const gap=(message,fields={})=>firstPartyFailure(SOURCE,message,{source:SOURCE,code:'AQUERA_PUBLISHER_COVERAGE_GAP',
  partial:true,sourceScopeComplete:false,sourceListingComplete:false,...fields})
const need=(value,message)=>{if(!value)throw gap(message,{failureKind:'surface_drift_or_fail_closed'})}
const inventory=(requests,firstParty,reason)=>normalizeInventoryEvidence({status:'coverage-gap',surface:HOMEPAGE_URL,firstParty,listingComplete:false,
  pagesFetched:requests,lifecycleCleanupAllowed:false,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})

function inspect(html,url,status){
  const {titles}=activeHead(html),doc=readNativeDocument(html),text=doc.text(doc.nodes(node=>node.tag==='root')[0])
  const canonical=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel??'').split(/\s+/).includes('canonical'))
  const here=new URL(url),expected=status===200?HOMEPAGE_URL:missingCanonical
  const nameMatches=status===200?titles.length===1&&titles[0]===title:titles.length===0&&/\b(?:404|page not found|unable to find)\b/i.test(text)
  need(nameMatches&&canonical.length===1&&URL.canParse(canonical[0].attrs.href,url)&&new URL(canonical[0].attrs.href,url).href===expected
    &&/\bAbout Aquera\b/i.test(text),'Aquera employer title or canonical missing-page identity changed')
  const links=doc.nodes(node=>node.tag==='a'&&node.attrs.href&&URL.canParse(node.attrs.href,url))
  const recruiterLinks=links.some(node=>{
    const target=new URL(node.attrs.href,url)
    return /\b(?:careers?|job openings?|vacancies|join our team|view jobs|apply now)\b/i.test(doc.text(node))
      ||(target.origin!==here.origin||target.pathname!==here.pathname)&&/\/(?:careers?|jobs?)(?:\/|$)/i.test(target.pathname)
  })
  const roleSchemas=doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'&&/\bJobPosting\b/.test(node.raw??'')).length
  const applicationForms=doc.nodes(node=>node.tag==='form'&&/apply|application|candidate/i.test(node.attrs.action??'')).length
  need(!recruiterLinks&&!roleSchemas&&!applicationForms&&!activeIframeDeclarations(html).length&&!activeRecruitmentNavigationDeclarations(html).length,
    'The current Aquera publisher declares recruiting evidence that requires review')
  return{url,status,canonical:expected,title:titles[0]??null,recruitmentDeclared:false}
}

export async function runCurrentAquera(options={}){
  options.signal?.throwIfAborted()
  const deadline=options.sourceTimeoutMs??30000,requestTimeoutMs=options.requestTimeoutMs??15000
  if(!Number.isSafeInteger(deadline)||deadline<1||deadline>60000||!Number.isSafeInteger(requestTimeoutMs)||requestTimeoutMs<1||requestTimeoutMs>15000)
    throw RangeError('Invalid Aquera publisher read deadline')
  const signal=AbortSignal.any([AbortSignal.timeout(deadline),...(options.signal?[options.signal]:[])])
  const fetchImpl=options.fetchImpl??globalThis.fetch,receipts=[]
  let decodedBytes=0,firstParty=false
  const read=async(url,status)=>{
    const receipt={requestedUrl:url,bodyComplete:false}
    receipts.push(receipt)
    const packet=await boundedDeclaredPublicGet(url,{signal,timeoutMs:requestTimeoutMs,overflowError:gap('Aquera publisher exceeded the byte ceiling'),
      fetchImpl:async(input,init)=>{
        const response=await fetchImpl(input,{...init,credentials:'omit',headers:{...init.headers,Accept:'text/html'}})
        try {
          init.signal.throwIfAborted()
          const challenge=isHttpAccessChallenge(response)
          Object.assign(receipt,{status:response.status,finalUrl:response.url,accessChallenge:challenge,retryAfter:response.headers.get('retry-after')})
          if(status!==404||response.status!==404||response.url!==url||challenge)
            await requireNativeHttpResponse({status:response.status,url:response.url,headers:response.headers,body:null},url,
              {context:'Aquera publisher',signal:init.signal,callerSignal:options.signal??null})
          need(status===response.status&&response.url===url&&!response.redirected&&/^text\/html(?:;|$)/i.test(response.headers.get('content-type')??''),
            'Aquera publisher HTTP identity or MIME changed')
          return response
        }catch(error){void disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
      }})
    const body=Buffer.from(packet.bodyBase64,'base64')
    decodedBytes+=body.length
    need(decodedBytes<=4*1024*1024,'Aquera source exceeded the aggregate byte ceiling')
    Object.assign(receipt,{bodyComplete:true,bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')})
    const html=new TextDecoder('utf8',{fatal:true}).decode(body)
    if(/<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i.test(html)){
      receipt.accessChallenge=true
      throw gap('Aquera publisher returned an access challenge',{status,httpStatus:status,requestedUrl:url,responseUrl:url,
        accessChallenge:true,failureKind:'blocked_or_access_denied'})
    }
    return inspect(html,url,status)
  }
  try{
    const homepage=await read(HOMEPAGE_URL,200)
    firstParty=true
    const careers=await read(CAREERS_PAGE_URL,404),jobs=[]
    attachInventoryEvidence(jobs,inventory(receipts.length,true,'Aquera employer homepage and known branded Careers HTTP 404 leave vacancy totals unknown'))
    Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:SOURCE,homepage,careers,receipts,decodedBytes,
      companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false}})
    return jobs
  }catch(error){
    options.signal?.throwIfAborted()
    const fields=['status','httpStatus','requestedUrl','responseUrl','failureKind','accessChallenge','retryDelayMs']
    const result=error?.code==='AQUERA_PUBLISHER_COVERAGE_GAP'||error?.name==='TimeoutError'?error
      :gap('Aquera public employer document is unavailable',Object.fromEntries(fields.filter(key=>error?.[key]!==undefined).map(key=>[key,error[key]])))
    Object.assign(result,{softFailure:true,abortRetries:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(receipts.length,firstParty,result.message),
      nativeCollectionEvidence:{source:SOURCE,receipts,decodedBytes,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false}})
    throw result
  }
}
