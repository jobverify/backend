// Synthetic protocol controls for the Zee unit tests.
export const CONTROL_JOB_ID = 880001

export function makeNativeControls() {
  const organization = {
    id: 5045,
    name: 'Zee',
    registered_name: 'ZEE Entertainment Enterprises Ltd.',
    subdomain: 'zee',
    career_page_subdomain: 'zee',
    career_page: { organization_id: 5045, hosting_type: 'SKILLATE' },
  }
  const row = {
    id: CONTROL_JOB_ID,
    organization_id: 5045,
    title: 'SDE-III',
    code: '880001',
    location: 'Bangalore',
    office: { country: 'India', city: 'Bangalore', location: 'Bangalore Tech Hub', name: 'Bangalore Tech Hub', state: 'Karnataka' },
    job_status: 'OPEN',
    created_on: Date.parse('2026-10-14T09:30:00.000Z'),
    description_external: '<p>Synthetic listing summary.</p>',
  }
  const record = {
    ...row,
    is_active: true,
    is_published: true,
    is_deleted: false,
    description_external: '<p>Develop iOS features in Swift and maintain automated tests.</p>',
    skills_and_expertise_external: '<p>Mobile software design.</p>',
  }
  const page = (route, query, entity) => ({
    page: route, query, assetPrefix: '/careers', isFallback: false,
    props: { pageProps: { organization, preview: false, isIframe: false, ...entity } },
  })
  return {
    listing: page('/jobs', {}, { jobsData: { count: 1, rows: [row] } }),
    detail: page('/job', { id: String(CONTROL_JOB_ID) }, { job: record }),
  }
}
