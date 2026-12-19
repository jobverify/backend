import {readNativeDocument,extractActiveDescription,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeError} from './nativeTransport20261107.js'
import {parseNativeJSON} from './nativeJSON20261107.js'
import {allNodes,qualifyDocument,shapeIssues,SHAPES,nonempty} from './nativeClientProfile20261107.js'
import {qualifyCorporatePrograms} from './corporatePrograms20261218.js'
export const C='https://mykaarma.com/careers/',B='https://ats.rippling.com/mykaarma/jobs',E='https://ats.rippling.com/embed/mykaarma/jobs?s=https%3A%2F%2Fmykaarma.com%2Fcareers%2F',W='https://static-assets.ripplingcdn.com/ats/embeds/job-board.v1.js'
export const need=(ok,message)=>{if(!ok)throw nativeError(message)}
const plain=v=>typeof v==='string'&&v.trim().length>0&&v.length<4000&&!/[<>\u0000-\u001f]/.test(v),uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const normalized=v=>decodeNativeEntities(v??'').replace(/\s+/g,' ').trim()
const closed=/\b(?:this (?:job|role|position) is (?:closed|no longer available)|no longer accepting applications|(?:job|position|role) has (?:been (?:closed|filled)|expired))\b/i
const empty=v=>!nonempty(v)
// Current releases add only the already declared en-US language to the
// cache key. Both exact forms retain the same unfiltered native job query.
const reviewedListingQuery=(key,page)=>{const unfiltered=['board','mykaarma','job-posts',false,{searchQuery:'',departments:[],workplaceType:null,country:'',state:'',city:'',page,pageSize:20}];return same(key,unfiltered)||same(key,[...unfiltered,'en-US'])}
const corporateAlternates=new Map([
 ['https://mykaarma.com/feed/',['application/rss+xml','myKaarma &raquo; Feed']],
 ['https://mykaarma.com/comments/feed/',['application/rss+xml','myKaarma &raquo; Comments Feed']],
 ['https://mykaarma.com/wp-json/oembed/1.0/embed?url=https%3A%2F%2Fmykaarma.com%2Fcareers%2F',['application/json+oembed','oEmbed (JSON)']],
 ['https://mykaarma.com/wp-json/oembed/1.0/embed?url=https%3A%2F%2Fmykaarma.com%2Fcareers%2F&format=xml',['text/xml+oembed','oEmbed (XML)']],
 ['https://mykaarma.com/wp-json/wp/v2/pages/1007411',['application/json','JSON']],
])
export function document(html){const d=readNativeDocument(html),nodes=allNodes(d);need(!nodes.some(n=>n.tag==='base'&&nonempty(n.attrs.href)),'Unreviewed native base authority');return d}
export function canonical(d,url){const a=allNodes(d).filter(n=>n.tag==='link'&&(n.attrs.rel??'').split(/\s+/).includes('canonical'));need(a.length===1&&!a[0].inert&&a[0].attrs.href===url,'Native canonical identity changed')}
// The current corporate page declares one native board and a non-recruitment
// Vimeo hero. Inspect active declarations without executing navigation or frames.
function reviewedHandoffs(d,kind,allowed){
 const recruiting=/(?:careers?|jobs?|vacanc|openings?|open[-_ /]?(?:roles?|positions?)|apply|recruit|join[-_ /]?(?:us|(?:our|the)[-_ ]?team)|work[-_ /]?(?:with|for)[-_ /]?us|rippling|greenhouse|lever\.co|workable|workday|ashbyhq|bamboohr|recruitee|smartrecruiters|zoho|zohorecruit)/i
 need(!allNodes(d).some(n=>['object','embed'].includes(n.tag)),'Unreviewed recruiting object handoff')
 // Resource events can execute even when the element or its ancestor is hidden.
 need(!allNodes(d).some(n=>Object.keys(n.attrs).some(k=>/^on/i.test(k))),'Unreviewed recruiting event handoff')
 // Hidden frames still load. Check every parsed frame before the visible
 // navigation traversal can skip it or one of its hidden ancestors.
 for(const n of allNodes(d).filter(n=>n.tag==='iframe'||n.activeFrame)){
  need(kind==='corporate'
   &&((n.attrs.src==='https://player.vimeo.com/video/1077602858?background=1'&&n.attrs.title==='Hero Media')
    ||(n.attrs.src==='https://player.vimeo.com/video/1077602858?background=1&dnt=1'&&n.attrs.title==='Life at myKaarma'))
   &&!Object.hasOwn(n.attrs,'srcdoc')&&!Object.keys(n.attrs).some(k=>/^on/i.test(k)),'Unreviewed recruiting frame handoff')
 }
 const visit=n=>{
  if(n.tag==='iframe'||n.activeFrame)return
  need(!['object','embed'].includes(n.tag),'Unreviewed recruiting object handoff')
  if(n.inert)return
  need(!Object.keys(n.attrs).some(k=>/^on/i.test(k)),'Unreviewed recruiting event handoff')
  need(!(n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']??'')),'Unreviewed recruiting refresh handoff')
  for(const key of ['href','action','formaction','src']){
   if(key==='src'&&n.tag!=='script')continue
   if(key==='href'&&n.tag==='link'&&!/^(?:canonical|alternate)$/i.test(n.attrs.rel??''))continue
   const raw=n.attrs[key];if(!raw)continue
   // Reviewed WordPress blog/comment feeds and representations of this same
   // careers document. Changed authority, labels, types or attributes still
   // require review; an alternate recruiting channel cannot match this tuple.
   if(kind==='corporate'&&key==='href'&&n.tag==='link'&&n.attrs.rel==='alternate'
    &&same(Object.keys(n.attrs).sort(),['href','rel','title','type'])
    &&same(corporateAlternates.get(raw),[n.attrs.type,normalized(n.attrs.title)]))continue
   const relevant=recruiting.test(raw)||n.tag==='link'&&n.attrs.rel==='alternate'||(['a','button','form'].includes(n.tag)&&recruiting.test(d.text(n)))
   if(!relevant)continue
   let url;try{url=new URL(raw,kind==='corporate'?C:E).href}catch{throw nativeError('Malformed recruiting handoff')}
   need(allowed.has(url),'Unreviewed additional recruiting handoff: '+url)
  }
  for(const child of n.children??[])if(typeof child!=='string')visit(child)
 }
 for(const root of d.nodes(n=>n.tag==='root'))visit(root)
}
export function corporate(html){
 const d=document(html)
 reviewedHandoffs(d,'corporate',new Set([C,C+'#open-roles',B,W]))
 const all=allNodes(d),widgets=all.filter(n=>Object.hasOwn(n.attrs,'data-job-board-id')||n.attrs.id==='rr-job-board'),titles=all.filter(n=>n.tag==='title')
 need(titles.length===1,'MyKaarma verified careers title changed')
 const title=normalized(titles[0].raw),current=title==='Careers at myKaarma | Explore Open Roles'
 need(current||title==='Careers at myKaarma | Join a Leader in Automotive Software','MyKaarma verified careers title changed')
 qualifyCorporatePrograms(all,current)
 need(widgets.length===1&&!widgets[0].inert&&widgets[0].attrs.id==='rr-job-board'&&widgets[0].attrs['data-job-board-id']==='mykaarma'&&!widgets[0].attrs['data-locale'],'MyKaarma verified careers tenant changed')
 canonical(d,C)
 const scripts=all.filter(n=>n.tag==='script'&&n.attrs.src===W)
 need(scripts.length===1&&!scripts[0].inert,'MyKaarma verified careers widget changed')
 need(!all.some(n=>n.tag==='script'&&/RR_BASE_URL\s*=/.test(n.raw??'')),'Unreviewed careers widget authority override')
 need(d.nodes(n=>/^h[1-6]$/.test(n.tag)&&d.text(n)==='Find your next opportunity').length===1,'Current careers recruitment section changed')
 const labels=d.nodes(n=>n.tag==='a'&&n.attrs.href===B).map(n=>d.text(n)).sort()
 need(same(labels,current?['Submit','View all open roles on Rippling']:['Submit']),'Current careers native handoff changed')
 return{title,canonical:C,tenant:'mykaarma',widget:W,board:B,section:'Find your next opportunity'}
}
function logo(v){if(v==null)return;need(v.name==='Copy of logo-dark_FULLRES.jpg'&&v.type==='image/jpeg','Native logo metadata changed');let u;try{u=new URL(v.url)}catch{throw nativeError('Native logo URL malformed')};need(u.origin==='https://secured-assets.ripplingcdn.com'&&!u.username&&!u.password&&!u.hash&&u.pathname==='/us1/ats/6696f57e119b8d29f174e38b/ats_public/0be7663d199f4f10b3189dee9b9ee4ec-sensitive.jpg','Native graphic authority changed');need(same([...u.searchParams.keys()].sort(),['Expires','Key-Pair-Id','Signature'])&&/^\d{10}$/.test(u.searchParams.get('Expires'))&&u.searchParams.get('Signature')?.length>20&&u.searchParams.get('Key-Pair-Id')==='K2SM3GXN9F9XGM','Native graphic lease changed')}
export function board(v){need(v&&v.boardType==='RIPPLING'&&v.slug==='mykaarma'&&v.companyName==='myKaarma'&&v.boardURL===B&&v.isTest===false&&v.title==='Join the Team'&&v.groupJobsByLocation===false,'Native board identity/employer changed');need(shapeIssues(v,SHAPES.jobBoard).length===0,'Native board authority shape changed');logo(v.logo);return v}
export function next(html,page,id,kind){const d=document(html),nodes=allNodes(d).filter(n=>n.tag==='script'&&n.attrs.id==='__NEXT_DATA__');need(nodes.length===1&&!nodes[0].inert&&nodes[0].attrs.type==='application/json','Native JSON declaration ambiguous');let n;try{n=parseNativeJSON(nodes[0].raw)}catch(cause){if(cause?.source==='mykaarma')throw cause;throw nativeError('Native JSON unavailable',{cause})}const a=n.props?.pageProps?.apiData;board(a?.jobBoard);need(n.page===page&&n.locale==='en-US'&&n.query?.jobBoardSlug==='mykaarma'&&(!id||n.query.jobId===id),'Native route/UUID identity changed');qualifyDocument(d,kind);return{d,n,a}}
const groupListingRows=items=>{const groups=new Map(),seen=new Set();for(const row of items){need(uuid.test(row.id)&&plain(row.name)&&row.url===B+'/'+row.id&&row.language==='en-US'&&plain(row.department?.name)&&Array.isArray(row.locations)&&row.locations.length>0,'Native listing identity malformed');const identity={id:row.id,name:row.name,url:row.url,language:row.language,department:row.department},g=groups.get(row.id)??{identity,rows:[],locations:[],issues:[],country:null};need(same(g.identity,identity),'Duplicate native role identity contradiction');need(!Object.hasOwn(row.department,'displayName')||row.department.displayName===row.department.name,'Native department display label contradicts its identity');const validationRow={...row,department:{...row.department}};delete validationRow.department.displayName;g.issues.push(...shapeIssues(validationRow,SHAPES.listingRow,'listing'));for(const l of row.locations){const k=row.id+'|'+JSON.stringify(l);need(!seen.has(k),'Duplicate native location row');seen.add(k);g.locations.push(l);const country=l.country==='India'&&l.countryCode==='IN'?'IN':l.country==='United States'&&l.countryCode==='US'?'US':null;if(!country)g.issues.push('unqualified-or-contradictory-country');if(g.country&&country!==g.country)g.issues.push('mixed-country-native-role');if(country)g.country=country;if(country==='IN'&&!((l.name==='NOIDA, India'&&l.city==='NOIDA'&&l.state==='Uttar Pradesh'&&l.stateCode==='UP'&&l.workplaceType==='ON_SITE')||(l.name==='Remote, IND'&&l.city==='Remote'&&l.state===null&&l.stateCode===null&&l.workplaceType==='REMOTE')))g.issues.push('unreviewed-typed-India-worksite');if(country==='US'&&/\bIndia\b/i.test([l.name,l.city,l.state].join(' ')))g.issues.push('foreign-country-India-label-contradiction')}g.rows.push(row);groups.set(row.id,g)};return groups}
export function listing(html,page=0){
 need(Number.isSafeInteger(page)&&page>=0&&page<8,'Native page index outside bound')
 const{d,n,a}=next(html,'/embed/[jobBoardSlug]/jobs',null,'embed')
 need(n.query.s===C&&a.jobBoardSlug==='mykaarma'&&same(a.filtersConfig,{workLocations:[],departments:[]})
  &&(page===0?(n.query.page==null||n.query.page==='0'):n.query.page===String(page)),'Native unqualified filter/page identity changed')
 const qs=n.props.pageProps.dehydratedState?.queries?.filter(q=>q.queryKey?.[2]==='job-posts')
 need(qs?.length===1,'Native query ambiguity')
 const q=qs[0]
 need(reviewedListingQuery(q.queryKey,page)&&q.state.status==='success'&&q.state.error==null,'Native query filter/status changed')
 const v=q.state.data
 need(v&&same(Object.keys(v).sort(),['items','page','pageSize','totalItems','totalPages'].sort())
  &&v.page===page&&v.pageSize===20&&Number.isSafeInteger(v.totalItems)&&v.totalItems>0&&v.totalItems<=160
  &&v.totalPages===Math.ceil(v.totalItems/20)&&page<v.totalPages&&Array.isArray(v.items)
  &&v.items.length===Math.min(20,v.totalItems-page*20),'Native page pagination/count changed')
 const groups=groupListingRows(v.items)
 reviewedHandoffs(d,'embed',new Set([B,E,...v.items.map(row=>'https://ats.rippling.com/en-US/mykaarma/jobs/'+row.id),...allNodes(d).filter(n=>n.tag==='script').map(n=>n.attrs.src).filter(Boolean)]))
 const links=d.nodes(n=>n.tag==='a'&&n.attrs.href?.startsWith('https://ats.rippling.com/en-US/mykaarma/jobs/'))
 need(links.length===v.items.length&&links.every(n=>{const id=n.attrs.href.split('/').at(-1),g=groups.get(id);return g&&d.text(n)===g.identity.name.trim()}),'Native full listing/rendered links changed')
 return{items:v.items,query:q.queryKey,pagination:{page:v.page,pageSize:v.pageSize,totalItems:v.totalItems,totalPages:v.totalPages},groups:[...groups.values()],board:a.jobBoard}
}
export function mergeListings(pages){
 need(Array.isArray(pages)&&pages.length>0,'Native complete page inventory missing')
 const first=pages[0],total=first.pagination.totalItems,count=first.pagination.totalPages
 need(pages.length===count&&pages.every((p,index)=>p.pagination.page===index&&p.pagination.totalItems===total&&p.pagination.totalPages===count&&p.pagination.pageSize===20),'Native complete page inventory/count changed')
 const items=pages.flatMap(page=>page.items)
 need(items.length===total,'Native complete page row count changed')
 return{...first,items,groups:[...groupListingRows(items).values()],pages:pages.map(p=>({query:p.query,pagination:p.pagination}))}
}
export function assetURLs(d,kind){return allNodes(d).filter(n=>n.tag==='script'&&n.attrs.src&&new RegExp(kind==='embed'?'/chunks/(?:393|716|387)-[a-f0-9]+\\.js$|/pages/embed/%5BjobBoardSlug%5D/jobs-[a-f0-9]+\\.js$':kind==='application'?'/jobs/%5BjobId%5D/apply-[a-f0-9]+\\.js$':'/jobs/%5BjobId%5D-[a-f0-9]+\\.js$').test(n.attrs.src)).map(n=>n.attrs.src)}
function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!Number.isFinite(Date.parse(v)))return false;const[y,m,d]=v.slice(0,10).split('-').map(Number);return m>=1&&m<=12&&d>=1&&d<=new Date(Date.UTC(y,m,0)).getUTCDate()}
const metadataIssues=d=>{const issues=[];for(const n of allNodes(d)){if(n.inert&&!['script','style'].includes(n.tag)&&((typeof n.raw==='string'&&n.raw.trim())||n.children.some(c=>typeof c==='string'&&c.trim())))issues.push('hidden-authored-role-text');for(const[k,v]of Object.entries(n.attrs)){if(empty(v))continue;const marker=['name','property','itemprop','itemtype'].includes(k)?v:k;if(/country|address|employer|organization|worksite|location|(?:^|[:_.-])geo(?:[:_.-]|$)/i.test(marker)&&nonempty(n.attrs.content??n.attrs.value??v))issues.push('unreviewed-role-authority:'+k);if(['itemprop','itemtype'].includes(k))issues.push('unreviewed-role-schema:'+k)}}return issues}
export function role(html,g,kind,now){const id=g.identity.id,{d,a}=next(html,kind==='application'?'/[jobBoardSlug]/jobs/[jobId]/apply':'/[jobBoardSlug]/jobs/[jobId]',id,kind),j=a.jobPost;need(j&&j.uuid===id&&j.name===g.identity.name&&j.url===g.identity.url&&j.companyName==='myKaarma','Own native role UUID/title/URL/employer changed');board(j.board);canonical(d,j.url);need(validDate(j.createdOn),'Native creation calendar malformed');need(same(j.workLocations,g.locations.map(l=>l.name))&&j.department?.base_department===g.identity.department.name&&j.department?.department_tree?.[0]===g.identity.department.name,'Native worksite/department contradiction');if(a.workLocations!=null)need(same(a.workLocations,j.workLocations),'Native page location contradiction');if(a.department!=null)need(same(a.department,j.department),'Native page department contradiction');if(a.payRangeDetails!=null)need(same(a.payRangeDetails,j.payRangeDetails),'Native page pay criteria contradiction');const issues=[...shapeIssues(a,SHAPES[kind==='application'?'applicationAPI':'roleAPI'],'apiData'),...metadataIssues(d)];if(j.unlistedFromSearch!==false||j.board.isTest!==false)issues.push('native-unlisted-or-test-status');for(const k of ['isClosed','closed','isArchived','archived','isInternal'])if(j[k]===true)issues.push('native-closed-or-internal');if(j.jsonLd!=null)issues.push('unreviewed-native-schema');for(const k of ['datePosted','postedAt','publishedAt','publishedOn','postingDate','publicationDate','validThrough','closingDate','deadline','deadline_at'])if(nonempty(j[k])){if(!validDate(j[k]))issues.push('invalid-native-calendar:'+k);else issues.push('unreviewed-native-date-activation:'+k)}const text=extractActiveDescription(j.description?.role),company=extractActiveDescription(j.description?.company),full=[company,text].filter(Boolean).join(' ');if(!text||text.replace(/[^\p{L}\p{N}]/gu,'').length<100||text===company||closed.test(text)||!/(responsibilit|qualificat|requirements|you will|experience)/i.test(text))issues.push('substantive-native-criteria-unqualified');if(company&&closed.test(company))issues.push('closed-company-section');if(j.description)for(const v of Object.values(j.description))if(typeof v==='string')issues.push(...metadataIssues(document(v)));const title=allNodes(d).filter(n=>n.tag==='title');need(title.length===1&&normalized(title[0].raw)===(kind==='application'?'Apply for job post':j.name.trim()),'Native title identity changed');if(kind==='role'){const previews=d.nodes(n=>(n.attrs.class??'').split(/\s+/).includes('ATS_htmlPreview'));if(previews.length!==1||d.text(previews[0])!==full)issues.push('native-full-description-render-contradiction');const body=d.nodes(n=>n.tag==='body');const expected=[j.name,full,'Apply now',g.identity.department.name,...j.workLocations,'Share on: Apply now Terms of service Privacy Cookies Powered by Rippling'].join(' ');if(body.length!==1||d.text(body[0])!==normalized(expected))issues.push('unreviewed-authored-role-body-text');const apply=d.nodes(n=>n.tag==='button'&&n.attrs['data-testid']==='Apply now');if(!apply.length||apply.some(n=>d.text(n)!=='Apply now'||n.attrs['data-disabled']!=='false'||Object.hasOwn(n.attrs,'disabled')||n.attrs['aria-disabled']==='true'))issues.push('inactive-native-application-control')}
 const q=j.activeJobApplication?.basicQuestions;if(!Array.isArray(q)||new Set(q.map(x=>x.oid)).size!==q.length||!['first_name','last_name','email','resume'].every(k=>q.some(v=>v.oid===k&&v.required===true&&plain(v.title)&&v.fieldType===(k==='resume'?'FILE':'SHORT_ANSWER'))))issues.push('native-application-config-unqualified');return{d,a,j,text,company,issues:[...new Set(issues)]}}
export function equalRecord(a,b,label,audit){const x=structuredClone(a),y=structuredClone(b);for(const parts of [['logo'],['board','logo'],['jobBoard','logo'],['jobPost','board','logo']]){const p=parts.reduce((v,k)=>v?.[k],x),q=parts.reduce((v,k)=>v?.[k],y);if(p&&q&&p.url!==q.url){logo(p);logo(q);audit.graphicLeaseDifferences.push({label,path:parts.join('.')+'.url',opening:p.url,later:q.url,scope:'Only this reviewed graphic lease differs; raw URLs retained, no program or native business field normalization'});p.url=null;q.url=null}}return same(x,y)}
