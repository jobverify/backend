import { isDeepStrictEqual } from 'node:util'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const SOURCE = 'tataneu'
export const FIRST_PARTY_ROOT_URL = 'https://www.tata.com/business/tata-digital/tata-neu'
const CAREERS = 'https://www.tata.com/careers'
const JOBS = 'https://www.tata.com/careers/jobs'
const GROUP_LINKS = new Set([CAREERS, JOBS, 'https://www.tata.com/careers/equal-opportunity-statement'])

const gap = (message, fields = {}) => firstPartyFailure(SOURCE,message,{ source: SOURCE,code:'TATANEU_COVERAGE_GAP',
  partial:true,sourceListingComplete:false,sourceScopeComplete:false,...fields })
const need = (condition,message) => { if (!condition) throw gap(message) }
const inventory = (pagesFetched, firstParty, reason) => normalizeInventoryEvidence({ status:'coverage-gap',surface:FIRST_PARTY_ROOT_URL,
  firstParty,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason })

function brandEvidence(page) {
  const {titles} = activeHead(page), doc = readNativeDocument(page)
  const canonicals = doc.nodes(node=>node.tag==='link'&&(node.attrs.rel??'').split(/\s+/).includes('canonical'))
  const heads = doc.nodes(node=>node.tag==='h1'||node.tag==='h2').map(node=>doc.text(node))
  need(titles.length===1 && titles[0]==='Tata Neu from Tata Digital | Tata group' && canonicals.length===1
    && canonicals[0].attrs.href===FIRST_PARTY_ROOT_URL && heads.includes('Tata Neu \u2013 Your Superapp From the Tata Group'),'Current Tata Neu product publisher changed')
  const links = doc.nodes(node=>node.tag==='a'&&node.attrs.href&&URL.canParse(node.attrs.href,FIRST_PARTY_ROOT_URL))
    .map(node=>({ href:new URL(node.attrs.href,FIRST_PARTY_ROOT_URL).href,label:doc.text(node) }))
    .filter(link=>/\b(?:careers?|jobs?|vacancies|work with us|join us)\b/i.test(link.label)||/careers?|joblisting|work-with-us/i.test(new URL(link.href).pathname))
  const recruitmentLinks = [...new Set(links.map(link=>link.href))].sort()
  const jobPostings = doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'&&/\bJobPosting\b/.test(node.raw??'')).length
  const formActions = doc.nodes(node=>node.tag==='form'&&/apply|candidate|application/i.test(node.attrs.action??'')).length
  const recruiterFrames = activeIframeDeclarations(page).filter(frame=>/recruit|hiring|job|careers?/i.test(frame.href))
  need(recruitmentLinks.includes(CAREERS)&&recruitmentLinks.includes(JOBS)&&recruitmentLinks.every(url=>GROUP_LINKS.has(url))
    && jobPostings===0 && formActions===0 && recruiterFrames.length===0 && activeRecruitmentNavigationDeclarations(page).length===0,
  'Current Tata Neu page has a changed recruiting declaration')
  return { title:titles[0], canonical:canonicals[0].attrs.href, headline:heads.find(title=>title.startsWith('Tata Neu')), recruitmentLinks }
}

export async function run(options = {}) {
  options.signal?.throwIfAborted()
  const fetchImpl = options.fetchImpl ?? globalThis.fetch, wire = []
  let publisherVerified = false
  const io = createFirstPartyDocumentReader({ ...options, sourceTimeoutMs:options.sourceTimeoutMs??options.timeoutMs??30000,
    fetchImpl:async (url,init)=>{
      const response = await fetchImpl(url,{ ...init,credentials:'omit',headers:{ ...init.headers,Accept:'text/html' } })
      const receipt = { httpStatus:response.status, observedUrl:response.url }
      wire.push(receipt)
      try {
        await requireNativeHttpResponse({ status:response.status,url:response.url,headers:response.headers,body:null },url,
          { context:'Tata Neu brand publisher',signal:init.signal,callerSignal:options.signal??null })
        return response
      } catch (error) {
        void disposeResponseBody(response,{ bestEffort:true }).catch(()=>{})
        throw error
      }
    } },{ source:SOURCE,urls:[FIRST_PARTY_ROOT_URL] })

  const stats = () => { const state = io.stats(); return { ...state,receipts:state.receipts.map((receipt,index)=>({ ...receipt,...wire[index] })) } }
  const readPublisher = async () => {
    const {body} = await io.read(FIRST_PARTY_ROOT_URL)
    if (/<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i.test(body)) {
      throw gap('The official product page returned an HTTP 200 access challenge',{ status:200,httpStatus:200,requestedUrl:FIRST_PARTY_ROOT_URL,
        responseUrl:FIRST_PARTY_ROOT_URL,accessChallenge:true,failureKind:'blocked_or_access_denied' })
    }
    return brandEvidence(body)
  }
  try {
    const opening = await readPublisher()
    publisherVerified = true
    const closing = await readPublisher()
    need(isDeepStrictEqual(opening,closing),'Tata Neu product or group links changed during closing verification')
    const original = stats(), jobs = []
    attachInventoryEvidence(jobs,inventory(original.requests,true,'Tata Neu product page declares group careers navigation without an exact-brand vacancy publisher'))
    Object.defineProperty(jobs,'nativeCollectionEvidence',{ value:{ source:SOURCE,productBrandPublisher:opening,companyIndiaTotal:null,
      companyGlobalTotal:null,sourceRecruitmentScopeQualified:false,sourceListingComplete:false,sourceScopeComplete:false,
      lifecycleCleanupAllowed:false,applicationReads:0,...original },configurable:true })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const original = stats(), fields = ['status','httpStatus','requestedUrl','responseUrl','failureKind','accessChallenge','retryDelayMs']
    const result = error?.code==='TATANEU_COVERAGE_GAP'||error?.name==='TimeoutError' ? error
      : gap('Tata Neu official product publisher response is unavailable',Object.fromEntries(fields.filter(key=>error?.[key]!==undefined).map(key=>[key,error[key]])))
    Object.assign(result,{ softFailure:true,abortRetries:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(original.requests,publisherVerified,result.message),
      nativeCollectionEvidence:{ source:SOURCE,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false,...original } })
    throw result
  } finally {io.close()}
}
