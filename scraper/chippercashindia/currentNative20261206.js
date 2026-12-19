import {createHash} from 'node:crypto'
import {activeHead,activeRecruitmentNavigationDeclarations,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const PAGE='https://www.chippercash.com/careers',LIST='https://www.chippercash.com/career-current-openings'
const SITE='63c81b0c3ad929013f062d70',CDN='https://cdn.prod.website-files.com/'+SITE+'/',FS='https://cdn.jsdelivr.net/npm/@finsweet/attributes-'
const SELECT=FS+'selectcustom@1/selectcustom.js',FILTER=FS+'cmsfilter@1/cmsfilter.js',CORE=FS+'cmscore@1/cmscore.js',CSS=CDN+'css/chipperstaging.webflow.shared.c0b8bc9ce.css'
const CHUNKS=['webflow.schunk.1a807f015b216e46.js','webflow.schunk.256e8781c570a6c3.js'].map(name=>CDN+'js/'+name)
const PAGE_CLIENT=CDN+'js/webflow.d45b0968.9b5360708a96d281.js',LIST_CHUNK=CDN+'js/webflow.schunk.2c2c83d71c9c4058.js',LIST_CLIENT=CDN+'js/webflow.44f77853.2215cc117dbda6a4.js'
const CLIENTS=[
 [SELECT,'8484a2a1479fbb9752e3ce7e4f4114ee8fce53be4d5967367cbbbcdca9e04dd0'],
 [FILTER,'cb214c44d76ed3b2d6ab77a887ba0012e339548d1df3395fa5793611e75c49b0'],
 [CORE,'f7c345246828b1e4207e8d61a69c108735afb37e0abe55cb135edd58448e1396'],
 [CSS,'6551a3254251a96b1e0be615fc35be14462b987a949e854c5f8a94b15fbd331a'],
 [CHUNKS[0],'9b27148fa19bfff7d8c640597bd7c2f634f9c8399f27443af364de3bfced2541'],
 [CHUNKS[1],'e03c332e2739777e78bcb17cb39ecccfbfba1e36f447d82fc0e971c8702e9117'],
 [LIST_CHUNK,'c32bce6604da4bf0d33df0a38737e9c1f203bbc72fb300e9b12528c457cb3cce'],
 [LIST_CLIENT,'ced4afa5687d31f446e7259aef2a3e5738fcadd050c0caf85468fabfb533c42d'],
 [PAGE_CLIENT,'99dc2e9e38af518345590ef130efdb396a6503791c726c46d3b966518b171bbe'],
]
const COMMON_SCRIPTS=['https://ajax.googleapis.com/ajax/libs/webfont/1.6.26/webfont.js','https://cdn.jsdelivr.net/gh/Flowappz/cookie-consent-cdn@v1.1.15/cookie-consent.js','https://cdn.announcekit.app/widget-v2.js','https://cdn.jsdelivr.net/gh/reshmalb17/cmp_script_V2@13232d2/consent.js','https://d3e54v103j8qbb.cloudfront.net/js/jquery-3.5.1.min.dc5e7f18c8.js?site='+SITE,'https://cookie-consent-cdn-prod.pages.dev/cookie-consent/3.0.22/cookie-consent.js',...CHUNKS]
const INLINE=['b48bcb984ff8b3d57d22eb17880f3f3f65ce1eef649282acaadabce151f42701','9a37601d1f5a5f2fba3b000694d4bf5e035c606d5485dd94e2997cbe2efe5c26','5881f1f23a05cbee318f008f0a9526e0f56a0e55c8deed81e98bead352c06d27','ae6b15a4ea791ff072edeecec5aa2d142a0cc56697ca6cfaf6a97d40c37d5ab3','3b4d3de8f0596921514dd2e953ceba6c27bad827399f0d6401ee59fc3c8d9ace']
const LIST_INLINE='0c2d21c9d46eedb01cdc19f53fbac9b9fb36ed39e090e259d54bf580ecc5970c'
const countries=new Map([['Ghana','GH'],['South Africa','ZA'],['Zambia','ZM'],['Zimbabwe','ZW'],['Rwanda','RW'],['Nigeria','NG'],['UK','GB'],['India','IN']])
const sha=value=>createHash('sha256').update(value).digest('hex'),norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const current=(ok,message)=>{if(!ok)throw Error('Chipper Cash current native inventory: '+message)}
const one=(nodes,label)=>{current(nodes.length===1,'one active '+label+' is required');return nodes[0]}
const bound=(value,fallback,max)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=max,'invalid source bound');return n}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const hasFrame=node=>node.activeFrame===true||!node.inert&&(node.children||[]).some(c=>typeof c==='object'&&hasFrame(c))
const nativeRole=url=>url.origin==='https://www.chippercash.com'&&/^\/career\/[a-z0-9-]+$/.test(url.pathname)&&!url.search&&!url.hash

function page(html,url,kind){
 const doc=readNativeDocument(html),root=doc.nodes(()=>true)[0],site=one(doc.nodes(n=>n.tag==='html'),'publisher document')
 current(site.attrs['data-wf-domain']==='chippercash.com'&&site.attrs['data-wf-site']===SITE,'configured corporate publisher changed')
 current(/\bChipper Cash\b/.test(doc.text(root)),'corporate publisher identity is missing')
 const title=kind==='careers'?'Give the World New Ways to Transact':kind==='listing'?'Your Finest Hours Await':null
 if(title){current(same(activeHead(html).titles,[kind==='careers'?'Give The World New Ways to Transact':title]),'publisher page title changed');current(doc.text(one(doc.nodes(n=>n.tag==='h1'),'publisher heading'))===title,'publisher heading changed')}
 current(!hasFrame(root),'additional embedded inventory is unreviewed')
 const expectedScripts=[...COMMON_SCRIPTS,...(kind==='listing'?[SELECT,FILTER,LIST_CHUNK,LIST_CLIENT]:[PAGE_CLIENT])].sort()
 current(same(doc.nodes(n=>n.tag==='script'&&n.attrs.src).map(n=>n.attrs.src).sort(),expectedScripts),'declared client set changed or is inert')
 current(same(doc.nodes(n=>n.tag==='script'&&!n.attrs.src).map(n=>sha(n.raw||'')).sort(),[...INLINE,...(kind==='listing'?[LIST_INLINE]:[])].sort()),'unreviewed inline controller')
 current(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='stylesheet'),'declared stylesheet').attrs.href===CSS,'declared stylesheet changed')
 const allowed=value=>{const target=new URL(value,url);return [PAGE,LIST].includes(target.href)||kind==='listing'&&nativeRole(target)||kind==='detail'&&target.href===url||target.href==='mailto:careers@chippercash.com'||target.origin===new URL(PAGE).origin&&target.pathname===new URL(url).pathname&&Boolean(target.hash)}
 current(activeRecruitmentNavigationDeclarations(html).every(link=>allowed(link.href)),'additional recruitment navigation changes scope')
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const href=node.attrs.href,target=new URL(href,url)
  const recruitmentLabel=/\b(?:jobs?|careers?|openings?|positions?|apply)\b/i.test(doc.text(node))
  if(href==='#'&&kind==='careers'&&doc.hasClass(node,'is--off')&&doc.text(node)==='See Current Openings')continue
  if(recruitmentLabel||!href.startsWith('#')&&/\/careers?(?:\/|$)|\/career-current-openings/.test(target.pathname)||/lever\.co|greenhouse|ashbyhq|myworkdayjobs/.test(target.hostname))current(allowed(href),'additional recruitment handoff changes scope')
 }
 if(kind==='careers')current(doc.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'#',url).href===LIST).length>=1,'active public inventory declaration missing')
 return doc
}

function listing(html){
 const doc=page(html,LIST,'listing')
 one(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Openings Available'),'openings heading')
 current(doc.nodes(n=>doc.hasClass(n,'w-pagination-wrapper')||doc.hasClass(n,'w-pagination-next')||doc.hasClass(n,'w-pagination-previous')||n.attrs['fs-cmsload-element']||n.attrs['fs-cmsload-mode']||['a','button'].includes(n.tag)&&/^(?:load more|show more|next)$/i.test(doc.text(n))).length===0,'unreviewed pagination or additional page loader')
 const selects=doc.nodes(n=>n.tag==='select');current(selects.length===2,'unreviewed listing filter')
 const options={}
 // These hidden native selects configure the current selectcustom controller;
 // they are filter configuration, never evidence that a role itself is visible.
 for(const [id,label] of [['Locations','All Location'],['Departments','All Department']]){
  const control=one(selects.filter(n=>n.attrs.id===id),'unfiltered '+id+' control'),values=doc.nodes(n=>n.tag==='option',control)
  current(values.length>0&&values[0].attrs.value===''&&doc.text(values[0])===label,'complete filter default missing')
  current(values.every((n,i)=>i===0||!Object.hasOwn(n.attrs,'selected')),'listing is filtered')
  options[id]=values.slice(1).map(n=>norm(n.attrs.value));current(new Set(options[id]).size===options[id].length,'duplicate filter value')
 }
 const categories=doc.nodes(n=>doc.hasClass(n,'career-category-wrapper')),departments=[],rows=[],seen=new Set()
 current(categories.length>0,'department inventory missing')
 for(const category of categories){
  const department=doc.text(one(doc.nodes(n=>n.tag==='h3'&&n.attrs['fs-cmsfilter-field']==='Department',category),'department heading'));departments.push(department)
  const collections=category.children.filter(n=>typeof n==='object'&&doc.hasClass(n,'w-dyn-list'))
  current(collections.length===2,'department CMS collections changed')
  const collection=collections[1],lists=doc.nodes(n=>doc.hasClass(n,'careers-wrapper')&&doc.hasClass(n,'w-dyn-items'),collection),empty=doc.nodes(n=>doc.hasClass(n,'w-dyn-empty'),collection)
  if(!lists.length){current(empty.length===1&&doc.text(empty[0])==='No items found.','department lacks an explicit complete empty assertion');continue}
  current(lists.length===1&&empty.length===0,'contradictory department listing')
  const items=doc.nodes(n=>doc.hasClass(n,'w-dyn-item'),lists[0]);current(items.length>0,'empty role collection is unqualified')
  for(const item of items){
   const card=one(doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'career-card'),item),'native role card'),url=new URL(card.attrs.href||'',LIST)
   current(nativeRole(url)&&!seen.has(url.href),'invalid or duplicate role identity');seen.add(url.href)
   const title=doc.text(one(doc.nodes(n=>doc.hasClass(n,'career-title'),card),'native role title')),location=doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-location-wrapper'),card),'native role location'))
   current(title.length>=3&&location,'native title or location missing');rows.push({url:url.href,title,location,department})
  }
 }
 current(same(departments,options.Departments),'unaccounted or hidden department scope')
 const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href&&nativeRole(new URL(n.attrs.href,LIST)))
 current(links.length===rows.length&&links.every(n=>seen.has(new URL(n.attrs.href,LIST).href)),'unassigned native role outside the complete collections')
 return {departments,locationOptions:options.Locations,rows}
}

function nativeDetail(html,row,now){
 const doc=page(html,row.url,'detail'),site=one(doc.nodes(n=>n.tag==='html'),'native detail document')
 current(site.attrs['data-wf-item-slug']===new URL(row.url).pathname.split('/').at(-1),'native detail identity differs')
 current(doc.text(one(doc.nodes(n=>n.tag==='h1'&&doc.hasClass(n,'career_h1')),'native role title'))===row.title,'listing and native title differ')
 current(doc.text(one(doc.nodes(n=>doc.hasClass(n,'job_location')),'native role location'))===row.location,'listing and native country differ')
 const content=one(doc.nodes(n=>doc.hasClass(n,'w-richtext')),'full native description'),description=doc.text(content)
 current(description.length>=1000&&/Chipper Cash was founded in 2018/.test(description)&&/Chipper Cash is proud to be an Equal Opportunity Employer/.test(description),'native hiring publisher or full description changed')
 const countryCode=countries.get(row.location);current(countryCode,'native role country is unknown')
 const locationParagraph=one(doc.nodes(n=>n.tag==='p'&&/^This role is based in /.test(doc.text(n)),content),'explicit local residence requirement')
 const country=row.location.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),locationText=doc.text(locationParagraph)
 current(new RegExp('^This role is based in '+country+' and follows a hybrid work arrangement\\s*\\. Candidates must be currently residing in '+country+' and able to collaborate with both local and remote teams\\.$').test(locationText),'country or mandatory residence/remote eligibility is unqualified')
 const criteria=one(doc.nodes(n=>n.tag==='p'&&doc.text(n)==='Requirements',content),'native required criteria heading'),children=content.children.filter(n=>typeof n==='object'),requirements=children[children.indexOf(criteria)+1]
 current(requirements?.tag==='ul'&&doc.nodes(n=>n.tag==='li',requirements).length>=2&&doc.text(requirements).length>=100,'full required criteria missing')
 const deadlines=[...description.matchAll(/send in your application to careers@chippercash\.com by (\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]+) (\d{4})\s*\./g)]
 let closingDate=null
 current(deadlines.length<=1,'ambiguous native deadline')
 if(deadlines.length){const [,day,month,year]=deadlines[0],months=['January','February','March','April','May','June','July','August','September','October','November','December'],monthIndex=months.indexOf(month),iso=year+'-'+String(monthIndex+1).padStart(2,'0')+'-'+day.padStart(2,'0');current(monthIndex>=0&&Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso,'invalid explicit native deadline');closingDate=iso}
 else current(!/send in your application to careers@chippercash\.com by\b/.test(description),'unparsed explicit native deadline')
 return {countryCode,location:row.location,kind:'matching-native-country-and-mandatory-local-residence',residenceRequirement:locationText,detailUrl:row.url,closingDate,expired:closingDate?Date.parse(closingDate)+86400000<=now:null}
}

export async function runCurrentChipperCash({fetchImpl=globalThis.fetch,signal,maxDetails,maxRequests,sourceTimeoutMs}={}){
 const detailLimit=bound(maxDetails,40,100),requestLimit=bound(maxRequests,55,120),timeout=AbortSignal.timeout(bound(sourceTimeoutMs,90000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const jobs=[],receipts=[],heldRecords=[],foreignCountryEvidence=[];let requests=0,indiaRecords=0,foreignRecords=0
 async function read(url,redirected=false){
  combined.throwIfAborted();current(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',credentials:'omit',redirect:'manual',headers:{Accept:'text/html,application/javascript,text/css','User-Agent':'JobverifyScraper/1.0'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status===301){
   const location=response.headers.get('location');await response.body?.cancel().catch(()=>{})
   current(!redirected&&url.startsWith('https://www.chippercash.com/')&&location&&new URL(location,url).href===url.replace('https://www.chippercash.com/','https://chippercash.com/'),'unreviewed redirect destination or chain')
   receipts.push({url,status:301,location:new URL(location,url).href});return read(new URL(location,url).href,true)
  }
  if(response.status!==200){const error=buildHttpError(response,url);if([403,429].includes(response.status))error.abortRetries=true;await response.body?.cancel().catch(()=>{});throw error}
  current(!response.url||response.url===url,'response URL changed');const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=4*1024*1024,'response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString();receipts.push({url,status:200,bytes,sha256:sha(body)});return body
 }
 page(await read(PAGE),PAGE,'careers');const opening=listing(await read(LIST));current(opening.rows.length<=detailLimit,'native detail bound reached')
 // The current filter/core reads direct CMS children; pagination is discovered
 // only from declared next/previous controls. No such controls or CMS loader
 // exist in the qualified page. The reviewed CSS exposes cards and locations.
 for(const [url,hash] of CLIENTS)current(sha(await read(url))===hash,'reviewed client or stylesheet changed')
 for(const row of opening.rows){
  const html=await read(row.url)
  try{const evidence=nativeDetail(html,row,Date.now())
   if(evidence.countryCode==='IN'){indiaRecords++;heldRecords.push({url:row.url,title:row.title,reason:'New India role requires a reviewed native posting-date contract; the current detail template supplies no posting date.'})}
   else{foreignRecords++;foreignCountryEvidence.push({url:row.url,title:row.title,...evidence})}
  }catch(error){if(combined.aborted||error.abortRetries)throw error;heldRecords.push({url:row.url,title:row.title,reason:error.message})}
 }
 const closing=listing(await read(LIST));current(same(opening,closing),'closing native inventory changed')
 const complete=heldRecords.length===0&&indiaRecords===0
 const audit={source:'chippercashindia',scope:'configured-global-Chipper-Cash-public-careers-with-India-country-filter',publisher:'Chipper Cash',nativeInventoryCount:opening.rows.length,indiaRecords:complete?0:null,knownIndiaRecords:indiaRecords,foreignRecords,departments:opening.departments,detailsRead:opening.rows.length,foreignCountryEvidence,heldRecords,returnedJobs:0,observedInventoryComplete:true,qualifiedInventoryComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?'verified-empty':'coverage-gap',surface:PAGE,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:requests,reportedTotal:complete?0:null,indiaFacetCount:audit.indiaRecords,verifiedAt:new Date().toISOString(),reason:'current-declared-complete-CMS-collections-and-native-country-residence; '+(complete?'complete-public-India-inventory':'native-records-held')})
}
