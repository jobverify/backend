import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {readNativeDocument,activeHead,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {CORPORATE_CAREERS_URL,BRAND_ALIAS_URL} from './publishedLinkedIn.js'

const ORIGIN='https://careers.renew.com'
export const OFFICIAL_LISTING_URL=ORIGIN+'/search/?createNewAlert=false&q=&locationsearch='
const CLIENT_PATH='/platform/js/j2w/min/j2w.searchResults.min.js'
const CLIENTS=new Set([ORIGIN+CLIENT_PATH+'?h=2fd162d1',ORIGIN+CLIENT_PATH+'?h=c15e5bcb'])
// Both observed declarations serve the same complete reviewed client,
// including GET method, unfiltered query,
// startrow calculation, append behavior, and terminal count comparison.
const CLIENT_SHA='3f866be28d14d1b31eb3420fae10074d99f5de8c5d398f40d94cece392985569'
const fail=(ok,message,evidence={})=>{if(!ok)throw Object.assign(Error('ReNew official contract: '+message),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false},evidence)}
const one=(nodes,label)=>{fail(nodes.length===1,'unique '+label);return nodes[0]}
const has=(node,name)=>(node.attrs.class||'').split(/\s+/).includes(name)
const descendants=node=>node.inert?[]:[node,...node.children.filter(child=>typeof child==='object').flatMap(descendants)]
const sha=value=>createHash('sha256').update(value).digest('hex')
const absolute=value=>new URL(value,ORIGIN).href
const CATEGORY_PATHS=new Set([
  '/go/Business-Development-Jobs/622944/', '/go/Communication-and-Sustainability-Jobs/623544/',
  '/go/Corporate-Planning-and-Strategy-Jobs/623044/', '/go/Engineering-and-Technology-Jobs/623144/',
  '/go/Finance-Jobs/623744/', '/go/HR%2C-Admin-and-Security-Jobs/623844/', '/go/IT-&-Digital-Jobs/623244/',
  '/go/Manufacturing-Jobs/623444/', '/go/Project-Development-and-Execution-Jobs/623344/',
  '/go/Supply-Chain-and-Quality-Jobs/623644/', '/topjobs/', '/viewalljobs/', '/',
  '/content/location/?locale=en_US',
])
const recruiting=value=>/careers?|recruit|vacan|openings?|positions?|\bjobs?\b|opportunit|apply/i.test(value)
function navigationScope(html,url,rows){
  const doc=readNativeDocument(html),root=one(doc.nodes(node=>node.tag==='root'),'document root')
  // The brand announcement embeds this reviewed non-recruiting video. Iframe
  // fallback text and srcdoc must not hide a newly introduced job inventory.
  const frames=node=>{
    if(node.activeFrame){
      fail(url===BRAND_ALIAS_URL&&node.attrs.src==='https://www.youtube.com/embed/EUvqZ32bsmY'&&!Object.hasOwn(node.attrs,'srcdoc'),'unreviewed active recruitment frame')
      return
    }
    if(node.inert)return
    for(const child of node.children)if(typeof child==='object')frames(child)
  }
  frames(root)
  fail(!doc.nodes(node=>node.tag==='link'&&/(?:rss|atom)\+xml/i.test(node.attrs.type||'')).length,'new recruiting feed handoff')
  const roleURLs=new Set(rows.map(row=>row.url)),applyURLs=new Set(rows.map(row=>ORIGIN+'/talentcommunity/apply/'+row.id+'/?locale=en_US'))
  const links=[]
  for(const node of doc.nodes(node=>['a','button'].includes(node.tag))){
    const href=node.attrs.href||'',label=doc.text(node)+' '+(node.attrs['aria-label']||'')+' '+(node.attrs.title||'')
    if(!recruiting(href+' '+label))continue
    fail(!Object.keys(node.attrs).some(key=>/^on/i.test(key)),'unreviewed active recruiting navigation handler')
    if(!href||href.startsWith('#'))continue
    const target=new URL(href,url)
    // The retained Returnship paragraph offers this misspelled inline website
    // reference as an alternative to its normal own-role Apply control. It is
    // not a second listing/feed. Preserve it in the description; never rewrite
    // it, fetch it as an inventory, or generalize this exception to other links.
    const inlineReference=url===ORIGIN+'/job/Kolind-ka-Bas-Returnship-2026-KA/59495144/'
      &&target.href==='https://www.careers.renew.com/'&&doc.text(node)==='www.careers.renew.com'
      &&doc.nodes(part=>part.attrs.itemprop==='description').some(description=>descendants(description).some(part=>part.tag==='p'
        &&sha(doc.text(part))==='1fce0c59607882158f0f8f37993ce1ef8044708e7d0160d84cae40096664e33d'&&descendants(part).includes(node)))
    const native=target.origin===ORIGIN&&!target.hash&&!target.username&&!target.password
      &&(CATEGORY_PATHS.has(target.pathname+target.search)||roleURLs.has(target.href)||applyURLs.has(target.href))
    const corporate=[CORPORATE_CAREERS_URL,'https://www.renew.com/renews-programs'].includes(target.href)
    fail(native||corporate||inlineReference,'unreviewed recruiting navigation handoff '+target.href)
    links.push(target.href)
  }
  for(const form of doc.nodes(node=>node.tag==='form')){
    const action=new URL(form.attrs.action||'',url),method=(form.attrs.method||'get').toLowerCase()
    const search=method==='get'&&action.href===ORIGIN+'/search/'&&form.attrs.name==='keywordsearch'
    const subscription=method==='post'&&form.attrs.name==='emailsubscribe'&&rows.some(row=>url===row.url&&action.href===ORIGIN+'/talentcommunity/subscribe/?locale=en_US&jobid='+row.id)
    fail(search||subscription,'unreviewed recruiting form navigation')
  }
  return [...new Set(links)].sort()
}
// Exact current company/values blocks, reviewed against the complete retained
// description of 59119444 and the boilerplate-only 57064644. Removing these is
// solely a criteria-presence check: the returned description remains complete.
const COMPANY_BLOCKS=new Set([
  '3882a348f9e2012eae41fa5fcf8b92b47cc513c05e8d7edbf4a562f548c33b6a', // Working @ Renew
  '823202df3f78eda4df073979f00a8471362743db2ffe9309233411e253a44be4', // About Company
  '07745120eb54aa924f1e41bc1511cc868c20a3b6452a572812c0a454fc873323', // company introduction
  '9fbb766c73fa200d439929ac7d7fb64afe804bbbed602c4608437b809a887b92', // ReNew Values
  'cf9da59885848f8d391f109b10fe90385f93305f278af74725732369576742c6', // PIONEER
  '69beb46a16cfa2d08419dc8ef94c42f95266527976525d30f921ed8107a58bd8',
  'bf1ae767260f343732e98cc85ab2614cfd6229f58d1b46e882c7e7575e0ef5fd', // RESPONSIBLE
  '3a775afbac46c62a92ea58d3ced8e05dc3653f46e6a1032501d68ea611537478',
  'b85be6c206645aa4ad9156bc2b7350fb94e6b67c81f82e7e00f74973f3395c0b', // EXCELLENCE
  '25358df1c4071b77d8da66dadd8e6f4785b169e74fea454b6f2607470459ddb6',
  'fbbd8d8a8e024b0cc4e44283c83302dd07554bb1b5ed3e0e1a2d635e93883a8a', // PARTNER
  '657812a32a896f964566f2ac8a2e99a64a29b7de22a41bef3eadb014d1981ea1',
  '172aec6351782bf8cc5d1e62a8638d283f13b873d264561e1a1567c56f131292', // equal opportunity
])
const criteriaPresence=(node,doc)=>{
  if(typeof node==='string')return node
  if(node.inert||COMPANY_BLOCKS.has(sha(doc.text(node))))return ''
  return node.children.map(child=>criteriaPresence(child,doc)).join(' ').replace(/\s+/g,' ').trim()
}
const addressCountry=value=>{
  const parts=String(value||'').trim().split(',').map(value=>value.trim())
  if(/^\d{6}$/.test(parts.at(-1)))parts.pop()
  return nativeCountryName(parts.at(-1))
}
const canonical=doc=>one(doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical'),'canonical').attrs.href
const field=(nodes,doc,name)=>{
  const matches=nodes.filter(node=>node.attrs.id?.endsWith('section-'+name+'-value')||has(node,'section-'+name+'-value'))
  const values=[...new Set(matches.map(node=>doc.text(node)))]
  fail(values.length<=1,'conflicting responsive listing '+name+' fields')
  return values[0]||null
}
function listingRows(html,start,count){
  const doc=readNativeDocument(html),tiles=doc.nodes(node=>node.tag==='li'&&has(node,'job-tile'))
  fail(tiles.length===count,'pagination page row count')
  return tiles.map((tile,index)=>{
    fail(tile.attrs['data-row-index']===String(start+index+1),'pagination row index')
    const url=absolute(tile.attrs['data-url']),parsed=new URL(url),id=parsed.pathname.match(/^\/job\/[^/]+\/(\d+)\/$/)?.[1]
    fail(parsed.origin===ORIGIN&&id&&!parsed.search&&!parsed.hash,'native listing role URL identity')
    const nodes=descendants(tile),links=nodes.filter(node=>node.tag==='a'&&has(node,'jobTitle-link'))
    fail(links.length>0&&links.every(node=>absolute(node.attrs.href)===url),'native title URL binding')
    const titles=[...new Set(links.map(node=>doc.text(node)))]
    fail(titles.length===1&&titles[0],'native listing title')
    return{id,url,title:titles[0],country:field(nodes,doc,'country'),city:field(nodes,doc,'city'),state:field(nodes,doc,'state'),department:field(nodes,doc,'dept'),businessUnit:field(nodes,doc,'businessunit')}
  })
}
function listingConfig(html){
  const doc=readNativeDocument(html)
  fail(isDeepStrictEqual(activeHead(html).titles,['ReNew Jobs'])&&canonical(doc)===ORIGIN+'/search/','current official listing identity')
  const form=one(doc.nodes(node=>node.tag==='form'&&node.attrs.name==='keywordsearch'),'unfiltered search form')
  fail(form.attrs.method==='get'&&form.attrs.action==='/search/','public search form method and action')
  for(const name of ['q','locationsearch']){
    const input=one(descendants(form).filter(node=>node.tag==='input'&&node.attrs.name===name),'unfiltered '+name)
    fail(!input.attrs.value,'filtered search is not a complete current board observation')
  }
  const program=one(doc.nodes(node=>node.tag==='script'&&!node.attrs.src&&node.raw.includes('j2w.SearchResults.init(')),'pagination initializer').raw
  const normalized=program.replace(/\s+/g,'')
  const match=normalized.match(/^\/\/<!\[CDATA\[\$\(function\(\)\{j2w\.SearchResults\.init\(\{apiEndpoint:"tile-search-results",searchQuery:"\?q=&sortColumn=referencedate&sortDirection=desc",searchResults:"",lblSearchResultsBlank:"Searchresultsfor",tileSearchResultsText:"Showing\{0\}to\{1\}of\{2\}Jobs",tileSearchExplainationText:"UsetheTabkeytonavigatetheJobList\.Selecttoviewthefulldetailsofthejob\.",jobRecordsPerPage:parseInt\("(\d+)"\),jobRecordsFound:parseInt\("(\d+)"\)\}\);\}\);\/\/\]\]>$/)
  fail(match,'complete current pagination initializer')
  const pageSize=Number(match[1]),total=Number(match[2])
  fail(pageSize===10&&Number.isSafeInteger(total)&&total>0&&total<=200,'bounded native listing count; zero requires separate empty proof')
  const clients=doc.nodes(node=>{
    if(node.tag!=='script'||!node.attrs.src)return false
    try{return new URL(node.attrs.src,ORIGIN).pathname===CLIENT_PATH}catch{return false}
  })
  fail(clients.length===1&&CLIENTS.has(absolute(clients[0].attrs.src)),'declared native pagination client')
  return{pageSize,total,clientURL:absolute(clients[0].attrs.src)}
}
function authority(html,alias){
  const doc=readNativeDocument(html)
  fail(isDeepStrictEqual(activeHead(html).titles,['Growth Opportunities | Work With Us | ReNew']),'corporate careers identity')
  const handoffs=doc.nodes(node=>node.tag==='a'&&/^Apply Now$/i.test(doc.text(node))).map(node=>node.attrs.href)
  fail(handoffs.some(url=>url===ORIGIN||url===ORIGIN+'/'),'corporate careers handoff to the current official board')
  const a=readNativeDocument(alias),body=one(a.nodes(node=>node.tag==='body'),'brand alias document')
  fail(/ReNew Power[^.]{0,500}rebrand[^.]{0,500}ReNew/i.test(a.text(body)),'first-party ReNew Power brand alias')
  return{company:'ReNew',sourceCompany:'ReNew Power',handoff:ORIGIN}
}
function role(html,row,checkedAt,rows){
  const navigation=navigationScope(html,row.url,rows)
  const doc=readNativeDocument(html,{sourceRanges:true}),shell=one(doc.nodes(node=>node.attrs.itemtype==='http://schema.org/JobPosting'),'native JobPosting container'),nodes=descendants(shell)
  fail(canonical(doc)===row.url,'detail canonical identity')
  const title=doc.text(one(nodes.filter(node=>node.tag==='h1'&&node.attrs.itemprop==='title'),'native title'))
  fail(title===row.title,'listing/detail title identity')
  const meta=name=>nodes.filter(node=>node.tag==='meta'&&node.attrs.itemprop===name).map(node=>node.attrs.content)
  const employer=one(meta('hiringOrganization'),'native hiring employer')
  fail(employer==='ReNew'&&doc.text(one(nodes.filter(node=>node.attrs.id==='job-company'),'visible employer'))==='Company: ReNew','native role employer disagreement')
  const description=one(nodes.filter(node=>node.attrs.itemprop==='description'&&has(node,'jobdescription')),'full native criteria description')
  fail(Number.isInteger(description.sourceOpenEnd)&&Number.isInteger(description.sourceCloseStart),'complete native description boundary')
  const raw=html.slice(description.sourceOpenEnd,description.sourceCloseStart),text=extractActiveDescription(raw)
  fail(text,'complete active authored description')
  const criteria=criteriaPresence(description,doc)
  const expiry=meta('validThrough')
  fail(expiry.length<=1,'unambiguous optional native closing date')
  const dates={posted:one(meta('datePosted'),'native publication date'),closes:expiry[0]??null}
  const parseDate=value=>{
    fail(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) [A-Z][a-z]{2} \d{2} \d{2}:\d{2}:\d{2} UTC \d{4}$/.test(value),'explicit UTC native date')
    const date=new Date(value);fail(Number.isFinite(date.getTime()),'valid native UTC date');return date.toISOString()
  }
  const posted=parseDate(dates.posted),closes=dates.closes===null?null:parseDate(dates.closes)
  fail(posted<=checkedAt&&(closes===null||closes>posted),'native publication/closing lifecycle disagreement')
  const nativeWorkplaces=nodes.filter(node=>node.attrs.itemprop==='address'&&node.attrs.itemtype==='http://schema.org/PostalAddress').map(address=>{
    const properties=descendants(address).filter(node=>node.tag==='meta'&&node.attrs.itemprop).map(node=>({...node.attrs}))
    const fields=Object.fromEntries(['streetAddress','addressLocality','addressRegion','addressCountry','postalCode'].map(name=>{
      const values=properties.filter(node=>node.itemprop===name).map(node=>node.content)
      fail(values.length<=1,'unambiguous native workplace '+name)
      return[name,values[0]??null]
    }))
    return{...fields,properties}
  })
  const addresses=nativeWorkplaces.map(address=>[address.streetAddress,address.addressLocality,address.addressRegion,address.addressCountry,address.postalCode].filter(Boolean).join(', '))
  const visibleLocation=doc.text(one(nodes.filter(node=>node.attrs.id==='job-location'),'visible workplace'))
  const visibleWorkplaces=nodes.filter(node=>has(node,'jobGeoLocation')).map(node=>doc.text(node))
  const applies=nodes.filter(node=>node.tag==='a'&&has(node,'apply')&&/^Apply now/.test(doc.text(node))).map(node=>absolute(node.attrs.href))
  fail(applies.length>0&&applies.every(url=>url===ORIGIN+'/talentcommunity/apply/'+row.id+'/?locale=en_US'),'active own role application declaration')
  const model={row,title,employer,descriptionHTML:raw,descriptionText:text,criteria,dates,posted,closes,addresses,nativeWorkplaces,visibleLocation,visibleWorkplaces,applicationURL:applies[0],navigation}
  if(closes!==null&&closes<=checkedAt)return{model,disposition:'native-expired'}
  if(criteria.length<60||/^(?:Job Description\s*)?(?:TBD|N\/A|Coming soon)[.!\s]*$/i.test(criteria))return{model,disposition:'native-role-criteria-unavailable'}
  const country=nativeCountryName(row.country)
  if(country&&country!=='India')return{model,disposition:'explicit-native-foreign-country'}
  // Country comes from the native Country/Region field; city names never fill it.
  // Keep a hold when the detail omits its country or disagrees with the listing.
  const detailIndia=nativeWorkplaces.length>0&&nativeWorkplaces.every(address=>{
    const structured=address.addressCountry===null?null:nativeCountryName(address.addressCountry),street=addressCountry(address.streetAddress)
    return(address.addressCountry===null?street==='India':structured==='India')&&(!street||street==='India')
  })
  // The current renderer may omit the country from the visible city/region
  // label. Reconcile its native components; HR is an addressRegion here, not
  // a country inference. The typed listing and detail country remain required.
  const renderedWorkplaces=nativeWorkplaces.map(address=>new Set([
    address.streetAddress,
    [address.addressLocality,address.addressRegion,address.addressCountry,address.postalCode].filter(Boolean).join(', '),
    [address.addressRegion,address.addressCountry,address.postalCode].filter(Boolean).join(', '),
    [address.addressLocality,address.addressRegion].filter(Boolean).join(', '),
  ].filter(Boolean)))
  const visibleMatches=visibleWorkplaces.length>0&&visibleWorkplaces.every(value=>renderedWorkplaces.some(variants=>variants.has(value)))&&renderedWorkplaces.every(variants=>visibleWorkplaces.some(value=>variants.has(value)))
  if(country!=='India'||!detailIndia||!visibleMatches)return{model,disposition:'native-country-workplace-unqualified'}
  return{model,disposition:null}
}

export async function runCurrentOfficialReNew(options={}){
  options.signal?.throwIfAborted()
  const checkedAt=(options.now??(()=>new Date().toISOString()))()
  fail(Number.isFinite(Date.parse(checkedAt)),'configured observation time')
  const budget=options.collectionBudgetMs??180000,signal=AbortSignal.any([AbortSignal.timeout(budget),...(options.signal?[options.signal]:[])]),receipts=[]
  const allowed=new Set([CORPORATE_CAREERS_URL,BRAND_ALIAS_URL,OFFICIAL_LISTING_URL]),fetchImpl=options.fetchImpl??fetch
  const read=async url=>{
    signal.throwIfAborted();fail(allowed.has(url)&&receipts.length<440,'bounded declared public read')
    if(receipts.length)await delay(options.requestIntervalMs??125,undefined,{signal})
    const response=await fetchImpl(url,{method:'GET',redirect:'manual',credentials:'omit',headers:{Accept:CLIENTS.has(url)?'application/javascript':'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'},signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})
    fail(response.status===200&&response.url===url,'public HTTP authority/status '+response.status+' '+url,{httpStatus:response.status,status:response.status,...([401,403,429,451].includes(response.status)?{failureKind:'blocked_or_access_denied'}:{})})
    const text=await response.text();signal.throwIfAborted();fail(Buffer.byteLength(text)<=2000000,'bounded native response')
    receipts.push({url,status:response.status,bodyBytes:Buffer.byteLength(text),bodySHA256:sha(text)})
    return text
  }
  const census=async()=>{
    const corporate=await read(CORPORATE_CAREERS_URL),alias=await read(BRAND_ALIAS_URL),publisher=authority(corporate,alias)
    const html=await read(OFFICIAL_LISTING_URL),config=listingConfig(html)
    allowed.add(config.clientURL)
    const program=await read(config.clientURL)
    fail(Buffer.byteLength(program)===1708&&sha(program)===CLIENT_SHA,'complete current pagination program')
    const rows=listingRows(html,0,Math.min(config.total,config.pageSize)),surfaces=[[CORPORATE_CAREERS_URL,corporate],[BRAND_ALIAS_URL,alias],[OFFICIAL_LISTING_URL,html]]
    for(let start=config.pageSize;start<config.total;start+=config.pageSize){
      const url=ORIGIN+'/tile-search-results/?q=&sortColumn=referencedate&sortDirection=desc&startrow='+start;allowed.add(url)
      const page=await read(url);surfaces.push([url,page])
      rows.push(...listingRows(page,start,Math.min(config.pageSize,config.total-start)))
    }
    const terminal=ORIGIN+'/tile-search-results/?q=&sortColumn=referencedate&sortDirection=desc&startrow='+Math.ceil(config.total/config.pageSize)*config.pageSize;allowed.add(terminal)
    const terminalHTML=await read(terminal);surfaces.push([terminal,terminalHTML])
    listingRows(terminalHTML,config.total,0)
    fail(rows.length===config.total&&new Set(rows.map(row=>row.id)).size===rows.length,'unique complete native listing count')
    const navigation=surfaces.map(([url,body])=>({url,links:navigationScope(body,url,rows)}))
    return{publisher,config,rows,navigation,paginationProgram:{url:config.clientURL,sha256:CLIENT_SHA}}
  }
  const round=async()=>{
    const inventory=await census(),{rows}=inventory
    const roles=[]
    for(const row of rows){allowed.add(row.url);roles.push(role(await read(row.url),row,checkedAt,rows))}
    return{...inventory,roles}
  }
  const opening=await round(),closing=await round()
  fail(isDeepStrictEqual(opening,closing),'closing full native listing, criteria, employer, country, dates or application declaration changed')
  let finalCensus
  try{finalCensus=await census()}catch(error){
    if(error.failureKind==='parser_or_contract_error')error.message='ReNew final native inventory census: '+error.message
    throw error
  }
  const openingCensus={...opening};delete openingCensus.roles
  fail(isDeepStrictEqual(openingCensus,finalCensus),'final full native inventory census changed after closing details')
  signal.throwIfAborted()
  const holdReasons=new Set(['native-country-workplace-unqualified','native-role-criteria-unavailable'])
  const failures=opening.roles.filter(role=>holdReasons.has(role.disposition)).map(role=>({id:role.model.row.id,reason:role.disposition,nativeRecord:role.model})),exclusions=opening.roles.filter(role=>role.disposition&&!holdReasons.has(role.disposition)).map(role=>({id:role.model.row.id,reason:role.disposition,nativeRecord:role.model}))
  const qualified=opening.roles.filter(role=>!role.disposition),cap=options.maxJobs??Math.max(qualified.length,1)
  fail(Number.isSafeInteger(cap)&&cap>0,'positive result cap; caller zero is not an empty inventory')
  const selected=qualified.slice(0,cap)
  failures.push(...qualified.slice(cap).map(role=>({id:role.model.row.id,reason:'caller-result-cap',nativeRecord:role.model})))
  const complete=failures.length===0
  const jobs=selected.map(({model})=>({source:'renewpower',company:'ReNew Power',nativeEmployer:model.employer,jobId:model.row.id,requisitionId:model.row.id,title:model.title,country:'India',location:model.addresses.join('; '),city:null,
    sourceUrl:model.row.url,applyUrl:model.applicationURL,link:model.applicationURL,jobDescription:model.descriptionText,sourceDescription:model.descriptionHTML,
    postingDate:model.posted,closingDate:model.closes,nativePublicationDateProvenance:{raw:model.dates.posted,source:'active-role-JobPosting-microdata',timezone:'UTC'},
    nativeDetailModel:model,nativeListingRecord:model.row,companyCareerPage:OFFICIAL_LISTING_URL,companyDomain:'renew.com',atsPlatform:'successfactors',
    sourceDetailComplete:true,sourceDescriptionInspected:true,sourceFullDescriptionPresent:true,nativeRoleClosingReconciled:true,
    sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,browserEquivalenceComplete:false,applicationVisited:false,applicationSubmissionPerformed:false,applicationValidationQualified:false,publicEligibility:null,scrapedAt:checkedAt}))
  const audit={source:'renewpower',...(!complete?{recordKind:'vacancy-rows',observedRecordCount:opening.rows.length,observedVacancyCount:opening.rows.length}:{}),observedListingCount:opening.rows.length,candidateDetails:opening.roles.length,jobs:jobs.map(job=>({id:job.jobId})),extractedDetailJobs:jobs.length,excludedDetailJobs:exclusions.length,failures,exclusions,
    nativeOpeningInventory:opening,nativeClosingInventory:closing,nativeFinalCensus:finalCensus,retainedResponses:receipts,listingPaginationComplete:true,closingFullNativeInventoryMatch:true,closingInventoryMatches:true,finalCensusAfterClosingDetails:true,
    publicInventoryComplete:complete,sourceScopeComplete:complete,sourceListingComplete:complete,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:complete,browserEquivalenceComplete:false,applicationValidationQualified:false,applicationVisited:false,
    remainingCondition:complete?'Every configured native record has qualified criteria and country or an explicit exclusion; the final census matches after all details.':`${failures.length} native records remain held for missing role criteria, country/workplace evidence, or a caller result cap.`}
  fail(jobs.length>0||complete,'no qualified current India rows; observed records are not a verified empty inventory',{nativeCollectionEvidence:audit})
  if(!complete)attachSourceObservationEvidence(jobs,audit)
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  if(jobs[0])jobs[0].nativeCollectionEvidence=audit
  return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:OFFICIAL_LISTING_URL,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:receipts.length,reportedTotal:complete&&!jobs.length?0:opening.rows.length,indiaFacetCount:complete?jobs.length:null,verifiedAt:checkedAt,reason:audit.remainingCondition})
}
