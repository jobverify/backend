import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { LINKEDIN_COMPANY, SNAPDEAL_HOMEPAGE } from './currentLinkedIn.js'
import { createSnapdealScraper } from './script.js'

const linkedinCanonical = 'https://in.linkedin.com/company/snapdeal'
const employer = `<a href="${LINKEDIN_COMPANY}">Careers</a>`
const jsonLd = value => `<script type="application/ld+json">${JSON.stringify(value)}</script>`
const homepage = (link = employer) => `<html><head>
  <title>Online shopping for Men, Women &amp; Kids Fashion, Home Decor, lifestyle &amp; More</title>
  <link rel="canonical" href="https://www.snapdeal.com">
  ${jsonLd({ '@type': 'Organization', name: 'Snapdeal', url: SNAPDEAL_HOMEPAGE, sameAs: [linkedinCanonical] })}
  </head><body>${link}</body></html>`

function htmlReply(url, body, status = 200, headers = {}) {
  const result = new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

test('Snapdeal requires an active exact employer Careers declaration before visiting LinkedIn', async () => {
  for (const link of [`<template>${employer}</template>`, `${employer}<a href="https://example.test/">Careers</a>`]) {
    const requests = []
    await assert.rejects(createSnapdealScraper().run({ fetchImpl: async url => {
      requests.push(url)
      return htmlReply(url, homepage(link))
    } }), /Official Snapdeal homepage identity or active Careers link changed/)
    assert.deepEqual(requests, [SNAPDEAL_HOMEPAGE])
  }
})

test('Snapdeal requires the reciprocal profile and exact organization before the board read', async () => {
  const requests = []
  await assert.rejects(createSnapdealScraper().run({ fetchImpl: async url => {
    requests.push(url)
    if (url === SNAPDEAL_HOMEPAGE) return htmlReply(url, homepage())
    const otherCompany = `<html><head><title>Snapdeal | LinkedIn</title>
      <link rel="canonical" href="${linkedinCanonical}">
      ${jsonLd({ '@type': 'Organization', name: 'Snapdeal', url: linkedinCanonical, sameAs: 'http://www.snapdeal.com' })}
      </head><body><section data-entity-id="urn:li:organization:9870000"></section>
      <a href="https://www.linkedin.com/jobs/snapdeal-jobs-worldwide?f_C=2100709&amp;trk=top-card_top-card-primary-button-top-card-primary-cta">See jobs</a></body></html>`
    return htmlReply(url, otherCompany)
  } }), /Official Snapdeal LinkedIn identity or active See jobs declaration changed/)
  assert.deepEqual(requests, [SNAPDEAL_HOMEPAGE, LINKEDIN_COMPANY])
})

test('Snapdeal holds a LinkedIn sign-in redirect at the response that declared it', async () => {
  const requests = []
  const jobs = await createSnapdealScraper().run({ fetchImpl: async (url, init) => {
    requests.push(url)
    assert.equal(init.redirect, 'manual')
    if (url === SNAPDEAL_HOMEPAGE) return htmlReply(url, homepage())
    return htmlReply(url, null, 302, { location: 'https://www.linkedin.com/authwall' })
  } })
  assert.deepEqual(requests, [SNAPDEAL_HOMEPAGE, LINKEDIN_COMPANY])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).reason, 'snapdeal-linkedin-company-access-boundary-http-302')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyVerified, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
