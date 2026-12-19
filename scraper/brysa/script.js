import {runCurrentBrysa} from './currentNative20261206.js'

export const SOURCE='brysa'
export const COMPANY='Brysa'
export const HOMEPAGE_URL='https://brysa.ai/'
export const ABOUT_URL='https://brysa.ai/about-us'
export const CONTACT_URL='https://brysa.ai/contact-us'
export const CAREERS_URL='https://null.zohorecruit.eu/jobs/Careers'

export const createBrysaScraper=()=>({run:runCurrentBrysa})
export const run=options=>runCurrentBrysa(options)
