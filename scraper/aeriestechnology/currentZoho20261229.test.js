import assert from 'node:assert/strict'
import test from 'node:test'

import { AERIES_NATIVE_EMPLOYER, AERIES_ZOHO_BOARD, AERIES_ZOHO_CLIENT, aeriesZohoRoleUrl, hasAeriesZohoDetailUrl, hasAeriesZohoHandoff, readAeriesZohoRoster } from './currentZoho20261229.js'
import { CORPORATE } from './nativeContract.js'
import { runNativeAeries } from './nativeRun.js'

const corporate = `<title>Careers - Aeries Technology</title><link rel="canonical" href="${CORPORATE}">
  <a href="${AERIES_ZOHO_BOARD}">Explore Career Opportunities</a>`
const opening = { id: '865365000003681232', Posting_Title: 'Sr. Revenue Operations Analyst', Country: 'India',
  City: 'Pune', State: 'Maharashtra', Publish: true, Is_Locked: false, Keep_on_Career_Site: false }
const carrier = (id, value) => `<input type="hidden" id="${id}" value="${JSON.stringify(value).replace(/"/g, '&quot;')}">`
const authority = {
  org_info: { id: '865365000000570328', company_name: AERIES_NATIVE_EMPLOYER,
    website: 'https://www.aeriestechnology.com/', type: 'internal', hide_company_name: false },
  page_id: '865365000000570405', list_url: AERIES_ZOHO_BOARD, page_name: 'Careers', source: 'CareerSite',
  date_format: 'MM/dd/yyyy', employee_portal: false, portal_user: { is_loggedin: false },
}
const board = (rows, meta = authority) => `<title>Jobs at PeoplePlus</title>
  <script type="text/javascript" src="${AERIES_ZOHO_CLIENT}"></script>
  ${carrier('meta', meta)}${carrier('jobs', rows)}`

test('Aeries requires its exact declared public board and organization before mapping role URLs', () => {
  assert.ok(hasAeriesZohoHandoff(corporate))
  assert.ok(!hasAeriesZohoHandoff(corporate.replace('<a href=', '<template><a href=')))
  assert.ok(!hasAeriesZohoHandoff(corporate.replace('Careers - Aeries Technology', 'Careers - Other Employer')))

  const rows = readAeriesZohoRoster(board([opening]))
  assert.equal(rows[0].id, opening.id)
  assert.equal(aeriesZohoRoleUrl(rows[0]), `${AERIES_ZOHO_BOARD}/${opening.id}/Sr-Revenue-Operations-Analyst?source=CareerSite`)
  assert.throws(() => readAeriesZohoRoster(board([opening, opening])), /roster identities changed/)
  const otherEmployer = { ...authority, org_info: { ...authority.org_info, company_name: 'Another Employer' } }
  assert.throws(() => readAeriesZohoRoster(board([opening], otherEmployer)), /employer or exact public page identity changed/)
})

test('Aeries stops a current portal challenge without calling the historical board or native APIs', async () => {
  const requests = []
  await assert.rejects(runNativeAeries({
    fetchImpl: async (url, init) => {
      requests.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      const html = url === CORPORATE ? corporate : '<title>Just a moment...</title>'
      return Object.defineProperty(new Response(html, { status: 200, headers: { 'content-type': 'text/html' } }), 'url', { value: url })
    },
  }), { abortRetries: true, failureKind: 'blocked_or_access_denied', requestedUrl: AERIES_ZOHO_BOARD, status: 200 })
  assert.deepEqual(requests, [CORPORATE, AERIES_ZOHO_BOARD])
})

test('Aeries accepts the observed server slug normalization within the same role and publisher URL', () => {
  const requested = aeriesZohoRoleUrl({ ...opening, Posting_Title: 'Team Lead - Resupply' })
  const canonical = `${AERIES_ZOHO_BOARD}/${opening.id}/Team-Lead-Resupply?source=CareerSite`
  assert.equal(hasAeriesZohoDetailUrl(requested, canonical), true)
  assert.equal(hasAeriesZohoDetailUrl(requested, requested), true)
  assert.equal(hasAeriesZohoDetailUrl(requested, canonical.replace(opening.id, '865365000003674626')), false)
  assert.equal(hasAeriesZohoDetailUrl(requested, canonical.replace('careers.aeriestechnology.com', 'jobs.example.com')), false)
  assert.equal(hasAeriesZohoDetailUrl(requested, canonical.replace('CareerSite', 'OtherSource')), false)
})
