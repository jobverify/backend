import assert from 'node:assert/strict'
import test from 'node:test'
import { createSourceConfig, isAvanadeApplicationLink, ORIGIN } from './parser.js'

test('Avanade accepts the same native requisition with or without its Workday posting suffix', () => {
  const prefix = 'https://accenture.wd103.myworkdayjobs.com/AvanadeCareers/job/Bengaluru/Integration-Engineer_'
  const id = 'R00000017'
  assert.equal(isAvanadeApplicationLink(prefix + id + '/apply', id), true)
  assert.equal(isAvanadeApplicationLink(prefix + id + '-1/apply', id), true)
  for (const invalid of [
    prefix + 'R00000018-1/apply',
    prefix + id + '-2/apply',
    prefix + id + '-1/apply?source=unknown',
    prefix.replace('/AvanadeCareers/', '/OtherEmployer/') + id + '-1/apply',
  ]) assert.equal(isAvanadeApplicationLink(invalid, id), false, invalid)
})

test('Avanade recognizes the current advertised careers search bundle and the prior reviewed bundle', () => {
  const app = ORIGIN + '/_next/static/chunks/pages/_app-1234567890abcdef.js'
  const native = {
    locale: 'en',
    props: { pageProps: { site: { name: 'Avanade' }, layoutData: { sitecore: { route: { placeholders: [{
      JobDetails: { value: { href: '/en/career/job-details' } },
      cq: { value: '@job_item_type == ActiveJobs AND @joblanguageid == 1 AND @isignoredjob == 0' },
    }] } } } } },
  }
  for (const family of ['5163', '8245']) {
    const config = createSourceConfig()
    const bundle = ORIGIN + '/_next/static/chunks/' + family + '-1234567890abcdef.js'
    config.handoffs[1].verify('<script id="__NEXT_DATA__">' + JSON.stringify(native) + '</script>'
      + '<script src="' + app + '"></script><script src="' + bundle + '"></script>')
    assert.equal(config.handoffs[3].url, bundle)
    assert.doesNotThrow(() => config.validateURL(bundle))
  }
})
