import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {corporateContract,FRAME_URL,sha256} from './nativeContract.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-corporate-20261206.json.gz',import.meta.url))))
const previous=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261128.json.gz',import.meta.url))))
const html=capture.corporate.body
const change=(before,after)=>{assert.ok(html.includes(before),'mutation must change the captured page');return html.replace(before,after)}

test('current Byteridge page retains its official iframe after removing only two MediaElement stylesheets',()=>{
  assert.equal(capture.corporate.status,200)
  assert.equal(sha256(html),capture.corporate.sha256)
  const contract=corporateContract(html)
  assert.deepEqual(contract.frames,[FRAME_URL])
  assert.deepEqual(contract.reasons,[])
  assert.equal(contract.styles.stylesheets.length,36)
  assert.equal(contract.styles.inlineStyleSHA256.length,10)
})

test('all current stylesheet bodies match the prior review and only the two observed media styles were removed',()=>{
  assert.equal(capture.styles.length,36)
  assert.deepEqual(capture.comparison.removed.map(packet=>new URL(packet.url).pathname).sort(),[
    '/wp-includes/js/mediaelement/mediaelementplayer-legacy.min.css',
    '/wp-includes/js/mediaelement/wp-mediaelement.min.css',
  ])
  assert.equal(capture.comparison.inlineStylesIdentical,true)
  for(const packet of capture.styles){
    const old=previous.styles.find(row=>row.url===packet.url)
    assert.ok(old,'every current style was reviewed previously')
    assert.equal(packet.status,200)
    assert.equal(packet.requestedURL,packet.url)
    assert.equal(sha256(packet.body),packet.sha256)
    assert.equal(packet.body,old.body)
  }
})

for(const [name,before,after,expected] of [
  ['different cache revision','custom-frontend.min.css?ver=1795789140','custom-frontend.min.css?ver=9999999999',/unreviewed corporate stylesheet/],
  ['additional hiding CSS','</head>','<style>#dynamic-iframe{display:none}</style></head>',/unreviewed corporate stylesheet/],
  ['hidden native frame','<iframe id="dynamic-iframe"','<iframe hidden id="dynamic-iframe"',/missing visible official careers iframe/],
  ['different employer','"name":"Byteridge"','"name":"Other Employer"',/official employer identity changed/],
])test('current Byteridge still rejects '+name,()=>assert.throws(()=>corporateContract(change(before,after)),expected))

test('the current style profile does not permit arbitrary further stylesheet removals',()=>{
  const withoutTheme=html.replace(/<link\b[^>]*href=['"]https:\/\/byteridge\.com\/wp-content\/themes\/Byteridge\/style\.css[^>]*>/,'')
  assert.notEqual(withoutTheme,html)
  assert.throws(()=>corporateContract(withoutTheme),/unreviewed corporate stylesheet/)
})

test('the style profile cannot qualify an additional inline executable',()=>{
  const contract=corporateContract(change('</body>','<script>window.unreviewedCareerClient=true</script></body>'))
  assert.ok(contract.reasons.includes('unreviewed-corporate-inline-client'))
})
