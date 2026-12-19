import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,activeScripts,activeIframeDeclarations,activeRecruitmentNavigationDeclarations,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const ORIGIN='https://www.tradejini.com',PAGE=ORIGIN+'/careers',LIST_PAGE=PAGE+'/open-positions',INVENTORY=ORIGIN+'/api/jobs?status=open',CONTACT=ORIGIN+'/contactus'
const MAP='https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3888.7202172881985!2d77.58219307504021!3d12.925695287385441!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bae159f60769325%3A0xcf9694804d8fdb1c!2sTradejini!5e0!3m2!1sen!2sin!4v1730396310518!5m2!1sen!2sin'
const PLACE_ID='0x3bae159f60769325:0xcf9694804d8fdb1c'
const CAREER_CLIENT=[ORIGIN+'/_next/static/chunks/app/(home)/careers/page-b85203420a9b7796.js','94fe9a63d003e23f8c5905dfdc903bb419baefc9f960667e8cee98d3cec65b4a']
const LIST_CLIENT=[ORIGIN+'/_next/static/chunks/app/(home)/careers/open-positions/page-2eecf168d520698e.js','89af0bee61908b3146029949a1aa075e6c576e145aa482e279c3239588e1915a']
const DETAIL_CLIENTS=[
 [ORIGIN+'/_next/static/chunks/app/(home)/careers/open-positions/%5Bslug%5D/layout-f14adb852ffc2288.js','627bee80fc7af7bb5c30f2561f980082e85b53442f3f851d035f17e5f0aeb70f'],
 [ORIGIN+'/_next/static/chunks/app/(home)/careers/open-positions/%5Bslug%5D/page-f14a3edb221892ba.js','6872894f536ce90bdc077d27d44d602dd8cdc0369ac1e76c00567f8bdc02ebad'],
]
const sha=value=>createHash('sha256').update(value).digest('hex'),norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const current=(ok,message)=>{if(!ok)throw Error('TradeJini current native inventory: '+message)}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const bound=(value,fallback,max)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=max,'invalid source bound');return n}
const activeFrames=node=>(node.activeFrame===true?1:0)+(!node.inert?(node.children||[]).reduce((sum,child)=>sum+(typeof child==='object'?activeFrames(child):0),0):0)
const link=(href,base)=>{try{return new URL(href,base).href}catch{return null}}

function publisher(html,url,clients){
 const doc=readNativeDocument(html),root=doc.nodes(()=>true)[0],text=doc.text(root),roleLinks=[]
 current(activeHead(html).titles.join('|')==='Careers at Tradejini | Explore Opportunities & Join Our Team','active publisher title changed')
 // The current CS detail shell streams its footer after initial HTML. Employer
 // identity is established on the active corporate and listing pages; detail
 // URLs and both controllers must still be declared on that same origin.
 if(url===PAGE||url===LIST_PAGE)current(text.includes('TRADEJINI Financial Services Pvt Ltd'),'active employer identity missing')
 const declared=doc.nodes(n=>n.tag==='script'&&n.attrs.src).map(n=>link(n.attrs.src,url))
 current(clients.every(([client])=>declared.filter(src=>src===client).length===1),'declared current controller changed')
 current(activeFrames(root)===0&&activeIframeDeclarations(html).length===0&&activeRecruitmentNavigationDeclarations(html).length===0,'additional recruitment handoff is unreviewed')
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const href=link(node.attrs.href,url),label=doc.text(node);current(href,'invalid active link')
  if(node.attrs.href.startsWith('#')&&!/career|job|opening|\bapply\b|join our team|open positions/i.test(label))continue
  if(/opening (?:an )?account/i.test(label)&&!/career|job/i.test(label))continue
  if(/career|job|opening|\bapply\b|join our team|open positions/i.test(label)||/\/careers?(?:\/|$)/.test(new URL(href).pathname)){
   current(href===PAGE||href===LIST_PAGE||href.startsWith(LIST_PAGE+'/')&&/^[-a-z0-9]+$/.test(href.slice(LIST_PAGE.length+1)),'additional recruitment link is unreviewed: '+href)
  }
  if(href.startsWith(LIST_PAGE+'/'))roleLinks.push(href)
 }
 return {doc,text,roleLinks}
}

function listing(body){
 let rows;try{rows=JSON.parse(body)}catch{throw Error('TradeJini current native inventory: invalid native inventory JSON')}
 current(Array.isArray(rows),'unfiltered native inventory must be an array')
 for(const row of rows){
  current(plain(row)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(row.id)&&typeof row.slug==='string'&&/^[a-z0-9-]+$/.test(row.slug),'native listing identity missing')
  current(typeof row.title==='string'&&norm(row.title).length>=3&&typeof row.location==='string'&&norm(row.location)&&row.status==='open','native title/location/open status missing')
  current(typeof row.jobInfo==='string'&&typeof row.categoryName==='string'&&typeof row.typeName==='string','native listing fields missing')
  current(!Object.keys(row).some(key=>/^(?:next|nextPage|page|cursor|offset|hasMore|totalCount|more)$/i.test(key)),'unreviewed native pagination')
 }
 current(new Set(rows.map(row=>row.id)).size===rows.length&&new Set(rows.map(row=>row.slug)).size===rows.length,'duplicate native role identity')
 return rows
}

function fullDescription(value){
 current(typeof value==='string'&&value.trim().length>=600&&!/<\/?[a-z][^>]*>/i.test(value),'full native Markdown description missing or unreviewed markup')
 const lines=value.split(/\r?\n/),isHeading=line=>/^\s*(?:#{1,6}\s+.+|\*\*[^*]+\*\*)\s*$/.test(line)
 const labels=['Eligibility','Skills Required','Requirements']
 const start=lines.findIndex(line=>labels.includes(line.replace(/\*\*/g,'').replace(/^\s*#{1,6}\s+/,'').replace(/:\s*$/,'').trim()))
 current(start>=0,'required native criteria heading missing')
 let end=lines.findIndex((line,index)=>index>start&&isHeading(line));if(end<0)end=lines.length
 const criteria=lines.slice(start+1,end).map(line=>norm(line.replace(/^\s*-\s*/,''))).filter(line=>line.length>=20)
 current(criteria.length>=3&&criteria.join(' ').length>=200,'required native criteria are incomplete')
 return value.trim()
}

function mapOffice(html,officeAddress){
 // Read literal data only. The current employer itself embeds this exact place;
 // no Google script, geocoder, application method or inferred URL is executed.
 const blocks=activeScripts(html).filter(script=>script.includes('onEmbedLoad'))
 current(blocks.length===1,'declared map initialization missing or ambiguous')
 let program;try{program=parse(blocks[0],{ecmaVersion:'latest'})}catch{throw Error('TradeJini current native inventory: invalid declared map initialization')}
 const functions=program.body.filter(node=>node.type==='FunctionDeclaration'&&node.id.name==='onEmbedLoad')
 current(functions.length===1&&functions[0].params.length===0&&functions[0].body.body.length===1,'declared map callback changed')
 const call=functions[0].body.body[0]?.expression
 current(call?.type==='CallExpression'&&call.callee.type==='Identifier'&&call.callee.name==='initEmbed'&&call.arguments.length===1,'declared map data call changed')
 const literal=node=>{
  if(node?.type==='Literal')return node.value
  if(node?.type==='ArrayExpression')return node.elements.map(literal)
  throw Error('TradeJini current native inventory: declared map data must be literal')
 }
 const data=literal(call.arguments[0]),places=[]
 const visit=value=>{if(!Array.isArray(value))return;if(Array.isArray(value[0])&&value[0][0]===PLACE_ID)places.push(value);value.forEach(visit)}
 visit(data)
 current(places.length===1,'declared map place identity missing or ambiguous')
 const place=places[0],lines=['2nd Floor, Vasavi Square','75/757, 10th Main Rd, 4th Block, Jayanagar','Bengaluru, Karnataka 560011']
 current(place[1]==='Tradejini'&&JSON.stringify(place[2])===JSON.stringify(lines),'declared map employer or office address differs')
 current(place[0][1]==='2nd Floor, Tradejini, Vasavi Square, 75/757, 10th Main Rd, 4th Block, Jayanagar, Bengaluru, Karnataka 560011'
  &&place[13]===lines.join(', '),'declared map full office address differs')
 current(typeof place[7]==='string'&&place[7].replace(/\D/g,'')==='08040802660'&&Array.isArray(place[11])&&place[11][1]==='tradejini.com'
  &&new URL(place[11][0],'https://www.google.com').searchParams.get('q')===ORIGIN+'/','declared map employer website or phone differs')
 return {url:CONTACT,officeAddress,officeCity:'Bangalore',mapURL:MAP,mapPlaceId:PLACE_ID,mapAddress:lines.join(', '),mapCity:'Bengaluru',mapState:'Karnataka',postalCode:'560011',sourceNativeCountry:null,explicitOfficeCountry:null,country:'India',countryInferred:true,reason:'exact-current-employer-office-and-declared-map-city-state-postal-match'}
}

function qualify(body,row,observedDate,countryReview){
 let data;try{data=JSON.parse(body)}catch{throw Error('TradeJini current native inventory: invalid native detail JSON')}
 current(plain(data)&&data.id===row.id&&data.title===row.title&&data.location===row.location,'native listing/detail identity differs')
 current(data.status===row.status&&data.jobInfo===row.jobInfo&&data.jobContent===data.jobInfo,'native detail status or full content differs')
 for(const key of ['categoryName','typeName','levelName','experienceName','createdAt','updatedAt'])current(data[key]===row[key],'native listing/detail '+key+' differs')
 const description=fullDescription(data.jobInfo),conditions=[],sourceNativeCountry=/(?:^|,)\s*India\s*$/i.test(data.location)?'India':null
 const employers=[...description.matchAll(/^\*\*Company:\*\*\s*([^\r\n]+)$/gm)].map(match=>norm(match[1].replace(/\./g,'')).toLowerCase())
 current(employers.length<=1&&employers.every(name=>name==='tradejini financial services pvt ltd'),'native employer field contradicts the current corporate publisher')
 const officeMatches=/^(?:Bangalore|Bengaluru)(?:,\s*India)?$/i.test(norm(data.location))
 const country=sourceNativeCountry||(officeMatches?countryReview.country:null)
 const sourceCountryEvidence=sourceNativeCountry?{kind:'explicit-native-listing-and-detail-location-country',inferred:false,nativeLocation:data.location}
  :country?{kind:'current-employer-office-and-declared-map-city-state-postal-match',inferred:true,sourceNativeCountry:null,nativeLocation:data.location,officeURL:countryReview.url,officeAddress:countryReview.officeAddress,officeCity:countryReview.officeCity,mapURL:countryReview.mapURL,mapPlaceId:countryReview.mapPlaceId,mapAddress:countryReview.mapAddress,mapCity:countryReview.mapCity,mapState:countryReview.mapState,postalCode:countryReview.postalCode}:null
 if(!country)conditions.push('native-work-country-unknown-and-no-matching-current-employer-office')
 let walkInDate=null
 if(/walk[ -]in interview/i.test(description)){
  const date=description.match(/\*\*Date:\*\*\s*(?:[A-Za-z]+,\s*)?(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})\s*(?:\n|$)/)
  if(date){const months=['January','February','March','April','May','June','July','August','September','October','November','December'],month=months.findIndex(m=>m.toLowerCase()===date[2].toLowerCase());if(month>=0){const value=date[3]+'-'+String(month+1).padStart(2,'0')+'-'+date[1].padStart(2,'0');if(Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value)walkInDate=value}}
  if(!walkInDate)conditions.push('native-walk-in-date-unqualified')
  else if(walkInDate<observedDate)conditions.push('past-walk-in-date-conflicts-with-native-open-status')
 }
 const url=LIST_PAGE+'/'+row.slug
 const record={jobId:data.id,title:norm(data.title),sourceNativeTitle:data.title,location:data.location,sourceNativeCountry,country,sourceCountryEvidence,sourceEmployerVerified:true,sourceDetailComplete:true,description,sourceUrl:url,nativeStatus:data.status,postingDate:null,sourcePostingDate:null,sourcePostingDateField:null,sourceDateEvidence:{createdAt:data.createdAt,updatedAt:data.updatedAt,meaning:'native storage timestamps; neither is displayed or declared as a posting date'},closingDate:null,walkInDate,conditions}
 return record
}

export async function runCurrentTradeJini({fetchImpl=globalThis.fetch,signal,maxDetails,maxJobs,maxRequests,sourceTimeoutMs}={}){
 const detailLimit=bound(maxDetails,30,60),requestLimit=bound(maxRequests,80,140),jobLimit=maxJobs==null?null:bound(maxJobs,30,60)
 const timeout=AbortSignal.timeout(bound(sourceTimeoutMs,120000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const observedAt=new Date().toISOString(),receipts=[],jobs=[],heldRecords=[],recoveredRecords=[];let requests=0
 async function read(url){
  combined.throwIfAborted();current(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'text/html,application/json,application/javascript'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status!==200){const error=buildHttpError(response,url);if([403,429].includes(response.status))error.abortRetries=true;await response.body?.cancel().catch(()=>{});throw error}
  current(!response.url||response.url===url,'native HTTP response URL changed')
  const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=2*1024*1024,'response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString();receipts.push({url,method:'GET',status:200,bytes,sha256:sha(body)});return body
 }
 const careers=publisher(await read(PAGE),PAGE,[CAREER_CLIENT])
 current(careers.doc.nodes(n=>n.tag==='a'&&link(n.attrs.href,PAGE)===LIST_PAGE&&/open positions/i.test(careers.doc.text(n))).length>0,'active careers-to-listing link missing')
 current(sha(await read(CAREER_CLIENT[0]))===CAREER_CLIENT[1],'unreviewed current careers controller')
 const listPage=publisher(await read(LIST_PAGE),LIST_PAGE,[LIST_CLIENT])
 current(listPage.doc.nodes(n=>n.tag==='input'&&n.attrs.placeholder==='Search job title').length===1,'current unfiltered search surface missing')
 current(sha(await read(LIST_CLIENT[0]))===LIST_CLIENT[1],'unreviewed native list controller')
 const opening=listing(await read(INVENTORY));current(opening.length<=detailLimit,'native inventory exceeds detail bound')
 const declaredRoleURLs=new Set(opening.map(row=>LIST_PAGE+'/'+row.slug))
 const reconcileLinks=page=>current(page.roleLinks.every(url=>declaredRoleURLs.has(url)),'active native role link is absent from successful inventory')
 reconcileLinks(careers);reconcileLinks(listPage)
 current(careers.doc.nodes(n=>n.tag==='a'&&link(n.attrs.href,PAGE)===CONTACT&&/contact us/i.test(careers.doc.text(n))).length>0,'current employer contact declaration missing')
 const contactBody=await read(CONTACT),contact=readNativeDocument(contactBody),contactText=contact.text(contact.nodes(()=>true)[0])
 current(contactText.includes('Tradejini Financial Services Pvt Ltd')&&contactText.includes('Corporate Address')&&contactText.includes('Jayanagar, Bangalore'),'current employer office corroboration changed')
 const office=contactText.match(/Corporate Address\s+(.*?)\s+Registered Address/)?.[1]
 current(office?.replace(/[\s.,–-]/g,'')==='VasaviSquare2ndFloorNo75/75710thMainRoad4thBlockJayanagarBangalore560011'
  &&!contact.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'&&/addressCountry|countryName|countryCode/i.test(n.raw)).length,'office country evidence requires current review')
 const maps=activeIframeDeclarations(contactBody).filter(frame=>frame.href.startsWith('https://www.google.com/maps/'))
 current(maps.length===1&&maps[0].href===MAP,'current employer declared map identity changed')
 // The native role country remains absent. The exact employer street address,
 // matching job city, and employer-declared map's state/postal address support
 // an explicitly labeled inference; map locale and regulator footer are unused.
 const countryReview=mapOffice(await read(MAP),office)
 let controllersRead=false
 for(const row of opening){
  const url=LIST_PAGE+'/'+row.slug,html=await read(url)
  try{reconcileLinks(publisher(html,url,DETAIL_CLIENTS))}catch(error){heldRecords.push({jobId:row.id,title:norm(row.title),conditions:[error.message]});continue}
  if(!controllersRead){for(const [client,hash] of DETAIL_CLIENTS)current(sha(await read(client))===hash,'unreviewed native detail controller');controllersRead=true}
  const data=await read(ORIGIN+'/api/jobs/'+row.slug)
  try{
   const record=qualify(data,row,observedAt.slice(0,10),countryReview);recoveredRecords.push(record)
   if(record.conditions.length){heldRecords.push({jobId:row.id,title:record.title,conditions:record.conditions,walkInDate:record.walkInDate,nativeStatus:row.status});continue}
   jobs.push({source:'tradejini',company:'TradeJini',jobId:row.id,title:record.title,country:'India',countryCode:'IN',location:record.location,jobDescription:record.description,description:record.description,sourceUrl:url,jobUrl:url,link:url,applyUrl:url,companyCareerPage:PAGE,postingDate:null,sourcePostingDate:null,sourcePostingDateField:null,sourceDateEvidence:record.sourceDateEvidence,closingDate:null,employmentType:row.typeName,sourceCountryEvidence:record.sourceCountryEvidence,sourceNativeCountry:record.sourceNativeCountry,sourceEmployerVerified:true,sourceDetailComplete:true,sourceDescriptionComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:observedAt})
  }catch(error){if(combined.aborted||error.abortRetries||[403,429].includes(error.status))throw error;heldRecords.push({jobId:row.id,title:norm(row.title),conditions:[error.message]})}
 }
 const closing=listing(await read(INVENTORY));current(JSON.stringify(opening)===JSON.stringify(closing),'closing native inventory changed')
 if(jobLimit&&jobs.length>jobLimit)for(const job of jobs.splice(jobLimit))heldRecords.push({jobId:job.jobId,title:job.title,conditions:['source-result-bound-reached']})
 const complete=heldRecords.length===0
 for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
 const audit={source:'tradejini',scope:'current-declared-first-party-unfiltered-open-jobs-API',nativeInventoryCount:opening.length,recoveredRecords,heldRecords,countryReview,knownIndiaRecords:recoveredRecords.filter(r=>r.country==='India').length,indiaRecords:complete?jobs.length:null,unknownCountryRecords:recoveredRecords.filter(r=>r.country===null).length,returnedJobs:jobs.length,observedInventoryComplete:true,qualifiedInventoryComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),surface:PAGE,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:requests,reportedTotal:complete?jobs.length:opening.length,indiaFacetCount:audit.indiaRecords,verifiedAt:observedAt,reason:'declared-native-open-jobs-API-and-full-native-details; '+(complete?'complete-public-India-inventory':'country-or-native-role-qualification-held')})
}
