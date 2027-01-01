import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {parsePage,parseRole,runNative} from '../../scraper/halliburton.workday/native.js';
import {document} from '../../scraper/halliburton.workday/html.js';
import { REVIEWED_BENGALURU_POSTING } from '../../scraper/halliburton.workday/worksite.js';
import {buildPublicJobLifecycleDateScope} from '../../src/utils/publicJobLocationScope.js';
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/halliburton/native-capture.json',import.meta.url),'utf8'));
const {gunzipSync}=await import('node:zlib');
const read=name=>gunzipSync(Buffer.from(fixture.bodies[name].gzipBase64,'base64')).toString('utf8');
const page1=read('005-india-page1-hop0.body'),page2=read('003-india-hop0.body'),detail=read('006-detail-100705896768-hop0.body');
test('native India pagination reconciles15 and14 rows against29',()=>{const a=parsePage(page1,1),b=parsePage(page2,2);assert.equal(a.total,29);assert.equal(a.rows.length,15);assert.equal(b.rows.length,14);assert.equal(new Set([...a.rows,...b.rows].map(x=>x.publicId)).size,29)});
test('missing total, wrong page and repeated page cannot mean verified zero',()=>{assert.throws(()=>parsePage(page1.replace(/data-total-results="29"/g,''),1));assert.throws(()=>parsePage(page1,2));assert.throws(()=>parsePage('{}',1))});
test('full native role retains duties and qualifications, exact apply identity and unknown original publication',()=>{const row=parsePage(page1,1).rows[0],job=parseRole(detail,row,'2026-10-22T00:00:00.000Z');assert.equal(job.jobId,'210391');assert.equal(job.nativeEmployer,'HALLIBURTON');assert.equal(job.originalPublicationDate,null);assert.equal(job.nativeDatePosted,'2026-10-21');assert.equal(job.closingDate,null);assert.match(job.jobDescription,/minimum of 5 years/);assert.match(job.jobDescription,/Account Manager III/);assert.match(job.jobDescription,/Equal Opportunity Employer/);assert.equal(job.jobDescription,document(job.nativeDescriptionHTML).text(document(job.nativeDescriptionHTML).root));assert.equal(new URL(job.applyUrl).searchParams.get('company'),'HALprod')});
test('native country contradictions are excluded',()=>{const row=parsePage(page1,1).rows[0];assert.equal(parseRole(detail.replace('"addressCountry":"IN"','"addressCountry":"US"'),row,'2026-10-22T00:00:00.000Z'),null)});
test('missing native full description and application mismatch fail closed',()=>{const row=parsePage(page1,1).rows[0];assert.throws(()=>parseRole(detail.replace(/"description":"(?:[^"\\]|\\.)*"/, '"description":""'),row,'2026-10-22T00:00:00.000Z'));assert.throws(()=>parseRole(detail.replaceAll('company=HALprod','company=WRONG'),row,'2026-10-22T00:00:00.000Z'))});
test('upstream error propagates without producing an authoritative empty array',async()=>{await assert.rejects(runNative({fetchText:async()=>{throw new Error('HTTP503')}}),/HTTP503/)});

test('native title whitespace is normalized without changing identity',()=>{const row=parsePage(page1,1).rows[0];assert.equal(parseRole(detail.replace('"title":"Account Manager II- III"','"title":"Account  Manager II- III"'),row,'2026-10-22T00:00:00.000Z').title,row.title)});

test('native JD role-placement conflict is excluded despite India structured address',()=>{const row=parsePage(page2,2).rows[0];assert.equal(parseRole(read('021-detail-100160884832-hop0.body'),row,'2026-10-22T00:00:00.000Z'),null)});
test('complete native main JD preserves all conditions and branded sections exactly',()=>{const row=parsePage(page2,2).rows.find(r=>r.publicId==='96467954784');const html=read('031-detail-96467954784-hop0.body'),j=parseRole(html,row,'2026-10-22T00:00:00.000Z');const raw=JSON.parse(html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1]);const d=document(raw.description);assert.equal(j.nativeDescriptionHTML,raw.description);assert.deepEqual(j.nativeJobPosting,raw);assert.equal(j.jobDescription,d.text(d.root));assert.equal(j.sourceDescription,j.jobDescription);assert.match(j.jobDescription,/Why Landmark/);assert.match(j.jobDescription,/Equal Opportunity Employer/);assert.match(j.jobDescription,/Compensation Information/)});

const receipts=fixture.records;
const clock=receipts.map(r=>r.completedAt).sort().at(-1);
const replayFetch=mutate=>{const calls=[];return {calls,fetchText:async url=>{calls.push(url);let r=receipts.find(r=>r.requestedURL===url);if(url.endsWith('/1269750/2/1')&&calls.filter(x=>x===url).length>1)r=receipts.find(r=>r.id==='035-closure-page1');if(!r||r.status!==200||r.error)throw Error('Unmapped replay URL '+url);const text=read(r.hops.at(-1).bodyFile);return mutate?mutate(url,text,calls):text}}};
test('the full replay reconciles both pages and reports the location conflict separately', async () => {
  const replay = replayFetch()
  const jobs = await runNative({ fetchText: replay.fetchText, now: clock })
  assert.equal(jobs.length, 28)
  assert.equal(new Set(jobs.map(job => job.jobId)).size, 28)
  assert.ok(jobs.every(job => job.sourceListingComplete === false && job.sourceScopeComplete === false
    && job.originalPublicationDate === null && job.scrapedAt === clock))
  assert.ok(!jobs.some(job => job.jobId === '209986'))
  const evidence = jobs[Symbol.for('jobverify.inventory-evidence')]
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, 29)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.pagesFetched, 4)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.excludedLocationConflicts.length, 1)
  assert.equal(replay.calls.length, 37)
  assert.equal(replay.calls.filter(url => url.endsWith('/1269750/2/2')).length, 2)
  assert.ok(!replay.calls.some(url => /successfactors|apply/i.test(url)))
})

function worksiteComparison() {
  const conflictHTML = read('021-detail-100160884832-hop0.body')
  const model = document(conflictHTML).nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .map(node => JSON.parse(node.raw)).find(item => item['@type'] === 'JobPosting')
  const { mirrorURL, referenceURL, referenceRequisitionId } = REVIEWED_BENGALURU_POSTING
  const address = model.jobLocation[0].address
  const addressHTML = ['addressLocality', 'addressRegion', 'addressCountry', 'postalCode'].map(key =>
    `<meta itemprop="${key}" content="${address[key]}">`).join('')
  const mirrorHTML = `<link rel="canonical" href="${mirrorURL}"><main itemtype="https://schema.org/JobPosting">
    <span itemprop="address">${addressHTML}</span><h1 itemprop="title">${model.title}</h1>
    <meta itemprop="datePosted" content="2026-10-20"><meta itemprop="hiringOrganization" content="Halliburton">
    <div itemprop="description">${model.description}</div>
    <a class="apply" href="/talentcommunity/apply/1426742900/?locale=en_US">Apply</a></main>`
  const parsedDescription = document(model.description)
  const sharedText = parsedDescription.text(parsedDescription.root)
    .match(/engineering capability in Oslo, and these roles are part of building a permanent, locally-owned engineering organization[^.!?]{0,100}\./)[0]
  const referenceDescription = `<p>${sharedText.replace('locally-owned', 'locally owned')}</p>
    <h2>Location</h2><p>Wergelandsveen 1, Oslo, 0167, Norway</p><h2>Job Details</h2><p>Requisition Number: ${referenceRequisitionId}</p>`
  const referenceHTML = `<link rel="canonical" href="${referenceURL}"><div class="ats-description">${referenceDescription}</div>
    <script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', url: referenceURL,
      identifier: { value: referenceRequisitionId }, hiringOrganization: { name: 'HALLIBURTON' },
      jobLocation: [{ address: { addressLocality: 'Oslo', addressCountry: 'NO' } }], description: referenceDescription })}</script>`
  return { conflictHTML, mirrorHTML, referenceHTML }
}

test('the reconciled India roster includes the posting with a corroborated Bengaluru office', async () => {
  const replay = replayFetch()
  const { mirrorHTML, referenceHTML } = worksiteComparison()
  const { mirrorURL, referenceURL } = REVIEWED_BENGALURU_POSTING
  const comparablePages = new Map([[mirrorURL, mirrorHTML], [referenceURL, referenceHTML]])
  const comparisons = []
  const fetchText = (url, options) => {
    if (!comparablePages.has(url)) return replay.fetchText(url, options)
    assert.equal(options.exact, true)
    comparisons.push(url)
    return comparablePages.get(url)
  }
  const jobs = await runNative({ fetchText, now: clock })
  assert.deepEqual(comparisons, [mirrorURL, referenceURL])
  assert.equal(jobs.length, 29)
  const recovered = jobs.find(job => job.jobId === '209986')
  assert.equal(recovered.city, 'Bengaluru')
  assert.equal(recovered.sourceCountryEvidence.mirrorPublishedDay, '2026-10-20')
  assert.equal(recovered.nativeDatePosted, '2026-09-04')
  assert.equal(recovered.sourceCountryEvidence.referenceRequisitionId, '211891')
  assert.equal(jobs[Symbol.for('jobverify.inventory-evidence')].status, 'complete-inventory')
  assert.ok(jobs.every(job => job.sourceListingComplete && job.lifecycleCleanupAllowed === false))
})

test('a different mirrored requisition or a site-specific Oslo assignment still holds the posting', () => {
  const row = parsePage(page2, 2).rows[0]
  const { conflictHTML, mirrorHTML, referenceHTML } = worksiteComparison()
  assert.equal(parseRole(conflictHTML, row, clock, { mirrorHTML: mirrorHTML.replaceAll('209986', '209987'), referenceHTML }), null)
  assert.equal(parseRole(conflictHTML.replaceAll('Role Overview', 'This position is based in Oslo. Role Overview'), row,
    clock, { mirrorHTML, referenceHTML }), null)
})
test('later-page error rejects whole scrape after earlier listing success',async()=>{const r=replayFetch((url,body)=>{if(url.endsWith('/1269750/2/2'))throw Error('HTTP502 page2');return body});await assert.rejects(runNative({fetchText:r.fetchText,now:clock}),/HTTP502 page2/)});
test('a temporarily unavailable detail preserves the other verified roles after both closing pages match', async () => {
  const failedId = '99527939168'
  const replay = replayFetch((url, body) => {
    if (url.endsWith('/' + failedId)) throw Object.assign(Error('HTTP 503 detail'), { status: 503 })
    return body
  })
  const jobs = await runNative({ fetchText: replay.fetchText, now: clock })
  assert.equal(jobs.length, 27)
  assert.ok(jobs.every(job => job.publicId !== failedId && job.sourceListingComplete === false))
  const inventory = jobs[Symbol.for('jobverify.inventory-evidence')]
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.closingInventoryMatches, true)
  assert.equal(jobs.nativeCollectionEvidence.excludedLocationConflicts.length, 1)
  assert.deepEqual(jobs.nativeCollectionEvidence.detailFailures.map(({ id, status, kind }) => ({ id, status, kind })), [
    { id: failedId, status: 503, kind: 'temporary-detail-failure' },
  ])
})

test('terminal detail access failures stop before visiting further roles or closing pages', async () => {
  const deniedId = '99527939168'
  const replay = replayFetch((url, body) => {
    if (url.endsWith('/' + deniedId)) throw Object.assign(Error('HTTP 429 detail'), { status: 429 })
    return body
  })
  await assert.rejects(runNative({ fetchText: replay.fetchText, now: clock }), error => error.status === 429)
  assert.ok(replay.calls.at(-1).endsWith('/' + deniedId))
  assert.equal(replay.calls.filter(url => url.endsWith('/1269750/2/1')).length, 1)
})
test('missing country count and closure drift cannot create authoritative empty inventory',async()=>{const missing=replayFetch((url,body)=>url.endsWith('/search-jobs')?body.replace('data-count="29" data-display="India"','data-display="India"'):body);await assert.rejects(runNative({fetchText:missing.fetchText,now:clock}),/count/);const drift=replayFetch((url,body,calls)=>url.endsWith('/1269750/2/1')&&calls.filter(x=>x===url).length>1?body.replaceAll('data-total-results="29"','data-total-results="30"'):body);await assert.rejects(runNative({fetchText:drift.fetchText,now:clock}),/Pagination|changed/)});
test('a change on Halliburton’s second closing page rejects the inventory', async () => {
  const replay = replayFetch((url, body, calls) => url.endsWith('/1269750/2/2') && calls.filter(read => read === url).length === 2
    ? body.replace('data-current-page="2"', 'data-current-page="1"') : body)
  await assert.rejects(runNative({ fetchText: replay.fetchText, now: clock }), /Pagination or India facet drift/)
})
test('missing public date stays unknown and modified date is never substituted',()=>{const row=parsePage(page1,1).rows[0],modified=detail.replace('"datePosted":"2026-10-21"','"dateModified":"2026-10-21"');const j=parseRole(modified,row,clock);assert.equal(j.nativeDatePosted,null);assert.equal(j.postingDate,null);assert.equal(j.postedAt,null);assert.equal(j.originalPublicationDate,null)});

test('valid future public date is preserved and rejected by unchanged publishing filter',()=>{const row=parsePage(page1,1).rows[0];const j=parseRole(detail.replace('"datePosted":"2026-10-21"','"datePosted":"2099-10-21"'),row,clock);assert.equal(j.nativeDatePosted,'2099-10-21');assert.equal(j.postedAt,'2099-10-21T00:00:00.000Z');const expr=buildPublicJobLifecycleDateScope(new Date(clock)).$expr;const evaluate=value=>{if(value instanceof Date)return value;if(typeof value==='string'&&value.startsWith('$'))return j[value.slice(1)]==null?null:new Date(j[value.slice(1)]);if(Array.isArray(value))return value.map(evaluate);if(value&&typeof value==='object'){if(value.$ifNull){const [a,b]=value.$ifNull.map(evaluate);return a??b}if(value.$and)return value.$and.every(evaluate);if(value.$lte){const [a,b]=value.$lte.map(evaluate);return a<=b}if(value.$gte){const [a,b]=value.$gte.map(evaluate);return a>=b}}return value};assert.equal(evaluate(expr),false)});

test('the registered provider requires current India roster evidence and forbids cleanup', async () => {
  const { getScraperCatalog } = await import('../../scraper-support/providers/index.js')
  const [provider, ...duplicates] = getScraperCatalog().filter(row => row.source === 'halliburton')
  assert.equal(duplicates.length, 0)
  assert.equal(provider.atsPlatform, 'halliburton-talentbrew-official-native-html')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.modulePath, /halliburton\.workday[\\/]script\.js$/)
})

test('distinct public posts cannot silently reuse one native requisition',async()=>{const duplicate=replayFetch((url,body)=>url.endsWith('/99527939168')?body.replaceAll('210968','210391'):body);await assert.rejects(runNative({fetchText:duplicate.fetchText,now:clock}),/Duplicate native requisition/)});

test('native text decodes each text node once and ignores inert role evidence',()=>{const d=document('<p>&amp;lt;engineer&amp;gt;</p><template><p>Hidden role</p></template><script>Hidden script</script>');assert.equal(d.text(d.root),'&lt;engineer&gt;')});
