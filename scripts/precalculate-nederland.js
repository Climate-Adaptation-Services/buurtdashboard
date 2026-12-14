#!/usr/bin/env node
/**
 * Pre-calculation script for Nederland (Netherlands) aggregate values
 *
 * This script:
 * 1. Fetches all necessary data (indicators config, CSV, GeoJSON)
 * 2. Processes indicators
 * 3. Calculates Nederland aggregate values (median or weighted average)
 * 4. Saves results to static/nederland-aggregates.json
 *
 * Run this script whenever dataset updates occur in data-urls.js
 * Usage: npm run precalculate-nederland
 */

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { dsvFormat } from 'd3-dsv';
import { gunzipSync, unzipSync, strFromU8 } from 'fflate';
import { feature } from 'topojson-client';

// "No data" marker values used in CSV files
// Houd in sync met NO_DATA_CODES in src/lib/utils/valueRetrieval.js
const NO_DATA_VALUES = [-9999, -9995, -9991, -99997];

// Geaggregeerde indicatoren waarbij een lege cel '0%' betekent en niet 'onbekend'.
// Bij 'Maximale overstromingsdiepte' heeft een buurt die niet kan overstromen lege
// cellen in alle vier de dieptekolommen - in de hele dataset staat geen enkele 0.
// Zonder deze lijst krijgt elke klasse zijn eigen noemer (alleen de buurten waar die
// diepte voorkomt: 8.080 / 8.113 / 9.497 / 6.812 van de 14.574) en telden de
// Nederland-balkjes op tot 92,9% terwijl 29% van de buurten helemaal niet kan
// overstromen. Met alle buurten als noemer wordt dat 51,8%.
// Zet een indicator hier alleen in als leeg aantoonbaar 0 betekent; bij de meeste
// indicatoren is leeg wel degelijk 'onbekend' en zou dit het cijfer omlaag trekken.
// Sleutels uit src/lib/utils/indicatorColumns.js: herkend op kolom, niet op titel,
// zodat een hernoeming in het portal de regel niet stil uitschakelt.
const EMPTY_MEANS_ZERO = ['maximaleOverstromingsdiepte'];

// Helper to check if a value is valid (not null, undefined, NaN, or a "no data" marker)
function isValidValue(value) {
  if (value === null || value === undefined || value === '' || isNaN(value)) {
    return false;
  }
  const numValue = +value;
  return !NO_DATA_VALUES.includes(numValue);
}

// Lees buurtwaarden altijd via readValue: buurten met te weinig panden zijn dan
// "geen data", precies zoals getRawValue dat in de app doet. Bewust hardcoded,
// niet in het portal - zie src/lib/utils/minimumCountRules.js.
function readValue(feature, column) {
  return isBelowMinimumCount(column, feature.properties) ? null : feature.properties[column];
}

import { MINIMUM_COUNT_RULES, isBelowMinimumCount } from '../src/lib/utils/minimumCountRules.js';
import { isIndicator } from '../src/lib/utils/indicatorColumns.js';

// Import from datasets.js (single source of truth)
import {
  DATASET_VERSION,
  BUURT_GEOJSON_URL,
  DEFAULT_INDICATORS_CONFIG_URL,
  CONFIG_PORTAL_URL,
  CONFIG_MODE
} from '../src/lib/datasets.js';

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Dataset configuration imported from datasets.ts
// ⚠️ IMPORTANT: When you update data URLs or version in datasets.ts, you MUST:
// 1. Run this script: npm run precalculate-nederland
//
// The application will automatically detect version mismatches and warn you in the console:
// "Nederland aggregates cache is outdated! Please run: npm run precalculate-nederland"

// Calculation utilities (copied from calcMedian.js)
function calcMedian(array) {
  if (!array || array.length === 0) {
    return null;
  }

  const OnlyNumbers = array
    .filter(d => d !== null && d !== undefined && !isNaN(+d) && isFinite(+d))
    .map(d => +d);

  if (OnlyNumbers.length === 0) {
    return null;
  }

  OnlyNumbers.sort((a, b) => a - b);
  const length = OnlyNumbers.length;

  if (length % 2 === 0) {
    return (OnlyNumbers[length / 2] + OnlyNumbers[(length / 2) - 1]) / 2;
  } else {
    return OnlyNumbers[Math.floor(length / 2)];
  }
}

function calcAverage(array) {
  if (!array || array.length === 0) {
    return null;
  }

  const OnlyNumbers = array
    .filter(d => d !== null && d !== undefined && !isNaN(+d) && isFinite(+d))
    .map(d => +d);

  if (OnlyNumbers.length === 0) {
    return null;
  }

  const sum = OnlyNumbers.reduce((acc, val) => acc + val, 0);
  return sum / OnlyNumbers.length;
}

// Gemiddelde met een vaste noemer: lege cellen tellen als 0 in plaats van dat ze
// uit de berekening vallen. Zie EMPTY_MEANS_ZERO.
function calcAverageOverAll(array, totalCount) {
  if (!totalCount || totalCount <= 0) {
    return null;
  }

  const sum = (array || [])
    .filter(d => d !== null && d !== undefined && !isNaN(+d) && isFinite(+d))
    .reduce((acc, val) => acc + (+val), 0);

  return sum / totalCount;
}

// Setup indicators (simplified from setupIndicators.js)
function setupIndicators(indicatorsConfig) {
  const indicatorsList = [];

  indicatorsConfig.forEach(indicator => {
    if (indicator.Titel === '') return;

    const classes = {};
    const indicatorDomein = ['No data', ...indicator.Domein.split(',')];

    if (indicator['kwantitatief / categoraal / geaggregeerd'] !== 'categoraal') {
      indicatorDomein.slice(1).forEach((d, i) => {
        classes[d] = indicator.Indicatornaamtabel.split(',')[i];
      });
    } else {
      indicatorDomein.slice(1).forEach((d, i) => {
        classes[d] = indicator.klassenthresholds.split(',')[i];
      });
    }

    // Get ALL AHN versions (not just the latest)
    let ahnVersions = [];
    if (indicator.AHNversie && indicator.AHNversie !== '') {
      ahnVersions = indicator.AHNversie.split(',').map(v => v.trim());
    }

    indicatorsList.push({
      title: indicator.Titel,
      attribute: indicator.Indicatornaamtabel.split(',')[0],
      numerical: (indicator['kwantitatief / categoraal / geaggregeerd'] === 'kwantitatief') ? true : false,
      aggregatedIndicator: (indicator['kwantitatief / categoraal / geaggregeerd'] === 'geaggregeerd') ? true : false,
      surfaceArea: indicator['Oppervlakte'],
      variants: indicator.Varianten,
      classes: classes,
      ahnVersions: ahnVersions  // Changed to plural to store all versions
    });
  });

  return indicatorsList;
}

/**
 * Landelijke AHN-opties per indicator: welke AHN-versies hebben ergens in
 * Nederland geldige data, en welke jaren komen daarin voor.
 *
 * YearSwitch berekende dit in de browser door alle 14.574 buurten te doorlopen.
 * Dat was de laatste reden om de volledige landelijke CSV in te laden.
 * Spiegelt hasValidDataForAHN() en findAHNyearsForAllNetherlands() uit
 * src/lib/components/YearSwitch.svelte.
 */
function calculateAHNOptions(indicators, features) {
  const result = {};

  for (const indicator of indicators) {
    if (!indicator.ahnVersions || indicator.ahnVersions.length === 0) continue;

    const perAHN = {};
    for (const ahn of indicator.ahnVersions) {
      // Kolomnamen zoals getIndicatorAttribute ze samenstelt
      const attributes = indicator.aggregatedIndicator && indicator.classes
        ? Object.values(indicator.classes).filter(a => a && a !== '_REST_')
        : [indicator.attribute];

      const columns = attributes.map(attr =>
        attr.includes('_') ? `${attr}_${ahn}` : `${attr}${ahn}`
      );

      let hasValidData = false;
      const jaren = new Set();

      for (const f of features) {
        const props = f?.properties;
        if (!props) continue;

        if (!hasValidData) {
          for (const col of columns) {
            // Beide schrijfwijzen, net als resolveAHNColumnName
            const value = props[col] !== undefined ? props[col]
              : props[col.includes('_' + ahn) ? col.replace('_' + ahn, ahn) : col.replace(ahn, '_' + ahn)];
            if (isValidValue(value)) { hasValidData = true; break; }
          }
        }

        const yearData = props['Jaar' + ahn];
        if (yearData && yearData.toString().trim() !== '') {
          yearData.toString().split(/[.,]\s*/).forEach(y => {
            const trimmed = y.trim();
            if (trimmed) jaren.add(trimmed);
          });
        }
      }

      // Zelfde filter als de client: zonder geldige data of zonder jaren valt
      // de AHN-versie af
      if (hasValidData && jaren.size > 0) {
        perAHN[ahn] = [...jaren].map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
      }
    }

    if (Object.keys(perAHN).length > 0) result[indicator.title] = perAHN;
  }

  return result;
}

// Get available years for an indicator
function getAvailableYears(csvData, attributeBase) {
  const years = new Set();
  const columns = Object.keys(csvData[0] || {});

  columns.forEach(col => {
    if (col.startsWith(attributeBase)) {
      const match = col.match(/_(\d{4})$/);
      if (match) {
        years.add(match[1]);
      }
    }
  });

  return Array.from(years).sort();
}

// Prepare JSON data (simplified from prepareJSONData.js)
function prepareJSONData(geoJson, csvData) {
  if (!geoJson || !csvData) {
    console.error('Missing geoJson or csvData');
    return null;
  }

  if (!geoJson.features || !Array.isArray(geoJson.features)) {
    console.error('Invalid geoJson structure:', Object.keys(geoJson));
    return null;
  }

  const features = geoJson.features.map(feature => {
    const buurtcode = feature.properties.buurtcode2024 || feature.properties.buurtcode;
    const csvRow = csvData.find(row => row.buurtcode2024 === buurtcode || row.buurtcode === buurtcode);

    return {
      ...feature,
      properties: {
        ...feature.properties,
        ...(csvRow || {})
      }
    };
  });

  return {
    type: 'FeatureCollection',
    features
  };
}

// Helper function to build attribute name with proper suffixes
function buildAttributeName(baseAttribute, { year, bebOption, ahnVersion, bebVariant }) {
  let attributeName = baseAttribute;

  // Add year suffix (with underscore)
  if (year) {
    attributeName = `${attributeName}_${year}`;
  }

  // Add AHN suffix
  // Two naming conventions in CSV:
  // - Old-style (PET, etc): no underscore before AHN (e.g., PET29tm34pAHN4)
  // - New-style (BKB, SHD, etc): underscore before AHN (e.g., BKBgraad_Tot_percLand_AHN3)
  if (ahnVersion && ahnVersion !== '') {
    const underscoreCount = (attributeName.match(/_/g) || []).length;
    if (underscoreCount >= 1) {
      // New-style: use underscore
      attributeName = `${attributeName}_${ahnVersion}`;
    } else {
      // Old-style: no underscore
      attributeName = `${attributeName}${ahnVersion}`;
    }
  }

  // Add BEB suffix (with underscore, read from config not hardcoded)
  if (bebOption === 'bebouwde_kom' && bebVariant) {
    attributeName = `${attributeName}_${bebVariant}`;
  }

  return attributeName;
}

// Calculate Nederland aggregate for a single indicator
function calculateNederlandAggregate(indicator, jsonData, year = null, bebOption = null, ahnVersion = null) {
  const features = jsonData.features;

  // Use passed ahnVersion, or fallback to first version in indicator's ahnVersions array
  const effectiveAhnVersion = ahnVersion || (indicator.ahnVersions && indicator.ahnVersions.length > 0 ? indicator.ahnVersions[0] : null);

  // Get the BEB variant from the variants column (not hardcoded)
  const variants = indicator.variants ? indicator.variants.split(',').map(v => v.trim()) : []
  const bebVariant = variants.find(v => v !== 'M2' && v !== '') // Find the BEB variant (not M2)

  // Determine the attribute name with all applicable suffixes
  const attributeName = buildAttributeName(indicator.attribute, {
    year,
    bebOption,
    ahnVersion: effectiveAhnVersion,
    bebVariant
  });

  if (indicator.numerical) {
    // For numerical indicators - use median
    const values = features
      .map(feature => {
        const value = readValue(feature, attributeName);
        return isValidValue(value) ? +value : null;
      })
      .filter(v => v !== null);
    return calcMedian(values);
  } else if (indicator.aggregatedIndicator) {
    // For aggregated indicators, calculate average for each class
    const result = {};
    let restClassName = null; // Track if there's a _REST_ class to calculate
    // Lege cel = 0%: deel door alle buurten, niet alleen door de gevulde rijen
    const emptyMeansZero = EMPTY_MEANS_ZERO.some(key => isIndicator(indicator, key));

    Object.keys(indicator.classes).forEach(className => {
      const classColumnName = indicator.classes[className];

      // _REST_ is a special marker meaning "100% - sum of other classes"
      if (classColumnName === '_REST_') {
        restClassName = className;
        return; // Skip for now, calculate after other classes
      }

      const classAttribute = buildAttributeName(classColumnName, {
        year,
        bebOption,
        ahnVersion: effectiveAhnVersion,
        bebVariant
      });

      const values = features
        .map(feature => {
          const value = readValue(feature, classAttribute);
          return isValidValue(value) ? +value : null;
        })
        .filter(v => v !== null);

      result[className] = emptyMeansZero
        ? calcAverageOverAll(values, features.length)
        : calcAverage(values);
    });

    // Calculate _REST_ class as 100 - sum of other classes
    if (restClassName) {
      const otherClassesSum = Object.values(result)
        .filter(v => v !== null && v !== undefined)
        .reduce((sum, val) => sum + val, 0);
      result[restClassName] = 100 - otherClassesSum;
    }

    // Special handling for indicators stored as decimals - multiply by 100
    // The CSV stores values as decimals (0.10667 = 10.667%), but client expects percentages
    // 'Waterdiepte bij hevige bui' bestaat niet meer; de nieuwe perc_*cm-kolommen
    // staan al in 0-100 en hoeven geen conversie
    const indicatorsNeedingConversion = ['gevoelstemperatuur']; // sleutels uit indicatorColumns.js
    if (indicatorsNeedingConversion.some(key => isIndicator(indicator, key))) {
      Object.keys(result).forEach(className => {
        if (result[className] !== null && result[className] !== undefined) {
          result[className] = result[className] * 100;
        }
      });
    }

    return result;
  } else {
    // For categorical indicators, calculate class distribution using threshold logic
    const classCounts = {};
    Object.keys(indicator.classes).forEach(className => { classCounts[className] = 0; });

    let totalAmount = 0;
    features.forEach(feature => {
      const value = readValue(feature, attributeName);
      if (value === undefined || value === null || value === '') return;
      const numValue = +value;
      if (NO_DATA_VALUES.includes(numValue) || isNaN(numValue)) return;

      // Same logic as getClassByIndicatorValue: find lowest class whose threshold > value
      let assignedClass = '';
      Object.keys(indicator.classes).reverse().forEach(klasse => {
        if (numValue < +indicator.classes[klasse]) {
          assignedClass = klasse;
        }
      });

      if (assignedClass && classCounts[assignedClass] !== undefined) {
        classCounts[assignedClass]++;
        totalAmount++;
      }
    });

    if (totalAmount === 0) return null;

    const result = {};
    Object.keys(indicator.classes).forEach(className => {
      result[className] = (classCounts[className] / totalAmount) * 100;
    });
    return result;
  }
}

// Main function
async function main() {
  console.log('🚀 Starting Nederland aggregates pre-calculation...');
  console.log(`📦 Dataset version: ${DATASET_VERSION}`);
  console.log(`📋 Config mode: ${CONFIG_MODE}`);

  try {
    // 1. First fetch dashboard config to get the CSV URL
    console.log('\n📥 Fetching dashboard config from Config Portal...');
    const configUrl = `${CONFIG_PORTAL_URL}/api/config/default-nl/json?mode=${CONFIG_MODE}`;
    const configResponse = await fetch(configUrl);
    if (!configResponse.ok) {
      throw new Error(`Failed to fetch dashboard config: ${configResponse.status}`);
    }
    const dashboardConfig = await configResponse.json();
    const csvDataUrl = dashboardConfig.csv_data_url;
    console.log(`📄 CSV URL: ${csvDataUrl}`);

    // 2. Fetch all data
    console.log('\n📥 Fetching data...');
    const [indicatorsConfigResponse, geoJsonResponse, csvResponse] = await Promise.all([
      fetch(DEFAULT_INDICATORS_CONFIG_URL),
      fetch(BUURT_GEOJSON_URL),
      fetch(csvDataUrl)
    ]);

    // 3. Process indicators config
    console.log('📊 Processing indicators config...');
    const indicatorsConfigText = await indicatorsConfigResponse.text();
    const indicatorsConfig = dsvFormat(';').parse(indicatorsConfigText);

    // 4. Process CSV
    console.log('📄 Processing CSV data...');
    const zipBuffer = await csvResponse.arrayBuffer();
    let csvText;
    if (csvDataUrl.endsWith('.gz')) {
      const decompressed = gunzipSync(new Uint8Array(zipBuffer));
      csvText = strFromU8(decompressed);
    } else {
      const files = unzipSync(new Uint8Array(zipBuffer));
      const fileName = Object.keys(files).find(name => name.endsWith('.csv'));
      csvText = strFromU8(files[fileName]);
    }
    const csvData = dsvFormat(';').parse(csvText);

    // 5. Process GeoJSON (convert from TopoJSON if needed)
    console.log('🗺️  Processing GeoJSON...');
    let topoJson;
    if (BUURT_GEOJSON_URL.endsWith('.gz')) {
      const geoBuffer = await geoJsonResponse.arrayBuffer();
      const decompressed = gunzipSync(new Uint8Array(geoBuffer));
      topoJson = JSON.parse(strFromU8(decompressed));
    } else {
      topoJson = await geoJsonResponse.json();
    }

    // Convert TopoJSON to GeoJSON
    let geoJson;
    if (topoJson.type === 'Topology') {
      // It's TopoJSON, convert to GeoJSON
      const objectKey = Object.keys(topoJson.objects)[0];
      geoJson = feature(topoJson, topoJson.objects[objectKey]);
    } else {
      // Already GeoJSON
      geoJson = topoJson;
    }

    const jsonData = prepareJSONData(geoJson, csvData);

    // Minimumregels: laat zien hoeveel buurten geen data worden, en waarschuw als
    // een regel een kolom noemt die niet (meer) in de CSV staat - dan raakt hij
    // stilletjes niets. Zie src/lib/utils/minimumCountRules.js.
    const csvColumns = new Set(csvData.columns);
    for (const [column, rule] of Object.entries(MINIMUM_COUNT_RULES)) {
      const missing = [column, rule.countColumn].filter(c => !csvColumns.has(c));
      if (missing.length) {
        console.warn(`⚠️  Minimumregel voor ${column}: kolom ${missing.join(', ')} ontbreekt in de CSV - regel werkt niet`);
        continue;
      }
      const below = jsonData.features.filter(f => isBelowMinimumCount(column, f.properties)).length;
      console.log(`   Minimumregel ${column}: ${below} buurten met ${rule.countColumn} < ${rule.minimum} (of leeg) -> geen data`);
    }

    // 5. Setup indicators
    console.log('🔧 Setting up indicators...');
    const indicators = setupIndicators(indicatorsConfig);
    console.log(`   Found ${indicators.length} indicators`);

    // 6. Calculate Nederland aggregates
    console.log('\n🧮 Calculating Nederland aggregates...');
    const nederlandAggregates = {};

    for (const indicator of indicators) {
      // Get the BEB variant from the variants column (not hardcoded)
      const variants = indicator.variants ? indicator.variants.split(',').map(v => v.trim()) : []
      const bebVariant = variants.find(v => v !== 'M2' && v !== '') // Find the BEB variant (not M2)
      const hasBEBVariant = !!bebVariant;

      // Get available years for this indicator
      const years = getAvailableYears(csvData, indicator.attribute);

      // Check if indicator has AHN versions
      const hasAHNVersions = indicator.ahnVersions && indicator.ahnVersions.length > 0;

      console.log(`   Processing: ${indicator.title} (${years.length > 0 ? years.join(', ') : 'single value'}${hasBEBVariant ? ', BEB' : ''}${hasAHNVersions ? `, AHN: ${indicator.ahnVersions.join(', ')}` : ''})`);

      if (hasBEBVariant && hasAHNVersions) {
        // BEB variant indicator WITH AHN versions - calculate for both hele_buurt and bebouwde_kom, per AHN version
        nederlandAggregates[indicator.title] = {
          hele_buurt: {},
          bebouwde_kom: {}
        };

        const bebOptions = ['hele_buurt', 'bebouwde_kom'];

        for (const bebOption of bebOptions) {
          nederlandAggregates[indicator.title][bebOption] = {};

          // Calculate values for each AHN version
          for (const ahnVersion of indicator.ahnVersions) {
            const indicatorWithAHN = { ...indicator, ahnVersions: [ahnVersion] };
            const value = calculateNederlandAggregate(indicatorWithAHN, jsonData, null, bebOption, ahnVersion);
            if (value !== null) {
              nederlandAggregates[indicator.title][bebOption][ahnVersion] = value;
            }
          }

          // Calculate differences between AHN versions for this BEB option
          const ahnVersionsWithData = indicator.ahnVersions.filter(v =>
            nederlandAggregates[indicator.title][bebOption][v] !== undefined
          );

          if (ahnVersionsWithData.length >= 2 && indicator.numerical) {
            for (let i = 0; i < ahnVersionsWithData.length; i++) {
              for (let j = i + 1; j < ahnVersionsWithData.length; j++) {
                const baseAHN = ahnVersionsWithData[i];
                const compareAHN = ahnVersionsWithData[j];
                const diffKey = `diff_${baseAHN}_${compareAHN}`;

                // Calculate difference for each neighbourhood, then take median
                const differences = jsonData.features
                  .map(feature => {
                    const baseAttr = buildAttributeName(indicator.attribute, {
                      ahnVersion: baseAHN,
                      bebOption,
                      bebVariant
                    });
                    const compareAttr = buildAttributeName(indicator.attribute, {
                      ahnVersion: compareAHN,
                      bebOption,
                      bebVariant
                    });
                    const baseValue = readValue(feature, baseAttr);
                    const compareValue = readValue(feature, compareAttr);

                    if (isValidValue(baseValue) && isValidValue(compareValue)) {
                      return +compareValue - +baseValue;
                    }
                    return null;
                  })
                  .filter(v => v !== null);

                const diffMedian = calcMedian(differences);
                if (diffMedian !== null) {
                  nederlandAggregates[indicator.title][bebOption][diffKey] = diffMedian;
                }
              }
            }
          }
        }

        // Clean up completely empty entries
        const helebuurtEmpty =
          (nederlandAggregates[indicator.title].hele_buurt === undefined) ||
          (typeof nederlandAggregates[indicator.title].hele_buurt === 'object' &&
           Object.keys(nederlandAggregates[indicator.title].hele_buurt).length === 0);
        const bebouwdekomEmpty =
          (nederlandAggregates[indicator.title].bebouwde_kom === undefined) ||
          (typeof nederlandAggregates[indicator.title].bebouwde_kom === 'object' &&
           Object.keys(nederlandAggregates[indicator.title].bebouwde_kom).length === 0);

        if (helebuurtEmpty && bebouwdekomEmpty) {
          delete nederlandAggregates[indicator.title];
        }
      } else if (hasBEBVariant) {
        // BEB variant indicator WITHOUT AHN versions - calculate for both hele_buurt and bebouwde_kom
        nederlandAggregates[indicator.title] = {
          hele_buurt: {},
          bebouwde_kom: {}
        };

        const bebOptions = ['hele_buurt', 'bebouwde_kom'];

        for (const bebOption of bebOptions) {
          if (years.length > 0) {
            // Multi-year BEB indicator
            nederlandAggregates[indicator.title][bebOption] = {};
            for (const year of years) {
              const value = calculateNederlandAggregate(indicator, jsonData, year, bebOption);
              if (value !== null) {
                nederlandAggregates[indicator.title][bebOption][year] = value;
              }
            }
          } else {
            // Single value BEB indicator
            const value = calculateNederlandAggregate(indicator, jsonData, null, bebOption);
            console.log(`  ${bebOption}: ${value}`);
            if (value !== null && value !== undefined) {
              nederlandAggregates[indicator.title][bebOption] = value;
            }
          }
        }

        // Clean up completely empty entries
        const helebuurtEmpty =
          (nederlandAggregates[indicator.title].hele_buurt === undefined) ||
          (typeof nederlandAggregates[indicator.title].hele_buurt === 'object' &&
           Object.keys(nederlandAggregates[indicator.title].hele_buurt).length === 0);
        const bebouwdekomEmpty =
          (nederlandAggregates[indicator.title].bebouwde_kom === undefined) ||
          (typeof nederlandAggregates[indicator.title].bebouwde_kom === 'object' &&
           Object.keys(nederlandAggregates[indicator.title].bebouwde_kom).length === 0);

        if (helebuurtEmpty && bebouwdekomEmpty) {
          delete nederlandAggregates[indicator.title];
        }
      } else if (hasAHNVersions) {
        // Indicator with AHN versions (e.g., Gevoelstemperatuur)
        nederlandAggregates[indicator.title] = {};
        for (const ahnVersion of indicator.ahnVersions) {
          // Create a modified indicator with single AHN version for calculation
          const indicatorWithAHN = { ...indicator, ahnVersions: [ahnVersion] };
          const value = calculateNederlandAggregate(indicatorWithAHN, jsonData, null, null, ahnVersion);
          if (value !== null) {
            nederlandAggregates[indicator.title][ahnVersion] = value;
          }
        }

        // Calculate differences between AHN versions
        const ahnVersionsWithData = indicator.ahnVersions.filter(v => nederlandAggregates[indicator.title][v] !== undefined);
        if (ahnVersionsWithData.length >= 2 && indicator.numerical) {
          // For numerical indicators, calculate median of differences
          for (let i = 0; i < ahnVersionsWithData.length; i++) {
            for (let j = i + 1; j < ahnVersionsWithData.length; j++) {
              const baseAHN = ahnVersionsWithData[i];
              const compareAHN = ahnVersionsWithData[j];
              const diffKey = `diff_${baseAHN}_${compareAHN}`;

              // Calculate difference for each neighbourhood, then take median
              const differences = jsonData.features
                .map(feature => {
                  const baseAttr = buildAttributeName(indicator.attribute, { ahnVersion: baseAHN });
                  const compareAttr = buildAttributeName(indicator.attribute, { ahnVersion: compareAHN });
                  const baseValue = readValue(feature, baseAttr);
                  const compareValue = readValue(feature, compareAttr);

                  if (isValidValue(baseValue) && isValidValue(compareValue)) {
                    return +compareValue - +baseValue;
                  }
                  return null;
                })
                .filter(v => v !== null);

              const diffMedian = calcMedian(differences);
              if (diffMedian !== null) {
                nederlandAggregates[indicator.title][diffKey] = diffMedian;
              }
            }
          }
        }

        // Only add to aggregates if we got at least one version's data
        if (Object.keys(nederlandAggregates[indicator.title]).length === 0) {
          delete nederlandAggregates[indicator.title];
        }
      } else if (years.length > 0) {
        // Multi-year indicator (no BEB, no AHN)
        nederlandAggregates[indicator.title] = {};
        for (const year of years) {
          const value = calculateNederlandAggregate(indicator, jsonData, year);
          if (value !== null) {
            nederlandAggregates[indicator.title][year] = value;
          }
        }
        // Only add to aggregates if we got at least one year's data
        if (Object.keys(nederlandAggregates[indicator.title]).length === 0) {
          delete nederlandAggregates[indicator.title];
        }
      } else {
        // Single value indicator (no BEB, no years, no AHN)
        const value = calculateNederlandAggregate(indicator, jsonData);
        if (value !== null) {
          nederlandAggregates[indicator.title] = value;
        }
      }
    }

    // 7. Save to file
    const outputPath = join(__dirname, '..', 'static', 'nederland-aggregates.json');
    console.log('\n🗓️  Calculating Nederland AHN options...');
    const ahnOptions = calculateAHNOptions(indicators, jsonData.features);
    console.log(`   AHN options for ${Object.keys(ahnOptions).length} indicators`);

    const output = {
      version: DATASET_VERSION,
      generatedAt: new Date().toISOString(),
      aggregates: nederlandAggregates,
      ahnOptions: ahnOptions
    };

    // Ensure static directory exists
    mkdirSync(join(__dirname, '..', 'static'), { recursive: true });

    writeFileSync(outputPath, JSON.stringify(output, null, 2), 'utf-8');

    console.log('\n✅ Success!');
    console.log(`   Aggregates saved to: static/nederland-aggregates.json`);
    console.log(`   Total indicators processed: ${Object.keys(nederlandAggregates).length}`);

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

// Run the script
main();
