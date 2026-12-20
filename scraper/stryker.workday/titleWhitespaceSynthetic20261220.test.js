import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.fetch=async()=>{throw Error('Synthetic title checks forbid public network')}
const {readCurrentListing}=await import('./currentNative20261120.js')
const id='A'.repeat(32),url='https://careers.stryker.com/jobs?filter%5Bcountry%5D%5B0%5D=India',href='/synthetic-role/job/'+id
function syntheticPage(nativeTitle,visibleTitle){
 const model={company:{job_search_configuration_enable:true,apply_url_destination:'job_details',site_available_languages:['en']},jobSearch:{params:{filter:{country:['India']}},isLoading:false,jobs:[{uniqueID:id,originalURL:href.slice(1),title:nativeTitle}],totalJob:1}}
 return `<html><body><script>window.__PRELOAD_STATE__ = ${JSON.stringify(model)}</script><li data-testid="jobs-list-only_jobs-list_item"><a class="results-list__item-title--link" href="${href}">${visibleTitle}</a><a class="results-list__item-apply" href="${href}">Apply</a></li></body></html>`
}
test('existing title whitespace correction preserves authored model spacing in a synthetic isolated listing',()=>{
 const authored='Synthetic Analyst-  Field Asset Management',listing=readCurrentListing(syntheticPage(authored,'Synthetic Analyst- Field Asset Management'),url)
 assert.equal(listing.rows.length,1);assert.equal(listing.rows[0].title,authored);assert.equal(listing.rows[0].record.title,authored)
})
test('existing title whitespace correction still rejects different visible words in a synthetic isolated listing',()=>{
 assert.throws(()=>readCurrentListing(syntheticPage('Synthetic Analyst-  Field Asset Management','Synthetic Different Role'),url),/SSR role\/title differs/)
})
