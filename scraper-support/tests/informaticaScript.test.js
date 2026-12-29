import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildScrapers } from '../providers/index.js'

const fixturesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures/informatica',
)

const salesforceJobsShellHtml = readFileSync(
  path.join(fixturesDir, 'salesforce-jobs-shell.html'),
  'utf8',
)

const loadInformaticaModule = async () => {
  try {
    return await import('../../scraper/informatica/script.js')
  } catch {
    assert.fail('Expected Informatica scraper module at ../../scraper/informatica/script.js')
  }
}

test('registered Informatica rejects a redirect that changes the declared employer search', async () => {
  const { CAREERS_URL } = await loadInformaticaModule()
  const calls = []
  await assert.rejects(buildScrapers().find(source => source.name === 'informatica').run({ async fetchImpl(url, init) {
    calls.push([url, init.method, init.redirect, init.credentials])
    const location = 'https://careers.salesforce.com/en/jobs/?search=another-employer&pagesize=20#results'
    const response = new Response(null, { status: 301, headers: { location } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }), /exact public Informatica Careers handoff changed/)
  assert.deepEqual(calls, [[CAREERS_URL, 'GET', 'manual', 'omit']])
})

test('registered Informatica stops on the original denial along the declared handoff', async () => {
  const { CAREERS_URL, REDIRECT_TARGET_URL } = await loadInformaticaModule()
  const calls = []
  const legacyRequested = REDIRECT_TARGET_URL.split('#')[0]
  await assert.rejects(buildScrapers().find(source => source.name === 'informatica').run({ async fetchImpl(url) {
    calls.push(url)
    const response = url === CAREERS_URL ? new Response(null, { status: 301, headers: { location: REDIRECT_TARGET_URL } })
      : new Response(null, { status: 403 })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }), error => error.httpStatus === 403 && error.failureKind === 'blocked_or_access_denied'
    && error.responseUrl === legacyRequested && error.nativeCollectionEvidence.lifecycleCleanupAllowed === false)
  assert.deepEqual(calls, [CAREERS_URL, legacyRequested])
})

test('Informatica validates the verified careers redirect into the Salesforce jobs shell', async () => {
  const informatica = await loadInformaticaModule()

  assert.equal(informatica.SOURCE, 'informatica')
  assert.equal(informatica.COMPANY, 'Informatica')
  assert.equal(informatica.CAREERS_URL, 'https://www.informatica.com/about-us/careers.html')
  assert.equal(
    informatica.REDIRECT_TARGET_URL,
    'https://careers.salesforce.com/en/jobs/?search=informatica&pagesize=20#results',
  )
  assert.equal(informatica.hasVerifiedRedirectShell(salesforceJobsShellHtml), true)
  assert.equal(
    informatica.isVerifiedRedirectLocation(
      'https://careers.salesforce.com/en/jobs/?search=informatica&pagesize=20#results',
    ),
    true,
  )
})

test('Informatica returns no jobs while the official careers page remains a redirect-only Salesforce handoff', async () => {
  const informatica = await loadInformaticaModule()
  const requests = []

  const jobs = await informatica.createInformaticaScraper().run({
    fetchPage: async (url, options = {}) => {
      requests.push({ url, manualRedirect: options.manualRedirect === true })

      if (url === informatica.CAREERS_URL) {
        return {
          status: 301,
          url,
          headers: { location: informatica.REDIRECT_TARGET_URL },
          html: '',
        }
      }

      if (url === informatica.REDIRECT_TARGET_URL) {
        return {
          status: 200,
          url,
          headers: {},
          html: salesforceJobsShellHtml,
        }
      }

      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  assert.deepEqual(requests, [
    { url: informatica.CAREERS_URL, manualRedirect: true },
    { url: informatica.REDIRECT_TARGET_URL, manualRedirect: false },
  ])
  assert.deepEqual(jobs, [])
})

test('Informatica fails closed when the official redirect contract or redirected shell changes', async () => {
  const informatica = await loadInformaticaModule()

  await assert.rejects(
    informatica.createInformaticaScraper().run({
      fetchPage: async (url) => {
        if (url === informatica.CAREERS_URL) {
          return {
            status: 302,
            url,
            headers: {
              location: 'https://careers.salesforce.com/en/jobs/?search=tableau&pagesize=20#results',
            },
            html: '',
          }
        }

        throw new Error(`Unexpected URL: ${url}`)
      },
    }),
    /official careers redirect no longer matches the verified first-party surface/i,
  )

  await assert.rejects(
    informatica.createInformaticaScraper().run({
      fetchPage: async (url, options = {}) => {
        if (url === informatica.CAREERS_URL) {
          return {
            status: 301,
            url,
            headers: { location: informatica.REDIRECT_TARGET_URL },
            html: '',
          }
        }

        if (url === informatica.REDIRECT_TARGET_URL && !options.manualRedirect) {
          return {
            status: 200,
            url,
            headers: {},
            html: '<html><body><h1>Unexpected landing page</h1></body></html>',
          }
        }

        throw new Error(`Unexpected URL: ${url}`)
      },
    }),
    /redirected official jobs shell no longer matches the verified public surface/i,
  )
})
