import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
import {parse} from 'acorn'
import {readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261219.js'

const profile=JSON.parse(readFileSync(new URL('./reviewedNative20261219.json',import.meta.url)))
const clone=value=>structuredClone(value)
const compact=value=>String(value??'').replace(/\s+/g,' ').trim()
const keys=(object,expected)=>object&&typeof object==='object'&&!Array.isArray(object)&&same(Object.keys(object).sort(),[...expected].sort())
const only=(items,label)=>{need(items.length===1,'missing or ambiguous '+label);return items[0]}
const json=text=>{const parsed=readLiteralModel(text);need(parsed.validJSON,'strict original JSON required');return clone(parsed.value)}
const allNodes=node=>[node,...node.children.filter(child=>typeof child!=='string').flatMap(allNodes)]
const document=html=>readNativeDocument(html,{sourceRanges:true})
const firstPartyAnchor=(doc,url,label)=>doc.nodes(node=>node.tag==='a'&&node.attrs.href===url&&doc.text(node)===label
 &&!Object.keys(node.attrs).some(name=>/^on/i.test(name)))
const keyOf=node=>node.type==='Property'&&!node.computed&&node.kind==='init'?node.key.name??node.key.value:null
const literal=node=>{
 if(node.type==='Literal')return node.value
 if(node.type==='ArrayExpression')return node.elements.map(literal)
 need(node.type==='ObjectExpression','nonliteral public request configuration')
 const seen=new Set(),entries=[]
 for(const item of node.properties){const key=keyOf(item);need(typeof key==='string'&&!seen.has(key),'duplicate/dynamic public configuration key');seen.add(key);entries.push([key,literal(item.value)])}
 return Object.fromEntries(entries)
}
const properties=node=>{
 need(node?.type==='ObjectExpression','public configuration object required')
 const result=new Map()
 for(const property of node.properties){const key=keyOf(property);need(typeof key==='string'&&!result.has(key),'duplicate/dynamic public configuration key');result.set(key,property.value)}
 return result
}
const publicConfiguration=doc=>{
 const scripts=doc.nodes(node=>node.tag==='script'&&!node.attrs.src&&node.raw?.includes('window.__NUXT__.config'))
 const carrier=only(scripts,'public Nuxt configuration carrier')
 const ast=parse(carrier.raw,{ecmaVersion:'latest',sourceType:'script'})
 need(ast.body.length===2,'unreviewed Nuxt configuration statements')
 const assignment=ast.body[1].expression,left=assignment?.left
 need(ast.body[1].type==='ExpressionStatement'&&assignment.type==='AssignmentExpression'&&assignment.operator==='='
  &&left.type==='MemberExpression'&&!left.computed&&left.property.name==='config'
  &&left.object.type==='MemberExpression'&&!left.object.computed&&left.object.property.name==='__NUXT__'
  &&left.object.object.type==='Identifier'&&left.object.object.name==='window','public configuration assignment changed')
 const object=properties(assignment.right),publicProperties=properties(object.get('public'))
 const selected=Object.fromEntries(Object.keys(profile.publicRequestConfiguration.public).map(key=>{need(publicProperties.has(key),'missing public configuration '+key);return[key,literal(publicProperties.get(key))]}))
 const app=literal(object.get('app'))
 need(same(selected,profile.publicRequestConfiguration.public)&&same(app,profile.publicRequestConfiguration.app),'public request configuration or current build changed')
 return{public:selected,app}
}
const validateCorporate=html=>{
 const doc=document(html)
 need(doc.nodes(node=>node.tag==='title'&&node.sourceNamespace==='html').some(node=>compact(node.raw)==='Discover who we are | Iron Mountain United States')
  &&doc.nodes(node=>node.tag==='h1').some(node=>doc.text(node)==='Who we are')
  &&firstPartyAnchor(doc,profile.boardURL,'Careers').length>=1,'current corporate careers handoff changed')
 return{title:'Discover who we are | Iron Mountain United States',heading:'Who we are',declaredCareersURL:profile.boardURL,
  scope:'Selected public handoff facts only; complete browser context and raw-carrier equivalence unqualified.'}
}
const validateShell=(html,home=false)=>{
 const doc=document(html),configuration=publicConfiguration(doc)
 const title=only(doc.nodes(node=>node.tag==='title'&&node.sourceNamespace==='html'),'native document title')
 need(compact(title.raw)===(home?'Home | Iron Mountain':'Job | Iron Mountain'),'current native shell title changed')
 const module=only(doc.nodes(node=>node.tag==='script'&&node.attrs.type==='module'),'native entry module declaration')
 need(new URL(module.attrs.src,profile.boardURL).href===profile.wholeCriticalClients[0].url,'native entry module declaration changed')
 if(home)need(doc.nodes(node=>node.tag==='a'&&node.attrs.href==='/jobs/').length>=1,'public jobs route declaration missing')
 return{configuration,entryURL:profile.wholeCriticalClients[0].url,title:compact(title.raw),scope:'Public request declaration only; not rendered/browser equivalence.'}
}
const readListing=page=>{
 need(keys(page,['featured_jobs','filters','jobs','meta','pagination'])&&Array.isArray(page.featured_jobs)&&page.featured_jobs.length===0
  &&Array.isArray(page.jobs)&&page.jobs.length<=15,'unreviewed original listing envelope')
 const p=page.pagination
 need(keys(p,['has_more_pages','offset','page','page_size','total','total_pages'])&&p.offset===0&&p.page===1&&p.page_size===15
  &&Number.isSafeInteger(p.total)&&p.total>=page.jobs.length&&p.total<=100000&&p.total_pages===Math.ceil(p.total/15)
  &&p.has_more_pages===(p.total>page.jobs.length)&&page.jobs.length===Math.min(15,p.total),'listing pagination contract changed')
 need(page.meta?.source==='solr'&&Array.isArray(page.meta.filters),'native listing provider/filter contract changed')
 const identities=new Set()
 for(const row of page.jobs){need(row&&typeof row==='object'&&!Array.isArray(row)&&/^[A-F0-9]{32}$/.test(row.guid??'')&&!identities.has(row.guid),'missing/duplicate native listing identity');identities.add(row.guid)}
 return page
}
const roleURLs=row=>{
 need(row.country_exact==='India'&&row.country_short_exact==='IND'&&row.company_exact==='Iron Mountain'
  &&/^[A-Za-z ]+, IND$/.test(row.location_exact??'')&&/^[a-z0-9-]+$/.test(row.title_slug??''),'unqualified native role route/country')
 const place=row.location_exact.toLowerCase().match(/[a-z0-9]+/g).join('-')
 return{view:`${profile.boardURL}${place}/${row.title_slug}/${row.guid}/job/`,detail:`${profile.detailOrigin}${profile.detailPathPrefix}${row.guid}.json`}
}
const validateDetail=(detail,row)=>{
 need(profile.nativeFullDetailFieldSets.some(fields=>keys(detail,fields)),'unknown complete native detail field set')
 for(const key of ['guid','reqid','title_exact','title_slug','company_exact','country_exact','country_short_exact','city_exact','location_exact','description','other','buid','is_posted'])
  need(same(detail[key],row[key]),'listing/detail conflict: '+key)
 need(detail.id===`seo.joblisting.${row.guid}`&&detail.company==='Iron Mountain'&&detail.company_exact==='Iron Mountain'
  &&[17168,17169,17170].includes(detail.buid)&&['http://ironmountain.jobs/',profile.boardURL].includes(detail.company_canonical_microsite)
  &&detail.company_canonical_microsite_exact===detail.company_canonical_microsite
  &&detail.country==='India'&&detail.country_exact==='India'&&detail.country_short==='IND'&&detail.country_short_exact==='IND'
  &&detail.title===detail.title_exact&&typeof detail.title==='string'&&detail.title.length>0&&detail.title.length<=500
  &&detail.city===detail.city_exact&&/^[A-Za-z ]+$/.test(detail.city)&&detail.location===`${detail.city}, IND`&&detail.location_exact===detail.location
  &&detail.city_slug===detail.city.toLowerCase().split(' ').join('-')&&same(detail.all_locations,[])&&detail.other==='{}'
  &&/^J\d+$/.test(detail.reqid)&&!Object.hasOwn(detail,'deleted_at'),'native employer/identity/worksite/expiry conflict')
 need(typeof detail.html_description==='string'&&detail.html_description.length<=100000&&!/<!--|<!\[|<\?|<!doctype/i.test(detail.html_description),'unknown native criteria carrier')
 const doc=document(detail.html_description),nodes=allNodes(only(doc.nodes(node=>node.tag==='root'),'criteria root'))
 const tags=new Set(['root','p','ul','li','strong'])
 need(nodes.every(node=>tags.has(node.tag)&&!node.inert&&Object.keys(node.attrs).length===0),'unknown native criteria markup/visibility/activation')
 const text=extractActiveDescription(detail.html_description)
 need(text?.length>=200&&/responsibilit|qualificat|requirement|experience|skill/i.test(text),'substantive available native criteria required')
 const conflict=nativeCriteriaConflict(text);need(!conflict,'native criteria '+conflict)
 need(text.includes(detail.reqid)&&text.includes('IND | '+detail.city+' |'),'native criteria assigned office or requisition changed')
 return{text,nativeDetail:clone(detail)}
}

export async function runCurrentIronMountain(context){
 const {options,caller}=context
 need(!options.fetchPage&&!options.fetchText&&!options.fetchBrowserText&&!options.fetchProtocolTolerantText&&!options.probeUrl&&!options.fetchJson,'response receipts or full Response transport required; mixed/text-only hooks unsupported')
 need(options.fetchImpl===undefined||typeof options.fetchImpl==='function','full Response transport required')
 need(options.maxJobs==null||options.maxJobs===Infinity||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid maxJobs')
 need(options.onAudit===undefined||typeof options.onAudit==='function','invalid audit observer')
 need(options.onRecords===undefined||typeof options.onRecords==='function','invalid record observer')
 const allowed=new Set([profile.corporateURL,profile.boardURL,profile.jobsURL,profile.globalListingURL,profile.indiaFilterURL,profile.indiaPageURL,profile.indiaListingURL,...profile.wholeCriticalClients.map(item=>item.url)])
 const reader=createCurrentReader(context,allowed)
 const audit={source:'ironmountainindia',startedAt:new Date().toISOString(),recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,
  sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,formalLegalEmployer:null,
  sourceBrowserPublicationComplete:false,sourceRenderedCriteriaComplete:false,sourceApplicationQualificationComplete:false,
  sourceEvidenceScope:'native-role-criteria-as-data-only',limits:clone(reader.limits),rawPages:reader.receipts,observations:[],issues:[]}
 let success=false
 const attachFailure=error=>{if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true})}
 try{
  reader.check();let observedAt
  try{observedAt=typeof options.now==='function'?options.now():options.now??new Date().toISOString()}finally{reader.check()}
  need(typeof observedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(observedAt)&&new Date(observedAt).toISOString()===observedAt,'invalid observation clock')
  audit.verifiedAt=observedAt
  const cohort=async(selected)=>{
   reader.check();const result={}
   result.corporate=validateCorporate((await reader.read(profile.corporateURL,'corporate')).text);reader.check()
   result.board=validateShell((await reader.read(profile.boardURL,'html')).text,true);reader.check()
   result.jobs=validateShell((await reader.read(profile.jobsURL,'html')).text);reader.check()
   for(const pin of profile.wholeCriticalClients){const page=await reader.read(pin.url,'program');need(page.receipt.bytes===pin.bytes&&page.receipt.sha256===pin.sha256,'whole current client programme changed');reader.check()}
   result.global=readListing(json((await reader.read(profile.globalListingURL,'json',{api:true})).text));reader.check()
   need(result.global.meta.canonical==='/jobs/','global public route changed')
   const facet=only(result.global.filters.country.filter(item=>item.display==='India'),'literal India facet')
   need(keys(facet,['display','link','value'])&&facet.link==='/locations/ind/jobs'&&Number.isSafeInteger(facet.value)&&facet.value>=0,'unreviewed India facet')
   result.indiaFacet=clone(facet)
   await reader.read(profile.indiaFilterURL,'redirect',{redirectTo:profile.indiaPageURL})
   result.indiaShell=validateShell((await reader.read(profile.indiaPageURL,'html')).text);reader.check()
   const indiaPage=await reader.read(profile.indiaListingURL,'json',{api:true})
   result.india=readListing(json(indiaPage.text));result.indiaBodySHA256=indiaPage.receipt.sha256;reader.check()
   need(result.india.meta.canonical==='/locations/ind/jobs/'&&same(result.india.meta.filters,[{display:'IND',key:'locations',link:'/jobs',name:'locations'}])
    &&result.india.pagination.total===facet.value,'native India route/facet conflict')
   const detailLimit=Math.min(reader.limits.maxDetails,options.maxJobs??Infinity,Math.floor((Math.floor(reader.limits.maxRequests/2)-12)/2))
   const entries=selected??result.india.jobs.slice(0,detailLimit)
   result.details=[]
   for(const row of entries){
    reader.check();let urls
    try{urls=roleURLs(row)}catch(error){result.details.push({guid:row.guid,issue:error.message});continue}
    allowed.add(urls.view);allowed.add(urls.detail)
    const shell=validateShell((await reader.read(urls.view,'html')).text);reader.check()
    const dto=await reader.read(urls.detail,'detail'),model=json(dto.text);reader.check()
    result.details.push({guid:row.guid,urls,shell,bodySHA256:dto.receipt.sha256,nativeDetail:model})
   }
   result.selected=entries;reader.check();return result
  }
  const opening=await cohort()
  audit.opening=opening
  audit.observedRecordCount=opening.india.jobs.length;audit.observedVacancyCount=opening.india.jobs.length
  audit.observations=opening.india.jobs.map(row=>({id:row.guid,sourceNativeListingRecord:clone(row),qualified:false,reason:'detail-budget-hold'}))
  reader.beginClosing();const closing=await cohort(opening.selected);audit.closing=closing
  need(same(opening.global,closing.global)&&same(opening.india,closing.india)&&opening.indiaBodySHA256===closing.indiaBodySHA256
   &&same(opening.indiaFacet,closing.indiaFacet),'opening/closing full native listings changed')
  need(same(opening.details,closing.details),'opening/closing complete selected detail data changed')
  const jobs=[]
  for(const item of opening.details){
   reader.check();const observation=audit.observations.find(row=>row.id===item.guid)
   if(item.nativeDetail)observation.sourceNativeDetail=clone(item.nativeDetail)
   if(item.issue){observation.reason=item.issue;continue}
   const row=opening.india.jobs.find(value=>value.guid===item.guid)
   let detail
   try{detail=validateDetail(item.nativeDetail,row)}catch(error){reader.check();observation.reason=error.message;audit.issues.push({id:item.guid,reason:error.message});continue}
   reader.check();observation.qualified=true;observation.reason='complete-native-role-criteria-as-data'
   const native=detail.nativeDetail
   jobs.push({source:'ironmountainindia',company:'Iron Mountain India',title:native.title,jobId:native.guid,requisitionId:native.reqid,
    country:'India',city:native.city,state:null,location:`${native.city}, India`,department:native.job_category||null,employmentType:native.job_type||null,
    sourceUrl:item.urls.view,applyUrl:item.urls.view,link:item.urls.view,companyDomain:'ironmountain.com',companyCareerPage:profile.boardURL,atsPlatform:'nlx',
    jobDescription:native.html_description,jobDescriptionHtml:native.html_description,sourceDescription:native.html_description,
    experienceRequired:null,minimumQualification:null,preferredQualification:null,requiredSkills:[],postingDate:null,closingDate:null,
    sourceNativeDates:{dateNew:native.date_new,dateAdded:native.date_added,dateUpdated:native.date_updated,publicationDateQualified:false},
    sourceNativeStatusEvidence:{nlxIsPosted:native.is_posted,nativeDeletedAtPresent:false,workdayPosted:null,workdayCanApply:null},
    sourceNativeEmployerEvidence:{nativeCompany:native.company,nativeBuid:native.buid,formalLegalEmployer:null},
    sourceNativeListingRecord:clone(row),sourceNativeDetail:native,scrapedAt:observedAt,sourceDetailComplete:true,sourceNativeTextComplete:true,
    sourceEvidenceScope:'native-role-criteria-as-data-only',sourceBrowserPublicationComplete:false,sourceRenderedCriteriaComplete:false,
    sourceApplicationQualificationComplete:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false})
  }
  reader.check();audit.qualifiedRecordCount=jobs.length;audit.heldRecordCount=audit.observations.length-jobs.length
  audit.complete=true;audit.completedAt=new Date().toISOString();reader.check()
  if(options.onAudit)await reader.wait(()=>options.onAudit(clone(audit)))
  if(options.onRecords)await reader.wait(()=>options.onRecords(clone(audit.observations)))
  reader.check()
  const result=attachSourceObservationEvidence(jobs,audit)
  Object.defineProperty(result,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(result,{status:'coverage-gap',surface:profile.indiaPageURL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
   pagesFetched:2,reportedTotal:null,indiaFacetCount:null,verifiedAt:observedAt,reason:'Bounded native criteria-as-data; full company/browser/application/publication-date scope remains unqualified.'})
  reader.check();success=true;return result
 }catch(error){caller?.throwIfAborted();attachFailure(error);throw error}
 finally{reader.close(success)}
}

// Evaluate the full scope of an authored restriction. An unrelated India
// mention in another clause is not permission; an India option in this list is.
function nativeCriteriaConflict(value){
 const text=value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
  .replace(/(?<![\p{L}\p{N}])(?:[a-z]\s*\.){2,3}(?![\p{L}\p{N}.])/gu,word=>word.replace(/[.\s]/g,''))
 for(const clause of text.split(/[.!?;]+/).map(part=>part.trim()).filter(Boolean)){
  const closed=nativeClosureConflict(clause);if(closed)return closed
  if(/\b(?:this|the) (?:position|role|job|vacancy) (?:is|will be) (?:not available|unavailable|not open) in india\b/.test(clause))return 'worksite-country-conflict'
  const worksite=clause.match(/\b(?:this|the) (?:position|role|job|vacancy) (?:is|will be) (?:based|located) (?:only|solely|exclusively) in (.+)$/)
  if(worksite&&!restrictionAllowsIndia(worksite[1]))return 'worksite-country-conflict-or-unqualified-restriction'
  if(/\bapplications from (?:residents of )?india (?:are|will be) (?:not accepted|not permitted|excluded)\b/.test(clause)
   ||/\b(?:applicants|candidates|residents)(?: (?:currently )?(?:residing|living|based|resident))? (?:in|from|of) india (?:are|will be|remain) (?:not (?:eligible|accepted|permitted)|excluded|ineligible)\b/.test(clause))return 'eligibility-country-conflict'
  const residence=clause.match(/\b(?:applicants|candidates|you) (?:must|are required to) (?:currently )?(?:reside|live|be resident|be based) (?:only )?in (.+)$/)
  if(residence&&!restrictionAllowsIndia(residence[1]))return 'eligibility-country-conflict-or-unqualified-restriction'
 }
 return null
}
function restrictionAllowsIndia(value){
 // Foreign-only and unresolved exclusive lists are holds, not inferred foreign
 // countries. Parentheses may annotate a city or contain another alternative.
 if(/\b(?:except|excluding|outside|not(?: in)?|other than) (?:residents of )?india\b|\bindia\s*[([]?\s*(?:is )?(?:excluded|not (?:permitted|eligible|available))\b/.test(value))return false
 return value.replace(/[()[\]{}]/g,',').split(/\s*[,/|&]\s*|\s+(?:and|or)\s+/).some(part=>{
  const option=part.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g,'').replace(/^(?:either |both |one of |any of |the )+/,'')
   .replace(/^(?:and |or )/,'').replace(/\s+(?:to (?:apply|qualify|be eligible|be considered)|for|where|with)\b.*$/,'').replace(/\s+(?:only|office|offices)$/,'').trim()
  return option==='india'||option==='ind'
 })
}
function nativeClosureConflict(clause){
 const closed=clause.match(/\b(?:(?:this|the) (?:position|role|job|vacancy) (?:is|was|has been) (?:now )?(?:closed|filled|expired|unavailable)|applications(?: for (?:this|the) (?:role|position|job|vacancy))? (?:are|have been|remain) (?:now )?closed|no longer accepting applications|(?:this|the) (?:position|role|job|vacancy) is no longer open(?: for applications)?)(.*)$/)
 if(!closed)return null
 const scope=closed[1].trim()
 if(/^for (?:this|the) (?:role|position|job|vacancy)$/.test(scope))return 'closed-applications-conflict'
 const condition=scope.match(/^(?:(?:to|from|for) (?:all|any) (?:applicants|candidates|residents|people) )?(unless|except)\b(.*)$/)
 if(condition){
  // A closed role's exception is its open set. Unparsed conditions cannot
  // establish that this native India role remains available.
  const group=condition[2].trim().replace(/^(?:to|from|for) /,'')
  return closureGroupIncludesIndia(group)===true?null:'eligibility-country-conflict-or-unqualified-restriction'
 }
 const excluded=scope.match(/^(?:to|from|for) (.+)$/)
 if(excluded){
  // This explicit qualification subgroup does not close the role generally.
  if(/^(?:applicants|candidates|people) who do not meet (?:the )?(?:required )?qualifications$/.test(excluded[1]))return null
  const included=closureGroupIncludesIndia(excluded[1],true)
  return included===false?null:included===true?'eligibility-country-conflict':'unqualified-closure-scope'
 }
 return scope?'unqualified-closure-scope':'closed-applications-conflict'
}
// Three-valued membership is deliberate: false qualifies a foreign/outside-only
// excluded subgroup, whereas unknown scope must never establish availability.
function closureGroupIncludesIndia(value,bareGroupIsAll=false){
 const group=value.match(/^(?:(?:all|any) )?(?:applicants|candidates|residents|people|they|you)\b(.*)$/)
 if(!group)return null
 let predicate=group[1].trim()
 if(!predicate)return bareGroupIsAll?true:null
 predicate=predicate.replace(/^currently /,'')
 const negative=predicate.match(/^(?:(?:do not|don't) (?:reside|live)|not (?:residing|living|based|resident|located)) in (.+)$/)
 if(negative)return closureLocationsIncludeIndia(negative[1],true)
 const location=predicate.match(/^(?:(?:(?:are )?(?:residing|living|based|resident|located)|reside|live|are residents) (?:currently )?)?(not in|outside|other than|in|of|from) (.+)$/)
 if(!location)return null
 return closureLocationsIncludeIndia(location[2],!['in','of','from'].includes(location[1]))
}
function closureLocationsIncludeIndia(value,negated){
 // Parsed ampersands and word conjunctions must share both list and predicate
 // qualification; do not let a second spelling bypass the conjunct checks.
 value=value.replace(/&/g,' and ')
 const groups=[{negated,options:[]}]
 // An explicit new in/outside modifier starts a new subgroup. A bare country
 // continues its current list: outside India or Canada excludes neither.
 const pieces=value.split(/\s*[,/|&]\s*|\s+(?:and|or)\s+/)
 for(let piece of pieces){
  piece=piece.trim().replace(/^(?:and |or )/,'')
  const modifier=piece.match(/^(not in|outside|other than|in|of|from) (.+)$/)
  if(modifier){groups.push({negated:!['in','of','from'].includes(modifier[1]),options:[]});piece=modifier[2]}
  groups.at(-1).options.push(closureCountryIsIndia(piece))
 }
 // Opposing geographical predicates joined conjunctively are not a qualified
 // alternative list. Retain a hold instead of inferring their satisfiability.
 if(groups.length>1&&/\band\s+(?:not in|outside|other than|in|of|from)\b/.test(value))return null
 if(/\band\b/.test(value)&&groups.some(group=>group.options.includes(null)))return null
 const union=values=>values.includes(true)?true:values.includes(null)?null:false
 return union(groups.filter(g=>g.options.length).map(group=>{const member=union(group.options);return member===null?null:group.negated?!member:member}))
}
function closureCountryIsIndia(value){
 const option=value.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g,'').replace(/^(?:either |both |one of |any of |the )+/,'')
  .replace(/\s+to (?:apply|qualify|be eligible|be considered)$/,'').trim()
 const label=option.match(/^([^()]+?)(?:\s*\(([^()]*)\))?$/)
 if(!label)return null
 const country=label[1].trim(),foreign=/^(?:united kingdom|great britain|uk|gb|united states(?: of america)?|us|usa|canada|australia|singapore|japan|germany|france|united arab emirates|uae)$/
 // Parentheses may annotate the authored country with a city. A second country
 // or another restriction in that annotation is not a qualified simple label.
 if(label[2]&&/\b(?:india|ind|uk|gb|us|usa|uae|canada|japan|singapore|australia|germany|france|kingdom|states|emirates|and|or|not|outside|except|excluding)\b/.test(label[2]))return null
 return /^(?:india|ind)$/.test(country)?true:foreign.test(country)?false:null
}
