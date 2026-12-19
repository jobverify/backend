import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {extractKulaNativeJobs,resolveKulaJobDescriptions} from '../../scraper-support/utils/kulaFlight.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,currentFailureWithEvidence} from './currentRead20261218.js'

const ROOT='https://www.bukuwarung.com/career/',BOARD='https://careers.kula.ai/bukuwarung',DARWIN='https://bukuwarung.darwinbox.com/ms/candidate/careers'
const need=(ok,message)=>{if(!ok)throw Error('BukuWarung current Kula: '+message)}
const links=(html)=>{const d=readVisibleNativeDocument(html,{strict:true});return d.nodes(n=>n.tag==='a'&&d.text(n)==='See Open Positions').map(n=>n.attrs.href)}
function own(html){const d=readNativeDocument(html),head=activeHead(html),handoffs=links(html);need(head.titles.length===1&&head.titles[0]==="Let's Work Smart, Have Fun and Make History Together with BukuWarung",'own publisher title changed');need(d.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===ROOT).length===1&&head.metas.some(m=>m.property==='og:site_name'&&m.content==='BukuWarung'),'own publisher identity changed');need(handoffs.includes(BOARD)&&handoffs.every(url=>[BOARD,DARWIN].includes(url)),'active declared employer handoff changed');return{handoffs}}
function native(html){
 const d=readNativeDocument(html,{sourceRanges:true}),head=activeHead(html)
 need(d.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===BOARD).length===1&&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Bukuwarung')&&head.metas.some(m=>m.name==='application-name'&&m.content==='Bukuwarung'),'native employer identity changed')
 // Flight text has authority only in the original reviewed executable HTML
 // carrier. Never discard attributes/namespace or rewrap data as executable.
 // The current deployment uses bare classic scripts, without nonce/type/src
 // or nomodule. Any other carrier requires a separate source review.
 const carriers=d.nodes(n=>n.tag==='script'&&typeof n.raw==='string'&&n.raw.trimStart().startsWith('self.__next_f.push('))
 need(carriers.length>0,'original active native Flight carriers unavailable')
 const ancestorPaths=new WeakMap()
 function indexParents(node,path){if(typeof node==='string')return;ancestorPaths.set(node,path);for(const child of node.children??[])indexParents(child,[...path,node.tag])}
 indexParents(d.nodes(n=>n.tag==='root')[0],[])
 for(const carrier of carriers){
  // Both original board passes put the model directly under html/body.
  // Retain that exact context, including rejecting MathML ancestry which the
  // shared lightweight reader does not classify as a separate namespace.
  need(same(ancestorPaths.get(carrier),['root','html','body'])
   &&carrier.sourceNamespace==='html'&&!carrier.inert&&Object.keys(carrier.attrs).length===0
   &&html.slice(carrier.sourceStart,carrier.sourceOpenEnd)==='<script>'
   &&Number.isSafeInteger(carrier.sourceEnd)&&html.slice(carrier.sourceCloseStart,carrier.sourceEnd)==='</script>',
  'original native Flight carrier is not the reviewed executable HTML script')
 }
 const scripts=carriers.map(carrier=>html.slice(carrier.sourceStart,carrier.sourceEnd)).join('')
 const rows=resolveKulaJobDescriptions(scripts,extractKulaNativeJobs(scripts,{accountName:'bukuwarung'}))
 need(rows.length>0&&rows.length<=1000&&rows.every(r=>r.account_id===1495&&Number.isSafeInteger(r.id)&&r.listed===true&&['external','internal_and_external'].includes(r.kind)&&r.is_confidential===false&&r.on_career_page===true&&r.ats_job&&Array.isArray(r.ats_job.offices)),'native account/publication contract changed')
 return{rows,urls:rows.map(r=>{
  const anchors=d.nodes(n=>n.tag==='a'&&new RegExp('^/bukuwarung/'+r.id+'-[a-z0-9-]+$').test(n.attrs.href??''))
  const urls=[...new Set(anchors.map(n=>new URL(n.attrs.href,BOARD).href))]
  need(urls.length===1,'one original native role destination required')
  return urls[0]
 })}
}
// This is a literal source-authored full address, not a city-to-country lookup.
// Null country fields stay raw; only these reviewed assigned office variants
// can qualify the explicit India address for an office-based posting.
function indiaOffice(o){return o&&[4337,4811].includes(o.id)&&o.name==='Bangalore'&&o.location==='Bengaluru, Karnataka, India'&&o.location_key==='bengaluru, karnataka, india'&&o.remote===false&&o.workplace==='office'&&(o.id===4337&&o.country===null&&o.country_code===null&&o.state===null&&o.city===null||o.id===4811&&o.country==='India'&&o.country_code==='IN'&&o.state==='Karnataka'&&o.city==='Bengaluru')}
function qualified(r){return typeof r.title==='string'&&r.title.trim()&&r.end_at===null&&r.ats_job.workplace==='office'&&r.ats_job.employment_type==='full_time'&&r.ats_job.work_type_name==='Full time'&&r.ats_job.offices.length>0&&r.ats_job.offices.every(indiaOffice)}
function detail(html,row,url){const d=readNativeDocument(html),v=readVisibleNativeDocument(html,{strict:true}),head=activeHead(html);need(head.titles.length===1&&head.titles[0]===row.title+' | Bukuwarung Careers'&&d.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===url).length===1,'native role canonical/title changed');const schemas=d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(n.raw)),schema=schemas[0];need(schemas.length===1&&schema?.['@type']==='JobPosting'&&schema['@context']==='https://schema.org/'&&schema.title===row.title&&schema.datePosted===row.launch_at&&schema.employmentType==='FULL_TIME'&&same(schema.identifier,{'@type':'PropertyValue',name:'Bukuwarung',value:String(row.id)})&&same(schema.hiringOrganization,{'@type':'Organization',name:'Bukuwarung',logo:'https://assets.kula.ai/images/career/tuf9ef04vb54fjdzdud5944yi156',sameAs:'https://www.bukuwarung.com'})&&schema.directApply===true&&schema.description===row.ats_job.job_description,'native role account/identity/full criteria changed');need(same(schema.jobLocation,row.ats_job.offices.map(o=>({'@type':'Place',address:{'@type':'PostalAddress',...(o.id===4811?{addressLocality:o.city,addressRegion:o.state,addressCountry:o.country_code}:{addressLocality:o.location})}}))),'native full assigned geography changed');const description=readNativeDocument(schema.description),allowed=new Set(['root','p','span','strong','b','em','i','u','ul','ol','li','br','h1','h2','h3']);const fits=n=>typeof n==='string'||!n.inert&&allowed.has(n.tag)&&Object.keys(n.attrs).every(k=>k==='style')&&(!n.attrs.style||/^font-size: (?:10\.5|11\.5|11|13|14|16)pt;(?: font-family: Arial, sans-serif;)?$/.test(n.attrs.style))&&n.children.every(fits);need(fits(description.nodes(n=>n.tag==='root')[0]),'native criteria markup requires review');const text=description.nodes(n=>n.tag==='root').map(n=>description.text(n))[0];need(typeof text==='string'&&text.length>500&&v.nodes(n=>n.tag==='div'&&n.attrs.class==='css-91q6on'&&v.text(n)===text).length===1&&v.nodes(n=>n.tag==='h1'&&v.text(n)===row.title).length===1,'complete original criteria/title not visible');return schema}

export async function collectCurrentBukuwarung(options,legacy){
 const allowed=new Set([ROOT,BOARD]),reader=createCurrentReader(options,url=>allowed.has(url)),responses=[];const read=async(url,phase)=>{const p=await reader.read(url,{phase});responses.push({...p,requestedUrl:url,phase});return p}
 try{const first=await read(ROOT,'opening');reader.check()
  if(!links(first.text).includes(BOARD)){
   let cached=true;const result=await legacy.collect({...options,signal:reader.signal,fetchImpl:async(url,init)=>{reader.check();if(cached&&url===ROOT){cached=false;const r=new Response(Buffer.from(first.bodyBase64,'base64'),{status:first.status,headers:first.headers});Object.defineProperty(r,'url',{value:first.url});return r}return await(options.fetchImpl??fetch)(url,init)}});reader.check();return result
  }
  const passes=[];for(const phase of ['opening','closing']){const publisher=phase==='opening'?first:await read(ROOT,phase),authority=own(publisher.text),board=await read(BOARD,phase),model=native(board.text),details=[],held=[];reader.check();for(let i=0;i<model.rows.length;i++){const row=model.rows[i],url=model.urls[i];if(!qualified(row)){held.push({record:row,reason:'mixed-or-unqualified-workplace-country'});continue}allowed.add(url);const p=await read(url,phase),schema=detail(p.text,row,url);reader.check();details.push({row,url,schema})}passes.push({authority,model,details,held})}
  reader.check();need(same(passes[0],passes[1]),'closing publisher/native full records or details changed');const at=(typeof options.now==='function'?options.now():options.now)??new Date().toISOString(),jobs=passes[0].details.map(({row,url,schema})=>({jobId:String(row.id),title:row.title,companyName:'BukuWarung',company:'BukuWarung',source:'bukuwarung',atsPlatform:'kula',url,jobUrl:url,sourceUrl:url,link:url,applyUrl:url,location:'Bengaluru, Karnataka, India',country:'India',jobType:'Full time',employmentType:'Full time',jobDescription:row.ats_job.job_description,description:row.ats_job.job_description,sourceDescription:row.ats_job.job_description,postedAt:row.launch_at,sourceNativeRecord:row,sourceNativeJobPosting:schema,sourceNativeAssignedOffices:row.ats_job.offices,sourceCountryAuthority:'literal assigned full office address naming India, reconciled with native detail',sourceDetailComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,sourceRenderedApplicationQualified:false}));
  const audit={source:'bukuwarung',recordKind:'mixed',observedRecordCount:passes[0].model.rows.length,observedVacancyCount:jobs.length,nativeOpeningRecords:passes[0].model.rows,nativeClosingRecords:passes[1].model.rows,heldRecords:passes[0].held,openingClosingMatched:true,publisher:passes[0].authority,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,companyIndiaTotal:null,companyGlobalTotal:null,verifiedEmpty:false,globalNativePaginationQualified:false,sourceRenderedApplicationQualified:false,originalResponses:responses};
  if(options.maxJobs!=null){need(Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid job cap');if(options.maxJobs>0)jobs.splice(options.maxJobs)}
  attachSourceObservationEvidence(jobs,audit);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});const evidence={status:'coverage-gap',surface:ROOT,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:responses.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:at,reason:'current-declared-Kula-partial-native-India-details;legacy-active-Darwinbox-and-native-pagination/application-scope-held'};attachInventoryEvidence(jobs,evidence);if(options.onAudit)await reader.callback(options.onAudit,structuredClone(audit));reader.check();return{jobs,records:passes[0].model.rows,evidence,inventoryEvidence:evidence,nativeCollectionEvidence:audit}
 }catch(error){throw currentFailureWithEvidence(error,reader,options.signal,{source:'bukuwarung',originalResponses:responses,nativeTransport:reader.stats(),sourceScopeComplete:false,lifecycleCleanupAllowed:false})}finally{reader.close()}
}
