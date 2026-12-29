import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead,activeIframeDeclarations,activeRecruitmentNavigationDeclarations,readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence,normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE='akshayakalpa'
const HOME='https://akshayakalpa.org/'
const ORG=HOME+'#organization'
const SITE=HOME+'#website'
const LEGAL='Akshayakalpa Farms and Foods Private Limited'
const ORGANIC='Akshayakalpa Organic'
const PRODUCT='Akshayakalpa Organic Milk'
const title='Pure, untouched, organic milk from cows raised with care'
const gap=(message,fields={})=>firstPartyFailure(SOURCE,message,{source:SOURCE,code:'AKSHAYAKALPA_PUBLISHER_COVERAGE_GAP',partial:true,
  sourceScopeComplete:false,sourceListingComplete:false,...fields})
const need=(value,message)=>{if(!value)throw gap(message,{failureKind:'surface_drift_or_fail_closed'})}
const inventory=(pagesFetched,firstParty,reason)=>normalizeInventoryEvidence({status:'coverage-gap',surface:HOME,firstParty,
  listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})

function inspect(page){
  const {titles}=activeHead(page),doc=readNativeDocument(page)
  const canonicals=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel??'').split(/\s+/).includes('canonical'))
  need(titles.length===1&&titles[0]===title&&canonicals.length===1&&canonicals[0].attrs.href===HOME,'Current Akshayakalpa homepage title or canonical changed')
  const models=[]
  for(const node of doc.nodes(item=>item.tag==='script'&&item.attrs.type==='application/ld+json'&&!item.attrs.src)){
    let values
    try{values=JSON.parse(node.raw)}catch{throw gap('Akshayakalpa structured publisher representation is invalid',{failureKind:'parser_or_contract_error'})}
    for(const model of [values].flat())if(model&&typeof model==='object')models.push(...(Array.isArray(model['@graph'])?model['@graph']:[model]))
  }
  const typed=type=>models.filter(item=>[item?.['@type']].flat().includes(type))
  const organizations=typed('Organization'),sites=typed('WebSite'),pages=typed('WebPage')
  const brand=organizations.find(model=>model.name===ORGANIC),product=organizations.find(model=>model.name===PRODUCT)
  need(organizations.length===2&&brand?.legalName===LEGAL&&product&&(!product.legalName||product.legalName===LEGAL)
    &&organizations.every(model=>model['@id']===ORG&&model.url===HOME),'Akshayakalpa structured legal brand or official organization subject changed')
  need(sites.length===1&&sites[0]['@id']===SITE&&sites[0].url===HOME&&sites[0].name===PRODUCT&&sites[0].publisher?.['@id']===ORG
    &&pages.some(model=>model['@id']===HOME&&model.name===title&&model.url===HOME),'Akshayakalpa official website publisher binding changed')
  const anchors=doc.nodes(node=>node.tag==='a'&&node.attrs.href&&URL.canParse(node.attrs.href,HOME))
  const recruitment=anchors.some(node=>/\b(?:careers?|job openings?|vacancies|join our team|view jobs|apply now)\b/i.test(doc.text(node))
    ||/\/(?:careers?|jobs?|work-with-us|join-us|openings)(?:\/|$)/i.test(new URL(node.attrs.href,HOME).pathname))
  const recruitingFrames=activeIframeDeclarations(page).filter(frame=>/career|recruit|job|apply/i.test(frame.href))
  const recruitingForms=doc.nodes(node=>node.tag==='form'&&/apply|application|candidate/i.test(node.attrs.action??''))
  need(!recruitment&&!typed('JobPosting').length&&!recruitingFrames.length&&!recruitingForms.length&&!activeRecruitmentNavigationDeclarations(page).length,
    'The current Akshayakalpa homepage declares recruitment evidence that requires review')
  return{url:HOME,siteSubject:SITE,organizationSubject:ORG,legalName:LEGAL,observedPublisherNames:[ORGANIC,PRODUCT],recruitmentDeclared:false}
}

export async function runCurrentAkshayakalpa(options={}){
  const fetchImpl=options.fetchImpl??globalThis.fetch
  let original={}
  const io=createFirstPartyDocumentReader({...options,sourceTimeoutMs:options.sourceTimeoutMs??30000,fetchImpl:async(url,init)=>{
    const response=await fetchImpl(url,{...init,credentials:'omit',headers:{...init.headers,Accept:'text/html'}})
    original={httpStatus:response.status,observedUrl:response.url}
    try{
      await requireNativeHttpResponse({status:response.status,url:response.url,headers:response.headers,body:null},url,
        {context:'Akshayakalpa official organization publisher',signal:init.signal,callerSignal:options.signal??null})
      return response
    }catch(error){void disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
  }},{source:SOURCE,urls:[HOME]})
  const stats=()=>{const data=io.stats();return{...data,receipts:data.receipts.map(receipt=>({...receipt,...original}))}}
  try{
    const {body}=await io.read(HOME)
    if(/<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i.test(body)){
      throw gap('Akshayakalpa publisher returned an HTTP 200 access challenge',{status:200,httpStatus:200,requestedUrl:HOME,responseUrl:HOME,
        accessChallenge:true,failureKind:'blocked_or_access_denied'})
    }
    const publisher=inspect(body),audit=stats(),jobs=[]
    attachInventoryEvidence(jobs,inventory(audit.requests,true,'Akshayakalpa official organization publisher leaves its vacancy inventory unqualified'))
    Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:SOURCE,publisher,companyIndiaTotal:null,companyGlobalTotal:null,
      sourceScopeComplete:false,lifecycleCleanupAllowed:false,...audit}})
    return jobs
  }catch(error){
    options.signal?.throwIfAborted()
    const fields=['status','httpStatus','requestedUrl','responseUrl','failureKind','accessChallenge','retryDelayMs']
    const result=error?.code==='AKSHAYAKALPA_PUBLISHER_COVERAGE_GAP'||error?.name==='TimeoutError'?error
      :gap('Akshayakalpa official organization publisher is unavailable',Object.fromEntries(fields.filter(key=>error?.[key]!==undefined).map(key=>[key,error[key]])))
    const audit=stats()
    Object.assign(result,{softFailure:true,abortRetries:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(audit.requests,false,result.message),
      nativeCollectionEvidence:{source:SOURCE,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,...audit}})
    throw result
  }finally{io.close()}
}
