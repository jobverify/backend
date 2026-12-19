import {setTimeout as delay} from 'node:timers/promises'
import {DOMParser} from '@xmldom/xmldom'
import {buildHttpError,isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {disposeResponseBody,disposeResponseReader} from '../../scraper-support/shared/responseBodyDisposal.js'

export const KUMARAN_RSS_URL='https://careers.kumaran.com/jobs/Careers/rss'
const fail=message=>Object.assign(Error('Kumaran declared RSS: '+message),{abortRetries:true,failureKind:'parser_or_contract_error'})
const need=(value,message)=>{if(!value)throw fail(message)}
const children=node=>Array.from(node.childNodes).filter(child=>child.nodeType===1)
const one=(node,name)=>{const found=children(node).filter(child=>child.tagName===name);need(found.length===1,'ambiguous '+name);return found[0]}
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()

export function inspectKumaranRss(xml){
 need(typeof xml==='string'&&!/<!DOCTYPE|<!ENTITY/i.test(xml),'unsupported XML declaration')
 const error=message=>{throw fail('invalid XML: '+message)}
 const doc=new DOMParser({errorHandler:{warning:error,error,fatalError:error}}).parseFromString(xml,'application/xml')
 const root=doc.documentElement
 need(root?.tagName==='rss'&&root.getAttribute('version')==='2.0'&&children(root).length===1,'feed root changed')
 const channel=one(root,'channel'),fields=['title','language','link','pubDate','ttl','description','copyright']
 need(children(channel).every(n=>fields.includes(n.tagName)||n.tagName==='item'),'additional feed channel or continuation')
 for(const key of fields)one(channel,key)
 need(one(channel,'title').textContent==='Kumaran Systems - Careers'&&one(channel,'link').textContent===KUMARAN_RSS_URL,'feed employer/scope changed')
 const ids=new Set()
 return children(channel).filter(n=>n.tagName==='item').map(item=>{
  const keys=['title','link','description','guid','pubDate']
  need(children(item).length===keys.length&&children(item).every(n=>keys.includes(n.tagName)),'item fields changed')
  const values=Object.fromEntries(keys.map(key=>[key,one(item,key).textContent])),id=values.guid
  need(/^\d{8,30}$/.test(id)&&!ids.has(id)&&one(item,'guid').getAttribute('isPermaLink')==='false','duplicate or invalid native identity');ids.add(id)
  const url=new URL(values.link)
  need(url.origin==='https://careers.kumaran.com'&&!url.username&&!url.password&&!url.port&&!url.hash
   &&url.pathname.startsWith('/jobs/Careers/'+id+'/')&&!url.pathname.slice(('/jobs/Careers/'+id+'/').length).includes('/')
   &&url.search==='?source=RSS','item role identity changed')
  const description=readNativeDocument(values.description),spans=description.nodes(n=>n.tag==='span'&&['spandesc','spanreq'].includes(n.attrs.id))
  need(spans.length>=1&&spans.length<=2&&spans[0].attrs.id==='spandesc'&&(spans.length===1||spans[1].attrs.id==='spanreq'),'full native RSS criteria carrier changed')
  return{id,title:norm(values.title),url:url.href,criteria:norm(spans.map(span=>description.text(span)).join(' ')),description:values.description}
 })
}

// The employer's pageJson declares this exact public XML feed. It is read with
// original status/URL/MIME and a bounded body; no XML or application code runs.
export async function readKumaranRss(options={}){
 const {fetchImpl=globalThis.fetch,signal,requestIntervalMs=1000}=options
 const callerSignal=Object.hasOwn(options,'callerSignal')?options.callerSignal:signal
 signal?.throwIfAborted()
 if(requestIntervalMs){try{await delay(requestIntervalMs,undefined,{signal})}catch(error){signal?.throwIfAborted();throw error}}
 const started=performance.now()
 const requestSignal=AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(20000)])
 let response,reader,done=false,cleanupPromise,listener,primary,hasPrimary=false
 const check=()=>{
  callerSignal?.throwIfAborted();requestSignal.throwIfAborted()
  if(performance.now()-started>=20000)throw Object.assign(Error('Kumaran RSS request deadline exceeded'),{name:'TimeoutError',abortRetries:true})
 }
 const cleanup=()=>{
  if(!response&&!reader)return Promise.resolve()
  if(cleanupPromise)return cleanupPromise
  cleanupPromise=(async()=>{
   try{if(!done){if(reader)await disposeResponseReader(reader,{signal:requestSignal,bestEffort:true});else await disposeResponseBody(response,{signal:requestSignal,bestEffort:true})}}
   catch{/* Disposal cannot replace a known response failure or caller reason. */}
   finally{try{reader?.releaseLock?.()}catch{}}
  })()
  return cleanupPromise
 }
 const operation=Promise.resolve().then(async()=>{
  try{
   check()
   response=await fetchImpl(KUMARAN_RSS_URL,{method:'GET',redirect:'manual',credentials:'omit',signal:requestSignal,headers:{Accept:'application/rss+xml,application/xml,text/xml'}})
   // A returned denial is already known even when synchronous response work
   // consumed the remaining budget. Caller cancellation still takes priority;
   // an earlier settled asynchronous deadline cannot be changed by this task.
   callerSignal?.throwIfAborted()
   if(response.status!==200||isHttpAccessChallenge(response))throw Object.assign(buildHttpError(response,KUMARAN_RSS_URL),{abortRetries:true})
   check()
   need((response.url||KUMARAN_RSS_URL)===KUMARAN_RSS_URL&&/^(?:application\/(?:rss\+xml|xml)|text\/xml)\b/i.test(response.headers.get('content-type')||''),'feed response identity or MIME changed')
   reader=response.body?.getReader();need(reader,'feed response stream unavailable')
   const chunks=[];let size=0
   for(;;){check();const part=await reader.read();check();if(part.done){done=true;break}size+=part.value.byteLength;need(size<=4000000,'feed body exceeds bound');chunks.push(Buffer.from(part.value))}
   const body=Buffer.concat(chunks).toString('utf8'),rows=inspectKumaranRss(body)
   check();return{body,rows}
  }catch(error){primary=error;hasPrimary=true;throw error}
  finally{await cleanup()}
 })
 operation.catch(()=>{})
 try{
  const result=await Promise.race([operation,new Promise((_,reject)=>{
   listener=()=>reject(callerSignal?.aborted?callerSignal.reason:hasPrimary?primary:requestSignal.reason)
   requestSignal.addEventListener('abort',listener,{once:true});if(requestSignal.aborted)listener()
  })])
  check();return result
 }catch(error){callerSignal?.throwIfAborted();if(hasPrimary)throw primary;requestSignal.throwIfAborted();throw error}
 finally{if(listener)requestSignal.removeEventListener('abort',listener);await cleanup()}
}
