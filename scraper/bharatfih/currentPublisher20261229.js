import { createFirstPartyDocumentReader,firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead,activeIframeDeclarations,activeRecruitmentNavigationDeclarations,readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence,normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE='bharatfih'
const HOME='https://bharatfih.com/'
const TITLE='Bharat FIH \u2014 Coming Soon'
const gap=(message,fields={})=>firstPartyFailure(SOURCE,message,{source:SOURCE,code:'BHARAT_FIH_PUBLISHER_COVERAGE_GAP',partial:true,
  sourceListingComplete:false,sourceScopeComplete:false,...fields})
const inventory=(pagesFetched,firstParty,reason)=>normalizeInventoryEvidence({status:'coverage-gap',surface:HOME,firstParty,listingComplete:false,
  pagesFetched,lifecycleCleanupAllowed:false,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})

function publisher(page){
  const {titles}=activeHead(page),doc=readNativeDocument(page),text=doc.text(doc.nodes(node=>node.tag==='root')[0])
  if(/<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i.test(page)){
    throw gap('Bharat FIH publisher returned an HTTP 200 access challenge',{status:200,httpStatus:200,requestedUrl:HOME,responseUrl:HOME,
      accessChallenge:true,failureKind:'blocked_or_access_denied'})
  }
  const canonicals=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel??'').split(/\s+/).includes('canonical'))
  if(titles.length!==1||titles[0]!==TITLE||!/\bBharat FIH\b/i.test(text)||canonicals.length!==0){
    throw gap('The official Bharat FIH coming-soon publisher changed',{failureKind:'surface_drift_or_fail_closed'})
  }
  const links=doc.nodes(node=>node.tag==='a'&&node.attrs.href&&URL.canParse(node.attrs.href,HOME))
  const recruiting=links.some(node=>/\b(?:careers?|job openings?|vacancies|join our team|view jobs|apply now)\b/i.test(doc.text(node))
    ||/\/(?:careers?|jobs?)(?:\/|$)/i.test(new URL(node.attrs.href,HOME).pathname))
  const roleSchemas=doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'&&/\bJobPosting\b/.test(node.raw??'')).length
  const recruitingForms=doc.nodes(node=>node.tag==='form'&&/apply|application|candidate/i.test(node.attrs.action??'')).length
  if(recruiting||roleSchemas||recruitingForms||activeIframeDeclarations(page).length||activeRecruitmentNavigationDeclarations(page).length){
    throw gap('Bharat FIH public page now declares recruiting evidence that requires review',{failureKind:'surface_drift_or_fail_closed'})
  }
  return{url:HOME,title:TITLE,comingSoon:true,recruitmentDeclared:false}
}

export async function runCurrentBharatFih(options={}){
  const fetchImpl=options.fetchImpl??globalThis.fetch
  let observed={}
  const io=createFirstPartyDocumentReader({...options,sourceTimeoutMs:options.sourceTimeoutMs??30000,fetchImpl:async(url,init)=>{
    const response=await fetchImpl(url,{...init,credentials:'omit',headers:{...init.headers,Accept:'text/html'}})
    observed={httpStatus:response.status,observedUrl:response.url,retryAfter:response.headers.get('retry-after')}
    try{
      await requireNativeHttpResponse({status:response.status,url:response.url,headers:response.headers,body:null},url,
        {context:'Bharat FIH official publisher',signal:init.signal,callerSignal:options.signal??null})
      return response
    }catch(error){void disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
  }},{source:SOURCE,urls:[HOME]})
  const stats=()=>{const state=io.stats();return{...state,receipts:state.receipts.map(row=>({...row,...observed}))}}
  try{
    const {body}=await io.read(HOME),current=publisher(body),audit=stats(),jobs=[]
    attachInventoryEvidence(jobs,inventory(audit.requests,true,'official Bharat FIH coming-soon homepage leaves vacancy inventory unknown'))
    Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:SOURCE,publisher:current,companyIndiaTotal:null,
      companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false,...audit}})
    return jobs
  }catch(error){
    options.signal?.throwIfAborted()
    const fields=['status','httpStatus','requestedUrl','responseUrl','accessChallenge','retryDelayMs','failureKind']
    const networkCode=error?.cause?.code??error?.code
    const transportFields= typeof networkCode==='string'&&error?.status==null?{transportCode:networkCode,failureKind:'network_or_timeout'}:{}
    const result=error?.code==='BHARAT_FIH_PUBLISHER_COVERAGE_GAP'||error?.name==='TimeoutError'?error
      :gap('Bharat FIH official homepage response was unavailable',{...transportFields,...Object.fromEntries(fields.filter(key=>error?.[key]!==undefined).map(key=>[key,error[key]]))})
    const audit=stats()
    Object.assign(result,{softFailure:true,abortRetries:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(audit.requests,false,result.message),
      nativeCollectionEvidence:{source:SOURCE,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,...audit}})
    throw result
  }finally{io.close()}
}
