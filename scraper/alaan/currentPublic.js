import {createHash} from 'node:crypto'
import {types} from 'node:util'
import {decodeHTML} from 'entities'
import {activeHead, readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {candidateIndiaCards, declaredEmployer, readAlaanListing, readAlaanRole, readEmployerListing} from './employerPublication.js'
import {ALAAN_CAREERS as HOME, ALAAN_KULA_BOARD, collectAlaanKula, declaresAlaanKulaWidget, isAlaanKulaURL} from './currentKula.js'

export const VERIFIED_SURFACE_SUMMARY = 'On December 30, 2026 UTC, Alaan’s careers widget and public Kula board agreed on 34 postings. The registered scraper verified all 24 India postings against their public role pages and reconciled the board again after collection.'
export const ALAAN_PUBLIC_METADATA = Object.freeze({source:'alaan',companyName:'Alaan',
  companyCareerPage:HOME,companyDomain:'alaan.com',countryFilter:'India',
  atsPlatform:'kula',paginationStrategy:'opening-and-closing-public-Kula-roster',
  extractionStrategy:'official-careers-widget+reciprocal-Kula-board+native-India-role-pages',zeroResultPolicy:'evidence-required',
  verifiedAt:null,verifiedOn:null,verifiedPublicJobCount:null,verifiedIndiaJobCount:null,
  sourceObservedNativeRecords:34,verifiedQualifiedIndiaJobCount:24,
  verifiedInventoryStatus:'complete-inventory',verifiedSurfaceSummary:VERIFIED_SURFACE_SUMMARY,
  runtimeInventoryVerification:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})

const own = (value,key) => {
  try {return value && ['object','function'].includes(typeof value) ? Object.getOwnPropertyDescriptor(value,key)?.value : undefined}
  catch {return undefined}
}
const describe = value => typeof own(value,'message')==='string' ? own(value,'message')
  : value===null ? 'null' : ['object','function'].includes(typeof value) ? 'Opaque read failure' : String(value)
const ignore = operation => {try {Promise.resolve(operation()).catch(()=>{})} catch {}}
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const headers = value => value instanceof Headers ? Object.fromEntries(value) : structuredClone(value??{})
const header = (value,name) => new Headers(value??{}).get(name)
const sortedHeaders = value => [...new Headers(value??{})].sort(([a],[b])=>a.localeCompare(b))
const denied = status => [401,402,403,406,407,429,451,999].includes(status)
const employerHosts = new Set(['www.linkedin.com','in.linkedin.com','ae.linkedin.com'])
const challenged = headers => ['cf-mitigated','x-amzn-waf-action'].some(name => header(headers,name)?.trim().toLowerCase()==='challenge')
const accountRedirect = (headers,url) => {
  const location=header(headers,'location')
  return location && URL.canParse(location,url) && /^\/(?:authwall|login|checkpoint|uas\/login)(?:\/|$)/i.test(new URL(location,url).pathname)
}
const typedArray = Object.getPrototypeOf(Uint8Array.prototype)
const intrinsic = key => Object.getOwnPropertyDescriptor(typedArray,key).get
const byteLength = intrinsic('byteLength'), byteOffset = intrinsic('byteOffset'), arrayBuffer = intrinsic('buffer')

const controls = options => {
  const limit = (name,fallback,maximum,minimum=1) => {
    const value=options[name]??fallback
    if(!Number.isSafeInteger(value)||value<minimum||value>maximum)throw RangeError('Alaan invalid '+name+' limit')
    return value
  }
  for(const name of ['timeoutMs','collectionTimeoutMs'])if(options[name]!=null)limit(name,1,name==='timeoutMs'?30000:180000)
  const requestTimeoutMs=limit('requestTimeoutMs',options.timeoutMs??15000,30000)
  const bounds={requestTimeoutMs,entityTimeoutMs:limit('entityTimeoutMs',requestTimeoutMs,30000),
    sourceTimeoutMs:limit('sourceTimeoutMs',options.collectionTimeoutMs??60000,180000),
    callbackTimeoutMs:limit('callbackTimeoutMs',10000,30000),
    maxResponseBytes:limit('maxResponseBytes',2*1024*1024,16*1024*1024),
    maxSourceBytes:limit('maxSourceBytes',8*1024*1024,32*1024*1024),
    maxTotalBytes:limit('maxTotalBytes',8*1024*1024,32*1024*1024),
    maxRequests:limit('maxRequests',12,128),maxPages:limit('maxPages',12,128)}
  if(options.maxJobs!=null)limit('maxJobs',0,1000000,0)
  for(const name of ['fetchPage','fetchImpl','fetchText','onMetadata','onAudit','onRecords','now','monotonicNow']) {
    if(options[name]!==undefined&&typeof options[name]!=='function')throw TypeError('Alaan invalid '+name+' callback or clock')
  }
  if(options.signal!==undefined&&!(options.signal instanceof AbortSignal))throw TypeError('Alaan invalid signal')
  if(options.heldHosts!==undefined&&!(options.heldHosts instanceof Set))throw TypeError('Alaan invalid heldHosts')
  return bounds
}

// Register cancellation before invoking any asynchronous boundary. Both sides
// are checked so a synchronous overrun or an ignored signal cannot escape.
const race = (operation,scope,disposeLate) => new Promise((resolve,reject)=>{
  let settled=false,reason
  const detach=()=>scope.signal.removeEventListener('abort',aborted)
  const fail=value=>{if(!settled){settled=true;reason=value;detach();reject(value)}}
  const aborted=()=>fail(scope.signal.reason)
  scope.signal.addEventListener('abort',aborted,{once:true})
  try {scope.check()} catch(error){fail(error);return}
  Promise.resolve().then(()=>{scope.check();return operation()}).then(value=>{
    if(settled){if(disposeLate)ignore(()=>disposeLate(value,reason));return}
    try {scope.check()} catch(error){fail(error);if(disposeLate)ignore(()=>disposeLate(value,error));return}
    settled=true;detach();resolve(value)
  },error=>{
    if(settled)return
    try {scope.check()} catch(expired){error=expired}
    fail(error)
  })
})

// The first-party document is read without executing scripts. Only the exact
// active employer profile link can declare a separate public publication.
const context = html => {
  const document=readNativeDocument(html),root=document.nodes(node=>node.tag==='root')[0]
  const children=(node,tag)=>node?.children.filter(child=>typeof child!=='string'&&!child.inert&&!child.nativeTagUnqualified&&child.tag===tag)??[]
  const page=children(root,'html'),head=children(page[0],'head'),body=children(page[0],'body'),titles=children(head[0],'title')
  if(page.length!==1||head.length!==1||body.length!==1||titles.length!==1
    ||decodeHTML(titles[0].raw??'').trim()!=='Join Our Team: Explore Careers at Alaan')throw Error('Alaan original careers publisher identity changed')
  const nodes=[]
  const walk=node=>{
    if(node.inert||node.nativeTagUnqualified||['math','svg','template','object','script','style'].includes(node.tag))return
    nodes.push(node)
    for(const child of node.children)if(typeof child!=='string')walk(child)
  }
  walk(body[0])
  const observations=[]
  const retain=(node,kind)=>observations.push({kind,documentUrl:HOME,text:document.text(node),
    vacancy:false,country:null,vacancyCount:null,enumerated:false,followed:false,
    sourceScopeComplete:false,lifecycleCleanupAllowed:false})
  const heading=nodes.find(node=>/^h[1-6]$/.test(node.tag)&&/^Open positions$/i.test(document.text(node)))
  if(heading)retain(heading,'hiring-context')
  const state=nodes.find(node=>node.attrs.id==='kula-state'&&/^Loading open roles\s*[.…]*$/i.test(document.text(node)))
  if(state)retain(state,'loading-context')
  return {observations,employer:declaredEmployer(document,HOME)}
}

export const runAlaanPublicRead = async (options={}) => {
  const realStarted=performance.now(),bounds=controls(options),caller=options.signal
  caller?.throwIfAborted()
  const wall=()=>{
    const value=options.now?options.now():new Date()
    if(!(value instanceof Date)&&!['string','number'].includes(typeof value))throw RangeError('Alaan invalid source clock')
    const date=new Date(value)
    if(value===''||!Number.isFinite(date.getTime()))throw RangeError('Alaan invalid source clock')
    return date.toISOString()
  }
  let previous=-1
  const monotonic=()=>{
    const value=options.monotonicNow?options.monotonicNow():performance.now()
    if(!Number.isFinite(value)||value<0||value<previous)throw RangeError('Alaan invalid monotonic clock')
    previous=value;return value
  }
  const held=options.heldHosts??new Set()
  const audit={source:'alaan',sourceMetadata:ALAAN_PUBLIC_METADATA,startedAt:wall(),completedAt:null,
    outcome:'coverage-gap',bounds,responses:[],rawPages:[],observations:[],issues:[],decodedBytes:0,
    sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,nativeReportedTotal:null,nativeIndiaTotal:null,
    inventoryVerifiedAt:null,lifecycleCleanupAllowed:false,redirectsFollowed:false,nativeListing:null,terminalAccess:null,
    corporateJavaScriptExecuted:false,subresourcesRequested:false,heldHosts:[...held]}
  let firstParty=false
  const inventory=()=>{
    const pagesFetched = audit.responses.filter(row=>row.bodyComplete&&row.transportQualified).length
    if (audit.kulaAttempted) {
      const complete = audit.kula?.complete === true && audit.kula.qualified > 0
      return {status:complete?'complete-inventory':'coverage-gap',surface:ALAAN_KULA_BOARD,firstParty,listingComplete:complete,
        lifecycleCleanupAllowed:false,pagesFetched,reportedTotal:audit.kula?.observed??null,
        indiaFacetCount:complete?audit.kula.qualified:null,verifiedAt:complete?audit.completedAt:null,
        reason:complete?'Both reads of Alaan’s public Kula roster agree with the verified India role pages.'
          :'The public Kula roster or its India role details could not be fully reconciled.'}
    }
    return {status:'coverage-gap',surface:audit.nativeListing?.url??HOME,firstParty,listingComplete:false,
    pagesFetched,
    reportedTotal:null,indiaFacetCount:null,verifiedAt:null,
    reason:audit.terminalAccess ? `The published employer listing contains ${audit.nativeListing?.observedCards??'unconfirmed'} observed cards. HTTP ${audit.terminalAccess.status} held the anonymous LinkedIn read. Current publishable and wider vacancy totals remain unknown.`
      : audit.nativeListing ? 'The employer listing supplies observations and individually qualified role details. Wider current vacancy totals remain unknown.'
        : 'The configured careers document supplies hiring and loading context. No employer vacancy inventory was independently qualified.'}
  }
  const failure=(message,details={})=>Object.assign(Error('Alaan '+message),{source:'alaan',softFailure:true,
    abortRetries:true,failureKind:'source_inventory_unavailable',lifecycleCleanupAllowed:false,...details})
  const scope=(name,milliseconds,parent)=>{
    const controller=new AbortController(),start=name==='source'?realStarted:performance.now(),logical=monotonic()
    const timeout=failure(name+' deadline exceeded',{failureKind:'network_or_timeout'})
    const signal=AbortSignal.any([controller.signal,...(parent?[parent.signal]:[]),...(caller?[caller]:[])])
    const timer=setTimeout(()=>controller.abort(timeout),Math.max(1,milliseconds-(performance.now()-start)))
    const check=()=>{
      caller?.throwIfAborted();parent?.check()
      if(!controller.signal.aborted&&Math.max(performance.now()-start,monotonic()-logical)>=milliseconds)controller.abort(timeout)
      signal.throwIfAborted()
    }
    return {signal,check,close:()=>clearTimeout(timer)}
  }
  const source=scope('source',bounds.sourceTimeoutMs),cancelled=new WeakSet(),released=new WeakSet()
  const release=reader=>{if(reader&&!released.has(reader)){released.add(reader);ignore(()=>reader.releaseLock())}}
  const cancelReader=(reader,reason)=>{
    if(reader&&!cancelled.has(reader)){cancelled.add(reader);ignore(()=>reader.cancel(reason))}
    release(reader)
  }
  const cancelBody=(response,reason)=>ignore(()=>{
    const body=response?.body
    if(body&&!cancelled.has(body)){cancelled.add(body);return body.cancel(reason)}
  })
  const remaining=()=>Math.min(bounds.maxResponseBytes,bounds.maxSourceBytes-audit.decodedBytes,bounds.maxTotalBytes-audit.decodedBytes)
  const requireBytes=size=>{if(size>remaining())throw failure('original response body byte limit exceeded')}
  const clocks=(page,row,validate=true)=>{
    const receipt=own(page,'originalReceipt'),raw={},receiptRaw={}
    const diagnostic=value=>value===null||['string','boolean'].includes(typeof value)||typeof value==='number'&&Number.isFinite(value)
      ?value:{unretainedType:typeof value}
    for(const key of ['sourceRequestedAt','requestedAt','sourceCompletedAt','completedAt']){
      const value=own(page,key),original=own(receipt,key)
      if(value!==undefined)raw[key]=diagnostic(value)
      if(original!==undefined)receiptRaw[key]=diagnostic(original)
    }
    if(Object.keys(receiptRaw).length)raw.originalReceipt=receiptRaw
    row.rawAcquisitionClocks=raw
    let invalid=false,present=false
    for(const [key,alias] of [['sourceRequestedAt','requestedAt'],['sourceCompletedAt','completedAt']]){
      const values=[own(page,key),own(page,alias),own(receipt,key),own(receipt,alias)].filter(value=>value!=null)
      present ||= values.length>0
      const qualified=values.every(value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&value===values[0])
      row[key]=qualified?values[0]??null:null
      if(!qualified)invalid=true
    }
    if(row.sourceRequestedAt&&row.sourceCompletedAt&&Date.parse(row.sourceCompletedAt)<Date.parse(row.sourceRequestedAt)){
      row.sourceRequestedAt=null;row.sourceCompletedAt=null;invalid=true
    }
    row.acquisitionClocksQualified=invalid?false:present?true:null
    if(invalid&&validate)throw failure('invalid or contradictory original acquisition clock')
  }
  const remember=(page,row)=>{
    if(!page||typeof page!=='object')throw failure('original response unavailable')
    Object.assign(row,{status:page.status??null,finalUrl:page.finalUrl??page.url??null,headers:headers(page.headers)})
    row.sourceHttpDate=page.sourceHttpDate??header(row.headers,'date')
    if(denied(row.status)){held.add(new URL(row.requestUrl).hostname);audit.heldHosts=[...held]}
    // Acquisition fields are independent of the entity. Retain each valid
    // clock now, and keep conflicting originals as explicitly unqualified data.
    clocks(page,row,false)
  }
  const rawMetadata=(page,row)=>({url:page.url??null,requestedUrl:page.requestedUrl??null,status:row.status,
    headers:structuredClone(row.headers),sourceHttpDate:row.sourceHttpDate,
    ...structuredClone(row.rawAcquisitionClocks),acquisitionClocksQualified:row.acquisitionClocksQualified})
  const retainKulaReceipt=(page,row,index)=>{
    row.bodyBase64=null;row.bodyRedacted=true
    audit.rawPages[index]={...rawMetadata(page,row),bytes:row.bytes,sha256:row.sha256,bodyRedacted:true}
  }
  const retainBytes=(page,row,allowEmpty=false)=>{
    const encoded=page.bodyBase64
    if(typeof encoded!=='string'||!encoded&&!allowEmpty)throw failure('original response body unavailable')
    if(encoded.length>Math.ceil(remaining()/3)*4)throw failure('original response body byte limit exceeded')
    if(encoded.length%4||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))throw failure('original response body encoding is malformed')
    const bytes=Buffer.from(encoded,'base64');requireBytes(bytes.length)
    if(bytes.toString('base64')!==encoded)throw failure('original response body encoding is not canonical')
    Object.assign(row,{bodyBase64:encoded,bytes:bytes.length,sha256:hash(bytes),bodyComplete:true})
    audit.decodedBytes+=bytes.length
    return bytes
  }
  const validateOriginal=(page,row)=>{
    clocks(page,row)
    if(page.bytes!=null&&page.bytes!==row.bytes||page.sha256!=null&&page.sha256!==row.sha256)throw failure('original body digest or byte count contradicts supplied evidence')
    const receipt=page.originalReceipt
    if(receipt&&(receipt.status!==row.status||receipt.requestedUrl!==row.requestUrl||receipt.finalUrl!==row.finalUrl
      ||receipt.bytes!==row.bytes||receipt.sha256!==row.sha256
      ||JSON.stringify(sortedHeaders(receipt.headers))!==JSON.stringify(sortedHeaders(row.headers))))throw failure('original receipt contradicts supplied response')
    const dates=[page.sourceHttpDate,receipt?.sourceHttpDate,header(row.headers,'date')].filter(value=>value!=null)
    if(dates.some(value=>value!==dates[0]))throw failure('original HTTP date contradicts supplied headers')
  }
  const stamp=(target,key,rejected)=>{
    try {target[key]=wall()}catch(error){
      if(!rejected)throw error
      target[key]=null;audit.issues.push({kind:'completion-clock-unavailable',message:describe(error)})
    }
  }
  const read=async(url=HOME)=>{
    source.check()
    const host=new URL(url).hostname,external=url!==HOME,kula=isAlaanKulaURL(url)
    const family=kula?new Set([host]):external?employerHosts:new Set(['www.alaan.com','alaan.com'])
    if([...family].some(member=>held.has(member)))throw failure('public host held after denial',{failureKind:'blocked_or_access_denied'})
    if(audit.responses.length>=bounds.maxRequests||audit.responses.length>=bounds.maxPages)throw failure('request/page limit exceeded')
    const row={requestUrl:url,observedRequestedAt:wall(),observedCompletedAt:null,status:null,finalUrl:null,headers:{},
      sourceRequestedAt:null,sourceCompletedAt:null,sourceHttpDate:null,bodyBase64:null,bytes:null,sha256:null,bodyComplete:false,transportQualified:false}
    audit.responses.push(row)
    const request=scope('request',bounds.requestTimeoutMs,source)
    const init={method:'GET',redirect:'manual',credentials:'omit',signal:request.signal,maxResponseBytes:bounds.maxResponseBytes,
      headers:{Accept:'text/html','User-Agent':'Mozilla/5.0 (compatible; Jobverify scraper)'},throwIfAborted:request.check}
    const holdAccess=accessChallenge=>{
      held.add(host);audit.heldHosts=[...held]
      const access= {url,status:row.status,accessChallenge,retryAfter:header(row.headers,'retry-after')}
      if(external)audit.terminalAccess=access
      return failure('original public access held at HTTP '+row.status,{...access,httpStatus:row.status,terminalNativeAccess:true,
        headers:row.headers,failureKind:'blocked_or_access_denied',upstreamOutage:true})
    }
    let page,response,reader,rawIndex,complete=false,rejected=false,rejection
    try {
      // Composed callers are supported: fetchPage retains original metadata;
      // otherwise fetchImpl wins over the decoded-only fetchText compatibility.
      if(options.fetchPage)page=await race(()=>options.fetchPage(url,init),request,cancelBody)
      else if(options.fetchText&&!options.fetchImpl){
        const text=await race(()=>options.fetchText(url,init),request)
        if(typeof text!=='string'||!text.trim())throw failure('decoded response body unavailable')
        requireBytes(Buffer.byteLength(text));audit.decodedBytes+=Buffer.byteLength(text)
        audit.rawPages.push({url,decodedText:text,transportQualified:false})
        row.finalUrl=url;row.decodedText=text
        audit.issues.push({kind:'unqualified-decoded-only-transport',url})
        request.check();return {html:text,qualified:false}
      } else {
        const startedAt=wall()
        response=await race(()=>(options.fetchImpl??globalThis.fetch)(url,init),request,cancelBody)
        page={url:response?.url,status:response?.status,headers:headers(response?.headers),sourceRequestedAt:startedAt}
      }
      request.check();rawIndex=audit.rawPages.length
      remember(page,row)
      // A rejected oversized entity must not be copied into retained evidence
      // before the same response/source byte allowance has admitted it.
      audit.rawPages.push(rawMetadata(page,row))
      const isChallenge=challenged(row.headers)
      if(isChallenge||accountRedirect(row.headers,url)||external&&denied(row.status))throw holdAccess(isChallenge)
      const roleRedirect=kula&&row.status===308&&/^\/alaan\/[1-9]\d*$/.test(new URL(url).pathname)
      const httpError=Number.isInteger(row.status)&&row.status>=100&&row.status<=599&&row.status!==200&&!roleRedirect
        ?failure('original public HTTP '+row.status,{status:row.status,headers:row.headers,
          failureKind:denied(row.status)?'blocked_or_access_denied':'source_inventory_unavailable'}):null
      let bytes
      try {
        if(response){
          const declared=header(row.headers,'content-length')
          if(declared!=null&&(!/^\d+$/.test(declared)||Number(declared)>remaining()))throw failure('declared response byte limit exceeded')
          if(roleRedirect&&response.body===null)page.bodyBase64=''
          else {
            if(!response.body?.getReader)throw failure('original readable body unavailable')
            const entity=scope('entity',bounds.entityTimeoutMs,request)
            try {
              reader=await race(()=>response.body.getReader(),entity,cancelReader)
              const chunks=[];let size=0
              for(;;){
                const chunk=await race(()=>reader.read(),entity);entity.check()
                if(chunk.done)break
                if(!types.isUint8Array(chunk.value))throw failure('native response chunk is not a Uint8Array')
                const length=byteLength.call(chunk.value);requireBytes(size+length)
                chunks.push(Buffer.from(new Uint8Array(arrayBuffer.call(chunk.value),byteOffset.call(chunk.value),length)))
                size+=length;row.bytesRead=size;entity.check()
              }
              page.bodyBase64=Buffer.concat(chunks,size).toString('base64')
            } finally {entity.close()}
          }
        }
        bytes=retainBytes(page,row,roleRedirect)
        // Canonical admitted bytes survive clock/provenance qualification or
        // completion-clock failure. A missing clock is never filled by a guess.
        // Known Kula documents are retained as receipts to omit the widget credential.
        const redact=kula||!external&&bytes.includes('https://api.kula.ai/v1/job-boards/job-posts')&&bytes.includes('job_board_url')
        if(redact)retainKulaReceipt(page,row,rawIndex)
        else audit.rawPages[rawIndex]=structuredClone(page)
        if(response){
          page.sourceCompletedAt=wall()
          if(!redact)audit.rawPages[rawIndex]=structuredClone(page)
        }
        validateOriginal(page,row)
      } catch(error){
        caller?.throwIfAborted()
        if(!httpError)throw error
        audit.issues.push({kind:'error-response-retention-incomplete',message:describe(error)})
        Object.defineProperty(httpError,'bodyReadError',{value:error,configurable:true})
      }
      if(httpError)throw httpError
      if(row.status!==200&&!roleRedirect)throw failure('original response status unavailable')
      if(page.url!==url||row.finalUrl!==url||page.requestedUrl!==undefined&&page.requestedUrl!==url)throw failure('original response URL identity changed')
      if(roleRedirect){
        const redirect=header(row.headers,'location')
        if(!redirect)throw failure('public Kula role redirect has no target')
        request.check();row.transportQualified=true;complete=true
        return {redirect,qualified:true}
      }
      if(!/^text\/html(?:\s*;|$)/i.test(header(row.headers,'content-type')??''))throw failure('original response HTML MIME is unqualified')
      let text
      try {text=new TextDecoder('utf8',{fatal:true}).decode(bytes)}catch(cause){throw failure('original response is not valid UTF8',{cause})}
      if(['html','text','body'].some(key=>typeof page[key]==='string'&&page[key]!==text))throw failure('decoded text contradicts original response bytes')
      if(!text.trim())throw failure('original response body unavailable')
      if(activeHead(text).titles.some(title=>/^(?:just a moment|request blocked|access denied|attention required|linkedin login|sign in)/i.test(title)))throw holdAccess(true)
      const kulaPublisher=!external&&declaresAlaanKulaWidget(text)
      request.check();row.transportQualified=true;complete=true
      return {html:text,qualified:true,kulaPublisher}
    } catch(error){
      rejected=true;rejection=error
      // A thrown transport denial may carry its own immutable original entity.
      // Retention is best effort and can never replace that original rejection.
      const original=own(error,'originalResponse')
      if(original&&original!==page){
        try {
          remember(original,row)
          const index=audit.rawPages.length;audit.rawPages.push(rawMetadata(original,row))
          retainBytes(original,row);audit.rawPages[index]=structuredClone(original)
          validateOriginal(original,row)
        }
        catch(retention){audit.issues.push({kind:'rejected-original-retention-incomplete',message:describe(retention)})}
      } else if(!original&&!page&&Number.isInteger(own(error,'status'))){
        const metadata={}
        for(const key of ['status','headers','url','finalUrl','requestedUrl','bodyBase64','bytes','sha256',
          'sourceRequestedAt','sourceCompletedAt','requestedAt','completedAt','sourceHttpDate']){
          const value=own(error,key);if(value!==undefined)metadata[key]=value
        }
        row.status=metadata.status
        if(denied(row.status)){held.add(host);audit.heldHosts=[...held]}
        try {
          remember(metadata,row)
          const index=audit.rawPages.length;audit.rawPages.push(rawMetadata(metadata,row))
          if(metadata.bodyBase64!==undefined){
            retainBytes(metadata,row);audit.rawPages[index]=structuredClone(metadata);validateOriginal(metadata,row)
          } else clocks(metadata,row)
        }
        catch(retention){audit.issues.push({kind:'rejected-status-retention-incomplete',message:describe(retention)})}
      }
      caller?.throwIfAborted()
      if(external&&denied(row.status)&&!audit.terminalAccess)throw Object.assign(holdAccess(challenged(row.headers)),{cause:error})
      const transportCode=own(error,'code')??own(own(error,'cause'),'code')
      if(external&&typeof transportCode==='string'&&/^(?:ERR_(?:TLS|SSL)_|CERT_|UNABLE_TO_VERIFY_|SELF_SIGNED_)/.test(transportCode)){
        throw failure('public TLS transport held',{cause:error,terminalNativeAccess:true,failureKind:'network_or_timeout'})
      }
      throw error
    } finally {
      request.close()
      if(reader){if(!complete)cancelReader(reader,rejection);else release(reader)}
      else if(response)cancelBody(response,rejection)
      stamp(row,'observedCompletedAt',rejected)
    }
  }
  const deliver=async(name,value)=>{
    if(!options[name])return
    const callback=scope(name,bounds.callbackTimeoutMs,source)
    try {await race(()=>options[name](structuredClone(value),{signal:callback.signal,throwIfAborted:callback.check}),callback)}
    finally {callback.close()}
  }
  let rejected=false,rejection
  const records=[]
  const reject=error=>{if(!rejected){rejected=true;rejection=error}audit.outcome='failed'}
  try {
    try {
      const page=await read();source.check()
      const {observations,employer}=context(page.html);source.check()
      if(page.qualified){firstParty=true;audit.observations=observations}
      if(page.qualified&&page.kulaPublisher){
        audit.kulaAttempted=true
        if(options.maxRequests==null)bounds.maxRequests=128
        if(options.maxPages==null)bounds.maxPages=128
        if(options.maxSourceBytes==null)bounds.maxSourceBytes=24*1024*1024
        if(options.maxTotalBytes==null)bounds.maxTotalBytes=24*1024*1024
        const {jobs,...kula}=await collectAlaanKula({read,check:source.check,now:audit.startedAt,maxJobs:options.maxJobs})
        audit.kula=kula
        records.push(...jobs)
      } else if(page.qualified&&employer){
        const profile=await read(employer),url=readEmployerListing(profile.html)
        const board=await read(url),listing=readAlaanListing(board.html)
        audit.nativeListing={url,reportedCards:listing.reportedCards,observedCards:listing.cards.length,
          observedIndiaCards:listing.indiaCards.length,completeDisplay:listing.completeDisplay,qualifiedDetails:0}
        const candidates=candidateIndiaCards(listing,audit.startedAt)
        for(const card of candidates){
          if(audit.responses.length>=Math.min(bounds.maxRequests,bounds.maxPages)||records.length>=(options.maxJobs??Infinity))break
          try {
            const detail=await read(card.url)
            records.push(readAlaanRole(detail.html,card,audit.startedAt))
            audit.nativeListing.qualifiedDetails=records.length
          } catch(error){
            source.check()
            if(error.terminalNativeAccess&&records.length===0)throw error
            audit.issues.push({kind:'native-role-unqualified',url:card.url,message:describe(error)})
            if(error.terminalNativeAccess)break
          }
        }
      }
      await deliver('onRecords',records);source.check()
    } catch(error){caller?.throwIfAborted();reject(error);audit.issues.push({kind:'public-read-failed',message:describe(error)})}
    try {stamp(audit,'completedAt',rejected)}catch(error){reject(error)}
    audit.inventoryEvidence=inventory()
    for(const name of ['onMetadata','onAudit']){
      try {await deliver(name,name==='onMetadata'?ALAAN_PUBLIC_METADATA:audit)}catch(error){
        caller?.throwIfAborted();reject(error)
        audit.issues.push({kind:'failure-evidence-delivery-failed',callback:name,message:describe(error)})
      }
    }
    if(rejected)throw rejection
    source.check()
    const jobs=attachInventoryEvidence(records,inventory())
    attachSourceObservationEvidence(jobs,{source:'alaan',recordKind:audit.kula?'vacancy-rows':'hiring-signals',
      observedRecordCount:audit.kula?.observed??audit.observations.length,
      observedVacancyCount:audit.kula?.observed??records.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
    const retained=structuredClone(audit)
    Object.defineProperties(jobs,{nativeCollectionEvidence:{value:retained,configurable:true},sourceAudit:{value:retained},
      metadata:{value:structuredClone(ALAAN_PUBLIC_METADATA)}})
    return jobs
  } catch(error){
    caller?.throwIfAborted();audit.outcome='failed';audit.inventoryEvidence=inventory()
    // Never assign through error accessors or mutate frozen/opaque reasons.
    // onAudit remains the independent evidence channel when attachment cannot.
    try {
      if(error&&typeof error==='object'&&Object.isExtensible(error))for(const [key,value] of Object.entries({
        sourceAudit:structuredClone(audit),inventoryEvidence:inventory(),lifecycleCleanupAllowed:false})){
        const field=Object.getOwnPropertyDescriptor(error,key)
        if(!field||field.configurable&&Object.hasOwn(field,'value'))Object.defineProperty(error,key,{value,configurable:true})
      }
    } catch {}
    throw error
  } finally {source.close()}
}
