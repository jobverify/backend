import {createHash} from 'node:crypto'
import {readActiveDocument, readDeclaredJobs, readDeclaredJobsLink} from './publishedJobs.js'
export const CAREERS_URL='https://www.cognitensor.com/'
export const CORPORATE_CAREERS_URL='https://www.cognitensor.com/company/careers'
export const EMPLOYER_URL='https://www.linkedin.com/company/cognitensor'
export const CLIENT_URL='https://www.cognitensor.com/assets/index-CafDbZnE.js'
export const REVIEWED_CLIENT_SHA256='2ce519cb04ff8646389a4819d8d03e00cc704878552d92bb34d1ea1dc1086d29'
const check=(ok,reason)=>{if(!ok)throw Error(reason)}
export const collectCogniTensorNative=async({read,now})=>{
 for(const url of [CAREERS_URL,CORPORATE_CAREERS_URL]){
  const html=await read(url),doc=readActiveDocument(html)
  check(/<title\b[^>]*>\s*CogniTensor\s*\|[^<]*<\/title>/i.test(html),'Corporate exact employer identity changed')
  check(doc.nodes(n=>n.tag==='script'&&n.attrs.type==='module'&&n.attrs.src==='/assets/index-CafDbZnE.js').length===1,'Corporate active client handoff changed')
  check(doc.nodes(n=>n.tag==='div'&&n.attrs.id==='root').length===1,'Corporate active app root missing')
 }
 const client=await read(CLIENT_URL)
 // The reviewed client routes /company/careers to function IT: its Open Positions
 // section is a static Coming Soon message and general contact links. It has no
 // recruiting fetch/API or jobs array. Pinning the full reviewed client prevents
 // new roles, country/date/expiry fields or alternative APIs from being ignored.
 check(createHash('sha256').update(client).digest('hex')===REVIEWED_CLIENT_SHA256,'Corporate recruiting client changed; new native inventory review required')
 check(client.includes('path:"/company/careers",element:e.jsx(IT,{})')&&client.includes('children:"Coming Soon"')&&client.includes('"data-testid":"link-careers-general-application"')&&client.includes('href:"https://www.linkedin.com/company/cognitensor"'),'Reviewed active corporate careers route or employer handoff missing')
 const employer=readActiveDocument(await read(EMPLOYER_URL))
 check(employer.nodes(n=>n.tag==='h1'&&employer.text(n)==='CogniTensor').length===1&&employer.nodes(n=>n.attrs['data-semaphore-content-urn']==='urn:li:organization:11509078').length===1,'Exact native employer identity changed')
 check(employer.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===EMPLOYER_URL).length===1,'Exact native employer canonical changed')
 check(employer.nodes(n=>n.tag==='a'&&n.attrs['data-tracking-control-name']==='about_website').some(n=>{
  try{const u=new URL(n.attrs.href),target=new URL(u.searchParams.get('url'));return u.origin==='https://www.linkedin.com'&&u.pathname==='/redir/redirect'&&target.href==='https://www.cognitensor.com/'}catch{return false}
 }),'Exact native employer reciprocal website changed')
 const declared=readDeclaredJobsLink(employer)
 const corporateFacts={corporateClientSHA256:REVIEWED_CLIENT_SHA256,companyIndiaTotal:null,companyGlobalTotal:null}
 if(!declared)return {jobs:[],firstParty:true,surface:EMPLOYER_URL,facts:{...corporateFacts,nativeRecordCount:null,visitedDetailCount:0},
  reason:'Verified corporate careers contact and exact reciprocal employer profile have no current company-specific jobs declaration.'}

 const {jobs,facts}=await readDeclaredJobs({url:declared,read,now})
 const reason=facts.closingAccess
  ? `CogniTensor confirmed its opening employer listing and authored role details. The closing listing returned HTTP ${facts.closingAccess.status}; inventory totals remain unknown.`
  : 'CogniTensor reconciled its employer-declared LinkedIn listing before and after the authored role reads. Company-wide inventory remains unknown.'
 return {jobs,firstParty:true,surface:declared,facts:{...corporateFacts,...facts,nativeRecordCount:facts.openingRecordCount},reason}
}
