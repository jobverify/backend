// Reviewed native count-only drift. This never establishes inventory completeness.
const stable = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item)
const keys = (value, expected) => value && typeof value === 'object' && !Array.isArray(value)
  && stable(Object.keys(value).sort()) === stable([...expected].sort())
const fields = ['category', 'city', 'state', 'country', 'cf_remote_type', 'cf_job_family',
  'employment_type', 'cf_custom_mapping', 'cf_business_segment']
const searchKeys = ['params', 'isCustomRoute', 'totalJob', 'isLoading', 'jobs', 'similarJobs', 'triggerSearch', 'facets']
const facetKeys = ['alias', 'field', 'facet_field_keyvalue', 'search_enabled']
const bucketKeys = ['original_value', 'custom_value', 'doc_count']
const projection = (search, phase) => ({...search, totalJob: null, facets: null,
  ...(phase === 'pagination' ? {jobs: null, params: {...search.params, page_number: null}} : {})})

export const compareGeVernovaInventory = (opening, closing, {phase}) => {
  if (!['pagination', 'closing'].includes(phase) || !keys(opening, searchKeys) || !keys(closing, searchKeys)
    || !Array.isArray(opening.jobs) || !Array.isArray(closing.jobs)
    || !Number.isSafeInteger(opening.totalJob) || !Number.isSafeInteger(closing.totalJob)
    || opening.totalJob < opening.jobs.length || closing.totalJob < closing.jobs.length
    || stable(projection(opening, phase)) !== stable(projection(closing, phase))) return null
  const delta = closing.totalJob - opening.totalJob
  if (!delta || !Array.isArray(opening.facets) || !Array.isArray(closing.facets)
    || opening.facets.length !== fields.length || closing.facets.length !== fields.length) return null
  let changed = false
  for (let index = 0; index < fields.length; index++) {
    const before = opening.facets[index], after = closing.facets[index]
    if (!keys(before, facetKeys) || !keys(after, facetKeys) || before.field !== fields[index]
      || stable({...before, facet_field_keyvalue: null}) !== stable({...after, facet_field_keyvalue: null})) return null
    const buckets = (facet, total) => {
      if (!Array.isArray(facet.facet_field_keyvalue)) return null
      const rows = facet.facet_field_keyvalue
      if (!rows.every(row => keys(row, bucketKeys) && typeof row.original_value === 'string'
        && typeof row.custom_value === 'string' && Number.isSafeInteger(row.doc_count)
        && row.doc_count >= 0 && row.doc_count <= total)) return null
      const identity = row => stable([row.original_value, row.custom_value])
      if (new Set(rows.map(identity)).size !== rows.length) return null
      return ['city', 'state'].includes(facet.field) ? [...rows].sort((a, b) => identity(a).localeCompare(identity(b))) : rows
    }
    const left = buckets(before, opening.totalJob), right = buckets(after, closing.totalJob)
    if (!left || !right || left.length !== right.length) return null
    for (let position = 0; position < left.length; position++) {
      if (stable({...left[position], doc_count: null}) !== stable({...right[position], doc_count: null})) return null
      const difference = right[position].doc_count - left[position].doc_count
      if (difference && (Math.sign(difference) !== Math.sign(delta) || Math.abs(difference) > Math.abs(delta))) return null
      changed ||= difference !== 0
    }
  }
  return changed ? {kind: 'native-total-and-facet-count-drift'} : null
}
