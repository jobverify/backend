import {parse} from 'acorn'
import {isDeepStrictEqual as same} from 'node:util'
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {CURRENT_FRONT_ROLE_LIMIT,readFrontCorporate,readFrontFeed,readFrontApi,projectFrontPublishedCriteria} from './currentProgrammeData.js'
import {frontDocument,active,identityAttributes,originalJSON} from './currentProgrammeRenderer.js'
import {createCurrentReader,need} from './currentRead20261220.js'
const SOURCE='front',C='https://front.com/jobs',F=C+'/feed',A='https://api.ashbyhq.com/posting-api/job-board/frontcareers',BOARD='https://jobs.ashbyhq.com/frontcareers',ORG='c9f9c04f-7294-4e18-9ce2-9cbd532a63fb'
const text=value=>typeof value==='string'&&value.trim().length>0
const layout=value=>value.normalize('NFC').replace(/\s+/gu,' ').trim()
const one=(nodes,label)=>{need(nodes.length===1,'one '+label+' required');return nodes[0]}
const publishedAddress=address=>address&&typeof address==='object'?Object.fromEntries(['addressCountry','addressRegion','addressLocality'].filter(k=>address[k]!==undefined).map(k=>[k,address[k]])):null
function appDataAssignment(node){return node?.type==='AssignmentExpression'&&node.operator==='='&&node.left.type==='MemberExpression'&&!node.left.computed&&node.left.object.type==='Identifier'&&node.left.object.name==='window'&&node.left.property.name==='__appData'}
function nativeRole(html,url){
 need(typeof html==='string'&&Buffer.byteLength(html)<=4194304,'current native HTML exceeds4MiB publication limit')
 const parsed=frontDocument(html);identityAttributes(html)
 const boot=one(parsed.entries.filter(e=>e.node.tag==='script'&&e.node.raw?.includes('window.__appData')),'native own server-data carrier')
 need(active(boot)&&same(boot.ancestors.map(n=>n.tag),['root','html','body'])&&!Object.hasOwn(boot.node.attrs,'src')&&!Object.hasOwn(boot.node.attrs,'nomodule')&&(!boot.node.attrs.type||/^(?:text|application)\/(?:java|ecma)script$/i.test(boot.node.attrs.type)),'native own server-data carrier context changed')
 let ast;try{ast=parse(boot.node.raw,{ecmaVersion:'latest'})}catch{need(false,'native own bootstrap is not parseable data-bearing JavaScript')}
 const direct=ast.body.filter(n=>n.type==='ExpressionStatement'&&appDataAssignment(n.expression)).map(n=>n.expression),writes=[]
 const visit=n=>{if(!n||typeof n!=='object')return;if(appDataAssignment(n))writes.push(n);for(const child of Object.values(n)){if(Array.isArray(child))child.forEach(visit);else if(child&&typeof child==='object')visit(child)}};visit(ast)
 need(direct.length===1&&writes.length===1&&direct[0].right.type==='ObjectExpression','one unconditional original server-data assignment required')
 const raw=boot.node.raw.slice(direct[0].right.start,direct[0].right.end),data=originalJSON(raw),schemaNodes=parsed.entries.filter(e=>e.node.tag==='script'&&(e.node.attrs.type??'').toLowerCase()==='application/ld+json')
 const schemaEntry=one(schemaNodes,'native own JobPosting schema');need(active(schemaEntry)&&!Object.hasOwn(schemaEntry.node.attrs,'src'),'native own schema carrier context changed')
 const schema=originalJSON(schemaEntry.node.raw),o=data.organization
 need(o?.name==='Front'&&o.organizationId===ORG&&o.hostedJobsPageSlug==='frontcareers'&&o.publicWebsite==='https://front.com/'&&o.isDemoOrg===false,'native Front employer/account identity disagrees')
 need(data.environment==='production'&&data.maintenanceMode===false&&data.routerPrefix==='/','native publication availability/route disagrees')
 return {url,data,schema,rawAppData:raw,rawSchema:schemaEntry.node.raw}
}
function date(value){
 if(typeof value!=='string')return false
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})(?:Z|[+-]\d{2}:\d{2})$/.exec(value);if(!m||!Number.isFinite(Date.parse(value)))return false
 const[y,month,day,hour,min,sec]=m.slice(1,7).map(Number),days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31]
 return month>=1&&month<=12&&day>=1&&day<=days[month-1]&&hour<24&&min<60&&sec<60
}
function geography(record,posting,schema){
 need(Array.isArray(record.secondaryLocations)&&record.secondaryLocations.length===0&&Array.isArray(posting.secondaryLocationNames)&&posting.secondaryLocationNames.length===0,'secondary work locations need complete current qualification')
 const address=publishedAddress(record.address?.postalAddress),place=Array.isArray(schema.jobLocation)?one(schema.jobLocation,'typed primary workplace'):schema.jobLocation,other=publishedAddress(place?.address)
 const country=nativeCountryName(address?.addressCountry)
 need(country&&other&&same(address,other),'original typed native workplace countries/addresses disagree')
 need(posting.locationName===record.location&&text(record.location),'native original workplace label disagrees')
 for(const component of record.location.split(/[\p{P}\p{S}\n]+/u)){const label=component.trim(),explicit=label.length>3?nativeCountryName(label):null;if(explicit)need(explicit===country,'explicit original workplace country label contradicts typed native country')}
 if(posting.locationAddress!==null&&posting.locationAddress!==undefined)need(same(publishedAddress(posting.locationAddress),address),'additional native own work address disagrees')
 if(schema.applicantLocationRequirements!==undefined){const list=Array.isArray(schema.applicantLocationRequirements)?schema.applicantLocationRequirements:[schema.applicantLocationRequirements];need(list.length>0&&list.every(r=>r?.['@type']==='Country'&&nativeCountryName(r.name)===country),'native remote applicant/work-country scope disagrees')}
 if(schema.jobLocationType==='TELECOMMUTE')need(schema.applicantLocationRequirements!==undefined,'remote native applicant geography is unqualified')
 need(posting.workplaceType===record.workplaceType&&(schema.jobLocationType===undefined||schema.jobLocationType==='TELECOMMUTE'),'native work-mode fields disagree')
 return country
}
function supplementary(posting,organization){
 const result={compensationPhilosophyHtml:posting.compensationPhilosophyHtml??null,applicationLimitCalloutHtml:posting.applicationLimitCalloutHtml??null,automatedProcessingLegalNotice:posting.automatedProcessingLegalNotice??null,jobBoardTopDescriptionHtml:organization.theme?.jobBoardTopDescriptionHtml??null,jobBoardBottomDescriptionHtml:organization.theme?.jobBoardBottomDescriptionHtml??null,compensationTierGuideUrl:posting.compensationTierGuideUrl??null,candidateTextingPrivacyPolicyUrl:posting.candidateTextingPrivacyPolicyUrl??null,candidateTextingTermsAndConditionsUrl:posting.candidateTextingTermsAndConditionsUrl??null}
 for(const[key,value]of Object.entries(result)){if(value===null)continue;need(typeof value==='string','unknown native supplementary criterion type');if(key.endsWith('Html')||key==='automatedProcessingLegalNotice')projectFrontPublishedCriteria(value,false,key==='compensationPhilosophyHtml'?'philosophy':'primary');else need(/^https:\/\//.test(value),'unqualified native supplementary link')}
 for(const object of[organization,organization.theme??{}])need(!Object.keys(object).some(key=>/applicant.*(?:location|eligib|require)|(?:allowed|eligible|work).*(?:country|location)|(?:location|country).*(?:require|eligib)/i.test(key)),'additional native organization eligibility declaration needs qualification')
 return result
}
function compensationEvidence(posting,schema){
 if(posting.compensationTierSummary===null||posting.compensationTierSummary===undefined){need(!schema.baseSalary&&posting.compensationTiers?.length===0,'native salary channels disagree');return {sourceSalary:null}}
 need(text(posting.compensationTierSummary)&&Array.isArray(posting.compensationTiers)&&posting.compensationTiers.length===1,'unread native compensation tiers')
 const tierSummary = posting.compensationTiers[0].tierSummary
 const onTarget = tierSummary === 'On Target Earnings (50/50 split) ' + posting.compensationTierSummary
 need(onTarget || [posting.compensationTierSummary, 'Estimated Base Salary ' + posting.compensationTierSummary].includes(tierSummary),
  'native authored compensation tier differs')
 const s=schema.baseSalary,v=s?.value;need(s?.['@type']==='MonetaryAmount'&&/^[A-Z]{3}$/.test(s.currency)&&v?.['@type']==='QuantitativeValue'&&Number.isFinite(v.minValue)&&Number.isFinite(v.maxValue)&&v.minValue>=0&&v.maxValue>=v.minValue&&v.unitText==='YEAR','typed native salary interval unavailable')
 const label=layout(posting.compensationTierSummary),m=/^(\$|[A-Z]{3}\s+)(\d+(?:\.\d+)?)(K)?\s+[–-]\s+(\$|[A-Z]{3}\s+)(\d+(?:\.\d+)?)(K)?(?:\s+•\s+Offers (?:Equity|Commission))?$/.exec(label)
 need(m&&(m[1]==='$'?'USD':m[1].trim())===s.currency&&(m[4]==='$'?'USD':m[4].trim())===s.currency&&Number(m[2])*(m[3]?1000:1)===v.minValue&&Number(m[5])*(m[6]?1000:1)===v.maxValue,'native salary text/typed interval disagree')
 if (onTarget) {
  // Ashby supplies the same interval in JobPosting.baseSalary. Retain that
  // original schema separately and use the authored tier to label earnings.
  return { sourceSalary: null, sourceOnTargetEarnings: { summary: tierSummary, currency: s.currency,
   minValue: v.minValue, maxValue: v.maxValue, unitText: v.unitText } }
 }
 return { sourceSalary: s }
}
function writtenGeography(value,country,location){
 need(!/\p{Cf}/u.test(value),'unreviewed native authored format controls')
 const scope=/\b(?:applicants?|candidates?|employees?|you|this\s+(?:role|position)|(?:remote\s+)?work)\b[^.!?\n]*\b(?:must\s+be\s+(?:based|located)|(?:can|may|eligible\s+to)\s+(?:work|apply)|work\s+(?:remotely\s+)?from|based\s+in|located\s+in|(?:open|available|permitted)\s+(?:across|from|in|to)|(?:are|is)\s+eligible)\b[^.!?\n]*/gi
 for(const m of value.matchAll(scope)){const clause=m[0];need(!/\b(?:anywhere|worldwide|globally|any\s+country|all\s+countries|APAC|Asia)\b/i.test(clause),'broader native written applicant/work eligibility is unresolved');for(const name of['India','Chile','United States','Canada','France','United Kingdom'])if(nativeCountryName(name)!==country)need(!new RegExp('(?:^|[^\\p{L}])'+name+'(?=$|[^\\p{L}])','iu').test(clause),'written native applicant/work country conflicts with typed workplace')}
 for(const m of value.matchAll(/\b(?:work\s+(?:country|location)|applicant\s+location)\s*[:=]\s*([^\n.!?]+)/gi)){const label=m[1].trim();need(label===country||label===location,'explicit written location field conflicts with native workplace')}
}
function qualify(record,native,brief){
 const posting=native.data.posting,schema=native.schema,o=native.data.organization,url=BOARD+'/'+record.id
 need(native.url===url&&record.jobUrl===url&&record.applyUrl===url+'/application'&&posting?.id===record.id&&posting.isListed===true&&posting.isConfidential===false&&record.isListed===true,'native own record identity/status disagrees')
 need(brief&&brief.key===record.id&&brief.link===url&&brief.title===record.title&&brief.location===record.location&&brief.department===record.department,'current corporate/feed/native row differs')
 need(posting.title===record.title&&schema.title===record.title&&schema.identifier?.value===record.id&&schema.identifier?.name==='Front'&&schema.hiringOrganization?.name==='Front'&&schema.hiringOrganization.sameAs==='https://front.com/','native own schema/employer/title differs')
 need(schema['@type']==='JobPosting'&&/^https:\/\/schema\.org\/?$/.test(schema['@context']??'')&&schema.description===posting.descriptionHtml&&posting.descriptionHtml===record.descriptionHtml&&text(record.descriptionPlain)&&record.descriptionHtml.length>100,'full native role criteria disagree')
 const plain=projectFrontPublishedCriteria(record.descriptionHtml,true);need(layout(plain)===layout(record.descriptionPlain),'native full HTML/plain authored criteria disagree')
 need(date(record.publishedAt)&&schema.datePosted===record.publishedAt.slice(0,10),'original native publication date unavailable or contradictory')
 need(posting.employmentType===record.employmentType&&record.employmentType==='FullTime'&&schema.employmentType==='FULL_TIME','native employment type differs')
 need(posting.departmentName===record.department&&posting.departmentExternalName===record.department&&Array.isArray(posting.teamNames)&&posting.teamNames[0]===record.department&&posting.teamNames.at(-1)===record.team,'native own department path differs')
 if(posting.applicationDeadline!==null&&posting.applicationDeadline!==undefined)need(date(posting.applicationDeadline)&&Date.parse(posting.applicationDeadline)>Date.now(),'native application deadline is elapsed or unresolved')
 const country=geography(record,posting,schema),extra=supplementary(posting,o),compensation=compensationEvidence(posting,schema),supplementHtml=Object.entries(extra).filter(([key,v])=>v!==null&&(key.endsWith('Html')||key==='automatedProcessingLegalNotice')).map(([,v])=>v)
 for(const value of[record.descriptionPlain,...supplementHtml.map(v=>projectFrontPublishedCriteria(v,false,'philosophy'))])writtenGeography(value,country,record.location)
 return {record,native,country,extra,compensation,description:[record.descriptionHtml,...supplementHtml].join('\n'),relevantOrganization:{organizationId:o.organizationId,name:o.name,publicWebsite:o.publicWebsite,hostedJobsPageSlug:o.hostedJobsPageSlug,jobBoardTopDescriptionHtml:extra.jobBoardTopDescriptionHtml,jobBoardBottomDescriptionHtml:extra.jobBoardBottomDescriptionHtml}}
}
function briefRows(groups) {
 return groups.flatMap(group => group.jobs.map(job => ({ ...job, department: group.name })))
}

function publisherCacheLag(corporate, feed, corporateAge, feedAge) {
 if (same(corporate.originalJobs, feed.originalGroups)) return false
 // A cached SSR page still binds Front to its named account through the exact
 // active role links. Require a newer feed and a common authored role before
 // using the feed and the unfiltered ATS to agree on current membership.
 const feedRows = new Map(briefRows(feed.originalGroups).map(row => [row.key, row]))
 need(corporateAge !== null && feedAge !== null && corporateAge > feedAge
  && briefRows(corporate.originalJobs).some(row => same(row, feedRows.get(row.key))),
 'current complete corporate/feed membership differs without evidence of an older corporate cache')
 return true
}
async function observer(operation,io,caller){let abort;try{await Promise.race([Promise.resolve().then(()=>{io.check();return operation()}),new Promise((_,reject)=>{abort=()=>{try{caller?.throwIfAborted()}catch(reason){reject(reason);return}reject(io.signal.reason)};io.signal.addEventListener('abort',abort,{once:true});if(io.signal.aborted)abort()})]);io.check()}finally{if(abort)io.signal.removeEventListener('abort',abort)}}
export async function runCurrentFrontNative(captured,entry){
 for(const key of['skipBoard','board','sourceInput','profile','maxResponseBytes','maxAggregateBytes','now'])need(!Object.hasOwn(captured,key),'unsupported current publication override '+key)
 need(captured.onAudit===undefined||typeof captured.onAudit==='function','invalid current native audit observer')
 const readLimit = 2 * (3 + CURRENT_FRONT_ROLE_LIMIT)
 const maximum = captured.maxRequests ?? readLimit
 need(Number.isSafeInteger(maximum) && maximum > 0 && maximum <= readLimit, 'invalid current finite request capacity')
 const admitted=new Set(),io=createCurrentReader(captured,[[C,'html'],[F,'json'],[A,'json']],{entry,maxReads:maximum,roleURL:url=>admitted.has(url)}),audit={source:SOURCE,rawNativeDocuments:[],passes:[],heldRecords:[],observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,companyInventoryQualified:false,lifecycleCleanupAllowed:false,programmesExecuted:false,formsSubmitted:false}
 let ready=false
 const read = async (url, phase) => {
  const page = await io.read(url)
  audit.rawNativeDocuments.push({ phase, url, ...page })
  return page
 }
 try{
  for(const phase of['opening','closing']){
   const corporatePage = await read(C, phase)
   const corporate = readFrontCorporate({ text: corporatePage.text, url: C, maxRoles: CURRENT_FRONT_ROLE_LIMIT })
   const pass = { phase, corporate, roles: [] }
   audit.passes.push(pass)
   const feedPage = await read(F, phase)
   pass.feed = readFrontFeed({ text: feedPage.text, url: F, maxRoles: CURRENT_FRONT_ROLE_LIMIT })
   pass.publisherCacheLag = publisherCacheLag(corporate, pass.feed, corporatePage.cacheAgeSeconds, feedPage.cacheAgeSeconds)
   need(2 * (3 + pass.feed.ownURLs.length) <= maximum, 'complete current own roles exceed finite request capacity')
   pass.api = readFrontApi({ text: (await read(A, phase)).text, url: A, maxRoles: CURRENT_FRONT_ROLE_LIMIT })
   const nativeURLs = new Set(pass.api.originalPayload.jobs.map(row => row.jobUrl))
   need(nativeURLs.size === pass.feed.ownURLs.length && pass.feed.ownURLs.every(url => nativeURLs.has(url)),
    'current feed/native API membership differs')
   audit.observedRecordCount=audit.observedVacancyCount=audit.passes[0].api.originalPayload.jobs.length
   for (const url of pass.feed.ownURLs) {
    admitted.add(url)
    io.allowNativeDetail(url)
    const { text: html } = await read(url, phase)
    try { pass.roles.push({ url, value: nativeRole(html, url) }) }
    catch (error) { pass.roles.push({ url, error: { message: error.message } }) }
   }
   io.check()
  }
  const[opening,closing]=audit.passes,qualified=[]
  need(same(opening.corporate.originalJobs,closing.corporate.originalJobs)&&same(opening.feed.originalGroups,closing.feed.originalGroups),'closing declared corporate/feed publication changed')
  const openingBriefs = new Map(briefRows(opening.feed.originalGroups).map(row => [row.key, row]))
  const closingBriefs = new Map(briefRows(closing.feed.originalGroups).map(row => [row.key, row]))
  for(const record of opening.api.originalPayload.jobs){try{
   const last=closing.api.originalPayload.jobs.find(r=>r.id===record.id),a=opening.roles.find(r=>r.url===record.jobUrl),b=closing.roles.find(r=>r.url===record.jobUrl)
   need(last&&same(last,record)&&a?.value&&b?.value,'opening/closing native role record unavailable or changed')
   const first = qualify(record, a.value, openingBriefs.get(record.id))
   const final = qualify(last, b.value, closingBriefs.get(record.id))
   need(same(a.value.data.posting,b.value.data.posting)&&same(a.value.schema,b.value.schema)&&same(first.relevantOrganization,final.relevantOrganization),'closing original role criteria/schema/employer changed')
   qualified.push(final)
  }catch(error){audit.heldRecords.push({id:record.id,reason:error.message,record,opening:opening.roles.find(r=>r.url===record.jobUrl)??null,closing:closing.roles.find(r=>r.url===record.jobUrl)??null})}}
  const jobs=qualified.map(q=>({jobId:q.record.id,title:q.record.title,company:'Front',companyName:'Front',source:SOURCE,url:q.record.jobUrl,jobUrl:q.record.jobUrl,sourceUrl:q.record.jobUrl,link:q.record.jobUrl,applyUrl:q.record.applyUrl,location:q.record.location,country:q.country,department:q.record.department,team:q.record.team,employmentType:q.record.employmentType,postingDate:q.record.publishedAt,description:q.description,jobDescription:q.description,sourceDescription:q.record.descriptionHtml,sourceDescriptionText:q.record.descriptionPlain,sourceNativeRecord:q.record,sourceNativePosting:q.native.data.posting,sourceNativeSchema:q.native.schema,sourceNativeEmployerEvidence:{organizationId:ORG,publisher:C,originalOrganization:q.native.data.organization},sourceSupplementaryCriteria:q.extra,...q.compensation,sourceDetailComplete:true,sourceScopeComplete:false,sourceListingComplete:audit.heldRecords.length===0,lifecycleCleanupAllowed:false,sourceRemoteStatusUnresolved:q.record.workplaceType===null,sourceRenderedApplicationQualified:false}))
  Object.assign(audit,{qualifiedRecordCount:jobs.length,qualifiedIndiaCount:jobs.filter(j=>j.country==='India').length,sourceListingComplete:audit.heldRecords.length===0,closingIdentityMatched:true,transport:io.stats(),completedAt:new Date().toISOString()})
  if(captured.onAudit)await observer(()=>captured.onAudit(structuredClone(audit)),io,captured.signal)
  attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:audit.observedRecordCount,observedVacancyCount:audit.observedVacancyCount,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  const cacheLag = opening.publisherCacheLag || closing.publisherCacheLag
  attachInventoryEvidence(jobs,{status:audit.heldRecords.length?'coverage-gap':'complete-inventory',surface:cacheLag?F:C,firstParty:true,listingComplete:audit.heldRecords.length===0,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:audit.heldRecords.length?null:audit.qualifiedIndiaCount,verifiedAt:audit.completedAt,reason:cacheLag
   ? 'Current first-party feed and unfiltered native API with paired role publications. The older corporate cache binds the account and is retained separately.'
   : 'Current finite declared corporate SSR/feed/native API and complete own role primary/supplementary criteria, explicit countries and relevant closing models.'})
  io.check();ready=true;return jobs
 }catch(error){captured.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{source:SOURCE,abortRetries:true,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,transport:io.stats()},configurable:true})}throw error}
 finally{io.close({checkCompletion:ready})}
}
