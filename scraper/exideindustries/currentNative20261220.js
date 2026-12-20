import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {beginCurrentDeadline,createCurrentReader,need} from './currentRead20261219.js'
import {hasOfficialHomepageSignal,hasOfficialCareersLandingSignal} from './script.js'
const SOURCE='exideindustries',HOME='https://www.exideindustries.com/',CAREERS='https://careers.exideindustries.com/',VACANCY=CAREERS+'current-vacancy.aspx'
const one=(values,label)=>{need(values.length===1,'missing or ambiguous '+label);return values[0]}
function rows(html){
 const d=readNativeDocument(html,{sourceRanges:true});need(activeHead(html).titles.length===1&&activeHead(html).titles[0]===':: EXIDE CAREERS - Current Vacancy ::','current vacancy employer title differs')
 need(d.nodes(n=>n.tag==='a'&&n.attrs.href===HOME).length>0&&d.nodes(n=>n.tag==='strong'&&d.text(n)==='EXIDE INDUSTRIES LIMITED').length===1,'current vacancy corporate identity differs')
 const list=one(d.nodes(n=>n.tag==='ul'&&d.hasClass(n,'carrer_listblock')),'current vacancy list'),items=d.nodes(n=>n.tag==='li',list)
 need(items.length>0&&items.length<=100,'vacancy list has no reviewable rows; empty state is not vacancy proof')
 return items.map(n=>{const link=one(d.nodes(v=>v.tag==='a',n),'authored vacancy handoff'),href=link.attrs.href;need(/^https:\/\/www\.naukri\.com\/job-listings-[1-9]\d*$/.test(href),'unreviewed vacancy handoff');const field=cls=>d.text(one(d.nodes(v=>v.tag==='span'&&d.hasClass(v,cls),n),cls));return{title:d.text(link),url:href,location:field('location'),department:field('market'),experience:field('experience'),relativePostingLabel:field('hours'),postingDate:null,country:null,sourceDetailComplete:false,originalHTML:html.slice(n.sourceStart,n.sourceEnd),qualificationHolds:['Native country is not explicit; city is retained without country inference','Full role criteria and exact posting date are unavailable on this first-party card; relative label is not an original date']}})
}
export async function runCurrentPublication(options={},entry=beginCurrentDeadline()){
 const caller=options.signal,audit={source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,sourceListingComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,publicInventoryComplete:false,opening:{pages:[],rows:[]},closing:{pages:[],rows:[]},applicationRoutesVisited:false,externalHandoffsFollowed:false,notes:'First-party authored vacancy observations only. Obsolete no-jobs markup is not authoritative while vacancy cards exist.'}
 let io,ready=false,physicalFailure
 const decorate=error=>{if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true})}
 try{
  io=createCurrentReader(options,[[HOME,'html'],[CAREERS,'html'],[VACANCY,'html']],{entry,maxReads:6})
  const opening=await cohort(audit.opening),closing=await cohort(audit.closing);audit.closingStable=same(opening,closing);audit.observedRecordCount=opening.length;audit.observedVacancyCount=opening.length
  const jobs=[];attachInventoryEvidence(jobs,{status:'coverage-gap',surface:VACANCY,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date().toISOString(),reason:'Nonempty authored vacancy handoffs retained; no explicit role country or full criteria, external inventory and company scope unqualified; no cleanup'})
  attachSourceObservationEvidence(jobs,audit);audit.transport=io.stats();Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();ready=true;return jobs
  async function read(url,target){const page=await io.read(url);target.pages.push({requestedURL:url,...page});io.check();return page.text}
  async function cohort(target){need(hasOfficialHomepageSignal(await read(HOME,target)),'current official homepage differs');need(hasOfficialCareersLandingSignal(await read(CAREERS,target)),'current careers delegation differs');target.rows=rows(await read(VACANCY,target));io.check();return target.rows}
 }catch(error){caller?.throwIfAborted();physicalFailure=io?.isObservedHTTPError(error);if(!physicalFailure)io?.check();audit.transport=io?.stats()??null;decorate(error);throw error}
 finally{closeOwned(io,ready||!physicalFailure,caller,decorate)}
}
function closeOwned(io,checkCompletion,caller,decorate){try{io?.close({checkCompletion})}catch(error){caller?.throwIfAborted();decorate(error);throw error}finally{caller?.throwIfAborted()}}
