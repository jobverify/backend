import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const board = 'blenheimchalcot'
const indiaBoard = 'blenheimchalcotindia'
const company = 'Blenheim Chalcot'
const api = 'https://boards-api.greenhouse.io/v1/boards'
const careersURL = 'https://blenheimchalcot.com/careers'
const moduleURL = 'https://blenheimchalcot.com/hubfs/hub_generated/module_assets/example/module_Job_Listings.min.js'
const now = '2026-10-22T09:00:00Z'
const listURL = `${api}/${board}/jobs?content=true`
const detailURL = id => `${api}/${board}/jobs/${id}?questions=false`
const indiaListURL = `${api}/${indiaBoard}/jobs?content=true`
const indiaDetailURL = id => `${api}/${indiaBoard}/jobs/${id}?questions=false`

function posting(id, business = company, office = 'Mumbai, India') {
  return {
    id,
    internal_job_id: id + 100,
    requisition_id: String(id),
    absolute_url: `https://job-boards.greenhouse.io/${board}/jobs/${id}`,
    company_name: company,
    title: 'Software Engineer',
    location: { name: 'Mumbai, India' },
    offices: [{ location: office }],
    metadata: [{ name: 'Business', value: business }],
    content: '<p>The role supports a software team in Mumbai. Key responsibilities include building and maintaining services, improving internal documentation, reviewing changes with teammates, and supporting production systems. Join our growing team at Agilisys to improve how we deliver projects.</p>',
    first_published: '2026-03-10T09:58:31-04:00',
    updated_at: '2026-09-15T06:04:16-04:00',
  }
}

function fixture() {
  const jobs = [
    posting(7699027), posting(6944022), posting(8068992, 'Fospha'),
    posting(8007068, company, 'London, United Kingdom'),
  ]
  const regional = {
    ...posting(8239023),
    company_name: 'Blenheim Chalcot India',
    absolute_url: `https://job-boards.greenhouse.io/${indiaBoard}/jobs/8239023`,
  }
  return new Map([
    [careersURL, `<div id="job-listings"></div><script src="${moduleURL}"></script>`],
    [moduleURL, `const primary = "${listURL}"; const india = "${indiaListURL}"; Promise.all([fetch(primary),fetch(india)]);`],
    [`${api}/${board}`, { name: company }],
    [listURL, { jobs: structuredClone(jobs), meta: { total: jobs.length } }],
    ...jobs.map(job => [detailURL(job.id), job]),
    [`${api}/${indiaBoard}`, { name: 'Blenheim Chalcot India' }],
    [indiaListURL, { jobs: [structuredClone(regional)], meta: { total: 1 } }],
    [indiaDetailURL(8239023), regional],
  ])
}

function harness(change = () => {}) {
  const bodies = fixture()
  change(bodies)
  const calls = []
  const fetchValue = async (url, options = {}) => {
    assert.equal(options.method || 'GET', 'GET')
    assert.ok(bodies.has(url), `unrecorded URL: ${url}`)
    calls.push(url)
    const value = bodies.get(url)
    if (value instanceof Error) throw value
    return structuredClone(value)
  }
  return { calls, run: () => run({ fetchJson: fetchValue, fetchText: fetchValue, now }) }
}
test('retains eligible roles from both declared and loaded Greenhouse boards', async () => {
  const h = harness(), jobs = await h.run()
  assert.equal(jobs.length, 4)
  assert.ok(h.calls.includes(listURL))
  assert.equal(h.calls.filter(url => url === indiaListURL).length, 2)
  assert.ok(!jobs.some(j => j.jobId === 8007068))
  const packaging = jobs.find(j => j.jobId === 7699027)
  assert.equal(packaging.postingDate, '2026-03-10T09:58:31-04:00')
  assert.equal(packaging.nativeUpdatedAt, '2026-09-15T06:04:16-04:00')
  assert.equal(packaging.nativeCreatedAt, null)
  assert.equal(packaging.company, company)
  assert.deepEqual(new Set(jobs.map(job => job.nativeBoard)), new Set([board, indiaBoard]))
  assert.equal(jobs.find(job => job.nativeBoard === indiaBoard).company, 'Blenheim Chalcot India')
  assert.equal(packaging.nativeLegalEmployer, null)
  assert.ok(packaging.nativePortfolioAssignments.some(a => a.name === 'Agilisys'))
  assert.equal(packaging.scrapedAt, now)
  const fospha = jobs.find(j => j.jobId === 8068992)
  assert.equal(fospha.nativeBusiness, 'Fospha')
  assert.ok(fospha.nativePortfolioAssignments.some(a => a.name === 'Fospha'))
  assert.ok(jobs.every(j => j.sourceDescription === j.jobDescription && j.sourceDetailComplete === true && !j.sourceListingComplete))
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.listingComplete, false)
  assert.match(evidence.reason, /country-conflict/)
  assert.equal(evidence.reportedTotal, 5)
})

test('both complete board lists verify India coverage once every native country is qualified', async () => {
  const jobs = await harness(bodies => { bodies.get(listURL).jobs.at(-1).location.name = 'London, United Kingdom' }).run()
  assert.equal(jobs.length, 4)
  assert.ok(jobs.every(job => job.sourceListingComplete))
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 4)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a named India URL that the publisher never loads cannot qualify the declared inventory', async () => {
  const h = harness(bodies => {
    bodies.set(moduleURL, `const primary = "${listURL}"; const parked = "${indiaListURL}"; fetch(primary);`)
  })
  const jobs = await h.run()
  assert.equal(jobs.length, 3)
  assert.ok(h.calls.every(url => !url.includes(indiaBoard)))
  assert.match(readInventoryEvidence(jobs).reason, /publisher-board-set-unresolved/)
})

test('a mismatched London office requires an explicit India worksite in the published role', async () => {
  const assignment = { id: 84251, name: 'Accelerate People', location: 'London, England, United Kingdom' }
  for (const employerConfirmsMumbai of [true, false]) {
    const h = harness(bodies => {
      const opening = bodies.get(indiaListURL).jobs[0]
      const detail = bodies.get(indiaDetailURL(8239023))
      opening.offices = detail.offices = [assignment]
      if (employerConfirmsMumbai) {
        opening.content = detail.content = '<p>Location: Mumbai, India (Andheri East)</p>'
          + '<p>Working within our Engineering Centre of Excellence in Mumbai.</p>' + opening.content
      }
    })
    const indiaJob = (await h.run()).find(job => job.nativeBoard === indiaBoard)
    if (employerConfirmsMumbai) {
      assert.equal(indiaJob.nativePublishedWorksiteEvidence, 'Location: Mumbai, India (Andheri East)')
      assert.equal(indiaJob.nativeOfficeLocationDiscrepancy, true)
      assert.deepEqual(indiaJob.nativeOfficesOriginal, [assignment])
    } else assert.equal(indiaJob, undefined)
  }
})
test('missing publication stays unknown; timestamp precision and raw update stay separate', async () => {
  const jobs = await harness(b => { delete b.get(detailURL(7699027)).first_published; b.get(detailURL(7699027)).application_deadline = '2026-12-03T20:15:30Z' }).run()
  const job = jobs.find(j => j.jobId === 7699027)
  assert.equal(job.postingDate, undefined)
  assert.equal(job.nativeFirstPublicationDate, null)
  assert.equal(job.nativeDateUnknown, true)
  assert.equal(job.nativeClosingDate, '2026-12-03T20:15:30Z')
  assert.equal(job.nativeClosingDatePrecision, 'instant')
})
for (const field of ['id','title','company_name','absolute_url','internal_job_id','requisition_id','metadata']) test(`rejects detail ${field} identity drift`, async () => {
  await assert.rejects(harness(b => { const d=b.get(detailURL(7699027)); d[field] = field==='metadata' ? [{name:'Business',value:'Unrelated'}] : field==='id'||field==='internal_job_id' ? 1 : 'Unrelated' }).run(), /identity|company|business|URL/i)
})
for (const field of ['first_published','application_deadline']) test(`rejects malformed ${field}`, async () => {
  await assert.rejects(harness(b => { b.get(detailURL(7699027))[field]='2026-02-31' }).run(), /date|precision/i)
})
for (const content of ['', '<p> </p>', '<p>About Blenheim Chalcot. We build ventures.</p>', 'Machine Learning placeholder description']) test(`rejects missing or non-role content: ${content.slice(0,22)}`, async () => {
  await assert.rejects(harness(b => { b.get(detailURL(7699027)).content=content }).run(), /description|content/i)
})
test(`rejects primary board upstream failure without partial success`, async () => { await assert.rejects(harness(b=>b.set(listURL,new Error('upstream HTTP 503'))).run(), /503/) })
test(`rejects primary board advertised total mismatch and continuation`, async () => {
  await assert.rejects(harness(b => { b.get(listURL).meta.total++ }).run(), /total|count|incomplete/i)
  await assert.rejects(harness(b => { b.get(listURL).meta.next='page2' }).run(), /pagination|continuation/i)
})
test('native errors with stale valid job fields are rejected', async () => { await assert.rejects(harness(b => { b.get(detailURL(7699027)).success=false }).run(), /upstream|error/i) })
test('listing company label cannot conflict with the verified native board', async()=>{
  await assert.rejects(harness(b=>{b.get(listURL).jobs[0].company_name='Unrelated'}).run(), /company|identity/i)
})
test('same internal requisition preserves distinct public posting IDs', async () => {
  const jobs=await harness(b=>{for(const id of [7699027,6944022]) {const l=b.get(listURL).jobs.find(j=>j.id===id),d=b.get(detailURL(id)); l.internal_job_id=d.internal_job_id=3384222;l.requisition_id=d.requisition_id='1469'}}).run()
  assert.ok(jobs.some(j=>j.jobId===7699027) && jobs.some(j=>j.jobId===6944022))
})
test('duplicate identical public postings deduplicate; conflicting postings fail', async () => {
  const mutation = b=>{const l=b.get(listURL);l.jobs.push(structuredClone(l.jobs[0]));l.meta.total++}
  assert.equal((await harness(mutation).run()).length,4)
  await assert.rejects(harness(b=>{mutation(b);b.get(listURL).jobs.at(-1).title='different'}).run(), /duplicate|identity/i)
})
test('additional foreign office cannot become India through provider default', async () => {
  const jobs=await harness(b=>{b.get(listURL).jobs.find(j=>j.id===7699027).offices.push({id:99,name:'Foreign office',location:'Toronto, Canada'})}).run()
  assert.ok(!jobs.some(j=>j.jobId===7699027))
  assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('an empty primary board preserves jobs on the declared India board', async () => {
  const jobs=await harness(b=>{b.set(listURL,{jobs:[],meta:{total:0}})}).run()
  assert.equal(jobs.length,1)
  assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
})
for(const field of ['active','published','is_published']) test(`rejects native ${field}=false with stale public fields`, async()=>{
  await assert.rejects(harness(b=>{b.get(detailURL(7699027))[field]=false}).run(), /public|visibility|status/i)
})
test('closure rejects listings that change after successful detail retrieval', async()=>{
  let once=false
  const bodies=fixture()
  const get=async url=>{const v=structuredClone(bodies.get(url));if(url===listURL){if(once)v.jobs[0].title+=' changed';once=true}return v}
  await assert.rejects(run({fetchJson:get,fetchText:get,now}), /changed|identity/i)
})
test('changed official corporate module and board label reject stale mappings', async () => {
  await assert.rejects(harness(b=>b.set(careersURL,'<div id="job-listings"></div>')).run(), /official|module|handoff/i)
  await assert.rejects(harness(b=>b.set(moduleURL, `const india = "${indiaListURL}"; fetch(india);`)).run(), /official module board handoff changed/)
  await assert.rejects(harness(b=>b.get(`${api}/${board}`).name='Unrelated').run(), /board|company/i)
})
