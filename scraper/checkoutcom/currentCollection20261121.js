import {isDeepStrictEqual as same} from 'node:util'
import {nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {need,one,norm,scalarFields,writtenPlaceCountries} from './currentFacts20261120.js'
import {currentNativeModel} from './currentModel20261120.js'
import {HOME,LISTING,BOARD,COMPANY,UUID,foreignCountry,typed,publisherRoot,safeURL,carrier,publication,publisherFacts,workplaceFacts,extraFacts,criteria,noAdditionalJobs,constraints} from './currentConstraints20261121.js'
import {currentPublisher} from './currentPublisher20261121.js'
export{HOME,LISTING,PROXY,BOARD,FEED,COMPANY}from './currentConstraints20261121.js'
const sorted=values=>[...values].sort(),identity=row=>({id:row.id,title:row.title,url:row.url,application:row.application,countries:sorted(row.countries),locations:sorted(row.locations)})
export const membership=rows=>rows.map(identity).sort((a,b)=>a.id.localeCompare(b.id))
function workplace(record,at,allowed){
 need(typeof record.location==='string'&&norm(record.location)&&!/\b(?:India|worldwide|anywhere|global|APAC|EMEA)\b/i.test(record.location),'current native workplace scope is India or unresolved');need(Array.isArray(record.secondaryLocations)&&record.secondaryLocations.length<=64,'current native secondary workplaces malformed')
 const values=[{location:record.location,address:record.address},...record.secondaryLocations],workplaces=values.map(place=>{need(place&&typeof place==='object'&&!Array.isArray(place)&&typeof place.location==='string'&&norm(place.location),'current native workplace malformed');typed(place,'Place');const address=place.address?.postalAddress??place.address;need(address&&typeof address==='object'&&!Array.isArray(address),'current native address unavailable');typed(address,'PostalAddress');const country=foreignCountry(address.addressCountry);for(const owner of[place,address,...(place.address?.postalAddress?[place.address]:[])])workplaceFacts(owner,at,[country],allowed);for(const value of[place.location,address.name,address.addressLocality,address.addressRegion,address.streetAddress].filter(v=>v!=null)){need(typeof value==='string','current authored workplace malformed');need(!/\b(?:India|worldwide|anywhere|APAC|EMEA)\b/i.test(value),'current authored workplace has India or unresolved scope')}need(writtenPlaceCountries(place.location).every(c=>c===country),'current advertised workplace contradicts its explicit country');return{location:place.location,country,permittedCountries:[country],address:structuredClone(address),originalAddress:structuredClone(place.address)}})
 const countries=[...new Set(workplaces.map(p=>p.country))];return{workplaces:workplaces.map(p=>({...p,permittedCountries:countries})),countries,primaryCountry:workplaces[0].country}
}
export function currentProxy(text,at){
 const model=readLiteralModel(text).value;need(model&&typeof model==='object'&&!Array.isArray(model)&&Array.isArray(model.jobs)&&model.jobs.length>0&&model.jobs.length<=2000,'current complete own proxy collection unavailable');need(model.meta&&Number.isSafeInteger(model.meta.totalJobs)&&model.meta.totalJobs===model.jobs.length&&model.meta.filteredJobs===model.jobs.length&&model.meta.cacheStatus==='fresh'&&model.meta.hierarchyEnriched===true,'current proxy completeness/cache metadata differs');need(typeof model.meta.lastFetched==='string'&&Number.isFinite(Date.parse(model.meta.lastFetched))&&Date.parse(model.meta.lastFetched)<=Date.parse(at),'current proxy cache observation clock invalid');need(model.filters&&typeof model.filters==='object'&&!Array.isArray(model.filters),'current proxy filter metadata unavailable');for(const field of Object.keys(model))need(['jobs','filters','meta'].includes(field),'additional own proxy collection/scope is unqualified')
 const seen=new Set();for(const row of model.jobs){need(row&&UUID.test(row.id)&&!seen.has(row.id)&&typeof row.title==='string'&&norm(row.title)&&typeof row.location==='string'&&norm(row.location)&&Array.isArray(row.secondaryLocations)&&row.secondaryLocations.length<=64&&row.secondaryLocations.every(v=>typeof v==='string'&&norm(v)),'current own proxy identity/workplaces malformed');seen.add(row.id);need(row.jobUrl===BOARD+'/'+row.id&&row.applyUrl===BOARD+'/'+row.id+'/application','current own proxy native account/role handoff differs');foreignCountry(row.addressCountry);publication(row,at,[foreignCountry(row.addressCountry)],[row.jobUrl,row.applyUrl]);need(typeof row.parentDepartment==='string'&&norm(row.parentDepartment),'current own enriched department unavailable')}
 return{model,rows:model.jobs,ownedNativeBase:BOARD,originalMeta:structuredClone(model.meta)}
}
export function currentBoard(html,at){
 const p=currentPublisher(html,BOARD,at,{own:false}),state=currentNativeModel(p.d),model=state.originalModel,organization=model.organization,collection=model.jobBoard;noAdditionalJobs(model)
 need(model.environment==='production'&&model.maintenanceMode===false&&model.schedulingMaintenanceMode===false&&model.posting===null&&model.routerPrefix==='/','current native environment/router differs');need(organization?.__typename==='Organization'&&organization.name===COMPANY&&organization.hostedJobsPageSlug==='checkout.com'&&organization.isDemoOrg===false&&UUID.test(organization.organizationId),'current native exact publisher/account differs');publisherRoot(organization.publicWebsite);need(organization.customJobsPageUrl==null||[HOME,LISTING].includes(safeURL(organization.customJobsPageUrl).href),'current native custom jobs URI differs');need(collection?.__typename==='JobBoard'&&collection.stealthAccess===false&&Array.isArray(collection.jobPostings)&&collection.jobPostings.length>0&&collection.jobPostings.length<=2000,'current complete listed native board unavailable')
 for(const value of[model,organization,collection])publisherFacts(value,at,[BOARD,HOME,LISTING]);for(const value of[model,collection])constraints(scalarFields(value),[],{employer:COMPANY,observedAt:at,countryAlternatives:[]});carrier(p,one(p.nodes.filter(n=>n.tag==='script'&&n.attrs===state.originalScriptAttributes),'actual original native state carrier'),at,{allowed:[BOARD,HOME,LISTING]})
 return{model,rows:collection.jobPostings,organizationBinding:{id:organization.organizationId,name:organization.name,slug:organization.hostedJobsPageSlug,website:organization.publicWebsite},originalAssignment:state.originalAssignment}
}
function exactUtcTime(value) {
 if (typeof value !== 'string') return null
 try {
  const date = nativeDate(value.replace(/\+00:00$/, 'Z'), { required: true })
  return date.exact ? Date.parse(date.iso) : null
 } catch { return null }
}

export function currentFeed(text,board,proxy,at){
 const model=readLiteralModel(text).value
 need(model&&typeof model==='object'&&!Array.isArray(model)&&same(Object.keys(model).sort(),['apiVersion','jobs'])&&model.apiVersion==='1'&&Array.isArray(model.jobs)&&model.jobs.length<=2000,'documented full native listed feed shape differs')
 const seen = new Set(), rows = [], heldNativeRoles = [], nativeById = new Map()
 const proxyById = new Map(proxy.rows.map(row => [row.id, row]))
 const proxyLastFetched = proxy.originalMeta?.lastFetched
 const cachedAt = exactUtcTime(proxyLastFetched)
 for (const record of model.jobs) {
  need(record&&UUID.test(record.id)&&!seen.has(record.id)&&typeof record.isListed==='boolean'&&typeof record.title==='string'&&norm(record.title),'current native identity/title/publication malformed')
  seen.add(record.id)
  if(!record.isListed)continue
  const url=BOARD+'/'+record.id,application=url+'/application'
  need(record.jobUrl===url&&record.applyUrl===application,'current native public/application URI differs')
  const allowed=[url,application],scope=workplace(record,at,allowed)
  extraFacts(record,at,scope.workplaces,allowed)
  const originalCriteria=criteria(record,at,scope.workplaces,allowed)
  const row = { id:record.id,title:norm(record.title),url,application,locations:scope.workplaces.map(p=>p.location),countries:scope.countries,
   primaryCountry:scope.primaryCountry,countryInferred:false,indiaExcluded:true,workplaces:scope.workplaces.map(({permittedCountries:_countries,...place})=>place),
   criteria:originalCriteria,originalRecord:structuredClone(record) }
  nativeById.set(row.id, row)
  const own = proxyById.get(record.id)
  if (!own) {
   const publishedAt = exactUtcTime(record.publishedAt)
   need(cachedAt !== null && publishedAt !== null && publishedAt > cachedAt && publishedAt <= Date.parse(at), 'missing/ambiguous current own/native proxy membership')
   heldNativeRoles.push({ ...row, reason: 'publisher-proxy-snapshot-precedes-native-publication', nativePublishedAt: record.publishedAt, proxyLastFetched })
   continue
  }
  need(norm(own.title)===norm(record.title)&&own.location===record.location&&same(sorted(own.secondaryLocations),sorted(record.secondaryLocations.map(p=>p.location)))&&foreignCountry(own.addressCountry)===scope.primaryCountry,'current own/native title/workplace country differs')
  need(own.publishedAt===record.publishedAt,'current own/native publication differs')
  for(const field of['department','team','employmentType','workplaceType','isRemote'])if(own[field]!=null&&record[field]!=null)need(own[field]===record[field],'current own/native '+field+' differs')
  extraFacts(own,at,scope.workplaces,allowed)
  if(own.descriptionHtml!=null||own.descriptionPlain!=null)criteria({...own,jobUrl:url},at,scope.workplaces,allowed)
  rows.push({ ...row, originalProxyRecord: structuredClone(own) })
 }
 need(nativeById.size===board.rows.length&&rows.length===proxy.rows.length&&new Set(board.rows.map(r=>r.id)).size===board.rows.length,'current complete own/native membership differs')
 for (const brief of board.rows) {
  const row = nativeById.get(brief.id)
  need(row, 'missing/ambiguous current exact native brief/feed membership')
  need(norm(brief.title)===row.title&&brief.locationName===row.originalRecord.location&&Array.isArray(brief.secondaryLocations)&&same(sorted(brief.secondaryLocations.map(p=>p.locationName)),sorted(row.originalRecord.secondaryLocations.map(p=>p.location))),'current native brief/title/workplace differs')
  const scope=workplace(row.originalRecord,at,[row.url,row.application])
  extraFacts(brief,at,scope.workplaces,[row.url,row.application])
  for(const field of['employmentType','workplaceType'])if(brief[field]!=null&&row.originalRecord[field]!=null)need(brief[field]===row.originalRecord[field],'current native brief '+field+' differs')
 }
 return{model,rows,heldNativeRoles}
}
