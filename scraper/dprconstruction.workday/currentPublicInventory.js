import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {readNativeDocument,activeHead,activeRecruitmentNavigationDeclarations,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {buildHttpError,isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const source='dprconstruction',career='https://www.dpr.com/company/careers',root='https://careers.dpr.com/',board=root+'careers'
const deployments=[{
 clientURL:root+'gen/js/pcsxPwa.22337689ec41e1e8.js',
 clientHash:'151db9b39217169b43a82d105ed8c24e0057913d4fdd7d72189dbab6cdc90d29',
 configHash:'9528423df824382374986776415b18c3b39b66688c1dfc48b621daf30a28d19f',
 searchDeclaration:'"/api/pcsx/search?domain=".concat(c,"&query=").concat(r,"&location=").concat(n,"&start=").concat(i)',
 lifecycleCleanupAllowed:true,
},{
 clientURL:root+'gen/js/pcsxPwa.00cc1be7ba6d641b.js',
 clientHash:'3bc9d8136851c8d41865ffc326605ef0bd4459a0a3064a196bdc698e760a1b81',
 configHash:'b7ab56bd9f76b2f605bf04544b221992be5ec722c622d423dea061aa7b51e945',
 searchDeclaration:'"/api/pcsx/search?domain=".concat(u,"&query=").concat(r,"&location=").concat(n,"&start=").concat(i)',
 lifecycleCleanupAllowed:false,
}]
const countryNames={'United States of America':'US',USA:'US',Germany:'DE',Switzerland:'CH',India:'IN'}
const check=(ok,message)=>{if(!ok)throw Error('[dprconstruction] '+message)}
const one=(items,label)=>{check(items.length===1,'one current '+label+' required');return items[0]}
const hash=value=>createHash('sha256').update(value).digest('hex')
const equal=(left,right)=>JSON.stringify(left)===JSON.stringify(right)
const activeFrame=node=>node.activeFrame||!node.inert&&node.children.some(child=>typeof child!=='string'&&activeFrame(child))
const document=(html,title)=>{
 if(title)check(equal(activeHead(html).titles,[title]),'current public employer title changed')
 const doc=readNativeDocument(html,{sourceRanges:true})
 check(!activeFrame(doc.nodes(node=>node.tag==='root')[0]),'additional active public inventory frame unresolved')
 check(activeRecruitmentNavigationDeclarations(html).length===0,'additional active recruitment navigation handoff unresolved')
 return doc
}
export const readCurrentDprBinding=html=>{
 const doc=document(html,'Working at DPR | DPR Construction'),anchors=doc.nodes(node=>node.tag==='a'&&node.attrs.href)
 const all=one(anchors.filter(node=>doc.text(node)==='View all job openings'),'all job openings handoff')
 check(new URL(all.attrs.href,career).href===root,'current all-openings board binding changed')
 const known=new Set([career,'https://www.dpr.com/es/company/careers',root,...['experienced-professionals','craft','early-professionals','recruiting-agencies','fraud-statement','benefits'].map(path=>career+'/'+path)])
 for(const anchor of anchors){
  const target=new URL(anchor.attrs.href,career);target.hash=''
  if(!['http:','https:'].includes(target.protocol))continue
  const recruitment=/\/(?:careers?|jobs?|openings?|vacancies)(?:\/|$)/i.test(target.pathname)||/\b(?:view (?:all )?(?:job )?openings|other openings|view jobs)\b/i.test(doc.text(anchor))
  check(!recruitment||known.has(target.href),'additional public recruitment handoff unresolved')
 }
 return {officialURL:career,declaredRoot:root,inventoryURL:board,label:'View all job openings'}
}
export const readCurrentDprConfiguration=html=>{
 const doc=document(html,'Careers at DPR Construction'),tree=doc.nodes(node=>node.tag==='root')[0],carriers=[]
 const visit=(node,blocked=false)=>{
  if(node.attrs?.id==='pcsx-data')carriers.push({node,blocked})
  const next=blocked||node.inert||node.tag==='template'||node.nativeTagUnqualified
  for(const child of node.children||[])if(typeof child!=='string')visit(child,next)
 }
 visit(tree)
 const {node,blocked}=one(carriers,'declared PCSx data carrier')
 check(node.tag==='code'&&!blocked&&node.children.every(child=>typeof child==='string'),'native client data carrier is not the declared body text contract')
 const data=JSON.parse(decodeNativeEntities(node.children.join(''))),config=data.configs?.pcsxConfig
 check(data.domain==='dpr.com'&&config?.enabled===true&&config.branding?.companyName==='DPR Construction','native employer/domain binding changed')
 const deployment=deployments.find(item=>item.configHash===hash(JSON.stringify(config)))
 check(deployment,'current public search/configuration contract changed')
 const {clientURL,clientHash,configHash}=deployment
 const client=one(doc.nodes(item=>item.tag==='script'&&/pcsxPwa/.test(item.attrs.src||'')),'declared public PCSx client')
 check(new URL(client.attrs.src,board).href===clientURL,'declared public client route changed')
 return {domain:data.domain,companyName:config.branding.companyName,clientURL,clientHash,configHash,
  publicFilter:config.searchConfig.basePositionFq,autoLocationFilter:config.searchConfig.locationSearch.autoFillLocationConfig.enabled}
}
export const verifyCurrentDprClient=(client,configuration)=>{
 const digest=hash(client),deployment=deployments.find(item=>item.clientHash===digest&&(!configuration||item.clientHash===configuration.clientHash))
 check(deployment,'current public PCSx client contract changed')
 check(client.includes('JSON.parse((null==(n=document.getElementById("pcsx-data"))?void 0:n.textContent)||"{}")')
  &&client.includes(deployment.searchDeclaration)
  &&client.includes('this.start=0,this.num=10'),'reviewed public client data/search/pagination declaration missing')
}
const endpoint=start=>root+`api/pcsx/search?domain=dpr.com&query=&location=&start=${start}&`
const detailURL=id=>root+`api/pcsx/position_details?position_id=${id}&domain=dpr.com&hl=en`
const payloadData=payload=>{
 check(payload?.status===200&&payload.error?.message===''&&payload.data&&typeof payload.data==='object','native public API response incomplete')
 return payload.data
}
export const readCurrentDprPage=(payload,start,expectedTotal)=>{
 const data=payloadData(payload)
 check(Number.isSafeInteger(data.count)&&data.count>0&&data.count<=800&&(expectedTotal===undefined||data.count===expectedTotal),'native public total changed or outside bound')
 check(equal(data.appliedFilters,{})&&data.sortBy==='timestamp','current public search has an unexpected applied filter or sort')
 check(Array.isArray(data.positions)&&data.positions.length===Math.min(10,data.count-start),'native page row count does not reconcile')
 const records=data.positions.map(row=>{
  check(Number.isSafeInteger(row.id)&&row.id>0&&typeof row.name==='string'&&row.name.trim()&&row.atsJobId===row.displayJobId
   &&/^JR-\d+$/.test(row.atsJobId)&&row.positionUrl===`/careers/job/${row.id}`,'native role identity incomplete or inconsistent')
  check(Array.isArray(row.locations)&&row.locations.length>0&&row.locations.every(location=>typeof location==='string'&&location.trim())
   &&Array.isArray(row.standardizedLocations)&&row.standardizedLocations.length===row.locations.length,'native complete location arrays missing')
  const countries=row.locations.map(location=>countryNames[location.split(',').at(-1).trim()]||null)
  countries.forEach((country,index)=>{
   const code=row.standardizedLocations[index].split(',').at(-1).trim()
   check(!country||code===country,'native explicit and standardized location countries conflict')
  })
  return {id:row.id,jobId:row.atsJobId,title:row.name,sourceUrl:root.slice(0,-1)+row.positionUrl,
   nativeLocations:row.locations,nativeStandardizedLocations:row.standardizedLocations,workLocationOption:row.workLocationOption,
   countryEvidence:{kind:'native-explicit-location-country-with-all-location-array-validation',nativeLocationCountries:countries,nativeRoleCountryComplete:countries.every(Boolean)}}
 })
 check(new Set(records.map(row=>row.id)).size===records.length,'duplicate native page role identity')
 return {total:data.count,records}
}
export const readCurrentDprRoleCountry=(payload,html,expected)=>{
 const data=payloadData(payload)
 check(data.id===expected.id&&data.atsJobId===expected.jobId&&data.name===expected.title&&data.publicUrl===expected.sourceUrl
  &&equal(data.locations,expected.nativeLocations)&&equal(data.standardizedLocations,expected.nativeStandardizedLocations),'native detail identity or location arrays changed')
 check(equal(data.efcustomTextCustomCompany,['DPR Construction']),'native current role employer unresolved')
 const doc=document(html),schemas=doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json').map(node=>JSON.parse(node.raw))
 const role=one(schemas.filter(item=>item['@type']==='JobPosting'),'native role JobPosting')
 check(role.title===expected.title&&role.url===expected.sourceUrl&&role.hiringOrganization?.name==='DPR Construction'
  &&role.hiringOrganization.sameAs==='dpr.com','native role schema identity or employer changed')
 check(Array.isArray(role.jobLocation)&&role.jobLocation.length===expected.nativeLocations.length,'native role schema location count differs')
 const countries=role.jobLocation.map(location=>{
  const country=location.address?.addressCountry?.name
  check(typeof country==='string'&&(!country||['US','DE','CH','IN'].includes(country)),'native role country code unresolved')
  return country||null
 })
 const known=expected.countryEvidence.nativeLocationCountries
 countries.forEach((country,index)=>check(!country||!known[index]||country===known[index],'native detail country conflicts with listing location'))
 return {...expected,sourceDescription:data.jobDescription,countryEvidence:{...expected.countryEvidence,
  nativeRoleSchemaCountries:countries,nativeRoleCountryComplete:countries.every(Boolean)&&known.every((country,index)=>!country||countries[index]===country),
  nativeEmployer:'DPR Construction',nativeDetailURL:detailURL(expected.id),nativeRoleURL:expected.sourceUrl}}
}
export const runCurrentDprInventory=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],records=[],allowed=new Set([career,board]),pages=[]
 let nativeListingReadComplete=false,total=null,binding,configuration
 const transport=createBoundedPublicCareerTransport({...options,source,timeoutMs:options.sourceTimeoutMs??180000,allowedURL:(url,method)=>method==='GET'&&allowed.has(url)})
 const audit=()=>({source,observedAt,records,nativePublicRecordCount:total,nativeExtractedRecordCount:records.length,nativeListingReadComplete,
  unknownCountryCount:records.filter(row=>!row.countryEvidence.nativeRoleCountryComplete).length,
  verifiedIndiaRecordCount:records.filter(row=>(row.countryEvidence.nativeRoleSchemaCountries||row.countryEvidence.nativeLocationCountries).includes('IN')).length,
  currentIndiaRecordCount:null,publicInventoryComplete:false,sourceScopeComplete:false,countryScopeComplete:false,lifecycleCleanupAllowed:false,binding,configuration,receipts})
 const read=async(url,kind='html')=>{
  check(receipts.length<180,'current public read bound exceeded')
  allowed.add(url)
  const value=await(kind==='json'?transport.fetchJson(url):kind==='script'?transport.fetchScript(url):transport.fetchText(url))
  const raw=typeof value==='string'?value:JSON.stringify(value)
  receipts.push({requestedURL:url,status:200,bodyBytes:Buffer.byteLength(raw),bodySHA256:hash(raw)});return value
 }
 const verifyRoot=async()=>{
  const signal=AbortSignal.any([transport.signal,AbortSignal.timeout(20000)]),fetchImpl=options.fetchImpl||globalThis.fetch
  const response=await fetchImpl(root,{method:'GET',redirect:'manual',credentials:'omit',headers:{Accept:'text/html,application/xhtml+xml'},signal})
  try{
   if([401,403,429,451].includes(response.status)||isHttpAccessChallenge(response))throw Object.assign(buildHttpError(response,root),{abortRetries:true})
   check([301,302,303,307,308].includes(response.status)&&new URL(response.headers.get('location'),root).href===board,'declared current native root redirect changed')
   receipts.push({requestedURL:root,status:response.status,location:response.headers.get('location')})
  }finally{await disposeResponseBody(response,{signal,bestEffort:true})}
  if(options.requestIntervalMs!==0)await delay(1000,undefined,{signal:transport.signal})
 }
 try{
  binding=readCurrentDprBinding(await read(career))
  await verifyRoot()
  configuration=readCurrentDprConfiguration(await read(board))
  verifyCurrentDprClient(await read(configuration.clientURL,'script'),configuration)
  for(let start=0;total===null||start<total;start+=10){
   const page=readCurrentDprPage(await read(endpoint(start),'json'),start,total??undefined)
   total=page.total;pages.push({start,...page});records.push(...page.records)
  }
  check(records.length===total&&new Set(records.map(row=>row.id)).size===total,'public inventory total or duplicate role identities do not reconcile')
  check(!records.some(row=>row.countryEvidence.nativeLocationCountries.includes('IN')),'current India role requires complete native detail extraction before zero qualification')
  const unknown=records.filter(row=>!row.countryEvidence.nativeRoleCountryComplete)
  check(unknown.length<=6,'unresolved country detail request bound reached')
  for(const row of unknown){
   const detail=readCurrentDprRoleCountry(await read(detailURL(row.id),'json'),await read(row.sourceUrl),row)
   records[records.findIndex(item=>item.id===row.id)]=detail
  }
  const closing=readCurrentDprPage(await read(endpoint(0),'json'),0,total)
  check(equal(closing,pages[0]&&{total:pages[0].total,records:pages[0].records}),'closing public inventory first page changed')
  check(equal(readCurrentDprBinding(await read(career)),binding),'closing official public binding changed')
  await verifyRoot()
  check(equal(readCurrentDprConfiguration(await read(board)),configuration),'closing current native configuration changed')
  nativeListingReadComplete=true
  const unresolved=records.filter(row=>!row.countryEvidence.nativeRoleCountryComplete)
  if(unresolved.length)throw Object.assign(Error(`[dprconstruction] Current native inventory extracted; ${unresolved.length} role has an additional location with no stated country in both the native API and JobPosting`),{
   code:'CURRENT_NATIVE_SCOPE_UNRESOLVED',failureKind:'coverage_gap',softFailure:true,abortRetries:true})
  check(!records.some(row=>(row.countryEvidence.nativeRoleSchemaCountries||row.countryEvidence.nativeLocationCountries).includes('IN')),'current India role requires complete native detail extraction before zero qualification')
  // A genuine complete-zero outcome additionally requires all offset pages and
  // any typed country corroborations to remain stable, not just the first page.
  for(const page of pages.slice(1))check(equal(readCurrentDprPage(await read(endpoint(page.start),'json'),page.start,total),{total,records:page.records}),'closing full public page changed')
  for(const original of unknown){
   const closingDetail=readCurrentDprRoleCountry(await read(detailURL(original.id),'json'),await read(original.sourceUrl),original)
   check(equal(closingDetail,records.find(row=>row.id===original.id)),'closing native role country detail changed')
  }
  const jobs=[],lifecycleCleanupAllowed=deployments.find(item=>item.clientHash===configuration.clientHash).lifecycleCleanupAllowed
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{...audit(),publicInventoryComplete:true,sourceScopeComplete:true,countryScopeComplete:true,lifecycleCleanupAllowed,currentIndiaRecordCount:0},configurable:true})
  return attachInventoryEvidence(jobs,{status:'complete-inventory',surface:board,firstParty:true,listingComplete:true,lifecycleCleanupAllowed,reportedTotal:total,indiaFacetCount:0,pagesFetched:receipts.length,verifiedAt:observedAt,
   reason:'complete-declared-unfiltered-public-pagination-all-location-countries-and-stable-closing'})
 }catch(error){error.nativeCollectionEvidence=audit();error.recruitmentObservations={source,observedAt,nativeRecords:records.length,returnedIndiaJobs:0,sourceScopeComplete:false,lifecycleCleanupAllowed:false,requestCount:receipts.length,
  unresolved:[error.message],receipts,failures:[]};throw error}
 finally{transport.close()}
}
