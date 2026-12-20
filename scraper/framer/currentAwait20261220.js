// Box fulfillment values so Promise resolution never assimilates an unchecked
// caller-owned then getter. Each getter and invocation has its own boundary.
export function waitCurrentValue(operation,{check,signal,disposeLate}={}){
 return new Promise((resolve,reject)=>{
  let settled=false,failure
  const disposed=new WeakSet()
  const ignore=fn=>{try{fn()}catch{/* Cleanup must not replace the owned failure. */}}
  const dispose=value=>{
   if(!disposeLate)return
   if(value!=null&&(typeof value==='object'||typeof value==='function')){if(disposed.has(value))return;disposed.add(value)}
   // A native Promise may already own a future response/reader when the
   // synchronous operation exhausts the budget. Subscribe intrinsically for
   // cleanup only; never invoke its overridden then getter after expiry.
   if(types.isPromise(value))ignore(()=>Reflect.apply(Promise.prototype.then,value,[dispose,()=>{}]))
   else ignore(()=>disposeLate(value,failure))
  }
  const detach=()=>signal?.removeEventListener('abort',aborted)
  const fail=reason=>{if(!settled){settled=true;failure=reason;detach();reject(reason)}}
  const rejected=error=>{if(settled)return;try{check()}catch(reason){error=reason}fail(error)}
  const aborted=()=>{try{check()}catch(error){fail(error);return}fail(signal.reason)}
  const accept=(value,seen=new Set())=>{
   if(settled){dispose(value);return}
   let queued
   try{
    check()
    const then=value!=null&&(typeof value==='object'||typeof value==='function')?value.then:undefined
    check()
    if(typeof then!=='function'){settled=true;detach();resolve({value});return}
    if(seen.has(value))throw TypeError('Cyclic caller thenable')
    seen.add(value)
    let called=false,invoking=true
    const fulfilled=next=>{if(called)return;called=true;if(invoking)queued={ok:true,value:next};else accept(next,seen)}
    const failed=error=>{if(called)return;called=true;if(invoking)queued={ok:false,value:error};else rejected(error)}
    let invocationError,threw=false
    try{Reflect.apply(then,value,[fulfilled,failed])}catch(error){threw=true;invocationError=error}
    check();invoking=false
    if(queued){if(queued.ok)accept(queued.value,seen);else rejected(queued.value)}
    else if(threw)rejected(invocationError)
   }catch(error){rejected(error);dispose(value);if(queued?.ok)dispose(queued.value)}
  }
  signal?.addEventListener('abort',aborted,{once:true})
  try{check()}catch(error){fail(error);return}
  queueMicrotask(()=>{if(settled)return;try{check();accept(operation())}catch(error){rejected(error)}})
 })
}
import {types} from 'node:util'
