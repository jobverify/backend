import assert from 'node:assert/strict'
import test from 'node:test'

import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { projectAuthorVisibility } from './nativeVisibility.js'

function visibleLinks(css) {
  const html = `<html><body>
    <a href="/jobs" class="jobs">Explore opportunities</a>
    <a href="/details" data-state="route::paused">View details</a>
  </body></html>`
  const document = projectAuthorVisibility(readNativeDocument(html), '<style>' + css + '</style>')
  return document.nodes(node => node.tag === 'a').map(node => node.attrs.href)
}

test('scrollbar and generated content styles preserve the originating link and its ancestors', () => {
  assert.deepEqual(visibleLinks(`
    body::-webkit-scrollbar { display: none }
    .jobs::before { opacity: 0 }
    .jobs:first-letter { visibility: hidden }
  `), ['/jobs', '/details'])
})

test('direct element and quoted attribute selectors still hide their matching links', () => {
  assert.deepEqual(visibleLinks('[data-state="route::paused"] { display: none }'), ['/jobs'])
  assert.deepEqual(visibleLinks('.jobs { visibility: hidden }'), ['/details'])
})
