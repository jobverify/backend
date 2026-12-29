import { createAgiloftIndiaScraper, runCurrentAgiloft } from './native.js'
export * from './native.js'
export const run = options => options?.fetchPage || options?.fetchJson
  ? createAgiloftIndiaScraper(options).run(options) : runCurrentAgiloft(options)
