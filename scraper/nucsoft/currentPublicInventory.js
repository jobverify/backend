import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,activeIframeDeclarations,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentProgramProfile} from '../../scraper-support/utils/recruitmentProgramProfile.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'

const source='nucsoft',career='https://nucsoft.com/career-base',opening='https://nucsoft.com/openings'
const check=(ok,message)=>{if(!ok)throw Error('[nucsoft] '+message)}
const one=(rows,message)=>{check(rows.length===1,message);return rows[0]}
const hash=value=>createHash('sha256').update(value).digest('hex')
const page=html=>{
 check(JSON.stringify(activeHead(html).titles)===JSON.stringify(['Nucsoft']),'current native page identity missing')
 check(activeIframeDeclarations(html).length===0,'additional active recruitment frame unresolved')
 return readNativeDocument(html,{sourceRanges:true})
}
export const readNucsoftCards=html=>{
 const doc=page(html)
 check(doc.nodes(n=>n.tag==='h1'&&doc.text(n).includes('Unlock Your Potential with')).length===1,'active native careers identity missing')
 check(doc.nodes(n=>n.tag==='a'&&doc.text(n)==='View career opportunities'&&new URL(n.attrs.href,career).href===opening).length===1,'current openings handoff missing')
 const cards=doc.nodes(n=>doc.hasClass(n,'carousel-item'))
 check(cards.length>0&&cards.length<=100,'current native card count missing or unbounded')
 const rows=cards.map(card=>{
  const title=doc.text(one(doc.nodes(n=>doc.hasClass(n,'card-header'),card),'current card title missing'))
  const summary=doc.text(one(doc.nodes(n=>doc.hasClass(n,'card-body'),card),'current card summary missing'))
  const target=new URL(one(doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'apply-button'),card),'current opening link missing').attrs.href,career)
  check(title&&summary&&target.origin==='https://nucsoft.com'&&target.pathname==='/openings'&&target.searchParams.size===1&&target.searchParams.get('job')===title,'native opening link identity mismatch')
  return {title,summary,sourceUrl:target.href,location:null,country:null,sourceNativeCountry:null}
 })
 check(new Set(rows.map(r=>r.title)).size===rows.length,'duplicate native card identity')
 return rows
}
const applicationURL=(code,title)=>{
 const program=parse(code||'',{ecmaVersion:'latest'}),node=program.body[0]?.expression,left=node?.left
 check(program.body.length===1&&node?.type==='AssignmentExpression'&&node.operator==='='&&node.right.type==='Literal'
  &&left.type==='MemberExpression'&&!left.computed&&left.property.name==='href'&&left.object.type==='MemberExpression'
  &&!left.object.computed&&left.object.property.name==='location'&&left.object.object.name==='window','current application navigation is not one declared literal')
 const target=new URL(node.right.value)
 check(target.origin==='https://nucsoft.com'&&target.pathname==='/application-form'&&target.searchParams.size===1&&target.searchParams.get('job')===title,'current application identity changed')
 return target.href
}
export const readNucsoftDetails=(html,cards)=>{
 const doc=page(html)
 check(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Openings At NUCSOFT').length===1,'active openings identity missing')
 const client=one(doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&(n.raw||'').includes('function showDescription(jobText, cardsArray)')),'current pagination client missing')
 check(recruitmentProgramProfile(parse(client.raw,{ecmaVersion:'latest'}),null)==='cbd3fb0fa9fc22adcb020b1e08a8fc261269b784ee19e7c52e0d2382f6a5424b','current pagination client program changed')
 const navigation=doc.nodes(n=>doc.hasClass(n,'job-title-div')).map(n=>doc.text(n)),details=doc.nodes(n=>doc.hasClass(n,'opening-cards'))
 check(JSON.stringify(navigation)===JSON.stringify(cards.map(r=>r.title))&&details.length===cards.length,'current card/navigation/detail count or identity does not reconcile')
 return details.map((node,index)=>{
  const title=doc.text(one(doc.nodes(n=>doc.hasClass(n,'card-title'),node),'native detail title missing'))
  check(title===cards[index].title,'current detail identity mismatch')
  const body=one(doc.nodes(n=>doc.hasClass(n,'card-description'),node),'native detail description missing')
  const sourceDescription=html.slice(body.sourceStart,body.sourceEnd),jobDescription=extractActiveDescription(sourceDescription)
  check(jobDescription?.length>200,'native role description missing')
  const apply=one(doc.nodes(n=>doc.hasClass(n,'apply-button')&&n.attrs.onclick,node),'native application navigation missing')
  const applyUrl=applicationURL(apply.attrs.onclick,title)
  return {...cards[index],company:'Nucsoft',source,jobId:cards[index].sourceUrl,applyUrl,link:applyUrl,sourceDescription,jobDescription,description:jobDescription,
   experienceRequired:doc.nodes(n=>doc.hasClass(n,'exp-text'),node).map(n=>doc.text(n)).join('; ')||null,
   sourceDescriptionComplete:!/(?:\.\.\.|…)(?:\s|$)/.test(jobDescription),countryEvidence:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false}
 })
}
export const runCurrentNucsoftInventory=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],records=[]
 let listing=[],nativeListingReadComplete=false
 const transport=createBoundedPublicCareerTransport({...options,source,allowedURL:(url,method)=>[career,opening].includes(url)&&method==='GET',timeoutMs:options.sourceTimeoutMs??45000})
 const read=async url=>{check(receipts.length<4,'current request bound reached');const html=await transport.fetchText(url);receipts.push({requestedURL:url,status:200,bodySHA256:hash(html),bodyBytes:Buffer.byteLength(html)});return html}
 const audit=()=>({source,observedAt,records,nativePublicRecordCount:listing.length,nativeExtractedRecordCount:records.length,nativeListingReadComplete,
  unknownCountryCount:records.filter(r=>!r.country).length,incompleteDescriptionCount:records.filter(r=>!r.sourceDescriptionComplete).length,
  publicInventoryComplete:false,sourceScopeComplete:false,countryScopeComplete:false,lifecycleCleanupAllowed:false,currentIndiaRecordCount:null,receipts})
 try{
  listing=readNucsoftCards(await read(career));records.push(...readNucsoftDetails(await read(opening),listing))
  const closingListing=readNucsoftCards(await read(career)),closing=readNucsoftDetails(await read(opening),closingListing)
  check(JSON.stringify(listing)===JSON.stringify(closingListing)&&JSON.stringify(records)===JSON.stringify(closing),'closing native inventory changed')
  nativeListingReadComplete=true
  throw Object.assign(Error(`[nucsoft] Current native records extracted; ${records.filter(r=>!r.country).length} work countries remain unstated and ${records.filter(r=>!r.sourceDescriptionComplete).length} native descriptions end in an ellipsis`),{
   code:'CURRENT_NATIVE_SCOPE_UNRESOLVED',failureKind:'coverage_gap',softFailure:true,abortRetries:true})
 }catch(error){error.nativeCollectionEvidence=audit();error.recruitmentObservations={source,observedAt,nativeRecords:records.length,returnedIndiaJobs:0,requestCount:receipts.length,
  sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message],failures:[]};throw error}
 finally{transport.close()}
}
