import assert from 'node:assert/strict'
import test from 'node:test'
import companyAliases from '../providers/companyAliases.json' with {type:'json'}
import {generateCompanyCoverageReport} from '../providers/companyCoverage.js'
import {buildScrapers,getScraperCatalog} from '../providers/index.js'
import {classifyProviderImplementation} from '../../scripts/reportScriptCatalogTopology.js'
import {buildPublishingGapReport} from '../../scripts/publishingGapReport.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
test('Okta India remains a catalog alias of the one native Okta source',()=>{
 const catalog=getScraperCatalog(),provider=catalog.find(p=>p.source==='okta')
 assert.equal(provider.companyName,'Okta');assert.equal(provider.adapter,'script');assert.equal(provider.atsPlatform,'greenhouse')
 assert.equal(provider.companyCareerPage,'https://www.okta.com/company/careers/');assert.equal(provider.publicBoardUrl,'https://www.okta.com/company/careers/job-listing/')
 assert.equal(provider.verifiedIndiaOpeningCount,88);assert.equal(provider.verifiedPublicOpeningCount,null)
 assert.equal(provider.zeroResultPolicy,'evidence-required');assert.equal(provider.lifecycleCleanupAllowed,false)
 assert.equal(provider.historicalVerification.verifiedOn,'2026-08-07');assert.equal(provider.historicalVerification.indiaOpeningCount,98)
 assert.equal(companyAliases['Okta India'],'okta');assert.equal(catalog.some(p=>p.source==='oktaindia'),false)
 assert.equal(buildScrapers().filter(s=>s.name==='okta').length,1)
 const report=generateCompanyCoverageReport({csvText:'company_name\nOkta\nOkta India\n',catalog,aliasMap:companyAliases})
 assert.equal(report.matchedCount,2);assert.equal(report.unmatchedCount,0)
 assert.deepEqual(report.matched.map(r=>r.source),['okta','okta'])
})

const oktaCareers='https://www.okta.com/company/careers/'
const oktaBoard=oktaCareers+'job-listing/'
const greenHouseAPI='https://boards-api.greenhouse.io/v1/boards/okta'
const greenHousePosts=greenHouseAPI+'/jobs?content=true'
const greenHouseOffices=greenHouseAPI+'/offices'
const careersHTML=`<title>Careers at Okta</title><link rel="canonical" href="${oktaCareers}"><a href="${oktaBoard}">Job Listing</a>`
const boardHTML=`<title>Job Listing</title><link rel="canonical" href="${oktaBoard}"><h1>Careers at Okta</h1><script src="https://boards.greenhouse.io/embed/job_board/js?for=okta"></script>`
function publicReplay({changeClosingDescription=false,deniedBoard=false}={}){
 const india={id:89122,name:'India',parent_id:null,location:null,child_ids:[89126]}
 const bengaluru={id:89126,name:'Bengaluru',parent_id:india.id,location:null,child_ids:[]}
 const job={id:123456,internal_job_id:12001,requisition_id:'P-12001',company_name:'Okta',title:'Software Engineer',
  absolute_url:oktaBoard+'?gh_jid=123456',location:{name:'Bengaluru'},offices:[bengaluru],
  content:'<p>Develop integration tests for the public service platform.</p>',metadata:[],application_deadline:null,
  updated_at:'2026-12-29T10:00:00-05:00',first_published:'2026-12-12T10:00:00-05:00'}
 const {content,offices,...identity}=job
 const index={offices:[india,{...bengaluru,departments:[{id:1,jobs:[identity]}]}]}
 const requests=[]
 const fetchImpl=async(url,init)=>{
  requests.push(url)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual')
  const type=url.startsWith(greenHouseAPI)?'application/json':'text/html'
  let body
  if(url===oktaCareers)body=careersHTML
  else if(url===oktaBoard)body=boardHTML
  else if(url===greenHouseAPI)body=JSON.stringify({name:'Okta'})
  else if(url===greenHouseOffices)body=JSON.stringify(index)
  else if(url===greenHousePosts){
   const change=changeClosingDescription&&requests.filter(address=>address===url).length===2
   body=JSON.stringify({jobs:[change?{...job,content:'<p>Coordinate customer support requests.</p>'}:job],meta:{total:1}})
  }else assert.fail('Unexpected request '+url)
  const status=url===oktaBoard&&deniedBoard?403:200
  return Object.defineProperty(new Response(body,{status,headers:{'content-type':type}}),'url',{value:url})
 }
 return{requests,fetchImpl,now:()=> '2026-12-30T00:00:00.000Z'}
}

test('registered Okta reads full Greenhouse role content and qualifies Bengaluru through the published India office',async()=>{
 const scraper=buildScrapers().find(item=>item.name==='okta'),replay=publicReplay()
 const jobs=await scraper.run(replay)
 assert.deepEqual(replay.requests,[oktaCareers,oktaBoard,greenHouseAPI,greenHousePosts,greenHouseOffices,
  greenHouseAPI,greenHousePosts,greenHouseOffices,oktaCareers,oktaBoard])
 assert.equal(jobs.length,1);assert.equal(jobs[0].sourceDetailComplete,true);assert.equal(jobs[0].sourceListingComplete,true)
 assert.equal(jobs[0].country,'India');assert.equal(jobs[0].city,'Bengaluru')
 assert.equal(jobs[0].postingDate,'2026-12-12T10:00:00-05:00');assert.equal(jobs[0].requisitionId,'P-12001')
 assert.match(jobs[0].sourceDescription,/Develop integration tests/)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
})

test('registered Okta holds drifted details and stops after a denied publisher read',async()=>{
 const scraper=buildScrapers().find(item=>item.name==='okta')
 const jobs=await scraper.run(publicReplay({changeClosingDescription:true}))
 assert.deepEqual(jobs,[]);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 const denied=publicReplay({deniedBoard:true})
 await assert.rejects(scraper.run(denied),error=>error.code==='NATIVE_HTML_INCOMPLETE'&&error.nativeEvidence.retainedResponses.length===2)
 assert.deepEqual(denied.requests,[oktaCareers,oktaBoard])
})
test('Auth0 current redirect wrapper retains canonical Okta attribution while historical catalog proof expires',()=>{
 const catalog=getScraperCatalog(),auth0=catalog.find(p=>p.source==='auth0'),okta=catalog.find(p=>p.source==='okta')
 assert.equal(auth0.inventoryDelegation.verified,true);assert.deepEqual(auth0.inventoryDelegation.sources,['okta'])
 assert.equal(auth0.inventoryDelegation.preservesChildSourceAndCompany,true);assert.equal(classifyProviderImplementation(auth0).type,'script')
 assert.equal(auth0.atsPlatform,'official-first-party-drupal-job-board')
 const now=new Date('2026-10-31T08:05:20.380Z'),report=buildPublishingGapReport({catalog:[auth0,okta],now,runtime:{databaseAvailable:true,generatedAt:now.toISOString(),publicCompanyNames:['Okta'],
  inventory:[{source:'auth0',savedJobs:0,visibleJobs:0,visibleCompanies:[]},{source:'okta',savedJobs:3,visibleJobs:3,visibleCompanies:['Okta']}],statuses:[]}})
 assert.equal(report.summary.distinctVisibleCompanies,1)
 const wrapper=report.rows.find(r=>r.source==='auth0');assert.equal(wrapper.implementationType,'script')
 assert.equal(wrapper.inventoryDelegation.evidenceFresh,false)
 assert.deepEqual(wrapper.inventoryDelegation.publicChildSources,[]);assert.equal(wrapper.visibleJobs,0)
 assert.equal(report.rows.find(r=>r.source==='okta').visibleJobs,3)
})
