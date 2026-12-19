import fs from'node:fs'
import{createHash}from'node:crypto'
import{isDeepStrictEqual as same}from'node:util'
import{activeHead,readNativeDocument}from'../../scraper-support/utils/activeNativeHtml.js'
import{readVisibleNativeDocument}from'../../scraper-support/utils/visibleNativeHtml.js'
import{createCurrentNativeReader}from'../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import{attachInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{attachSourceObservationEvidence}from'../../scraper-support/utils/sourceObservationEvidence.js'
const profile=JSON.parse(fs.readFileSync(new URL('./currentPublic20261219.profile.json',import.meta.url))),source='atree',sha=v=>createHash('sha256').update(v).digest('hex')
const need=(ok,why)=>{if(!ok)throw Object.assign(Error('Atree current native authority: '+why),{abortRetries:true,failureKind:'coverage_gap',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
function document(html,url,titles){
 const raw=readNativeDocument(html,{sourceRanges:true}),entries=[]
 const walk=(n,path=[])=>{if(typeof n==='string')return;entries.push({n,path});n.children.forEach(c=>walk(c,[...path,n.tag]))};walk(raw.nodes(n=>n.tag==='root')[0])
 need(!entries.some(e=>e.n.tag==='base'),'unreviewed native base')
 const canonical=entries.filter(e=>e.n.tag==='link'&&e.n.attrs.rel==='canonical')
 need(same(activeHead(html).titles,titles)&&canonical.length===1&&canonical[0].n.attrs.href===url&&same(canonical[0].path,['root','html','head']),'publisher title or original canonical changed')
 const visible=readVisibleNativeDocument(html,{strict:true})
 return{raw,entries,visible}
}
function home(html){
 const{visible}=document(html,profile.home,profile.homeTitle),root=visible.nodes(n=>n.tag==='root')[0]
 need(visible.text(root).includes('Ashoka Trust for Research in Ecology and the Environment (ATREE)'),'official publisher brand unavailable')
 const links=visible.nodes(n=>n.tag==='a'&&n.attrs.href===profile.careers&&visible.text(n)==='Work With Us')
 need(links.length>0,'visible official Careers handoff unavailable')
 return{url:profile.home,canonical:profile.home,handoff:profile.careers,label:'Work With Us',brand:'Ashoka Trust for Research in Ecology and the Environment (ATREE)'}
}
function careers(html){
 const{raw,entries,visible}=document(html,profile.careers,profile.careersTitle)
 const scopes=entries.filter(e=>same(e.n.attrs,profile.scopeAttrs));need(scopes.length===1,'whole original native careers scope changed')
 const{n,path}=scopes[0],body=html.slice(n.sourceStart,n.sourceEnd)
 need(n.sourceNamespace==='html'&&!n.inert&&!path.some(t=>['math','svg','template','noscript','iframe','object'].includes(t))&&Buffer.byteLength(body)===profile.scopeBytes&&sha(body)===profile.scopeHTMLSHA256,'reviewed current server-authored careers scope changed')
 const shown=visible.nodes(v=>same(v.attrs,profile.scopeAttrs))
 need(shown.length===1&&visible.text(shown[0])===profile.scopeText&&profile.scopeText==='Careers No Job Post Available','visible original empty-message context changed')
 need(raw.nodes(v=>v.tag==='a'&&/\/career\//.test(v.attrs.href||'')).length===0,'new declared native role requires qualification')
 return{url:profile.careers,scopeHTML:body,scopeHTMLSHA256:sha(body),nativeEmptyMessage:'No Job Post Available',observedVacancyCards:0,companyTotal:null}
}
async function notify(reader,callback,evidence){
 if(typeof callback!=='function')return
 let timer
 try{await Promise.race([Promise.resolve().then(()=>{reader.check();return callback(structuredClone(evidence))}),new Promise((_,reject)=>{timer=setInterval(()=>{try{reader.check()}catch(error){reject(error)}},10)})]);reader.check()}finally{clearInterval(timer)}
}
export async function runCurrentAtree(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchJson&&!options.fetchPage,'original HTTP metadata required')
 if(options.maxJobs!=null&&(!Number.isSafeInteger(options.maxJobs)||options.maxJobs<0))throw RangeError('Invalid Atree maxJobs')
 const reader=createCurrentNativeReader(options,{source,admitted:[[profile.home,'html'],[profile.careers,'html']]}),originalResponses=[],passes=[]
 const audit=()=>({source,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,configuredObservedCardCount:passes.length?0:null,nativeEmptyMessage:passes[0]?.careers.nativeEmptyMessage??null,opening:passes[0]??null,closing:passes[1]??null,originalResponses,transport:reader.stats(),sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,configuredEmptyMessageOnly:true,renderedClientQualified:false})
 try{
  if(options.maxJobs!==0)for(const phase of['opening','closing']){const a=await reader.read(profile.home);originalResponses.push({...a,phase});const h=home(a.body);const b=await reader.read(profile.careers);originalResponses.push({...b,phase});passes.push({home:h,careers:careers(b.body)})}
  if(passes.length)need(same(passes[0],passes[1]),'closing publisher or whole native empty-message context changed')
  const jobs=[],evidence=audit();attachSourceObservationEvidence(jobs,evidence);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.careers,firstParty:passes.length===2,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date((typeof options.now==='function'?options.now():options.now)??Date.now()).toISOString(),reason:passes.length?'current-configured-careers-empty-message;other-company-channels-and-native-client-scope-unqualified':'caller-zero-cap-no-acquisition-or-zero-proof'})
  await notify(reader,options.onAudit,evidence);reader.check();return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))error.nativeCollectionEvidence=audit();reader.check();throw error}finally{reader.close()}
}
