import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createFirstPartyHTMLScraper,createHTMLTransport} from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import {nativePostingJobs} from '../../scraper-support/shared/nativeJobPosting.js'
import {createSourceConfig,HOME,BOARD,SOURCE,COMPANY} from './parser.js'
import {OKTA_CATALOG} from './catalog.js'
import {hasOktaGreenhouseBoard,runPublishedGreenhouse} from './publishedGreenhouse.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export {SOURCE,COMPANY}
export const PROVIDER_METADATA=OKTA_CATALOG
export const OFFICIAL_BRAND_NAME=COMPANY,HOMEPAGE_URL='https://www.okta.com/',CAREERS_URL=HOME,PUBLIC_BOARD_URL=BOARD
export const VERIFIED_ON=OKTA_CATALOG.verifiedOn
export const DISPOSITION=OKTA_CATALOG.verificationDisposition
export const VERIFIED_SURFACE_SUMMARY=OKTA_CATALOG.verifiedSurfaceSummary
export const run=(options={})=>{
 const config=createSourceConfig(options),stop=new AbortController()
 const signal=options.signal?AbortSignal.any([options.signal,stop.signal]):stop.signal
 const raw=options.transport||createHTMLTransport(config,{...options,signal})
 const handlePacket=packet=>{
  if([401,403,429].includes(packet?.status))stop.abort(Object.assign(Error('Okta public access/rate limit;no further requests'),{code:'NATIVE_PUBLIC_READ_STOPPED'}))
  return packet
 }
 const transport=async(url,request)=>handlePacket(await raw(url,request))
 config.projectJobs=result=>{
  result.nonIndiaListingCount=result.listingRecords.filter(r=>!config.candidateForIndia(r)).length
  result.observedIndiaListingCount=result.listingRecords.length-result.nonIndiaListingCount
  return nativePostingJobs(result,config).map(job=>{
   const labels=job.nativeFacts.nativeIndiaLocationLabels
   const cities=[...new Set(labels.map(label=>label==='India'?null:label.split(',')[0]).filter(Boolean))]
   return{...job,requisitionId:null,postingDate:job.nativeFacts.nativePostedDate.iso,postedAt:job.nativeFacts.nativePostedDate.iso,
    nativeExternalJobID:job.nativeFacts.nativeExternalJobID,nativeInternalJobID:job.nativeFacts.nativeInternalJobID,
    nativeDescriptionOrigin:job.nativeFacts.nativeDescriptionOrigin,city:cities.length===1?cities[0]:null,state:null,location:labels.join(' / '),
    employmentType:Array.isArray(job.nativeFacts.nativeJobPosting.employmentType)?job.nativeFacts.nativeJobPosting.employmentType.join(', '):null,
    nativeApplicationFormAttributesReadOnly:true}
  })
 }
 const opening=new Map()
 const read=(url,requested={})=>{
  signal.throwIfAborted()
  return raw(url,{method:'GET',redirect:'manual',credentials:'omit',signal,...requested})
 }
 const html=async(url,response)=>{
  const packet=await response
  if(packet?.url!==url||packet.status!==200||packet.bodyComplete!==true||!(packet.body instanceof Uint8Array)
   ||!/^text\/html(?:\s*;|$)/i.test(packet.headers?.['content-type']||''))throw Error('Okta publisher page unavailable')
  return new TextDecoder('utf-8',{fatal:true}).decode(packet.body)
 }
 const readOpening=url=>{
  const response=read(url);opening.set(url,response);return html(url,response)
 }
 const legacy=async(url,request)=>{
  if(!request.fresh&&opening.has(url)){
   const packet=opening.get(url);opening.delete(url);return handlePacket(await packet)
  }
  return transport(url,request)
 }
 return (async()=>{
  let useGreenhouse=false
  try{
   config.handoffs[0].verify(await readOpening(HOME))
   useGreenhouse=hasOktaGreenhouseBoard(await readOpening(BOARD))
  }catch{signal.throwIfAborted()}
  if(!useGreenhouse)return createFirstPartyHTMLScraper(config).run({...options,signal,transport:legacy})
  return runPublishedGreenhouse({
   fetchImpl:options.fetchImpl,now:options.now??(()=>new Date().toISOString()),signal,
   async readClosingPublisher(closingSignal){
    const request={fresh:true,signal:closingSignal}
    config.handoffs[0].verify(await html(HOME,read(HOME,request)))
    if(!hasOktaGreenhouseBoard(await html(BOARD,read(BOARD,request))))throw Error('Okta closing publisher declaration changed')
   },
  })
 })()
}
export const createOktaScraper=(defaults={})=>({run:options=>run({...defaults,...options})})
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const{saveToDB,saveToFile}=await import('../../scraper-support/utils/saveToDB.js')
 const jobs=await run()
 if(process.argv.includes('--dry-run'))saveToFile(jobs,path.join(currentDir,'jobs.json'))
 else await saveToDB(jobs,SOURCE)
}
