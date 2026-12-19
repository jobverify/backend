import {isDeepStrictEqual as equal} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {check,detailBasis,flightLiteral,schemaShape,sha,tree} from './currentModels20261117.js'
import {bindNativeFlight} from './currentFlight20261117.js'

export function isCanonicalContloLocation(location,row){
 if(typeof location!=='string'||typeof row.url!=='string')return false
 const token=/^https:\/\/contlo\.outrely\.com\/apply\/([a-f\d]{24})$/.exec(row.url)?.[1]
 if(!token)return false
 try{const url=new URL(location);return url.href===location&&url.origin==='https://contlo.outrely.com'
  &&!url.username&&!url.password&&!url.search&&!url.hash
  &&/^\/jobs\/[a-z\d]+(?:-[a-z\d]+)*$/.test(url.pathname)
  &&url.pathname.endsWith('-'+token.slice(0,6))}catch{return false}
}

// The full token is bound by the literal application model, not inferred from
// the six-character public slug. Unknown document context remains finite.
export function canonicalContloBasis(html,row){
 check(/^[a-f\d]{24}$/.test(row.nativeToken??''),'full original canonical application identity')
 const basis=detailBasis(html,row),doc=basis.doc
 const summaries=doc.nodes(n=>n.tag==='meta'&&(n.attrs.name==='description'||n.attrs.name==='twitter:description'||n.attrs.property==='og:description'))
 const summary=summaries[0]?.attrs.content
 check(summaries.length===3&&typeof summary==='string'&&summary.length>20&&summary.length<300
  &&summaries.every(n=>n.attrs.content===summary)
  &&basis.description.replace(/\s+([,.;:!?])/g,'$1').startsWith(summary.replace(/\u2026$/u,'').trimEnd()),'current native summary must be a consistent prefix of full criteria')
 const main=doc.nodes(n=>n.tag==='main')[0]
 const fields=[doc.nodes(n=>n.tag==='h1',main)[0],
  doc.nodes(n=>n.tag==='span'&&doc.text(n)===row.department,main)[0],
  doc.nodes(n=>n.tag==='span'&&doc.text(n)===row.type,main)[0],
  doc.nodes(n=>n.tag==='p'&&n.attrs.class==='mt-3 text-sm text-sw-ink-3'&&doc.text(n)===row.location,main)[0]]
 const schema=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0]
 const titles=doc.nodes(n=>n.tag==='title')
 const socialTitles=doc.nodes(n=>n.tag==='meta'&&(n.attrs.property==='og:title'||n.attrs.name==='twitter:title'))
 const urls=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'||n.tag==='meta'&&n.attrs.property==='og:url')
 const shape=n=>typeof n==='string'?n:{tag:n.tag,
  attrs:summaries.includes(n)?{...n.attrs,content:'<BOUND-CRITERIA-SUMMARY>'}
   :socialTitles.includes(n)?{...n.attrs,content:'<BOUND-ROLE-SOCIAL-TITLE>'}
   :urls.includes(n)?{...n.attrs,[n.tag==='link'?'href':'content']:'<BOUND-CANONICAL-URL>'}:n.attrs,
  ...(n.raw===undefined?{}:{raw:n===schema?'<BOUND-WHOLE-JOBPOSTING>':titles.includes(n)?'<BOUND-ROLE-TITLE>'
   :n.tag==='script'&&!n.attrs.src&&flightLiteral(n.raw??'')?'<BOUND-LITERAL-FLIGHT>':n.raw}),
  children:n===basis.criteria?['<BOUND-FULL-CRITERIA>']:fields.includes(n)?['<BOUND-TEXT-FIELD-'+fields.indexOf(n)+'>']:n.children.map(shape)}
 return {...basis,boundRow:{...row,nativeSummary:summary},wholeDocumentShapeSHA256:sha(JSON.stringify(shape(doc.nodes(n=>n.tag==='root')[0])))}
}

export function canonicalContloDetail(html,row,profile){
 const basis=canonicalContloBasis(html,row)
 check(profile.wholeDocumentShapes.includes(basis.wholeDocumentShapeSHA256)
  &&equal(basis.programs,profile.programs),'whole canonical native document/program structure changed')
 check(equal(schemaShape(basis.schema),profile.schemaShape),'whole canonical native schema fields changed')
 let hydration
 for(const candidate of profile.hydration){try{hydration=bindNativeFlight(html,basis.boundRow,basis.schema,candidate);break}catch{/* Only complete genuine wire profiles qualify. */}}
 check(hydration,'whole canonical native hydration/token/criteria binding changed')
 const fits=n=>typeof n==='string'||!n.inert&&profile.criteriaFormats.some(f=>f.tag===n.tag&&equal(f.attrs,n.attrs))&&n.children.every(fits)
 const infoLinks=(node,parent)=>{
  if(typeof node==='string')return true
  if(node.tag==='a'&&(!parent||!profile.informationParagraphs.includes(sha(JSON.stringify(tree(parent))))))return false
  return node.children.every(child=>infoLinks(child,node))
 }
 const criteriaRoot=readNativeDocument(basis.schema.description).nodes(n=>n.tag==='root')[0]
 const qualified=fits(basis.criteria)&&criteriaRoot.children.every(fits)
  &&infoLinks(basis.criteria)&&infoLinks(criteriaRoot)
 return {url:row.url,nativeApplicationToken:row.nativeToken,schema:basis.schema,description:basis.description,
  descriptionHTML:basis.schema.description,nativeCriteria:tree(basis.criteria),criteriaQualified:qualified,
  nativeBody:basis.nativeBody,nativeApplicationForm:basis.form,nativeHydrationModel:hydration,
  fullNativeHTML:html,programs:basis.programs,wholeNativeDocumentShapeSHA256:basis.wholeDocumentShapeSHA256}
}
