import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {hasCurrentWidget} from './nativeJobs.js'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'

const fixture = JSON.parse(fs.readFileSync(new URL('./test-inputs/loader-carrier-20261208.json', import.meta.url), 'utf8'))
const current = fixture.html

test('recognizes the reviewed current lazy loader without executing publisher JavaScript', () => {
  assert.equal(fixture.kind, 'derived-portable-test-carrier-not-a-complete-publisher-response')
  assert.equal(hasCurrentWidget(current), true)
})

test('refuses foreign, altered, duplicated, hidden or relocated current declarations', () => {
  const doc = document(current)
  const loader = doc.nodes(node => node.tag === 'script' && /AUZMOR_HIRE_BASE_/.test(node.raw || ''))[0]
  const widget = doc.nodes(node => node.tag === 'div' && node.attrs.id === 'widget:careers')[0]
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')[0]
  const mutations = [
    current.replace("data_org='auzmor'", "data_org='foreign'"),
    current.replace('https://hire.api.auzmor.com/api/v1/', 'https://unrelated.invalid/api/v1/'),
    current.replace(loader.raw, loader.raw + ';'),
    current.replace(doc.outer(loader), doc.outer(loader).replace('<script ', '<script async ')),
    current.replace("data_org='auzmor'", "data_org='auzmor' data_org='foreign'"),
    current.replace('<body ', '<body onclick="return false" '),
    current.replace('</body>', '<div hidden>' + doc.outer(widget) + '</div></body>'),
    current.replace('</body>', '<div hidden>' + doc.outer(loader) + '</div></body>'),
    current.replace(doc.outer(loader), '').replace('</body>', doc.outer(loader) + '</body>'),
    current.replace(doc.outer(canonical), doc.outer(canonical).replace('<link ', '<link onload="return false" ')),
    current.replace('</body>', '<link hidden rel="canonical" href="https://unrelated.invalid/"></body>'),
    current.replace(doc.outer(widget), '<div hidden>' + doc.outer(widget) + '</div>'),
  ]
  for (const mutation of mutations) {
    assert.notEqual(mutation, current)
    assert.equal(hasCurrentWidget(mutation), false)
  }
})
