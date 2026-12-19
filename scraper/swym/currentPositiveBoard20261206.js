import {isDeepStrictEqual} from 'node:util'
import {readFileSync} from 'node:fs'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {hasReviewedCurrentPositiveFacets,readSwymVisiblePublication} from './currentPositiveFacets20261219.js'

const HOME='https://www.getswym.com/',BOARD='https://wellfound.com/company/swym/jobs',ALIASES=['https://swym.it/','https://getswym.com/']
const reviewedCriteriaContext=JSON.parse(readFileSync(new URL('./currentCriteriaContext20261219.json',import.meta.url),'utf8'))
const criteriaTree=node=>typeof node==='string'?node:{tag:node.tag,attrs:node.attrs,children:node.children.map(criteriaTree)}
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Swym current positive company board: '+message),{failureKind:'parser_or_contract_error',abortRetries:true,lifecycleCleanupAllowed:false})}
const one=(rows,label)=>{need(rows.length===1,'missing/ambiguous '+label);return rows[0]}
const exactKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))
// Literal models deliberately have null prototypes; compare their JSON data,
// including every key, without requiring Object.prototype on source objects.
const sameData=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameData(v,b[i]))||exactKeys(a,Object.keys(b??{}))&&b!==null&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).every(k=>sameData(a[k],b[k]))
function url(raw,base=BOARD){need(typeof raw==='string'&&raw.trim()&&!/[\u0000-\u0020\u007f]/.test(raw),'unknown native URL');const u=new URL(raw,base);need(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash,'unqualified native URL');return u.href}
function publication(values){for(const[k,v]of Object.entries(values)){const n=k.replace(/^data-/,'').toLowerCase().replace(/[^a-z]/g,'');if(['public','published','ispublished','active','isactive','available','isavailable'].includes(n))need([true,'true',1,'1'].includes(v),'explicitly unavailable publication carrier');if(['quarantined','talentbanned','isshell','isincubator','deleted','isdeleted','closed','isclosed','expired','isexpired','disabled','isdisabled','ariadisabled'].includes(n))need([false,'false',0,'0'].includes(v),'restricted publication carrier');if(['status','jobstatus','publicationstatus','postingstatus'].includes(n)&&v!=null)need(typeof v==='string'&&/^(?:active|published|public|open|available|success)$/i.test(v),'publication status differs');if(['employer','company','companyname'].includes(n)&&v!=null)need(v==='Swym','publication employer differs')}}
function qualify(d,node){let found=false;function walk(n,path){if(n===node){need([...path,n].every(p=>p.tag==='root'||p.sourceNamespace==='html'&&!['math','svg'].includes(p.tag)),'foreign native publication context');for(const p of [...path,n])publication(p.attrs);found=true;return}for(const c of n.children??[])if(typeof c==='object')walk(c,[...path,n])}walk(one(d.nodes(n=>n.tag==='root'),'root'),[]);need(found,'active publication absent')}
function edgeRefs(edges){need(Array.isArray(edges)&&edges.length===1,'positive connection membership unknown');return edges.map(e=>{need(exactKeys(e,['__typename','node'])&&e.__typename==='JobListingEdge'&&exactKeys(e.node,['__ref'])&&/^JobListing:[1-9]\d*$/.test(e.node.__ref),'job connection edge differs');return e.node.__ref})}

// This bounded public cohort has one complete, unfiltered role. Larger or
// paginated inventories remain held rather than being silently truncated by
// the existing twelve-request transport budget.
export function readPositiveBoard({d,m,c,t,ref,carrier,html}){
 qualify(d,carrier)
 need(t.public===true&&t.published===true&&t.quarantined===false&&t.talentBanned===false&&t.isShell===false&&t.isIncubator===false&&t.hiring===true&&t.hasPremiumJobs===false&&t.liveJobListingsCount===1,'positive company availability/count differs')
 need(Array.isArray(t.hiddenSections)&&t.hiddenSections.every(v=>typeof v==='string'&&!/jobs?|role|opening|vacanc|career/i.test(v)),'hidden job section')
 const entries=Object.keys(t).filter(k=>k.startsWith('jobListingsConnection(')).map(key=>({key,args:readLiteralModel(key.slice(22,-1)).value,connection:t[key]}))
 need(entries.length===2,'unqualified positive connection declarations')
 const preview=one(entries.filter(e=>exactKeys(e.args,['first'])),'preview connection'),complete=one(entries.filter(e=>exactKeys(e.args,['after','filters','first'])),'complete connection')
 need(Number.isSafeInteger(preview.args.first)&&preview.args.first>=1&&preview.args.first<=100&&exactKeys(preview.connection,['__typename','totalCount','edges'])&&preview.connection.__typename==='JobListingConnection'&&preview.connection.totalCount===1,'positive preview count unknown')
 const filters=['acceptedRemoteLocationIds','jobSourceIds','jobTypes','locationIds','roleIds']
 need(complete.args.after==='MA=='&&Number.isSafeInteger(complete.args.first)&&complete.args.first>=1&&complete.args.first<=100&&exactKeys(complete.args.filters,filters)&&filters.every(k=>Array.isArray(complete.args.filters[k])&&complete.args.filters[k].length===0),'native collection is filtered or not first-page')
 need(exactKeys(complete.connection,['__typename','totalPageCount','pageSize','edges'])&&complete.connection.__typename==='JobListingConnection'&&complete.connection.totalPageCount===1&&complete.connection.pageSize===1,'positive collection not complete single page')
 const refs=edgeRefs(complete.connection.edges);need(isDeepStrictEqual(refs,edgeRefs(preview.connection.edges)),'preview and complete role membership differ')
 const counts=t.jobListingCounts;need(exactKeys(counts,['__typename','roles','locations','acceptedRemoteLocations','jobTypes','jobSources'])&&counts.__typename==='Counts','unknown native count facets')
 const emptyFacets=['roles','locations','acceptedRemoteLocations','jobSources'].every(k=>Array.isArray(counts[k])&&counts[k].length===0)
 need(emptyFacets||hasReviewedCurrentPositiveFacets(counts,c[refs[0]]),'unreviewed positive facet')
 need(sameData(counts.jobTypes,[{__typename:'ListCount',optionId:'full-time',name:'full-time',count:1}]),'positive employment facet count differs')
 const relatedKey=one(Object.keys(t).filter(k=>k.startsWith('relatedJobListings(')),'related collection')
 const relatedArgs=readLiteralModel(relatedKey.slice('relatedJobListings('.length,-1)).value
 need(exactKeys(relatedArgs,['limit'])&&Number.isSafeInteger(relatedArgs.limit)&&relatedArgs.limit>0&&relatedArgs.limit<=100&&Array.isArray(t[relatedKey])&&t[relatedKey].length===0,'unreviewed related role membership')
 const known=new Set(['jobListingCounts','jobPreamble','currentUserHasJobAlert','liveJobListingsCount','hasPremiumJobs',relatedKey,...entries.map(e=>e.key)])
 for(const k of Object.keys(t))if(/jobs?|openings?|vacancies/i.test(k))need(known.has(k),'new unknown positive collection: '+k)
 const metaKey=one(Object.keys(t).filter(k=>k.startsWith('pageMeta(')),'page metadata'),metaArgs=readLiteralModel(metaKey.slice(9,-1)).value,meta=t[metaKey]?.jobs
 need(exactKeys(metaArgs,['page'])&&metaArgs.page===1&&meta&&url(meta.canonicalURL??meta.canonicalUrl??meta.canonical)===BOARD&&meta.structuredData===null,'positive metadata differs')
 const companyURL=url(t.companyUrl);need([HOME,...ALIASES].includes(companyURL)&&t.domain===new URL(companyURL).hostname,'positive company backlink differs')
 const cachedJobs=Object.entries(c).filter(([,j])=>j?.__typename==='JobListing');need(cachedJobs.length===1&&cachedJobs[0][0]===refs[0],'unknown cached own/foreign role membership')
 const j=c[refs[0]];publication(j)
 need(typeof j.id==='string'&&/^[1-9]\d*$/.test(j.id)&&refs[0]==='JobListing:'+j.id&&j.startup?.__ref===ref&&typeof j.title==='string'&&j.title.trim()&&typeof j.slug==='string'&&/^[a-z0-9-]+$/.test(j.slug)&&j.public===true&&j.jobType==='full_time'&&j.remote===true&&isDeepStrictEqual(j.acceptedRemoteLocationNames,['India'])&&Array.isArray(j.locationNames)&&j.locationNames.every(v=>typeof v==='string'&&v.trim())&&Number.isSafeInteger(j.liveStartAt)&&j.liveStartAt>0,'positive role identity, publication or explicit India eligibility differs')
 need(Number.isSafeInteger(j.yearsExperienceMin)&&j.yearsExperienceMin>=0&&j.yearsExperienceMax===null&&j.compensation===''&&j.equity===null,'unreviewed native criteria carrier')
 const remote=c[j.remoteConfig?.__ref];need(exactKeys(remote,['__typename','id','kind'])&&remote.__typename==='JobListingRemoteConfig'&&j.remoteConfig.__ref==='JobListingRemoteConfig:'+remote.id&&remote.kind==='REMOTE','remote configuration identity or policy differs');publication(remote)
 const roleURL='https://wellfound.com/jobs/'+j.id+'-'+j.slug
 const tab=one(d.nodes(n=>n.tag==='section'&&n.attrs['data-test']==='JobsTab'),'positive jobs tab'),heading=one(d.nodes(n=>n.tag==='h1',tab),'positive company heading');qualify(d,tab);qualify(d,heading);need(d.text(heading)==='Jobs at Swym','positive SSR employer differs')
 need(!d.nodes(n=>n.tag==='h4'&&/hasn.t added any jobs yet/.test(d.text(n)),tab).length,'SSR contradicts positive inventory')
 const views=d.nodes(n=>n.tag==='a'&&/^View \d+ jobs?$/i.test(d.text(n)));need(views.length>0,'positive SSR count missing');for(const n of views){qualify(d,n);need(d.text(n)==='View 1 job'&&url(n.attrs.href)===BOARD,'positive SSR count differs')}
 const links=d.nodes(n=>n.tag==='a'&&n.attrs.href&&new URL(n.attrs.href,BOARD).pathname.startsWith('/jobs/'))
 need(links.length===2&&links.every(n=>url(n.attrs.href)===roleURL&&d.text(n).includes(j.title))&&d.nodes(n=>links.includes(n),tab).length===2,'positive native/SSR role membership differs');for(const n of links)qualify(d,n)
 const visible=readSwymVisiblePublication(html)
 need(visible.nodes(n=>n.tag==='section'&&n.attrs['data-test']==='JobsTab').length===1&&visible.nodes(n=>n.tag==='h1'&&visible.text(n)==='Jobs at Swym').length===1&&visible.nodes(n=>n.tag==='a'&&n.attrs.href&&new URL(n.attrs.href,BOARD).href===roleURL&&visible.text(n).includes(j.title)).length===links.length,'visible complete native positive role set changed')
 return{url:BOARD,publisher:'Swym',nativeCompanyId:t.id,nativeCompanyRef:ref,nativeCompanyURL:companyURL,nativeCompanyDomain:t.domain,nativeCurrentLiveJobCount:1,nativeConnection:complete.connection,nativeConnectionArguments:complete.args,nativePreviewConnections:[preview],nativeCountFacets:counts,nativeJobs:[{url:roleURL,model:j,remoteConfig:remote}],ssrEmptyQualified:false,ssrPositiveQualified:true,otherEmployerRecommendations:[],originalNativePageModel:m,originalNativePublicationCarriers:{pageModelAttributes:structuredClone(carrier.attrs),jobsHeadingAttributes:structuredClone(heading.attrs)},originalNativeCompany:t,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null,applicationOrRendererExecuted:false}
}

export function readPositiveDetail(html,entry,board){
 const d=readNativeDocument(html,{sourceRanges:true}),j=entry.model
 need(!d.nodes(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']??'')).length,'unreviewed detail navigation')
 const canonical=one(d.nodes(n=>n.tag==='link'&&(n.attrs.rel??'').toLowerCase().split(/\s+/).includes('canonical')),'detail canonical');need(url(canonical.attrs.href)===entry.url,'detail canonical differs')
 const carrier=one(d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'&&!n.attrs.src),'detail JobPosting carrier');qualify(d,carrier)
 const s=readLiteralModel(carrier.raw).value;publication(s)
 const schemaKeys=['@context','@type','title','identifier','employmentType','hiringOrganization','image','industry','directApply','description','datePosted','jobLocation','jobLocationType','applicantLocationRequirements','experienceRequirements','jobBenefits']
 need(exactKeys(s,schemaKeys)&&/^https?:\/\/schema[.]org\/?$/.test(s['@context'])&&s['@type']==='JobPosting'&&s.title===j.title&&sameData(s.identifier,{'@type':'PropertyValue',name:'Swym',value:j.id})&&s.hiringOrganization?.['@type']==='Organization'&&s.hiringOrganization.name==='Swym'&&url(s.hiringOrganization.sameAs)===board.nativeCompanyURL,'detail employer or role identity differs')
 publication(s.hiringOrganization)
 need(s.employmentType==='FULL_TIME'&&s.jobLocationType==='TELECOMMUTE'&&sameData(s.applicantLocationRequirements,{'@type':'Country',name:'India'})&&Array.isArray(s.jobLocation)&&s.jobLocation.length>0&&s.jobLocation.every(v=>v?.['@type']==='Place'&&v.address?.['@type']==='PostalAddress'&&v.address.addressCountry==='India'),'detail explicit role country/employment differs')
 need(s.datePosted===new Date(j.liveStartAt*1000).toISOString().replace('.000Z','Z')&&sameData(s.experienceRequirements,{'@type':'OccupationalExperienceRequirements',monthsOfExperience:j.yearsExperienceMin*12})&&s.directApply===true,'detail native posting date or criteria differ')
 const owner=one(d.nodes(n=>n.attrs['data-test']==='JobListing'),'public role owner');qualify(d,owner);need(owner.attrs['data-job-listing-id']===j.id&&owner.attrs['data-startup-id']===board.nativeCompanyId,'SSR detail owner differs')
 const heading=one(d.nodes(n=>n.tag==='h1',owner),'public role heading');qualify(d,heading);need(d.text(heading)===j.title,'SSR detail title differs')
 const company=one(d.nodes(n=>n.attrs['data-test']==='JobListingCompanyHeader',owner),'public employer');qualify(d,company);need(d.nodes(n=>n.tag==='a'&&d.text(n)==='Swym'&&url(n.attrs.href)==='https://wellfound.com/company/swym',company).length===1,'SSR detail employer differs')
 const description=one(d.nodes(n=>n.attrs.id==='job-description',owner),'complete public description');qualify(d,description)
 need(typeof s.description==='string'&&s.description.length>1000,'missing complete authored description')
 const authored=readNativeDocument(s.description),root=one(authored.nodes(n=>n.tag==='root'),'authored description')
 // An informational anchor can be reassigned by a distant instruction or a
 // containing eligibility list without changing the anchor or its paragraph.
 // Qualify the entire source-owned, readable criteria tree in both carriers;
 // no text, sibling ordering, tag, attribute or ancestor context is projected
 // away. A new context remains unknown until substantively reviewed.
 need(reviewedCriteriaContext.source==='swym'&&board.nativeCompanyId===reviewedCriteriaContext.nativeCompanyId&&j.id===reviewedCriteriaContext.nativeJobId&&isDeepStrictEqual(root.children.map(criteriaTree),reviewedCriteriaContext.criteria)&&isDeepStrictEqual(description.children.map(criteriaTree),reviewedCriteriaContext.criteria),'unreviewed whole authored criteria or informational-link context')
 const allowedTags=new Set(['root','p','strong','ul','li','a','em','b','br'])
 // The only reviewed authored link is the literal culture-guide reference in
 // both original cohorts. Other destinations can carry unread mandatory
 // requirements; matching schema/SSR text does not qualify their contents.
 const cultureURL='https://stories.getswym.com/p/swymming-not-sinking-a-guide-to-our?utm_source=publication-search'
 let links=0
 function checkMarkup(n,parent=null){need(!n.inert&&allowedTags.has(n.tag),'unqualified description markup');publication(n.attrs);if(n.tag==='a'){need(++links===1&&exactKeys(n.attrs,['href','target','rel'])&&n.attrs.href===cultureURL&&n.attrs.target==='_blank'&&n.attrs.rel==='nofollow'&&authored.text(n)===cultureURL&&parent?.tag==='p'&&parent.children.length===1&&parent.children[0]===n,'unreviewed description link may carry unread mandatory criteria')}else need(Object.keys(n.attrs).length===0,'unqualified description attributes');for(const c of n.children)if(typeof c==='object')checkMarkup(c,n)}
 checkMarkup(root);need(links===1,'reviewed authored culture reference absent');links=0;for(const child of description.children)if(typeof child==='object')checkMarkup(child);need(links===1,'reviewed rendered culture reference absent')
 const body=authored.text(root);need(body===d.text(description)&&body.includes('Swym | India (Remote) | Full-Time'),'public full description/schema or authored country differs')
 const visible=readSwymVisiblePublication(html),visibleDescriptions=visible.nodes(n=>n.attrs.id==='job-description')
 need(visibleDescriptions.length===1&&visible.text(visibleDescriptions[0])===body,'visible complete native criteria changed')
 need(d.text(owner).includes('Hires remotely in India')&&d.text(owner).includes('Remote Work Policy Remote only'),'SSR role geography differs')
 return{url:entry.url,model:s,description:body,descriptionHTML:s.description,originalPublicationCarriers:{schema:carrier.attrs,owner:owner.attrs,heading:heading.attrs,description:description.attrs},fullOriginalCriteriaQualified:true,backendApplicationActivationVerified:false,applicationOrRendererExecuted:false}
}

export function positiveJob(entry,detail,observedAt){return{
 source:'swym',company:'Swym',jobId:entry.model.id,requisitionId:entry.model.id,title:entry.model.title,
 sourceUrl:entry.url,link:entry.url,applyUrl:entry.url,country:'India',city:null,location:'Remote, India',remoteStatus:'Remote',employmentType:'Full-time',
 postingDate:detail.model.datePosted,closingDate:null,experienceRequired:null,minimumQualification:null,preferredQualification:null,requiredSkills:[],salary:null,department:null,legalEmployer:null,
 jobDescription:detail.description,description:detail.description,sourceNativeCriteria:{description:detail.descriptionHTML},sourceNativeModel:detail.model,sourceDiscoveryModel:entry.model,
 originalNativeJob:entry.model,originalNativeRemoteConfig:entry.remoteConfig,originalNativeJobPosting:detail.model,
 sourceDetailComplete:true,sourceScopeComplete:false,sourceListingComplete:false,inventoryCleanupAllowed:false,backendApplicationActivationVerified:false,
 scrapedAt:observedAt,companyCareerPage:HOME+'careers',companyDomain:'getswym.com',atsPlatform:'wellfound-public-board-and-jobposting',
}}
