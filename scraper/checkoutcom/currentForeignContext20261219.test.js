import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {currentPublisher,currentCareerHandoff} from './currentPublisher20261121.js'
import {qualifyCurrentConsumer} from './currentConsumer20261121.js'
import {HOME,LISTING,PROXY} from './currentConfiguredProjection20261121.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-acquisition-20261219.json.gz',import.meta.url))))
const original=url=>{const packet=capture.packets.find(p=>p.url===url),bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(bytes.length,packet.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256);return bytes.toString('utf8')}
const listing=original(LISTING),home=original(HOME),at=capture.at
const tail=(html,content)=>{assert.equal(html.split('</body>').length,2);return html.replace('</body>',()=>content+'</body>')}
const qualify=html=>qualifyCurrentConsumer(currentPublisher(html,LISTING,at),at,LISTING,PROXY)
const held=operation=>assert.throws(operation,error=>error.nativeContradiction===true&&error.failureKind==='parser_or_contract_error')
const handler='<img src="/missing-foreign-context.png" onerror="document.querySelector(&quot;[jobs-list]&quot;).textContent=&quot;changed jobs&quot;">'
for(const tag of ['title','textarea','xmp','noembed','noframes','plaintext','noscript','style'])test('Unparsed SVG '+tag+' markup cannot qualify the whole listing context',()=>held(()=>qualify(tail(listing,'<svg><'+tag+'>'+handler+'</'+tag+'></svg>'))))
for(const tag of ['textarea','xmp','noscript'])test('Unparsed MathML '+tag+' markup cannot qualify the whole listing context',()=>held(()=>qualify(tail(listing,'<math><'+tag+'>'+handler+'</'+tag+'></math>'))))
test('Own corporate handoff also holds opaque SVG title markup',()=>held(()=>currentCareerHandoff(tail(home,'<svg><title>'+handler+'</title></svg>'),at)))
for(const [name,markup]of[
 ['plain SVG title','<svg><title>Open roles icon</title></svg>'],
 ['escaped SVG title','<svg><title>&lt;img src="/example" onerror="text only"&gt;</title></svg>'],
 ['HTML textarea','<textarea>'+handler+'</textarea>'],
 ['HTML xmp','<xmp>'+handler+'</xmp>'],
 ['SVG integration HTML textarea','<svg><foreignObject><textarea>'+handler+'</textarea></foreignObject></svg>'],
 ['MathML text integration HTML textarea','<math><mtext><textarea>'+handler+'</textarea></mtext></math>'],
])test('Known text context preserves '+name,()=>assert.equal(qualify(tail(listing,markup)).connected,true))
test('Genuine listing and corporate handoff preserve their original context',()=>{assert.equal(qualify(listing).connected,true);assert.equal(currentCareerHandoff(home,at).listingURL,LISTING)})
