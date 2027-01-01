import { normalizeCity } from "../../scraper-support/utils/cityNormalizer.js";
import { INDIA_OR_ABROAD_LOCATION_LABEL, INDIA_OR_ABROAD_LOCATION_REGEX,
  INDIA_WIDE_LOCATION_LABEL, INDIA_WIDE_LOCATION_REGEX } from "./jobLocations.js";

const normalizeWhitespace = (value) => String(value ?? "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/\s+/g, " ")
  .trim();

export const normalizeJobSearchKey = (value) => {
  const normalized = normalizeWhitespace(value).toLowerCase();
  return normalized || null;
};

export const normalizeJobSearchKeyList = (values = []) => {
  const sourceValues = Array.isArray(values) ? values : [values];

  return [...new Set(
    sourceValues
      .map((value) => normalizeJobSearchKey(value))
      .filter(Boolean),
  )];
};

export const buildJobSearchKeys = (job = {}) => {
  const locationValues = [
    job.city,
    job.location,
    ...(Array.isArray(job.locations) ? job.locations : []),
  ];

  const hasIndiaWideLocation = locationValues.some((value) => INDIA_WIDE_LOCATION_REGEX.test(normalizeWhitespace(value)));
  const hasIndiaOrAbroadLocation = locationValues.some((value) => INDIA_OR_ABROAD_LOCATION_REGEX.test(normalizeWhitespace(value)));
  return {
    companyKey: normalizeJobSearchKey(job.company),
    cityKey: normalizeJobSearchKey(job.city),
    locationKeys: normalizeJobSearchKeyList([
      ...locationValues,
      ...locationValues.map(normalizeCity),
      ...(hasIndiaWideLocation ? [INDIA_WIDE_LOCATION_LABEL, "India"] : []),
      ...(hasIndiaOrAbroadLocation ? [INDIA_OR_ABROAD_LOCATION_LABEL, "India"] : []),
    ]),
  };
};
