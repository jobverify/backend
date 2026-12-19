import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {fetchCurrentG7CrDeployment} from './currentDeployment20261206.js'

const HOME='https://noventiqai.com/'
const DEPLOYMENT='https://vapt-production-fbewe3c2f5axg3fu.centralindia-01.azurewebsites.net'
const allowed=new Set([HOME,HOME+'career/',...['data-protection-and-privacy-policy/','job-listings/','careers-sitemap.xml'].map(path=>DEPLOYMENT+'/'+path)])
const fail=(ok,message)=>{if(!ok)throw Object.assign(Error('G7 CR current transport: '+message),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}

export async function runCurrentG7Cr({fetchImpl=globalThis.fetch,signal:callerSignal,now=()=>new Date().toISOString(),maxJobs,requestIntervalMs=200}={}){
 callerSignal?.throwIfAborted()
 fail(Number.isFinite(requestIntervalMs)&&requestIntervalMs>=0&&requestIntervalMs<=2000,'bounded request interval')
 const deadline=AbortSignal.timeout(180000),signal=callerSignal?AbortSignal.any([callerSignal,deadline]):deadline
 const receipts=[]
 let totalBytes=0
 const read=async(url)=>{
  signal.throwIfAborted()
  const parsed=new URL(url)
  fail(allowed.has(url)||parsed.origin===DEPLOYMENT&&/^\/job-details\/[a-z0-9-]+\/$/.test(parsed.pathname)&&!parsed.search&&!parsed.hash,'undeclared request URL')
  fail(receipts.length<75,'finite request budget exceeded')
  if(receipts.length&&requestIntervalMs)await delay(requestIntervalMs,undefined,{signal})
  const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(15000)])
  const response=await fetchImpl(url,{method:'GET',redirect:'manual',headers:{Accept:url.endsWith('.xml')?'application/xml,text/xml':'text/html'},signal:requestSignal})
  await requireNativeHttpResponse(response,url,{context:'G7 CR current HTTP',signal:requestSignal,callerSignal})
  const type=response.headers.get('content-type')||''
  fail(url.endsWith('.xml')?/^(?:application|text)\/xml\b/i.test(type):/^text\/html\b/i.test(type),'unexpected response content type')
  const chunks=[];let bytes=0
  for await(const chunk of response.body){
   requestSignal.throwIfAborted();bytes+=chunk.length;totalBytes+=chunk.length
   fail(bytes<=2*1024*1024&&totalBytes<=32*1024*1024,'bounded response byte budget exceeded')
   chunks.push(chunk)
  }
  const body=Buffer.concat(chunks),text=body.toString('utf8')
  receipts.push({requestedUrl:url,responseUrl:response.url,status:response.status,bytes:body.length,bodySha256:createHash('sha256').update(body).digest('hex'),capturedAt:now()})
  signal.throwIfAborted()
  return text
 }
 const jobs=await fetchCurrentG7CrDeployment(await read(HOME),read,{now,maxJobs})
 signal.throwIfAborted()
 jobs.nativeCollectionEvidence.retainedResponses=receipts
 return jobs
}
