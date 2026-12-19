import https from 'node:https'
import {Readable} from 'node:stream'

const framingError=error=>[error,error?.cause].some(value=>value?.code==='HPE_INVALID_HEADER_TOKEN'
 ||/Response does not match the HTTP\/1\.1 protocol \(Invalid header value char\)/.test(String(value?.message??'')))

export function createScioNativeFetch({strictFetch=(...args)=>globalThis.fetch(...args),requestImpl=(...args)=>https.request(...args)}={}){
 return async(url,init)=>{
  init.signal?.throwIfAborted()
  try{return await strictFetch(url,init)}catch(error){
   init.signal?.throwIfAborted()
   if(new URL(url).origin!=='https://scioms.com')throw error
   const nativeRequest=insecureHTTPParser=>new Promise((resolve,reject)=>{
    const fail=e=>reject(init.signal?.aborted?init.signal.reason:e)
    let request
    try{
     request=requestImpl(url,{method:init.method,signal:init.signal,rejectUnauthorized:true,insecureHTTPParser,
      headers:{...init.headers,'Accept-Encoding':'identity'}},incoming=>{
      try{
       const headers=new Headers()
       for(const[key,value]of Object.entries(incoming.headers))if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(', '):value)
       const noBody=[204,205,304].includes(incoming.statusCode)
       if(noBody)incoming.resume()
       const response=new Response(noBody?null:Readable.toWeb(incoming),{status:incoming.statusCode,headers})
       Object.defineProperty(response,'url',{value:String(url)})
       resolve(response)
      }catch(e){incoming.destroy();fail(e)}
     })
     request.on('error',fail)
     request.end(init.body)
    }catch(e){request?.destroy();fail(e)}
   })
   if(framingError(error))return nativeRequest(true)
   if(error?.cause?.code!=='UND_ERR_RES_CONTENT_LENGTH_MISMATCH')throw error
   // The current fetch client reports this server's invalid header as a length
   // mismatch. Require an independent strict HTTP parser result before using
   // the existing header compatibility path. Body-stream errors remain fatal.
   try{return await nativeRequest(false)}catch(nativeError){
    init.signal?.throwIfAborted()
    if(!framingError(nativeError))throw nativeError
    return nativeRequest(true)
   }
  }
 }
}
