// src/lib/datasets.js
// Centralized location for all dataset URLs and versions
// This file is imported by both the client app AND Node.js scripts (precalculate-nederland.js)

// Current dataset version
export const DATASET_VERSION = '20261209';

// Config Portal base URL. Eigen domein i.p.v. *.vercel.app: overheidsnetwerken
// (o.a. het ministerie van I&W) blokkeren vercel.app, waardoor de config-fetch
// daar faalde en het dashboard een "500 Internal Error" toonde.
// Sinds 10 dec 2026 op cas-platform.com (was buurtdashboard-config.cas-platform.nl).
export const CONFIG_PORTAL_URL = "https://buurtdashboard-config-portal.cas-platform.com";

// S3 base URL for preconnect
export const S3_BASE_URL = "https://buurtdashboard-data.fsn1.your-objectstorage.com";

// Config mode: 'dev' or 'published' (default)
// VITE_ prefix ensures the variable is available at build time
// This value is baked into the bundle during build
// Uses optional chaining for Node.js compatibility (precalculate-nederland.js)
export const CONFIG_MODE = (typeof import.meta.env !== 'undefined' && import.meta.env.VITE_CONFIG_MODE) || (typeof process !== 'undefined' && process.env?.VITE_CONFIG_MODE) || 'published';

// Helper to build config portal URLs
export const buildConfigCsvUrl = (slug, configMode) =>
  `${CONFIG_PORTAL_URL}/api/config/${slug}/csv?mode=${configMode}`;

export const buildConfigJsonUrl = (slug, configMode) =>
  `${CONFIG_PORTAL_URL}/api/config/${slug}/json?mode=${configMode}`;

// GeoJSON URLs (fallback, can be overridden by config portal)
// Al vereenvoudigd met simplify(0.000001) via scripts/simplify-buurt-topojson.js.
// De client hoeft dat dus niet meer te doen - dat kostte een geheugenpiek van
// ruim 230 MB en schoot het tabblad op iOS af.
export const BUURT_GEOJSON_URL = `${S3_BASE_URL}/buurtdashboard-KEA/geojsondata/Buurt2024_presimplified.json.gz`;
export const MUNICIPALITY_JSON_URL = `${S3_BASE_URL}/buurtdashboard-KEA/geojsondata/gemeentes.json`;

// Buurtgegevens per gemeente, gegenereerd met scripts/split-csv-per-gemeente.js.
// Het dashboard toont één gemeente tegelijk; de landelijke CSV in één keer inladen
// kostte ruim 220 MB geheugen en liet iOS Safari het tabblad afschieten.
export const PER_MUNICIPALITY_CSV_BASE = `${S3_BASE_URL}/buurtdashboard-KEA/csvdata/per-gemeente-20261209`;

export const buildMunicipalityCsvUrl = (municipalityCode) =>
  `${PER_MUNICIPALITY_CSV_BASE}/${municipalityCode}.csv.gz`;

// Dashboard config slugs
export const DASHBOARD_SLUGS = {
  default: 'default-nl',
  dordrecht: 'dordrecht'
};


// Fetch dashboard config from config portal (includes csv_data_url, data_download_url, etc.)
export async function fetchDashboardConfig(configParam = 'default') {
  const slug = DASHBOARD_SLUGS[configParam] || DASHBOARD_SLUGS.default;
  const url = buildConfigJsonUrl(slug, CONFIG_MODE);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch dashboard config: ${response.status}`);
  }

  return response.json();
}

// Indicators config URLs (built with config mode)
export const DEFAULT_INDICATORS_CONFIG_URL = buildConfigCsvUrl('default-nl', CONFIG_MODE);
export const DORDRECHT_INDICATORS_CONFIG_URL = buildConfigCsvUrl('dordrecht', CONFIG_MODE);
