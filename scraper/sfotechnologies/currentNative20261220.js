import {isDeepStrictEqual} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CURRENT_CAREERS_URL='https://sfotechnologies.net/about-us/careers/'
const SOURCE='sfotechnologies',EMAIL='mailto:careers.sfo@nestgroup.net'
const need=(condition,message)=>{if(!condition)throw Object.assign(Error('SFO current native: '+message),{
 softFailure:true,abortRetries:true,failureKind:'coverage_gap',
})}
const children=(node,tag)=>node.children.filter(child=>typeof child==='object'&&child.tag===tag)
const walk=(node,predicate)=>[...(predicate(node)?[node]:[]),...node.children.filter(child=>typeof child==='object').flatMap(child=>walk(child,predicate))]
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()

// Keep the complete published table cells. In particular, a long requirements
// list in the Experience cell is not a short numeric-experience suffix.
export function inspectCurrentSfo(html){
 need(typeof html==='string'&&Buffer.byteLength(html)<=4*1024*1024,'invalid careers document')
 const doc=readNativeDocument(html,{sourceRanges:true}),head=activeHead(html)
 need(head.titles.length>0&&head.titles.every(title=>/^Careers\s*[|–-]\s*SFO Technologies$/.test(title)),'publisher title changed')
 const sections=doc.nodes(node=>node.tag==='div'&&node.attrs.id==='tab4info')
 need(sections.length===1,'current openings section unavailable or ambiguous')
 const section=sections[0]
 need(doc.nodes(node=>/^h[1-6]$/.test(node.tag)&&doc.text(node)==='Current Openings',section).length===1,'openings heading changed')
 need(doc.nodes(node=>node.tag==='a'&&node.attrs.href==='#tab4info'&&node.attrs['data-toggle']==='tab'&&doc.text(node)==='Current Openings').length===1,'published openings tab declaration changed')
 need(doc.nodes(node=>node.tag==='a'&&node.attrs.href===EMAIL&&doc.text(node)==='careers.sfo@nestgroup.net',section).length===1,'published application email changed')
 const tables=walk(section,node=>node.tag==='table'),observations=[],divisions=new Set()
 need(tables.length>0&&tables.length<=20,'unbounded or unavailable openings tables')
 for(const table of tables){
  need(!table.inert,'inactive openings table')
  const heads=children(table,'thead'),bodies=children(table,'tbody')
  need(heads.length===1&&bodies.length===1,'openings table grouping changed')
  const division=doc.text(heads[0]),rows=children(bodies[0],'tr')
  need(/ Division$/.test(division)&&!divisions.has(division),'division identity changed or duplicated')
  divisions.add(division)
  const labels=children(rows[0]??{children:[]},'td').map(node=>doc.text(node))
  need(labels.length===6&&/^Sl\.?\s*No\.?$/.test(labels[0])
   &&isDeepStrictEqual(labels.slice(1),['Position','Domain','Qualification','Skillset','Experience']),'native table columns changed')
  need(rows.length>1&&rows.length<=501,'empty or unbounded openings table')
  for(const row of rows.slice(1)){
   need(Number.isInteger(row.sourceStart)&&Number.isInteger(row.sourceEnd),'unclosed native row')
   const cells=children(row,'td'),fields=cells.map(node=>doc.text(node)),reasons=['country-unknown']
   const rowHTML=html.slice(row.sourceStart,row.sourceEnd)
   if(row.inert||cells.some(node=>node.inert))reasons.push('inactive-native-row-or-cell')
   if(cells.length!==6||!/^\d{2}$/.test(fields[0]??'')||!fields[1]||!fields[3]||!fields[4]||!fields[5])reasons.push('native-row-columns-unqualified')
   if(walk(row,node=>['script','iframe','object','embed','template'].includes(node.tag)||node.tag==='a'&&node.attrs.href).length)reasons.push('unreviewed-linked-or-embedded-criteria')
   const titleParts=[]
   for(const child of cells[1]?.children??[]){if(typeof child==='object'&&['ul','ol'].includes(child.tag))break;titleParts.push(child)}
   const title=norm(doc.text({tag:'td',children:titleParts})),rowNumber=fields[0]??null
   const id=division+' / '+rowNumber
   const criteriaText=fields.slice(1).map((value,index)=>labels[index+1]+': '+value).join('\n')
   observations.push({jobId:id,title,department:division,rowNumber,country:null,location:null,
    postingDate:null,closingDate:null,applicationEmail:EMAIL,sourceUrl:CURRENT_CAREERS_URL,
    criteriaText,criteriaDataComplete:reasons.length===1,holds:reasons,
    nativeSourceRecord:{rowHTML,fields,labels:[...labels],division}})
  }
 }
 const counts=new Map()
 for(const row of observations)counts.set(row.jobId,(counts.get(row.jobId)??0)+1)
 for(const row of observations)if(counts.get(row.jobId)!==1){row.holds.push('duplicate-native-row-identity');row.criteriaDataComplete=false}
 need(observations.length>0&&observations.length<=1000,'bounded public opening rows unavailable')
 return{observations,divisions:[...divisions],originalHTML:html}
}

export async function runCurrentSfo(options={}){
 options.signal?.throwIfAborted()
 const maxJobs=options.maxJobs??Infinity
 need(maxJobs===Infinity||Number.isSafeInteger(maxJobs)&&maxJobs>=0,'invalid caller cap')
 const now=typeof options.now==='function'?options.now():options.now??new Date().toISOString()
 options.signal?.throwIfAborted()
 need(typeof now==='string'&&Number.isFinite(Date.parse(now)),'invalid observation clock')
 const audit={source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,
  sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,
  listingComplete:false,observations:[],holds:[],opening:null,closing:null,
  criteriaAuthority:'published-current-openings-table-cells',browserRenderingVerified:false,
  applicationSubmitted:false,websiteJavaScriptExecuted:false}
 const finish=pages=>{
  const jobs=[]
  attachSourceObservationEvidence(jobs,audit)
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CURRENT_CAREERS_URL,firstParty:pages>0,
   listingComplete:audit.listingComplete,lifecycleCleanupAllowed:false,pagesFetched:pages,
   reportedTotal:null,indiaFacetCount:null,verifiedAt:now,
   reason:pages?'Published criteria retained; job-level country and company inventory scope remain unverified.':'Caller cap zero; no vacancy census performed.'})
  return jobs
 }
 if(maxJobs===0)return finish(0)
 const io=createBoundedPublicCareerTransport({source:SOURCE,
  allowedURL:(url,method)=>url===CURRENT_CAREERS_URL&&method==='GET',
  fetchImpl:createSfoPacedFetch(options.fetchImpl??globalThis.fetch,options.requestIntervalMs??1100),signal:options.signal,
  timeoutMs:options.sourceTimeoutMs??60000,requestIntervalMs:options.requestIntervalMs??1100})
 try{
  const openingHTML=await io.fetchText(CURRENT_CAREERS_URL)
  audit.opening={originalHTML:openingHTML}
  const opening=inspectCurrentSfo(openingHTML)
  Object.assign(audit.opening,opening)
  audit.observations=opening.observations
  audit.observedRecordCount=opening.observations.length
  audit.observedVacancyCount=opening.observations.length
  const closingHTML=await io.fetchText(CURRENT_CAREERS_URL)
  audit.closing={originalHTML:closingHTML}
  const closing=inspectCurrentSfo(closingHTML)
  Object.assign(audit.closing,closing)
  const closingRows=new Map(closing.observations.map(row=>[row.jobId,row]))
  const compare=row=>row?{title:row.title,nativeSourceRecord:row.nativeSourceRecord,holds:row.holds}:null
  for(const row of audit.observations){
   if(!isDeepStrictEqual(compare(row),compare(closingRows.get(row.jobId))))row.holds.push('native-row-changed-during-closing')
  }
  audit.listingComplete=isDeepStrictEqual(opening.divisions,closing.divisions)
   &&isDeepStrictEqual(opening.observations.map(row=>row.jobId),closing.observations.map(row=>row.jobId))
   &&audit.observations.every(row=>row.holds.length===1)
  audit.holds=audit.observations.map(row=>({jobId:row.jobId,reasons:[...row.holds]}))
  io.signal.throwIfAborted()
  return finish(2)
 }catch(error){
  options.signal?.throwIfAborted()
  error.nativeCollectionEvidence=audit
  error.abortRetries=true
  throw error
 }finally{io.close()}
}

export function createSfoPacedFetch(fetchImpl,intervalMs,{clock=()=>performance.now(),sleep=delay}={}){
 need(typeof fetchImpl==='function'&&Number.isSafeInteger(intervalMs)&&intervalMs>=0
  &&(intervalMs>=1100||fetchImpl!==globalThis.fetch),'invalid dispatch pacing')
 let next=0
 return async(url,init)=>{
  for(;;){
   init.signal?.throwIfAborted()
   const remaining=next-clock()
   if(remaining<=0)break
   await sleep(Math.ceil(remaining),undefined,{signal:init.signal})
  }
  init.signal?.throwIfAborted()
  next=clock()+intervalMs
  return fetchImpl(url,init)
 }
}
