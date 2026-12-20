import assert from 'node:assert/strict'
import test from 'node:test'
globalThis.fetch=async()=>{throw Error('No network in timeout-alias regression')}
const {run,createAvataarScraper}=await import('./script.js')

test('cancelled primary timeout getter stops the next alias',async()=>{
 const caller=new AbortController();let later=0
 let caught;try{await run({signal:caller.signal,get sourceTimeoutMs(){caller.abort(null);return undefined},get timeoutMs(){later++;throw Error('Forbidden later alias')}})}catch(error){caught=error}
 assert.equal(caught,null);assert.equal(later,0)
})

test('cancelled timeout alias stops the defaults fallback',async()=>{
 const caller=new AbortController();let later=0
 const scraper=createAvataarScraper({get sourceTimeoutMs(){later++;throw Error('Forbidden defaults fallback')}})
 let caught;try{await scraper.run({signal:caller.signal,get timeoutMs(){caller.abort(0);return undefined}})}catch(error){caught=error}
 assert.equal(caught,0);assert.equal(later,0)
})

test('healthy nullish aliases reach the supported default without changing precedence',async()=>{
 const caller=new AbortController(),reason=Object.freeze({stopBeforeTransport:true}),order=[]
 const scraper=createAvataarScraper({get sourceTimeoutMs(){order.push('default-source');return null},get timeoutMs(){order.push('default-timeout');return 100}})
 let caught;try{await scraper.run({signal:caller.signal,get sourceTimeoutMs(){order.push('source');return undefined},get timeoutMs(){order.push('timeout');return null},get requestTimeoutMs(){caller.abort(reason);return 10}})}catch(error){caught=error}
 assert.equal(caught,reason);assert.deepEqual(order,['source','timeout','default-source','default-timeout'])
})

test('cancelled request timeout getter stops its ordinary defaults fallback',async()=>{
 const caller=new AbortController(),reason=Object.freeze({requestOptionCancelled:true});let later=0
 const scraper=createAvataarScraper({get requestTimeoutMs(){later++;throw Error('Forbidden request defaults fallback')}})
 let caught;try{await scraper.run({signal:caller.signal,get requestTimeoutMs(){caller.abort(reason);return undefined}})}catch(error){caught=error}
 assert.equal(caught,reason);assert.equal(later,0)
})
