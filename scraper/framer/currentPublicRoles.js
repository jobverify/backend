import {createHash} from 'node:crypto'
import {activeHead,activeIframeDeclarations,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'

const source='framer',surface='https://www.framer.com/careers/'
const hash=value=>createHash('sha256').update(value).digest('hex')
const check=(ok,message)=>{if(!ok)throw Error('['+source+'] '+message)}
const one=(nodes,message)=>{check(nodes.length===1,message);return nodes[0]}
const page=(html,url,title)=>{
 const head=activeHead(html),doc=readNativeDocument(html,{sourceRanges:true})
 check(head.titles.length===1&&head.titles[0]===title&&head.metas.filter(m=>m.property==='og:url').length===1
  &&head.metas.some(m=>m.property==='og:url'&&m.content===url)
  &&head.metas.filter(m=>m.property==='og:site_name').length===1&&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Framer'),'current native page identity missing or conflicting')
 check(activeIframeDeclarations(html).length===0,'additional active recruitment frame unresolved')
 return doc
}
export const readFramerRoleListing=html=>{
 const doc=page(html,surface,'Framer Careers: Join our team')
 const table=one(doc.nodes(n=>n.attrs['data-framer-name']==='Open Roles Table'),'active current role table missing')
 const rows=doc.nodes(n=>n.tag==='a'&&n.attrs['data-framer-name']==='Role',table),seen=new Set()
 check(rows.length>0&&rows.length<=100,'active native roles missing or unbounded')
 return rows.map(row=>{
  const url=new URL(row.attrs.href,surface),jobId=url.pathname.slice('/careers/'.length)
  check(url.origin==='https://www.framer.com'&&/^[a-z0-9-]+$/.test(jobId)&&!url.search&&!url.hash&&!seen.has(jobId),'native role link identity duplicated or invalid');seen.add(jobId)
  const field=name=>doc.text(one(doc.nodes(n=>n.attrs['data-framer-component-type']==='RichTextContainer'&&n.attrs['data-framer-name']===name,row),'native role '+name+' missing'))
  const title=field('Role'),team=field('Team'),location=field('Location')
  check(title&&team&&location,'native role metadata missing')
  return {jobId,title,team,location,sourceUrl:url.href}
 })
}
export const readFramerRoleDetail=(html,expected)=>{
 const doc=page(html,expected.sourceUrl,'Framer Careers: '+expected.title)
 const content=one(doc.nodes(n=>n.attrs['data-framer-name']==='Content'&&doc.nodes(c=>c.tag==='h2',n).length===1),'active full role description missing')
 check(doc.text(one(doc.nodes(n=>n.tag==='h2',content),'native role heading missing'))===expected.title,'native role heading mismatch')
 const headings=doc.nodes(n=>/^h[3-6]$/.test(n.tag),content).map(n=>doc.text(n))
 check(['What you’ll do','What you’ll bring','How we work','What we’re building'].every(label=>headings.includes(label)),'active full role description sections missing')
 const sourceDescription=html.slice(content.sourceStart,content.sourceEnd)
 check(extractActiveDescription(sourceDescription)?.length>200,'active full role description missing')
 const field=(name,label)=>doc.text(one(doc.nodes(n=>n.attrs['data-framer-name']===name),'native detail '+label+' missing')).slice(label.length).trim()
 check(field('Location Metadata','Location')===expected.location&&field('Team Metadata','Team')===expected.team,'native listing/detail metadata mismatch')
 const applications=[...new Set(doc.nodes(n=>n.tag==='a'&&/^Apply for this role$/i.test(doc.text(n))&&n.attrs.href).map(n=>new URL(n.attrs.href,expected.sourceUrl).href))]
 check(applications.length<=1&&applications.every(url=>/^https:\/\//.test(url)),'native application identity conflicting')
 return {...expected,company:'Framer',sourceNativeCountry:null,countryEvidence:'native-remote-or-city-label-only',applyUrl:applications[0]??null,
  sourceDescription,description:extractActiveDescription(sourceDescription),countryScopeComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false}
}
export const runCurrentFramerRoles=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],records=[],allowed=new Set([surface])
 let listing=[],listingReadComplete=false
 const transport=createBoundedPublicCareerTransport({source,allowedURL:(url,method)=>allowed.has(url)&&method==='GET',fetchImpl:options.fetchImpl,
  signal:options.signal,timeoutMs:options.sourceTimeoutMs??45000,requestIntervalMs:options.requestIntervalMs??1000})
 try{
  const read=async url=>{check(receipts.length<(options.maxRequests??32),'current request bound reached');const body=await transport.fetchText(url)
   receipts.push({requestedURL:url,finalURL:url,status:200,bodySHA256:hash(body),bodyBytes:Buffer.byteLength(body)});return body}
  listing=readFramerRoleListing(await read(surface))
  check(listing.length<=(options.maxDetails??32)&&listing.length+2<=(options.maxRequests??32)&&listing.length+2<=(options.maxPages??32),'declared role count exceeds runtime bounds')
  for(const role of listing){allowed.add(role.sourceUrl);records.push(readFramerRoleDetail(await read(role.sourceUrl),role))}
  let closing
  try{closing=readFramerRoleListing(await read(surface))}catch(error){throw Error('['+source+'] closing role inventory changed: '+error.message,{cause:error})}
  check(JSON.stringify(listing)===JSON.stringify(closing),'closing role inventory changed')
  listingReadComplete=true
  throw Object.assign(Error('['+source+'] Current native roles extracted; native country and application targets remain unresolved'),{
   code:'CURRENT_NATIVE_SCOPE_UNRESOLVED',failureKind:'coverage_gap',softFailure:true,abortRetries:true,
  })
 }catch(error){
  error.nativeCollectionEvidence={source,observedAt,records,nativePublicRecordCount:listing.length,nativeExtractedRecordCount:records.length,
   nativeListingReadComplete:listingReadComplete,publicInventoryComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
   countryScopeComplete:false,currentIndiaRecordCount:null,missingApplicationCount:records.filter(row=>!row.applyUrl).length,receipts}
  error.recruitmentObservations={source,observedAt,requestCount:receipts.length,nativeRecords:records.length,returnedIndiaJobs:0,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message],failures:[]}
  throw error
 }finally{transport.close()}
}
