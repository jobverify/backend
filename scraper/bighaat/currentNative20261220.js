import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261220.js'
const CAREERS='https://corporate.bighaat.com/careers/',CHANNEL='https://www.linkedin.com/company/bighaat-india/jobs/',PROFILE='https://in.linkedin.com/company/bighaat-india'
const hold='The first-party careers page declares a LinkedIn jobs URL whose current redirect publishes the company profile. Generic LinkedIn navigation and category counts are not BigHaat vacancies. Employer listing, complete criteria, India eligibility, browser activation and company inventory remain unqualified; no company-zero or cleanup is authorized.'

function identify(text,url,title,heading){
 const document=readNativeDocument(text),titles=activeHead(text).titles,rows=[]
 const walk=(node,parents=[])=>{rows.push({node,parents});for(const child of node.children??[])if(typeof child!=='string')walk(child,[...parents,node])}
 walk(document.nodes(n=>n.tag==='root')[0])
 const canonicals=rows.filter(({node})=>node.tag==='link'&&String(node.attrs.rel??'').toLowerCase()==='canonical')
 need(titles.length===1&&titles[0]===title&&canonicals.length===1&&!canonicals[0].node.inert&&!canonicals[0].node.nativeTagUnqualified&&canonicals[0].node.attrs.href===url
  &&!rows.some(({node})=>node.tag==='base'&&node.attrs.href)&&document.nodes(n=>n.tag==='h1'&&document.text(n)===heading).length===1,'current publication identity changed')
 return{document,rows}
}
function careerDeclaration(text){
 const {document,rows}=identify(text,CAREERS,"Careers at BigHaat | Join India's Leading Agritech Team",'Careers')
 const candidates=rows.filter(({node})=>node.tag==='a'&&(document.text(node)==='Openings on LinkedIn'||/linkedin\.com\/company\/[^/?#]+\/jobs(?:[/?#]|$)/i.test(node.attrs.href??'')))
 need(candidates.length===1,'current careers declaration changed')
 const {node,parents}=candidates[0]
 need(!node.inert&&!node.nativeTagUnqualified&&node.attrs.href===CHANNEL&&document.text(node)==='Openings on LinkedIn'
  &&![...parents,node].some(item=>Object.keys(item.attrs??{}).some(key=>/^on/i.test(key))),'current careers declaration changed')
 return{from:CAREERS,href:CHANNEL,label:document.text(node),attributes:node.attrs,browserActivationVerified:false}
}

export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[[CAREERS,'html']],{entry,maxReads:4,roleURL:url=>url===CHANNEL||url===PROFILE,redirects:{[CHANNEL]:{status:301,target:PROFILE}}})
 const audit={source:'bighaat',configuredEntry:CAREERS,originalDocuments:[],declaredRecruitmentLinks:[],profileNavigation:[],
  rawVacancyRecords:null,qualifiedIndiaJobs:null,companyGlobalTotal:null,companyIndiaTotal:null,sourceScopeComplete:false,sourceListingComplete:false,
  companyInventoryQualified:false,lifecycleCleanupAllowed:false,inventoryCleanupAllowed:false,browserActivationVerified:false,
  programmesExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,closingCareerDeclarationMatched:false,qualificationHold:hold}
 const retain=(url,page)=>{const row={url,status:page.status,location:page.location,bodyNotRead:page.bodyNotRead??false,originalHTML:page.text,bodySHA256:page.sha256,publicationIdentityQualified:false};audit.originalDocuments.push(row);return row}
 let ready=false
 try{
  const first=await io.read(CAREERS),firstDocument=retain(CAREERS,first),declaration=careerDeclaration(first.text);firstDocument.publicationIdentityQualified=true;audit.declaredRecruitmentLinks.push(declaration)
  io.allowNativeDetail(CHANNEL);const redirect=await io.read(CHANNEL);retain(CHANNEL,redirect);need(redirect.status===301&&redirect.location===PROFILE,'current literal profile redirect changed')
  io.allowNativeDetail(PROFILE);const profile=await io.read(PROFILE),profileDocument=retain(PROFILE,profile)
  const {document}=identify(profile.text,PROFILE,'BigHaat India | LinkedIn','BigHaat India');profileDocument.publicationIdentityQualified=true
  audit.profileNavigation=document.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string').map(n=>({from:PROFILE,href:n.attrs.href,label:document.text(n),attributes:n.attrs,qualifiedRecruitmentAuthority:false}))
  const closing=await io.read(CAREERS),closingDocument=retain(CAREERS,closing),closingDeclaration=careerDeclaration(closing.text);closingDocument.publicationIdentityQualified=true
  need(JSON.stringify(closingDeclaration)===JSON.stringify(declaration),'closing careers declaration changed');audit.closingCareerDeclarationMatched=true;audit.closingCareerBodyHashMatched=first.sha256===closing.sha256
  Object.assign(audit,io.stats());const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'bighaat',recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:hold})
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false,inventoryCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
