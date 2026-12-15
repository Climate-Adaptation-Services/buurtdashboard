import { alleIndicatoren } from "$lib/stores"

// Category translations for English
const categoryTranslations = {
  'Effecten': 'Effects',
  'Gebiedskenmerken': 'Area characteristics',
  'Kwetsbaarheid': 'Vulnerability'
}

export function setupIndicators(data, eff, geb, kwe) {
  // Always use Dutch config as the source of truth
  const indicatorsConfig = data.indicatorsConfig
  const isEnglish = data.lang === 'en'

  let indicatorsList = [];
  [eff, geb, kwe].forEach(category => {
    if (indicatorsConfig.filter(d => d.Categorie === category).length > 0) {
      indicatorsList = addIndicatorCategory(indicatorsList, indicatorsConfig.filter(d => d.Categorie === category), isEnglish)
    }
  });

  alleIndicatoren.set(indicatorsList)

  return indicatorsList;
}

function addIndicatorCategory(indicatorsList, indicators, isEnglish = false) {
  // dit is voor de kopjes in de filter dropdown
  const categoryLabel = isEnglish
    ? (categoryTranslations[indicators[0].Categorie] || indicators[0].Categorie)
    : indicators[0].Categorie
  indicatorsList.push({ title: { 'label': categoryLabel, 'disabled': true } })

  // Engelse teksten staan in het Config Portal, in kolommen met " EN" achter de
  // Nederlandse kolomnaam. Leeg = de Nederlandse tekst tonen.
  /** @param {Record<string, string>} indicator @param {string} column */
  const english = (indicator, column) => (isEnglish && indicator[`${column} EN`]?.trim()) || null

  indicators.forEach(indicator => {
    // Skip indicators with empty title
    if (!indicator.Titel || indicator.Titel === '') return;

    // Get domain labels and table items
    const dutchDomein = indicator.Domein ? indicator.Domein.split(',').map(d => d.trim()) : []
    const englishDomeinText = english(indicator, 'Domein')
    const englishDomein = englishDomeinText ? englishDomeinText.split(',').map(d => d.trim()) : null
    // Klassen worden op volgorde gekoppeld; bij een ander aantal liever Nederlands
    // dan verschoven kleuren of weggevallen klassen.
    const englishDomeinFits = englishDomein && englishDomein.length === dutchDomein.length
    if (englishDomein && !englishDomeinFits) {
      console.warn(`Engels domein van "${indicator.Titel}" heeft ${englishDomein.length} labels, Nederlands ${dutchDomein.length}; Nederlandse labels gebruikt`)
    }
    const domeinLabels = englishDomeinFits ? englishDomein : dutchDomein
    const tabelItems = indicator.Indicatornaamtabel ? indicator.Indicatornaamtabel.split(',').map(item => item.trim()) : []

    // Check if any tabel item is '_REST_' (remainder class for filling to 100%)
    // Only indicators with '_REST_' will have their remainder filled to 100%
    // This is clearer than '-10' and won't cause config portal validation issues
    const hasRemainderInConfig = tabelItems.includes('_REST_')

    let classes = {}
    // Use domain labels directly from config
    let indicatorDomein = [...domeinLabels]
    let indicatorColors = (indicator['kwantitatief / categoraal / geaggregeerd'] !== 'kwantitatief')
      ? (indicator.Kleur ? indicator.Kleur.split(',').map(c => c.trim()) : [])
      : (indicator.Kleur ? indicator.Kleur.split(',').map(c => c.trim()) : [])

    if (indicator['kwantitatief / categoraal / geaggregeerd'] !== 'categoraal') {
      if (indicator.Indicatornaamtabel) {
        // Map domain labels to tabel items directly
        indicatorDomein.forEach((d, i) => {
          if (tabelItems[i]) {
            classes[d] = tabelItems[i]
          }
        });
      }
    } else {
      if (indicator.klassenthresholds) {
        const thresholds = indicator.klassenthresholds.split(',').map(item => item.trim())
        indicatorDomein.forEach((d, i) => {
          if (thresholds[i]) {
            classes[d] = thresholds[i]
          }
        });
      }
    }

    // Engels uit het portal, anders Nederlands
    const title = english(indicator, 'Titel') || indicator.Titel
    const subtitle = english(indicator, 'Subtitel') || indicator.Subtitel
    const description = english(indicator, 'Tekst vraagteken') || indicator['Tekst vraagteken']
    const plottitle = english(indicator, 'Plottitel') || indicator['Plottitel (enkel bij kwantitatief)']
    const category = isEnglish
      ? (categoryTranslations[indicator.Categorie] || indicator.Categorie)
      : indicator.Categorie

    indicatorsList.push({
      title: title,
      // Store Dutch title for lookup in nederland-aggregates.json (which uses Dutch keys)
      dutchTitle: indicator.Titel,
      attribute: indicator.Indicatornaamtabel ? indicator.Indicatornaamtabel.split(',')[0].trim() : '',
      subtitle: subtitle,
      plottitle: plottitle,
      category: category,
      // Store Dutch category for icon path (icons are named Effecten.png, etc.)
      dutchCategory: indicator.Categorie,
      color: {
        domain: indicatorDomein,
        range: indicatorColors
      },
      classes: classes,
      // Getoond label -> Nederlands label. nederland-aggregates.json gebruikt de
      // Nederlandse klassenamen als sleutel; in het Engels matcht het label niet.
      dutchClassNames: Object.fromEntries(domeinLabels.map((/** @type {string} */ label, /** @type {number} */ i) => [label, dutchDomein[i]])),
      numerical: (indicator['kwantitatief / categoraal / geaggregeerd'] === 'kwantitatief') ? true : false,
      link: indicator['Link kaartverhaal'],
      aggregatedIndicator: (indicator['kwantitatief / categoraal / geaggregeerd'] === 'geaggregeerd') ? true : false,
      source: indicator.Bron,
      description: description,
      AHNversie: indicator['AHNversie'],
      surfaceArea: indicator['Oppervlakte'],
      variants: indicator.Varianten
    })

  })
  return indicatorsList
}
