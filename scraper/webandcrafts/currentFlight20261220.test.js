import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {currentFlight,flightField,listingView} from './currentProtocol20261120.js'

const bytes=readFileSync(new URL('./fixtures/current-listing20261220.html',import.meta.url))
assert.equal(createHash('sha256').update(bytes).digest('hex'),'6bee6443d7b7910c8ed52bfd96539d14a988d48165dfa78eacb4cb0cf3acdd85')
const html=bytes.toString('utf8')
const match=/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/.exec(html)
assert.ok(match,'Original captured literal Flight script')
const original=JSON.parse(match[1])
const stream=original[1]
const mutate=fn=>html.replace(match[0],`self.__next_f.push(${JSON.stringify([1,fn(stream)]).replace(/</g,'\\u003c')})</script>`)
const summaries=parsed=>parsed.value.flatMap(department=>department.job_post)

test('genuine current listing retains all 35 native summaries and the distinct advertised 49 count',()=>{
 const parsed=flightField(html,'jobOpenings')
 assert.equal(parsed.owner.reference,'29')
 assert.equal(parsed.imports.get('29')[0],73998)
 assert.equal(parsed.value.length,6)
 assert.equal(summaries(parsed).length,35)
 assert.equal(new Set(summaries(parsed).map(row=>row.id)).size,35)
 assert.equal(parsed.value.reduce((sum,row)=>sum+row.total_openings,0),49)
 assert.deepEqual(Object.keys(summaries(parsed)[0]),['id','title','slug','formatted_experience_range','is_active'])
})

test('current resource hints and the closed empty route stream are retained outside role models',()=>{
 const parsed=currentFlight(html)
 assert.equal(parsed.resourceHints.length,16)
 assert.equal(parsed.resourceHints.filter(hint=>hint.value[1]==='style').length,8)
 assert.equal(parsed.resourceHints.filter(hint=>hint.value[1]==='font').length,8)
 assert.deepEqual(parsed.resourceHints[0].value,['/_next/static/chunks/2qfdnlck6-nr5.css','style'])
 assert.equal(parsed.records.get('a').kind,'empty-stream')
 assert.deepEqual(parsed.records.get('a').originalFrames,['a:X','a:C'])
 assert.equal(parsed.models.has('a'),false)
})

test('ordinary literal models remain compatible without the newly observed framing',()=>{
 const legacy=mutate(value=>value.replace(/^:HL.*\n/gm,'').replace(/^a:[XC]\n/gm,''))
 const parsed=flightField(legacy,'jobOpenings')
 assert.equal(summaries(parsed).length,35)
 assert.equal(parsed.value[0].job_post[0].id,60)
})

test('unknown ID-less meaningful frames cannot be silently skipped',()=>{
 assert.throws(()=>currentFlight(mutate(value=>value.replace(':HL[',':J['))),/Flight|hint|frame/i)
})

test('resource hints cannot carry a substituted native role model',()=>{
 const changed=mutate(value=>value.replace(/^:HL[^\n]+/m,':HL[{"jobOpenings":[{"id":999}]},"style"]'))
 assert.throws(()=>currentFlight(changed),/hint|resource/i)
})

test('an unclosed or nonempty route stream remains unqualified',()=>{
 assert.throws(()=>currentFlight(mutate(value=>value.replace('a:C\n',''))),/stream|clos/i)
 assert.throws(()=>currentFlight(mutate(value=>value.replace('a:C\n','a:{"title":"Unreviewed criteria"}\na:C\n'))),/stream|duplicate/i)
})

test('a route stream cannot replace the native jobOpenings data',()=>{
 const changed=mutate(value=>value.split('\n').map(line=>{
  if(!line.startsWith('6:'))return line
  const model=JSON.parse(line.slice(2))
  const visit=node=>{
   if(!node||typeof node!=='object')return
   if(Object.hasOwn(node,'jobOpenings'))node.jobOpenings='$a'
   else Object.values(node).forEach(visit)
  }
  visit(model)
  return '6:'+JSON.stringify(model)
 }).join('\n'))
 assert.throws(()=>flightField(changed,'jobOpenings'),/stream|role|input/i)
})

test('duplicate ordinary native model identities still fail',()=>{
 assert.throws(()=>currentFlight(mutate(value=>value+'6:null\n')),/duplicate/i)
})

test('length-framed literal criteria preserve UTF-8 bytes and reject truncation',()=>{
 const parsed=currentFlight(mutate(value=>value+'ffff:T2,é'))
 assert.equal(parsed.texts.get('ffff'),'é')
 assert.throws(()=>currentFlight(mutate(value=>value+'ffff:T3,é')),/text record bound/i)
})

test('framing support does not accept an unreviewed current Turbopack consumer',()=>{
 assert.throws(()=>listingView(html),/active declared listing programme/)
})
