import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {decodeHTML} from 'entities'
import {readNativeDocument,activeRecruitmentNavigationDeclarations} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeCountryName,nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import fs from 'node:fs'

export const profile=JSON.parse(fs.readFileSync(new URL('./profile20261111.json',import.meta.url)))
const currentProfile=JSON.parse(fs.readFileSync(new URL('./reviewedCurrentShell20261114.json',import.meta.url)))
const current20261125Profile=JSON.parse(fs.readFileSync(new URL('./reviewedCurrentShell20261125.json',import.meta.url)))
export const need=(ok,message)=>{if(!ok)throw Object.assign(Error('[lennoxinternational] '+message),{abortRetries:true,failureKind:'native_contract_unverified'})}
const norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const sha=value=>createHash('sha256').update(value).digest('hex')
const ignored=new Set(['blockquote','q','pre','code','template','style','textarea','noscript'])
export function activeDocument(html){
 const original=readNativeDocument(html),root=original.nodes(n=>n.tag==='root')[0]
 const nodes=(predicate,subtree=root)=>{const found=[];const visit=n=>{if(n.inert||ignored.has(n.tag))return;if(predicate(n))found.push(n);for(const c of n.children)if(typeof c!=='string')visit(c)};visit(subtree);return found}
 const text=n=>{const visit=n=>typeof n==='string'?decodeHTML(n):n.inert||ignored.has(n.tag)||['script','title'].includes(n.tag)?'':n.children.map(visit).join(' ');return norm(visit(n))}
 return{...original,root,nodes,text}
}
const one=(values,label)=>{need(values.length===1,'unique active '+label+' required');return values[0]}
const cls=(n,name)=>(n.attrs.class||'').split(/\s+/).includes(name)
const canonical=(doc,expected)=>need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel?.toLowerCase()==='canonical'),'canonical').attrs.href===expected,'native canonical URL conflict')
const noBase=doc=>need(!doc.nodes(n=>n.tag==='base').length,'native base URL not reviewed')
const versionedAsset=/^https:\/\/cdn02\.icims\.com\/a\/images\.icims\.com\/content\/(platform_\d+\.\d+\.\d+\.\d{6}-[a-f0-9]+-\d+-pg-\d+)(\/script\/[a-zA-Z/]+\.js)$/
const matchingReviewedDeployment=signatures=>{
 // iCIMS republishes the same three programs under a new release directory.
 // Normalize only those exact program paths; every other script attribute,
 // inline program and handler must still match the reviewed deployment.
 // The collector verifies each original program's SHA-256 before reading
 // listings, and again at closing. A release URL never approves new code.
 const assets=[],releases=new Set()
 const normalized=signatures.map(signature=>{
  const match=signature.attributes.src?.match(versionedAsset)
  if(!match)return signature
  const expected=current20261125Profile.shellAssets.find(asset=>asset.url.match(versionedAsset)?.[2]===match[2])
  if(!expected)return signature
  assets.push({url:signature.attributes.src,sha256:expected.sha256});releases.add(match[1])
  return{...signature,attributes:{...signature.attributes,src:expected.url}}
 })
 if(assets.length!==3||releases.size!==1||!isDeepStrictEqual(normalized,current20261125Profile.shellScripts))return null
 return{...current20261125Profile,shellScripts:signatures,shellAssets:assets}
}
export function readCorporate(html,url){
 need(profile.corporateURLs.includes(url),'corporate URL not reviewed')
 const doc=activeDocument(html);noBase(doc)
 // Corporate pages have no canonical today; any newly supplied one must bind
 // the same corporate document, never the native board's publisher canonical.
 const canonicals=doc.nodes(n=>n.tag==='link'&&n.attrs.rel?.toLowerCase()==='canonical')
 need(canonicals.length===0||canonicals.length===1&&canonicals[0].attrs.href===url,'corporate canonical conflict')
 const title=doc.nodes(n=>n.tag==='title').map(n=>decodeHTML(n.raw||''))
 need(title.length===1&&/Lennox India/.test(title[0]),'corporate publisher title unavailable')
 const anchors=doc.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string'&&/icims\.com/.test(n.attrs.href))
 need(anchors.length>0&&anchors.every(n=>n.attrs.href===profile.shellURL)&&anchors.every(n=>/openings|careers/i.test(doc.text(n))),'current corporate native delegation conflict')
 const known=new Set([...profile.corporateURLs,profile.shellURL,'https://www.lennox.com/careers/'])
 const navigation=doc.nodes(n=>n.tag==='a'&&/jobs?|careers?|openings?|vacanc/i.test((n.attrs.href||'')+' '+doc.text(n)))
 for(const node of navigation)need(known.has(new URL(node.attrs.href,url).href),'additional corporate recruitment inventory handoff')
 need(activeRecruitmentNavigationDeclarations(html,url).every(item=>known.has(item.href)),'additional corporate recruitment navigation')
 const frames=[]
 const visit=node=>{if(typeof node==='string')return;if(node.activeFrame)frames.push(node);for(const child of node.children)visit(child)};visit(doc.root)
 need(frames.every(node=>node.tag==='iframe'&&node.attrs.id==='videoFrame'&&!Object.hasOwn(node.attrs,'src')&&!Object.hasOwn(node.attrs,'srcdoc')),'additional corporate inventory frame')
 return{url,title:title[0],declaredNativeURL:profile.shellURL,activeDeclarations:anchors.map(n=>({url:n.attrs.href,text:doc.text(n)}))}
}
export function readShell(html){
 const doc=activeDocument(html);canonical(doc,profile.shellCanonical)
 const assetBase=one(doc.nodes(n=>n.tag==='base'),'reviewed native shell asset base')
 need(Object.keys(assetBase.attrs).length===1&&assetBase.attrs.href===profile.shellAssetBaseHref,'native shell asset base conflict')
 // Hidden and quoted HTML does not establish visible publisher/role proof,
 // but executable scripts and event handlers still run there in a browser.
 // Template/noscript/raw-text content is a different, genuinely inert case.
 const executableNodes=predicate=>{const found=[],visit=n=>{if(['template','noscript'].includes(n.tag))return;if(predicate(n))found.push(n);for(const child of n.children)if(typeof child!=='string')visit(child)};visit(doc.root);return found}
 const scripts=executableNodes(n=>n.tag==='script'&&n.attrs.type!=='application/ld+json')
 const signatures=scripts.map(n=>({attributes:n.attrs,...(n.attrs.src?{}:{sha256:sha(n.raw??'')})}))
 const release=[profile,currentProfile,current20261125Profile].find(release=>isDeepStrictEqual(signatures,release.shellScripts))
  ??matchingReviewedDeployment(signatures)
 need(release,'reviewed native shell program set changed')
 const handlers=executableNodes(n=>Object.keys(n.attrs).some(k=>/^on/i.test(k))).map(n=>({tag:n.tag,handlers:Object.fromEntries(Object.entries(n.attrs).filter(([k])=>/^on/i.test(k)))}))
 need(isDeepStrictEqual(handlers,release.shellHandlers),'reviewed native shell handlers changed')
 need(!executableNodes(n=>n.tag==='iframe'||n.tag==='object'||n.tag==='embed'||n.tag==='meta'&&n.attrs['http-equiv']?.toLowerCase()==='refresh'||Object.values(n.attrs).some(v=>/^\s*(?:javascript|data):/i.test(v)&&v!=='javascript:void(0)')).length,'unreviewed native shell executable surface')
 const assignments=[]
 for(const script of scripts.filter(n=>!n.attrs.src)){
  const ast=parse(script.raw,{ecmaVersion:'latest'})
  const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression'&&n.left.object.name==='icimsFrame'&&!n.left.computed&&n.left.property.name==='src')assignments.push(n);for(const v of Object.values(n)){if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v)}};walk(ast)
 }
 need(assignments.length===1&&assignments[0].right.type==='Literal'&&assignments[0].right.value===profile.frameURL,'native active iframe AST literal conflict')
 return{requestedURL:profile.shellURL,publisherCanonical:profile.shellCanonical,declaredFrameURL:profile.frameURL,programSignatures:signatures,handlers,listingPageLimit:release===profile?1:2,reviewedShellAssets:release.shellAssets??[]}
}
const rolePattern=/^https:\/\/indiacareers-lennox\.icims\.com\/jobs\/(\d+)\/[^/?#]+\/job\?in_iframe=1$/
function headerFields(doc,node){
 const values={}
 for(const group of doc.nodes(n=>cls(n,'iCIMS_JobHeaderTag'),node)){
  const label=doc.text(one(doc.nodes(n=>n.tag==='dt',group),'native field label')),value=doc.text(one(doc.nodes(n=>n.tag==='dd',group),'native field value'))
  need(!Object.hasOwn(values,label)&&!!value,'duplicate or empty native header field');values[label]=value
 }
 const left=one(doc.nodes(n=>cls(n,'header')&&cls(n,'left'),node),'native location header')
 need(doc.nodes(n=>cls(n,'field-label')&&doc.text(n)==='Job Locations',left).length===1,'native workplace label missing')
 const spans=left.children.filter(n=>typeof n!=='string'&&n.tag==='span'&&!cls(n,'field-label')&&!n.inert)
 values['Job Locations']=doc.text(one(spans,'native workplace value'))
 return values
}
function readPublicIndiaScope(doc){
 const form=one(doc.nodes(n=>n.tag==='form'&&n.attrs.id==='searchForm'),'native search scope form')
 const action=new URL(form.attrs.action)
 need(action.origin==='https://globalcareers-lennox.icims.com'&&action.pathname==='/jobs/search'&&action.searchParams.get('in_iframe')==='1'&&[...action.searchParams.keys()].every(key=>['in_iframe','hashed'].includes(key)),'native search scope form changed')
 const inputs=doc.nodes(n=>n.tag==='input'&&n.attrs.name,form).map(n=>({name:n.attrs.name,value:n.attrs.value??''}))
 need(isDeepStrictEqual(inputs,[{name:'ss',value:'1'},{name:'in_iframe',value:'1'},{name:'searchKeyword',value:''},{name:'latitude',value:''},{name:'longitude',value:''}]),'native search filters or keyword changed')
 const selects=doc.nodes(n=>n.tag==='select',form)
 need(isDeepStrictEqual(selects.map(n=>n.attrs.name),['searchCategory','searchPositionType','searchLocation']),'native search scope facets changed')
 const fields=selects.map(select=>({name:select.attrs.name,options:doc.nodes(n=>n.tag==='option',select).map(n=>({value:n.attrs.value,label:doc.text(n),selected:Object.hasOwn(n.attrs,'selected')}))}))
 for(const field of fields.slice(0,2))need(isDeepStrictEqual(field.options.filter(option=>option.selected).map(({value,label})=>({value,label})),[{value:'',label:'(All)'}]),'native category or employment filter changed')
 const locations=fields[2].options
 need(locations.length>1&&new Set(locations.map(n=>n.value)).size===locations.length&&locations.every(n=>typeof n.value==='string'&&!!n.label),'native location facet unavailable')
 const indiaLocations=locations.filter(n=>/^India(?:-|$)/.test(n.label)||/^13228(?:-|$)/.test(n.value)).map(({value,label})=>({value,label}))
 need(isDeepStrictEqual(indiaLocations,[{value:'13228--Chennai',label:'India-Chennai'}]),'complete native India location facet changed')
 need(isDeepStrictEqual(locations.filter(n=>n.selected).map(({value,label})=>({value,label})),indiaLocations),'selected native India location facet changed')
 return{kind:'complete-declared-public-India-location-facet',indiaLocations,inputs,fields}
}
export function readListing(html,{requestedURL=profile.frameURL,pageNumber=1,maxPages=1}={}){
 need([1,2].includes(maxPages)&&Number.isSafeInteger(pageNumber)&&pageNumber>=1&&pageNumber<=maxPages,'bounded native page context changed')
 const context=maxPages===2?currentProfile.listingPages.find(page=>page.requestedURL===requestedURL&&page.pageNumber===pageNumber):null
 need(maxPages===1?requestedURL===profile.frameURL&&pageNumber===1:context,'native pagination endpoint or facet changed')
 const doc=activeDocument(html);noBase(doc)
 need(activeRecruitmentNavigationDeclarations(html,requestedURL).length===0,'additional native listing recruitment navigation')
 const frames=[]
 const visit=node=>{if(typeof node==='string')return;if(node.activeFrame)frames.push(node);for(const child of node.children)visit(child)};visit(doc.root)
 need(frames.length===0,'additional native listing inventory frame')
 const publicScope=readPublicIndiaScope(doc)
 const header=doc.text(one(doc.nodes(n=>cls(n,'iCIMS_SearchResultsHeader')),'native pagination header'))
 const pageMatch=/\bPage ([1-9]\d*) of ([1-9]\d*)\b/.exec(header)
 const declaredPageCount=Number(pageMatch?.[2])
 // The executable profile bounds acquisition; the publisher's current header
 // declares membership. The same reviewed program can shrink to one terminal
 // page without changing its employer, facet, or transport authority.
 need(pageMatch&&Number(pageMatch[1])===pageNumber&&declaredPageCount>=pageNumber&&declaredPageCount<=maxPages,'bounded native listing pagination changed')
 const reviewedPage=declaredPageCount===2?context:null
 canonical(doc,reviewedPage?.canonicalURL??profile.listingCanonical)
 if(reviewedPage){
  const declarations=doc.nodes(n=>n.tag==='a'&&n.attrs.href?.includes('/jobs/search?')).map(n=>({attributes:n.attrs,text:doc.text(n)}))
  need(isDeepStrictEqual(declarations,reviewedPage.paginationDeclarations),'native pagination count, selected page, endpoint or facet declaration changed')
  const owners=doc.nodes(n=>['iCIMS_Paginator_Bottom','iCIMS_Paging','iCIMS_PagingBatch'].some(value=>cls(n,value)))
  need(isDeepStrictEqual(owners.map(n=>({tag:n.tag,attributes:n.attrs})),reviewedPage.paginationOwners),'native pagination owner declarations changed')
  const owner=one(doc.nodes(n=>cls(n,'iCIMS_Paginator_Bottom')),'native pagination owner')
  need(isDeepStrictEqual(doc.nodes(n=>n.tag==='a',owner).map(n=>({attributes:n.attrs,text:doc.text(n)})),reviewedPage.paginationDeclarations),'native pagination owner anchor inventory changed')
  const links=doc.nodes(n=>n.tag==='link'&&/(?:^|\s)(?:next|prev)(?:\s|$)/i.test(n.attrs.rel||'')).map(n=>({tag:n.tag,attributes:n.attrs,text:doc.text(n)}))
  need(isDeepStrictEqual(links,reviewedPage.paginationLinks),'native pagination head continuation declarations changed')
 }else{
  const owners=doc.nodes(n=>['iCIMS_Paginator_Bottom','iCIMS_Paging','iCIMS_PagingBatch'].some(value=>cls(n,value)))
  need(isDeepStrictEqual(owners.map(n=>({tag:n.tag,attributes:n.attrs})),[currentProfile.listingPages[0].paginationOwners[0]])&&owners[0].children.every(n=>typeof n==='string'?!norm(decodeHTML(n)):n.inert),'single-page native pagination owner changed')
  need(!doc.nodes(n=>n.tag==='link'&&/(?:^|\s)(?:next|prev)(?:\s|$)/i.test(n.attrs.rel||'')).length,'single-page native pagination head continuation changed')
 }
 const cards=doc.nodes(n=>n.tag==='li'&&cls(n,'iCIMS_JobCardItem'))
 need(cards.length>0&&cards.length<=(maxPages===2?20:30)&&(pageNumber===declaredPageCount||cards.length===20),'bounded native listing cohort count changed')
 const rows=cards.map(card=>{
  const anchor=one(doc.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string'&&n.attrs.href.includes('/jobs/'),card),'own native role anchor'),match=rolePattern.exec(anchor.attrs.href)
  need(match,'native role URL/host/path conflict')
  const title=doc.text(one(doc.nodes(n=>n.tag==='h3',anchor),'native listing title')),fields=headerFields(doc,card)
  need(title&&anchor.attrs.title===match[1]+' - '+title&&fields['Requisition #'],'native listing title/ID binding conflict')
  return{nativeJobId:match[1],requestedURL:anchor.attrs.href,canonicalURL:anchor.attrs.href.split('?')[0],title,fields}
 })
 need(new Set(rows.map(r=>r.nativeJobId)).size===rows.length&&new Set(rows.map(r=>r.canonicalURL)).size===rows.length,'duplicate native listing identities')
 need(doc.nodes(n=>n.tag==='a'&&rolePattern.test(n.attrs.href||'')).length===rows.length,'native role links outside own listing cards')
 {
  const roleAnchors=new Set(cards.flatMap(card=>doc.nodes(n=>n.tag==='a'&&rolePattern.test(n.attrs.href||''),card)))
  const navigation=doc.nodes(n=>n.tag==='a'&&!roleAnchors.has(n)).map(n=>({tag:n.tag,attributes:n.attrs,text:doc.text(n)}))
  const expected=reviewedPage?.nonRoleNavigation??currentProfile.listingPages[0].nonRoleNavigation.filter(n=>(n.attributes.class||'').split(/\s+/).includes('iCIMS_Logo_Link'))
  need(isDeepStrictEqual(navigation,expected),'native pagination or navigation anchor inventory changed')
 }
 const nextURL=reviewedPage&&pageNumber<declaredPageCount?currentProfile.listingPages.find(page=>page.pageNumber===pageNumber+1)?.requestedURL:null
 need(pageNumber===declaredPageCount||typeof nextURL==='string','native pagination continuation missing')
 return{requestedURL,canonicalURL:reviewedPage?.canonicalURL??profile.listingCanonical,header,rows,observedNativeCount:rows.length,listingPageCount:1,pageNumber,declaredPageCount,nextURL,publicScope}
}

const boundaries=new Set(['address','article','aside','body','br','caption','dd','details','div','dl','dt','fieldset','figcaption','figure','footer','form','h1','h2','h3','h4','h5','h6','header','hr','li','main','nav','ol','p','section','summary','table','tbody','td','th','thead','tr','ul'])
function blocks(root,criteriaOnly=false){
 const found=[];let current='';const flush=()=>{const v=norm(decodeHTML(current));if(v)found.push(v);current=''}
 const visit=n=>{if(typeof n==='string'){current+=n+' ';return}if(n.inert||ignored.has(n.tag)||['script','title'].includes(n.tag)||criteriaOnly&&/^h[1-6]$/.test(n.tag)){flush();found.push(null);return}if(boundaries.has(n.tag))flush();for(const c of n.children)visit(c);if(boundaries.has(n.tag))flush();else current+=' '};visit(root);flush();return found
}
function substantiveCriteria(root){
 const lines=blocks(root,true),retained=[]
 const label=/^(?:(?:Minimum|Preferred|Required|Work)\s+)?(?:Experience|Education|Skills(?: and Abilities)?|Responsibilities|Qualifications|Requirements|Job Description|Job Purpose|Training|Education and Experience)\s*:?$/i
 const metadata=/^(?:(?:Job|Work|Role|Office|Primary)\s+)?(?:Locations?|Country|Workplace|Worksite|Title|Department|Division|Employer|Company|Organization|Requisition\s*#?)\s*(?::\s*(.*))?$/i
 for(let i=0;i<lines.length;i++){
  const line=lines[i];if(!line||label.test(line)||/^(?:test|jd|n\/a|tbd|placeholder|coming soon|apply now)[.!\s]*$/i.test(line))continue
  const field=metadata.exec(line)
  if(field){if(!field[1]?.trim()&&lines[i+1]){if(lines[i+1]===':')i++;if(lines[i+1]&&!metadata.test(lines[i+1]))i++}continue}
  retained.push(line)
 }
 return retained.join(' ')
}
function fieldValues(lines,pattern){
 const result=[]
 for(let i=0;i<lines.length;i++){if(!lines[i])continue;const match=pattern.exec(lines[i]);if(!match)continue;if(match[1]?.trim())result.push(match[1].trim());else{const next=lines[i+1]===':'?lines[i+2]:lines[i+1];if(next&&!/^[\p{L}][\p{L} /-]{0,60}\s*:/u.test(next))result.push(next)}}return result
}
const countryPatterns=(()=>{const names=new Set();for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){const name=nativeCountryName(String.fromCharCode(a,b));if(name&&name.length>2)names.add(name)}return[...names].map(name=>[name,new RegExp('(?<![\\p{L}\\p{N}])'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','iu')])})()
const countries=text=>countryPatterns.filter(([,pattern])=>pattern.test(text)).map(([name])=>name)
const countryConsistent=(value,country)=>!countries(value).some(name=>name!==country)&&!new RegExp('\\b(?:not|non)[-\\s]*'+country+'\\b','i').test(value)
function declarations(root,country){
 const lines=blocks(root),key=v=>norm(v).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase(),own=v=>['lennox','lennoxinternational'].includes(key(v))
 const employers=fieldValues(lines,/^(?:(?:Legal|Hiring)\s+)?(?:Employer|Organization Name|Company Name|Company|Organization)\s*(?::\s*(.*))?$/i)
 for(const line of lines.filter(Boolean)){
  for(const m of line.matchAll(/\b(?:you (?:will be|are) employed by|your employer (?:is|will be))\s+([^.!?]+)(?:[.!?]|$)/gi))employers.push(m[1])
  for(const m of line.matchAll(/(?:^|[.!?]\s+)([^.!?]+?)\s+is your employer\b/gi))employers.push(m[1])
  const role=/^(?:This|The) (?:role|position|job) (?:is|will be) (?:at|with|for)\s+([^.!?]+)[.!?]?$/i.exec(line)
  const employee=/^You (?:will be|are) working for\s+([^.!?]+)[.!?]?$/i.exec(line)
  if(role)employers.push(role[1]);if(employee)employers.push(employee[1])
 }
 need(employers.every(own),'own active criteria employer conflict')
 const segments=[''];for(const line of lines){if(line===null)segments.push('');else segments[segments.length-1]+=' '+line}
 need(!segments.some(v=>/\bLennox(?:\s+International)?(?![\p{L}\p{N}]).{0,60}(?:is not|isn['\u2019]t|will not be|won['\u2019]t be).{0,40}employer\b|\b(?:not|won['\u2019]t|aren['\u2019]t|isn['\u2019]t)\s+(?:be\s+)?(?:employed by|(?:an?\s+)?employee of)\s+Lennox(?:\s+International)?(?![\p{L}\p{N}])/iu.test(v)),'own active criteria employer denial')
 const workplaces=fieldValues(lines,/^(?:(?:Job|Work|Role|Office|Primary)\s+)?(?:Locations?|Country|Workplace|Worksite)\s*(?::\s*(.*))?$/i)
 const typedCountries=fieldValues(lines,/^(?:(?:Job|Work|Role)\s+)?Country\s*(?::\s*(.*))?$/i)
 for(const value of typedCountries){const name=nativeCountryName(value);need(name?name===country:!!countries(value).length&&countryConsistent(value,country),'own typed criteria country conflict or unknown')}
 for(const line of lines.filter(Boolean)){
  const m=/^(?:(?:This|The) (?:(?:successful|selected|appointed) )?(?:role|position|job|candidate|employee) (?:is|will be)|You (?:are|will be)) (?:based|located|working) (?:in|at)\s+(.+)$/i.exec(line)
  if(m)workplaces.push(m[1])
 }
 need(workplaces.every(value=>countryConsistent(value,country)),'own active criteria workplace country conflict')
}
const contentKey=value=>{const d=activeDocument(value);return d.text(d.root).replace(/\s/g,'')}
const supportedKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key))
export function readRole(html,row){
 const identity=rolePattern.exec(row.requestedURL)
 need(identity&&identity[1]===row.nativeJobId&&row.requestedURL.split('?')[0]===row.canonicalURL,'own row URL/native ID binding conflict')
 const doc=activeDocument(html);noBase(doc);canonical(doc,row.canonicalURL)
 const schemaNode=one(doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'),'inline own role schema');need(!schemaNode.attrs.src,'external own schema unavailable')
 let schema;try{schema=JSON.parse(schemaNode.raw)}catch{need(false,'own native schema malformed')}
 need(supportedKeys(schema,['@context','@type','title','description','datePosted','validThrough','hiringOrganization','jobLocation','employmentType','url','directApply','occupationalCategory'])&&schema['@type']==='JobPosting'&&schema['@context']==='http://schema.org','own native schema contract changed')
 need(schema.url===row.canonicalURL&&typeof schema.title==='string'&&norm(decodeHTML(schema.title))===row.title,'own schema URL/title/ID conflict')
 need(supportedKeys(schema.hiringOrganization,['@type','name','sameAs'])&&schema.hiringOrganization['@type']==='Organization'&&schema.hiringOrganization.name==='Lennox International'&&schema.hiringOrganization.sameAs==='www.lennoxinternational.com','own native publisher conflict')
 const content=one(doc.nodes(n=>cls(n,'iCIMS_JobContent')),'own native role content'),header=one(doc.nodes(n=>cls(n,'iCIMS_JobsTable'),content),'own native role header')
 declarations(content,countryFromSchema(schema))
 need(doc.text(one(doc.nodes(n=>n.tag==='h1',header),'own role title'))===row.title,'own visible title conflict')
 const fields=headerFields(doc,header);need(fields['Requisition #']===row.fields['Requisition #']&&fields['Job Locations']===row.fields['Job Locations'],'own native requisition/location conflict')
 need(Array.isArray(schema.jobLocation)&&schema.jobLocation.length>0,'own native explicit locations required')
 const addresses=schema.jobLocation.map(place=>{need(supportedKeys(place,['@type','address'])&&place['@type']==='Place'&&supportedKeys(place.address,['@type','addressCountry','addressLocality','addressRegion','streetAddress','postalCode','postOfficeBoxNumber'])&&place.address['@type']==='PostalAddress','own native address shape changed');return place.address})
 const countryNames=addresses.map(a=>nativeCountryName(a.addressCountry));need(countryNames.every(Boolean)&&new Set(countryNames).size===1,'own native country alternatives unresolved');const country=countryNames[0]
 // IN is an explicit native ISO prefix, not the Chennai query or a city guess.
 const visibleCountryPrefixes=[...fields['Job Locations'].matchAll(/(?:^|[,;|/]\s*)([A-Z]{2})-/g)].map(match=>nativeCountryName(match[1]))
 need(addresses.every(a=>typeof a.addressCountry==='string'&&/^[A-Z]{2}$/.test(a.addressCountry)&&fields['Job Locations'].startsWith(a.addressCountry+'-')&&countryConsistent(Object.values(a).filter(v=>typeof v==='string').join(' '),country))&&countryConsistent(fields['Job Locations'],country)&&visibleCountryPrefixes.every(name=>name===country),'own typed country/visible workplace conflict')
 const sections=[]
 for(let i=0;i<content.children.length;i++){
  const heading=content.children[i];if(typeof heading==='string'||heading.tag!=='h2'||!cls(heading,'iCIMS_InfoField_Job')||heading.inert)continue
  const label=doc.text(heading);need(['Company Profile','Job Description','Qualifications'].includes(label),'own native criteria heading changed')
  const next=content.children.slice(i+1).find(n=>typeof n!=='string');need(next&&cls(next,'iCIMS_InfoMsg_Job')&&doc.nodes(n=>n===next,content).length===1,'own visible criteria section missing')
  const text=doc.text(next)
  need(!!substantiveCriteria(next),'own native criteria placeholder or empty')
  sections.push({heading:label,text})
  declarations(next,country)
 }
 need(sections.filter(s=>s.heading==='Job Description').length===1&&sections.filter(s=>s.heading==='Qualifications').length===1&&sections.filter(s=>s.heading==='Company Profile').length<=1,'mandatory own role criteria sections missing')
 const allowedClasses=['iCIMS_JobsTable','iCIMS_InfoField_Job','iCIMS_InfoMsg_Job','iCIMS_JobOptions','iCIMS_SubHeader_Connect','iCIMS_InfoMsg_Connect','iCIMS_PageFooter','iCIMS_Logo']
 need(content.children.every(n=>typeof n==='string'?!norm(decodeHTML(n)):n.inert||ignored.has(n.tag)||allowedClasses.some(name=>cls(n,name))),'unsupported own role content outside reconciled sections')
 need(typeof schema.description==='string'&&contentKey(schema.description)===sections.map(s=>s.heading+s.text).join('').replace(/\s/g,''),'own schema/visible full criteria conflict')
 const schemaDoc=readNativeDocument(schema.description);declarations(schemaDoc.nodes(n=>n.tag==='root')[0],country)
 const date=nativeDate(schema.datePosted,{required:true}),validThrough=nativeDate(schema.validThrough,{required:true})
 need(typeof schema.employmentType==='string'&&schema.employmentType.trim()&&typeof schema.directApply==='boolean','own employment/application metadata changed')
 return{jobId:row.nativeJobId,source:'lennoxinternational',company:'Lennox International',title:row.title,requisitionId:fields['Requisition #'],location:fields['Job Locations'],country,
  jobDescription:schema.description,sourceUrl:row.canonicalURL,applyUrl:row.canonicalURL,postingDate:date.iso,sourcePublicationPrecision:date.precision,
  nativeLegalEmployer:null,legalEmployer:null,sourceNativeSchema:schema,sourceNativeSchemaJSON:schemaNode.raw,sourceNativeFields:fields,sourceNativeSections:sections,sourceNativeValidThrough:validThrough,
  sourceNativeRequestedURL:row.requestedURL,sourceNativeCanonicalURL:row.canonicalURL,sourceNativeHiringOrganization:schema.hiringOrganization,
  sourceEmployerBinding:{kind:'own-native-JobPosting-publisher',name:schema.hiringOrganization.name,legalEntityVerified:false},
  sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,fullSourceDetailQualified:true}
}
function countryFromSchema(schema){const places=schema.jobLocation;return Array.isArray(places)&&places.length?nativeCountryName(places[0]?.address?.addressCountry):null}
