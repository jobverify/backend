import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'

import {
  createExpleoScraper,
  extractIndiaJobsRootUrl,
  hasOfficialCareersPageSignal,
  INDIA_JOBS_ROOT_URL,
  OFFICIAL_CAREERS_PAGE_URL,
  SEARCH_WRAPPER_URL,
} from './script.js'

const packet = JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/current-careers-publisher-20261129.json.gz', import.meta.url))))
const original = Buffer.from(packet.bodyBase64, 'base64')
const currentHTML = original.toString('utf8')
const head = '<head><title>Expleo | Career : Grow Your Skills and Potential</title><link rel="canonical" href="https://careers.expleo.com/en/"></head>'
const headings = '<h1>Careers</h1><h2>Your dream job might be waiting for you!</h2>'
const india = '<a href="https://expleo-jobs-in-en.icims.com/" target="_blank"><span>India</span></a>'
const publisher = (body = headings + india) => '<!doctype html><html>' + head + '<body>' + body + '</body></html>'

test('the complete original current publisher retains its digest and declares the same India root', () => {
  assert.equal(packet.bodyComplete, true)
  assert.equal(packet.status, 200)
  assert.equal(packet.finalUrl, OFFICIAL_CAREERS_PAGE_URL)
  assert.equal(original.length, packet.bodyBytes)
  assert.equal(createHash('sha256').update(original).digest('hex'), packet.bodySHA256)
  assert.equal(hasOfficialCareersPageSignal(currentHTML), true)
  assert.equal(extractIndiaJobsRootUrl(currentHTML), INDIA_JOBS_ROOT_URL)
})

test('nested text and repeated responsive anchors preserve one exact India destination', () => {
  assert.equal(hasOfficialCareersPageSignal(publisher(headings + india + india)), true)
  assert.equal(extractIndiaJobsRootUrl(publisher()), INDIA_JOBS_ROOT_URL)
})

test('each current publisher identity field is required', () => {
  const valid = publisher()
  for (const changed of [
    valid.replace('Expleo | Career : Grow Your Skills and Potential', 'Other employer'),
    valid.replace('rel="canonical"', 'rel="alternate"'),
    valid.replace('https://careers.expleo.com/en/', 'https://careers.expleo.com/fr/'),
    valid.replace('<h1>Careers</h1>', '<h1>News</h1>'),
    valid.replace('Your dream job might be waiting for you!', 'Current news'),
    valid.replace(india, ''),
    valid.replace('</head>', '<link rel="canonical" href="https://careers.expleo.com/en/"></head>'),
  ]) assert.equal(hasOfficialCareersPageSignal(changed), false)
})

test('inert publisher facts cannot declare an India handoff', () => {
  for (const [open, close] of [
    ['<template>', '</template>'], ['<noscript>', '</noscript>'],
    ['<script>', '</script>'], ['<!--', '-->'], ['<object>', '</object>'],
    ['<div hidden>', '</div>'], ['<div inert>', '</div>'],
    ['<div aria-hidden="true">', '</div>'], ['<div style="display:none">', '</div>'],
  ]) {
    const value = open + publisher() + close
    assert.equal(hasOfficialCareersPageSignal(value), false)
    assert.equal(extractIndiaJobsRootUrl(value), null)
  }
})

test('ambiguous or altered India destinations remain closed', () => {
  for (const url of [
    INDIA_JOBS_ROOT_URL + '?country=India', INDIA_JOBS_ROOT_URL + '#jobs',
    'https://user@expleo-jobs-in-en.icims.com/',
    'https://expleo-jobs-fr-fr.icims.com/', '/jobs',
  ]) {
    const value = publisher(headings + india.replace(INDIA_JOBS_ROOT_URL, url))
    assert.equal(hasOfficialCareersPageSignal(value), false)
    assert.equal(extractIndiaJobsRootUrl(value), null)
  }
  const conflict = publisher(headings + india + '<a href="https://example.org/">India</a>')
  assert.equal(hasOfficialCareersPageSignal(conflict), false)
  assert.equal(extractIndiaJobsRootUrl(conflict), null)
})

test('a link handler cannot substitute for a static India delegation', () => {
  const value = publisher(headings + india.replace(' target=', ' onclick="return false" target='))
  assert.equal(hasOfficialCareersPageSignal(value), false)
  assert.equal(extractIndiaJobsRootUrl(value), null)
})

test('inert legacy wording cannot lend publisher identity to an unrelated active link', () => {
  const legacy = '<title>Expleo | Career : Grow Your Skills and Potential</title>'
    + '<h2>Search jobs in your country</h2><h2>Everything you are. <br>Anything you want to be.</h2>'
  for (const [open, close] of [['<template>', '</template>'], ['<script>', '</script>'], ['<!--', '-->']]) {
    assert.equal(hasOfficialCareersPageSignal(open + legacy + close + india), false)
  }
})

test('the current publisher advances only to the unchanged reviewed native wrapper', async () => {
  const calls = []
  const boundary = new Error('NATIVE_WRAPPER_NOT_CAPTURED')
  const scraper = createExpleoScraper({ fetchText: async url => {
    calls.push(url)
    if (url === OFFICIAL_CAREERS_PAGE_URL) return currentHTML
    throw boundary
  } })
  await assert.rejects(scraper.run(), error => error === boundary)
  assert.deepEqual(calls, [OFFICIAL_CAREERS_PAGE_URL, SEARCH_WRAPPER_URL])
})
