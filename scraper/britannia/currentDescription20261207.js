import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import mammoth from 'mammoth'
import {readCurrentAltChunk} from './currentAltChunk20261218.js'
const profile=JSON.parse(readFileSync(new URL('./currentDeployment20261207.json',import.meta.url)))
const currentDocuments=JSON.parse(readFileSync(new URL('./currentDocuments20261218.json',import.meta.url)))
const hash=value=>createHash('sha256').update(value).digest('hex')
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Britannia current inventory: '+message),{code:'BRITANNIA_CURRENT_CONTRACT',abortRetries:true})}
const bounded=(promise,signal)=>new Promise((resolve,reject)=>{
 const cleanup=()=>signal.removeEventListener('abort',abort),abort=()=>{cleanup();reject(signal.reason)}
 if(signal.aborted)return abort();signal.addEventListener('abort',abort,{once:true})
 Promise.resolve(promise).then(v=>{cleanup();resolve(v)},e=>{cleanup();reject(e)})
})
let parserChecked=false
function checkParser(){
 if(parserChecked)return
 for(const[name,digest]of Object.entries(profile.documentParser.files))need(hash(readFileSync(new URL('../../node_modules/mammoth/'+name,import.meta.url)))===digest,'installed document parser changed')
 parserChecked=true
}
export function createCurrentDescriptionReader(options,signal,onRequest=()=>{}){
 let previous=0
 return async dto=>{
  need(dto.JobDescriptionVideoUrl==null||dto.JobDescriptionVideoUrl==='','unread video description criteria')
  if(dto.JobDescriptionBlobUrl==null||dto.JobDescriptionBlobUrl==='')return null
  const declared=profile.descriptionDocuments[dto.JobDescriptionBlobUrl]||currentDocuments[dto.JobDescriptionBlobUrl]
  need(declared&&declared.jobId===dto.JobId&&declared.jobCode===dto.JobCode&&declared.nativeTitle===dto.JobTitle,'unreviewed or unowned description document')
  need(!(options.fetchText||options.fetchJson)||options.fetchImpl,'original public document transport unavailable')
  const url=new URL(dto.JobDescriptionBlobUrl)
  need(url.origin==='https://hiringsolutions.blob.core.windows.net'&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash,'unreviewed description document origin')
  signal.throwIfAborted();const interval=options.requestIntervalMs??1000,wait=interval-(Date.now()-previous)
  if(wait>0)await delay(wait,undefined,{signal});previous=Date.now()
  const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(20000)])
  onRequest(url.href)
  const response=await bounded((options.fetchImpl||globalThis.fetch)(url.href,{method:'GET',redirect:'manual',credentials:'omit',signal:requestSignal,headers:{Accept:'application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword'}}),requestSignal)
  if(response.status!==200)throw Object.assign(Error('Britannia description document HTTP '+response.status+'; stopped without retry'),{status:response.status,abortRetries:true,publicReadFailure:true,softFailure:true,upstreamOutage:true,failureKind:[401,403,429].includes(response.status)?'public_access_denied':'network_or_timeout'})
  need(response.url===url.href,'description document response redirect changed')
  const contentType=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()
  need(declared.allowedContentTypes.includes(contentType),'description document MIME changed')
  const reader=response.body.getReader(),chunks=[];let size=0
  try{for(;;){const p=await bounded(reader.read(),requestSignal);if(p.done)break;size+=p.value.byteLength;need(size<=1024*1024,'oversized description document');chunks.push(Buffer.from(p.value))}}
  finally{try{await bounded(reader.cancel(),requestSignal)}catch{}reader.releaseLock()}
  const bytes=Buffer.concat(chunks)
  need(bytes.length===declared.bodyBytes&&hash(bytes)===declared.bodySHA256,'description document entity changed')
  if(declared.kind==='reviewed-ooxml-altchunk-html'){
   const document=await bounded(readCurrentAltChunk(bytes,declared,signal),signal)
   return{url:url.href,jobId:dto.JobId,bodySHA256:hash(bytes),bodyBytes:bytes.length,rawBodyBase64:bytes.toString('base64'),...document}
  }
  checkParser();signal.throwIfAborted()
  const text=await bounded(mammoth.extractRawText({buffer:bytes}),signal),html=await bounded(mammoth.convertToHtml({buffer:bytes},{externalFileAccess:false}),signal)
  need(hash(text.value)===declared.textSHA256&&hash(html.value)===declared.htmlSHA256,'description document full text changed or incomplete')
  need(text.value.includes('Position Title: '+declared.documentTitle),'description document title binding changed')
  signal.throwIfAborted()
  return{url:url.href,jobId:dto.JobId,bodySHA256:hash(bytes),bodyBytes:bytes.length,rawBodyBase64:bytes.toString('base64'),text:text.value,html:html.value,parser:profile.documentParser,parts:declared.parts,messages:[...text.messages,...html.messages],externalFileAccess:false,localModelsUsed:false,ocrUsed:false}
 }
}
