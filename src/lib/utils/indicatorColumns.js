// Indicatoren met eigen gedrag in de code, herkend op hun eerste kolom
// (indicator.attribute, de eerste kolom uit Indicatornaamtabel in het Config Portal).
//
// Niet op titel: titels worden in het portal hernoemd en indicator.title is in het
// Engels de vertaalde titel. Checks op titel faalden daardoor stil, bijvoorbeeld:
// - de blauwe selectiekleur van waterdiepte >20cm na twee hernoemingen;
// - Groen per inwoner kreeg in het Engels geen logaritmische schaal;
// - Maximale overstromingsdiepte gaf in het Engels andere staafpercentages.
//
// Verandert een kolomnaam in de data, pas hem dan hier aan.
export const INDICATOR_COLUMNS = {
  gevoelstemperatuur: "PET29tm34p",
  maximaleOverstromingsdiepte: "P_tot20cm",
  groenPerInwoner: "Groen_PerInwoner_m2",
  // "Waterdiepte rond panden bij korte extreme regen", opvolger van "Waterdiepte bij hevige bui"
  waterdiepteRondPanden: "perc_0tot2cm",
  // "Waterdiepte rond panden bij korte extreme regen >20cm"
  waterdiepteMeerDan20cm: "perc_meerdan20cm_excl_onbekend",
}

/**
 * Is dit de indicator met deze sleutel uit INDICATOR_COLUMNS?
 * @param {{ attribute?: string } | null | undefined} indicator
 * @param {keyof typeof INDICATOR_COLUMNS} key
 */
export function isIndicator(indicator, key) {
  return Boolean(indicator?.attribute) && indicator?.attribute === INDICATOR_COLUMNS[key]
}
