import {createCurrentReader,beginCurrentDeadline,checkCapturedSourceBudget,need} from './currentRead20261219.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const HOME='https://kaizen.com/in/',CAREERS='https://kaizen.com/in/careers-in/'
const currentTitles=new Map([[HOME,'Operational Excellence and Lean Consulting | KAIZEN™ India'],[CAREERS,'Career Opportunities at Kaizen Institute India']])
export const beginKaizenDeadline=beginCurrentDeadline

function captureOptions(options,entry){
 let caller,sourceMs
 try{
  caller=options.signal;caller?.throwIfAborted()
  const values={signal:caller},keys=['fetchPage','fetchImpl','sourceTimeoutMs','requestTimeoutMs','requestIntervalMs','onAudit','fetchText','fetchJson','fetchBrowserText','fetchBrowserJson','probeUrl','fetchProtocolTolerantText'],checkKnown=()=>{if(sourceMs!==undefined)checkCapturedSourceBudget(entry,sourceMs,caller)}
  for(const key of keys){checkKnown();try{values[key]=options[key]}catch(error){caller?.throwIfAborted();checkKnown();throw error}caller?.throwIfAborted();if(key==='sourceTimeoutMs')sourceMs=values[key]??120000;checkKnown()}
  need(values.fetchPage===undefined||typeof values.fetchPage==='function','invalid legacy fetchPage callback')
  need(values.fetchImpl===undefined||typeof values.fetchImpl==='function','invalid native fetchImpl callback')
  need(!values.fetchPage||!values.fetchImpl,'mixed native and legacy transports')
  need(!keys.slice(6).some(key=>values[key]!==undefined),'unsupported mixed callback transport')
  need(values.onAudit===undefined||typeof values.onAudit==='function','invalid audit callback')
  return values
 }catch(error){caller?.throwIfAborted();throw error}
}
function metadataAdapter(fetchPage){return async(url,init)=>{
 const page=await fetchPage(url,{signal:init.signal});init.signal.throwIfAborted()
 need(page&&typeof page==='object','legacy fetchPage must retain actual page metadata')
 // This is the established fetchPage data contract. Its supplied HTML and
 // metadata are released verbatim; no native headers or body are invented.
 return{get status(){return page.status},get url(){return page.url},get headers(){return new Headers(page.headers)},body:undefined,text:async()=>{need(typeof page.html==='string','legacy fetchPage must retain actual page metadata');return page.html}}
}}
function documentModel(document,url){
 const html=document.text,title=[...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)]
 need(title.length===1&&title[0][1]===currentTitles.get(url),'current official document identity changed')
 const canonical=[...html.matchAll(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi)]
 need(canonical.length===1&&new RegExp('\\bhref=["\']'+url.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'["\']').test(canonical[0][0]),'current official canonical identity changed')
 need(/^text\/html(?:;|$)/i.test(document.mime),'current metadata-bearing HTML required')
 const anchors=[...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(match=>({raw:match[0],attributes:match[1],body:match[2],href:match[1].match(/\bhref=["']([^"']*)["']/i)?.[1]??null}))
 if(url===HOME)need(anchors.some(anchor=>anchor.href===CAREERS),'current document no longer declares the careers URL')
 else need(html.includes('Dare to excel: careers in India')&&html.includes('APPLY TO BECOME A CONSULTANT')&&html.includes('APPLY TO THE CORPORATE TEAM')&&anchors.some(anchor=>anchor.href==='mailto:in@kaizen.com'),'current advertised recruitment document changed')
 return{url,title:title[0][1],canonical:canonical[0][0],advertisedRecruitmentAnchors:anchors.filter(anchor=>anchor.href===CAREERS||anchor.href==='#apply'||anchor.href==='mailto:in@kaizen.com'),qualification:'literal document data only; visibility, ancestry, styling, executable/lazy dependencies and media remain unqualified',browserQualified:false}
}

export async function runKaizenCurrent(options,entry,legacy){
 const captured=captureOptions(options,entry),caller=captured.signal,fetchPage=captured.fetchPage,io=createCurrentReader({...captured,fetchPage:undefined,fetchImpl:fetchPage?metadataAdapter(fetchPage):captured.fetchImpl},[[HOME,'metadata-probe'],[CAREERS,'metadata-probe']],{entry,maxReads:4})
 let completionReady=false
 try{
  const opening=await io.read(HOME)
  const explicitLegacy=fetchPage&&!opening.text.includes('<title>'+currentTitles.get(HOME)+'</title>')
  const establishedTextAdapter=!fetchPage&&!captured.fetchImpl&&opening.metadataTextAdapter&&!opening.mime
  if(explicitLegacy||establishedTextAdapter){
   // Actual first-response release preserves established callback adapters and
   // historical transport mocks without choosing behaviour by fixture date.
   let first=true
   const jobs=await legacy.run({fetchPage:async url=>{io.check();const page=first&&url===HOME?(first=false,opening):await io.read(url);io.check();return{status:page.status,url,headers:page.original.headers,html:page.text}}})
   io.check();completionReady=true;return jobs
  }
  const firstHome=documentModel(opening,HOME),career=await io.read(CAREERS),firstCareer=documentModel(career,CAREERS)
  const lastHome=await io.read(HOME),lastCareer=await io.read(CAREERS),closingHome=documentModel(lastHome,HOME),closingCareer=documentModel(lastCareer,CAREERS)
  need(JSON.stringify(firstHome)===JSON.stringify(closingHome)&&JSON.stringify(firstCareer)===JSON.stringify(closingCareer),'advertised recruitment document model changed during acquisition')
  const documents=[opening,career,lastHome,lastCareer].map((document,index)=>({phase:index<2?'opening':'closing',url:index%2?CAREERS:HOME,original:document.original,model:[firstHome,firstCareer,closingHome,closingCareer][index]}))
  const evidence={source:'kaizeninstitute',qualification:'current advertised recruitment documents only; not role-specific vacancies or complete browser/company inventory',browserQualified:false,companyScopeComplete:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,companyTotal:null,indiaTotal:null,vacancyInventoryCount:null,qualifiedRoleCount:0,documents,advertisedRecruitmentChannels:[{kind:'advertised-careers-document',url:CAREERS,vacancyCount:null,country:null,fullCriteriaQualified:false,visibilityQualified:false,applicationBindingQualified:false,originalAnchors:firstCareer.advertisedRecruitmentAnchors}],unresolved:['consulting and corporate recruitment categories do not establish individual vacancies or their workplace countries','whole browser/CSS/executable dependencies/brand media unqualified','company and India inventory totals unknown'],audit:io.stats()}
  const jobs=[];Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:4,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date().toISOString(),reason:'current-advertised-recruitment-documents; individual-vacancies-and-browser-company-coverage-unqualified'})
  await io.waitFor(()=>captured.onAudit?.(evidence));caller?.throwIfAborted();io.check();completionReady=true;return jobs
 }catch(error){caller?.throwIfAborted();throw error}
 finally{io.close({checkCompletion:completionReady})}
}
