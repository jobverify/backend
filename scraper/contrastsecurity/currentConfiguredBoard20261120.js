import {isDeepStrictEqual as same} from 'node:util'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {need,one,all,norm,props,scalarFields,constraints,authoredLines,writtenPlaceCountries,nativeCountryName,schemas,semanticCriteria,schemaCarrier} from './currentFacts20261120.js'
import {currentReader,nativeUnavailable} from './currentRead20261120.js'
import {currentNativeModel} from './currentModel20261120.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {schemaContext} from './currentFacts20261120.js'

export const HOME='https://www.contrastsecurity.com/contrast-careers',BOARD='https://jobs.ashbyhq.com/contrast-security',FEED='https://api.ashbyhq.com/posting-api/job-board/contrast-security'
const COMPANY='Contrast Security',SOURCE='contrastsecurity',UUID=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i
const key=value=>String(value).replace(/^data[-_:]/i,'').replace(/[-_\s]/g,'').toLowerCase()
const applicationKeys=new Set(['applyurl','applicationurl','jobapplicationurl','applyuri','applicationuri','applylink','applicationlink','joburl','detailurl'])
const employerKeys=new Set(['employer','employername','company','companyname','hiringorganization','legalemployer'])
const countryKeys=new Set(['country','countrycode','jobcountry','workcountry','workplacecountry','addresscountry'])
const context=(at,countries)=>({employer:COMPANY,observedAt:at,countryAlternatives:countries})
function pure(fn){try{return fn()}catch(error){if(error?.nativeContradiction)throw error;throw Object.assign(Error('Contrast Security complete native parser/contract: '+error.message),{cause:error,abortRetries:true,nativeContradiction:true,softFailure:true,failureKind:'parser_or_contract_error'})}}
function safeURL(value,base){need(typeof value==='string'&&value.trim()===value&&value.length>0,'native URL malformed');const url=new URL(value,base);need(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.hash,'native exact HTTPS URL differs');return url}
function applications(properties,allowed){for(const property of properties)if(applicationKeys.has(key(property.key))&&property.value!=null)need(allowed.includes(safeURL(property.value,BOARD).href),'native same-role application alias conflicts')}
function ancestors(root,target,path=[]){if(root===target)return[...path,root];for(const child of root.children.filter(n=>typeof n!=='string')){const found=ancestors(child,target,[...path,root]);if(found)return found}return null}
function htmlTitle(root,target){
 let namespace='html',parent=null
 for(const node of ancestors(root,target)??[]){const integration=namespace==='svg'&&['foreignobject','desc','title'].includes(parent?.tag);namespace=node.tag==='svg'?'svg':integration?'html':namespace;parent=node}
 return namespace==='html'
}
function carrier(p,node,at,{countries=[],allowed=[BOARD]}={}){
 const nodes=ancestors(p.d.root,node);need(nodes,'actual native carrier ancestry missing')
 need(nodes.every(n=>!Object.hasOwn(n.attrs,'disabled')&&!Object.hasOwn(n.attrs,'hidden')&&!Object.hasOwn(n.attrs,'inert')&&n.attrs['aria-disabled']!=='true'&&n.attrs['aria-hidden']!=='true'&&!/(?:^|\s)(?:disabled|hidden|d-none)(?:\s|$)/.test(n.attrs.class??'')&&!/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(n.attrs.style??'')),'actual publisher/control carrier withdrawn')
 const properties=props(nodes.map(n=>({...n,inactive:false,inert:false})));applications(properties,allowed);constraints(properties,[],context(at,countries))
}
function publisher(html,url,at,{own=false}={}){
 const d=document(html),nodes=all(d.root,()=>true),head=activeHead(html),title=one(head.titles,'current native publisher title'),brand=/\bContrast Security\b/i,homepage=value=>{const u=safeURL(value,url);return['contrastsecurity.com','www.contrastsecurity.com'].includes(u.hostname)&&u.pathname==='/'&&!u.search}
 need(norm(title),'current publisher title missing');if(!own)need(brand.test(title),'current native publisher brand differs');need(!nodes.some(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']??'')),'native base/refresh differs')
 const p={d,nodes,title,originalPublisherModels:[]},canonicals=nodes.filter(n=>n.tag==='link'&&(n.attrs.rel??'').toLowerCase()==='canonical');let namedPublisher=brand.test(title)
 const samePage=value=>{const href=safeURL(value,url).href;return own?href===HOME:[BOARD,url].includes(href)}
 if(own||canonicals.length){const canonical=one(canonicals,'current publisher canonical');need(samePage(canonical.attrs.href),'native publisher canonical differs');carrier(p,canonical,at,{allowed:[BOARD]})}
 carrier(p,one(nodes.filter(n=>n.tag==='title'&&htmlTitle(d.root,n)),'actual publisher title'),at,{allowed:[BOARD]})
 for(const meta of nodes.filter(n=>n.tag==='meta'&&['og:site_name','og:url','og:title'].includes(n.attrs.property))){if(meta.attrs.property==='og:site_name'){need(meta.attrs.content===COMPANY,'native OG publisher differs');namedPublisher=true}if(meta.attrs.property==='og:url')need(samePage(meta.attrs.content),'native OG publisher URL differs');if(meta.attrs.property==='og:title'){need(norm(meta.attrs.content),'native OG publisher title missing');need(brand.test(meta.attrs.content),'native OG title publisher differs')}carrier(p,meta,at,{allowed:[BOARD]})}
 if(own){const headings=d.nodes(n=>n.tag==='h1');need(headings.length>0&&headings.length<=8,'current own publisher headings missing/excessive');for(const heading of headings)carrier(p,heading,at,{allowed:[BOARD]})}
 let visited=0
 function structured(value,inherited,depth=0){
  need(depth<=32&&++visited<=20000,'finite current publisher structured scope exceeded');if(Array.isArray(value)){value.forEach(v=>structured(v,inherited,depth+1));return}if(!value||typeof value!=='object')return
  const current=Object.hasOwn(value,'@context')?value['@context']:inherited,types=(Array.isArray(value['@type'])?value['@type']:[value['@type']]).map(t=>String(t??'').replace(/^https?:\/\/schema\.org\//,''))
  need(!types.includes('JobPosting'),'additional native JobPosting requires role qualification rather than configured empty proof')
  const identifiesCurrent=value=>{try{if(typeof value!=='string')return false;const current=new URL(value,url),expected=new URL(url);return current.origin===expected.origin&&current.pathname===expected.pathname&&!current.search}catch{return false}},article=types.includes('Article')&&[value.url,value['@id'],typeof value.mainEntityOfPage==='string'?value.mainEntityOfPage:value.mainEntityOfPage?.url,typeof value.mainEntityOfPage==='object'?value.mainEntityOfPage?.['@id']:null].some(identifiesCurrent)
  if(types.some(t=>['AboutPage','WebPage','WebSite','Organization'].includes(t))||article){
   need(typeof current==='string'&&/^https?:\/\/schema\.org\/?$/.test(current),'native publisher structured context differs');publisherFacts(value,at,[BOARD]);p.originalPublisherModels.push(structuredClone(value))
   if(types.some(t=>['Organization','WebSite'].includes(t))){need(value.name===COMPANY,'native structured publisher differs');namedPublisher=true;if(value.url!=null)need(homepage(value.url),'native structured publisher homepage differs')}
   else{if(value.name!=null){need(typeof value.name==='string'&&brand.test(value.name),'native structured own publisher name differs');namedPublisher=true}if(value.url!=null)need(samePage(value.url),'native structured publisher page URL differs')}
   if(value['@id']!=null){need(typeof value['@id']==='string'&&value['@id'].trim()===value['@id'],'native structured publisher identifier malformed');const u=new URL(value['@id'],url),organization=types.some(t=>['Organization','WebSite'].includes(t));need(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&(organization?['contrastsecurity.com','www.contrastsecurity.com'].includes(u.hostname)&&u.pathname==='/':own?['contrastsecurity.com','www.contrastsecurity.com'].includes(u.hostname)&&u.pathname===new URL(HOME).pathname:u.origin===new URL(BOARD).origin&&u.pathname===new URL(BOARD).pathname),'native structured publisher identifier differs')}
  }
  for(const[field,child]of Object.entries(value))if(field!=='@context'&&child&&typeof child==='object')structured(child,current,depth+1)
 }
 for(const script of nodes.filter(n=>n.tag==='script'&&!n.attrs.src&&(n.attrs.type??'').toLowerCase()==='application/ld+json')){carrier(p,script,at,{allowed:[BOARD]});structured(readLiteralModel(script.raw??'').value)}
 need(!own||namedPublisher,'generic own title without actual named publisher proof');return p
}
function authority(html,at){
 const p=publisher(html,HOME,at,{own:true}),declared=p.nodes.filter(n=>n.tag==='a'&&n.attrs.href).flatMap(node=>{try{const url=safeURL(node.attrs.href,HOME);return url.origin===new URL(BOARD).origin&&/^\/[^/]+\/?$/.test(url.pathname)?[{node,url}]:[]}catch{return[]}}),unfiltered=[],filtered=[]
 need(declared.length>0&&declared.length<=16,'current own direct native declarations missing/excessive')
 for(const {node,url} of declared){need(url.pathname===new URL(BOARD).pathname,'current own native account differs');carrier(p,node,at);const original={attributes:structuredClone(node.attrs),text:p.d.text(node)};if(url.search)filtered.push(original);else{need(url.href===BOARD,'current own unfiltered native handoff differs');unfiltered.push(original)}}
 need(unfiltered.length>0,'current own direct unfiltered board missing')
 return{publisher:COMPANY,home:HOME,board:BOARD,originalDeclarations:unfiltered,originalFilteredNavigation:filtered,originalPublisherModels:p.originalPublisherModels,legalEmployer:null}
}
function noAdditionalJobs(model){
 const collections=new Set(['jobs','joblist','joblistings','jobopenings','openpositions','positions','vacancies','jobpostings','jobcount','jobscount','openjobcount']);let visited=0
 function visit(value,path=[],depth=0){need(depth<=32&&++visited<=20000,'finite native original model scope exceeded');if(!value||typeof value!=='object')return;if(Array.isArray(value)){value.forEach((child,i)=>visit(child,[...path,String(i)],depth+1));return}for(const[name,child]of Object.entries(value)){need(!collections.has(key(name))||path.length===1&&path[0]==='jobBoard'&&name==='jobPostings','additional unqualified native job model prevents configured zero');if(child&&typeof child==='object')visit(child,[...path,name],depth+1)}}
 visit(model)
}
function publication(model,at,countries,allowed){
 constraints(scalarFields(model),[],context(at,countries));applications(Object.entries(model).map(([key,value])=>({key,value})),allowed)
 for(const[field,value]of Object.entries(model)){const name=key(field);if(['listed','islisted'].includes(name))need(value===true,'native role not listed');if(name==='isconfidential')need(value===false,'native employer/publication confidentiality differs')}
 if(model.publishedAt!=null){const value=model.publishedAt;need(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(value),'native published date malformed');nativeDate(value.slice(0,10),{required:true});need(Number.isFinite(Date.parse(value))&&Date.parse(value)<=Date.parse(at),'native published date invalid/future')}
}
function publisherFacts(model,at,allowed){
 const retained=Object.fromEntries(Object.entries(model).filter(([name])=>!countryKeys.has(key(name))))
 for(const[field,value]of Object.entries(retained))if(employerKeys.has(key(field))&&value!=null){if(typeof value==='object'&&!Array.isArray(value))typed(value,'Organization');need((typeof value==='string'?value:value.name)===COMPANY,'native nested publisher employer differs')}
 publication(retained,at,[],allowed)
}
function typed(value,type){if(value['@context']!=null)need(typeof value['@context']==='string'&&/^https?:\/\/schema\.org\/?$/.test(value['@context']),'native typed context differs');if(value['@type']!=null){const types=Array.isArray(value['@type'])?value['@type']:[value['@type']];need(types.length>0&&types.every(t=>[type,'https://schema.org/'+type,'http://schema.org/'+type].includes(t)),'native semantic type differs')}}
function foreignCountry(value){
 const object=value&&typeof value==='object'&&!Array.isArray(value);if(object)typed(value,'Country')
 const raw=object?value.name:value,country=nativeCountryName(raw);need(country&&country!=='India','native explicit workplace is India or unresolved')
 if(object)for(const[field,alias]of Object.entries(value))if(['country','countrycode','addresscountry','code','identifier','alternatename'].includes(key(field))&&alias!=null)need(typeof alias==='string'&&nativeCountryName(alias)===country,'native Country name/code contradicts current foreign workplace')
 return country
}
function workplaceFacts(value,country,at,allowed){
 for(const[field,entry]of Object.entries(value)){if(entry==null)continue;const name=key(field);if(countryKeys.has(name))need(foreignCountry(entry)===country,'native same-workplace explicit countries conflict');if(employerKeys.has(name)){if(typeof entry==='object'&&!Array.isArray(entry))typed(entry,'Organization');need((typeof entry==='string'?entry:entry.name)===COMPANY,'native workplace publisher differs')}}
 publication(value,at,[country],allowed)
}
function places(record,at,allowed){
 need(Array.isArray(record.secondaryLocations)&&record.secondaryLocations.length<=64,'native secondary workplaces malformed')
 return[{location:record.location,address:record.address},...record.secondaryLocations].map(place=>{
  need(place&&typeof place==='object'&&!Array.isArray(place)&&typeof place.location==='string'&&norm(place.location)&&!/\b(?:worldwide|anywhere|global|APAC|EMEA)\b/i.test(place.location),'native whole workplace is unresolved')
  const address=place.address?.postalAddress??place.address;need(address&&typeof address==='object'&&!Array.isArray(address),'native typed workplace address absent');typed(place,'Place');typed(address,'PostalAddress');const country=foreignCountry(address.addressCountry);workplaceFacts(place,country,at,allowed);workplaceFacts(address,country,at,allowed);if(place.address?.postalAddress){typed(place.address,'PostalAddress');workplaceFacts(place.address,country,at,allowed)}
  for(const value of[place.location,address.name,address.addressLocality,address.addressRegion,address.streetAddress].filter(v=>v!=null)){need(typeof value==='string','native workplace text malformed');need(writtenPlaceCountries(value).every(c=>c===country||country==='United States'&&c==='Georgia'&&value===address.addressRegion&&value==='Georgia'),'native same-place authored country contradicts typed address')}
  for(const[field,value]of Object.entries(place))if(countryKeys.has(key(field))&&value!=null)need(foreignCountry(value)===country,'native same-workplace explicit countries conflict')
  return{country,location:place.location,originalAddress:structuredClone(place.address),address:structuredClone(address)}
 })
}
function extraFacts(model,at,workplaces,allowed){
 const countries=[...new Set(workplaces.map(p=>p.country))]
 for(const[field,value]of Object.entries(model)){
  if(value==null)continue;const name=key(field)
  if(employerKeys.has(name)){if(value&&typeof value==='object'&&!Array.isArray(value))typed(value,'Organization');const employer=typeof value==='string'?value:value&&typeof value==='object'&&!Array.isArray(value)?value.name:null;need(employer===COMPANY,'native nested employer differs')}
  if(countryKeys.has(name))need(countries.includes(foreignCountry(value)),'native explicit primary country differs')
  if(['applicantlocationrequirements','eligibleregion'].includes(name)){const entries=Array.isArray(value)?value:[value];need(entries.length>0&&entries.length<=32,'native applicant countries malformed');entries.forEach(foreignCountry)}
  if(['joblocation','joblocations','worklocation','worklocations','primarylocation','primarylocations'].includes(name)){
   const entries=Array.isArray(value)?value:[value];need(entries.length>0&&entries.length<=32,'native additional workplaces malformed')
   const written=entries.map(place=>{need(place&&typeof place==='object'&&!Array.isArray(place),'native typed additional workplace malformed');typed(place,'Place');const address=place.address?.postalAddress??place.address??place;typed(address,'PostalAddress');const country=foreignCountry(address.addressCountry??place.country??place.countryCode);workplaceFacts(place,country,at,allowed);workplaceFacts(address,country,at,allowed);for(const text of[place.name,address.name,address.addressLocality,address.addressRegion].filter(v=>v!=null))need(writtenPlaceCountries(text).every(c=>c===country),'native typed workplace country contradicts authored place');return{country,city:address.addressLocality??null}})
   need(written.some(place=>workplaces.some(known=>place.country===known.country&&(!place.city||!known.address.addressLocality||norm(place.city).toLowerCase()===norm(known.address.addressLocality).toLowerCase()))),'native additional typed primary workplace contradicts current role')
  }
 }
 publication(model,at,countries,allowed)
}
function criteria(record,at,workplaces,allowed){
 const countries=[...new Set(workplaces.map(p=>p.country))],html=record.descriptionHtml
 need(html==null||typeof html==='string','native original criteria HTML malformed');need(record.descriptionPlain==null||typeof record.descriptionPlain==='string','native original criteria text malformed')
 const d=readNativeDocument(html??''),root=one(d.nodes(n=>n.tag==='root'),'native criteria root'),nodes=all(root,()=>true),semantic=semanticCriteria(root),properties=[...props(nodes),...semantic.properties],lines=[...authoredLines(root),...semantic.lines,...(record.descriptionPlain??'').split(/\r?\n/).map(norm).filter(Boolean)]
 applications(properties,allowed);constraints(properties,lines,context(at,countries));writtenApplicantScope(authoredLines(root),countries);writtenApplicantScope((record.descriptionPlain??'').split(/\r?\n/),countries)
 for(const line of lines){const label=/^(?:Location|Work Location|Job Location|Workplace)\s*:\s*(.+)$/i.exec(line);if(label)need(!/\b(?:worldwide|anywhere|global|APAC|EMEA)\b/i.test(label[1]),'authored native workplace is unresolved')}
 for(const schema of schemas({d},{types:['JobPosting','WebPage']})){need(typeof schemaContext(schema)==='string'&&/^https?:\/\/schema\.org\/?$/.test(schemaContext(schema)),'native criteria structured context differs');carrier({d:{...d,root}},schemaCarrier(schema),at,{countries,allowed});if(schema.title!=null)need(norm(schema.title)===norm(record.title),'native criteria structured title differs');if(schema.url!=null)need(schema.url===record.jobUrl,'native criteria structured URL differs');const types=Array.isArray(schema['@type'])?schema['@type']:[schema['@type']];if(types.some(type=>['WebPage','https://schema.org/WebPage','http://schema.org/WebPage'].includes(type)))need(schema.url===record.jobUrl||schema['@id']===record.jobUrl,'native criteria WebPage role identity missing');extraFacts(schema,at,workplaces,allowed)}
 return{originalHTML:html??null,originalPlain:record.descriptionPlain??null}
}
function board(html,at){
 const p=publisher(html,BOARD,at),state=currentNativeModel(p.d),model=state.originalModel,organization=model.organization,collection=model.jobBoard
 noAdditionalJobs(model)
 need(model.environment==='production'&&model.maintenanceMode===false&&model.schedulingMaintenanceMode===false&&model.posting===null&&model.routerPrefix==='/','native current board environment/router differs')
 need(organization.__typename==='Organization'&&organization.name===COMPANY&&organization.hostedJobsPageSlug==='contrast-security'&&organization.isDemoOrg===false&&UUID.test(organization.organizationId)&&['https://www.contrastsecurity.com/','https://contrastsecurity.com/'].includes(safeURL(organization.publicWebsite).href),'native exact publisher/account/backlink differs')
 need(organization.customJobsPageUrl==null||safeURL(organization.customJobsPageUrl).href===HOME,'native custom publisher differs')
 need(collection?.__typename==='JobBoard'&&collection.stealthAccess===false&&Array.isArray(collection.jobPostings)&&collection.jobPostings.length>0&&collection.jobPostings.length<=2000,'native complete current listed collection unavailable')
 publisherFacts(model,at,[BOARD]);publisherFacts(organization,at,[BOARD]);publisherFacts(collection,at,[BOARD])
 const selected=one(p.nodes.filter(n=>n.tag==='script'&&n.attrs===state.originalScriptAttributes),'actual original appData carrier');carrier(p,selected,at)
 return{model,rows:collection.jobPostings,organizationBinding:{id:organization.organizationId,name:organization.name,slug:organization.hostedJobsPageSlug,website:'https://www.contrastsecurity.com/'},originalAssignment:state.originalAssignment}
}
function feed(text,currentBoard,at){
 const model=readLiteralModel(text).value;need(model&&typeof model==='object'&&!Array.isArray(model)&&same(Object.keys(model).sort(),['apiVersion','jobs'])&&model.apiVersion==='1'&&Array.isArray(model.jobs)&&model.jobs.length<=2000,'native documented unfiltered public feed shape differs')
 const seen=new Set(),rows=[]
 for(const record of model.jobs){need(record&&typeof record==='object'&&!Array.isArray(record)&&UUID.test(record.id)&&!seen.has(record.id)&&typeof record.title==='string'&&norm(record.title)&&typeof record.isListed==='boolean','native identity/title/listed scope malformed');seen.add(record.id);if(!record.isListed)continue
  const url=BOARD+'/'+record.id,apply=url+'/application';need(record.jobUrl===url&&record.applyUrl===apply,'native account/publicID/application differs');const allowed=[url,apply],workplaces=places(record,at,allowed);extraFacts(record,at,workplaces,allowed);const originalCriteria=criteria(record,at,workplaces,allowed)
  rows.push({id:record.id,title:norm(record.title),url,application:apply,countries:[...new Set(workplaces.map(p=>p.country))],workplaces,originalRecord:structuredClone(record),originalCriteria})
 }
 need(rows.length===currentBoard.rows.length&&new Set(currentBoard.rows.map(r=>r.id)).size===currentBoard.rows.length,'native board/feed membership count differs')
 for(const brief of currentBoard.rows){const row=one(rows.filter(r=>r.id===brief.id),'native exact board/feed identity');need(brief.__typename==='JobPostingBriefsWithIdsAndTeamId'&&norm(brief.title)===row.title&&brief.locationName===row.originalRecord.location&&Array.isArray(brief.secondaryLocations)&&same(brief.secondaryLocations.map(p=>p.locationName),row.originalRecord.secondaryLocations.map(p=>p.location)),'native board/feed title or workplace alternatives differ');for(const field of['workplaceType','employmentType'])if(brief[field]!=null&&row.originalRecord[field]!=null)need(brief[field]===row.originalRecord[field],'native board/feed employment/workplace kind differs');extraFacts(brief,at,row.workplaces,[row.url,row.application])}
 return{model,rows}
}
export async function runCurrentConfiguredBoard(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'original native Responses required');for(const field of['maxJobs','maxPages'])if(options[field]!=null)need(Number.isSafeInteger(options[field])&&options[field]>=0,'finite supported caller cap differs')
 const at=pure(()=>new Date((typeof options.now==='function'?options.now():options.now)??new Date()).toISOString()),io=currentReader([HOME],[HOME,BOARD,FEED].map(url=>new URL(url).origin),options),observations=[];let complete=false
 try{
  if(options.maxJobs!==0&&options.maxPages!==0){for(const phase of['opening','closing']){const authorityBody=await io.read(HOME),currentAuthority=pure(()=>authority(authorityBody.text,at));io.allow(BOARD);const boardBody=await io.read(BOARD),currentBoard=pure(()=>board(boardBody.text,at));io.allow(FEED);const feedBody=await io.read(FEED,{kind:'json'}),currentFeed=pure(()=>feed(feedBody.text,currentBoard,at));observations.push({phase,authority:currentAuthority,board:currentBoard,...currentFeed})}
   need(same(observations[0].board.organizationBinding,observations[1].board.organizationBinding),'native closing publisher/account differs');const membership=value=>value.rows.map(r=>({id:r.id,title:r.title,url:r.url,application:r.application})).sort((a,b)=>a.id.localeCompare(b.id));need(same(membership(observations[0]),membership(observations[1])),'native closing complete role membership differs');complete=true
  }
  const jobs=[],audit={source:SOURCE,observedAt:at,observations,nativeOpeningInventory:observations[0]?.model.jobs??[],nativeClosingInventory:observations[1]?.model.jobs??[],foreignObservations:observations.flatMap(value=>value.rows.map(row=>({...row,phase:value.phase}))),configuredBoardCurrentIndiaJobs:complete?0:null,configuredBoardClosingQualified:complete,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,nativeProgramsExecuted:false,rendererOrUIActivationVerified:false,backendApplicationActivationVerified:false,applicationsSubmitted:false,originalResponses:structuredClone(io.receipts)}
  attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:observations[0]?.rows.length??0,observedVacancyCount:observations[0]?.rows.length??0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});if(options.onAudit)await io.callback(options.onAudit,structuredClone(audit));io.check()
  return attachInventoryEvidence(jobs,{status:complete?'complete-inventory':'coverage-gap',surface:BOARD,firstParty:complete,listingComplete:complete,lifecycleCleanupAllowed:false,pagesFetched:io.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:at,reason:complete?'paired-current-own-direct-declared-native-board-and-documented-unfiltered-public-feed;all-listed-primary-and-secondary-workplaces-explicitly-foreign;configured-typed-India-projection-only;not-company-wide-or-country-facet-zero':'caller-zero-cap-without-native-inventory-proof'})
 }catch(error){io.check();if(nativeUnavailable(error)||error?.nativeContradiction)throw error;return pure(()=>{throw error})}finally{io.close()}
}

// Written applicant eligibility is independent of an office's typed address.
// Reconcile explicit hiring/work-location statements without treating customer
// or business geography as applicant geography, and without inventing a job.
function writtenApplicantScope(blocks,countries){
 const person=/\b(?:applicants?|candidates?|employees?|hires?|you(?:['\u2019](?:re|ll))?)\s+(?:(?:who|that|are|is|must|may|can|will|should|be|also|currently|already|preferably|ideally|only|not|eligible|welcome|permitted|authorized|allowed|able|to)\s+)*(?:based|located|resid(?:e|es|ing)|liv(?:e|es|ing)|work(?:ing)?(?:\s+remotely)?)\s+(?:in|from|within|outside|anywhere|out\s+of)\b/i
 const invitation=/\b(?:welcome|accept|consider|invite|encourage|open\s+to|eligible\s+for)\s+(?:(?:qualified|applications?|applicants?|candidates?|residents?)\s+)*(?:from|in|within|across)\b/i
 const applicantOrigin=/\b(?:applicants?|candidates?|applications?|residents?)\s+(?:in|from|within|outside|across)\b|\b(?:based|located|residing)[ -]+(?:applicants?|candidates?)\b/i
 const eligibility=/\b(?:eligible|eligibility|apply|welcome|accepted|considered|invited|encouraged|open|available)\b/i
 const role=/\b(?:this|the)\s+(?:role|position|job)\s+(?:(?:is|can|may|must|will|be|also|fully|partly|currently|a|an|full[- ]time|part[- ]time|hybrid|remote|onsite|on-site)\s+)*(?:based|located|performed|work(?:ing)?\s+(?:in|from)|remote(?:ly)?\s+(?:in|from)|open\s+to)\b/i
 const standalone=/^(?:[-*]\s*)?(?:work(?:ing)?(?:\s+remotely)?\s+(?:in|from|within|outside)|(?:based|located)\s+(?:in|out\s+of)|remote\s*(?:[:(-]|\bin\b|\bfrom\b)|hybrid\s*(?:[:(-]|\bin\b|\bfrom\b))/i
 const label=/^(?:eligible\s+(?:applicant\s+)?locations?|applicant\s+(?:locations?|eligibility|residence)|work\s+(?:locations?|eligibility)|remote\s+(?:locations?|eligibility)|residence\s+requirements?)(?:\s*:\s*(.*)|\s*)$/i
 const broad=/\b(?:worldwide|anywhere|globally|global|APAC|EMEA|EMEIA|internationally|outside|beyond|elsewhere|overseas|other\s+(?:countries|regions|locations))\b/i
 let labelled=false
 try{
  for(const block of blocks){
   const text=norm(block);if(!text)continue
   const heading=label.exec(text),inline=heading?.[1]
   if(heading&&!inline){labelled=true;continue}
   for(const clause of (inline??text).split(/[.!?;]+/).map(norm).filter(Boolean)){
    // A location attached to the direct object of a support responsibility
    // describes whom the worker supports, not a second applicant subject.
    // Its own explicit current-role eligibility still constrains that person's
    // location; do not borrow a relative clause from a later coordinated person.
    const relativeRoleEligibility=subject=>{
     const attached=clause.slice(subject.index+subject[0].length).split(/\b(?:and|but|while)\s+(?:(?:the|our|these|those)\s+)*(?:applicants?|candidates?|employees?|hires?|you)\b/i)[0]
     return /\b(?:who|that)\s+(?:(?:are|is|also)\s+)*(?:eligible(?:\s+to\s+apply)?|(?:may|can)\s+apply)\s+for\s+(?:this|the)\s+(?:role|position|job)\b/i.test(attached)
    }
    const declarations=[person,invitation,role,standalone,...(eligibility.test(clause)?[applicantOrigin]:[])].flatMap(pattern=>[...clause.matchAll(new RegExp(pattern.source,'ig'))]).filter(subject=>!/\b(?:support|supports|supporting)\s+(?:(?:the|our|these|those)\s+)*$/i.test(clause.slice(0,subject.index))||relativeRoleEligibility(subject))
    const scopes=heading||labelled?[clause]:declarations.map(subject=>{
    // A later responsibility can name a customer's country without changing
    // the applicant's preceding location. Keep coordinated country alternatives.
     const location=clause.slice(subject.index+subject[0].length).split(/\b(?:are|is|who|that|will|would|can|may|must|should|to|with|while|work|works|support|supports|serve|serves|collaborate|collaborates|eligible|welcome|accepted|considered|invited|encouraged)\b/i)[0]
     return /\b(?:applicants?|candidates?)$/i.test(subject[0])?clause.slice(0,subject.index+subject[0].length):subject[0]+location
    })
    for(const scope of scopes){const written=writtenPlaceCountries(scope);need(!broad.test(scope)&&written.every(country=>countries.includes(country)),'native written applicant/work-location eligibility is unresolved against typed workplace countries')}
   }
   labelled=false
  }
 }catch(error){if(error?.nativeContradiction)Object.assign(error,{lifecycleCleanupAllowed:false,sourceScopeComplete:false});throw error}
}
