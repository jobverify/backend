import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const HOME='https://www.lumber.com/',CAREERS=HOME+'careers',BOARD='https://americaninternationalforestproductsllc.applytojob.com/apply'
const EMPLOYER_ADDRESS='15353 SW Sequoia Pkwy #190, Portland, OR 97224'
const failure=message=>Object.assign(Error('Lumber current public inventory: '+message),{softFailure:true,abortRetries:true,failureKind:'parser_or_contract_error',lifecycleCleanupAllowed:false})
const need=(ok,message)=>{if(!ok)throw failure(message)}
const roleUrl=value=>{try{const u=new URL(value,BOARD);return u.origin===new URL(BOARD).origin&&/^\/apply\/[A-Za-z0-9]{10}\/[^/]+$/.test(u.pathname)&&!u.username&&!u.password?u.origin+u.pathname:null}catch{return null}}
export function assertCurrentLumberHandoffs(html,surface){
 const d=readNativeDocument(html)
 const reviewedMedia=n=>surface===HOME&&isDeepStrictEqual(n.attrs,{class:'XEILsR','data-src':'https://static.parastorage.com/services/editor-elements-library/dist/siteAssets/media/Carousel.b605841e.html?compId=comp-mcw6vv5j7&deviceType=desktop&locale=en&viewMode=site&imageSizingStrategy=fit',scrolling:'no'})
 const embedded=n=>n.activeFrame===true?!reviewedMedia(n):!n.inert&&(['object','embed'].includes(n.tag)||n.children.some(c=>typeof c!=='string'&&embedded(c)))
 need(!embedded(d.nodes(n=>n.tag==='root')[0]),'Additional embedded recruiting/navigation surface')
 need(!d.nodes(n=>['iframe','object','embed','base'].includes(n.tag)||Object.hasOwn(n.attrs,'srcdoc')||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']||'')).length,'Additional embedded recruiting/navigation surface')
 for(const n of d.nodes(n=>Object.keys(n.attrs).some(k=>/^on/i.test(k)))){
  const events=Object.keys(n.attrs).filter(k=>/^on/i.test(k))
  need(events.length===1&&events[0]==='onload'&&n.tag==='script'
   &&/^https:\/\/static\.parastorage\.com\/unpkg\/(?:react@18\.3\.1\/umd\/react\.production\.min\.js|react-dom@18\.3\.1\/umd\/react-dom\.production\.min\.js|lodash@4\.18\.1\/lodash\.min\.js)$/.test(n.attrs.src||'')
   &&/^resolveExternalsRegistryModule\('(?:react|reactDOM|lodash)'\)$/.test(n.attrs.onload),'Unreviewed active navigation or recruitment handoff')
 }
 for(const a of d.nodes(n=>n.tag==='a'&&/job|career|recruit|apply|vacanc|opening/i.test((n.attrs.href||'')+' '+d.text(n)))){
  const u=new URL(a.attrs.href||'',surface),base=u.origin+u.pathname.replace(/\/$/,'')
  need(u.href===CAREERS||u.href==='https://info.jazzhr.com/job-seekers.html'||u.hash==='#job-description'&&u.origin+u.pathname===surface
   ||['https://americaninternationalforestproductsllc.applytojob.com/apply','http://americaninternationalforestproductsllc.applytojob.com/apply'].includes(base)&&!u.search&&!u.hash
   ||roleUrl(u.href),'Additional active recruitment handoff outside configured inventory')
 }
 return true
}
export function readCurrentLumberBoard(html){
 assertCurrentLumberHandoffs(html,BOARD)
 const d=readNativeDocument(html),containers=d.nodes(n=>n.tag==='ul'&&d.hasClass(n,'list-group'))
 need(d.nodes(n=>n.tag==='title'&&n.raw.trim()==='American International Forest Products, LLC. - Career Page').length===1&&containers.length===1,'Active board identity/list missing')
 const children=containers[0].children.filter(n=>typeof n!=='string'),rows=d.nodes(n=>n.tag==='li'&&d.hasClass(n,'list-group-item'),containers[0]),jobs=[]
 need(rows.length>0&&rows.length<=50&&children.length===rows.length&&children.every(n=>n.tag==='li'&&d.hasClass(n,'list-group-item')&&!n.inert),'Unqualified board rows prevent complete inventory')
 for(const row of rows){
  const headings=d.nodes(n=>n.tag==='h3',row),links=headings.flatMap(n=>d.nodes(x=>x.tag==='a'&&x.attrs.href,n)),locations=d.nodes(n=>n.tag==='ul'&&d.hasClass(n,'list-group-item-text'),row)
  need(links.length===1&&locations.length===1,'Native role identity/location missing')
  const url=roleUrl(links[0].attrs.href),title=d.text(links[0]),location=d.text(locations[0])
  need(url&&title&&location==='Portland, OR','Unreviewed native role URL or country/location')
  jobs.push({jobId:new URL(url).pathname.split('/')[2],title,location,city:'Portland',country:'United States',sourceNativeCountry:null,sourceNativeState:'OR',sourceCountryEvidence:{kind:'inferred-from-current-employer-address',surface:CAREERS,address:EMPLOYER_ADDRESS,employerLocation:'Based in Portland, Oregon',reason:'Native Portland, OR matches the current employer Portland, Oregon office and Oregon ZIP 97224'},sourceUrl:url,applyUrl:url})
 }
 const allLinks=[...new Set(d.nodes(n=>n.tag==='a'&&roleUrl(n.attrs.href)).map(n=>roleUrl(n.attrs.href)))].sort(),rowLinks=jobs.map(j=>j.sourceUrl).sort()
 need(new Set(rowLinks).size===rowLinks.length&&isDeepStrictEqual(allLinks,rowLinks),'Native role links are missing from the board inventory')
 need(!d.nodes(n=>n.attrs.rel==='next'||['a','button'].includes(n.tag)&&/^(?:next|load more|show more)$/i.test(d.text(n))).length,'Additional native inventory page/control present')
 return jobs
}
export function readCurrentLumberDetail(html,job){
 const d=readNativeDocument(html),titles=d.nodes(n=>/^h[1-3]$/.test(n.tag)&&d.text(n)===job.title),descriptions=d.nodes(n=>n.attrs.id==='job-description')
 need(titles.length===1&&descriptions.length===1,'Role detail title or native description changed')
 need(d.nodes(n=>n.tag==='title'&&n.raw.includes('American International Forest Products, LLC.')).length===1,'Role employer identity changed')
 need(d.nodes(n=>n.tag==='form'&&n.attrs.id==='form_submit_new_resume'&&n.attrs.action===job.sourceUrl).length===1,'Current native role application control changed')
 const text=d.text(descriptions[0]);need(text.length>500&&/(?:experience|qualifications|skills|looking for|requirements|who you are)/i.test(text),'Native full role criteria missing')
 const location=d.nodes(n=>n.attrs.title==='Location').map(d.text)
 need(location.length===1&&location[0]===job.location,'Native detail location contradicts listing')
 const type=d.nodes(n=>n.attrs.title==='Type').map(d.text),experience=d.nodes(n=>n.attrs.title==='Experience').map(d.text)
 return{jobDescription:text,sourceDescription:text,sourceDetailComplete:true,sourceDetailStatus:'full',employmentType:type.length===1?type[0]:null,experienceRequired:experience.length===1?experience[0]:null,nativeEmployerName:'American International Forest Products, LLC.'}
}
export async function runCurrentLumber(options={}){
 const at=(typeof options.now==='function'?options.now():options.now)??new Date().toISOString(),audit={source:'lumber',originalResponses:[],complete:false},denied=new Map()
 const read=async url=>{
  options.signal?.throwIfAborted();const origin=new URL(url).origin;if(denied.has(origin))throw denied.get(origin)
  let response
  if(options.fetchPage)response=await options.fetchPage(url)
  else{const r=await fetch(url,{method:'GET',redirect:'manual',credentials:'omit',signal:options.signal??AbortSignal.timeout(15000),headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',Accept:'text/html'}});response={status:r.status,url:r.url,headers:Object.fromEntries(r.headers),html:await r.text()}}
  const r={...response,url:response.url??url,headers:response.headers??{},html:response.html??response.body??''};audit.originalResponses.push({url:r.url,status:r.status,headers:r.headers})
  const location=Object.entries(r.headers).find(([k])=>k.toLowerCase()==='location')?.[1]??''
  if([401,403,406,407,429,451].includes(r.status)||Object.entries(r.headers).some(([k,v])=>k.toLowerCase()==='cf-mitigated'&&v==='challenge')||/challenge-platform|<title>\s*Just a moment|\/sitecaptcha\.html/i.test(r.html+' '+location)){
   const error=Object.assign(failure('Public access denied'),{failureKind:'blocked_or_access_denied',status:r.status,url:r.url,headers:r.headers,originalResponse:r,nativeCollectionEvidence:audit});denied.set(origin,error);throw error
  }
  need(r.status===200&&r.url===url,'Unexpected original HTTP response '+r.status+' '+r.url);return r.html
 }
 const homeHtml=await read(HOME);assertCurrentLumberHandoffs(homeHtml,HOME);const home=readNativeDocument(homeHtml);need(home.nodes(n=>n.tag==='title'&&/^Home \| American International/.test(n.raw)).length===1&&home.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'',HOME).href===CAREERS&&home.text(n)==='Careers').length>0,'Current employer homepage/handoff changed')
 const careersHtml=await read(CAREERS);assertCurrentLumberHandoffs(careersHtml,CAREERS);const careers=readNativeDocument(careersHtml),careerText=careers.text(careers.nodes(n=>n.tag==='root')[0])
 need(careers.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD&&/apply/i.test(careers.text(n))).length>0&&/Based in Portland, Oregon/.test(careerText)&&careerText.includes(EMPLOYER_ADDRESS),'Current employer board handoff or reviewed geography changed')
 const listings=readCurrentLumberBoard(await read(BOARD)),ids=new Set(listings.map(j=>j.sourceUrl))
 need(careers.nodes(n=>n.tag==='a'&&roleUrl(n.attrs.href)).every(n=>ids.has(roleUrl(n.attrs.href))),'Employer advertises a role absent from its board')
 const jobs=[]
 for(const listing of listings)jobs.push({...listing,...readCurrentLumberDetail(await read(listing.sourceUrl),listing),source:'lumber',company:'Lumber',link:listing.applyUrl,scrapedAt:at,companyCareerPage:CAREERS,companyDomain:'lumber.com',atsPlatform:'official-careers-page-plus-applytojob-board'})
 need(isDeepStrictEqual(readCurrentLumberBoard(await read(BOARD)),listings),'Opening and closing native inventories differ')
 Object.assign(audit,{complete:true,globalTotal:listings.length,indiaTotal:0,fullDescriptions:jobs.length,openingClosingMatch:true,lifecycleCleanupAllowed:true})
 attachInventoryEvidence(jobs,{status:'complete-inventory',surface:BOARD,firstParty:true,listingComplete:true,pagesFetched:2,reportedTotal:listings.length,indiaFacetCount:0,verifiedAt:at,reason:'current-employer-declared-unpaginated-board-all-native-roles-and-full-details-opening-closing-match'})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});return jobs
}
