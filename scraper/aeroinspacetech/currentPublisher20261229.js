import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE='aeroinspacetech'
export const HOMEPAGE_URL='https://www.aeroin.space/'
const gap=(message,fields={})=>firstPartyFailure(SOURCE,message,{ source:SOURCE,code:'AEROIN_PUBLISHER_COVERAGE_GAP',
  partial:true,sourceListingComplete:false,sourceScopeComplete:false,...fields })

const inventory=(requests,firstParty,reason)=>normalizeInventoryEvidence({ status:'coverage-gap',surface:HOMEPAGE_URL,
  firstParty,listingComplete:false,pagesFetched:requests,lifecycleCleanupAllowed:false,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason })

function inspect(page){
  if(/<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i.test(page)){
    throw gap('The Aeroin employer page returned an HTTP 200 access challenge',{ status:200,httpStatus:200,
      requestedUrl:HOMEPAGE_URL,responseUrl:HOMEPAGE_URL,accessChallenge:true,failureKind:'blocked_or_access_denied' })
  }
  const {titles}=activeHead(page),doc=readNativeDocument(page)
  const canonicals=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel??'').split(/\s+/).includes('canonical')).map(node=>node.attrs.href)
  if(titles.length!==1||titles[0]!=='Aeroin SpaceTech Private Limited'||canonicals.length>1||canonicals.length===1&&canonicals[0]!==HOMEPAGE_URL){
    throw gap('The Aeroin employer identity or canonical homepage changed',{failureKind:'surface_drift_or_fail_closed'})
  }
  const links=doc.nodes(node=>node.tag==='a'&&node.attrs.href&&URL.canParse(node.attrs.href,HOMEPAGE_URL)).map(node=>({
    url:new URL(node.attrs.href,HOMEPAGE_URL), label:doc.text(node),
  }))
  const educationLinked=links.some(link=>link.url.origin==='https://aeroinedutech.in'||link.url.origin==='https://www.aeroinedutech.in')
  const recruiterLinks=links.filter(link=>/\b(?:careers?|job openings?|vacancies|join our team|apply now)\b/i.test(link.label)||/\/(?:careers?|jobs?)(?:\/|$)/i.test(link.url.pathname))
  const jobPosting=doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'&&/\bJobPosting\b/.test(node.raw??'')).length
  if(recruiterLinks.length||jobPosting||activeRecruitmentNavigationDeclarations(page).length){
    throw gap('A current Aeroin recruitment declaration requires source review',{ failureKind:'surface_drift_or_fail_closed' })
  }
  return {title:titles[0],educationLinked,recruitingPublisherQualified:false}
}

export async function runCurrentAeroin(options={}){
  const fetchImpl=options.fetchImpl??globalThis.fetch
  let status=null,finalUrl=null,retryAfter=null
  const io=createFirstPartyDocumentReader({ ...options,sourceTimeoutMs:options.sourceTimeoutMs??30000,fetchImpl:async (url,init)=>{
    const response=await fetchImpl(url,{...init,credentials:'omit',headers:{...init.headers,Accept:'text/html'}})
    status=response.status
    finalUrl=response.url
    retryAfter=response.headers.get('retry-after')
    try {
      await requireNativeHttpResponse({status,url:finalUrl,headers:response.headers,body:null},url,
        {context:'Aeroin SpaceTech employer homepage',signal:init.signal,callerSignal:options.signal??null})
      return response
    } catch(error) {void disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
  }},{source:SOURCE,urls:[HOMEPAGE_URL]})

  const stats=()=>{
    const data=io.stats()
    return {...data,receipts:data.receipts.map(receipt=>({...receipt,status:receipt.status??status,finalUrl:receipt.finalUrl??finalUrl,retryAfter}))}
  }
  try {
    const {body}=await io.read(HOMEPAGE_URL),publisher=inspect(body),audit=stats(),jobs=[]
    attachInventoryEvidence(jobs,inventory(audit.requests,true,'Aeroin official homepage leaves its vacancy publisher and inventory unknown'))
    Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:SOURCE,publisher,companyIndiaTotal:null,companyGlobalTotal:null,
      lifecycleCleanupAllowed:false,...audit},configurable:true})
    return jobs
  } catch(error){
    options.signal?.throwIfAborted()
    const fields=['status','httpStatus','requestedUrl','responseUrl','failureKind','accessChallenge','retryDelayMs']
    const result=error?.code==='AEROIN_PUBLISHER_COVERAGE_GAP'||error?.name==='TimeoutError'?error
      :gap(status===404?'The official Aeroin employer homepage returned HTTP 404':'The official Aeroin employer homepage was unavailable',
        Object.fromEntries(fields.filter(key=>error?.[key]!==undefined).map(key=>[key,error[key]])))
    if(status===404&&result.failureKind==='parser_or_contract_error')result.failureKind='surface_drift_or_fail_closed'
    const audit=stats()
    Object.assign(result,{softFailure:true,abortRetries:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(audit.requests,false,result.message),
      nativeCollectionEvidence:{source:SOURCE,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,...audit}})
    throw result
  } finally {io.close()}
}
