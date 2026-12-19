import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {createCurrentReader,need} from './currentRead20261117.js'
const SOURCE='smarthealthglobaltechnologies',LEGACY='https://smarthealthglobal.in/',HOME='https://shgtechnologies.com/',ABOUT=HOME+'about-us',profile=JSON.parse(readFileSync(new URL('./reviewedCurrent20261117.json',import.meta.url))),PROGRAMME=profile.programme.url,holds=['configured-canonical-assistive-product-publisher-is-not-qualified-employer-vacancy-inventory','account-login-patient-donor-webinar-newsletter-and-business-forms-not-vacancies','native-role-country-full-criteria-application-legal-employer-and-company-scope-unqualified','unreviewed-rendering-dependency-closure-no-company-zero-proof']
export async function runCurrentSmartHealth(options={}){
 const io=createCurrentReader(options,[[LEGACY,'html'],[HOME,'html'],[ABOUT,'html'],[PROGRAMME,'js']],{maxReads:8,redirects:{[LEGACY]:{status:301,target:'https://shgtechnologies.com'}}})
 try{
  const acquire=async()=>{const originals=[]
   for(const [i,url]of [LEGACY,HOME,ABOUT].entries()){
    let page
    try{page=await io.read(url)}catch(error){
     options.signal?.throwIfAborted()
     const observed=io.stats().receipts.at(-1)
     // The canonical publisher was already established by the reviewed own
     // bridge and is the configured source URL. A missing retired route is
     // evidence about that route, never fresh authority for another employer.
     if(i!==0||error?.status!==404||error.requestedUrl!==LEGACY||error.responseUrl!==LEGACY
      ||observed?.requestedURL!==LEGACY||observed.status!==404||observed.finalURL!==LEGACY
      ||error.accessChallenge===true||error.failureKind==='blocked_or_access_denied')throw error
     io.check()
     originals.push({url:LEGACY,status:404,bodyConsumed:false,legacyUnavailable:true,
      nativeHTTPFailure:{status:error.status,requestedUrl:error.requestedUrl,responseUrl:error.responseUrl,
       failureKind:error.failureKind,softFailure:error.softFailure,upstreamOutage:error.upstreamOutage}})
     continue
    }
    if(i===0&&page.status===301){
     // The genuine native HTTP response declares this already-configured
     // publisher. Its redirect body is retained, never treated as vacancy data.
     originals.push({url:LEGACY,status:301,location:page.location,body:page.text,legacyRedirectVerified:true})
     continue
    }
    const doc=readNativeDocument(page.text)
    need(isDeepStrictEqual(activeHead(page.text).titles,profile.pages[i].titles)&&!doc.nodes(n=>n.tag==='base').length,'current legal publisher/legacy bridge identity changed')
    if(i===0)need(page.sha256===profile.pages[0].sha256&&doc.nodes(n=>n.tag==='a'&&doc.text(n)==='Back to SHG Technologies'&&new URL(n.attrs.href,url).href===HOME).length===1,'whole actual legacy soft404 bridge changed')
    else{
     need(doc.nodes(n=>n.tag==='body').some(n=>doc.text(n).includes('SHG Technologies Pvt. Ltd.')),'current literal corporate publisher changed')
     if(i===1)need(doc.nodes(n=>n.tag==='a'&&n.attrs.href==='/about-us').length>0,'actual own relative About declaration changed')
     need(doc.nodes(n=>n.tag==='script'&&n.attrs.src&&new URL(n.attrs.src,url).href===PROGRAMME).length===1,'current declared product programme changed')
    }
    originals.push({url,body:page.text})
   }
   const programme=await io.read(PROGRAMME);need(programme.sha256===profile.programme.sha256,'whole reviewed corporate programme changed');return{originals,programme:{url:PROGRAMME,body:programme.text}}
  }
  const opening=await acquire(),closing=await acquire()
  need(isDeepStrictEqual(opening.programme,closing.programme),'whole corporate programme closing changed');io.check()
  const equal=isDeepStrictEqual(opening,closing),legacySiteUnavailable=opening.originals[0].legacyUnavailable===true||closing.originals[0].legacyUnavailable===true
  const canonicalNativeClosingEqual=isDeepStrictEqual(opening.originals.slice(1),closing.originals.slice(1))
  const currentHolds=[...holds,...(legacySiteUnavailable?['retired-legacy-route-http404-retained;no-current-migration-redirect-or-legacy-body-closing-proof-claimed']:[]),...(equal?[]:['whole-raw-corporate-publisher-opening-closing-unequal-no-fields-excluded'])]
  const jobs=attachInventoryEvidence([],{status:legacySiteUnavailable?'coverage-gap':'discovery-only',surface:HOME,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:currentHolds.join('; ')})
  const migration=opening.originals[0].legacyRedirectVerified===true&&closing.originals[0].legacyRedirectVerified===true
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,observedEmployerVacancyCount:null,companyGlobalTotal:null,companyIndiaTotal:null,legacySiteUnavailable,...(migration?{legacyMigrationRedirectVerified:true}:{}),legacyBodyClosingQualified:equal&&!legacySiteUnavailable,canonicalNativeClosingEqual,fullNativeClosingEqual:equal&&!legacySiteUnavailable,originalModels:{opening,closing},holds:currentHolds,acquisition:io.stats()},configurable:true})
  io.check();return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,failedAcquisition:true,acquisition:io.stats()},configurable:true});options.signal?.throwIfAborted();if(!Number.isInteger(error?.status)&&!Number.isInteger(error?.httpStatus))io.check();throw error}finally{io.close()}
}
