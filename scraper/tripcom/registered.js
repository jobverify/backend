import { createTripcomScraper } from './nativeInventory.js'

export const run = options => createTripcomScraper().run({ ...options, currentIndiaScope: true })
