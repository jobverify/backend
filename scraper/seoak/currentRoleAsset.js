import { parse } from 'acorn'

const member = (value, property) => value?.type === 'MemberExpression' && !value.computed
  && value.property.name === property

const readRoleStream = document => {
  const fragments = []
  for (const script of document.nodes(node => node.tag === 'script' && !node.attrs.src
    && (!node.attrs.type || ['text/javascript', 'application/javascript', 'module'].includes(node.attrs.type))
    && node.raw?.includes('bootstrap.rsc') && node.raw.includes('vinext.navigationRuntime'))) {
    const program = parse(script.raw, { ecmaVersion: 'latest' })
    for (const statement of program.body) {
      const call = statement.expression
      if (call?.type !== 'CallExpression' || !member(call.callee, 'push') || !member(call.callee.object, 'rsc')
        || call.arguments.length !== 1 || typeof call.arguments[0].value !== 'string') continue
      const stream = call.callee.object.object
      if (stream.type !== 'AssignmentExpression' || stream.operator !== '??=' || !member(stream.left, 'rsc')
        || !member(stream.left.object, 'bootstrap')) continue
      const runtime = stream.left.object.object
      if (runtime.type !== 'AssignmentExpression' || runtime.operator !== '??=') continue
      const key = runtime.left
      if (key.type !== 'MemberExpression' || !key.computed || key.object.name !== 'self'
        || key.property.type !== 'CallExpression' || !member(key.property.callee, 'for')
        || key.property.callee.object.name !== 'Symbol' || key.property.arguments.length !== 1
        || key.property.arguments[0].value !== 'vinext.navigationRuntime') continue
      fragments.push(call.arguments[0].value)
    }
  }
  return fragments.join('')
}

const reference = (value, prefix) => {
  if (typeof value !== 'string' || !value.startsWith(prefix)) return null
  const id = value.slice(prefix.length)
  return /^[\da-f]+$/.test(id) ? id : null
}

// The careers page binds its active role component through the inline Flight tree.
// Imports from other components, including the application panel, are outside this read.
export const declaredCurrentRoleAsset = (document, pageUrl) => {
  try {
    const records = new Map()
    for (const line of readRoleStream(document).split('\n')) {
      const record = line.match(/^([\da-f]+):(.*)$/)
      if (!record) continue
      if (records.has(record[1])) return null
      records.set(record[1], record[2])
    }
    const resolve = (value, prefix) => records.get(reference(value, prefix))
    const root = JSON.parse(records.get('0'))
    if (root.__route !== 'route:/careers' || root.__srcPage?.join('/') !== 'careers/page') return null
    const page = JSON.parse(resolve(root['page:/careers'], '$L'))
    const wrappers = Array.isArray(page) && page.filter(element => Array.isArray(element)
      && element[0] === '$' && element[1] === 'div' && element[3]?.className === 'footer-support-container')
    if (wrappers?.length !== 1) return null
    const child = wrappers[0][3].children
    if (!Array.isArray(child) || child[0] !== '$') return null
    const binding = resolve(child[1], '$L')
    if (!binding?.startsWith('I[')) return null
    const [moduleId, dependencies, exportName] = JSON.parse(binding.slice(1))
    if (typeof moduleId !== 'string' || !/^[\da-f]+$/.test(moduleId)
      || exportName !== 'default' || !Array.isArray(dependencies)) return null
    const paths = dependencies.filter(value => reference(value, '$'))
      .map(value => JSON.parse(resolve(value, '$')))
    if (paths.some(value => typeof value !== 'string')) return null
    const modules = paths.filter(value => value.startsWith('m/'))
    if (modules.length !== 1) return null
    const [file] = modules[0].slice(1).split('\n')
    if (!paths.includes('p' + file) || !/^\/_next\/static\/chunks\/[a-z\d_-]+\.js$/i.test(file)) return null
    return { url: new URL(file, pageUrl).href, moduleId }
  } catch {
    return null
  }
}
