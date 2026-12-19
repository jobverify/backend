import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const MAIN={path:'main-3KYWIY4D.js',bytes:3721668,sha256:'0c6a4763a23ca80a681dd53684001bd598c4372dec83ddfa6fa3c83bf941ed68'}
const JOB={path:'chunk-BlAAqLda.js',bytes:86279,sha256:'b923ce3fdbad241124ac85f6d054e0efb394c5328baa99d0e759e7c52694b46d'}
const HELPER={path:'chunk-BiypBapu.js',bytes:2285,sha256:'4c56f2bff972ec8bffad5655ca6a1d1f2933e618280f88db81fb780205fcf553'}
const ORIGINS={amararajaenergymobility:'https://amararajacareers.peoplestrong.com',anthem:'https://anthemhrcp.peoplestrong.com'}
const sha=body=>createHash('sha256').update(body).digest('hex')
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('PeopleStrong current20261218: '+message),{code:'PEOPLESTRONG_NATIVE_UNVERIFIED'})}
const full=(body,profile)=>typeof body==='string'&&Buffer.byteLength(body)===profile.bytes&&sha(body)===profile.sha256

// Original parsed declarations from the retained current shells. The second
// source-bound fingerprint includes that original response's optional edge
// script; it is never read or executed. Attribute and inline-body changes hold.
const CARRIERS='67762bf950f75290ff63f99e6e37a6d9f5a8f3a80b69e425c1c05e6a91db1aba'
const PREFIX_CARRIERS={amararajaenergymobility:'d2af7f3caf747823a409e8ed33998aba89f5c550ab06d9e4e6d30327bbc87ab6',anthem:'4b8e86fcc0b3d13dbf44c244644db39888ba72ec02af11c8dd4c734feb786cea'}
function carrierFingerprint(document){
 const declarations=[]
 const visit=node=>{
  // Visibility/inert annotations do not disable browser base or script tags.
  // Only actual HTML template contents are excluded from this parsed walk.
  if(node.tag==='template'&&node.sourceNamespace==='html')return
  if(node.tag==='base'||node.tag==='script')declarations.push({tag:node.tag,namespace:node.sourceNamespace,attrs:Object.fromEntries(Object.entries(node.attrs).sort(([a],[b])=>a.localeCompare(b))),bodySHA256:sha(node.raw??'')})
  for(const child of node.children??[])visit(child)
 }
 visit(document.nodes(n=>n.tag==='root')[0])
 return sha(JSON.stringify(declarations))
}

// Reviewed original deployment, not a quote/filename normalization of old code.
// The job imports only main; main imports only HELPER. The complete main binds
// exported fo to the constructor-free filter class and n to offset0/limit45
// pagination. The job's fresh anonymous no-query/no-history path constructs
// those classes. loadJobsData copies eight undefined list fields, while the
// main's HTTP serializer JSON.stringify omits them, yielding {} and no suffix.
// Public getjoblist/getJobDetails/organizationDetails retain their anonymous
// API paths. All three complete bodies are pinned before any native API read.
export async function readReviewedPeopleStrongClient({source,origin,shell,mainPath,mainBody,read}){
 if(!full(mainBody,MAIN))return null
 need(Object.hasOwn(ORIGINS,source)&&ORIGINS[source]===origin&&mainPath===MAIN.path,'finite current employer/program binding changed')
 const d=readNativeDocument(shell,{sourceRanges:true}),scripts=d.nodes(n=>n.tag==='script'&&n.attrs.src===MAIN.path),bases=d.nodes(n=>n.tag==='base')
 need([CARRIERS,PREFIX_CARRIERS[source]].includes(carrierFingerprint(d)),'original current base/program declaration context changed')
 need(scripts.length===1&&scripts[0].sourceNamespace==='html'&&!scripts[0].inert
  &&isDeepStrictEqual(scripts[0].attrs,{src:MAIN.path,type:'module'})
  &&bases.length===1&&bases[0].attrs.href==='/'&&d.nodes(n=>n.tag==='app-root').length===1,
 'original executable module carrier/app origin is unavailable or changed')
 const job=await read(origin+'/'+JOB.path)
 need(full(job,JOB),'whole reviewed current job program changed')
 const helper=await read(origin+'/'+HELPER.path)
 need(full(helper,HELPER),'whole reviewed current main dependency changed')
 return{main:MAIN.path,jobModule:'./'+JOB.path,profile:source+'-current-20261218',initialSearchBody:'{}',emptyInitialFilterVerified:true,
  mainSHA256:MAIN.sha256,jobSHA256:JOB.sha256,helperSHA256:HELPER.sha256,declaredJobImports:[{path:'./'+MAIN.path,sha256:MAIN.sha256}],declaredMainImports:[{path:'./'+HELPER.path,sha256:HELPER.sha256}],directImportGraphQualified:true,websiteProgramExecuted:false,
  publicProtocolScope:'anonymous no-query/no-history readonly listing/detail/organization; rendered application and company-wide inventory unqualified'}
}
