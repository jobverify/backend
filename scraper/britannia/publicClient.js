import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {TURBOHIRE_CURRENT_PUBLIC_CLIENT} from '../../scraper-support/utils/turboHirePublicClient.js'
import {qualifyCurrentBritanniaService} from './currentService20261128.js'

// The November 6 public deployment still declares the same careers API and
// filtered/public-job methods. Scope this reviewed deployment to Britannia;
// another employer's deployment is reviewed independently.
const clients=Object.freeze([
 TURBOHIRE_CURRENT_PUBLIC_CLIENT,
 Object.freeze({path:'/main.673138983aeed664d914.chunk.js',
  sha256:'06a8fbd4790a319d84c07d999bc75fabf77134dee57f96f00504aa4990fbd319',
  apiBaseURL:'https://thapi-stage2.azurewebsites.net'}),
 // November 13: constructor, public session, organization, filtered listing
 // and full-role service methods match the retained November 6 deployment.
 Object.freeze({path:'/main.aa5b044542056e5c6e59.chunk.js',
  sha256:'50a44f5a5be38ad3738a63a19ebf2bc3b4b65ebb2dbe0e01be4c7e69349c4dda',
  apiBaseURL:'https://thapi-stage2.azurewebsites.net'}),
 // November 28: exact current deployment plus a separately parsed complete
 // constructor/public token/organization/listing/full-role method contract.
 Object.freeze({path:'/main.4ca2a916b28913f44dec.chunk.js',
  sha256:'c6e9e2c42c3c58be844502081294c78a9be4285803322e2b3b432e94f3629000',
  apiBaseURL:'https://thapi-stage2.azurewebsites.net',currentService:true}),
 Object.freeze(JSON.parse(readFileSync(new URL('./currentDeployment20261207.json',import.meta.url)))),
 Object.freeze(JSON.parse(readFileSync(new URL('./currentDeployment20261218.json',import.meta.url)))),
])
const origin='https://britannia.turbohire.co'
export const isReviewedBritanniaClientURL=url=>clients.some(client=>url===origin+client.path||Object.hasOwn(client.programs||{},url)||Object.hasOwn(client.rolePrograms||{},url))

export const verifyBritanniaPublicClient=async({boardHTML,fetchScript})=>{
 const requireClient=(ok,message)=>{if(!ok)throw Object.assign(Error('britannia current TurboHire client: '+message),{abortRetries:true,incompleteScope:true})}
 const doc=readNativeDocument(boardHTML),main=doc.nodes(node=>node.tag==='script'&&node.attrs.src
  &&new URL(node.attrs.src,origin).origin===origin&&/\/main\.[a-f0-9]+\.chunk\.js$/.test(new URL(node.attrs.src,origin).pathname))
 requireClient(main.length===1&&!Object.hasOwn(main[0].attrs,'nomodule')
  &&(!main[0].attrs.type||/^(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/i.test(main[0].attrs.type)),
 'declared public main client is missing, ambiguous or inert')
 const url=new URL(main[0].attrs.src,origin),client=clients.find(value=>url.href===origin+value.path)
 requireClient(client,'unreviewed current public client URL')
 let body
 if(client.programs){
  const declared=doc.nodes(n=>n.tag==='script'&&n.attrs.src&&new URL(n.attrs.src,origin).origin===origin)
  requireClient(declared.length===Object.keys(client.programs).length&&new Set(declared.map(n=>new URL(n.attrs.src,origin).href)).size===declared.length
   &&declared.every(n=>Object.hasOwn(client.programs,new URL(n.attrs.src,origin).href)&&!Object.hasOwn(n.attrs,'nomodule')&&!Object.hasOwn(n.attrs,'integrity')&&(!n.attrs.type||/^(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/i.test(n.attrs.type))),'current deployment declaration changed')
  for(const [program,digest]of Object.entries(client.programs)){
   const text=await fetchScript(program)
   requireClient(createHash('sha256').update(text).digest('hex')===digest,'current public deployment bytes changed')
   if(program===url.href)body=text
  }
 }else body=await fetchScript(url.href)
 const digest=createHash('sha256').update(body).digest('hex')
 requireClient(digest===client.sha256,'current public client bytes changed')
 if(client.currentService)qualifyCurrentBritanniaService(body)
 const service=/class\s+([A-Za-z_$][\w$]*)\{constructor\(\)\{this\.API_SERVER_BASE_URL="(https:[^"]+)"/.exec(body)
 requireClient(service?.[2]===client.apiBaseURL
  &&body.includes('getPublicJobRefsForOrgFiltered(e,t,a)')
  &&body.includes('/api/careerpagev2/filteredjobs?orgId=${e}&pageType=${t}')
  &&body.includes('/api/publicjobs?jobId=${e}&fieldVisibility=${t}'),'reviewed native public service/API binding changed')
 return{url:url.href,sha256:digest,apiBaseURL:service[2],...(client.programs?{programs:client.programs}: {}),...(client.configuredInventory?{configuredInventory:true,rolePrograms:client.rolePrograms}: {})}
}
