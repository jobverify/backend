import {createHash} from 'node:crypto'
import {activeHead,activeIframeDeclarations,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'

const source='betterstack',surface='https://betterstack.com/careers'
const hash=value=>createHash('sha256').update(value).digest('hex')
const check=(ok,message)=>{if(!ok)throw Error('['+source+'] '+message)}
const one=(nodes,message)=>{check(nodes.length===1,message);return nodes[0]}
const page=(html,url)=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),head=activeHead(html)
 check(head.titles.length===1&&head.metas.filter(m=>m.property==='og:url').length===1
  &&head.metas.some(m=>m.property==='og:url'&&m.content===url),'current native page identity missing or conflicting')
 check(activeIframeDeclarations(html).length===0,'additional active recruitment frame unresolved')
 const section=one(doc.nodes(n=>n.tag==='section'&&Object.hasOwn(n.attrs,'data-careers-open-roles')),'active current openings section missing')
 check(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Open roles',section).length===1,'active current openings heading missing')
 const tabs=doc.nodes(n=>n.tag==='a'&&n.attrs['data-careers-tab'],section)
 check(tabs.length>0&&tabs.length<=100,'active current openings roles missing or unbounded')
 const seen=new Set(),roles=tabs.map(tab=>{
  const slug=tab.attrs['data-careers-tab'],target=new URL(tab.attrs.href,url)
  check(/^[a-z0-9-]+$/.test(slug)&&target.href===surface+'/'+slug&&!seen.has(slug),'native role link identity duplicated or invalid');seen.add(slug)
  const titleNode=tab.children.find(child=>typeof child!=='string'&&child.tag==='span'&&!child.inert)
  const title=titleNode?doc.text(titleNode):''
  check(title,'native role title missing')
  return {jobId:slug,title,sourceUrl:target.href}
 })
 const select=one(doc.nodes(n=>n.tag==='select'&&Object.hasOwn(n.attrs,'data-careers-role-select'),section),'native role selection missing')
 const choices=doc.nodes(n=>n.tag==='option',select).map(n=>({jobId:n.attrs.value,title:doc.text(n)}))
 check(JSON.stringify(choices)===JSON.stringify(roles.map(({jobId,title})=>({jobId,title}))),'native role tabs and selection disagree')
 return {doc,head,section,roles}
}
export const readBetterStackRoleListing=html=>{
 const parsed=page(html,surface)
 check(parsed.head.titles[0]==='Careers | Better Stack','current native page identity missing or conflicting')
 return parsed.roles
}
export const readBetterStackRoleDetail=(html,expected)=>{
 const {doc,head,section}=page(html,expected.sourceUrl)
 check(head.titles[0]===expected.title+' | Better Stack Careers','current native page identity missing or conflicting')
 const role=one(doc.nodes(n=>n.tag==='article'&&Object.hasOwn(n.attrs,'data-careers-role'),section),'one active selected role required')
 check(role.attrs.id===expected.jobId&&role.attrs['data-title']===expected.title
  &&section.attrs['data-careers-selected']===expected.jobId
  &&doc.text(one(doc.nodes(n=>n.tag==='h3',role),'native role heading missing'))===expected.title,'native selected role identity mismatch')
 const description=one(doc.nodes(n=>Object.hasOwn(n.attrs,'data-careers-role-text'),role),'active full role description missing')
 const sourceDescription=html.slice(description.sourceStart,description.sourceEnd)
 check(extractActiveDescription(sourceDescription)?.length>200,'active full role description missing')
 const location=doc.text(one(doc.nodes(n=>Object.hasOwn(n.attrs,'data-careers-place'),role),'active native role location missing'))
 check(location,'active native role location missing')
 const applications=[...new Set(doc.nodes(n=>n.tag==='a'&&doc.text(n)==='Apply'&&n.attrs.href,role).map(n=>n.attrs.href))]
 check(applications.length===1&&/^https:\/\/betterstack\.typeform\.com\/apply-[a-z-]+$/.test(applications[0]),'current declared role application missing or conflicting')
 return {...expected,company:'Better Stack',location,sourceNativeCountry:null,countryEvidence:'native-region-or-city-label-only',
  applyUrl:applications[0],sourceDescription,description:extractActiveDescription(sourceDescription),
  countryScopeComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false}
}
export const runCurrentBetterStackRoles=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],records=[],allowed=new Set([surface])
 let listing=[],listingReadComplete=false
 const transport=createBoundedPublicCareerTransport({source,allowedURL:(url,method)=>allowed.has(url)&&method==='GET',fetchImpl:options.fetchImpl,
  signal:options.signal,timeoutMs:options.sourceTimeoutMs??45000,requestIntervalMs:options.requestIntervalMs??1000})
 try{
  const read=async url=>{check(receipts.length<(options.maxRequests??32),'current request bound reached');const body=await transport.fetchText(url)
   receipts.push({requestedURL:url,finalURL:url,status:200,bodySHA256:hash(body),bodyBytes:Buffer.byteLength(body)});return body}
  listing=readBetterStackRoleListing(await read(surface))
  check(listing.length<=(options.maxDetails??32)&&listing.length+2<=(options.maxRequests??32)&&listing.length+2<=(options.maxPages??32),'declared role count exceeds runtime bounds')
  for(const role of listing){allowed.add(role.sourceUrl);records.push(readBetterStackRoleDetail(await read(role.sourceUrl),role))}
  let closing
  try{closing=readBetterStackRoleListing(await read(surface))}catch(error){throw Error('['+source+'] closing role inventory changed: '+error.message,{cause:error})}
  check(JSON.stringify(listing)===JSON.stringify(closing),'closing role inventory changed')
  listingReadComplete=true
  // Remote regions are preserved as authored. They do not type a country for
  // the alternative Prague location exposed by the current careers switch.
  throw Object.assign(Error('['+source+'] Current native roles extracted; alternative onsite location has no typed country or role-specific office-country corroboration'),{
   code:'CURRENT_NATIVE_SCOPE_UNRESOLVED',failureKind:'coverage_gap',softFailure:true,abortRetries:true,
  })
 }catch(error){
  error.nativeCollectionEvidence={source,observedAt,records,nativePublicRecordCount:listing.length,nativeExtractedRecordCount:records.length,
   nativeListingReadComplete:listingReadComplete,publicInventoryComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
   countryScopeComplete:false,currentIndiaRecordCount:null,receipts}
  error.recruitmentObservations={source,observedAt,requestCount:receipts.length,nativeRecords:records.length,returnedIndiaJobs:0,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message],failures:[]}
  throw error
 }finally{transport.close()}
}
