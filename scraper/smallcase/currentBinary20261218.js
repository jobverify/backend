import {normalizeHomeLoanMetadata} from './currentHomeData20261222.js'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,decodeNativeEntities,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {findExplicitNativeClosure} from '../../scraper-support/utils/sourceAvailability.js'
import {need,one,norm,authoredLines,constraints} from './currentFacts20261120.js'
import {flightDocument,literalFlight,descendants} from './binaryFlight20261218.js'

export const BINARY_BOARD='https://binary.so/case'
const HOME='https://www.smallcase.com/about',PAGE_ID='69442cec584d463163b3a4df',EMPLOYER='CASE Platforms'
const profile=JSON.parse(readFileSync(new URL('./currentBinaryContext20261218.json',import.meta.url),'utf8'))
const sha=value=>createHash('sha256').update(value).digest('hex')
const roleURL=id=>'https://binary.so/'+id
const withoutCounts=value=>{const copy=structuredClone(value);delete copy.counts;return copy}
const keys=(value,expected,label)=>need(value&&typeof value==='object'&&!Array.isArray(value)&&same(Object.keys(value).sort(),[...expected].sort()),'changed '+label+' fields')
// Complete text-only markup/attributes observed in all sixteen descriptions.
// No inline CSS or media references were present. Unknown attributes/classes
// cannot inherit the surrounding text's completeness, including escaped URLs.
const criteriaAttributes=new Map([
 ['root',{}],['p',{}],['strong',{}],['li',{}],['br',{}],['em',{}],
 ['ul',{class:'list-disc leading-6 mt-2'}],['h3',{class:'mt-6 first:mt-0'}],
 ['ol',{class:'list-decimal leading-6 mt-2'}],
])
const description=value=>{
 need(typeof value==='string'&&value.length>0,'native full criteria missing')
 const doc=readNativeDocument(value),nodes=descendants(doc.nodes(n=>n.tag==='root')[0])
 need(!nodes.some(n=>['script','style','iframe','object','embed','template','form'].includes(n.tag)||n.inert||n.inactive||Object.keys(n.attrs).some(k=>/^on/i.test(k))),'unqualified hidden/active native criteria')
 need(nodes.every(n=>criteriaAttributes.has(n.tag)&&!n.nativeTagUnqualified
  &&same(n.attrs,criteriaAttributes.get(n.tag))),
 'unreviewed native criteria media/attachment, CSS or markup')
 const text=extractActiveDescription(value)
 need(text&&text.length>=250,'native full criteria incomplete')
 return{text,lines:authoredLines(doc.nodes(n=>n.tag==='root')[0])}
}

// Exact declarations for this observed release. The two owning business
// programs are read and hashed; unobserved layout responses confer no company
// inventory, client equivalence, or application activation claim.
function context(doc,kind){
 const nodes=descendants(doc.nodes(n=>n.tag==='root')[0])
 need(!nodes.some(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']??'')||Object.keys(n.attrs).some(k=>/^on/i.test(k))||['src','href','action','formaction'].some(k=>/^\s*(?:javascript|vbscript):/i.test(n.attrs[k]??''))),'unreviewed active native declaration')
 const scripts=[],scriptNodes=nodes.filter(n=>n.tag==='script')
 for(const n of scriptNodes){
  if((n.raw??'').includes('self.__next_f')){need(kind!=='home'&&same(n.attrs,{})&&!n.inert&&!n.inactive,'inactive/changed Flight declaration');literalFlight(n.raw);continue}
  const model=n.attrs.type==='application/ld+json'?readLiteralModel(n.raw).value:null
  scripts.push({attrs:n.attrs,...(model?.['@type']==='JobPosting'?{roleSchema:true}:{sha256:sha(n.raw??'')})})
 }
 const frames=nodes.filter(n=>['iframe','object','embed','form'].includes(n.tag)).map(n=>({tag:n.tag,attrs:n.attrs}))
 if(!profile[kind].some(p=>same(p,{scripts,frames}))){
  if(kind==='home'){
   const data=one(scriptNodes.filter(n=>n.attrs.id==='__NEXT_DATA__'),'current About literal-data declaration')
   need(same(data.attrs,{id:'__NEXT_DATA__',type:'application/json'})&&!data.inert&&!data.inactive,'current About literal data is inactive or changed')
   scripts[scriptNodes.indexOf(data)]={attrs:data.attrs,homeLoanMetadataSHA256:normalizeHomeLoanMetadata(data.raw)}
  }
  need(profile[kind].some(p=>same(p,{scripts,frames})),'unreviewed native script/frame declaration cohort')
 }
 return nodes
}
function head(doc,title,url){
 need(norm(decodeNativeEntities(one(doc.nodes(n=>n.tag==='title'),'native title').raw))===norm(title),'native title changed')
 need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'native canonical').attrs.href===url,'native canonical changed')
 const og=doc.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:url')
 need(og.length===1&&og[0].attrs.content===url,'native OG URL changed')
}
function authority(html){
 const original=readNativeDocument(html);head(original,'About | smallcase',HOME);context(original,'home')
 const doc=readVisibleNativeDocument(html,{strict:true})
 const heading=one(doc.nodes(n=>n.tag==='h1'),'current own heading')
 need(doc.text(heading)==='Changing How India invests','current own heading changed')
 const anchors=doc.nodes(n=>n.tag==='a'&&/careers/i.test(doc.text(n)+' '+(n.attrs['aria-label']??'')))
 need(anchors.length===1&&anchors[0].attrs.href===BINARY_BOARD&&doc.text(anchors[0])==='Careers','current exact own careers declaration changed')
 const anchor=anchors[0],root=doc.nodes(n=>n.tag==='root')[0]
 const paths=(n,path=[])=>[...(n===anchor?[[...path,n]]:[]),...n.children.filter(c=>typeof c!=='string').flatMap(c=>paths(c,[...path,n]))]
 need(one(paths(root),'own declaration path').every(n=>!n.inert&&!n.inactive&&!Object.hasOwn(n.attrs,'hidden')&&!Object.hasOwn(n.attrs,'disabled')&&n.attrs['aria-disabled']!=='true'),'own careers declaration hidden/disabled')
 return{board:BINARY_BOARD,publisher:'smallcase',declaration:{text:doc.text(anchor),attrs:anchor.attrs}}
}
function owner(f,module,name,rendered){
 const element=one(f.elements.filter(e=>f.imports.get(e[1].slice(2))?.[0]===module),'root-reachable native component '+module)
 if(rendered)need(rendered===element,'native component is not on actual rendered children chain: '+module)
 const binding=f.imports.get(element[1].slice(2))
 need(f.resolve(binding[2])===name&&Array.isArray(binding[1]),'native component export changed')
 const paths=f.resolve(binding[1])
 need(paths.includes(new URL(profile.programs[0].url).pathname),'owning native program not connected')
 return element[3]
}
function board(html){
 const f=flightDocument(html);head(f.doc,'CASE Platforms | Open Roles',BINARY_BOARD);context(f.doc,'board')
 const props=f.resolve(owner(f,92113,'CareersPageClient'))
 keys(props,['handle','isTokenExist','initialData'],'careers component')
 need(props.handle==='case'&&props.isTokenExist===false,'native board handle/session changed')
 const data=props.initialData
 keys(data,['pageName','pageLogo','description','metaImage','forms'],'native board')
 need(data.pageName===EMPLOYER&&typeof data.description==='string'&&extractActiveDescription(data.description)?.startsWith('CASE Platforms (formerly smallcase) is building the compounding layer'),'declared employer alias changed')
 need(typeof data.pageLogo==='string'&&data.pageLogo.startsWith('https://media.apply.so/pages/'+PAGE_ID+'/'),'native page identity changed')
 need(Array.isArray(data.forms)&&data.forms.length>0&&data.forms.length<=90,'native original form collection empty/unknown/excessive')
 const ids=new Set()
 for(const row of data.forms){
  keys(row,['identifier','title','createdTime','locations','includedWidgets',...(Object.hasOwn(row,'counts')?['counts']:[])],'native summary')
  need(typeof row.identifier==='string'&&/^[A-Za-z0-9]{7}$/.test(row.identifier)&&!ids.has(row.identifier),'invalid/duplicate native form identity');ids.add(row.identifier)
  need(typeof row.title==='string'&&norm(row.title)&&Array.isArray(row.locations)&&row.locations.length>0&&row.locations.every(v=>typeof v==='string'&&v.length>0),'native summary title/location malformed')
  need(Array.isArray(row.includedWidgets)&&row.includedWidgets.includes('LOCATION'),'native location renderer not included')
 }
 for(const p of profile.programs)need(f.doc.nodes(n=>n.tag==='script'&&n.attrs.src===new URL(p.url).pathname).length===1,'reviewed business program not declared')
 return data
}
function role(html,row,boardData,at){
 const f=flightDocument(html),url=roleURL(row.identifier);head(f.doc,row.title,url);context(f.doc,'role')
 const boundary=owner(f,660678,'HydrationBoundary')
 keys(boundary,['state','children'],'native hydration boundary')
 const state=f.resolve(boundary.state),provider=owner(f,854235,'FormFillPageProvider',f.renderElement(boundary.children))
 keys(provider,['formId','isTokenExist','children'],'form provider')
 need(provider.formId===row.identifier&&provider.isTokenExist===false,'native form provider identity/session changed')
 const suspense=f.renderElement(provider.children)
 need(f.resolve(suspense[1])==='$Sreact.suspense','native rendered role suspense wrapper changed')
 keys(suspense[3],['fallback','children'],'native rendered role suspense')
 keys(owner(f,236281,'default',f.renderElement(suspense[3].children)),[],'native rendered role component')
 keys(state,['mutations','queries'],'native query cache')
 need(Array.isArray(state.mutations)&&state.mutations.length===0&&Array.isArray(state.queries)&&state.queries.length===1,'native hydration query ambiguous')
 const query=state.queries[0]
 need(same(query.queryKey,['getFormFillingDetails',row.identifier])&&query.queryHash===JSON.stringify(query.queryKey)&&query.state.status==='success'&&query.state.error===null,'native full-role query changed/failed')
 const data=query.state.data
 keys(data,['id','name','description','status','formCloseMessage','formSuccessMessage','includedWidgets','createdTimestamp','publishedTimestamp','lastUpdatedTimestamp','isCreator','inputFields','multipleSubmissions','emailVerificationRequired','pageHandle','pageId','linkedinEnabled','linkedinExcludedReason','metaImage','closingDate','counts','unarchivedReplyNotif','showOnPublicPage','logo','templateId','templateColor','locations','publisherCountry'],'native full-role model')
 need(data.id===row.identifier&&data.name===row.title&&data.pageHandle==='case'&&data.pageId===PAGE_ID&&data.isCreator===false&&data.showOnPublicPage===true&&data.status==='PUBLISHED','native role identity/owner/publication changed')
 need(same(data.locations,row.locations)&&same(data.includedWidgets,row.includedWidgets)&&data.createdTimestamp===row.createdTime,'native role listing fields disagree')
 need(data.templateId===2&&['blue','gray'].includes(data.templateColor)&&Array.isArray(data.inputFields)&&data.inputFields.length>0,'unreviewed native role renderer')
 const content=description(data.description)
 need(!findExplicitNativeClosure([...content.lines,...authoredLines(f.doc.nodes(n=>n.tag==='root')[0])]),'native role explicitly closed')
 const posted=nativeDate(data.publishedTimestamp,{required:true}),closing=nativeDate(data.closingDate==='$undefined'?null:data.closingDate)
 need(Date.parse(posted.iso)<=Date.parse(at)&&(!closing.iso||Date.parse(closing.iso)>=Date.parse(at)),'native publication future or expired')
 constraints([],content.lines,{employer:EMPLOYER,observedAt:at,countryAlternatives:['India']})
 // Streamed JobPosting metadata is retained and checked for contradictions.
 // Its publisherCountry-derived country (including a fake locality "Hybrid")
 // is not promoted to explicit native workplace country evidence.
 const schemas=f.nodes.filter(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(JSON.stringify(readLiteralModel(n.raw).value))).filter(m=>m?.['@type']==='JobPosting')
 const schema=one(schemas,'streamed native role schema')
 keys(schema,['@context','@type','title','description','datePosted','hiringOrganization','identifier','jobLocation','directApply','url',...(schema.validThrough!=null?['validThrough']:[])],'native role schema')
 need(schema['@context']==='https://schema.org'&&schema.title===data.name&&schema.description===data.description&&schema.url===url&&schema.datePosted===data.publishedTimestamp&&schema.identifier?.value===data.id&&schema.identifier?.name===EMPLOYER&&schema.identifier?.['@type']==='PropertyValue','native streamed role schema contradicts model')
 need(same(schema.hiringOrganization,{'@type':'Organization',name:EMPLOYER,url:BINARY_BOARD,logo:boardData.pageLogo}),'native streamed employer contradicts board')
 need(Array.isArray(schema.jobLocation)&&schema.jobLocation.length===data.locations.length&&schema.jobLocation.every((place,i)=>place['@type']==='Place'&&place.address?.['@type']==='PostalAddress'&&place.address.addressLocality===data.locations[i]&&place.address.addressCountry==='IN'),'native streamed location contradicts model')
 need((schema.validThrough??null)===(data.closingDate==='$undefined'?null:data.closingDate),'native streamed closing date contradicts model')
 const pool=norm(data.name)==='Join Our Talent Community'
 if(pool)need(/talent community/i.test(content.text),'native prospect classification changed')
 else need(data.locations.includes('Bengaluru')&&data.locations.every(v=>['Bengaluru','Hybrid','Onsite'].includes(v)),'native workplace not qualified for reviewed Bengaluru scope')
 return{data,schema,content,posted,closing,pool}
}

export async function runCurrentBinary(options,io,firstHome,at){
 io.setLimit(options.maxRequests??200)
 const openingAuthority=authority(firstHome.text);io.allow(BINARY_BOARD)
 const opening=board((await io.read(BINARY_BOARD)).text)
 async function programs(){for(const p of profile.programs){io.allow(p.url);const response=await io.read(p.url,{kind:'javascript'});need(response.sha256===p.sha256,'reviewed native business program changed');io.check()}}
 await programs()
 const first=[],last=[],held=[]
 async function details(target,phase){for(const row of opening.forms){
  const url=roleURL(row.identifier);io.allow(url);const response=await io.read(url)
  try{target.push({id:row.identifier,value:role(response.text,row,opening,at)})}catch(error){io.check();held.push({id:row.identifier,phase,reason:error.message});target.push({id:row.identifier,value:null})}
  io.check()
 }}
 await details(first,'opening');await details(last,'closing');await programs()
 const closing=board((await io.read(BINARY_BOARD)).text),closingAuthority=authority((await io.read(HOME)).text)
 need(same(openingAuthority,closingAuthority)&&same({...opening,forms:opening.forms.map(withoutCounts)},{...closing,forms:closing.forms.map(withoutCounts)}),'closing complete observed board/authority changed')
 const jobs=[],prospects=[]
 for(const [i,row] of opening.forms.entries()){
  const a=first[i].value,b=last[i].value
  if(!a||!b)continue
  if(!same(withoutCounts(a.data),withoutCounts(b.data))||!same(a.schema,b.schema)){held.push({id:row.identifier,reason:'closing native identity, criteria or metadata changed'});continue}
  if(a.pool){prospects.push({id:row.identifier,reason:'explicit talent community, not a vacancy'});continue}
  if(jobs.length>=(options.maxJobs??100)){held.push({id:row.identifier,reason:'caller result cap'});continue}
  const data=a.data,url=roleURL(data.id)
  jobs.push({source:'smallcase',company:'smallcase',sourceNativePublisher:EMPLOYER,nativeEmployer:EMPLOYER,nativeLegalEmployer:null,sourceLegalEmployerUnverified:true,jobId:data.id,title:data.name,sourceUrl:url,applyUrl:url,link:url,location:data.locations.join(' / '),city:'Bengaluru',country:'India',sourceNativeCountry:null,sourceCountryInferredFromCity:true,
   sourceCountryEvidence:{kind:'reviewed-native-workplace-geography',publisherCountryExplicit:false,rawLocations:data.locations,geography:{city:'Bengaluru',country:'India'},publisherCountryIsNotWorkplaceCountry:true,streamedSchemaCountryNotUsed:true},
   jobDescription:a.content.text,sourceDescription:data.description,sourceRawDescriptionHtml:data.description,sourceDetailComplete:true,sourceFullDescriptionPresent:true,sourceDescriptionInspected:true,nativeRoleClosingReconciled:true,sourceNativeRecord:row,sourceNativeOpeningRole:data,sourceNativeClosingRole:b.data,sourceNativeStreamedSchema:a.schema,
   postingDate:a.posted.iso,closingDate:a.closing.iso,sourcePostingDateIsExact:a.posted.exact,sourceClosingDateIsExact:a.closing.exact,sourceNativeDates:{datePostedRaw:data.publishedTimestamp,validThroughRaw:data.closingDate==='$undefined'?null:data.closingDate,createdTimestampIsNotPostingDate:data.createdTimestamp},
   sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,applicationValidationQualified:false,applicationSubmissionPerformed:false})
 }
 const observedVacancyCount=opening.forms.filter(r=>norm(r.title)!=='Join Our Talent Community').length
 const audit={source:'smallcase',observedAt:at,observedRecordCount:opening.forms.length,observedVacancyCount,nativeOpeningBoard:opening,nativeClosingBoard:closing,nativeOpeningRoles:first,nativeClosingRoles:last,heldRoles:held,prospects,employerAuthority:openingAuthority,programs:profile.programs,closingObservedInventoryMatch:true,sourceScopeComplete:false,sourceListingComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,nativeProgramsExecuted:false,applicationSubmissionPerformed:false,clientRefetchEffectsExecuted:false,remainingCondition:'Current declared server data only; company-wide inventory, client refetch effects, legal employer and application activation remain unqualified.',originalResponses:structuredClone(io.receipts)}
 attachSourceObservationEvidence(jobs,{...audit,recordKind:'mixed'})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachInventoryEvidence(jobs,{status:'coverage-gap',surface:BINARY_BOARD,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:at,reason:audit.remainingCondition})
 if(options.onAudit)await io.callback(options.onAudit,structuredClone(audit))
 io.check();return jobs
}
