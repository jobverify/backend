import { isDeepStrictEqual } from 'node:util'

import { createFirstPartyDocumentReader,firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead,activeIframeDeclarations,activeRecruitmentNavigationDeclarations,readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence,normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE='asterdmhealthcare'
const HOME='https://www.asterqualitycare.com/'
const CAREERS=HOME+'careers'
const NAME='Aster DM Quality Care Ltd.'
const FORMER_NAME='Aster DM Healthcare Ltd.'
const BRANDS=['Aster','CARE','Evercare','KIMSHEALTH Bangladesh']
const gap=(message,fields={})=>firstPartyFailure(SOURCE,message,{source:SOURCE,code:'ASTER_QUALITY_CARE_COVERAGE_GAP',
  partial:true,sourceScopeComplete:false,sourceListingComplete:false,...fields})
const need=(condition,message)=>{if(!condition)throw gap(message,{failureKind:'surface_drift_or_fail_closed'})}
const inventory=(requests,firstParty,reason)=>normalizeInventoryEvidence({status:'coverage-gap',surface:CAREERS,firstParty,listingComplete:false,
  pagesFetched:requests,lifecycleCleanupAllowed:false,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})

function organization(page,url){
  const {titles}=activeHead(page),doc=readNativeDocument(page),text=doc.text(doc.nodes(node=>node.tag==='root')[0])
  const links=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel??'').split(/\s+/).includes('canonical'))
  need(titles.length===1&&titles[0]==='Aster Quality Care'&&links.length===1&&URL.canParse(links[0].attrs.href,url)
    &&new URL(links[0].attrs.href,url).href===url&&text.includes(NAME)&&text.includes('Formerly '+FORMER_NAME),'Current Aster legal or canonical publisher changed')
  const anchors=doc.nodes(node=>node.tag==='a'&&node.attrs.href&&URL.canParse(node.attrs.href,url)).map(node=>({
    url:new URL(node.attrs.href,url),label:doc.text(node),
  }))
  need(anchors.some(link=>link.url.href===CAREERS&&/^careers$/i.test(link.label)), 'Aster Careers handoff changed')
  return{doc,text,anchors}
}

function intake(page){
  const {doc,text,anchors}=organization(page,CAREERS)
  need(/Across Aster, CARE, Evercare and KIMSHEALTH Bangladesh/i.test(text),'Aster group resume-intake scope changed')
  const forms=doc.nodes(node=>node.tag==='form'&&node.attrs.id==='career-contact-form')
  need(forms.length===1&&forms[0].attrs['data-action']===CAREERS+'/contact'
    &&doc.nodes(node=>node.tag==='input'&&node.attrs.type==='file'&&node.attrs.name==='resume',forms[0]).length===1,'Aster generic resume declaration changed')
  const otherRecruiter=anchors.some(link=>link.url.href!==CAREERS&&(link.url.hostname==='hcdt.fa.us2.oraclecloud.com'
    || /\b(?:job openings?|view jobs|current vacancies|apply now)\b/i.test(link.label)||/\/(?:jobs?|openings|positions)(?:\/|$)/i.test(link.url.pathname)))
  const jobSchemas=doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'&&/\bJobPosting\b/.test(node.raw??'')).length
  const recruiterFrames=activeIframeDeclarations(page).filter(frame=>/recruit|career|jobs?|oraclecloud/i.test(frame.href))
  need(!otherRecruiter&&!jobSchemas&&!recruiterFrames.length&&!activeRecruitmentNavigationDeclarations(page).length,
    'Aster Careers now declares a public vacancy source that requires review')
  return{homepage:HOME,careers:CAREERS,legalName:NAME,formerName:FORMER_NAME,genericResumeIntake:true,intakeBrands:BRANDS,recruitingPublisherQualified:false}
}

export async function runCurrentAster(options={}){
  const fetchImpl=options.fetchImpl??globalThis.fetch,observed=[]
  let firstParty=false
  const io=createFirstPartyDocumentReader({...options,sourceTimeoutMs:options.sourceTimeoutMs??60000,fetchImpl:async(url,init)=>{
    const response=await fetchImpl(url,{...init,credentials:'omit',headers:{...init.headers,Accept:'text/html'}})
    observed.push({httpStatus:response.status,observedUrl:response.url,retryAfter:response.headers.get('retry-after')})
    try{
      await requireNativeHttpResponse({status:response.status,url:response.url,headers:response.headers,body:null},url,
        {context:'Aster Quality Care employer publisher',signal:init.signal,callerSignal:options.signal??null})
      return response
    }catch(error){void disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
  }},{source:SOURCE,urls:[HOME,CAREERS]})
  const stats=()=>{const data=io.stats();return{...data,receipts:data.receipts.map((receipt,index)=>({...receipt,...observed[index]}))}}
  const read=async url=>{
    const {body}=await io.read(url)
    if(/<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i.test(body)){
      throw gap('Aster publisher returned an HTTP 200 access challenge',{status:200,httpStatus:200,requestedUrl:url,responseUrl:url,
        accessChallenge:true,failureKind:'blocked_or_access_denied'})
    }
    return body
  }
  const collect=async()=>{
    organization(await read(HOME),HOME)
    firstParty=true
    return intake(await read(CAREERS))
  }
  try{
    const opening=await collect(),closing=await collect()
    need(isDeepStrictEqual(opening,closing),'Aster corporate or resume-intake declaration changed during closing review')
    const audit=stats(),jobs=[]
    attachInventoryEvidence(jobs,inventory(audit.requests,true,'Aster Quality Care presents a group resume intake and leaves specific vacancy totals unknown'))
    Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:SOURCE,publisher:opening,companyIndiaTotal:null,
      companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false,applicationReads:0,...audit}})
    return jobs
  }catch(error){
    options.signal?.throwIfAborted()
    const fields=['status','httpStatus','requestedUrl','responseUrl','failureKind','accessChallenge','retryDelayMs']
    const result=error?.code==='ASTER_QUALITY_CARE_COVERAGE_GAP'||error?.name==='TimeoutError'?error
      :gap('Aster Quality Care official public publisher is unavailable',Object.fromEntries(fields.filter(key=>error?.[key]!==undefined).map(key=>[key,error[key]])))
    const audit=stats()
    Object.assign(result,{softFailure:true,abortRetries:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(audit.requests,firstParty,result.message),
      nativeCollectionEvidence:{source:SOURCE,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,...audit}})
    throw result
  }finally{io.close()}
}
