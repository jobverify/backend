import {isDeepStrictEqual as same} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {need} from './currentFacts20261120.js'
import {pure} from './currentConstraints20261121.js'
import {currentReader,nativeUnavailable} from './currentRead20261120.js'
import {HOME,LISTING,PROXY,BOARD,FEED,currentProxy,currentBoard,currentFeed,membership} from './currentCollection20261121.js'
import {currentCareerHandoff,currentPublisher} from './currentPublisher20261121.js'
import {qualifyCurrentConsumer} from './currentConsumer20261121.js'
import {qualifyOwnExecutionHeaders} from './currentExecutionContext20261219.js'
export{HOME,LISTING,PROXY,BOARD,FEED}from './currentCollection20261121.js'
const heldRecords = observation => observation.heldNativeRoles
 .map(row => row.originalRecord).sort((a, b) => a.id.localeCompare(b.id))
export async function runCurrentConfiguredProjection(options={},sourceStarted=performance.now()){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'original native Responses required');for(const field of['maxJobs','maxPages'])if(options[field]!=null)need(Number.isSafeInteger(options[field])&&options[field]>=0,'finite supported source cap differs')
 const at=pure(()=>new Date((typeof options.now==='function'?options.now():options.now)??new Date()).toISOString()),io=currentReader([HOME],[HOME,PROXY,BOARD,FEED].map(u=>new URL(u).origin),options,sourceStarted),observations=[];let complete=false
 try{
  if(options.maxJobs!==0&&options.maxPages!==0){for(const phase of['opening','closing']){
   const home=await io.read(HOME);qualifyOwnExecutionHeaders(home.headers);const authority=pure(()=>currentCareerHandoff(home.text,at));io.allow(authority.listingURL);const listing=await io.read(authority.listingURL);qualifyOwnExecutionHeaders(listing.headers);const page=pure(()=>currentPublisher(listing.text,LISTING,at)),consumer=pure(()=>qualifyCurrentConsumer(page,at,LISTING,PROXY));need(consumer.proxyURL===PROXY,'current exact own proxy declaration differs');io.allow(consumer.proxyURL);const proxyBody=await io.read(consumer.proxyURL,{kind:'json'}),proxy=pure(()=>currentProxy(proxyBody.text,at));need(proxy.ownedNativeBase===BOARD,'current actual proxy account handoff differs');io.allow(BOARD);const boardBody=await io.read(BOARD),board=pure(()=>currentBoard(boardBody.text,at));io.allow(FEED);const feedBody=await io.read(FEED,{kind:'json'}),current=pure(()=>currentFeed(feedBody.text,board,proxy,at));observations.push({phase,authority:authority.authority,originalOwnCareerHandoffs:authority.originalHandoffs,originalOwnListingPublisher:page.originalPublisherModels,consumer,proxy,board,...current})
  }
  const [opening, closing] = observations
  need(same(opening.board.organizationBinding,closing.board.organizationBinding),'current closing native publisher/account differs')
  need(same(membership(opening.rows),membership(closing.rows)),'current complete closing listed membership/workplace differs')
  need(same(heldRecords(opening),heldRecords(closing)), 'current closing native held records differ')
  complete = opening.heldNativeRoles.length === 0
  }
  const first = observations[0]
  const heldNativeRoles = first?.heldNativeRoles ?? []
  const jobs=[],audit={source:'checkoutcom',observedAt:at,observations,nativeOpeningInventory:first?.model.jobs??[],nativeClosingInventory:observations[1]?.model.jobs??[],foreignObservations:observations.flatMap(o=>o.rows.map(r=>({...r,phase:o.phase}))),heldNativeRoles,configuredBoardCurrentIndiaJobs:complete?0:null,configuredBoardClosingQualified:complete,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,nativeProgramsExecuted:false,rendererOrUIActivationVerified:false,backendApplicationActivationVerified:false,applicationEndpointFetched:false,applicationsSubmitted:false,originalResponses:structuredClone(io.receipts)}
  const observedRecords = first ? first.rows.length + first.heldNativeRoles.length : 0
  attachSourceObservationEvidence(jobs,{source:'checkoutcom',recordKind:'vacancy-rows',observedRecordCount:observedRecords,observedVacancyCount:observedRecords,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});if(options.onAudit)await io.callback(options.onAudit,structuredClone(audit));io.check()
  const reason = complete
   ? 'paired-current-own-career-handoff-and-connected-unfiltered-public-proxy-consumer-every-listed-role-reconciled-with-owned-native-board-and-documented-feed-explicit-primary-and-secondary-foreign-countries;configured-listed-India-projection-only;company-facet-legal-UI-backend-cleanup-held'
   : heldNativeRoles.length ? 'publisher-proxy-snapshot-precedes-native-publication;paired-native-and-proxy-observations-retained-as-partial' : 'caller-zero-cap-without-current-publication-proof'
  return attachInventoryEvidence(jobs,{status:complete?'complete-inventory':'coverage-gap',surface:LISTING,firstParty:Boolean(first),listingComplete:complete,lifecycleCleanupAllowed:false,pagesFetched:io.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:at,reason})
 }catch(error){options.signal?.throwIfAborted();if(io.isObservedHTTPError(error))throw error;io.check();if(nativeUnavailable(error)||error?.nativeContradiction)throw error;return pure(()=>{throw error})}finally{io.close()}
}
