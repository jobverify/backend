import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261219.js'
import {readCareerContext} from './publisherContext20261219.js'
const profile=JSON.parse(readFileSync(new URL('./reviewedCurrent20261219.json',import.meta.url))),HOME='https://intellectdesign.com/',CAREERS=HOME+'careers/',PORTAL='https://cloud.myadrenalin.com/CandidateMAX/'
const matchesDocument = (page, expected) => page.bytes === expected.bytes && page.sha256 === expected.sha256
const json=text=>{
 let tree,value
 try{tree=parse('('+text+'\n)',{ecmaVersion:'latest'}).body[0].expression;value=JSON.parse(text)}catch{need(false,'invalid native JSON')}
 const walk=(node,depth=0)=>{need(depth<40,'native JSON nesting exceeded');if(node.type==='ObjectExpression'){const seen=new Set();for(const p of node.properties){need(p.type==='Property'&&!p.computed&&p.kind==='init'&&!p.method&&!p.shorthand,'nonliteral native JSON');const key=p.key.value;need(!seen.has(key),'duplicate native JSON key');seen.add(key);walk(p.value,depth+1)}}else if(node.type==='ArrayExpression'){for(const child of node.elements){need(child,'sparse native JSON');walk(child,depth+1)}}else need(node.type==='Literal'&&!node.regex||node.type==='UnaryExpression'&&node.operator==='-'&&node.argument.type==='Literal','nonliteral native JSON')}
 walk(tree);return value
}
const publisher=(page,career)=>{
 const doc=readNativeDocument(page.text),expected=career?CAREERS:HOME
 need(!doc.nodes(n=>n.tag==='base').length&&doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===expected).length===1,'current publisher identity/base changed')
 need(isDeepStrictEqual(activeHead(page.text).titles,[career?'Careers | Intellect Design Arena':'Enterprise Open Finance & AI-First Banking Platform - Intellect Design Arena']),'current publisher title changed')
 if(!career)need(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Banking, Rebuilt from First Principles').length===1&&doc.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'.',HOME).href===CAREERS&&doc.text(n)==='Careers').length>0,'current own careers declaration changed')
 else need(doc.nodes(n=>n.tag==='h1'&&doc.text(n).toLowerCase()==='work at the heart of change').length===1&&doc.nodes(n=>n.tag==='a'&&n.attrs.href===PORTAL+'#/?CompanyID=INTELLECT'&&doc.text(n)==='Apply Now').length===1,'current exact CandidateMAX tenant declaration changed')
}
export async function runCurrentIntellectDesignArena(options={},started=performance.now()){
 const io=createCurrentReader(options,profile,started)
 try{
  const acquire=async()=>{
   const documents=[]
   let currentCorporate = []
   for (const expected of profile.documents) {
    const page = await io.read(expected.url)
    let matches = matchesDocument(page, expected)
    if (page.url === HOME) {
     currentCorporate = profile.currentCorporatePublishers.filter(cohort => matchesDocument(page, cohort.home))
     matches ||= currentCorporate.length > 0
    } else if (page.url === CAREERS) {
     matches = currentCorporate.length > 0
      ? currentCorporate.some(cohort => matchesDocument(page, cohort.careers))
      : readCareerContext(page.text)?.sha256 === profile.careerContextSHA256
    }
    need(page.status===expected.status&&page.location===(expected.location??null)&&matches,'current complete publisher/client/config profile changed')
    if(page.url===HOME||page.url===CAREERS)publisher(page,page.url===CAREERS)
    documents.push(page)
   }
   const config=json(documents.at(-1).text);need(config.apiURL==='https://cloud.myadrenalin.com'&&config.apiPath==='/CandidateMAX/'&&config.language==='en'&&config.CompanyTitle==='Candidate Portal','current public tenant config changed')
   const response=await io.read(profile.listing.url),payload=json(response.text)
   if(payload?.IsValid===false&&payload.ErrorMessage==='E001171'&&Array.isArray(payload.Data)&&payload.Data.length===0){const error=Error('Intellect Design Arena current public CandidateMAX listing unavailable: native denial '+String(payload.ErrorMessage));Object.assign(error,{softFailure:true,abortRetries:true,failureKind:'blocked_or_access_denied',status:response.status,sourceScopeComplete:false,lifecycleCleanupAllowed:false,nativeResponse:payload});throw error}
   const expected=profile.listing.observedEnvelope
   need(isDeepStrictEqual({...payload,Data:null},{...expected,Data:null})&&Array.isArray(payload.Data)&&payload.Data.length===1&&Array.isArray(payload.Data[0]?.VacancyInformation)&&payload.Data[0].VacancyInformation.length<=1000&&payload.Data[0].VacancyInformation.every(r=>r&&typeof r==='object'&&!Array.isArray(r))&&isDeepStrictEqual({...payload.Data[0],VacancyInformation:null},{...expected.Data[0],VacancyInformation:null}),'current native listing envelope changed')
   return {documents,response,payload,nativeRows:payload.Data[0].VacancyInformation}
  }
  const opening=await acquire(),closing=await acquire(),fullNativeClosingEqual=isDeepStrictEqual(opening,closing)
  const comparison=cohort=>({...cohort,documents:cohort.documents.map(page=>{
   const context = page.url === CAREERS ? readCareerContext(page.text) : null
   return context ? {...page,text:context.sha256,sha256:context.sha256,bytes:null} : page
  })})
  need(isDeepStrictEqual(comparison(opening),comparison(closing)),'whole native publisher/client/config/listing closing changed');io.check()
  const jobs=attachInventoryEvidence([],{status:'coverage-gap',surface:CAREERS,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date().toISOString(),reason:'Current public OP native response is a bounded unqualified observation, not company/India zero; '+profile.holds.join('; ')})
  attachSourceObservationEvidence(jobs,{source:profile.source,recordKind:'vacancy-rows',observedRecordCount:opening.nativeRows.length,observedVacancyCount:opening.nativeRows.length,sourceScopeComplete:false})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:profile.source,recordKind:'vacancy-rows',observedRecordCount:opening.nativeRows.length,observedVacancyCount:opening.nativeRows.length,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,fullNativeClosingEqual,reviewedPublisherContextClosingEqual:true,publisherMetadataContexts:{opening:readCareerContext(opening.documents[3].text),closing:readCareerContext(closing.documents[3].text)},nativeResponse:opening.payload,nativeRows:opening.nativeRows,qualifiedVacancies:0,listingMethod:'POST',listingRequest:profile.listing.body,wholeBrowserDependencyClosureQualified:false,originalModels:{opening,closing},holds:profile.holds,acquisition:io.stats()},configurable:true});io.check();return jobs
 }finally{io.close()}
}
