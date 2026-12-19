import{readFileSync}from'node:fs'
import{isDeepStrictEqual as equal}from'node:util'
import{attachInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{attachSourceObservationEvidence}from'../../scraper-support/utils/sourceObservationEvidence.js'
import{nativeCountryName}from'../../scraper-support/shared/nativeJobPosting.js'
import{currentKaniniTransport}from'./currentTransport20261117.js'
import{check,sha,norm,corporate,cards,detail,application}from'./currentModels20261117.js'
const profile=JSON.parse(readFileSync(new URL('./currentProfile20261117.json',import.meta.url),'utf8'))
// Exact current public form revision. Its complete HTML changes only four
// versioned Zoho CSS/script declarations; native form ID and public API stay
// unchanged. Keep both complete runtime bodies pinned and all questions held
// to the existing full native schema and closing checks.
const currentForm={bytes:10070,sha256:'223a1ced48129dacbd41e4742c65a7e608852d7c64a30c42078bb610ece5771d',program:{
 url:'https://static.zohocdn.com/recruit/javascript/new-webform-render.5e1789cf0193bff12e8805c3fd83a57f.js',
 bytes:2046159,sha256:'0dc9cb788835fae70d207e1c56b871073064dce2ccb96315d7fa483ad485699e'}}
// Exact current form changes only its CSS and renderer references. The reviewed
// renderer adds video-interview field visibility guards to native validation;
// retain all form data without asserting application validation equivalence.
const reviewedForms=[currentForm,{bytes:10070,sha256:'5c96c018c54b427e96b7b4e031b8f88044245daabf51f5957bcf9b55632eedec',program:{
 url:'https://static.zohocdn.com/recruit/javascript/new-webform-render.cf31892f523c34063f88f17e9e07e474.js',
 bytes:2046436,sha256:'8f2d95c7a40d8339dacb5de3c837e07d2481b942d1d8587012056b08dba96c85'}},
 // Current full form differs only in its CSS/renderer URLs. The complete public
 // form URL builder is byte-identical; rendering/validation remain unqualified.
 {bytes:10070,sha256:'19cbeeb4a918b313206b6bf013ec644000d2799f8531eb7d0a9466064e212e8e',program:{
 url:'https://static.zohocdn.com/recruit/javascript/new-webform-render.082690d8aba11ae76b52f8df164b9068.js',
  bytes:2046888,sha256:'8a63028213a7508467f913288c5d1afbaae24955e03ca58df487e895a5638de4'}},
 // December 6 keeps the complete form HTML except two asset names and the
 // unchanged public form URL builder. Changed rendering/submission code does
 // not qualify application validation; the complete native question data,
 // employer identity, country and closing checks stay intact.
 {bytes:10070,sha256:'912c46c59ad00cf0cd23bc2ff8eeb7637db2d6b86575ace14519d872eefc53f8',program:{
  url:'https://static.zohocdn.com/recruit/javascript/new-webform-render.40680f39d03a32d7e131a7a4aab66f7c.js',
  bytes:2051919,sha256:'deedba0caa01aa05e5f2748ea31bccae6bafa5c68955c2674334105f2b8cdca8'}},
 // December 19: complete current form and renderer, with the same whole public
 // form URL builder. Application rendering and validation remain unqualified;
 // exact question data, employer identity and all closing checks still apply.
 {bytes:10070,sha256:'34a4594f4aa4bbab2dfc81cd9a1e183849061396f0d85ce2183be38a9f05aafe',program:{
  url:'https://static.zohocdn.com/recruit/javascript/new-webform-render.e3bc3ba04b1c317c6082d28a20f08dbe.js',
  bytes:2065057,sha256:'7eb84bd9215e826230e793ea281a42f2dd9b037dbbb319d3f5d0c10039f0c4be'}}]
export async function runCurrentKanini(options={}){
 options.signal?.throwIfAborted();const allowed=new Set([...profile.corporate.map(c=>c.url),profile.form.url,profile.formProgram.url,...reviewedForms.map(form=>form.program.url),profile.formAPI])
 const io=currentKaniniTransport({...options,allowedRequest:(url,method,body)=>method==='POST'?url===profile.listingClient.endpoint&&/^search=&location=&action=get_all_jobs&page=(?:[1-9]|1\d|20)&limit=12$/.test(body):allowed.has(url)}),verifiedAt=new Date().toISOString()
 const exact=async(entry,kind)=>{const p=await io.read(entry.url,kind);check(p.bodyBytes===entry.bytes&&p.bodySHA256===entry.sha256,'whole exact native form/client original');return p}
 const census=async()=>{
  const docs=[];for(let i=0;i<profile.corporate.length;i++){const c=profile.corporate[i],p=await io.read(c.url);docs.push(corporate(p.text,c,[profile.primaryTitle,profile.careersTitle,profile.listingTitle][i]))}
  for(const doc of docs.slice(0,2)){check(doc.nodes(n=>n.tag==='a'&&n.attrs.href==='/careers/open-positions/').length>0,'active current first-party native listing handoff')}
  check(docs[0].nodes(n=>n.tag==='a'&&n.attrs.href==='/careers/').length>0,'active own Careers handoff')
  const listing=docs[2],client=listing.nodes(n=>n.tag==='script'&&!n.attrs.src&&(n.raw??'').includes('function load_ajax_post'))
  check(client.length===1&&Buffer.byteLength(client[0].raw)===profile.listingClient.bytes&&sha(client[0].raw)===profile.listingClient.sha256,'whole native ready/scroll/read-only query program')
  const forms=listing.nodes(n=>n.tag==='form'&&n.attrs.id==='search_form');check(forms.length===1&&equal(forms[0].attrs,{id:'search_form',action:'#',method:'post',onsubmit:'return false'}),'exact native search form')
  const controls=listing.nodes(n=>['input','select','textarea','button'].includes(n.tag),forms[0]);check(controls.length===2&&controls[0].tag==='input'&&controls[0].attrs.name==='search'&&!controls[0].attrs.value&&controls[1].tag==='select'&&controls[1].attrs.name==='location','whole blank Search/All Locations serialization')
  const locations=listing.nodes(n=>n.tag==='option',controls[1]);check(equal(locations.map(n=>({value:n.attrs.value,text:norm(listing.text(n)),selected:Object.hasOwn(n.attrs,'selected')})),[{value:'',text:'All Locations',selected:true},{value:'India',text:'India',selected:false},{value:'Ukraine',text:'Ukraine',selected:false},{value:'United States',text:'United States',selected:false},{value:'United Kingdom',text:'UK',selected:false},{value:'Colombia',text:'Colombia',selected:false}]),'complete explicit native location model')
  const pages=[],rows=[],ids=new Set();let terminal=false
  for(let page=1;page<=20;page++){const body=profile.listingClient.bodyPrefix+page+profile.listingClient.bodySuffix,p=await io.read(profile.listingClient.endpoint,'html',body),batch=cards(p.text);pages.push({page,body,html:p.text});for(const row of batch){check(!ids.has(row.id),'unique native role across whole pagination');ids.add(row.id);rows.push(row)}if(!batch.length){terminal=true;break}}
  check(terminal,'actual native terminal response not reached');return{rows,pages}
 }
 const round=async()=>{
  const {rows,pages}=await census(),details=[]
  for(const row of rows){if(nativeCountryName(row.country)!=='India')continue;allowed.add(row.url);const p=await io.read(row.url);details.push(detail(p.text,row,profile))}
  const formPage=await io.read(profile.form.url,'html'),current=reviewedForms.find(form=>formPage.bodyBytes===form.bytes&&formPage.bodySHA256===form.sha256)
  check(current||formPage.bodyBytes===profile.form.bytes&&formPage.bodySHA256===profile.form.sha256,'whole exact native form original')
  const program=current?.program??profile.formProgram;await exact(program,'js');const form=application((await io.read(profile.formAPI,'json')).value,profile)
  return{rows,pages,details,application:form,nativeApplicationDeclarations:{url:formPage.url,fullNativeHTML:formPage.text,bodyBytes:formPage.bodyBytes,bodySHA256:formPage.bodySHA256,program}}
 }
 try{
  const opening=await round(),closing=await round();check(equal(opening,closing),'whole closing native card/criteria/application/passive-context model changed')
  const finalInventory=await census()
  check(equal(finalInventory.rows,closing.rows)&&equal(finalInventory.pages,closing.pages),'final native membership after closing criteria changed')
  const jobs=[],failures=[],exclusions=[];for(const row of opening.rows){const country=nativeCountryName(row.country)
   if(country!=='India'){(country?exclusions:failures).push({id:row.id,reason:country?'native-explicit-foreign-country':'native-country-unknown',nativeRecord:row});continue}
   const model=opening.details.find(d=>d.id===row.id);check(model,'full own India native detail');if(!model.criteriaQualified){failures.push({id:row.id,reason:'native-criteria-format-unqualified',nativeRecord:row});continue}
   jobs.push({source:'kanini',company:'KANINI SOFTWARE SOLUTIONS',title:row.title,jobId:row.id,requisitionId:row.id,sourceUrl:row.url,applyUrl:row.url,link:row.url,
    location:row.location.split('|')[0].trim()+', India',country:'India',sourceNativeCountry:row.country,jobDescription:model.description,sourceDescription:model.descriptionHTML,sourceDetailComplete:true,sourceDetailStatus:'complete',nativeRoleClosingReconciled:true,experienceRequired:row.experience,employmentType:model.employment.join(' ')||null,
    postingDate:null,nativePublicationDateProvenance:null,nativeListingRecord:row,nativeDetailModel:model,nativeApplicationModel:opening.application,nativeApplicationFormURL:profile.form.url,
    applicationVisited:false,publicEligibility:null,applicationValidationQualified:false,nativeApplicationContext:'generic-employer-candidate-form;manual-Applied_Job_ID-required;no-automatic-role-prefill-asserted',sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
    companyCareerPage:profile.corporate[2].url,companyDomain:'kanini.com',atsPlatform:'official-site-with-zohorecruit-form',scrapedAt:verifiedAt})
  }
  // Report the actual held records independently from full returned criteria.
  // Browser execution, application submission and company-wide totals are not
  // prerequisites for reading this configured public inventory. The final census
  // runs after every closing detail and form read and includes held/foreign rows.
  const coverageReasons=[...new Set(failures.map(failure=>failure.reason))]
  const complete=failures.length===0
  for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
  attachInventoryEvidence(jobs,{status:complete?(opening.rows.length?'complete-inventory':'verified-empty'):'coverage-gap',firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,surface:profile.corporate[2].url,pagesFetched:io.receipts.length,reportedTotal:complete?opening.rows.length:null,indiaFacetCount:complete?jobs.length:null,verifiedAt,
   reason:'current-native-query-enumerated;'+(complete?'all-countries-and-India-criteria-qualified;final-membership-after-closing-details-matched':coverageReasons.join(';'))})
  attachSourceObservationEvidence(jobs,{source:'kanini',recordKind:'vacancy-rows',observedRecordCount:opening.rows.length,observedVacancyCount:opening.rows.length,sourceScopeComplete:complete,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{...jobs.nativeCollectionEvidence,source:'kanini',observedListingCount:opening.rows.length,candidateDetails:opening.details.length,
   extractedDetailJobs:jobs.length,excludedDetailJobs:exclusions.length,failures,exclusions,nativeOpeningInventory:opening,nativeClosingInventory:closing,nativeFinalInventory:finalInventory,retainedResponses:io.receipts,
   nativeCountryUnknownRows:opening.rows.filter(r=>!nativeCountryName(r.country)).length,nativeExplicitForeignRows:opening.rows.filter(r=>nativeCountryName(r.country)&&nativeCountryName(r.country)!=='India').length,
   closingFullNativeInventoryMatch:true,closingInventoryAfterDetails:true,finalNativeInventoryMatch:true,listingPaginationComplete:true,coverageReasons,companyGlobalTotal:null,companyIndiaTotal:null,applicationVisited:false,publicEligibility:null,applicationValidationQualified:false,sourceScopeComplete:complete,browserEquivalenceComplete:false,lifecycleCleanupAllowed:complete}})
  return jobs
 }finally{io.close()}
}
