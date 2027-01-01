import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'

import { captureActiveHiringScope, createCurrentSourceScope } from '../shared/kekaCurrentSourceScope.js'

const url = 'https://employer.example/about-us'
const kekaRootUrl = 'https://employer.keka.com/careers/'
const earlier = `<a href="${kekaRootUrl}">Jobs</a><p>Our work</p>`
const reviewed = `<style>.heading{color:navy}</style><a href="${kekaRootUrl}">Jobs</a><p>About our work</p>`
const changedLink = reviewed.replace(kekaRootUrl, 'https://other.keka.com/careers/')
const capture = html => captureActiveHiringScope(html, url)
const digest = html => createHash('sha256').update(JSON.stringify(capture(html))).digest('hex')
const runScope = () => createCurrentSourceScope({ kekaRootUrl, baselines: { [url]: capture(earlier) },
  reviewedPageScopeHashes: { [url]: [digest(reviewed)] } })

test('an exact reviewed publisher revision qualifies when repeated at closing', () => {
  for (const snapshot of [earlier, reviewed]) {
    const scope = runScope()
    scope.observe(url, snapshot)
    scope.observe(url, snapshot)
    assert.equal(scope.gaps.size, 0)
  }
})

test('switching between approved publisher revisions during a run holds the scope', () => {
  const scope = runScope()
  scope.observe(url, reviewed)
  scope.observe(url, earlier)
  assert.ok(scope.gaps.has(`changed-active-activeTextSha256:${url}`))
})

test('an altered recruiting link cannot inherit a reviewed publisher revision', () => {
  const scope = runScope()
  scope.observe(url, changedLink)
  assert.ok(scope.gaps.has(`changed-active-links:${url}`))
  assert.ok(scope.gaps.has('additional-ats:https://other.keka.com/careers/'))
})
