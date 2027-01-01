import {isDeepStrictEqual as same} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {need} from './currentFacts20261120.js'
import {currentReader,nativeUnavailable} from './currentRead20261120.js'
import {HOME,BOARD,CLIENT,FEED,pure,currentAuthority,currentBoard,currentFeed,publisherRootDomain} from './currentCollection20261120.js'
import {qualifyV1Consumer} from './currentV1Consumer20261120.js'
export{HOME,BOARD,CLIENT,EMBED,FEED}from './currentCollection20261120.js'
const SOURCE='freshpaint'

function projectFreshpaintIndiaRole(row) {
 const india = row.workplaces.filter(place => place.country === 'India')
 if (!india.length) return null
 const model = row.originalRecord
 const description = extractActiveDescription(row.originalCriteria.originalHTML)
 need(description, 'public India posting lacks its full native description')
 const cities = [...new Set(india.map(place => place.address.addressLocality).filter(Boolean))]
 return {
  source: SOURCE, company: 'Freshpaint', title: row.title, jobId: row.id, requisitionId: null, country: 'India',
  city: cities.length === 1 ? cities[0] : null,
  location: [...new Set(india.map(place => place.location))].join(' / '),
  department: model.department ?? null,
  employmentType: model.employmentType ?? null,
  remoteStatus: model.workplaceType === 'OnSite' ? 'On-site' : model.workplaceType ?? null,
  postingDate: model.publishedAt ?? null, nativePublishedAt: model.publishedAt ?? null,
  sourceUrl: row.url, applyUrl: row.application, link: row.url,
  jobDescription: description, sourceDescription: description,
  sourceNativeDescriptionHTML: row.originalCriteria.originalHTML,
  sourceNativeWorkplaces: row.workplaces,
  sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
 }
}

export function reconcileFreshpaintIndiaRoles(opening, closing) {
 const byId = (left, right) => left.id.localeCompare(right.id)
 const openingRows = [...opening].sort(byId)
 const closingRows = [...closing].sort(byId)
 const membership = rows => rows.map(({ id, title, url, application, workplaces }) => ({ id, title, url, application, workplaces }))
 need(same(membership(openingRows), membership(closingRows)), 'native closing role identity or workplace scope differs')
 const earlier = openingRows.map(projectFreshpaintIndiaRole).filter(Boolean)
 const later = closingRows.map(projectFreshpaintIndiaRole).filter(Boolean)
 need(same(earlier, later), 'native closing India description or publication differs')
 return earlier
}

export async function runCurrentConfiguredBoard(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'original native Responses required');for(const field of['maxJobs','maxPages'])if(options[field]!=null)need(Number.isSafeInteger(options[field])&&options[field]>=0,'finite supported caller cap differs')
 const at=pure(()=>new Date((typeof options.now==='function'?options.now():options.now)??new Date()).toISOString()),io=currentReader([HOME],[HOME,BOARD,CLIENT,FEED].map(url=>new URL(url).origin),options),observations=[]
 let complete=false,qualified=[]
 try{
  if(options.maxJobs!==0&&options.maxPages!==0){for(const phase of['opening','closing']){
   const ownBody=await io.read(HOME),authority=pure(()=>currentAuthority(ownBody.text,at));io.allow(CLIENT);const clientBody=await io.read(CLIENT,{kind:'program'}),consumer=pure(()=>qualifyV1Consumer({homeHTML:ownBody.text,program:clientBody.text,homeURL:HOME,boardURL:BOARD,clientURL:CLIENT}));need(consumer.baseURL===BOARD,'connected native consumer account differs');io.allow(consumer.consumerURL);const boardBody=await io.read(consumer.consumerURL),board=pure(()=>currentBoard(boardBody.text,consumer.consumerURL,at));io.allow(FEED);const feedBody=await io.read(FEED,{kind:'json'}),current=pure(()=>currentFeed(feedBody.text,board,at));observations.push({phase,authority,declaredClient:{url:CLIENT,originalProgram:clientBody.text,connectedConsumer:consumer},board,...current})
  }
   const ownership=observation=>{const{id,name,slug,website}=observation.board.organizationBinding;return{id,name,slug,ownedDomain:publisherRootDomain(website)}}
   need(same(ownership(observations[0]),ownership(observations[1])),'native closing publisher/account differs')
   qualified=reconcileFreshpaintIndiaRoles(observations[0].rows,observations[1].rows)
   complete=true
  }
  const selected=options.maxJobs==null?qualified:qualified.slice(0,options.maxJobs)
  const listingComplete=complete&&selected.length===qualified.length
  const jobs=selected.map(job=>({...job,scrapedAt:at,sourceListingComplete:listingComplete}))
  const audit={source:SOURCE,observedAt:at,observations,nativeOpeningInventory:observations[0]?.model.jobs??[],nativeClosingInventory:observations[1]?.model.jobs??[],foreignObservations:observations.flatMap(observation=>observation.rows.filter(row=>!row.countries.includes('India')).map(row=>({...row,phase:observation.phase}))),configuredBoardCurrentIndiaJobs:complete?qualified.length:null,configuredBoardClosingQualified:complete,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,sourceListingComplete:listingComplete,lifecycleCleanupAllowed:false,nativeProgramsExecuted:false,rendererOrUIActivationVerified:false,backendApplicationActivationVerified:false,applicationsSubmitted:false,originalResponses:structuredClone(io.receipts)}
  attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:observations[0]?.rows.length??0,observedVacancyCount:observations[0]?.rows.length??0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});if(options.onAudit)await io.callback(options.onAudit,structuredClone(audit));io.check()
  return attachInventoryEvidence(jobs,{
   status:listingComplete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',
   surface:BOARD,firstParty:complete,listingComplete,lifecycleCleanupAllowed:false,pagesFetched:io.receipts.length,
   reportedTotal:listingComplete&&observations[0].rows.length===0?0:null,
   indiaFacetCount:listingComplete?qualified.length:null,verifiedAt:listingComplete?at:null,
   reason:listingComplete?'freshpaint-reconciled-public-ashby-india-roster':'freshpaint-capped-or-unverified-current-roster',
  })
 }catch(error){io.check();if(nativeUnavailable(error)||error?.nativeContradiction)throw error;return pure(()=>{throw error})}finally{io.close()}
}
