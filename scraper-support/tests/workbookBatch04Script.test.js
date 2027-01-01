import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import dedicatedProviders from '../providers/providerExtensions/zz-002-dedicated-backfill.json' with { type: 'json' }
import { generateCompanyCoverageReport, getCompanyAliasMap } from '../providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const currentDir = fileURLToPath(new URL('.', import.meta.url))
const BATCH_04_PROVIDER_SOURCES = [
  'nectarbits',
  'netmeds',
  'neuralgarage',
  'neuropixel',
  'nomuraindia',
  'openprise',
  'orbo',
  'optymyzeindia',
  'outgrow',
  'panasonicindiadigital',
  'paramai',
  'pebble',
  'photomathindia',
  'piramaleswasthya',
  'piramalpharmadigital',
  'qburstindia',
  'quicko',
  'quiklyz',
  'quicksell',
  'rategain',
  'redcliffelabs',
  'revv',
  'sahamati',
  'sastasundar',
  'securonixindia',
  'selfscribe',
  'simpliwork',
  'skitai',
  'slanglabs',
  'smartshift',
]
const manifest = {
  companies: [
    ...BATCH_04_PROVIDER_SOURCES.map(
      (source) => dedicatedProviders.find((provider) => provider.source === source)?.companyName ?? source,
    ),
    'Plum',
    'Saarthi AI',
    'Sattva',
  ],
}
const ALIAS_ONLY_SOURCES = new Set(['plumhq', 'saarthi', 'sattvamedia'])
const CURRENT_RUNTIME_PROVIDER_SOURCES = new Set([
  'nectarbits',
  'neuralgarage',
  'optymyzeindia',
  'outgrow',
  'paramai',
  'piramaleswasthya',
  'quicko',
  'quiklyz',
  'quicksell',
  'rategain',
  'revv',
  'sahamati',
  'sastasundar',
])
const LIVE_DRIFT_SENSITIVE_PROVIDER_SOURCES = new Set([
  'nectarbits',
  'netmeds',
  'neuropixel',
  'orbo',
  'panasonicindiadigital',
  'pebble',
  'photomathindia',
  'piramalpharmadigital',
  'qburstindia',
  'selfscribe',
  'smartshift',
])

const loadBatch04Providers = () => {
  const report = generateCompanyCoverageReport({
    csvText: `${manifest.companies.join('\n')}\n`,
    catalog: getScraperCatalog(),
    aliasMap: getCompanyAliasMap(),
  })

  return report.matched
    .filter(({ source }) => !ALIAS_ONLY_SOURCES.has(source))
    .map(({ source }) => dedicatedProviders.find((provider) => provider.source === source))
}

// Match the positive native fixture used by registerCurrentRecruitmentContract.
// Both public entry points must extract its role while retaining unknown scope.
const currentRecruitmentFixture = (provider, country = 'IN') => {
  const root = new URL(/myworkdayjobs|smartrecruiters|ashbyhq|greenhouse|lever\.co|breezy\.hr|workable\.com/i.test(provider.companyCareerPage)
    ? provider.officialHomepageUrl : provider.companyCareerPage)
  root.search = ''; root.hash = ''; root.pathname = root.pathname.replace(/\/$/, '') + '/jobs/native-test-role'
  const roleURL = root.href
  const description = '<p>Design and operate production software services, investigate distributed system failures, review API contracts and collaborate with the engineering team on reliable delivery.</p>'
  const record = { '@type': 'JobPosting', identifier: { value: provider.source + '-native-1' }, title: 'Software Engineer',
    hiringOrganization: { name: provider.companyName }, url: roleURL, description,
    jobLocation: { address: { ...(country ? { addressCountry: country } : {}), addressLocality: 'Bengaluru' } }, datePosted: '2026-10-30' }
  return { roleURL, description, options: {
    now: () => '2026-11-03T10:00:00Z', maxPages: 4,
    fetchPage: async url => ({ status: 200, url, html: url === roleURL
      ? '<h1>Software Engineer</h1>' + description + '<script type="application/ld+json">' + JSON.stringify(record) + '</script>'
      : '<h1>Careers</h1><a href="' + roleURL + '">Open job</a>' }),
    fetchJson: () => assert.fail('The current first-party fixture did not advertise a native API'),
  } }
}

const assertIncompleteInventory = jobs => {
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
}

test('workbook batch 04 company-local providers are registered in the dedicated manifest', () => {
  const providers = loadBatch04Providers()

  assert.equal(Array.isArray(providers), true)
  assert.equal(providers.length, BATCH_04_PROVIDER_SOURCES.length)
  assert.ok(providers.every(Boolean))
})

test('historical unregistered Nomura snapshot helper retains its compatibility empty result', async () => {
  const modulePath = path.resolve(currentDir, '../../scraper/nomuraindia/verifiedCareersEmptyState.js')
  const module = await import(pathToFileURL(modulePath).href)

  assert.deepEqual(await module.run(), [])
  assert.deepEqual(await module.createVerifiedCareersEmptyStateScraper().run(), [])
})

test('workbook batch 04 scripts stay fail-closed and never fabricate jobs', async context => {
  context.mock.method(globalThis, 'fetch', () => assert.fail('Workbook fixtures must not make uncontrolled HTTP requests'))
  const scrapers = buildScrapers()

  for (const provider of loadBatch04Providers()) {
    const hydratedProvider = hydrateProviderCatalogEntry(provider)
    const modulePath = path.isAbsolute(hydratedProvider.modulePath)
      ? hydratedProvider.modulePath
      : path.resolve(currentDir, hydratedProvider.modulePath)
    const module = await import(pathToFileURL(modulePath).href)
    const scraper = scrapers.find((item) => item.name === hydratedProvider.source)

    assert.ok(scraper, `Expected scraper registration for ${hydratedProvider.source}`)
    assert.equal(scraper.provider.companyName, hydratedProvider.companyName)
    if (hydratedProvider.source === 'nomuraindia') {
      // The genuine 298-response registered-source fixture exercises this live
      // reader. The old manifest remains historical compatibility input here.
      assert.equal(scraper.provider.verifiedPublicJobCount, null)
      assert.equal(scraper.provider.sourceScopeComplete, false)
      assert.equal(scraper.provider.lifecycleCleanupAllowed, false)
      continue
    }
    if (hydratedProvider.source === 'securonixindia') {
      assert.equal(scraper.provider.atsPlatform, 'bamboohr')
      assert.equal(scraper.provider.zeroResultPolicy, 'evidence-required')
      assert.equal(scraper.provider.verifiedPublicJobCount, null)
      assert.equal(scraper.provider.verifiedIndiaJobCount, null)
      assert.equal(module.DISPOSITION, 'declared-bamboohr-public-board')
      continue
    }
    if (hydratedProvider.source === 'simpliwork') {
      assert.equal(scraper.provider.parser, 'custom-script')
      assert.equal(module.DISPOSITION, 'current-own-SSR-partial-publications')
      const home = 'https://simpliwork.com/'
      const careers = home + 'careers/'
      const pages = {
        [home]: '<title>Simpliwork</title><link rel="canonical" href="' + home + '">'
          + '<a href="' + careers + '">CAREERS</a>',
        [careers]: '<title>Careers | Simpliwork</title><link rel="canonical" href="' + careers + '">'
          + '<div class="career-job"><h5 class="et_pb_toggle_title">Operations Manager</h5>'
          + '<div class="et_pb_toggle_content"><p>Location: Bengaluru</p><p>Manage site operations.</p>'
          + '<a href="mailto:careers@simpliwork.com">Apply Now</a></div></div>',
      }
      const jobs = await scraper.run({
        requestIntervalMs: 0,
        fetchImpl: async url => {
          assert.ok(pages[url], 'Simpliwork should only read the declared pages')
          return Object.defineProperty(new Response(pages[url], { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
            'url', { value: url })
        },
      })
      assert.deepEqual(jobs.map(job => [job.title, job.country, job.location, job.sourceDetailComplete]),
        [['Operations Manager', 'India', 'Bengaluru', false]])
      assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
      assertIncompleteInventory(jobs)
      continue
    }
    if (CURRENT_RUNTIME_PROVIDER_SOURCES.has(hydratedProvider.source)) {
      assert.equal(scraper.provider.verifiedPublicJobCount, null)
      assert.equal(scraper.provider.verifiedIndiaJobCount, null)
      assert.equal(scraper.provider.sourceScopeComplete, false)
      assert.equal(scraper.provider.lifecycleCleanupAllowed, false)
      assert.equal(scraper.provider.parser, 'runtime-verified-recruitment')
      assert.equal(scraper.provider.zeroResultPolicy, 'evidence-required')
      assert.equal(module.DISPOSITION, 'runtime-verified-recruitment')
      for (const execute of [options => module.run(options), options => scraper.run(options)]) {
        const fixture = currentRecruitmentFixture(scraper.provider)
        const jobs = await execute(fixture.options)
        assert.equal(jobs.length, 1, `Expected current native extraction for ${hydratedProvider.source}`)
        assert.equal(jobs[0].company, scraper.provider.companyName)
        assert.equal(jobs[0].source, hydratedProvider.source)
        assert.equal(jobs[0].title, 'Software Engineer')
        assert.equal(jobs[0].country, 'India')
        assert.equal(jobs[0].applyUrl, fixture.roleURL)
        assert.equal(jobs[0].sourceDescription, fixture.description)
        assert.equal(jobs[0].postingDate, '2026-10-30')
        assert.equal(jobs[0].sourceDetailComplete, true)
        assert.equal(jobs[0].sourceScopeComplete, false)
        assert.equal(jobs[0].sourceListingComplete, false)
        assert.equal(jobs[0].lifecycleCleanupAllowed, false)
        assertIncompleteInventory(jobs)
        const unresolved = await execute(currentRecruitmentFixture(scraper.provider, null).options)
        assert.deepEqual(unresolved, [], `Unresolved native country must not become an India job for ${hydratedProvider.source}`)
        assertIncompleteInventory(unresolved)
      }
      continue
    }
    if (['openprise', 'skitai'].includes(hydratedProvider.source)) {
      assert.equal(scraper.provider.zeroResultPolicy, 'evidence-required')
      assert.equal(scraper.provider.verifiedInventoryStatus, 'complete-inventory')
      assert.ok(scraper.provider.verifiedPublicJobCount >= scraper.provider.verifiedIndiaJobCount)
      assert.ok(scraper.provider.verifiedIndiaJobCount > 0)
      continue
    }
    if (hydratedProvider.source === 'redcliffelabs' || hydratedProvider.source === 'slanglabs') {
      assert.equal(scraper.provider.backfillMode, 'live-parser')
      assert.equal(scraper.provider.lifecycleCleanupAllowed, false)
      assert.equal(module.CAREERS_URL, hydratedProvider.companyCareerPage)
      continue
    }
    const publicCount = ['netmeds', 'smartshift'].includes(hydratedProvider.source) ? null : 0
    assert.equal(scraper.provider.verifiedPublicJobCount, publicCount, hydratedProvider.source)
    if (publicCount == null) {
      assert.equal(scraper.provider.verifiedIndiaJobCount, null)
      assert.equal(scraper.provider.sourceScopeComplete, false)
      assert.equal(scraper.provider.lifecycleCleanupAllowed, false)
    }
    if (LIVE_DRIFT_SENSITIVE_PROVIDER_SOURCES.has(hydratedProvider.source)) continue

    assert.deepEqual(
      await module.run(),
      [],
      `Expected ${hydratedProvider.source} module to return []`,
    )
    assert.deepEqual(
      await scraper.run(),
      [],
      `Expected ${hydratedProvider.source} registered scraper to return []`,
    )
  }
})

test('registered Securonix reads the current BambooHR roster and returns only roles with an India worksite', async () => {
  const { BAMBOOHR_EMBED_URL, CAREERS_URL, SOURCE } = await import('../../scraper/securonixindia/script.js')
  const origin = 'https://securonix.bamboohr.com'
  const clientUrl = origin + '/js/embed.js'
  const roles = [
    { id: 1941, name: 'Site Reliability Engineer', location: 'Pune, Maharashtra (Hybrid)', country: 'India', city: 'Pune', state: 'Maharashtra' },
    { id: 1957, name: 'Sales Development Representative', location: 'Plano, TX (Hybrid)', country: 'United States', city: 'Plano', state: 'TX' },
  ]
  const pages = {
    [CAREERS_URL]: '<title>Careers at Securonix | Join a Leader in AI-Driven Cybersecurity</title>'
      + '<meta property="og:url" content="' + CAREERS_URL + '">'
      + '<div id="BambooHR" data-domain="securonix.bamboohr.com" data-version="1.0.0" data-departmentid=""></div>'
      + '<script src="' + clientUrl + '"></script>',
    [clientUrl]: "const url = '/jobs/embed2.php?version=' + encodeURIComponent(version) + '&format=json';",
    [BAMBOOHR_EMBED_URL]: JSON.stringify({
      version: '1.0.0',
      success: true,
      labels: { heading: 'Open Positions', blankStateTitle: 'We currently have no open positions.' },
      departments: [{
        id: 22309,
        label: 'Operations',
        positions: roles.map(({ id, name, location }) => ({ id, name, location, url: origin + '/careers/' + id })),
      }],
    }),
  }
  for (const role of roles) {
    const url = origin + '/careers/' + role.id
    pages[url] = '<meta property="og:site_name" content="Securonix">'
      + '<meta property="og:url" content="' + url + '"><meta property="og:title" content="' + role.name + '">'
    pages[url + '/detail'] = JSON.stringify({
      result: {
        jobOpening: {
          jobOpeningShareUrl: url,
          jobOpeningName: role.name,
          jobOpeningStatus: 'Open',
          location: { addressCountry: role.country, city: role.city, state: role.state },
          description: '<p>Work with the operations team to deliver services to customers.</p>',
          departmentId: '22309',
          departmentLabel: 'Operations',
          employmentStatusLabel: 'Full-Time',
          datePosted: '2026-12-10',
        },
        formFields: { firstName: { isRequired: true }, lastName: { isRequired: true }, email: { isRequired: true } },
      },
    })
  }
  const scraper = buildScrapers().find(item => item.name === SOURCE)
  const jobs = await scraper.run({ fetchText: async url => pages[url] })
  assert.deepEqual(jobs.map(job => [job.jobId, job.country, job.location, job.remoteStatus, job.postingDate]),
    [['1941', 'India', 'Pune, Maharashtra, India', 'Hybrid', '2026-12-10']])
  assert.equal(jobs[0].jobDescription, 'Work with the operations team to deliver services to customers.')
  assert.equal(jobs[0].applyUrl, origin + '/careers/1941')
  assert.equal(readInventoryEvidence(jobs)?.status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs)?.indiaFacetCount, 1)
  assert.equal(readSourceObservationEvidence(jobs, SOURCE)?.observedVacancyCount, 2)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
