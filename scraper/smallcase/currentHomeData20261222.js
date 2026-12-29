import { createHash } from 'node:crypto'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { need } from './currentFacts20261120.js'

// The About page embeds an unrelated loan product's whole Redux configuration.
// Only its observed rate text and update timestamp vary under this contract;
// the complete remaining literal model is still pinned, including all URLs.
export function normalizeHomeLoanMetadata(raw) {
  need(typeof raw === 'string' && raw.length <= 200000, 'reviewed home literal data bound')
  let model
  try { model = readLiteralModel(raw).value }
  catch { need(false, 'reviewed home literal data malformed or duplicated') }
  need(model?.page === '/about', 'reviewed About data identity changed')
  const config = model?.props?.reduxState?.loanReducer?.lamfConfig
  const meta = config?.seoMeta?.[1]
  need(Array.isArray(config?.seoMeta) && meta?.id === 2 && meta.label === 'default'
    && meta.url === 'https://www.smallcase.com/credit/loan-against-mutual-funds', 'reviewed unrelated loan metadata identity changed')
  need(['title', 'ogTitle', 'description'].every(key => typeof meta[key] === 'string'), 'reviewed loan metadata text types changed')
  const titlePattern = /^Loan Against Mutual Funds Online \| ((?:0|[1-9]\d?)(?:\.\d{1,2})?)% p\.a\. Interest \| LAMF$/
  const descriptionPattern = /^Get online loan against mutual funds \(LAMF\) at ((?:0|[1-9]\d?)(?:\.\d{1,2})?)% p\.a\. interest rate\. Quick disbursals\. Zero prepayment charges\. Apply MF loan online\.$/
  const title = titlePattern.exec(meta.title), og = titlePattern.exec(meta.ogTitle), description = descriptionPattern.exec(meta.description)
  need(title && og && description && title[1] === og[1] && title[1] === description[1]
    && Number(title[1]) > 0 && Number(title[1]) < 100, 'reviewed loan metadata text or shared rate changed')
  const updated = config.updated_at
  need(typeof updated === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(updated)
    && Number.isFinite(Date.parse(updated)) && new Date(updated).toISOString() === updated, 'reviewed loan metadata timestamp changed')
  meta.title = meta.title.replace(title[1] + '%', '<reviewed-loan-rate>%')
  meta.ogTitle = meta.ogTitle.replace(og[1] + '%', '<reviewed-loan-rate>%')
  meta.description = meta.description.replace(description[1] + '%', '<reviewed-loan-rate>%')
  config.updated_at = '<reviewed-loan-metadata-update-time>'
  return createHash('sha256').update(JSON.stringify(model)).digest('hex')
}