import {createHash} from 'node:crypto'
import {activeHead,activeRecruitmentNavigationDeclarations,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const ORIGIN='https://symphonylimited.com',PAGE=ORIGIN+'/careers/current-openings/',HI=ORIGIN+'/hi/careers-hi/current-openings-hi/'
const CLIENTS=[
 {id:'rb-js-js',path:'/wp-content/plugins/custom-theme-edits/js/rb-js.js',hash:'653d7ba98f0ee4d4b340f2d7bbc0216865cfc8fd1fc6da984e05493c007e63a5'},
 {id:'custom-js-js',path:'/wp-content/themes/customcode/assest/js/custom.js',hash:'9460dcae1322fe94ebf26a641287a59f2d526b4a93877c6cdde123bd09fc04bc'},
 {id:'loadMore-js',path:'/wp-content/themes/customcode/assest/js/loadmore.js',hash:'de6002b8a0c861b39713b91baa96ffe82c5953ec9658605c6b4240d2cb23402c'},
]
const COPY={
 [PAGE]:{heading:'Current Openings',intro:'Grow your career with our extraordinary Symphony team. Search for roles and opportunities that better suit your career path. We are excited to work with talented individuals like you!',contact:'Write to us with your resume at [email protected] and we’ll get in touch.',empty:'There are no current openings. Please check this space later.'},
 [HI]:{heading:'करेंट ओपनिंग्स',intro:'हमारी बेहतरीन सिम्फनी टीम के साथ अपने करियर को आगे बढ़ाएँ। ऐसे पदों और अवसरों की तलाश करें जो आपके करियर के रास्ते के लिए सबसे ज़्यादा उपयुक्त हों। हम आप जैसे प्रतिभाशाली लोगों के साथ काम करने के लिए उत्साहित हैं!',contact:'अपना रिज्यूमे हमें [email protected] पर भेजें और हम आपसे संपर्क करेंगे।',empty:'अभी कोई रिक्तियां नहीं हैं। कृपया बाद में फिर से देखें।'},
}
const SCOPE=new Set([PAGE,HI,...['','our-culture/','people-philosophy/','lifesymphony/'].map(path=>ORIGIN+'/careers/'+path),...['','our-culture-hi/','people-philosophy-hi/','lifesymphony-hi/'].map(path=>ORIGIN+'/hi/careers-hi/'+path)])
const sha=value=>createHash('sha256').update(value).digest('hex')
const current=(condition,message)=>{if(!condition)throw Error('Symphony current public inventory: '+message)}
const one=(nodes,label)=>{current(nodes.length===1,'one active '+label+' is required');return nodes[0]}
const bound=(value,fallback,max)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=max,'invalid source bound');return n}
// Inspect declared frames without treating their inert fallback as job content.
const hasActiveFrame=node=>node.activeFrame===true||!node.inert&&(node.children||[]).some(child=>typeof child==='object'&&hasActiveFrame(child))
const containsJobPosting=raw=>{
 let found=false
 JSON.parse(raw,(key,value)=>{if(key==='@type'&&(Array.isArray(value)?value:[value]).some(type=>typeof type==='string'&&/(?:^|[/#])JobPosting$/i.test(type)))found=true;return value})
 return found
}

function emptyPage(html,url){
 const doc=readNativeDocument(html),copy=COPY[url],titles=activeHead(html).titles
 current(titles.length===1&&titles[0]&&(url===HI||titles[0]==='Current Openings - Grow Your Career with Extraordinary Symphony Team'),'publisher title changed')
 current(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'publisher canonical').attrs.href===url,'publisher canonical changed')
 const main=one(doc.nodes(n=>n.tag==='main'&&n.attrs.id==='content'),'current openings main content')
 current(doc.text(main)===[copy.heading,copy.intro,copy.contact,copy.empty].join(' '),'complete current openings content changed')
 for(const [tag,value] of [['h1',copy.heading],['h6',copy.intro],['h4',copy.contact],['p',copy.empty]])one(doc.nodes(n=>n.tag===tag&&doc.text(n)===value,main),'published '+tag+' content')
 current(doc.nodes(n=>['iframe','form','button','input','select','script'].includes(n.tag),main).length===0,'unreviewed opening control or loader')
 const links=doc.nodes(n=>n.tag==='a',main)
 current(links.length===1&&links[0].attrs.href==='/cdn-cgi/l/email-protection'&&doc.text(links[0])==='[email protected]','opening scope contains an additional role/handoff')
 current(!hasActiveFrame(doc.nodes(()=>true)[0]),'additional embedded inventory is unreviewed')
 current(activeRecruitmentNavigationDeclarations(html).every(link=>SCOPE.has(link.href)),'additional recruitment navigation leaves scope unqualified')
 current(doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').every(n=>!containsJobPosting(n.raw)),'published JobPosting contradicts empty state')
 const other=url===PAGE?HI:PAGE,language=url===PAGE?'hi':'en'
 current(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='alternate'&&n.attrs.hreflang===language),'declared alternate openings page').attrs.href===other,'alternate inventory scope changed')
 for(const anchor of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const target=new URL(anchor.attrs.href,url);target.hash=''
  if(/\b(?:jobs?|careers?|openings?|vacancies|positions?|apply)\b/i.test(doc.text(anchor))||/\/(?:careers?(?:-hi)?|jobs?)(?:\/|$)/i.test(target.pathname)||/lever\.co|greenhouse|ashbyhq|myworkdayjobs/i.test(target.hostname))current(SCOPE.has(target.href),'additional recruitment handoff leaves scope unqualified')
 }
 const clients=CLIENTS.map(spec=>{
  const node=one(doc.nodes(n=>n.tag==='script'&&n.attrs.id===spec.id&&n.attrs.src),'declared '+spec.id+' controller'),target=new URL(node.attrs.src,url)
  current(target.origin===ORIGIN&&target.pathname===spec.path&&(!target.search||/^\?ver=\d+$/.test(target.search))&&!target.hash,'declared controller path changed')
  return {url:target.href,hash:spec.hash}
 })
 return {signature:doc.text(main),clients}
}

export async function runCurrentSymphony({fetchImpl=globalThis.fetch,signal,maxRequests,sourceTimeoutMs}={}){
 const limit=bound(maxRequests,20,24),timeout=AbortSignal.timeout(bound(sourceTimeoutMs,90000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const receipts=[],reviewed=new Set();let requests=0
 async function read(url){
  combined.throwIfAborted();current(++requests<=limit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'text/html,application/javascript','User-Agent':'JobverifyScraper/1.0'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status!==200){const error=buildHttpError(response,url);if([403,429].includes(response.status))error.abortRetries=true;await response.body?.cancel().catch(()=>{});throw error}
  current(!response.url||response.url===url,'HTTP response identity changed')
  const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=4*1024*1024,'response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString();receipts.push({url,status:200,bytes,sha256:sha(body)});return body
 }
 async function reviewedPage(url){
  const page=emptyPage(await read(url),url)
  // These current custom controllers handle navigation, products and media;
  // they do not load or filter vacancies. Check each actually declared version.
  for(const client of page.clients)if(!reviewed.has(client.url)){current(sha(await read(client.url))===client.hash,'unreviewed current page controller');reviewed.add(client.url)}
  return page.signature
 }
 const opening=await reviewedPage(PAGE),alternate=await reviewedPage(HI)
 current(await reviewedPage(PAGE)===opening&&await reviewedPage(HI)===alternate,'closing public inventory changed')
 const jobs=[],audit={source:'symphony',scope:'current-public-openings-page-and-declared-Hindi-alternate',nativeInventoryCount:0,indiaRecords:0,returnedJobs:0,heldRecords:[],languagesVerified:['en','hi'],observedInventoryComplete:true,qualifiedInventoryComplete:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:'verified-empty',surface:PAGE,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:false,pagesFetched:requests,reportedTotal:0,indiaFacetCount:0,verifiedAt:new Date().toISOString(),reason:'active-complete-public-empty-assertions-in-both-declared-languages+reviewed-current-controllers+matching-closing-pages'})
}
