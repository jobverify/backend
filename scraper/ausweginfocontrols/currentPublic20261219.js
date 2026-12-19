import fs from'node:fs'
import{createHash}from'node:crypto'
import{isDeepStrictEqual as same}from'node:util'
import{activeHead,readNativeDocument}from'../../scraper-support/utils/activeNativeHtml.js'
import{readVisibleNativeDocument}from'../../scraper-support/utils/visibleNativeHtml.js'
import{createCurrentNativeReader}from'../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import{attachInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{attachSourceObservationEvidence}from'../../scraper-support/utils/sourceObservationEvidence.js'
const profile=JSON.parse(fs.readFileSync(new URL('./currentPublic20261219.profile.json',import.meta.url))),source='ausweginfocontrols',sha=v=>createHash('sha256').update(v).digest('hex')
const need=(ok,why)=>{if(!ok)throw Object.assign(Error('Ausweg current native authority: '+why),{abortRetries:true,failureKind:'coverage_gap',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
function document(html,url,titles){
 const raw=readNativeDocument(html,{sourceRanges:true}),entries=[];const walk=(n,path=[])=>{if(typeof n==='string')return;entries.push({n,path});n.children.forEach(c=>walk(c,[...path,n.tag]))};walk(raw.nodes(n=>n.tag==='root')[0])
 need(!entries.some(e=>e.n.tag==='base'),'unreviewed native base');const canonical=entries.filter(e=>e.n.tag==='link'&&e.n.attrs.rel==='canonical')
 need(same(activeHead(html).titles,titles)&&canonical.length===1&&canonical[0].n.attrs.href===url&&same(canonical[0].path,['root','html','head']),'publisher title or original canonical changed')
 const carriers=entries.filter(e=>e.n.tag==='script'&&e.n.attrs.type==='application/ld+json');need(carriers.length===1&&same(carriers[0].path,['root','html','head'])&&!carriers[0].n.inert,'original company schema carrier changed')
 let data;try{data=JSON.parse(carriers[0].n.raw)}catch{need(false,'invalid native company schema')}
 need(Array.isArray(data['@graph'])&&!data['@graph'].some(v=>v['@type']==='JobPosting'),'new native vacancy schema requires qualification')
 const organizations=data['@graph'].filter(v=>v['@type']==='Organization');need(organizations.length===1,'one native publisher Organization required');const org=organizations[0]
 need(org.name==='Ausweg Info Controls Pvt Ltd'&&org.url===profile.home&&org['@id']===profile.home+'#org','native company identity changed')
 return{raw,entries,visible:readVisibleNativeDocument(html,{strict:true}),org}
}
function home(html){const{visible,org}=document(html,profile.home,profile.homeTitle);need(visible.nodes(n=>n.tag==='a'&&n.attrs.href==='/careers/'&&/Careers/.test(visible.text(n))).length>0,'visible official Careers handoff unavailable');return{url:profile.home,handoff:profile.careers,org}}
function careers(html){
 const{raw,entries,visible,org}=document(html,profile.careers,profile.careersTitle),scopes=entries.filter(e=>e.n.tag==='main'&&same(e.n.attrs,profile.scopeAttrs));need(scopes.length===1,'one whole original careers main required')
 const{n,path}=scopes[0],body=html.slice(n.sourceStart,n.sourceEnd);need(n.sourceNamespace==='html'&&!n.inert&&!path.some(t=>['math','svg','template','noscript','iframe','object'].includes(t))&&Buffer.byteLength(body)===profile.scopeBytes&&sha(body)===profile.scopeHTMLSHA256,'reviewed current future CV-pool scope changed')
 const main=visible.nodes(v=>v.tag==='main'&&same(v.attrs,profile.scopeAttrs));need(main.length===1&&visible.text(main[0])===profile.scopeText,'visible full native CV-pool context changed')
 need(profile.scopeText.includes('We keep every application on file and contact you when a matching role opens.'),'future-role pool context unavailable')
 const cards=raw.nodes(v=>v.tag==='div'&&v.attrs.class==='card',n).filter(v=>raw.nodes(c=>c.tag==='h3',v).length===1),areas=cards.map(v=>({title:raw.text(raw.nodes(c=>c.tag==='h3',v)[0]),description:raw.nodes(c=>c.tag==='p',v).map(raw.text).join(' ')})).filter(v=>v.title!=='Apply by email')
 need(areas.length===6,'complete current hiring-area set changed')
 const apply=visible.nodes(v=>v.tag==='a'&&v.attrs.href==='mailto:hr@ausweginfocontrols.com?subject=Job%20application');need(apply.length===1,'native employer CV-pool email changed')
 return{url:profile.careers,org,scopeHTML:body,scopeHTMLSHA256:sha(body),observedHiringAreas:areas,applyURL:apply[0].attrs.href,nativeApplicationContext:'future-vacancy-CV-pool;no-current-role-or-application-submission-proof'}
}
async function notify(reader,callback,evidence){
 if(typeof callback!=='function')return
 let timer
 try{await Promise.race([Promise.resolve().then(()=>{reader.check();return callback(structuredClone(evidence))}),new Promise((_,reject)=>{timer=setInterval(()=>{try{reader.check()}catch(error){reject(error)}},10)})]);reader.check()}finally{clearInterval(timer)}
}
export async function runCurrentAusweg(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchJson&&!options.fetchPage,'original HTTP metadata required');if(options.maxJobs!=null&&(!Number.isSafeInteger(options.maxJobs)||options.maxJobs<0))throw RangeError('Invalid Ausweg maxJobs')
 const reader=createCurrentNativeReader(options,{source,admitted:[[profile.home,'html'],[profile.careers,'html']]}),originalResponses=[],passes=[]
 const audit=()=>({source,recordKind:'role-areas',observedRecordCount:passes[0]?.careers.observedHiringAreas.length??0,observedVacancyCount:0,observedHiringAreas:passes[0]?.careers.observedHiringAreas??[],opening:passes[0]??null,closing:passes[1]??null,originalResponses,transport:reader.stats(),sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,renderedClientQualified:false})
 try{
  if(options.maxJobs!==0)for(const phase of['opening','closing']){const a=await reader.read(profile.home);originalResponses.push({...a,phase});const h=home(a.body);const b=await reader.read(profile.careers);originalResponses.push({...b,phase});const c=careers(b.body);need(same(h.org,c.org),'homepage and careers publisher organizations disagree');passes.push({home:h,careers:c})}
  if(passes.length)need(same(passes[0],passes[1]),'closing publisher or whole CV-pool context changed')
  const jobs=[],evidence=audit();attachSourceObservationEvidence(jobs,evidence);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true});attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.careers,firstParty:passes.length===2,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date((typeof options.now==='function'?options.now():options.now)??Date.now()).toISOString(),reason:passes.length?'current-generic-hiring-areas-and-future-CV-pool;no-qualified-native-vacancy-criteria-or-company-zero-proof':'caller-zero-cap-no-acquisition-or-zero-proof'})
  await notify(reader,options.onAudit,evidence);reader.check();return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))error.nativeCollectionEvidence=audit();reader.check();throw error}finally{reader.close()}
}
