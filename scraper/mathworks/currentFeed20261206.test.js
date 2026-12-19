import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createMathworksScraper, extractJobDetail, extractJobsFromFeed, RSS_FEED_URL } from './script.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-feed-20261206.json.gz', import.meta.url))))
const [feed, detail] = fixture.responses.map(row => Buffer.from(row.rawBodyBase64, 'base64').toString('utf8'))
const firstItem = [...feed.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(match => match[0]).find(item => item.includes('<country>IN</country>'))
const oneItemFeed = item => feed.replace(/<item>[\s\S]*<\/item>/, item)

test('current structured feed returns all 30 distinct India requisitions', () => {
  const jobs = extractJobsFromFeed(feed)
  assert.equal(jobs.length, 30)
  assert.equal(new Set(jobs.map(job => job.jobId)).size, 30)
  assert.ok(jobs.every(job => job.country === 'India'))
  assert.equal(jobs[0].title, 'Senior Security Assurance Engineer - Cloud Security')
  assert.equal(jobs[0].city, 'Bangalore')
  assert.equal(jobs[0].location, 'Bangalore, India')
})

test('native feed preserves summary, responsibilities and both qualification sections without fabricated dates', () => {
  const [job] = extractJobsFromFeed(oneItemFeed(firstItem))
  assert.equal(job.department, 'Software Process Engineering')
  assert.match(job.jobDescription, /passionate about leading security engineering/)
  assert.match(job.jobDescription, /Perform ongoing audits on cloud infrastructure/)
  assert.match(job.minimumQualification, /bachelor's degree and 6 years/)
  assert.match(job.preferredQualification, /Experience with software development processes/)
  assert.equal(job.postingDate, null)
  assert.equal(job.closingDate, null)
  assert.equal(job.employmentType, null)
})

test('equivalent duplicate feed records collapse to one requisition', () => {
  assert.equal(extractJobsFromFeed(oneItemFeed(firstItem + firstItem)).length, 1)
})

test('conflicting duplicate requisition geography prevents a silently incomplete feed', () => {
  const foreignCopy = firstItem.replace('IN-Bangalore', 'US-Bangalore').replace('<country>IN</country>', '<country>US</country>')
  assert.throws(() => extractJobsFromFeed(oneItemFeed(firstItem + foreignCopy)), /conflicting duplicate/i)
})

test('structured country is authoritative and conflicts with locationName are rejected', () => {
  assert.throws(() => extractJobsFromFeed(oneItemFeed(firstItem.replace('<country>IN</country>', '<country>US</country>'))), /country|location/i)
})

test('missing structured country cannot become an accepted empty feed', () => {
  assert.throws(() => extractJobsFromFeed(oneItemFeed(firstItem.replace('<country>IN</country>', ''))), /country|location/i)
})

test('foreign native country remains foreign when its description mentions India', () => {
  const foreign = firstItem.replace('IN-Bangalore', 'US-Bangalore').replace('<country>IN</country>', '<country>US</country>').replace('<summary>', '<summary>India cooperation ')
  assert.deepEqual(extractJobsFromFeed(oneItemFeed(foreign)), [])
})

test('feed identity and native role URL must agree', () => {
  assert.throws(() => extractJobsFromFeed(oneItemFeed(firstItem.replace('<id>37960</id>', '<id>12345</id>'))), /identity|id/i)
  assert.throws(() => extractJobsFromFeed(oneItemFeed(firstItem.replace('https://in.mathworks.com/', 'https://other.example/'))), /url|host/i)
})

test('malformed XML and non-feed documents cannot silently become empty inventories', () => {
  assert.throws(() => extractJobsFromFeed('<html>Challenge</html>'), /feed|rss/i)
  assert.throws(() => extractJobsFromFeed(feed.replace('</channel>', '')), /xml|feed/i)
})

test('current detail retains published opening and closing dates and normalizes the country suffix', () => {
  const job = extractJobDetail(detail)
  assert.equal(job.postingDate, '2026-12-01')
  assert.equal(job.closingDate, '2027-12-05')
  assert.equal(job.city, 'Bangalore')
  assert.equal(job.location, 'Bangalore, India')
  assert.equal(job.employmentType, 'Full-time')
})

test('detail enrichment rejects a different native requisition', () => {
  const [job] = extractJobsFromFeed(oneItemFeed(firstItem))
  assert.throws(() => extractJobDetail(detail.replace('37960-VKAT', '12345-VKAT'), job), /identity|requisition/i)
})

test('existing detail enrichment executes against the two actual retained responses', async () => {
  const calls = []
  const jobs = await createMathworksScraper({maxJobs: 1}).run({fetchText: async url => {
    calls.push(url)
    const index = fixture.responses.findIndex(row => row.requestedUrl === url)
    assert.notEqual(index, -1, 'No invented native detail responses')
    return [feed, detail][index]
  }, now: () => '2026-12-06T00:00:00.000Z'})
  assert.deepEqual(calls, [RSS_FEED_URL, fixture.responses[1].requestedUrl])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, '37960')
  assert.equal(jobs[0].postingDate, '2026-12-01')
  assert.equal(jobs[0].closingDate, '2027-12-05')
})
