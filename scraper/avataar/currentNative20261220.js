import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {document as rawDocument} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {beginCurrentDeadline,captureEntryOptions,createCurrentReader,need} from './currentRead20261220.js'
const home='https://www.avataar.ai/',company='https://www.linkedin.com/company/avataar-/'

export async function runCurrentPublication(options,entry=beginCurrentDeadline()){
 const captured=captureEntryOptions(options,entry),io=createCurrentReader(captured,[[home,'html'],[company,'html']],{entry,maxReads:4})
 const audit={source:'avataar',originalDocuments:[],declaredNavigation:[],unreadBrowserDependencies:[],
  rawVacancyRecords:null,qualifiedIndiaJobs:null,companyGlobalTotal:null,companyIndiaTotal:null,
  sourceScopeComplete:false,sourceListingComplete:false,companyInventoryQualified:false,lifecycleCleanupAllowed:false,
  recruitmentAuthorityQualified:false,currentEmployerIndiaSearchQualified:false,
  browserActivationVerified:false,programmesExecuted:false,applicationsSubmitted:false,closingPublisherIdentityMatched:false,
  qualificationHold:'The configured corporate homepage declares a LinkedIn social company link. The public company identity/backlink does not establish an employer-filtered India search, full hiring authority, vacancies, criteria, country or company counts. Generic LinkedIn jobs/category navigation and employee counts are not employer vacancy inventory. Complete HTML is retained; browser dependencies are unread. No synthesized company-ID search, company-zero or cleanup is authorized.'}
 let ready=false
 try{
  for(const phase of ['opening','closing'])for(const url of [home,company]){
   const page=await io.read(url),original={url,phase,originalHTML:page.text,bodySHA256:page.sha256,identityQualified:false}
   audit.originalDocuments.push(original)
   const doc=readNativeDocument(page.text),titles=doc.nodes(n=>n.tag==='title').map(n=>decodeNativeEntities(n.raw??''))
   original.titles=titles
   if(url===home){
    const declared=doc.nodes(n=>n.tag==='a'&&n.attrs.href===company)
    need(titles.length===1&&titles[0]==='AI-Native Transformations'
     &&doc.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:url'&&n.attrs.content===home).length===1
     &&declared.length===1,'current corporate publisher identity or literal company navigation differs')
    original.linkedCompanyNavigation={href:company,attributes:declared[0].attrs,qualifiedRecruitmentAuthority:false,visibilityVerified:false}
   }else{
    need(titles.length===1&&titles[0]==='Avataar | LinkedIn'
     &&doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Avataar').length===1
     &&doc.nodes(n=>n.attrs['data-semaphore-content-urn']==='urn:li:organization:13195422').length===1,'current public company identity differs')
    const backlinks=doc.nodes(n=>n.tag==='a'&&n.attrs['data-tracking-control-name']==='about_website').filter(n=>{
     try{const redirect=new URL(n.attrs.href),target=new URL(redirect.searchParams.get('url'));return redirect.origin==='https://www.linkedin.com'&&redirect.pathname==='/redir/redirect'&&['avataar.ai','www.avataar.ai'].includes(target.hostname)&&['http:','https:'].includes(target.protocol)&&!target.username&&!target.password}catch{return false}
    })
    need(backlinks.length===1,'current public company website identity differs')
    original.companyWebsiteNavigation={attributes:backlinks[0].attrs,qualifiedRecruitmentAuthority:false}
   }
   original.identityQualified=true
   audit.declaredNavigation.push(...doc.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string').map(n=>({from:url,phase,href:n.attrs.href,label:doc.text(n),attributes:n.attrs,qualifiedRecruitmentAuthority:false,visibilityVerified:false})))
   // These are static declarations only. Even the observed company link is
   // navigation, not proof of CSS/program activation or hiring delegation.
   const visit=node=>{if(node.tag==='script'||node.tag==='style'||node.tag==='link'&&node.attrs.rel==='stylesheet')audit.unreadBrowserDependencies.push({from:url,phase,tag:node.tag,attributes:node.attrs,external:typeof node.attrs.src==='string'||typeof node.attrs.href==='string',unread:true});for(const child of node.children??[])if(typeof child!=='string')visit(child)}
   visit(rawDocument(page.text).root);io.check()
  }
  audit.closingPublisherIdentityMatched=true;Object.assign(audit,io.stats())
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'avataar',recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:home,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  captured.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
