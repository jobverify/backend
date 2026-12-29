import { createFirstPartyDocumentReader,firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead,activeIframeDeclarations,activeRecruitmentNavigationDeclarations,readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence,normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const SOURCE='bluestone'
export const CAREER_URL='https://www.bluestone.com/career'
const gap=(message,fields={})=>firstPartyFailure(SOURCE,message,{source:SOURCE,code:'BLUESTONE_PUBLISHER_COVERAGE_GAP',partial:true,
  sourceScopeComplete:false,sourceListingComplete:false,...fields})
const need=(condition,message)=>{if(!condition)throw gap(message,{failureKind:'surface_drift_or_fail_closed'})}
const inventory=(requests,firstParty,reason)=>normalizeInventoryEvidence({status:'coverage-gap',surface:CAREER_URL,firstParty,listingComplete:false,
  pagesFetched:requests,lifecycleCleanupAllowed:false,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})

function inspect(page){
  const {titles}=activeHead(page),doc=readNativeDocument(page),copy=doc.text(doc.nodes(node=>node.tag==='root')[0])
  const canonicals=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel??'').split(/\s+/).includes('canonical'))
  const careerHeading=doc.nodes(node=>['h1','h2','h3'].includes(node.tag)&&doc.text(node)==='Career@Blue Stone')
  need(titles.length===1&&titles[0]==='Career | BlueStone.com'&&canonicals.length===1&&canonicals[0].attrs.href===CAREER_URL
    &&careerHeading.length===1&&/\bBlueStone is (?:an )?India['’]?s leading destination for high-quality fine jewellery/i.test(copy),
  'BlueStone official Careers publisher identity changed')
  const careerLinks=doc.nodes(node=>node.tag==='a'&&node.attrs.href&&URL.canParse(node.attrs.href,CAREER_URL)).filter(node=>{
    const target=new URL(node.attrs.href,CAREER_URL)
    return (target.origin!==new URL(CAREER_URL).origin||target.pathname!==new URL(CAREER_URL).pathname)
      &&(/\b(?:careers?|job openings?|vacancies|join our team|view jobs|apply now)\b/i.test(doc.text(node))||/\/(?:careers?|jobs?)(?:\/|$)/i.test(target.pathname))
  })
  const roleSchemas=doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'&&/\bJobPosting\b/.test(node.raw??'')).length
  const frames=activeIframeDeclarations(page).filter(frame=>/jobs?|careers?|recruit|apply/i.test(frame.href))
  need(!careerLinks.length&&!roleSchemas&&!frames.length&&!activeRecruitmentNavigationDeclarations(page).length,
    'BlueStone Careers now declares a public vacancy path that requires review')
  const candidateForms=doc.nodes(node=>node.tag==='form').filter(node=>/career|job application/i.test(node.attrs.id??'')||/\bPosition Applied For\b/i.test(doc.text(node)))
  return{url:CAREER_URL,title:titles[0],careerHeading:doc.text(careerHeading[0]),recruitingPublisherQualified:false,
    activeCandidateFormCount:candidateForms.length,activePositionPrompt:/\bPosition Applied For\b/i.test(copy),originalPositionPrompt:/\bPosition Applied For\b/i.test(page)}
}

export async function runCurrentBluestone(options={}){
  const fetchImpl=options.fetchImpl??globalThis.fetch
  let observed={}
  const io=createFirstPartyDocumentReader({...options,sourceTimeoutMs:options.sourceTimeoutMs??30000,fetchImpl:async(url,init)=>{
    const response=await fetchImpl(url,{...init,credentials:'omit',headers:{...init.headers,Accept:'text/html'}})
    observed={httpStatus:response.status,observedUrl:response.url,retryAfter:response.headers.get('retry-after')}
    try{
      await requireNativeHttpResponse({status:response.status,url:response.url,headers:response.headers,body:null},url,
        {context:'BlueStone official Careers publisher',signal:init.signal,callerSignal:options.signal??null})
      return response
    }catch(error){void disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
  }},{source:SOURCE,urls:[CAREER_URL]})
  const stats=()=>{const data=io.stats();return{...data,receipts:data.receipts.map(receipt=>({...receipt,...observed}))}}
  try{
    const {body}=await io.read(CAREER_URL)
    if(/<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i.test(body)){
      throw gap('BlueStone Careers returned an HTTP 200 access challenge',{status:200,httpStatus:200,requestedUrl:CAREER_URL,responseUrl:CAREER_URL,
        accessChallenge:true,failureKind:'blocked_or_access_denied'})
    }
    const publisher=inspect(body),audit=stats(),jobs=[]
    attachInventoryEvidence(jobs,inventory(audit.requests,true,'official BlueStone Careers publisher leaves the native public vacancy inventory unqualified'))
    Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:SOURCE,publisher,companyIndiaTotal:null,companyGlobalTotal:null,
      sourceScopeComplete:false,lifecycleCleanupAllowed:false,applicationReads:0,...audit}})
    return jobs
  }catch(error){
    options.signal?.throwIfAborted()
    const fields=['status','httpStatus','requestedUrl','responseUrl','failureKind','accessChallenge','retryDelayMs']
    const result=error?.code==='BLUESTONE_PUBLISHER_COVERAGE_GAP'||error?.name==='TimeoutError'?error
      :gap('BlueStone Careers publisher is unavailable',Object.fromEntries(fields.filter(key=>error?.[key]!==undefined).map(key=>[key,error[key]])))
    const audit=stats()
    Object.assign(result,{softFailure:true,abortRetries:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(audit.requests,false,result.message),
      nativeCollectionEvidence:{source:SOURCE,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,...audit}})
    throw result
  }finally{io.close()}
}
