import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const BASE='https://www.crestdata.ai/',CAREERS=BASE+'careers/',BOARD=CAREERS+'open-positions/',CONTACT=BASE+'contact/'
const check=(ok,message)=>{if(!ok)throw Object.assign(Error('Crest native contract: '+message),{failureKind:'parser_or_contract_error',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const one=(items,label)=>{check(items.length===1,'Expected one '+label);return items[0]}
const descendants=(node,predicate)=>node.inert?[]:[...(predicate(node)?[node]:[]),...node.children.filter(child=>typeof child!=='string').flatMap(child=>descendants(child,predicate))]
const officeProfiles=[
 {id:13,name:'Ahmedabad',slug:'ahmedabad',heading:'Ahmedabad, Gujarat, India',address:'Registered Office: CDS House, Sarkhej – Gandhinagar Hwy, nr. Sanand – Sarkhej Circle, Makarba, Ahmedabad, Gujarat 382210'},
 {id:14,name:'Pune',slug:'pune',heading:'Pune, Maharashtra, India',address:'9th Floor, Amar Madhuban Tech Park, opp. Audi showroom, Baner, Pune, Maharashtra 411045, India'},
]
export function currentOfficeEvidence(html){
 const doc=readNativeDocument(html),cards=doc.nodes(node=>node.tag==='article'&&doc.hasClass(node,'off'))
 return officeProfiles.map(profile=>{
  const matches=cards.filter(card=>descendants(card,node=>node.tag==='h3').some(node=>doc.text(node).startsWith(profile.name+',')))
  const card=one(matches,'current '+profile.name+' employer office card')
  const heading=doc.text(one(descendants(card,node=>node.tag==='h3'&&doc.hasClass(node,'oc')),'current employer office heading'))
  const address=doc.text(one(descendants(card,node=>node.tag==='p'&&doc.hasClass(node,'oa')),'current employer office address'))
  check(heading===profile.heading&&address===profile.address,'Current employer office address/country differs from its reviewed taxonomy association')
  return{...profile,heading,address,country:'India',sourceUrl:CONTACT}
 })
}
// Inspect declared navigation as data. No event, frame or application is run.
// The pinned board client owns its conditional empty/error-state LinkedIn text;
// only the currently active public navigation contributes another inventory.
export function reviewRecruitmentHandoffs(html,pageUrl,roleUrls=[],roleId=null){
 const doc=readNativeDocument(html),allowed=new Set([CAREERS,BOARD,CAREERS+'#life-at-crest',...roleUrls]),found=new Set()
 if(pageUrl===BOARD){check(doc.nodes(node=>node.attrs.id==='openings').length===1,'Missing native openings anchor');allowed.add(BOARD+'#openings')}
 // This exact careers mailbox is a contact address, not an enumerable public
 // board. It is retained in the navigation evidence and is never contacted.
 if(pageUrl===CONTACT)allowed.add('mailto:careers@crestdata.ai')
 const canonical=pageUrl===BASE+'blogs/introducing-crest-data'?pageUrl+'/':pageUrl
 const publicEntity=new Map([[BASE,'pages/7'],[CAREERS,'pages/3447'],[BOARD,'pages/35709'],[BASE+'blogs/introducing-crest-data','posts/3082'],[CONTACT,'pages/893']]).get(pageUrl)??(Number.isSafeInteger(roleId)&&roleId>0?'job_career/'+roleId:null)
 const samePageAlternates=new Map([
  [BASE+'wp-json/oembed/1.0/embed?url='+encodeURIComponent(canonical),'application/json+oembed'],
  [BASE+'wp-json/oembed/1.0/embed?url='+encodeURIComponent(canonical)+'&format=xml','text/xml+oembed'],
  ...(publicEntity?[[BASE+'wp-json/wp/v2/'+publicEntity,'application/json']]:[]),
 ])
 const recruiting=/(?:careers?|jobs?|vacanc|openings?|open[-_ /]?(?:roles?|positions?)|apply|recruit|join[-_ /]?(?:us|(?:our|the)[-_ ]?team)|work[-_ /]?(?:with|for)[-_ /]?us|greenhouse|lever\.co|workable|workday|ashbyhq|bamboohr|recruitee|smartrecruiters|zohorecruit)/i
 const visit=node=>{
  check(!node.activeFrame,'Unreviewed recruiting frame or srcdoc handoff')
  if(node.inert)return
  check(!['object','embed','base'].includes(node.tag)&&!Object.hasOwn(node.attrs,'srcdoc'),'Unreviewed recruiting document handoff')
  check(!Object.keys(node.attrs).some(key=>/^on/i.test(key)),'Unreviewed recruiting event navigation')
  check(!(node.tag==='meta'&&/refresh/i.test(node.attrs['http-equiv']??'')),'Unreviewed recruiting refresh navigation')
  if(node.tag==='form'){
   let target;try{target=new URL(node.attrs.action,pageUrl)}catch{check(false,'Malformed public form handoff')}
   const search=node.attrs.role==='search'&&node.attrs.method?.toLowerCase()==='get'&&target.href===BASE
   const local=target.origin===new URL(BASE).origin&&target.pathname===new URL(pageUrl).pathname&&!target.search&&/^#wpcf7-f\d+(?:-p\d+)?-o\d+$/.test(target.hash)&&node.attrs.method?.toLowerCase()==='post'
   check(search||local,'Unreviewed public form recruitment handoff')
  }
  for(const key of ['href','src','action','formaction']){
   if(key==='src'&&node.tag!=='script')continue
   if(key==='href'&&node.tag==='link'&&!/^(?:canonical|alternate)$/i.test(node.attrs.rel??''))continue
   const raw=node.attrs[key];if(!raw)continue
   if(node.tag==='form'&&key==='action')continue
   // These exact alternate representations describe this same reviewed page;
   // they do not declare an additional vacancy feed. Keep the owning page/ID
   // and media type bound so a changed recruiting target still fails closed.
   if(key==='href'&&node.tag==='link'&&node.attrs.rel==='alternate'&&samePageAlternates.has(raw)&&samePageAlternates.get(raw)===node.attrs.type)continue
   const relevant=recruiting.test(raw)||(['a','button'].includes(node.tag)&&recruiting.test(doc.text(node)))
   if(!relevant)continue
   let target;try{target=new URL(raw,pageUrl).href}catch{check(false,'Malformed recruiting handoff')}
   check(allowed.has(target),'Unreviewed additional recruiting handoff: '+target)
   found.add(target)
  }
  for(const child of node.children??[])if(typeof child!=='string')visit(child)
 }
 for(const root of doc.nodes(node=>node.tag==='root'))visit(root)
 return[...found].sort()
}
