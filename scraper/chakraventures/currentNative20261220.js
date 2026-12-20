import {parse} from 'acorn'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261220.js'
const home='https://chakraventures.com/',homeSHA='6dc9c7fc93bb488bb0520a6c780a8d3c0fb5486a4711aca49b4c53fac7393023'
const member=n=>n?.type==='Identifier'?n.name:n?.type==='MemberExpression'&&!n.computed?member(n.object)+'.'+member(n.property):null
function literalNavigation(html){
 const doc=document(html),scripts=doc.nodes(n=>n.tag==='script')
 need(scripts.length===1&&Object.keys(scripts[0].attrs).length===0,'current whole inline declaration differs')
 const ast=parse(scripts[0].raw,{ecmaVersion:'latest'}),statement=ast.body[0],assignment=statement?.expression,fn=assignment?.right,inner=fn?.body?.body
 need(ast.body.length===1&&statement.type==='ExpressionStatement'&&assignment.type==='AssignmentExpression'&&assignment.operator==='='&&member(assignment.left)==='window.onload'
  &&fn.type==='FunctionExpression'&&!fn.async&&!fn.generator&&fn.params.length===0&&inner?.length===1,'current complete navigation declaration differs')
 const navigation=inner[0].expression
 need(inner[0].type==='ExpressionStatement'&&navigation?.type==='AssignmentExpression'&&navigation.operator==='='&&member(navigation.left)==='window.location.href'
  &&navigation.right.type==='Literal'&&navigation.right.value==='/lander','current complete literal successor declaration differs')
 return new URL(navigation.right.value,home).href
}
export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[[home,'html']],{entry,maxReads:2})
 const audit={source:'chakraventures',originalCorporateDocuments:[],rawVacancyRecords:null,qualifiedIndiaJobs:null,companyGlobalTotal:null,companyIndiaTotal:null,
  companyIdentityQualified:false,companyInventoryQualified:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,
  browserActivationVerified:false,programmesExecuted:false,applicationsSubmitted:false,closingDeclarationMatched:false,
  declaredSuccessor:{url:null,currentlyFetched:false,qualifiedRecruitmentAuthority:false,carrier:'complete literal window.onload/location assignment; statically parsed, never executed'},
  qualificationHold:'The configured origin returns a small literal /lander navigation document, not qualified employer recruitment inventory. Only opening/closing homepage bytes and complete literal declaration are observed. The successor, browser activation, employer/company identity, native vacancies, criteria, country and company/India totals remain unqualified in this default acquisition. Parking navigation or absent extracted records cannot authorize company-zero or cleanup.'}
 let ready=false
 try{
  for(const phase of ['opening','closing']){
   const page=await io.read(home),original={url:home,phase,originalHTML:page.text,bodySHA256:page.sha256,literalDeclarationMatched:false}
   audit.originalCorporateDocuments.push(original)
   need(page.sha256===homeSHA,'current configured navigation publication differs')
   audit.declaredSuccessor.url=literalNavigation(page.text);original.literalDeclarationMatched=true;io.check()
  }
  audit.closingDeclarationMatched=true;Object.assign(audit,io.stats())
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'chakraventures',recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:home,firstParty:false,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
