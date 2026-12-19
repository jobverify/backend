import {isDeepStrictEqual} from 'node:util'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {authoredNativeLines,nativeLines} from '../../scraper-support/native-sources/firstPartyNativeHtml.js'
import {need,sha} from './currentRead20261219.js'

const all=node=>[node,...node.children.filter(child=>typeof child!=='string').flatMap(all)]
const hasClass=(node,name)=>(node.attrs.class??'').split(/\s+/).includes(name)
const stylesheetSHA='de837e631f598ec146c40e7807097a9d787b0b871b67890e751ca1eda880f7e7'
const declarations=[
 {rel:'stylesheet',href:'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css'},
 {rel:'stylesheet',href:'/_astro/about-us.D_eRX9xF.css'},
 {rel:'stylesheet',href:'/_astro/cookie-policy.DfO3kAQe.css'},
]
const tags=new Set(['div','h3','h4','p','ul','li','a','span','strong'])
const attributes=new Set(['id','class','aria-hidden','data-astro-cid-tw5itxvj','href','target','rel','style','data-astro-cid-6ygtcg62'])
const activationAttributes=new Set(['type','class','aria-expanded','aria-controls','data-astro-cid-tw5itxvj'])
const activationSpanAttributes=new Set(['class','data-astro-cid-tw5itxvj'])
const activationIcons=[
 {src:'/images/current-openings/icon-map-pin.svg',alt:'','aria-hidden':'true',width:'20',height:'20',class:'size-[20px] shrink-0','data-astro-cid-tw5itxvj':''},
 {src:'/images/current-openings/icon-chevron-down-blue.svg',alt:'','aria-hidden':'true',width:'16',height:'16',class:'job-toggle-icon size-[16px] shrink-0 transition-transform duration-300','data-astro-cid-tw5itxvj':''},
]
const activationShape=nodes=>nodes.map(node=>{const attrs={...node.attrs};if(node.tag==='img')delete attrs['aria-hidden'];return{tag:node.tag,attrs}})

function qualifyAuthoredActivation(html,root,button){
 const authored=all(button),icons=authored.filter(node=>node.tag==='img')
 need(icons.length===activationIcons.length&&icons.every((node,i)=>node.children.length===0&&isDeepStrictEqual(node.attrs,activationIcons[i])),'unreviewed activation visual affordance')
 need(authored.every(node=>node.sourceNamespace==='html'&&(node===button||node.tag==='span'&&!node.inert&&Object.keys(node.attrs).every(key=>activationSpanAttributes.has(key))||icons.includes(node))),'hidden or unread authored activation subtree')
 // The original empty decorative icons alone carry reviewed accessibility
 // metadata. Do not let its static removal mask a new CSS dependency on it.
 const extras=all(root).filter(node=>node.tag==='style'&&sha(node.raw??'')!==stylesheetSHA)
 need(extras.every(node=>[...(node.raw??'').replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{[^{}]+\}/g)].every(([,selector])=>!(/\[\s*aria-hidden(?:\s|[~|^$*=\]])/i.test(selector)))),'unreviewed activation accessibility-selector context')
 // Preserve every ancestor, CSS rule, text and authored element. Removing
 // only these exact icons' aria-hidden metadata makes their visual exclusion
 // observable instead of silently discarding both raw and projected nodes.
 const visual=icons.toReversed().reduce((body,node)=>{const opening=html.slice(node.sourceStart,node.sourceOpenEnd);need((opening.match(/ aria-hidden="true"/g)??[]).length===1,'changed decorative activation metadata');return body.slice(0,node.sourceStart)+opening.replace(' aria-hidden="true"','')+body.slice(node.sourceOpenEnd)},html)
 const document=readVisibleNativeDocument(visual,{strict:true}),buttons=document.nodes(node=>node.tag==='button'&&node.attrs['aria-controls']===button.attrs['aria-controls'])
 need(buttons.length===1&&!buttons[0].inert&&isDeepStrictEqual(activationShape(all(buttons[0]).filter(node=>!node.inert)),activationShape(authored))
  &&isDeepStrictEqual(nativeLines(buttons[0]),authoredNativeLines(button)),'current authored activation hidden by original document context')
}
const decorativeSeparator=node=>node.tag==='div'&&node.children.length===0&&isDeepStrictEqual(node.attrs,{
 class:'h-px w-full bg-[#E5E7EB]','aria-hidden':'true','data-astro-cid-tw5itxvj':'',
})

// Additional complete, flat hiding rules can supply negative evidence. Other
// CSS changes remain unknown: this is not a cascade or a browser execution.
const hidingOnly=source=>{
 const css=source.replace(/\/\*[\s\S]*?\*\//g,'').trim()
 if(!css||/[@\\]/.test(css))return false
 const rules=[...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
 if(!rules.length||rules.map(match=>match[0]).join('')!==css)return false
 return rules.every(([,selector,body])=>selector.trim()&&!selector.includes('::')&&body.split(';').filter(value=>value.trim()).every(value=>/^\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|content-visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0*)?)\s*(?:!important)?\s*$/i.test(value)))
}

export function readCurrentCriteriaContext(root){
 const nodes=all(root),styles=nodes.filter(node=>node.tag==='style')
 const known=styles.filter(node=>sha(node.raw??'')===stylesheetSHA)
 // Bind the declarations only. The three external stylesheet bodies are not
 // acquired, and the source's permanent browser/company hold stays in place.
 const links=nodes.filter(node=>node.tag==='link'&&/(?:^|\s)stylesheet(?:\s|$)/i.test(node.attrs.rel??''))
 return known.length===1&&styles.every(node=>Object.keys(node.attrs).length===0&&(known.includes(node)||hidingOnly(node.raw??'')))
  &&isDeepStrictEqual(links.map(node=>node.attrs),declarations)
}

export function qualifyCurrentCriteriaContext({html,root,button,panel,description,application,criteria,contextQualified}){
 need(contextQualified,'unreviewed whole-document stylesheet context')
 // Opening a panel is justified only by its one reviewed control in the
 // original document, before altering any accordion state. Retain document
 // CSS and every ancestor, including hidden/inert or duplicate controls.
 const controls=all(root).filter(node=>node.attrs['aria-controls']===panel.attrs.id)
 need(controls.length===1&&controls[0]===button&&button.sourceNamespace==='html'
  &&button.tag==='button'&&button.attrs.type==='button'&&hasClass(button,'job-toggle')
  &&Object.keys(button.attrs).every(key=>activationAttributes.has(key)),'missing, ambiguous or changed owned accordion activation')
 qualifyAuthoredActivation(html,root,button)
 const nodes=all(panel)
 need(nodes.every(node=>tags.has(node.tag)&&Object.keys(node.attrs).every(key=>attributes.has(key))),'unread criteria media, attributes or delegated content')
 need(nodes.every(node=>(!node.attrs.style||node===application&&node.attrs.style==='font-weight: 500;')
  &&(!Object.hasOwn(node.attrs,'aria-hidden')||node===panel&&node.attrs['aria-hidden']==='true'||decorativeSeparator(node))),'unreviewed criteria or application visibility context')
 need(isDeepStrictEqual(authoredNativeLines(panel),[...authoredNativeLines(description),...authoredNativeLines(application)]),'unread criteria outside the owned description')
 // Only the exact reviewed accordion state is activated in this temporary
 // projection. All enclosing attributes, other panels and document CSS remain.
 const opening=html.slice(panel.sourceStart,panel.sourceOpenEnd)
 need((opening.match(/aria-hidden="true"/g)??[]).length===1,'ambiguous declared accordion activation')
 const projected=html.slice(0,panel.sourceStart)+opening.replace('aria-hidden="true"','aria-hidden="false"')+html.slice(panel.sourceOpenEnd)
 const visible=readVisibleNativeDocument(projected,{strict:true}),panels=visible.nodes(node=>node.attrs.id===panel.attrs.id)
 need(panels.length===1,'current role panel hidden by enclosing context')
 const descendants=all(panels[0]),descriptions=descendants.filter(node=>hasClass(node,'job-desc')),applications=descendants.filter(node=>node.tag==='a')
 need(descriptions.length===1&&!descriptions[0].inert&&applications.length===1&&!applications[0].inert,'current criteria or application hidden by enclosing context')
 need(isDeepStrictEqual(nativeLines(descriptions[0]),criteria.sourceDescriptionLines),'full original criteria hidden by document context')
}
