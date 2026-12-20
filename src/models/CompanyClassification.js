import { Schema, model } from 'mongoose';
import { BUSINESS_MODELS, COMPANY_INDUSTRIES } from '../data/companyProfiles.js';

const schema = new Schema({
  _id: { type: String, required: true },
  name: String,
  domains: [String],
  identity: { type: String, required: true },
  classifierVersion: { type: String, required: true },
  businessModel: { type: String, enum: Object.keys(BUSINESS_MODELS), required: true },
  industry: { type: String, enum: Object.keys(COMPANY_INDUSTRIES), required: true },
  method: { type: String, enum: ['catalog', 'website-rules', 'name-rules', null], default: null },
  sourceUrl: { type: String, default: null },
  rules: [String],
  reason: String,
  reviewedAt: String,
  assessedAt: Date,
  websiteCheckedAt: Date,
  websiteAttemptedAt: Date,
  refreshedAt: { type: Date, required: true },
}, { strict: true, versionKey: false });

export default model('CompanyClassification', schema);
