import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {isDeepStrictEqual} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const CAREERS='https://www.encompasscorporation.com/careers/',BOARD='https://encompass.pinpointhq.com/',FEED=BOARD+'postings.json'
const failure=message=>Object.assign(Error('Encompass current public feed: '+message),{softFailure:true,abortRetries:true,failureKind:'parser_or_contract_error',lifecycleCleanupAllowed:false})
const need=(ok,message)=>{if(!ok)throw failure(message)}
export function assertCurrentEncompassHandoffs(html,surface){
 const d=readNativeDocument(html)
 const reviewedMedia=n=>surface===CAREERS&&isDeepStrictEqual(n.attrs,{title:'Introducing Encompass - new website version Video',src:'https://fast.wistia.net/embed/iframe/5u50loh7ny?dnt=1',allow:'autoplay; fullscreen',allowtransparency:'true',frameborder:'0',scrolling:'no',class:'wistia_embed',name:'wistia_embed',msallowfullscreen:'',width:'640',height:'360'})
 const embedded=n=>n.activeFrame===true?!reviewedMedia(n):!n.inert&&(['object','embed'].includes(n.tag)||n.children.some(c=>typeof c!=='string'&&embedded(c)))
 need(!embedded(d.nodes(n=>n.tag==='root')[0]),'Additional embedded recruiting/navigation surface')
 need(!d.nodes(n=>['iframe','object','embed','base'].includes(n.tag)||Object.hasOwn(n.attrs,'srcdoc')||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']||'')).length,'Additional embedded recruiting/navigation surface')
 for(const n of d.nodes(n=>Object.keys(n.attrs).some(k=>/^on/i.test(k)))){
  const events=Object.keys(n.attrs).filter(k=>/^on/i.test(k))
  need(events.length===1&&events[0]==='onclick'&&n.tag==='a'&&n.attrs.id==='hs_show_banner_button'&&n.attrs.href==='#'&&d.text(n)==='Cookie Settings'
   &&n.attrs.onclick==="event.preventDefault(); window._hsp = window._hsp || []; window._hsp.push(['showBanner']); return false;",'Unreviewed active navigation or recruitment handoff')
 }
 for(const a of d.nodes(n=>n.tag==='a'&&/job|career|recruit|apply|vacanc|opening/i.test((n.attrs.href||'')+' '+d.text(n)))){
  const u=new URL(a.attrs.href||'',surface)
  need(u.href===CAREERS||u.href==='https://www.encompasscorporation.com/'&&d.text(a)==='Careers at'
   ||u.origin===new URL(BOARD).origin&&u.pathname==='/'&&['','?scroll_to=js-careers-jobs-block'].includes(u.search)&&['','#js-careers-jobs-block'].includes(u.hash),'Additional active recruitment handoff outside configured inventory')
 }
 return true
}
export function readCurrentFeedDeclaration(html){
 assertCurrentEncompassHandoffs(html,BOARD)
 const d=readNativeDocument(html),scripts=d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/json'&&n.attrs['data-component-name']==='External::Jobs'&&d.hasClass(n,'js-react-on-rails-component')&&!n.attrs.src)
 need(d.nodes(n=>n.tag==='title'&&n.raw.trim()==='Jobs at Encompass Corporation | Encompass Corporation Careers').length===1&&scripts.length===1,'Active board identity/component absent or ambiguous')
 const script=scripts[0],id=script.attrs['data-dom-id'];need(id&&d.nodes(n=>n.tag==='div'&&n.attrs.id===id).length===1,'Active jobs component target missing')
 let props;try{props=JSON.parse(script.raw)}catch{throw failure('Malformed native component data')}
 need(props.url==='/postings.json'&&props.showPagination===false&&props.pageSize===null,'Unpaginated global feed contract changed')
 need(Array.isArray(props.excludeFilters)&&props.excludeFilters.every(f=>Array.isArray(f.values)&&f.values.length===0),'Board contains excluded inventory filters')
 need(d.nodes(n=>n.tag==='link'&&n.attrs.type==='application/rss+xml'&&n.attrs.href===BOARD+'jobs.rss').length===1,'Native board feed declaration changed')
 return FEED
}
const readEmptyFeed=body=>{
 let payload;try{payload=JSON.parse(body)}catch{throw failure('Malformed postings feed')}
 need(payload&&Object.keys(payload).length===1&&Array.isArray(payload.data),'Postings response contract changed or incomplete')
 need(payload.data.length===0,'Current feed has postings requiring country and detail qualification; empty inventory is not established')
 return payload
}
export async function runCurrentEncompass(options={}){
 const at=(typeof options.now==='function'?options.now():options.now)??new Date().toISOString(),audit={source:'encompass',originalResponses:[],complete:false}
 const denied=new Map()
 const read=async url=>{
  options.signal?.throwIfAborted();const origin=new URL(url).origin;if(denied.has(origin))throw denied.get(origin)
  let response
  if(options.fetchPage)response=await options.fetchPage(url)
  else{const r=await fetch(url,{method:'GET',redirect:'manual',credentials:'omit',signal:options.signal??AbortSignal.timeout(15000),headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',Accept:'text/html,application/json'}});response={status:r.status,url:r.url,headers:Object.fromEntries(r.headers),html:await r.text()}}
  const r={...response,url:response.url??url,headers:response.headers??{},html:response.html??response.body??''};audit.originalResponses.push({url:r.url,status:r.status,headers:r.headers})
  const location=Object.entries(r.headers).find(([k])=>k.toLowerCase()==='location')?.[1]??''
  if([401,403,406,407,429,451].includes(r.status)||Object.entries(r.headers).some(([k,v])=>k.toLowerCase()==='cf-mitigated'&&v==='challenge')||/challenge-platform|<title>\s*Just a moment|\/sitecaptcha\.html/i.test(r.html+' '+location)){
   const error=Object.assign(failure('Public access denied'),{failureKind:'blocked_or_access_denied',status:r.status,url:r.url,headers:r.headers,originalResponse:r,nativeCollectionEvidence:audit});denied.set(origin,error);throw error
  }
  need(r.status===200&&r.url===url,'Unexpected original HTTP response '+r.status+' '+r.url);return r.html
 }
 const careersHtml=await read(CAREERS);assertCurrentEncompassHandoffs(careersHtml,CAREERS);const careers=readNativeDocument(careersHtml)
 need(careers.nodes(n=>n.tag==='title'&&/Work for us \| Careers at Encompass/.test(n.raw)).length===1,'Employer careers identity changed')
 need(careers.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD+'#js-careers-jobs-block'&&/Explore our latest vacancies/i.test(careers.text(n))).length>0,'Current active employer handoff absent')
 need(readCurrentFeedDeclaration(await read(BOARD))===FEED,'Current feed declaration changed')
 readEmptyFeed(await read(FEED));readEmptyFeed(await read(FEED))
 Object.assign(audit,{complete:true,globalTotal:0,indiaTotal:0,openingClosingMatch:true,lifecycleCleanupAllowed:true})
 const jobs=attachInventoryEvidence([],{status:'verified-empty',surface:FEED,firstParty:true,listingComplete:true,pagesFetched:2,reportedTotal:0,indiaFacetCount:0,verifiedAt:at,reason:'current-active-employer-handoff-unfiltered-pinpoint-feed-opening-and-closing-empty'})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});return jobs
}
