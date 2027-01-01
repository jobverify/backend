import {isDeepStrictEqual as equal} from 'node:util';
import {BASE,validateURL,createNativeTransport} from './transport.js';
import {parseInventory,parseDetail,normalize,reconcile,locationCountries,advertisedClients,verifyClientContract,plain} from './parser.js';
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js';
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js';
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js';

const HOMEPAGE = new URL('/', BASE).href;
const CORPORATE = 'https://www.globalpayments.com/';
// Emit standard data fields for the shared diagnostic reader. Keep the existing
// reason/rawNative evidence; do not expose stacks or execute error accessors.
const errorData=(value,key)=>{for(let depth=0;value&&typeof value==='object'&&depth<5;depth++){try{const descriptor=Object.getOwnPropertyDescriptor(value,key);if(descriptor)return descriptor.value;value=Object.getPrototypeOf(value);}catch{return undefined;}}};
const errorMessage=value=>typeof value==='string'?value.slice(0,4096).replace(/https?:\/\/[^\s<>]+/gi,'[url]').replace(/\b(?:Bearer|Basic)\s+\S+/gi,'[redacted]').replace(/(["']?)\b(?:authorization|cookie|set-cookie|password|secret|api[-_]?key|(?:(?:access|refresh|id)[-_]?)?token)\1\s*[:=]\s*(?:"(?:\\.|[^"\\])*(?:"|$)|'(?:\\.|[^'\\])*(?:'|$)|[^\s,;}]+)/gi,'[redacted]').replace(/<[^>]*>[\s\S]*?(?:<\/[^>]*>|$)/g,'[markup]').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,320)||null:null;
function errorSummary(error,depth=0,seen=new Set()){
 if(typeof error==='string')return {name:null,message:errorMessage(error),code:null,cause:null};
 if(!error||typeof error!=='object'||seen.has(error)||depth>2)return null;seen.add(error);
 const name=errorData(error,'name'),code=errorData(error,'code');return {name:typeof name==='string'&&name.length<=80&&/^[A-Za-z][A-Za-z0-9_.]*$/.test(name)?name:null,message:errorMessage(errorData(error,'message')),code:typeof code==='string'&&code.length<=80&&/^[A-Z][A-Z0-9_]*$/.test(code)?code:null,cause:depth<2?errorSummary(errorData(error,'cause'),depth+1,seen):null};
}
const nativeFailure=(stage,error,extra={})=>({stage,...extra,reason:errorData(error,'message'),...(errorSummary(error)??{name:null,message:null,code:null,cause:null})});
async function readPublic(transport, signal, url, {advertisedAssets=[], fresh=false}={}) {
 validateURL(url,{advertisedAssets});
 signal?.throwIfAborted();
 const response=await transport(url,{advertisedAssets,fresh});
 if(response.status!==200) {
  const error=Error('HTTP '+response.status+' at '+url);
  if([401,403,429].includes(response.status))error.code='NATIVE_ACCESS_DENIED';
  throw error;
 }
 validateURL(response.url,{advertisedAssets});
 if(response.url!==url)throw Error('Unexpected role/inventory redirect');
 if(!Buffer.isBuffer(response.body)&&!(response.body instanceof Uint8Array))throw Error('Missing public response bytes');
 return response;
}

function verifiedPage(body, url, title) {
 const html=Buffer.from(body).toString('utf8');
 const doc=readNativeDocument(html);
 const canonicals=doc.nodes(node=>node.tag==='link'&&node.attrs.rel?.toLowerCase()==='canonical');
 if(!equal(activeHead(html).titles,[title])||doc.nodes(node=>node.tag==='base').length
   ||canonicals.length!==1||!canonicals[0].attrs.href||new URL(canonicals[0].attrs.href,url).href!==url) {
  throw Error('Global Payments publisher page identity changed');
 }
 return doc;
}

function verifyHomepage(body) {
 const doc=verifiedPage(body,HOMEPAGE,'Global Payments Careers | Homepage');
 const hasLink=(url,label)=>doc.nodes(node=>node.tag==='a'&&node.attrs.href&&label.test(doc.text(node))).some(node=>{
  try{return new URL(node.attrs.href,HOMEPAGE).href===url;}catch{return false;}
 });
 if(!hasLink(BASE,/career|roles|job/i)||!hasLink(CORPORATE,/global payments/i)) {
  throw Error('Global Payments branded careers or corporate link missing');
 }
}

function verifyClosingInventory(opening, closing) {
 const byId=new Map(closing.map(row=>[row.instance_id,row]));
 if(opening.length!==closing.length||opening.some(row=>!equal(row,byId.get(row.instance_id)))) {
  throw Error('Global Payments closing native inventory changed');
 }
}

function verifyIndiaPlacements(rows, facts) {
 const indiaIds=[];
 for(const row of rows) {
  // The source spells the ISO HK region "Hong Kong".
  const countries=locationCountries(row).filter(Boolean).map(country=>nativeCountryName(country==='Hong Kong'?'HK':country));
  if(countries.includes(null))throw Error('Global Payments native country scope is unresolved');
  if(!countries.includes('India'))continue;
  if(countries.some(country=>country!=='India'))throw Error('Global Payments native India placement conflicts with another country');
  indiaIds.push(row.instance_id);
 }
 const qualifiedIds=facts.filter(fact=>fact.placement.state==='typed-India').map(fact=>fact.instanceId);
 if(!equal(indiaIds.sort(),qualifiedIds.sort()))throw Error('Global Payments India placements do not reconcile with the board');
}

export async function collect(options={}){
 const transport=options.transport??createNativeTransport(options),result={state:'unknown',facts:[],groups:[],conflicts:[],failures:[],closure:null,verifiedZero:null,cleanupAllowed:false,wholeEmployerCoverage:null,eligibleCount:null,savedCount:null,qualifiedPublicCount:null};let response,rows;
 const read=(url,advertisedAssets=[])=>readPublic(transport,options.signal,url,{advertisedAssets});
 try{response=await read(BASE);rows=parseInventory(response.body);result.inventoryRaw=rows;}catch(error){result.failures.push(nativeFailure('inventory',error));return result;}
 try{const advertised=advertisedClients(response.body),clients=advertised.length===1?advertised:advertised.filter(u=>/\/_next\/static\/chunks\/app\/jobs\/page-[A-Za-z0-9_-]+\.js$/.test(u));if(clients.length!==1)throw Error('Missing/ambiguous advertised jobs client');const client=await read(clients[0],clients);const contract=verifyClientContract(client.body),total=rows.length,limits=[];for(let n=contract.initialLimit;n<total;n+=contract.loadMoreIncrement)limits.push(n);limits.push(total);result.closure={kind:'complete-embedded-native-payload/local-display-slice',inventoryInstances:total,displayLimits:limits,initialLimit:Math.min(contract.initialLimit,total),loadMoreIncrement:contract.loadMoreIncrement,networkPaginationRequests:0,scope:'captured portal payload only'};result.clientEvidence={url:client.url,provenance:client.provenance??null};}catch(error){result.failures.push(nativeFailure('closure',error));}
 const selected=[];for(const raw of rows){try{if(locationCountries(raw).includes('India'))selected.push(raw);}catch(error){result.failures.push(nativeFailure('location-shape',error,{state:'unknown-location',instanceId:raw.instance_id,rawNative:raw}));result.unknownLocationCount=(result.unknownLocationCount??0)+1;}}
 for(const raw of selected){if(result.failures.some(failure=>failure.code==='NATIVE_ACCESS_DENIED'))break;try{const r=await read(BASE+'/'+raw.instance_id),parsed=parseDetail(r.body);if(!equal(parsed.native,raw))throw Error('Selected detail identity/native fields differ from inventory');const fact=normalize(raw,{inventory:response.provenance??null,detail:r.provenance??null});fact.ssrDescriptionHTML=parsed.ssrDescriptionHTML;fact.ssrTitleHTML=parsed.ssrTitleHTML;result.facts.push(fact);}catch(error){options.signal?.throwIfAborted();result.failures.push(nativeFailure('detail',error,{instanceId:raw.instance_id,rawNative:raw}));}}
 Object.assign(result,reconcile(result.facts));result.unresolvedPlacementInstances=result.facts.filter(f=>!['typed-India','outside-India'].includes(f.placement.state)).map(f=>f.instanceId);result.candidateState=result.unresolvedPlacementInstances.length||result.failures.length||result.conflicts.length?'partial-placement-review':'unqualified-native-facts';result.state=result.failures.length||result.conflicts.length?'partial':'complete-captured-scope';if(!rows.length&&result.state==='complete-captured-scope')result.verifiedZero=true;return result;
}
export function toJobs(result){return result.groups.map(group=>({
 id:group.rawRequisitionId,jobId:group.rawRequisitionId,requisitionId:group.rawRequisitionId,title:group.title,company:'Global Payments',source:'globalpayments',sourceUrl:BASE+'/'+group.instanceIds[0],applyUrl:group.applicationURL,link:group.applicationURL,applicationVisited:false,
 jobDescription:plain(group.descriptionHTML),jobDescriptionHtml:group.descriptionHTML,sourceDescription:plain(group.descriptionHTML),sourceDescriptionHTML:group.descriptionHTML,
 country:group.candidateSites.length?'India':null,city:group.candidateSites[0]?.city??null,location:group.candidateSites.map(s=>[s.city,s.region,s.country].filter(Boolean).join(', ')).join(' | '),jobLocations:group.candidateSites.map(s=>({...s})),isIndia:group.candidateSites.length>0,
 nativeEmployer:group.nativeEmployer,legalEmployer:null,nativeInstanceIds:group.instanceIds,nativeFacts:group.instances,nativePlacements:group.rawSites,nativeGroup:group,sourceRawDates:group.instances.map(f=>f.dates),
 postingDate:group.instances[0].dates.nativePublication.valid?group.instances[0].dates.nativePublication.raw:null,postedAt:group.instances[0].dates.nativePublication.valid?group.instances[0].dates.nativePublication.raw:null,originalPublicationDate:null,publicationTimezone:null,publicationPrecision:group.instances[0].dates.nativePublication.precision,lifecycle:null,
 sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,publicEligibility:null,
 }));}
export async function runNative(options={}) {
 const transport=options.transport??createNativeTransport(options);
 const result=await collect({...options,transport});
 if(result.state!=='complete-captured-scope') {
  const error=Error('Global Payments native collection incomplete; cleanup forbidden');
  error.nativeEvidence=result;
  throw error;
 }

 const scope={publisherVerified:false,closingInventoryMatches:false,listingComplete:false};
 let pagesFetched=1+result.facts.length;
 try {
  const homepage=await readPublic(transport,options.signal,HOMEPAGE);
  pagesFetched++;
  verifyHomepage(homepage.body);
  scope.publisherVerified=true;
  const closing=await readPublic(transport,options.signal,BASE,{fresh:true});
  pagesFetched++;
  verifiedPage(closing.body,BASE,'Global Payments Careers | Job Opportunities');
  const closingRows=parseInventory(closing.body);
  verifyClosingInventory(result.inventoryRaw,closingRows);
  scope.closingInventoryMatches=true;
  verifyIndiaPlacements(closingRows,result.facts);
  scope.listingComplete=true;
 } catch(error) {
  options.signal?.throwIfAborted();
  scope.failure=nativeFailure('portal-scope',error);
 }
 result.portalScope=scope;

 const jobs=toJobs(result).filter(job=>job.country==='India');
 for(const job of jobs) {
  job.sourceDetailComplete=true;
  job.sourceListingComplete=scope.listingComplete;
 }
 attachInventoryEvidence(jobs,{
  status:scope.listingComplete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',
  surface:BASE,firstParty:scope.publisherVerified,listingComplete:scope.listingComplete,
  lifecycleCleanupAllowed:false,pagesFetched,
  reportedTotal:scope.listingComplete?(jobs.length?result.inventoryRaw.length:0):null,
  indiaFacetCount:scope.listingComplete?jobs.length:null,
  verifiedAt:scope.listingComplete?new Date().toISOString():null,
  reason:scope.failure?.message??'Branded public careers board and closing native India inventory reconciled',
 });
 Object.defineProperty(jobs,Symbol.for('jobverify.globalpayments-native-evidence'),{value:result});
 return jobs;
}
