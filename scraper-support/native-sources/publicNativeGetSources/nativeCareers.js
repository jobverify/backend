import fs from 'node:fs';import {createPublicWorkableSource,publicWorkableMetadata} from '../publicWorkableSources/nativeCareers.js';import {createDeclaredJobFeedScraper} from '../declaredJobFeeds/nativeCareers.js';
import {readVisibleNativeDocument} from '../../utils/visibleNativeHtml.js';import {attachInventoryEvidence} from '../../utils/inventoryEvidence.js';import {attachSourceObservationEvidence} from '../../utils/sourceObservationEvidence.js';
import {createPublicPageReader} from './safeTransport.js';import {readPublicSmartRecruiters} from './smartRecruiters.js';
export const PUBLIC_NATIVE_GET_PROFILES=JSON.parse(fs.readFileSync(new URL('./profiles.json',import.meta.url)));
const requireInput=(v,m)=>{if(!v)throw Error('Public native GET: '+m)},equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const nativeGetMetadata=(source,previous={})=>{
 const p=PUBLIC_NATIVE_GET_PROFILES[source];requireInput(p,'unknown source');const metadata=p.platform==='workable'?publicWorkableMetadata(p,previous):{...previous};
 for(const key of Object.keys(metadata))if(/^verified/i.test(key)&&key!=='verifiedFirstPartyUrls')metadata[key]=null;
 return {...metadata,source,companyName:p.displayName||p.companyName,officialBrandName:previous.officialBrandName||p.displayName||p.companyName,companyCareerPage:previous.companyCareerPage||p.primaryURL||p.primaryURLs[0],companyDomain:p.domain||'joinodin.com',countryFilter:p.countryFilter,atsPlatform:p.platform==='workable'?'workable-public-get':p.platform,verifiedOn:null,verifiedAt:null,verifiedPublicJobCount:null,verifiedIndiaJobCount:null,verifiedInventoryStatus:'unverified',sourceScopeComplete:false,lifecycleCleanupAllowed:false,zeroResultPolicy:'coverage-gap',backfillMode:'discovery-only',boardIdentityVerified:false,officialBindingVerifiedAt:null,bindingEvidence:null,runtimeInventoryVerification:false,verificationDisposition:'discovery-only-public-native-observations',paginationStrategy:'public-get-original-native-opening-closing-before-country-and-caps',extractionStrategy:'current-company-binding+original-all-country-native-own-records',verifiedSurfaceSummary:'Original public GET discovery observations only. Native empty feeds, missing/private/HTTP-only company pages and changed career handoffs remain coverage gaps. No employer/India-zero, browser/application activation, persistence or publication proof.'};
};
const visibleChain=(p,audit)=>{
 const pages=audit.rawPages||[],groups=new Map();for(const page of pages){if(!groups.has(page.url))groups.set(page.url,[]);groups.get(page.url).push(page)}
 for(const [i,url]of p.primaryPages.entries()){
  const rows=groups.get(url)||[];if(rows.length!==2)return false;
  for(const page of rows){if(!page.usable||!page.transportQualified||!page.originalText)return false;const d=readVisibleNativeDocument(page.originalText,{strict:true}),next=p.primaryPages[i+1]||p.boardURL;
   if(!d.nodes(n=>n.tag==='a'&&n.attrs.href).some(n=>{try{return new URL(n.attrs.href,url).href===next}catch{return false}}))return false}
 }return true;
};
export const createNativeGetSource=(source,defaults={}, {readPublisherBinding,readPublisherBoard}={})=>({name:source,async run(passed={}){
 const p=PUBLIC_NATIVE_GET_PROFILES[source];requireInput(p,'unknown source');const merged={...defaults,...passed};
 requireInput(!(merged.fetchJson||merged.fetchText)||merged.fetchPage||merged.fetchImpl,'original HTTP provenance required');
 const max=merged.maxJobs===Infinity?null:merged.maxJobs??null;requireInput(max===null||Number.isSafeInteger(max)&&max>=0,'maxJobs must be null or nonnegative safe integer');
 const timeoutMs=merged.timeoutMs??600000;requireInput(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=600000,'timeoutMs must be a positive safe integer at most600000');const signal=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(merged.signal?[merged.signal]:[])]);signal.throwIfAborted();const value=typeof merged.now==='function'?merged.now():merged.now??new Date().toISOString(),observedAt=value instanceof Date?value.toISOString():value;requireInput(typeof observedAt==='string'&&Number.isFinite(Date.parse(observedAt)),'invalid observation clock');
 const io=createPublicPageReader({...merged,signal,...(readPublisherBinding&&{accept:'text/html,application/json,*/*;q=0.5'})}),options={...merged,signal,now:()=>observedAt,fetchPage:io.read};delete options.fetchText;delete options.fetchJson;
 const onAudit=merged.onAudit||(()=>{}),onRecords=merged.onRecords||(()=>{});
 if(p.platform==='workable')return createPublicWorkableSource(p).run({...options,maxJobs:max,onAudit:async a=>{a.transportSafety=structuredClone(io.events);await onAudit(structuredClone(a))},onRecords:async r=>{await onRecords(structuredClone(r))}});
 let audit, publisherBoard, publisherPagesFetched = 0, publisherBoardPagesFetched = 0;
 if(p.platform==='ashby'){
  const readBinding = readPublisherBinding && (html => readPublisherBinding(html,{
   profile:p,signal,fetchPage:merged.fetchPage,fetchImpl:merged.fetchImpl,
   onPageRead:()=>{publisherPagesFetched++},
  }));
  await createDeclaredJobFeedScraper(p, {}, {readPublisherBinding:readBinding}).run({...options,maxJobs:null,onAudit:a=>{audit=a},onRecords:()=>{}});
  if(readBinding) audit.publisherPagesFetched = publisherPagesFetched;
  audit.employerBindingQualified=Boolean(audit.opening?.publisherQualified&&audit.closing?.publisherQualified&&(readBinding||visibleChain(p,audit)));
  const currentEvidence = row => [row.sourceNativeListingRecord,row.sourceNativePosting,row.sourceNativeJobPosting,row.sourcePublisherRole];
  for(const row of audit.observations){const h=audit.observationHistory.find(h=>h.id===row.jobId),changed=h&&!equal(currentEvidence(h.earlier),currentEvidence(h.current));
   row.companyDomain=new URL(p.websiteOrigin).hostname.replace(/^www\./,'');row.stableAcrossPhases=!changed;row.sourceCurrentNativePostingIdentityQualified&&=audit.employerBindingQualified&&!changed;row.sourceCurrentNativeRoleQualified&&=audit.employerBindingQualified&&!changed;
   if(changed)row.sourceNativeIssues.push('original native record or publisher role link changed between phases');row.requisitionId=null;
  }
  if (readPublisherBoard && audit.employerBindingQualified) {
   try {
    publisherBoard = await readPublisherBoard(audit, { profile: p, signal, observedAt, readPage: url => {
     publisherBoardPagesFetched++;
     return io.read(url);
    } });
   } catch (error) {
    signal.throwIfAborted();
    audit.publisherBoardIssue = error.message;
   }
   if (publisherBoard) {
    const qualified = new Set(publisherBoard.postingIds);
    audit.publisherBoard = publisherBoard;
    for (const row of audit.observations.filter(job => qualified.has(job.jobId))) {
     row.sourcePublisherBoard = { url: publisherBoard.url, linkedFromRole: publisherBoard.linkedFromRole };
     row.sourceCurrentNativePostingIdentityQualified = true;
     row.sourceCurrentNativeRoleQualified = true;
     row.sourceDetailComplete = true;
     row.sourceNativeIssues = row.sourceNativeIssues.filter(issue => issue !== 'no matching current publisher role link');
     if (row.sourceNativeTemporalQualification === 'opening-native-identity-unqualified') delete row.sourceNativeTemporalQualification;
    }
   }
  }
 }else audit=await readPublicSmartRecruiters(p,{...options,observedAt});
 signal.throwIfAborted();const eligible=p.platform==='ashby'?audit.observations.filter(r=>r.sourceBrandScopeQualified&&r.sourceNativeDetailQualified&&r.sourceCurrentNativePostingIdentityQualified&&r.stableAcrossPhases):[];
 const jobs=(max===null?eligible:eligible.slice(0,max)).map(r=>({...r,scrapedAt:observedAt}));Object.assign(audit,{observedAt,candidateCount:eligible.length,returnedCount:jobs.length,transportSafety:structuredClone(io.events),sourceScopeComplete:false,lifecycleCleanupAllowed:false,websiteJavaScriptExecuted:false,applicationActivationQualified:false,persistenceQualified:false});
 const listingComplete = Boolean(publisherBoard) && jobs.length === publisherBoard.postingIds.length;
 if (publisherBoard) for (const job of jobs) job.sourceListingComplete = listingComplete;
 await onAudit(structuredClone(audit));signal.throwIfAborted();await onRecords(structuredClone(audit.observations));signal.throwIfAborted();
 attachSourceObservationEvidence(jobs,{source,recordKind:'vacancy-rows',observedRecordCount:audit.observations.length,observedVacancyCount:audit.observations.length,sourceScopeComplete:false});
 return attachInventoryEvidence(jobs,{status:listingComplete?'complete-inventory':jobs.length?'discovery-only':'coverage-gap',firstParty:audit.employerBindingQualified,
  surface:publisherBoard?.url??(readPublisherBinding?p.primaryPages.at(-1):p.boardURL),listingComplete,
  ...(readPublisherBoard ? { lifecycleCleanupAllowed: false } : {}),
  pagesFetched:audit.rawPages.length+publisherPagesFetched+publisherBoardPagesFetched,reportedTotal:publisherBoard?.postingIds.length??null,indiaFacetCount:null,verifiedAt:publisherBoard?observedAt:null,
  reason:publisherBoard?'The employer-linked public board and individual native postings matched on both reads.'
   :readPublisherBinding?'Company careers and native role links reconciled. The hosted board remains unverified.'
   :'original native observations only; whole-employer/country scope and activation/persistence unqualified'});
}});
