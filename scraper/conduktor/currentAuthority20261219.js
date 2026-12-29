import {isDeepStrictEqual as same} from 'node:util'
import {createCurrentNativeReader} from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE='conduktor',CAREERS='https://www.conduktor.io/careers',ROLES=CAREERS+'/open-roles'
const EMPTY="We don't have any open positions at the moment, but we're always growing. Check back soon or reach out. We'd love to hear from you."
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Conduktor current authority: '+message),{failureKind:'coverage_gap',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
function surface(html,url){
 const raw=readNativeDocument(html),doc=readVisibleNativeDocument(html,{strict:true}),head=activeHead(html)
 const forbidden=node=>typeof node!=='string'&&(node.tag==='base'||node.children.some(forbidden))
 need(!forbidden(raw.nodes(n=>n.tag==='root')[0]),'document base changes native navigation')
 need(head.titles.length===1&&head.titles[0]===(url===CAREERS?'Careers - Join Our Team | Conduktor':'Open Roles | Conduktor')&&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Conduktor')&&head.metas.some(m=>m.property==='og:url'&&m.content===url),'own publisher identity changed')
 const headings=doc.nodes(n=>n.tag==='h1').map(n=>doc.text(n))
 need(same(headings,[url===CAREERS?'Meet the people building Conduktor':'No Open Roles Right Now']),'visible current recruiting heading changed')
 const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href).map(n=>({label:doc.text(n),url:new URL(n.attrs.href,url).href}))
 need(!links.some(link=>/jobs\.lever\.co|greenhouse|ashbyhq|workable|myworkdayjobs|\/apply(?:\/|$)/i.test(link.url)),'new native vacancies contradict the reviewed empty surface')
 if(url===CAREERS){const handoffs=links.filter(link=>/open roles/i.test(link.label));need(handoffs.length>0&&handoffs.every(link=>link.url===ROLES),'active authored open-roles handoff changed');return{url,title:head.titles[0],heading:headings[0],handoffs}}
 need(doc.nodes(n=>n.tag==='p'&&doc.text(n)===EMPTY).length===1,'visible complete empty-state declaration changed')
 need(!raw.nodes(n=>n.tag==='script'&&/ld\+json/i.test(n.attrs.type??'')&&/JobPosting/.test(n.raw??'')).length,'new native role schema needs review')
 return{url,title:head.titles[0],heading:headings[0],declaration:EMPTY}
}
export async function runCurrentConduktor(options={}){
 options.signal?.throwIfAborted()
 need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'original status/final URL fetchImpl is required')
 const reader=createCurrentNativeReader(options,{source:SOURCE,admitted:[[CAREERS,'html'],[ROLES,'html']]}),originalResponses=[],passes=[]
 const audit=()=>{
  const opening=passes[0]??null
  return{source:SOURCE,recordKind:'hiring-signals',observedRecordCount:opening?1:0,observedVacancyCount:0,
   observedRecruitingState:opening?'explicit-no-open-roles':null,companyGlobalTotal:null,companyIndiaTotal:null,companyIndiaZeroProven:false,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,opening,closing:passes[1]??null,originalResponses,transport:reader.stats(),
   holds:[opening?'first-party-empty-state-is-an-observation-not-a-reconciled-company-inventory':'first-party-recruiting-state-unverified','native-rendering-and-other-recruiting-channels-not-qualified']}
 }
 try{
  for(const phase of ['opening','closing']){const pass=[];for(const url of[CAREERS,ROLES]){const page=await reader.read(url);originalResponses.push({...page,phase,requestedUrl:url});pass.push(surface(page.body,url));reader.check()}passes.push(pass)}
  need(same(passes[0],passes[1]),'closing recruiting declarations changed')
  const jobs=[],evidence=audit();attachSourceObservationEvidence(jobs,evidence);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:ROLES,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date((typeof options.now==='function'?options.now():options.now)??Date.now()).toISOString(),reason:'current-explicit-empty-recruiting-state-without-company-inventory-scope-proof'})
  reader.check();return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.assign(error,{nativeCollectionEvidence:audit()});reader.check();throw error}finally{reader.close()}
}
