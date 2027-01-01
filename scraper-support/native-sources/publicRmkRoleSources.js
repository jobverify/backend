import {createHash} from 'node:crypto';
import {createPublicPageReader} from './publicNativeGetSources/safeTransport.js';
import {document,norm} from '../shared/rmkNativePairHtml.js';
import {verifyRmkCompanyToken} from '../shared/successFactorsRmk.js';
import {parseNativeTilePage} from '../shared/successFactorsNativeTiles.js';
import {attachInventoryEvidence} from '../utils/inventoryEvidence.js';

const requireNative=(ok,message)=>{if(!ok)throw Error('Public native RMK: '+message)};
const unique=values=>[...new Set(values)],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sha=value=>createHash('sha256').update(value).digest('hex');
const names=new Intl.DisplayNames(['en'],{type:'region'}),countries=new Map();
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){const code=String.fromCharCode(a,b),name=names.of(code);if(name!==code&&!['ZZ','EU','UN','XA','XB','QO'].includes(code)){countries.set(code.toLowerCase(),code);countries.set(name.toLowerCase(),code)}}
const countryCode=value=>countries.get(String(value||'').toLowerCase())??null;
const one=(values,label)=>{requireNative(values.length===1,'expected one '+label);return values[0]};

// Callback settlement is bounded by the active source signal; caller work remains detached.
function awaitCallback(callback,signal){return new Promise((resolve,reject)=>{let done=false;const finish=(settle,value)=>{if(done)return;done=true;signal.removeEventListener('abort',abort);settle(value)},abort=()=>finish(reject,signal.reason);signal.addEventListener('abort',abort,{once:true});if(signal.aborted){abort();return}Promise.resolve().then(callback).then(value=>finish(resolve,value),error=>finish(reject,error))})}
function correlateWorksites(addresses,labels,profile={}){
 const equivalent=(a,b)=>norm(a).toLowerCase()===norm(b).toLowerCase();
 const typed=addresses.map((raw,index)=>{
  const street=raw.streetAddress?literalLocation(raw.streetAddress):{},nativeCity=raw.addressLocality??street.city??null,city=matchingLocality(nativeCity,raw.addressRegion??street.state,profile),representationConflicts=[];
  const compare=(field,typedValue,streetValue,ok)=>{if(typedValue&&streetValue&&!ok)representationConflicts.push({field,typed:typedValue,street:streetValue,addressIndex:index,representation:'typed-versus-street'})};
  compare('addressLocality',raw.addressLocality,street.city,equivalent(matchingLocality(raw.addressLocality,raw.addressRegion,profile),street.city));
  const classicRepeatedRegion=profile.localityIncludesRegion&&raw.addressRegion&&raw.addressLocality&&matchingLocality(raw.addressLocality,raw.addressRegion,profile)!==raw.addressLocality&&equivalent(street.state,[raw.addressRegion,raw.addressRegion].join(', '));
  compare('addressRegion',raw.addressRegion,street.state,equivalent(raw.addressRegion,street.state)||classicRepeatedRegion);
  compare('postalCode',raw.postalCode,street.postalCode,equivalent(raw.postalCode,street.postalCode));
  compare('addressCountry',raw.addressCountry,street.countryLiteral,Boolean(countryCode(raw.addressCountry)&&countryCode(raw.addressCountry)===street.countryCode)||equivalent(raw.addressCountry,street.countryLiteral));
  return {index,raw,nativeCity,city,state:raw.addressRegion??street.state??null,countryCode:raw.addressCountry?countryCode(raw.addressCountry):street.countryCode??null,countryLiteral:raw.addressCountry??street.countryLiteral??null,postalCode:raw.postalCode??street.postalCode??null,representationConflicts};
 }),visible=labels.map(label=>classicDisplayLocation(label,typed,profile)),count=typed.length;
 let work=0;const bounded=()=>requireNative(++work<=500000,'native worksite matching complexity bound');
 const base=visible.map(v=>typed.filter(a=>{bounded();return a.city===v.city&&a.countryCode===v.countryCode&&(a.countryCode||String(a.countryLiteral||'').toLowerCase()===String(v.countryLiteral||'').toLowerCase())&&(!a.postalCode||!v.postalCode||a.postalCode===v.postalCode)}).map(a=>a.index));
 const preferred=base.map((choices,i)=>{const exact=choices.filter(j=>visible[i].state&&typed[j].state===visible[i].state);if(exact.length)return exact;const missing=choices.filter(j=>!visible[i].state||!typed[j].state);return missing.length?missing:choices});
 const solve=graph=>{const greedy=[],used=new Set();for(const choices of graph){const j=choices.find(j=>!used.has(j));if(j===undefined)break;greedy.push(j);used.add(j)}if(greedy.length===count)return greedy;const owners=Array(count).fill(-1),result=Array(count).fill(-1);const assign=(i,seen)=>{for(const j of graph[i]){bounded();if(seen.has(j))continue;seen.add(j);if(owners[j]<0||assign(owners[j],seen)){owners[j]=i;result[i]=j;return true}}return false};for(let i=0;i<count;i++)if(!assign(i,new Set()))return null;return result};
 let graph=preferred,matching=solve(graph);if(!matching){graph=base;matching=solve(graph)}let conflict=!matching||typed.some(a=>a.representationConflicts.length);
 if(matching){
  // An alternating cycle can change the association. Equivalent duplicate slots are safe.
  const owner=Array(count);matching.forEach((j,i)=>owner[j]=i);const edges=graph.map(choices=>choices.map(j=>owner[j])),reach=edges.map((_,start)=>{const seen=new Set(),todo=[start];while(todo.length){const at=todo.pop();for(const next of edges[at]){bounded();if(!seen.has(next)){seen.add(next);todo.push(next)}}}return seen}),signature=a=>JSON.stringify([a.city,a.state,a.countryCode,a.postalCode]);
  for(let i=0;i<count;i++)for(const j of graph[i]){const other=owner[j];requireNative(!(reach[i].has(other)&&reach[other].has(i)&&signature(typed[matching[i]])!==signature(typed[j])),'ambiguous native worksite address assignment')}
 }else{const remaining=[...typed];matching=visible.map(v=>{let at=remaining.findIndex(a=>a.city===v.city&&(!a.postalCode||!v.postalCode||a.postalCode===v.postalCode));if(at<0)at=0;return remaining.splice(at,1)[0].index})}
 const disagreements=typed.flatMap(a=>a.representationConflicts),worksites=visible.map((v,i)=>{const a=typed[matching[i]],differentState=a.state&&v.state&&a.state!==v.state;if(a.city!==v.city||a.countryCode!==v.countryCode||a.postalCode&&v.postalCode&&a.postalCode!==v.postalCode)conflict=true;if(differentState)disagreements.push({field:'addressRegion',typed:a.state,visible:v.state,addressIndex:a.index});return {label:labels[i],addressIndex:a.index,city:!a.representationConflicts.some(x=>x.field==='addressLocality')&&a.city===v.city?a.nativeCity??v.city:null,state:differentState||a.representationConflicts.some(x=>x.field==='addressRegion')?null:v.state??a.state,countryCode:!a.representationConflicts.some(x=>x.field==='addressCountry')&&a.countryCode===v.countryCode?a.countryCode:null,postalCode:a.representationConflicts.some(x=>x.field==='postalCode')?null:v.postalCode??a.postalCode,...(v.nativeDisplayForm?{nativeDisplayForm:v.nativeDisplayForm}:{})}});
 return {worksites,disagreements,locationConflict:conflict};
}

function matchingLocality(value,region,profile){
 if(!profile.localityIncludesRegion||!value||!region)return value;
 const comma=value.lastIndexOf(',');return comma>=0&&norm(value.slice(comma+1))===norm(region)?norm(value.slice(0,comma)):value;
}
function classicDisplayLocation(label,typed,profile){
 const visible=literalLocation(label);if(!profile.classicPresentation)return visible;
 const candidates=[];
 for(const address of typed){
  const raw=address.raw;if(!raw.addressRegion||!raw.addressCountry)continue;
  const suffix=[raw.addressRegion,raw.addressCountry,...(raw.postalCode?[raw.postalCode]:[])];
  if(raw.addressLocality&&norm([raw.addressLocality,...suffix].join(', '))===label)candidates.push({address,form:'locality-region-country'});
  if(norm(suffix.join(', '))===label)candidates.push({address,form:'region-country'});
 }
 const identities=unique(candidates.map(({address:a})=>JSON.stringify([a.nativeCity,a.state,a.countryCode,a.countryLiteral,a.postalCode])));
 if(identities.length!==1)return visible;
 const {address:a,form}=candidates[0];return {...visible,city:a.city,state:a.state,countryCode:a.countryCode,countryLiteral:a.countryLiteral,postalCode:a.postalCode,nativeDisplayForm:form};
}
function checkTableHeaders(doc,profile){
 if(!profile.tableHeaders)return;
 const table=one(doc.nodes(n=>n.tag==='table'&&n.attrs.id==='searchresults'),'native result table'),headers=doc.nodes(n=>n.tag==='th',table);
 requireNative(headers.length===Object.keys(profile.tableHeaders).length,'unsupported native result-table column');
 const seen=new Set();for(const header of headers){const id=header.attrs.id;requireNative(id&&!seen.has(id)&&Object.hasOwn(profile.tableHeaders,id)&&doc.text(header)===profile.tableHeaders[id],'changed/unknown native result-table column label');seen.add(id)}
}
function tableRowFields(doc,node,profile){
 if(!profile.tableHeaders)return null;
 const cells=doc.nodes(n=>n.tag==='td',node),seen=new Set(),headers=Object.keys(profile.tableHeaders),last=cells.at(-1);
 const spacer=last&&!last.attrs.headers&&Object.keys(last.attrs).length===1&&last.attrs.class==='hidden-phone'&&last.children.every(child=>typeof child==='string'&&!child.trim());
 const dataCells=spacer?cells.slice(0,-1):cells;requireNative(dataCells.length===headers.length,'native row column count changed');
 const fields=dataCells.map(cell=>{const id=cell.attrs.headers;requireNative(id&&!seen.has(id)&&Object.hasOwn(profile.tableHeaders,id),'unsupported/missing native row column');seen.add(id);return {header:id,label:profile.tableHeaders[id],text:doc.text(cell),html:doc.outer(cell)}});
 if(spacer)fields.push({header:null,label:null,text:'',html:doc.outer(last),presentationOnly:true});
 return fields;
}
function readCriteriaSections(doc,descriptions,html,labels){
 if(!labels)return null;
 const accepted=new Set(labels.map(v=>v.toLowerCase())),sections=[],meaningful=node=>{
  if(typeof node==='string')return norm(node);if(node.inactive||['script','style','template'].includes(node.tag))return '';
  if(/^h[1-6]$/.test(node.tag)&&accepted.has(doc.text(node).toLowerCase()))return '';
  return node.children.map(meaningful).join(' ').replace(/\s+/g,' ').trim();
 };
 descriptions.forEach((description,descriptionIndex)=>{
  const heads=doc.nodes(n=>/^h[12]$/.test(n.tag),description);
  heads.forEach((heading,index)=>{const label=doc.text(heading);if(!accepted.has(label.toLowerCase()))return;const end=heads[index+1]?.start??description.closeStart;requireNative(Number.isInteger(heading.end)&&Number.isInteger(end),'native criteria section boundary unavailable');const fragment=html.slice(heading.end,end),sectionDoc=document(fragment);sections.push({heading:label,descriptionIndex,html:fragment,text:sectionDoc.text(sectionDoc.root)})});
 });
 const values=label=>sections.filter(v=>v.heading.toLowerCase()===label.toLowerCase()&&v.text).map(v=>v.text);
 return {sections,meaningful:descriptions.some(n=>meaningful(n).length>0),education:values('Education').join('\n\n')||null,experience:values('Work Experience').join('\n\n')||null,competencies:sections.filter(v=>v.heading.toLowerCase()==='competencies')};
}

function roleURL(value,profile){const u=new URL(value,profile.origin);requireNative(u.origin===profile.origin&&!u.username&&!u.password&&!u.search&&!u.hash&&new RegExp('^'+profile.rolePath+'[^/]+/\\d+/$').test(u.pathname),'unexpected native public role URL');return u.href}
function listingURL(value,profile){
 const u=new URL(value);requireNative(u.origin===profile.origin&&!u.username&&!u.password&&!u.hash,'unexpected native listing origin');
 if(profile.kind==='tiles'){requireNative(u.href===profile.searchURL||u.href.startsWith(profile.apiPrefix)&&/^[0-9]+$/.test(u.href.slice(profile.apiPrefix.length))&&Number(u.href.slice(profile.apiPrefix.length))%25===0,'changed native listing scope');return u}
 const selected=new URL(profile.searchURL);requireNative(u.pathname===selected.pathname,'changed native table search path');
 for(const key of new Set(u.searchParams.keys()))requireNative(u.searchParams.getAll(key).length===1,'duplicate native pagination/query parameter');
 if(profile.tableQuery){
  const initial=u.href===profile.searchURL,expected=new Map(Object.entries(initial?profile.tableQuery.initial:profile.tableQuery.continuation)),optional=initial?{}:profile.tableQuery.optionalSort||{};
  for(const [key,val]of expected)requireNative(u.searchParams.getAll(key).length===1&&u.searchParams.get(key)===val,'missing/changed selected native query parameter');
  for(const [key,val]of u.searchParams){if(expected.has(key))continue;if(key==='startrow'){requireNative(!initial&&/^(?:0|[1-9][0-9]*)$/.test(val)&&Number.isSafeInteger(Number(val)),'invalid native pagination offset')}else requireNative(Object.hasOwn(optional,key)&&optional[key].includes(val),'changed native table query/facet/locale scope')}
  if(!initial)requireNative(u.searchParams.has('startrow'),'native continuation offset missing');
 }else{
  const expected=new Map(selected.searchParams);requireNative([...selected.searchParams.keys()].length===expected.size,'duplicate selected search scope parameter');
  for(const key of new Set(u.searchParams.keys())){const values=u.searchParams.getAll(key);if(key==='startrow')requireNative(/^(?:0|[1-9][0-9]*)$/.test(values[0])&&Number.isSafeInteger(Number(values[0]))&&Number(values[0])%25===0,'invalid native pagination offset');else requireNative(expected.has(key)&&values[0]===expected.get(key),'changed native table query/facet/locale scope')}
  for(const [key,val]of expected)requireNative(u.searchParams.getAll(key).length===1&&u.searchParams.get(key)===val,'missing/changed selected native query parameter');
 }
 return u;
}
function literalLocation(value){
 const parts=norm(value).split(',').map(v=>v.trim());let at=parts.length-1,postalCode=null;
 if(at>0&&/\d/.test(parts[at])&&(/^[A-Z]{2}$/.test(parts[at-1])||countryCode(parts[at-1]))){postalCode=parts[at--]}
 const countryLiteral=parts[at],code=countryCode(countryLiteral),city=at>0?parts[0]:null,state=at>1?parts.slice(1,at).join(', '):null;
 return {city,state,countryCode:code,countryLiteral,postalCode};
}
function fieldValues(doc,node,name){return unique(doc.nodes(n=>(n.attrs.id||'').endsWith('-section-'+name+'-value'),node).map(n=>doc.text(n)))}
function tile(doc,node,offset,index,profile){
 const sourceUrl=roleURL(node.attrs['data-url'],profile),jobId=new URL(sourceUrl).pathname.split('/').at(-2);requireNative(node.attrs['data-row-index']===String(offset+index+1),'native tile order changed');
 const links=doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'jobTitle-link'),node),title=doc.text(one(links.slice(0,1),'native title link'));requireNative(title&&links.every(n=>roleURL(n.attrs.href,profile)===sourceUrl&&doc.text(n)===title),'native responsive title/public ID conflict');
 const value=name=>{const values=fieldValues(doc,node,name);requireNative(values.length<=1,'conflicting responsive native listing '+name);return values[0]??null},location=one(fieldValues(doc,node,'location'),'native listing location'),nativeJobID=value(profile.jobIDField);requireNative(/^\d+$/.test(nativeJobID||''),'native labelled Job ID missing');
 const labels=doc.nodes(n=>(n.attrs.id||'').endsWith('-section-'+profile.jobIDField+'-label'),node).map(n=>doc.text(n));requireNative(labels.length&&labels.every(v=>v.replace(/:$/,'')==='Job ID'),'native listing identifier label changed');
 return {jobId,requisitionId:null,title,sourceUrl,nativeJobID,nativeLocations:[location],nativeLocationLabels:[location],expectedLocationCount:1,nativeEmployer:null,nativeDepartment:value(profile.departmentField),nativeBusiness:value(profile.businessField),nativeListingDateLabel:value('date'),sourceNativeListingHTML:doc.outer(node)};
}
export function publishedRmkRostersMatch(opening,closing,profile){
 if(profile.kind!=='tiles')return same(opening,closing);
 // The tile client embeds a row position in its markup. Both scans already
 // check those positions and unique IDs before comparing the published facts.
 const byPostingId=rows=>rows.map(({sourceNativeListingHTML,...posting})=>posting)
  .sort((left,right)=>left.jobId.localeCompare(right.jobId));
 return same(byPostingId(opening),byPostingId(closing));
}
export function readNativeListing(html,url,priorModel,profile){
 if(profile.kind==='tiles'){const p=parseNativeTilePage(html,url,priorModel,{validateURL:value=>listingURL(value,profile),nativeConfig:profile,apiPrefix:profile.apiPrefix,initialPath:new URL(profile.searchURL).pathname,expectedSearchQuery:profile.tileQuery,parseTile:(d,n,o,i)=>tile(d,n,o,i,profile)});requireNative(!p.errors.length,'malformed native tile: '+p.errors.map(e=>e.message).join('; '));return {...p,rows:p.records}}
 listingURL(url,profile);verifyRmkCompanyToken(html,profile);const doc=document(html);requireNative(!doc.nodes(n=>n.tag==='base').length,'unexpected native base URL');checkTableHeaders(doc,profile);
 const ranges=doc.nodes(n=>doc.hasClass(n,'paginationLabel')).map(n=>doc.text(n).match(/^Results\s+(\d+)\s*[\u2013\u2014-]\s*(\d+)\s+of\s+(\d+)$/));requireNative(ranges.length&&ranges.every(Boolean),'native table total/range missing');const [start,end,total]=ranges[0].slice(1).map(Number);const requestedOffset=Number(new URL(url).searchParams.get('startrow')||0);requireNative(total===0?requestedOffset===0:start===requestedOffset+1,'native pagination offset/range conflict');requireNative(ranges.every(v=>same(v.slice(1).map(Number),[start,end,total]))&&total<=10000&&(total===0?start===0&&end===0:start>=1&&end>=start&&end<=total),'native table range changed');
 if(profile.rangePagination){requireNative(priorModel?priorModel.total===total&&priorModel.end===requestedOffset:requestedOffset===0,'native pagination sequence/range conflict')}
 const rows=doc.nodes(n=>n.tag==='tr'&&doc.hasClass(n,'data-row')).map(node=>{const links=doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'jobTitle-link'),node);requireNative(links.length>0,'native table role link missing');const sourceUrl=roleURL(links[0].attrs.href,profile),title=doc.text(links[0]);requireNative(title&&links.every(n=>roleURL(n.attrs.href,profile)===sourceUrl&&doc.text(n)===title),'responsive table title/identity conflict');const field=name=>{const column={jobFacility:'colFacility',jobDepartment:'colDepartment',jobLocation:'colLocation'}[name],cells=doc.nodes(n=>n.tag==='td'&&doc.hasClass(n,column),node),values=unique(cells.flatMap(cell=>doc.nodes(n=>doc.hasClass(n,name),cell)).map(n=>doc.text(n)));requireNative(cells.length<=1&&values.length<=1,'conflicting native table column '+name);return values[0]??null},label=field('jobLocation');requireNative(label,'native table location missing');const more=/\s*\+(\d+)\s+more(?:\u2026|\.\.\.)?\s*$/i.exec(label),location=norm(label.replace(/\s*\+\d+\s+more(?:\u2026|\.\.\.)?\s*$/i,''));return {jobId:new URL(sourceUrl).pathname.split('/').at(-2),requisitionId:null,title,sourceUrl,nativeJobID:null,nativeLocations:[location],nativeLocationLabels:[label],expectedLocationCount:1+Number(more?.[1]||0),nativeEmployer:profile.facilityRole==='organization'?null:field('jobFacility'),nativeDepartment:field('jobDepartment'),nativeBusiness:null,sourceNativeListingHTML:doc.outer(node),...(profile.facilityRole==='organization'?{nativeOrganization:field('jobFacility')}:{}),...(profile.tableHeaders?{sourceNativeTableFields:tableRowFields(doc,node,profile)}:{})}});
 requireNative(rows.length===(total===0?0:end-start+1)&&new Set(rows.map(r=>r.jobId)).size===rows.length,'native table count/identity conflict');const next=doc.nodes(n=>n.tag==='a'&&n.attrs.href).map(n=>{try{return new URL(n.attrs.href,url)}catch{return null}}).find(u=>u&&Number(u.searchParams.get('startrow'))===end&&u.searchParams.has('startrow'));if(next)listingURL(next.href,profile);requireNative(end===total||next,'native table continuation missing');const pageNumber=profile.rangePagination?(priorModel?.pageNumber??0)+1:total===0?1:Math.floor((start-1)/25)+1;return {rows,reportedTotal:total,pageNumber,nextURL:end<total?next.href:null,model:profile.rangePagination?{total,end,pageNumber}:{total},errors:[]};
}
function nativeDate(value){
 if(value==null)return null;requireNative(typeof value==='string','invalid native date type');const utc=/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{2}) (\d{2}):(\d{2}):(\d{2}) UTC (\d{4})$/.exec(value),iso=/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value);requireNative(utc||iso,'unsupported native date format');const timestamp=Date.parse(value);requireNative(Number.isFinite(timestamp),'invalid native date');const d=new Date(timestamp);
 if(utc)requireNative(d.getUTCFullYear()===Number(utc[7])&&d.getUTCMonth()===['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(utc[2])&&d.getUTCDate()===Number(utc[3])&&d.getUTCHours()===Number(utc[4])&&d.getUTCMinutes()===Number(utc[5])&&d.getUTCSeconds()===Number(utc[6])&&['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()]===utc[1],'native calendar/time mismatch');else{const [year,month,day]=value.slice(0,10).split('-').map(Number),check=new Date(0);check.setUTCFullYear(year,month-1,day);requireNative(check.getUTCFullYear()===year&&check.getUTCMonth()===month-1&&check.getUTCDate()===day,'invalid native calendar')}
 return d.toISOString();
}
function validity(closing,observedAt){const closingDate=nativeDate(closing),now=Date.parse(observedAt);requireNative(Number.isFinite(now),'invalid observation clock');if(!closingDate)return {closingDate,expired:false,unresolved:false};const instant=Date.parse(closingDate);if(/^\d{4}-\d{2}-\d{2}$/.test(closing))return {closingDate,expired:now>instant+36*3600000,unresolved:now>=instant+10*3600000&&now<=instant+36*3600000};return {closingDate,expired:now>instant,unresolved:false}}
function ownProperties(doc,scope){return (name,at=scope)=>{const found=[];const visit=parent=>{for(const node of parent.children){if(typeof node==='string'||node.inactive)continue;if((node.attrs.itemprop||'').split(/\s+/).includes(name))found.push(node);if(!Object.hasOwn(node.attrs,'itemscope'))visit(node)}};visit(at);return found}}
function nativeLabelInventory(doc,scope,parents){
 const text=(node,skipMapped=false)=>{if(typeof node==='string')return norm(node);if(node.inactive||['script','style','template'].includes(node.tag)||doc.hasClass(node,'joblayouttoken-label')||skipMapped&&node.attrs['data-careersite-propertyid']&&node.attrs['data-careersite-propertyid']!=='description')return '';return node.children.map(child=>text(child,skipMapped)).join(' ').replace(/\s+/g,' ').trim()};
 return doc.nodes(n=>doc.hasClass(n,'joblayouttoken-label'),scope).map(label=>{const first=parents.get(label);let container=first;while(container&&container!==scope&&doc.nodes(n=>doc.hasClass(n,'joblayouttoken-label'),container).length===1&&!text(container))container=parents.get(container);if(!container||container===scope)container=first;return {label:doc.text(label),value:text(container)||null,html:doc.outer(container),mappedProperties:unique(doc.nodes(n=>n.attrs['data-careersite-propertyid']&&n.attrs['data-careersite-propertyid']!=='description',container).map(n=>n.attrs['data-careersite-propertyid'])),unmappedValue:text(container,true)||null}});
}
function directScopedNames(doc,scope,parents){return unique(doc.nodes(n=>n!==scope&&n.attrs.itemprop,scope).filter(n=>{let at=parents.get(n);while(at&&at!==scope){if(Object.hasOwn(at.attrs,'itemscope'))return false;at=parents.get(at)}return at===scope}).flatMap(n=>n.attrs.itemprop.split(/\s+/)))}
function languageNeutralCriteria(doc,descriptions){
 const headings=new Set(['job description','responsibilities','qualifications','requirements','skills','education','work experience','experience','competencies','job summary','position description','about the role','about this role','what you will do','who you are','what we offer']);
 const text=node=>{if(typeof node==='string')return norm(node);if(node.inactive||['script','style','template'].includes(node.tag)||headings.has(doc.text(node).replace(/:$/,'').toLowerCase()))return '';return node.children.map(text).join(' ').replace(/\s+/g,' ').trim()};
 return descriptions.some(node=>/[\p{L}\p{N}]/u.test(text(node)));
}
export function readNativePosting(html,listing,observedAt,profile){
 verifyRmkCompanyToken(html,profile);const doc=document(html);requireNative(!doc.nodes(n=>n.tag==='base').length,'unexpected native base URL');const scope=one(doc.nodes(n=>Object.hasOwn(n.attrs,'itemscope')&&/^https?:\/\/schema\.org\/JobPosting\/?$/.test(n.attrs.itemtype||'')),'native JobPosting'),prop=ownProperties(doc,scope),values=(name,at=scope)=>prop(name,at).map(n=>n.attrs.content??doc.text(n)),scalar=(name,at=scope)=>{const v=unique(values(name,at));requireNative(v.length<=1,'conflicting responsive native '+name);return v[0]??null};
 const title=scalar('title'),schemaEmployer=scalar('hiringOrganization');requireNative(title&&title===listing.title,'native title/listing conflict');
 const parents=new WeakMap();const index=parent=>{for(const n of parent.children)if(typeof n!=='string'){parents.set(n,parent);index(n)}};index(scope);
 const fieldNodes=doc.nodes(n=>n.attrs['data-careersite-propertyid'],scope),fields=fieldNodes.filter(n=>n.attrs['data-careersite-propertyid']!=='description').map(node=>{let at=parents.get(node),label=null;while(at&&at!==scope){const labels=doc.nodes(n=>doc.hasClass(n,'joblayouttoken-label'),at);if(labels.length===1){label=doc.text(labels[0]);break}at=parents.get(at)}return {property:node.attrs['data-careersite-propertyid'],value:doc.text(node),label,html:doc.outer(node)}});
 const labelledFields=nativeLabelInventory(doc,scope,parents);
 const field=name=>{if(!name)return null;const v=unique(fields.filter(f=>f.property===name).map(f=>f.value));requireNative(v.length<=1,'conflicting responsive native field '+name);return v[0]??null};
 const nativeJobID=field(profile.jobIDField);if(profile.identityPolicy==='public-url-and-application'){requireNative(profile.jobIDField===null&&nativeJobID===null,'unexpected classic native identifier policy')}else{requireNative(/^\d+$/.test(nativeJobID||''),'native labelled Job ID missing');const idFields=fields.filter(f=>f.property===profile.jobIDField);requireNative(idFields.length&&idFields.every(f=>f.label?.replace(/:$/,'')==='Job ID'),'native Job ID label missing/changed');requireNative(!listing.nativeJobID||nativeJobID===listing.nativeJobID,'native Job ID/listing identifier conflict')}
 const requisitions=unique(fields.filter(f=>String(f.label||'').replace(/:$/,'').toLowerCase()==='requisition id').map(f=>f.value));requireNative(requisitions.length<=1&&(!requisitions.length||requisitions[0]),'conflicting/missing labelled native requisition');const requisitionId=requisitions[0]??null;
 const employer=profile.employerField?field(profile.employerField):schemaEmployer;if(profile.employerField)requireNative(fields.filter(f=>f.property===profile.employerField).every(f=>f.label?.replace(/:$/,'')==='Company'),'native Company label missing');const employerQualified=employer===profile.nativeEmployer&&(!listing.nativeEmployer||listing.nativeEmployer===employer)&&profile.schemaEmployers.includes(schemaEmployer);requireNative(employerQualified,'native job-specific employer scope conflict');
 const descriptions=prop('description'),criteriaValues=descriptions.map(n=>doc.text(n));requireNative(unique(criteriaValues).length<=1,'conflicting responsive native descriptions/criteria');const criteria=criteriaValues[0]??null,descriptionHTMLs=descriptions.map(n=>doc.inner(n)),criteriaSections=readCriteriaSections(doc,descriptions,html,profile.criteriaSectionLabels);
 const addressNodes=prop('jobLocation').flatMap(n=>prop('address',n)),addresses=addressNodes.map(n=>Object.fromEntries(['addressLocality','addressRegion','addressCountry','postalCode','streetAddress'].map(name=>[name,scalar(name,n)])));requireNative(addresses.length>0,'native postal addresses missing');
 const locationNodes=fieldNodes.filter(n=>n.attrs['data-careersite-propertyid']==='location'),presentations=profile.classicPresentation?[doc.nodes(n=>doc.hasClass(n,'jobGeoLocation'),scope).map(n=>doc.text(n))]:locationNodes.map(n=>doc.nodes(k=>doc.hasClass(k,'jobGeoLocation'),n).map(n=>doc.text(n)));requireNative(presentations.length&&presentations.every(v=>v.length&&same(v,presentations[0])),'conflicting responsive native worksite presentations');const labels=presentations[0];requireNative(labels.length===addresses.length&&labels.length===listing.expectedLocationCount,'native worksite count/listing conflict');
 const {worksites,disagreements,locationConflict}=correlateWorksites(addresses,labels,profile);
 requireNative(listing.nativeLocations.length===1&&labels.includes(listing.nativeLocations[0]),'native primary listing/own location conflict');
 const codes=worksites.map(v=>v.countryCode),nativeCountryUnresolved=locationConflict||codes.length!==labels.length||codes.some(v=>!v),knownCodes=unique(codes.filter(Boolean)),commonCountry=!nativeCountryUnresolved&&knownCodes.length===1?names.of(knownCodes[0]):null,indiaWorksite=!locationConflict?worksites.find(v=>v.countryCode==='IN'):null,unresolved=!indiaWorksite&&nativeCountryUnresolved,selectedWorksite=indiaWorksite??(!nativeCountryUnresolved?worksites[0]:null),country=selectedWorksite?names.of(selectedWorksite.countryCode):null,selection=indiaWorksite&&(nativeCountryUnresolved||knownCodes.length>1)?'india-worksite':commonCountry?'common-country':selectedWorksite?'first-known-worksite':'unresolved',common=name=>selection==='india-worksite'?selectedWorksite[name]:worksites[0]?.[name]&&worksites.every(v=>v[name]===worksites[0][name])?worksites[0][name]:null;
 const projectedLabels=selection==='india-worksite'?[...worksites.filter(v=>v.countryCode==='IN'),...worksites.filter(v=>v.countryCode!=='IN')].map(v=>v.label):labels;
 const valueOf=node=>node.attrs.content??doc.text(node),scalarShape=node=>!Object.hasOwn(node.attrs,'itemscope')&&!doc.nodes(n=>n!==node&&Object.hasOwn(n.attrs,'itemscope'),node).length&&(node.tag!=='meta'||Object.hasOwn(node.attrs,'content'));
 const industryNodes=profile.readScalarIndustry?prop('industry'):[];
 const nativeIndustry=industryNodes.length&&industryNodes.every(scalarShape)?scalar('industry'):null;
 const knownStructured=['educationRequirements','qualifications','experienceRequirements','skills','baseSalary'],coreNames=['jobLocation','title','hiringOrganization','description','datePosted','validThrough','employmentType'],addressProperties=['addressLocality','addressRegion','addressCountry','postalCode','streetAddress'];
 if(nativeIndustry)coreNames.push('industry');
 const unsupportedCore=coreNames.filter(name=>prop(name).some(node=>name==='jobLocation'?!prop('address',node).length||prop('address',node).some(address=>addressProperties.some(key=>prop(key,address).some(n=>!scalarShape(n)))):name==='description'?Object.hasOwn(node.attrs,'itemscope'):!scalarShape(node)));
 const rootNames=unique(doc.nodes(n=>n!==scope&&n.attrs.itemprop,scope).filter(n=>{let at=parents.get(n);while(at&&at!==scope){if(Object.hasOwn(at.attrs,'itemscope'))return false;at=parents.get(at)}return at===scope}).flatMap(n=>n.attrs.itemprop.split(/\s+/))),structuredNames=unique([...knownStructured,...rootNames.filter(n=>!coreNames.includes(n)),...unsupportedCore]),structuredFields=structuredNames.flatMap(name=>prop(name).map(n=>({property:name,html:doc.outer(n),text:valueOf(n)}))),fieldIssues=[],education=prop('educationRequirements');let minimumQualification=null;
 for(const visible of labelledFields)if(!visible.mappedProperties.length||visible.unmappedValue){structuredFields.push({property:'careersite:unmapped-label',label:visible.label,html:visible.html,text:visible.value});fieldIssues.push('visible native '+visible.label+': unsupported/missing property representation')}
 for(const place of prop('jobLocation'))for(const [at,kind,known]of [[place,'Place',['address']],...prop('address',place).map(address=>[address,'PostalAddress',addressProperties])])for(const name of directScopedNames(doc,at,parents).filter(name=>!known.includes(name)))for(const node of prop(name,at)){structuredFields.push({property:kind+'.'+name,scope:kind,html:doc.outer(node),text:valueOf(node)});fieldIssues.push(kind+' '+name+': unsupported native location property')}
 if(education.length){const texts=unique(education.map(valueOf));if(texts.length===1&&texts[0]&&education.every(n=>!doc.nodes(k=>Object.hasOwn(k.attrs,'itemscope'),n).length))minimumQualification=texts[0];else fieldIssues.push('educationRequirements: unsupported native representation')}
 for(const name of structuredNames.filter(n=>n!=='educationRequirements'))if(prop(name).length)fieldIssues.push(name+': unsupported native representation');
 const careerRules=new Map([['title',null],['location',['location']],['date',['date','posting date']],[profile.jobIDField,['job id']],[profile.employerField,['company']],[profile.departmentField,['department']],[profile.businessField,['business']],[profile.employmentField,['working model','employment type']],[profile.remoteField,['remote working']],[profile.contractField,['contract type']]].filter(([key])=>key));if(profile.source==='cariad')careerRules.set('customfield2',['career level']);for(const [property,rule]of Object.entries(profile.extraCareerFields||{}))careerRules.set(property,rule.labels.map(v=>v.toLowerCase()));
 for(const f of fields){const label=String(f.label||'').replace(/:$/,'').toLowerCase(),requisition=label==='requisition id',known=careerRules.has(f.property)&&(!careerRules.get(f.property)||careerRules.get(f.property).includes(label));if(!known&&!requisition){structuredFields.push({property:'careersite:'+f.property,html:f.html,text:f.value,label:f.label});const issue='careersite '+f.property+': unsupported native field/label '+String(f.label||'');if(!fieldIssues.includes(issue))fieldIssues.push(issue)}}
 const extraNativeFields={};if(nativeIndustry)extraNativeFields.sourceNativeIndustry=nativeIndustry;
 for(const [property,rule]of Object.entries(profile.extraCareerFields||{})){const sourceFields=fields.filter(f=>f.property===property),qualified=sourceFields.every(f=>rule.labels.map(v=>v.toLowerCase()).includes(String(f.label||'').replace(/:$/,'').toLowerCase()));extraNativeFields[rule.output]=qualified?field(property):null}
 if(listing.nativeOrganization)requireNative(extraNativeFields.sourceNativeOrganization===listing.nativeOrganization,'native organization/listing conflict');
 const schemaEmploymentNodes=prop('employmentType'),careerEmploymentFields=profile.employmentField?fields.filter(f=>f.property===profile.employmentField):[],employmentDeclarations=[...schemaEmploymentNodes.map(n=>({source:'schema',value:scalarShape(n)?valueOf(n):null,html:doc.outer(n)})),...careerEmploymentFields.map(f=>({source:'careersite',value:f.value,label:f.label,html:f.html}))],employmentValues=unique(employmentDeclarations.filter(v=>v.value).map(v=>v.value)),employmentClass=value=>({'fulltime':'Full-time','parttime':'Part-time','contract':'Contract','intern':'Internship','internship':'Internship'}[value.toLowerCase().replace(/[ _-]/g,'')]??null),employmentKeys=unique(employmentValues.map(v=>employmentClass(v)??v.toLowerCase().replace(/[ _-]/g,''))),employmentConflict=employmentKeys.length>1;
 if(employmentConflict){fieldIssues.push('employmentType: conflicting native schema/working-model declarations');for(const n of schemaEmploymentNodes)if(!structuredFields.some(f=>f.property==='employmentType'&&f.html===doc.outer(n)))structuredFields.push({property:'employmentType',html:doc.outer(n),text:valueOf(n)})}
 const rawEmployment=careerEmploymentFields.find(f=>f.value)?.value??schemaEmploymentNodes.filter(scalarShape).map(valueOf).find(Boolean)??null,employmentType=employmentConflict||unsupportedCore.includes('employmentType')?null:rawEmployment?employmentClass(rawEmployment):null,remoteSetting=field(profile.remoteField),remoteStatus=remoteSetting?({'onsite':'On-site','on-site':'On-site','hybrid':'Hybrid','remote':'Remote'}[remoteSetting.toLowerCase()]??null):null;
 const applications=unique(doc.nodes(n=>n.tag==='a'&&n.attrs.href&&doc.hasClass(n,'dialogApplyBtn')).map(n=>new URL(n.attrs.href,listing.sourceUrl).href));requireNative(applications.length>0&&applications.every(value=>{const u=new URL(value);return u.origin===profile.origin&&u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&u.pathname==='/talentcommunity/apply/'+listing.jobId+'/'}),'native application/public identity conflict');
 const posted=scalar('datePosted'),closing=scalar('validThrough'),validThrough=validity(closing,observedAt);
 const closed=/(?:this (?:job|position|requisition) is no longer active|this job is no longer available|this position has been filled)/i.test(doc.text(scope));
 const authoredCriteria=criteria&&criteria.length>=180&&(/responsibilit|qualifications|requirements|experience|duties|skills|aufgaben|profil/i.test(criteria)
  ||profile.additionalRoleCriteria?.test(criteria));
 const fullCriteria=criteriaSections?criteriaSections.meaningful:profile.criteriaLanguageNeutral?languageNeutralCriteria(doc,descriptions):Boolean(authoredCriteria);
 const department=field(profile.departmentField),business=field(profile.businessField);
 requireNative(!listing.nativeDepartment||department===listing.nativeDepartment,'native department/listing conflict');
 requireNative(!listing.nativeBusiness||business===listing.nativeBusiness,'native business/listing conflict');
 const verifiedIdentity=!closed&&!locationConflict&&!fieldIssues.length;
 const verifiedPartial=profile.retainVerifiedPostingsWithoutCriteria===true&&verifiedIdentity&&!fullCriteria&&!nativeCountryUnresolved;
 const job={source:profile.source,company:profile.company,companyDomain:profile.companyDomain,companyCareerPage:profile.primaryURL,atsPlatform:'successfactors-public-native-get',jobId:listing.jobId,requisitionId,internalJobId:nativeJobID,title,sourceUrl:listing.sourceUrl,applyUrl:applications[0],link:applications[0],jobDescription:criteria,sourceDescription:criteria,sourceNativeDescriptionHTML:descriptionHTMLs[0]??null,sourceNativeDescriptionHTMLs:descriptionHTMLs,sourceNativePostingHTML:doc.outer(scope),sourceNativeOwnSHA256:sha(html),sourceNativeListing:structuredClone(listing),sourceNativeFields:fields,sourceNativeLabelledFields:labelledFields,sourceNativeEmployer:employer,sourceNativeSchemaEmployer:schemaEmployer,sourceNativeEmployerMismatch:employer!==schemaEmployer,sourceNativeEmployerFieldQualified:employerQualified,sourceNativeJobID:nativeJobID,sourceNativeAddresses:addresses,sourceNativeLocationLabels:labels,sourceNativeWorksites:worksites,sourceNativeAddressDisagreements:disagreements,sourceNativeLocationConflict:locationConflict,sourceNativeStructuredFields:structuredFields,sourceNativeFieldIssues:fieldIssues,sourceNativeEmploymentDeclarations:employmentDeclarations,sourceNativeCareerLevel:profile.source==='cariad'?field('customfield2'):null,sourceNativeVisiblePostingDate:field('date'),sourceNativeCommonCountry:commonCountry,sourceNativeCountryScopeUnresolved:nativeCountryUnresolved,sourceCountrySelection:selection,sourceIndiaWorksiteQualified:Boolean(indiaWorksite),sourceNativeBusiness:business,sourceNativeContractType:field(profile.contractField),sourceNativeRemoteSetting:remoteSetting,sourceRemoteStatusUnresolved:remoteStatus===null,sourceEmploymentType:rawEmployment,sourceEmploymentTypeUnresolved:employmentType===null,sourcePostingDate:posted,sourceClosingDate:closing,postingDate:nativeDate(posted),closingDate:validThrough.closingDate,country,city:common('city'),state:common('state'),location:projectedLabels.join(' / '),locations:[...projectedLabels],department,employmentType,...(employmentType==='Part-time'?{jobType:'Part-time'}:{}),remoteStatus,experienceRequired:criteriaSections?.experience??null,...(criteriaSections?{educationRequirements:criteriaSections.education,sourceNativeEducationRequirements:criteriaSections.education,sourceNativeExperienceRequirements:criteriaSections.experience,sourceExperienceRequired:criteriaSections.experience,experienceRequiredProvenance:'source',publicExperienceChecked:true,sourceNativeCriteriaSections:criteriaSections.sections,sourceNativeCompetencySections:criteriaSections.competencies}:{}),minimumQualification,preferredQualification:null,requiredSkills:[],salary:null,...extraNativeFields,...(profile.categoryField?{jobCategory:extraNativeFields.sourceNativeJobCategory??null}:{}),...(profile.identityPolicy==='public-url-and-application'?{sourceNativeCriteriaMissing:!fullCriteria}:{}),sourceCountryScopeUnresolved:unresolved,sourceNativeDetailQualified:fullCriteria&&verifiedIdentity,sourceNativeClosed:closed,sourceNativeValidityExpired:validThrough.expired,sourceNativeValidityUnresolved:validThrough.unresolved,sourceOwnModelStabilityQualified:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:observedAt};
 if(verifiedPartial)Object.assign(job,{sourceNativePartialDetailQualified:true,sourceDetailComplete:false,
  sourceDetailFailureKind:'missing-description',jobDescription:null,sourceDescription:null,preserveExistingSourceContent:true});
 return job;
}
const advertises=(html,from,to)=>{const d=document(html);return d.nodes(n=>n.tag==='a'&&n.attrs.href).some(n=>{try{return new URL(n.attrs.href,from).href===to}catch{return false}})};
export function nativeMetadata(profile){return {source:profile.source,companyName:profile.company,companyDomain:profile.companyDomain,companyCareerPage:profile.primaryURL,countryFilter:'India',atsPlatform:'successfactors-public-native-get',verifiedOn:null,verifiedAt:null,verifiedPublicJobCount:null,verifiedIndiaJobCount:null,verifiedInventoryStatus:'unverified',sourceScopeComplete:false,lifecycleCleanupAllowed:false,zeroResultPolicy:'coverage-gap',backfillMode:'discovery-only',boardIdentityVerified:false,bindingEvidence:null,verificationDisposition:'public-native-discovery-own-stability-and-employer-wide-scope-held'}}
export function createPublishedRmkScraper(profile,defaults={}){return {async run(provided={}){
 const options={...defaults,...provided};requireNative(!(options.fetchText||options.fetchJson)||options.fetchPage,'original HTTP fetchPage required; parsed-only injection refused');requireNative(options.maxJobs==null||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid maxJobs');const observedAt=typeof options.now==='function'?options.now():new Date().toISOString();requireNative(Number.isFinite(Date.parse(observedAt)),'invalid observation clock');const signal=AbortSignal.any([AbortSignal.timeout(profile.timeoutMS),...(options.signal?[options.signal]:[])]);signal.throwIfAborted();
 const reader=createPublicPageReader({...options,signal,requestLimit:profile.publicRequestLimit}),allowed=new Set([profile.primaryURL,profile.searchURL]),rawPages=[],issues=[];let assetURL=null,assetSHA256=null;
 const readPage=async(url,reservedRequests)=>{
  try{return await reader.read(url)}catch(error){
   signal.throwIfAborted();
   const transient=error?.name==='TimeoutError'||['ETIMEDOUT','ECONNRESET','EPIPE','UND_ERR_SOCKET'].includes(error?.code);
   if(profile.retryTransientPublicRead!==true||!transient||reader.remainingRequests<=reservedRequests)throw error;
   return reader.read(url);
  }
 };
 const get=async (value,validateRedirect,reservedRequests=0)=>{requireNative(allowed.has(value),'unpublished native URL requested');let url=value;for(let hop=0;hop<6;hop++){
  if(reservedRequests>0&&reader.remainingRequests<=reservedRequests)throw Object.assign(Error('Native source request budget reserved for closing inventory'),{code:'NATIVE_REQUEST_BUDGET_RESERVED'});
  const page=await readPage(url,reservedRequests);requireNative(page&&page.url===url&&Number.isInteger(page.status)&&typeof page.bodyBase64==='string'&&page.headers&&typeof page.headers==='object','original HTTP page unavailable');rawPages.push(structuredClone(page));if([301,302,303,307,308].includes(page.status)){requireNative(page.headers.location,'original redirect missing location');const next=new URL(page.headers.location,url);requireNative(next.origin===new URL(url).origin&&!next.username&&!next.password,'native redirect changed origin');if(validateRedirect)validateRedirect(next.href);url=next.href;allowed.add(url);continue}requireNative(page.status===200&&page.transportQualified!==false,'original HTTP status/security hold '+page.status);return Buffer.from(page.bodyBase64,'base64').toString('utf8')}throw Error('Public native RMK redirect hop bound')};
 const binding=async()=>{const html=await get(profile.primaryURL);if(new URL(profile.primaryURL).origin===profile.origin)verifyRmkCompanyToken(html,profile);const target=profile.publishedHandoffURL??profile.searchURL,published=advertises(html,profile.primaryURL,target);if(profile.publishedHandoffURL){requireNative(new URL(target).origin===profile.origin,'native published board origin changed');allowed.add(target);verifyRmkCompanyToken(await get(target),profile)}return published};
 const scan=async checkClient=>{const rows=[],ids=new Set();let next=profile.searchURL,model=null,pages=0,total=null;while(next){requireNative(++pages<=100,'native listing page bound');allowed.add(next);const html=await get(next,value=>listingURL(value,profile));if(profile.kind==='tiles'&&next===profile.searchURL&&checkClient){const d=document(html),scripts=d.nodes(n=>n.tag==='script'&&n.attrs.src&&/\/platform\/js\/j2w\/min\/j2w\.searchResults\.min\.js(?:\?|$)/.test(n.attrs.src));assetURL=new URL(one(scripts,'published native pagination client').attrs.src,next).href;requireNative(new URL(assetURL).origin===profile.origin,'published client changed origin');allowed.add(assetURL);assetSHA256=sha(await get(assetURL));requireNative(assetSHA256===profile.clientSHA256,'published GET pagination client changed')}
 const page=readNativeListing(html,next,model,profile);model=page.model;if(total===null)total=page.reportedTotal;requireNative(page.reportedTotal===total&&page.pageNumber===pages,'native total/page range changed');for(const row of page.rows){requireNative(!ids.has(row.jobId),'duplicate native public ID');ids.add(row.jobId);rows.push(row)}next=page.nextURL}requireNative(rows.length===total,'native rows/total do not reconcile');return {rows,reportedTotal:total,listingReadQualified:true,pagesFetched:pages}};
 const openingBinding=await binding(),opening=await scan(true),observations=[];
 // The closing phase repeats the observed listing and employer handoff reads,
 // without the opening pagination-client read. Reserve that actual workload
 // before collecting details, including inside a role's redirect chain.
 const closingRequestReserve=rawPages.length-(assetURL?1:0);
 requireNative(reader.remainingRequests>=closingRequestReserve,'source request budget cannot cover closing inventory');
 for(const listing of opening.rows){signal.throwIfAborted();
  if(reader.remainingRequests<=closingRequestReserve){issues.push({stage:'native-inventory',reason:'source request budget reserved for closing inventory'});break}
  allowed.add(listing.sourceUrl);let html=null;try{html=await get(listing.sourceUrl,undefined,closingRequestReserve);observations.push(readNativePosting(html,listing,observedAt,profile))}catch(error){signal.throwIfAborted();observations.push({source:profile.source,jobId:listing.jobId,requisitionId:null,title:listing.title,sourceUrl:listing.sourceUrl,sourceNativeListing:structuredClone(listing),sourceNativeOwnHTML:html,country:null,sourceCountryScopeUnresolved:true,sourceNativeDetailQualified:false,sourceOwnModelStabilityQualified:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,error:{name:error.name,message:error.message}});issues.push({jobId:listing.jobId,reason:error.message});if(error.code==='NATIVE_REQUEST_BUDGET_RESERVED')break}}
 const closing=await scan(false),closingBinding=await binding(),listingStable=publishedRmkRostersMatch(opening.rows,closing.rows,profile),employerBindingQualified=openingBinding&&closingBinding;
 for(const row of observations){
  const qualifiedDetail=row.sourceNativeDetailQualified||row.sourceNativePartialDetailQualified===true;
  row.sourceCurrentNativePostingIdentityQualified=Boolean(listingStable&&employerBindingQualified&&qualifiedDetail&&!row.sourceNativeValidityExpired&&!row.sourceNativeValidityUnresolved);
  row.stableAcrossListingPhases=listingStable;
 }
 const eligible=observations.filter(row=>row.sourceCurrentNativePostingIdentityQualified&&row.sourceIndiaWorksiteQualified&&row.country==='India'&&!row.sourceCountryScopeUnresolved),jobs=structuredClone(options.maxJobs==null?eligible:eligible.slice(0,options.maxJobs)),audit={source:profile.source,observedAt,countryFilter:'India',opening,closing,observations:structuredClone(observations),rawPages,issues,employerBindingQualified,listingStable,ownModelStabilityQualified:false,nativeCandidateCount:eligible.length,returnedCount:jobs.length,sourceScopeComplete:false,lifecycleCleanupAllowed:false,authoritativeSourceTotal:null,authoritativeIndiaCount:null,transportSafety:reader.events,paginationClient:assetURL?{url:assetURL,sha256:assetSHA256}:null,websiteJavaScriptExecuted:false,applicationActivationQualified:false,persistenceQualified:false};
 const inspected=new Set(observations.map(row=>row.jobId)),uninspected=opening.rows.filter(row=>!inspected.has(row.jobId)).map(row=>row.jobId);
 const budgetLimited=uninspected.length>0||issues.some(issue=>/request budget reserved for closing inventory/i.test(issue.reason));
 audit.requestBudget={limit:profile.publicRequestLimit??128,reservedForClosing:closingRequestReserve,remaining:reader.remainingRequests,limited:budgetLimited,uninspectedNativeJobIds:uninspected};
 const verifiesGlobalBoard=profile.verifyGlobalBoardCountryScope===true;
 const verifiesScopedInventory=profile.verifyScopedIndiaInventory===true||verifiesGlobalBoard;
 const countryScopeQualified=verifiesGlobalBoard
  ? observations.every(row=>row.sourceCurrentNativePostingIdentityQualified&&row.country&&!row.sourceCountryScopeUnresolved
     &&!row.sourceNativeCountryScopeUnresolved&&(row.country!=='India'||row.sourceIndiaWorksiteQualified))
  : jobs.length===opening.reportedTotal;
 const unqualifiedDetails=verifiesScopedInventory?observations.filter(row=>!row.sourceNativeDetailQualified&&!row.sourceNativePartialDetailQualified).length:0;
 const complete=verifiesScopedInventory&&listingStable&&employerBindingQualified&&opening.reportedTotal>0
  &&opening.reportedTotal===closing.reportedTotal&&opening.reportedTotal===observations.length
  &&jobs.length===eligible.length&&countryScopeQualified&&!unqualifiedDetails&&!issues.length&&!budgetLimited;
 const verifiedPartialIndiaPostings=jobs.filter(row=>row.sourceNativePartialDetailQualified).length;
 if(verifiesScopedInventory){
  audit.scopedIndiaInventoryComplete=complete;
  audit.verifiedPartialIndiaPostings=verifiedPartialIndiaPostings;
  for(const job of jobs){job.sourceDetailComplete=job.sourceNativeDetailQualified;job.sourceListingComplete=complete}
 }
 if(options.onRecords)await awaitCallback(()=>options.onRecords(structuredClone(observations)),signal);signal.throwIfAborted();if(options.onAudit)await awaitCallback(()=>options.onAudit(structuredClone(audit)),signal);signal.throwIfAborted();
 return attachInventoryEvidence(jobs,{
  status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',firstParty:employerBindingQualified,surface:profile.searchURL,
  listingComplete:complete,...(verifiesScopedInventory?{lifecycleCleanupAllowed:false}:{}),pagesFetched:rawPages.length,
  reportedTotal:complete?(jobs.length?opening.reportedTotal:0):null,indiaFacetCount:complete?jobs.length:null,verifiedAt:observedAt,
  reason:complete?(verifiesGlobalBoard?'Both reads of the public jobs board reconciled with the native worksite countries.'
    :'Both reads of the public India search reconciled with every verified role.')
    +(verifiedPartialIndiaPostings?` Published role details are incomplete for ${verifiedPartialIndiaPostings} of the verified India postings.`:'')
   :'native-production-discovery; own-criteria stability and employer/country completeness remain unverified'+(budgetLimited?'; source-request-budget-reserved-for-closing; uninspected-native-details:'+uninspected.length:'')
    +(unqualifiedDetails?'; unqualified-native-role-details:'+unqualifiedDetails:'')
 });
}}}
