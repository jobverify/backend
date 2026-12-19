import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {decodeHTML} from 'entities'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {parseEightfoldJson as parseNativeJSON} from '../../scraper-support/utils/recruitmentEightfoldData.js'
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'

export const CORPORATE='https://www.huntress.com/company/careers'
export const BOARD='https://job-boards.greenhouse.io/huntress'
export const API='https://boards-api.greenhouse.io/v1/boards/huntress/jobs?content=true'
export const sha=value=>createHash('sha256').update(value).digest('hex')
export const failure=message=>Object.assign(Error('Huntress current programme: '+message),{
 code:'HUNTRESS_PROGRAMME_HOLD',softFailure:true,upstreamOutage:false,abortRetries:true,
 failureKind:'coverage_gap',lifecycleCleanupAllowed:false})
export const need=(value,message)=>{if(!value)throw failure(message)}
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)
 &&isDeepStrictEqual(Object.keys(value).sort(),[...keys].sort())
const norm=value=>String(value??'').replace(/\s+/gu,' ').trim()
const kids=node=>node.children.filter(child=>typeof child!=='string')
const walk=(node,ancestors=[])=>[{node,ancestors},...kids(node).flatMap(child=>walk(child,[...ancestors,node]))]
const text=node=>norm(node.children.map(child=>typeof child==='string'?decodeHTML(child):text(child)).join(' '))
const one=(rows,label)=>{need(rows.length===1,'Expected unique '+label);return rows[0]}
const cls=(node,value)=>(node.attrs.class||'').split(/\s+/).includes(value)
const attrs=(node,expected)=>isDeepStrictEqual(node.attrs,expected)
const integer=value=>Number.isSafeInteger(value)&&value>0
const integerList=value=>Array.isArray(value)&&value.every(integer)&&new Set(value).size===value.length
const ids=value=>Array.isArray(value)&&value.every(row=>integer(row.id))&&new Set(value.map(row=>row.id)).size===value.length
const json=raw=>{try{return parseNativeJSON(raw)}catch(error){throw failure('Unqualified original JSON: '+error.message)}}
const contentTags=new Set(['root','div','p','strong','ul','li','em','a','span','h2','h3','br','h4'])
const blockTags=new Set(['div','p','ul','li','h2','h3','br','h4'])
const publishedText=node=>{
 const value=node.children.map(child=>typeof child==='string'?decodeHTML(child):publishedText(child)).join('')
 return blockTags.has(node.tag)?' '+value+' ':value
}
const publishedContent=raw=>{
 const decoded=decodeHTML(raw),document=readNativeDocument(decoded),root=one(document.nodes(n=>n.tag==='root'),'published API description')
 const entries=walk(root)
 need(entries.every(({node})=>contentTags.has(node.tag)&&!node.nativeTagUnqualified
  &&!Object.keys(node.attrs).some(key=>/^on/i.test(key)||['srcdoc','xmlns','src'].includes(key))),
 'Unreviewed published API HTML/carrier/application programme')
 need(norm(publishedText(root)).length>100,'Missing authored native API description')
 need(!/\bIndia\b/i.test(decoded)&&!/\bIndia\b/i.test(publishedText(root)),'Published native content has unresolved India scope')
}

// These are complete reviewed current representations. Only the reviewed
// delivery slots below are comparison-only variants; all other bytes stay
// pinned, including hidden declarations, original loader data and CSP carriers.
const CORPORATE_PROFILES=[
 {entry:'/assets/entry.client-BnfsZT6Y.js',canonical:'7af639dcd2c5a0cf865fb95358d3301b31cd978405a2ee56746ed92c59744cf5'},
 // November 20 originals retain the complete FAQ/country declarations and all
 // recruitment links. The new Hero adds "Join the Hunt", the locale switcher
 // adds English/Spanish links, and the current router/experiment programmes
 // remain bound in full. Their bytes are never executed or treated as proof
 // of own-role UI/application screening or company-wide hiring scope.
 {entry:'/assets/entry.client-C6PEECM2.js',canonical:'b17924d55fc00299c72c8d1fb1dca46c358f46445ffcdc4199178162dd547f15',
  experiment:'c01abd916a631d3518f16565bd9279c5189c88cd7a7b5bd456f8881f858a1afa'},
 // December 19 complete originals retain the careers CMS/FAQ/country text.
 // Reviewed loader changes are shared navigation/product copy, image assets
 // and G2 awards; the Hero image adds its SVG extension. The consent mirror,
 // visitor-component preloader and literal router/renderer deployment remain
 // bound in whole, including hidden programmes and the original loader table.
 {entry:'/assets/entry.client-DUOSYckb.js',canonical:'f7d6a898910dc1bbb312da73cbf7c73121f1b343a59e634290fb216e5c05830f',
  csp:'8f9b90fee3762d9e4069f05aa9dc12d365c14bbdc6911d0096d734be57167d48'},
]
const RUNTIME={clock:'ee6bb81f4e9fc030a39a7c71affc4d1f2b900baa4b4c7af83361388d7c39599b',
 replacement:'4009527b06902e2fcd3c2ce78c0652caf43bda1783d1577198d0c3919782c607',
 close:'a7b184efc6db3070eb138216ce988c4adb40b13a54bbbc308b9ff0be71f9e0eb'}
const comparisonExperiment=program=>{
 // Three independent original GETs differ only at this issued anonymous
 // Optimizely visitor metadata literal. Keep the entire programme and all
 // experiment/country/loader declarations bound; retain original bytes in
 // the audit. This slot is neither a publication date nor hiring authority.
 const visitor=one([...program.matchAll(/"metadata":\{"logs":\[\],"visitorData":\{"id":"(oeu[0-9]{13}r0\.[0-9]{1,20})"\}\}/g)],'anonymous experiment visitor metadata')[1]
 need(program.split(visitor).length-1===1,'Unbound anonymous experiment visitor reference')
 return program.replace(visitor,'CURRENT_ANONYMOUS_OPTIMIZELY_VISITOR')
}
export function corporateProgramme(original){
 let html=original
 const gallery=/<div id="photo-gallery-section-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-carousel" class="flex flex-col w-full justify-center items-center carousel-wrapper-style ">/g
 const galleries=[...html.matchAll(gallery)]
 need(galleries.length===2&&galleries[0][1]===galleries[1][1]
  &&html.split(galleries[0][1]).length-1===2,'Unreviewed corporate gallery instance/reference')
 need(galleries.every(match=>html.slice(match.index+match[0].length).startsWith('<div class="splide" aria-label="We Are Huntress">')),
  'Corporate gallery authority context changed')
 html=html.replace(gallery,'<div id="photo-gallery-section-<reviewed-gallery-instance>-carousel" class="flex flex-col w-full justify-center items-center carousel-wrapper-style ">')
 const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
 const enqueue=one(scripts.filter(m=>m[1]===''&&m[2].startsWith('window.__reactRouterContext.streamController.enqueue(')),'corporate loader enqueue')
 const close=one(scripts.filter(m=>m[1]===''&&m[2]==='window.__reactRouterContext.streamController.close();'),'corporate loader close')
 const deployment=one(CORPORATE_PROFILES.filter(profile=>html.includes('import("'+profile.entry+'");</script>')),'reviewed corporate entry deployment')
 const marker='import("'+deployment.entry+'");</script>'
 need(html.split(marker).length-1===1,'Corporate current entry boundary changed')
 const at=html.indexOf(marker)+marker.length,prefix=html.slice(0,at),tail=html.slice(at)
 const experimentNode=deployment.experiment?one(scripts.filter(m=>m[1]===' type="text/javascript"'),'complete corporate experiment programme'):null
 const experiment=experimentNode?.[0]??'',normalizedExperiment=experimentNode?comparisonExperiment(experimentNode[2]):''
 need(!deployment.experiment||sha(normalizedExperiment)===deployment.experiment,'Unreviewed complete corporate experiment programme')
 const complete='<!--$-->'+enqueue[0]+'<!--$-->'+close[0]+'<!--/$--><!--/$-->'+experiment+'</body></html>'
 let variant='completed-react-stream'
 if(tail!==complete){
  need(!deployment.experiment,'Unreviewed current corporate stream envelope or experiment programme')
  const clock=one(scripts.filter(m=>m[1]===' id="_R_"'&&sha(m[2])===RUNTIME.clock),'reviewed stream clock')
  const replacement=one(scripts.filter(m=>m[1]===''&&sha(m[2])===RUNTIME.replacement),'reviewed stream replacement')
  const closing=one(scripts.filter(m=>m[1]===''&&sha(m[2])===RUNTIME.close),'reviewed stream completion')
  const pending='<!--$?--><template id="B:0"></template><!--/$-->'+clock[0]+'<div hidden id="S:0">'+enqueue[0]
   +'<!--$?--><template id="B:1"></template><!--/$--></div>'+replacement[0]+'<div hidden id="S:1">'+close[0]+'</div>'+closing[0]+'</body></html>'
  need(tail===pending,'Unreviewed corporate stream envelope or moved original data')
  for(const id of ['B:0','B:1','S:0','S:1','_R_'])need(html.split('id="'+id+'"').length-1===1,'Ambiguous corporate stream boundary')
  variant='pending-react-stream-with-exact-reviewed-runtime'
 }
 const canonical=prefix+enqueue[0]+close[0]+(experimentNode?experiment.replace(experimentNode[2],()=>normalizedExperiment):'')+'</body></html>',canonicalSHA256=sha(canonical)
 need(canonicalSHA256===deployment.canonical,'Unreviewed corporate authority/programme/loader bytes')
 return {canonicalSHA256,variant,declaredNativeProgramme:BOARD,originalHrefRetained:true,
  galleryInstance:galleries[0][1],comparisonOnly:true,unknownDifferencesIgnored:false,
  ...(deployment.csp?{securityProfileCSP:deployment.csp,currentPositiveReaderQualified:false}:{})}
}

const STATIC_MODEL='85c4ec231a9605b4815b9d5409c5e045a04a69a6d58286dbff2274e1d125980e'
const STATIC_SHELL='764b1510c80a39177b49aaf6af8286eaae59be9f4cce0f6ea0e0427675beb5ee'
const NATIVE_DEPLOYMENTS=[{model:STATIC_MODEL,shell:STATIC_SHELL,csp:'57755a728c840458183872d6bc8af36915c881cef4266d2ba1932fe4056b9b54'},
 // These are a pair: the current commit disables LinkedIn quick apply and
 // updates the displayed department tree. Empty filters, account identity,
 // exact cards, full published API fields and closing checks remain required.
 {model:'330209d9d76f881df4081f72b16a52a4a86b7163cc5fe3cb7f3cf2b0848f426d',
  shell:'1a26947b80963e188c33315d304f565c827909edabb12e8efacab960f0a7510d',
  csp:'b17fdaf38f91345ae5a1821aca3e175eaabf2c5b0f49c8c69561b1e1841edfad'},
 // Original current 50-role packets add only the Operations/Accounting
 // taxonomy and its matching rendered group for Procurement Specialist.
 // The 49 previous full API records, every other model/shell byte, native
 // renderer declarations and paired CSP are unchanged. Keep this complete
 // model/shell tuple bound; full API/card/country and closing checks still run.
 {model:'4a2140e2a191d89005c8ef0663ad4e78d06d33fe7a0af85b2f6f124733305e6e',
  shell:'dae2648da1d8a38c3b0f6983ff52710766661029cf1d29e42552f769e751e53c',
  csp:'b17fdaf38f91345ae5a1821aca3e175eaabf2c5b0f49c8c69561b1e1841edfad'},
 // The current literal renderer clones the current query, deletes page and
 // appends the clicked decimal page. These complete two-page scope/shell/CSP
 // tuples bind that declaration, exact account, empty filters and taxonomy.
 {model:'80018655f0579d4c637af853a720a20b5ce38fddbdd63a7803929fec9779fbcf',
  shell:'55fe26d9f7d14bb7402eed88556297ac704634edae1a14334ea444e144860b44',
  csp:'8a7350ba2af649653477813202396790ac89d28f8240c590c1e17aaff376b864',page:1},
 {model:'1c85aff1099b3c45613b1a92cad3d886456b4853a5dfd38347f8cee4cdeb5de6',
  shell:'d23fa228fec8bd8b2f68ef91a0baaee1480f0b7aaa5c01876d3110c5db148c86',
  csp:'8a7350ba2af649653477813202396790ac89d28f8240c590c1e17aaff376b864',page:2},
]
const ROW=/<tr class="job-post">[\s\S]*?<\/tr>/g
const COUNT=/<h2[^>]*data-testid="job-count-header"[^>]*>[\s\S]*?<\/h2>/g
const POST_KEYS=['id','title','internal_job_id','updated_at','requisition_id','location','absolute_url','published_at','department','is_featured']
const apiKeys=['absolute_url','data_compliance','internal_job_id','location','metadata','id','updated_at','requisition_id','title',
 'company_name','first_published','language','application_deadline','content','departments','offices','ai_disclaimer','include_ai_disclaimer','ai_opt_out_request_url']
const roleURL=(id,value)=>integer(id)&&value===BOARD+'/jobs/'+id
const country=value=>{
 need(typeof value==='string'&&value.length>0,'Missing written native country')
 const known={'United States of America':'United States','Remote US':'United States','Remote UK':'United Kingdom','Remote Ireland':'Ireland'}
 const result=known[value]||nativeCountryName(value)
 need(result,'Unknown native country/application scope')
 if(result==='India')throw Object.assign(failure('India requires the existing qualified positive reader'),{positiveReaderRequired:true})
 return result
}
const date=(value,label,now)=>{
 need(typeof value==='string','Missing original '+label)
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|[+-]\d{2}:\d{2})$/.exec(value)
 need(m,'Unsupported original '+label+' precision/timezone')
 const [year,month,day,hour,minute,second]=m.slice(1,7).map(Number),days=new Date(Date.UTC(year,month,0)).getUTCDate()
 const offset=m[7]==='Z'?[0,0]:m[7].slice(1).split(':').map(Number)
 need(year>=1970&&month>=1&&month<=12&&day>=1&&day<=days&&hour<=23&&minute<=59&&second<=59
  &&offset[0]<=14&&offset[1]<=59&&(offset[0]!==14||offset[1]===0)&&Number.isFinite(Date.parse(value))
  &&Date.parse(value)<=Date.parse(now),'Invalid original '+label+' calendar/clock/currentness')
}

export function nativeBoard(html,now,requestedURL=BOARD){
 const document=readNativeDocument(html),root=one(document.nodes(n=>n.tag==='root'),'native document'),entries=walk(root)
 const carriers=entries.filter(({node})=>node.tag==='script'&&(node.raw||'').includes('window.__remixContext'))
 const {node:carrier,ancestors}=one(carriers,'native Remix carrier')
 need(attrs(carrier,{})&&!carrier.inert&&!ancestors.some(n=>n.inert||n.nativeTagUnqualified||['svg','math','object','template','noscript'].includes(n.tag)),
  'Unqualified native carrier/source/ancestor')
 const match=/^window\.__remixContext = ([\s\S]+);$/.exec(carrier.raw||'')
 need(match,'Native literal loader assignment changed')
 const model=json(match[1]),route=model?.state?.loaderData?.['routes/$url_token'],posts=route?.jobPosts
 need(exact(posts,['count','page','total','total_pages','data'])&&Array.isArray(posts.data)&&posts.data.length>0&&posts.data.length<=200
  &&integer(posts.page)&&integer(posts.total_pages)&&integer(posts.total)&&posts.count===posts.data.length,
 'Incomplete/filtered native programme paging/count')
 const fixed=structuredClone(model);delete fixed.state.loaderData['routes/$url_token'].jobPosts
 const deployment=NATIVE_DEPLOYMENTS.find(profile=>sha(JSON.stringify(fixed))===profile.model)
 need(deployment,'Unreviewed native scope/filter/config/employer model')
 if(deployment.page){
  need(requestedURL===(deployment.page===1?BOARD:BOARD+'?page=2')&&posts.page===deployment.page&&posts.total_pages===2
   &&posts.total>50&&posts.total<=100&&posts.count===(posts.page===1?50:posts.total-50),
  'Incomplete/filtered current native page identity/count')
 }else need(requestedURL===BOARD&&posts.page===1&&posts.total_pages===1&&posts.total===posts.data.length,
  'Incomplete/filtered native programme paging/count')
 need(ids(posts.data),'Duplicate native posting identity')
 for(const row of posts.data){
  need(exact(row,POST_KEYS)&&integer(row.internal_job_id)&&typeof row.title==='string'&&norm(row.title)
   &&roleURL(row.id,row.absolute_url)&&typeof row.requisition_id==='string'&&row.is_featured===false,
  'Unreviewed native posting identity/model')
  country(row.location);date(row.published_at,'SSR publication',now);date(row.updated_at,'SSR revision',now)
  need(exact(row.department,['name','id','path'])&&integer(row.department.id)&&typeof row.department.name==='string'
   &&Array.isArray(row.department.path)&&row.department.path.every(value=>typeof value==='string'),'Unknown native department model')
 }
 const rawRows=[...html.matchAll(ROW)],activeRows=entries.filter(({node})=>node.tag==='tr'&&cls(node,'job-post'))
 need(rawRows.length===posts.data.length&&activeRows.length===rawRows.length,'Unmatched native raw/active card inventory')
 const byId=new Map(posts.data.map(row=>[row.id,row])),seen=new Set(),cards=[]
 for(const {node:row,ancestors:path}of activeRows){
  need(!row.inert&&attrs(row,{class:'job-post'})&&!path.some(n=>n.inert||['svg','math','object','template'].includes(n.tag)),
   'Unqualified native visible card carrier')
  const td=one(kids(row),'card cell'),a=one(kids(td),'own-role anchor'),paragraphs=kids(a)
  need(attrs(td,{class:'cell'})&&td.tag==='td'&&a.tag==='a'&&paragraphs.length===2&&paragraphs.every(p=>p.tag==='p'),
   'Native card hierarchy/extra criterion changed')
  const id=Number(a.attrs.href?.split('/').at(-1)),expected=byId.get(id)
  need(expected&&!seen.has(id)&&attrs(a,{href:expected.absolute_url,target:'_top'}),'Unmatched native own-role card link')
  seen.add(id)
  const [title,location]=paragraphs
  need(attrs(title,{class:'body body--medium'})&&attrs(location,{class:'body body__secondary body--metadata'})&&kids(location).length===0,
   'Unreviewed native card title/location model')
  const badges=kids(title)
  need(badges.length<=1,'Additional card criterion/badge')
  if(badges.length){
   const badge=badges[0],ellipse=one(kids(badge),'badge ellipse'),label=one(kids(ellipse),'badge text')
   need(badge.tag==='span'&&attrs(badge,{class:'tag-container',style:'margin-left:8px'})&&ellipse.tag==='span'
    &&attrs(ellipse,{class:'ellipse'})&&label.tag==='span'&&attrs(label,{class:'tag-text'})&&kids(label).length===0
    &&text(label)==='New'&&text(badge)==='New','Unreviewed card badge criteria')
  }
  const writtenTitle=norm(title.children.filter(child=>typeof child==='string').map(decodeHTML).join(' '))
  need(writtenTitle===norm(expected.title)&&text(location)===norm(expected.location)
   &&text(row)===norm(expected.title+(badges.length?' New':'')+' '+expected.location),'Whole native card title/location criteria conflict')
  cards.push({id,url:expected.absolute_url,title:expected.title,location:expected.location,newBadge:badges.length===1})
 }
 const headings=[...html.matchAll(COUNT)]
 need(headings.length===1&&headings[0][0]===`<h2 class="section-header section-header--large font-primary" data-testid="job-count-header">${posts.total} jobs</h2>`,
  'Native published visible count changed')
 const shell=html.replace(carrier.raw,'<reviewed-native-model>').replace(ROW,'').replace(COUNT,'<reviewed-job-count>')
 need(sha(shell)===deployment.shell,'Unreviewed native page programme/carrier/control/criterion bytes')
 return {model,posts:posts.data,cards,reportedTotal:posts.total,canonicalMetadataURL:'http://job-boards.greenhouse.io/huntress',
  requestedHTTPSURL:requestedURL,canonicalHTTPMetadataRetained:true,revisionDifferenceCauseVerified:false,securityProfileCSP:deployment.csp,
  ...(deployment.page?{page:posts.page,totalPages:2,finitePagingDeployment:'20261219-literal-two-page'}:{})}
}

export function nativeAPI(raw,board,now){
 const value=json(raw)
 need(exact(value,['jobs','meta'])&&exact(value.meta,['total'])&&Array.isArray(value.jobs)&&value.jobs.length>0
  &&value.jobs.length<=200&&value.meta.total===value.jobs.length,'Incomplete native public API count/model')
 need(ids(value.jobs),'Duplicate native public posting IDs')
 for(const row of value.jobs){
  need(exact(row,apiKeys),'Unreviewed full native API criteria/country fields')
  need(row.company_name==='Huntress Labs'&&integer(row.internal_job_id)&&roleURL(row.id,row.absolute_url)
   &&typeof row.title==='string'&&norm(row.title)&&typeof row.requisition_id==='string','Native API employer/own-role identity changed')
  need(!/\bIndia(?:n)?\b/i.test(decodeHTML(row.title)),'Native API title has unresolved India scope')
  need(exact(row.location,['name']),'Unknown nested native primary location/country fields');country(row.location.name)
  need(row.metadata===null&&row.application_deadline===null&&row.ai_disclaimer===null&&row.include_ai_disclaimer===null
   &&row.ai_opt_out_request_url===null&&row.language==='en','Unreviewed native metadata/application/AI/deadline scope')
  need(Array.isArray(row.offices)&&row.offices.length>0&&ids(row.offices),'Unresolved native office scope')
  for(const office of row.offices){
   need(exact(office,['id','name','location','child_ids','parent_id'])&&integerList(office.child_ids)
    &&(office.parent_id===null||integer(office.parent_id)),'Unreviewed native office hierarchy/country fields')
   country(office.name);if(office.location!==null)country(office.location)
  }
  need(Array.isArray(row.departments)&&row.departments.length>0&&ids(row.departments),'Unresolved native departments')
  for(const department of row.departments)need(exact(department,['id','name','child_ids','parent_id'])
   &&typeof department.name==='string'&&integerList(department.child_ids)&&(department.parent_id===null||integer(department.parent_id)),
  'Unreviewed native department hierarchy')
  need(Array.isArray(row.data_compliance)&&row.data_compliance.length===1&&isDeepStrictEqual(row.data_compliance[0],{
   type:'gdpr',requires_consent:false,requires_processing_consent:false,requires_retention_consent:false,
   retention_period:null,demographic_data_consent_applies:false}),'Unreviewed native applicant/compliance model')
  need(typeof row.content==='string'&&row.content.length>100,'Missing full published API criteria')
  publishedContent(row.content)
  date(row.first_published,'API publication',now);date(row.updated_at,'API revision',now)
 }
 need(value.jobs.length===board.posts.length,'Native SSR/API programme totals disagree')
 const byId=new Map(value.jobs.map(row=>[row.id,row])),revisionDifferences=[]
 for(const row of board.posts){
  const api=byId.get(row.id)
  need(api&&['id','title','internal_job_id','requisition_id','absolute_url'].every(key=>api[key]===row[key])
   &&api.location.name===row.location&&api.first_published===row.published_at
   &&api.departments.some(d=>d.id===row.department.id&&d.name===row.department.name),'Native SSR/full API posting identity/country disagreement')
  if(row.updated_at!==api.updated_at)revisionDifferences.push({id:row.id,SSRUpdatedAt:row.updated_at,APIUpdatedAt:api.updated_at})
 }
 return {value,revisionDifferences}
}
