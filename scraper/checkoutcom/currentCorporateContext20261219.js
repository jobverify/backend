import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {need} from './currentFacts20261120.js'
import {ancestors,pure} from './currentConstraints20261121.js'
import {scriptKind} from './currentScriptKind20261120.js'
import {browserContextNodes} from './currentExecutionContext20261219.js'
import {corporateContextCohorts} from './currentCorporateCohorts20261219.js'

const sha=value=>createHash('sha256').update(value).digest('hex')
const ordered=value=>Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)))
const canonical=node=>JSON.stringify(node,(key,value)=>['start','end','loc','range','raw'].includes(key)?undefined:value)

// Parse publisher programs as data only. Each original deployment is qualified
// as one whole cohort, including ancestry, data carriers, styles, all link and
// external-script declarations, and the literal careers handoff contexts.
// No browser execution or dynamically loaded dependency behavior is inferred.
export function qualifyCorporateExecutionCohort(page,links){
 const nodes=browserContextNodes(page.d.root)
 const context=node=>ancestors(page.d.root,node).map(n=>({tag:n.tag,attrs:ordered(n.attrs)}))
 const inline=nodes.filter(n=>n.tag==='script'&&!n.attrs.src)
 const shape={
  programs:inline.filter(scriptKind).map(n=>({context:context(n),ast:sha(canonical(pure(()=>parse(n.raw??'',{ecmaVersion:'latest',sourceType:scriptKind(n)==='module'?'module':'script'}))))})),
  dataScripts:inline.filter(n=>!scriptKind(n)).map(n=>({context:context(n),sha256:sha(n.raw??'')})),
  inlineStyles:nodes.filter(n=>n.tag==='style').map(n=>({context:context(n),sha256:sha(n.raw??'')})),
  externalScripts:nodes.filter(n=>n.tag==='script'&&n.attrs.src).map(context),
  links:nodes.filter(n=>n.tag==='link').map(context),
  handoffs:links.map(context),
 }
 need(corporateContextCohorts.some(cohort=>isDeepStrictEqual(shape,cohort.shape)),'current corporate whole programme/declaration/handoff context differs')
}
