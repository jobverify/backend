import {boundedDeclaredPublicGet} from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'

export async function fetchBrainstormPage(url,{signal,userAgent}){
  signal?.throwIfAborted()
  const timeoutSignal=AbortSignal.timeout(15000)
  let terminal
  try{
    const originalResponse=await boundedDeclaredPublicGet(url,{
      signal:signal?AbortSignal.any([signal,timeoutSignal]):timeoutSignal,
      overflowError:new Error('Brainstorm Force public response exceeds the byte bound'),
      fetchImpl:async(requestedUrl,init)=>{
        let response,accepted=false,disposal
        const dispose=()=>disposal??=disposeResponseBody(response,{signal,bestEffort:true})
        const onAbort=()=>{void dispose().catch(()=>{})}
        try{
          response=await fetch(requestedUrl,{
            ...init,credentials:'omit',headers:{
              Accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              'User-Agent':userAgent,
            },
          })
          // Own the body while pending native timeout delivery is allowed to
          // settle. A response arriving after expiry cannot become admitted.
          init.signal.addEventListener('abort',onAbort,{once:true})
          await new Promise(resolve=>setTimeout(resolve,0))
          signal?.throwIfAborted();init.signal.throwIfAborted()
          try{
            // Admit header metadata before cleanup. Body cancellation has its
            // own grace period and cannot erase an already observed denial.
            await requireNativeHttpResponse({status:response.status,statusText:response.statusText,
              url:response.url,headers:response.headers,body:null},requestedUrl,
            {signal:init.signal,callerSignal:signal??null})
          }catch(error){terminal=error;throw error}
          accepted=true
          return response
        }catch(error){
          if(response&&!accepted)await dispose()
          signal?.throwIfAborted()
          if(terminal)throw terminal
          init.signal.throwIfAborted()
          throw error
        }finally{init.signal.removeEventListener('abort',onAbort)}
      },
    })
    signal?.throwIfAborted()
    return{url:originalResponse.url,html:Buffer.from(originalResponse.bodyBase64,'base64').toString('utf8'),originalResponse}
  }catch(error){
    signal?.throwIfAborted()
    if(terminal)throw terminal
    throw error
  }
}
