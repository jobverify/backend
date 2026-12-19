// Pure synthetic HTML boundary edits; no shared fixture or network acquisition.
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { appData } from '../../scraper-support/native-sources/declaredAshby/nativeData.js'

export const mutateHTML = (page, change) => {
  let html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
  const doc = readNativeDocument(html), scripts = doc.nodes(node => node.tag === 'script' && !node.attrs.src)
  const appScript = scripts.find(node => /^\s*window\.__appData\s*=/.test(node.raw || ''))
  const data = appScript ? appData(doc) : null
  const schemas = scripts.filter(node => node.attrs.type === 'application/ld+json').map(node => ({ node, value: JSON.parse(node.raw) }))
  change(data, schemas.map(item => item.value))
  if (appScript) html = html.replace(appScript.raw, 'window.__appData = ' + JSON.stringify(data).replaceAll('</script', '<\\/script') + ';')
  for (const schema of schemas) html = html.replace(schema.node.raw, JSON.stringify(schema.value).replaceAll('</script', '<\\/script'))
  return { ...page, bodyBase64: Buffer.from(html).toString('base64') }
}
