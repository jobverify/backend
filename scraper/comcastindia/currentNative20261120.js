import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {nativeCountryName,nativeLocationCountryName,nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import {findExplicitNativeClosure,readNativeStatusTextBlocks} from '../../scraper-support/utils/sourceAvailability.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader} from './currentRead20261120.js'
import {readCurrentTalentBrewProtocol,currentTalentBrewPageURL} from './currentProtocol20261120.js'
const C={source:'comcastindia',company:'Comcast India',publisher:'Comcast',organization:'45483',origin:'https://jobs.comcast.com',home:'https://jobs.comcast.com/',seed:'https://jobs.comcast.com/search-jobs?acm=ALL&alrpm=1269750&ascf=%5B%7B%22key%22%3A%22ALL%22%2C%22value%22%3A%22%22%7D%5D',atsOrigin:'https://comcast.wd115.myworkdayjobs.com',atsBoard:'Comcast_Careers'}
const SOURCE=C.source,PROGRAMS=['https://tbcdn.talentbrew.com/js/client/search.js','https://tbcdn.talentbrew.com/bundles/tb-corepack.js']
const need=(ok,message)=>{if(!ok)throw firstPartyFailure(SOURCE,message)},one=(a,label)=>{need(a.length===1,'native unique '+label+' unavailable');return a[0]},norm=s=>String(s??'').replace(/\s+/g,' ').trim(),cls=(n,c)=>(n.attrs.class??'').split(/\s+/).includes(c)
const disabled=n=>Object.hasOwn(n.attrs,'disabled')||n.attrs['aria-disabled']==='true'||cls(n,'disabled')
const cap=(v,label)=>{if(v===undefined||v===null||v===Infinity)return Infinity;need(Number.isSafeInteger(v)&&v>=0,'invalid '+label+' cap');return v}
const safe=url=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.port}catch{return false}}
const roleURL=url=>{if(!safe(url))return false;const u=new URL(url);return u.origin===C.origin&&!u.search&&new RegExp('^/job/[a-z0-9-]+/[a-z0-9-]+/'+C.organization+'/[0-9]+$').test(u.pathname)}
const doc=html=>{const d=readNativeDocument(html);need(!d.nodes(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']??'')).length,'native page base/refresh changed');return d}
const positiveFlags=['isPublished','published','isActive','active','canApply'],negativeFlags=['isClosed','closed','isArchived','archived','isExpired','expired'],statuses=['status','jobStatus','postingStatus','publicationStatus','requisitionStatus','availabilityStatus']
function authoredWorkplaceCountry(value){const text=norm(value),whole=nativeLocationCountryName(text);if(whole)return whole;const words=text.split(/\s+/);for(let size=1;size<=Math.min(4,words.length);size++){const suffix=words.slice(-size).join(' ');if(suffix.length<=2)continue;const country=nativeCountryName(suffix);if(country)return country}return null}
function selectedIndiaCountryFacet(document, scope, filter) {
 const applied=document.nodes(node=>node.tag==='button'&&node.attrs['data-facet-type']==='2',scope)
 need(applied.length===1&&!disabled(applied[0]),'native selected India country facet unavailable')
 const button=applied[0],label=norm(document.text(button)),declared=norm(button.attrs['data-facet-display'])
 if(label==='India'&&declared==='Country: India')return applied

 const inputs=document.nodes(node=>node.tag==='input'&&node.attrs.type==='checkbox'&&node.attrs['data-facet-type']==='2'
  &&Object.hasOwn(node.attrs,'checked')&&!disabled(node),filter)
 need(label==='Country: India'&&(!declared||declared==='Country: India')&&button.attrs['aria-label']==='Remove Country: India Filter'
  &&/^\d+$/.test(button.attrs['data-id']??'')&&inputs.length===1&&inputs[0].attrs['data-id']===button.attrs['data-id']
  &&inputs[0].attrs['data-display']==='India','native selected India country facet unavailable')
 return applied
}

function renderedSearchRows(document, list) {
 const parents=new Map()
 for(const node of document.nodes(()=>true,list))for(const child of node.children)if(typeof child!=='string')parents.set(child,node)
 return document.nodes(node=>node.tag==='a'&&node.attrs['data-job-id'],list).map(anchor=>{
  const url=new URL(anchor.attrs.href,C.origin).href,id=anchor.attrs['data-job-id']
  const historicTitle=document.nodes(node=>node.tag==='h2',anchor)
  let card=anchor,heading
  if(historicTitle.length)heading=one(historicTitle,'role card title')
  else{
   heading=parents.get(anchor);card=parents.get(heading)
   need(cls(anchor,'search-results-list__job-link')&&anchor.attrs.id==='job-'+id&&heading?.tag==='h3'
    &&cls(heading,'search-results-list__job-title')&&card?.tag==='div'&&cls(card,'search-results-list__content')
    &&document.nodes(node=>node.tag==='a'&&node.attrs['data-job-id'],card).length===1
    &&document.text(anchor)===document.text(heading),'native current role card title unavailable')
  }
  const title=document.text(heading)
  need(roleURL(url)&&new URL(url).pathname.split('/').at(-1)===id&&/^\d+$/.test(id)&&title&&!disabled(anchor),
   'native rendered title/public-ID/organization binding changed')
  return{id,title,url,nativeCard:structuredClone(card),nativeCardText:document.text(card),nativeLocationLabels:document.nodes(node=>cls(node,'job-location'),card).map(document.text)}
 })
}
export function currentNativeSearchPage(html){
 const d=doc(html),scope=one(d.nodes(n=>n.attrs.id==='search-results'),'result scope'),filter=one(d.nodes(n=>n.attrs.id==='search-filters'),'filter scope'),list=one(d.nodes(n=>n.attrs.id==='search-results-list',scope),'result cards'),number=k=>/^\d+$/.test(scope.attrs[k]??'')?Number(scope.attrs[k]):NaN
 const applied=selectedIndiaCountryFacet(d,scope,filter)
 const rows=renderedSearchRows(d,list)
 const currentPage=number('data-current-page'),totalPages=number('data-total-pages'),reportedJobs=number('data-total-job-results'),recordsPerPage=number('data-records-per-page')
 need(Number.isSafeInteger(currentPage)&&currentPage>=1&&Number.isSafeInteger(totalPages)&&totalPages>=currentPage&&totalPages<=40&&Number.isSafeInteger(reportedJobs)&&reportedJobs>=rows.length&&reportedJobs<=1000&&Number.isSafeInteger(recordsPerPage)&&recordsPerPage>0&&rows.length<=recordsPerPage&&new Set(rows.map(r=>r.id)).size===rows.length,'native page count/identity contract changed')
 return{d,scope,filter,rows,currentPage,totalPages,reportedJobs,recordsPerPage,model:{resultAttributes:scope.attrs,filterAttributes:filter.attrs,appliedCountry:applied.map(n=>({attributes:n.attrs,text:d.text(n)})),rows}}
}
function readRole(html,row){
 const d=doc(html),scripts=d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'),postings=[],syntax=[]
 const visit=value=>{if(Array.isArray(value))return value.forEach(visit);if(!value||typeof value!=='object')return;if((Array.isArray(value['@type'])?value['@type']:[value['@type']]).includes('JobPosting'))postings.push(value);if(value['@graph'])visit(value['@graph'])}
 for(const script of scripts){const parsed=readLiteralModel(script.raw,{rawControls:true});syntax.push({validJSON:parsed.validJSON,rawControlCharacters:parsed.rawControlCharacters});visit(parsed.value)}
 const posting=one(postings,'JobPosting'),scopes=d.nodes(n=>n.attrs['data-selector-name']==='jobdetails')
 need(scopes.length>0&&scopes.every(n=>n.attrs['data-org-id']===C.organization&&n.attrs['data-job-id']===row.id),'native role publisher/public-ID scope changed')
 const canonical=d.nodes(n=>n.tag==='link'&&n.attrs.rel?.toLowerCase()==='canonical').map(n=>n.attrs.href),og=d.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:url').map(n=>n.attrs.content)
 need(canonical.length===1&&canonical[0]===row.url&&og.every(u=>u===row.url)&&posting.url===row.url&&norm(posting.title)===row.title&&scopes.some(n=>d.nodes(n=>/^h[1-3]$/.test(n.tag)&&d.text(n)===row.title,n).length>=1),'native role canonical/title identity conflict')
 need(posting.hiringOrganization?.name===C.publisher,'native role employer conflict')
 const meta=d.nodes(n=>n.tag==='meta'&&/^(?:job-ats-req-id|search-job-.*)$/.test(n.attrs.name??'')).map(n=>n.attrs),req=one(meta.filter(m=>m.name==='job-ats-req-id'),'requisition meta').content
 need(typeof req==='string'&&/^R\.?\d+$/.test(req)&&posting.identifier?.name==='Job ID'&&posting.identifier.value===req,'native ATS requisition/schema conflict')
 const apply=d.nodes(n=>n.tag==='a'&&n.attrs['data-selector-name']==='job-apply-link'),urls=[...new Set(apply.map(n=>n.attrs.href))]
 need(apply.length>0&&urls.length===1&&apply.every(n=>!disabled(n)&&n.attrs['data-job-id']===row.id&&n.attrs['data-job-organization-id']===C.organization&&n.attrs['data-apply-url']===n.attrs.href),'native same-role active application control unavailable')
 const application=urls[0];need(safe(application),'native application URL unsafe');const target=new URL(application),atsID=req.replace('.',''),atsAccount=new URL(C.atsOrigin).hostname.split('.')[0]
 const logins=d.nodes(n=>n.tag==='a'&&safe(n.attrs.href)).filter(n=>{const u=new URL(n.attrs.href);return new RegExp('^'+atsAccount+'\\.wd[0-9]+\\.myworkdayjobs\\.com$').test(u.hostname)&&new RegExp('^/(?:[a-z]{2}-[A-Z]{2}/)?'+C.atsBoard+'/login$').test(u.pathname)&&!u.search}).map(n=>n.attrs)
 const declaredATSOrigins=[...new Set(logins.map(n=>new URL(n.href).origin))]
 need(declaredATSOrigins.length===1&&target.origin===declaredATSOrigins[0]&&!target.search&&new RegExp('^/(?:[a-z]{2}-[A-Z]{2}/)?'+C.atsBoard+'/job/[^/]+/[^/]*_'+atsID+'(?:-\\d+)?/apply$').test(target.pathname)&&meta.filter(m=>m.name==='search-job-apply-url').every(m=>m.content===application),'native own employer ATS/native requisition application binding changed')
 const descriptions=d.nodes(n=>cls(n,'ats-description'));need(descriptions.length<=1&&descriptions.every(n=>scopes.some(s=>d.nodes(x=>x===n,s).length===1)),'native visible criteria scope ambiguous')
 const criteria=descriptions[0]??null,visibleText=criteria?d.text(criteria):null,schemaText=typeof posting.description==='string'?readNativeDocument(posting.description).text(readNativeDocument(posting.description).nodes(n=>n.tag==='root')[0]):null
 const blocks=[...scopes.flatMap(readNativeStatusTextBlocks),...(typeof posting.description==='string'?readNativeStatusTextBlocks(one(readNativeDocument(posting.description).nodes(n=>n.tag==='root'),'schema criteria root')):[])],typedState=[...new Set(scopes.flatMap(scope=>d.nodes(n=>[...positiveFlags,...negativeFlags,...statuses].includes(n.attrs.itemprop),scope)))].map(n=>({key:n.attrs.itemprop,value:n.attrs.content??d.text(n)}))
 return{posting,requisition:req,application,visibleText,schemaText,blocks,syntax,typedState,model:{jobPosting:posting,schemaSyntax:syntax,roleScopes:structuredClone(scopes),canonical,og,meta,applicationDeclarations:apply.map(n=>n.attrs),declaredOwnATSLoginLinks:logins},rawSchema:scripts.map(n=>n.raw)}
}
function readDate(value,at,expiry,records,label){if(value==null||value==='')return;const parsed=nativeDate(value,{required:true});need(expiry?(parsed.exact?Date.parse(parsed.iso)>=Date.parse(at):parsed.iso.slice(0,10)>=at.slice(0,10)):Date.parse(parsed.iso)<=Date.parse(at),expiry?'native vacancy expired':'native publication date in future');records[expiry?'expiries':'publications'].push({label,...parsed})}
function qualify(role,at){
 const s=role.posting,dates={publications:[],expiries:[]},places=Array.isArray(s.jobLocation)?s.jobLocation:[s.jobLocation],addresses=places.map(p=>({nativeLocation:p,country:nativeCountryName(p?.address?.addressCountry)}))
 need(addresses.length>0&&addresses.length<=32&&addresses.every(p=>p.country)&&addresses.some(p=>p.country==='India'),'native typed role India country/workplace unqualified')
 for(const {key,value}of [...Object.entries(s).map(([key,value])=>({key,value})),...role.typedState]){
  if(positiveFlags.includes(key))need(value===true||value==='true','native publication availability flag '+key+' conflict')
  if(negativeFlags.includes(key))need(value===false||value==='false','native publication explicitly closed/expired flag '+key)
  if(statuses.includes(key))need(typeof value==='string'&&/^(?:active|open|published|approved|posted|available|accepting applications)$/i.test(value),'native publication status '+key+' conflict')
  if(['country','countryCode','workCountry','workplaceCountry','addressCountry'].includes(key))need(nativeCountryName(value)==='India','native explicit whole-role country conflict')
  if(['employer','legalEmployer','company','companyName'].includes(key))need((typeof value==='object'?value?.name:value)===C.publisher,'native explicit employer conflict')
  if(['closingDate','applicationDeadline','dateExpires','expiryDate'].includes(key))readDate(value,at,true,dates,key)
  if(['postingDate','publicationDate','datePublished'].includes(key))readDate(value,at,false,dates,key)
 }
 for(const key of ['applicantLocationRequirements','eligibleRegion'])if(s[key]!=null){const values=Array.isArray(s[key])?s[key]:[s[key]];need(values.length>0&&values.every(v=>nativeCountryName(typeof v==='object'?v?.name??v?.addressCountry:v)==='India'),'native applicant country eligibility conflict')}
 need(!findExplicitNativeClosure(role.blocks),'native vacancy explicitly closed')
 readDate(s.datePosted,at,false,dates,'JobPosting.datePosted');readDate(s.validThrough,at,true,dates,'JobPosting.validThrough')
 for(const line of role.blocks){const m=/^([^:]{1,48}):\s*(.+)$/.exec(norm(line));if(!m)continue;const label=norm(m[1]),value=norm(m[2])
  if(/^(?:company(?: name)?|employer|legal employer|hiring organization)$/i.test(label))need(value===C.publisher,'native authored employer conflict')
  if(/^(?:(?:job|work|workplace)\s+)?country$/i.test(label))need(nativeCountryName(value)==='India','native authored country conflict')
  if(/^(?:(?:job|work)\s+)?(?:location|workplace)$/i.test(label)){const country=authoredWorkplaceCountry(value);need(!country||country==='India','native authored workplace conflict')}
  if(/^(?:status|job\s*status|publication\s*status)$/i.test(label))need(/^(?:active|open|published|available)$/i.test(value),'native authored publication status conflict')
  if(/^(?:closing date|application deadline|valid through|expiry date|expiration date)$/i.test(label))readDate(value,at,true,dates,label)
  if(/^(?:date posted|posted date|publication date|published date)$/i.test(label))readDate(value,at,false,dates,label)
 }
 return{addresses,dates,fullCriteria:Boolean(role.syntax.every(s=>s.validJSON)&&role.visibleText&&role.schemaText&&role.visibleText.replace(/\s+/g,'')===role.schemaText.replace(/\s+/g,''))}
}
function businessModel(role){const m=structuredClone(role.model);delete m.jobPosting.description;delete m.schemaSyntax;const visit=node=>{if(cls(node,'ats-description'))return{tag:node.tag,attrs:node.attrs,criteriaScope:true};return{...node,children:node.children?.map(c=>typeof c==='string'?c:visit(c))}};m.roleScopes=m.roleScopes.map(visit);return m}
const upstreamUnavailable=error=>error?.accessChallenge===true||[202,401,402,403,406,407,429,451].includes(error?.httpStatus??error?.status)||(error?.httpStatus??error?.status)>=500&&(error?.httpStatus??error?.status)<=599||error?.name==='TimeoutError'||error instanceof TypeError&&error.message==='fetch failed'||/^(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|UND_ERR_\w+)$/.test(error?.cause?.code??error?.code??'')
function projectRole(row,opening,closing,at){
 const observations=[{phase:'opening',role:opening},...(closing?[{phase:'closing',role:closing}]:[])],proofs=observations.map(o=>({phase:o.phase,...qualify(o.role,at)})),latest=closing??opening,s=latest.posting,addresses=proofs.at(-1).addresses,india=addresses.filter(p=>p.country==='India'),address=india.length===1?india[0].nativeLocation.address:null,dates={publications:proofs.flatMap(p=>p.dates.publications.map(v=>({...v,phase:p.phase}))),expiries:proofs.flatMap(p=>p.dates.expiries.map(v=>({...v,phase:p.phase})))}
 const posting=[...dates.publications].sort((a,b)=>a.iso.localeCompare(b.iso))[0]??null,expiry=[...dates.expiries].sort((a,b)=>a.iso.localeCompare(b.iso))[0]??null,criteria=[...new Set(observations.flatMap(o=>[o.role.visibleText,o.role.schemaText]).filter(Boolean))],models=observations.map(o=>({phase:o.phase,model:o.role.model,originalSchema:o.role.rawSchema})),stable=Boolean(closing&&isDeepStrictEqual(opening.model,closing.model)),fullCriteria=stable&&proofs.every(p=>p.fullCriteria)
 return{source:SOURCE,company:C.company,jobId:row.id,requisitionId:latest.requisition,title:row.title,country:'India',city:address?.addressLocality??null,state:address?.addressRegion??null,location:india.map(p=>[p.nativeLocation.address.addressLocality,p.nativeLocation.address.addressRegion,'India'].filter(Boolean).join(', ')).join(' / '),sourceUrl:row.url,link:latest.application,applyUrl:latest.application,postingDate:posting?.raw??null,closingDate:expiry?.raw??null,sourceNativeDateAlternativesDiffer:new Set(dates.publications.map(p=>p.raw)).size>1,employmentType:/^(?:Full Time|Regular)$/i.test(s.employmentType??'')?'Full-time':null,sourceEmploymentType:s.employmentType??null,jobDescription:criteria.join('\n\nAlso published in the native criteria:\n\n')||null,sourceDescription:criteria.join('\n\nAlso published in the native criteria:\n\n')||null,sourceNativeCriteriaAlternatives:observations.map(o=>({phase:o.phase,visible:o.role.visibleText,schema:o.role.posting.description??null,schemaSyntax:o.role.syntax})),sourceNativeJobPosting:s,sourceNativeRecord:row,sourceNativeCountryEvidence:addresses,sourceNativeDates:dates,sourceNativeRoleModel:latest.model,sourceNativeRoleModels:models,sourceNativeSchemaOriginal:latest.rawSchema,sourceNativeApplication:{url:latest.application,kind:'current-publisher-authored-same-native-requisition-own-ATS-handoff',nativePublicID:row.id,nativeRequisition:latest.requisition,fullControlsQualified:false,backendActivationVerified:false,submitted:false,closingQualified:stable},sourceNativeEmployer:s.hiringOrganization,legalEmployer:null,sourceDetailComplete:fullCriteria,fullCriteriaRecovered:fullCriteria,sourceDetailStatus:fullCriteria?'complete':'partial',...(fullCriteria?{}:{sourceDetailFailureKind:closing?'missing-differing-or-malformed-native-criteria-alternatives-preserved-as-partial':'known-opening-native-role-criteria-and-dates-preserved-closing-enrichment-unavailable'}),sourceNativeClosingReconciled:stable,detailClosingQualified:stable,publicationClosingQualified:true,sourcePublicationClosingQualified:true,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,applicationVisited:false,backendApplicationActivationVerified:false,applicationSubmitted:false,scrapedAt:at}
}
export async function runCurrentNative(options={}){
 const maxJobs=cap(options.maxJobs,'job'),maxPages=cap(options.maxPages,'page'),allowed=new Set([C.home,C.seed,...PROGRAMS,...(C.overview?[C.overview]:[])]),io=createCurrentReader(options,(url,kind)=>allowed.has(url)&&(kind==='javascript'?PROGRAMS.includes(url):kind==='json'?new URL(url).origin===C.origin&&new URL(url).pathname==='/search-jobs/results':kind==='html'&&[C.origin,new URL(C.home).origin].includes(new URL(url).origin))),clock=typeof options.now==='function'?options.now:()=>new Date().toISOString()
 let audit={source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,nativeObservedRecords:0,qualifiedIndiaRecords:0,heldRecords:[],optionalEnrichmentUnavailable:[],publicationClosingReconciled:false,fullPublicModelsClosingReconciled:false,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,applicationInteractions:0,publisherProgramsExecuted:false}
 const finish=jobs=>{
  const transport=io.stats()
  const complete=audit.publicationClosingReconciled&&audit.configuredCountryFacetPaginationComplete===true
   &&audit.observedRecordCount>0&&audit.qualifiedIndiaRecords===audit.observedRecordCount&&jobs.length===audit.observedRecordCount
   &&audit.heldRecords.length===0&&audit.optionalEnrichmentUnavailable.length===0
  const heldReason=maxJobs===0||maxPages===0?'caller-zero-cap-no-empty-inventory-proof':'current-native-country-filtered-GET-pagination-closes-before-isolated-role-enrichment;explicit-per-role-employer-country-application-models-known-criteria-and-dates-retained;company-inventory-and-cleanup-unqualified'
  attachInventoryEvidence(jobs,{status:complete?'complete-inventory':'coverage-gap',surface:C.seed,firstParty:transport.requests>0,
   listingComplete:complete,lifecycleCleanupAllowed:false,pagesFetched:transport.requests,reportedTotal:complete?audit.observedRecordCount:null,
   indiaFacetCount:complete?jobs.length:null,verifiedAt:clock(),reason:complete?'Current configured Comcast India search and role worksites verified.':heldReason})
  attachSourceObservationEvidence(jobs,audit)
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{...audit,configuredIndiaInventoryComplete:complete,transport},configurable:true})
  return jobs
 }
 try{
  if(maxJobs===0||maxPages===0)return finish([])
  need(Number.isFinite(Date.parse(clock())),'invalid observation clock')
  const core=async phase=>{
   const home=doc((await io.read(C.home,{phase})).text),title=home.nodes(n=>n.tag==='title').map(n=>n.raw);need(title.some(t=>new RegExp(C.publisher,'i').test(t)),'current own publisher title changed')
   const publisher={home:C.home,title,overview:null}
   if(C.overview){need(home.nodes(n=>n.tag==='a'&&n.attrs.href).some(n=>{try{return new URL(n.attrs.href,C.home).origin===C.origin}catch{return false}}),'current corporate native careers handoff unavailable');const overview=doc((await io.read(C.overview,{phase})).text);need(overview.nodes(n=>n.tag==='a'&&n.attrs.href).some(n=>new URL(n.attrs.href,C.overview).href===C.seed),'current own India careers handoff unavailable');publisher.overview={url:C.overview,seed:C.seed}}
   let seed=await io.read(C.seed,{phase,allowedStatuses:C.overview?[200,301,302,307,308]:[200]}),seedURL=C.seed
   if(seed.status!==200){seedURL=new URL(seed.headers.location,C.seed).href;need(safe(seedURL)&&new URL(seedURL).origin===C.origin&&new URL(seedURL).pathname==='/search-jobs','declared native India redirect changed');allowed.add(seedURL);publisher.redirect={from:C.seed,to:seedURL,status:seed.status};seed=await io.read(seedURL,{phase})}
   const first=currentNativeSearchPage(seed.text);need(first.currentPage===1,'native first page changed')
   for(const url of PROGRAMS)need(first.d.nodes(n=>n.tag==='script'&&n.attrs.src).some(n=>new URL(n.attrs.src,seedURL).href===url),'current declared native pagination program missing')
   const programs=[];for(const url of PROGRAMS){const page=await io.read(url,{phase,kind:'javascript'});programs.push({url,text:page.text,sha256:page.sha256})}
   const protocol=readCurrentTalentBrewProtocol(programs[0].text,programs[1].text),pages=[{page:1,model:first.model,nativeResponse:null}],rows=[...first.rows],requestModels=[]
   for(let number=2;number<=Math.min(first.totalPages,maxPages);number++){const request=currentTalentBrewPageURL(first,number,protocol,C.origin);allowed.add(request.url);const response=readLiteralModel((await io.read(request.url,{phase,kind:'json'})).text).value;need(response&&typeof response.results==='string'&&typeof response.filters==='string','native pagination response shape changed');const current=currentNativeSearchPage(response.results+response.filters);need(current.currentPage===number&&current.totalPages===first.totalPages&&current.reportedJobs===first.reportedJobs&&current.recordsPerPage===first.recordsPerPage,'native paginated counters changed');pages.push({page:number,model:current.model,nativeResponse:response});rows.push(...current.rows);requestModels.push(request)}
   need(new Set(rows.map(r=>r.id)).size===rows.length&&(maxPages<first.totalPages||rows.length===first.reportedJobs),'native full pagination count/duplicate identity conflict')
   return{publisher,protocol,pages,requestModels,rows,reportedJobs:first.reportedJobs,paginationComplete:pages.length===first.totalPages}
  }
  const opening=await core('opening'),closing=await core('closing'),jobs=[],held=[],unavailable=[],roleModels=[]
  need(isDeepStrictEqual(opening,closing),'full native publisher/pagination models changed at closing')
  audit={...audit,observedRecordCount:opening.rows.length,observedVacancyCount:opening.rows.length,nativeObservedRecords:opening.rows.length,publicationClosingReconciled:true,configuredCountryFacetPaginationComplete:opening.paginationComplete,opening,closing}
  for(const row of opening.rows){
   const record={row,opening:null,closing:null,errors:[]};roleModels.push(record);allowed.add(row.url)
   if(io.isDenied(row.url)){const reason='not-read-after-native-origin-denial; no independent typed role country/employer/application proof';held.push({nativeID:row.id,reason,opening:record,closing:null});unavailable.push({nativeID:row.id,phase:'unread',reason});continue}
   let first,last=null
   try{const page=await io.read(row.url,{phase:'opening'});first=readRole(page.text,row);record.opening={role:first,responseSHA256:page.sha256};qualify(first,clock())}
   catch(error){io.check();record.errors.push({phase:'opening',status:error.httpStatus??error.status??null,reason:error.message});held.push({nativeID:row.id,reason:'opening native role unqualified: '+error.message,opening:record,closing:null});if(upstreamUnavailable(error))unavailable.push({nativeID:row.id,phase:'opening',reason:error.message,status:error.httpStatus??error.status??null});continue}
   try{const page=await io.read(row.url,{phase:'closing'});last=readRole(page.text,row);record.closing={role:last,responseSHA256:page.sha256};qualify(last,clock());need(isDeepStrictEqual(businessModel(first),businessModel(last)),'full native non-criteria role models changed at closing')}
   catch(error){io.check();record.errors.push({phase:'closing',status:error.httpStatus??error.status??null,reason:error.message});if(!upstreamUnavailable(error)){held.push({nativeID:row.id,reason:'closing native role unqualified: '+error.message,opening:record.opening,closing:record.closing});continue}unavailable.push({nativeID:row.id,phase:'closing',reason:error.message,status:error.httpStatus??error.status??null});last=null}
   try{const job=projectRole(row,first,last,clock());if(!last)job.sourceOptionalEnrichmentUnavailable=record.errors.at(-1)?.reason;jobs.push(job)}catch(error){io.check();held.push({nativeID:row.id,reason:'final native role availability unqualified: '+error.message,opening:record.opening,closing:record.closing})}
  }
  audit={...audit,qualifiedIndiaRecords:jobs.length,fullCriteriaRecords:jobs.filter(j=>j.fullCriteriaRecovered).length,partialCriteriaRecords:jobs.filter(j=>!j.fullCriteriaRecovered).length,heldRecords:held,optionalEnrichmentUnavailable:unavailable,nativeRoleModels:roleModels,fullPublicModelsClosingReconciled:roleModels.every(r=>r.opening&&r.closing&&isDeepStrictEqual(r.opening.role.model,r.closing.role.model)),callerJobCapApplied:jobs.length>maxJobs}
  return finish(jobs.slice(0,maxJobs))
 }catch(error){io.check();if(error&&typeof error==='object'&&Object.isExtensible(error))error.sourceAudit={...audit,transport:io.stats()};throw error}finally{io.close()}
}
