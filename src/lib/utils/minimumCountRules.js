/**
 * MINIMUMAANTALLEN PER KOLOM - BEWUST HARDCODED, NIET IN HET CONFIG PORTAL
 *
 * Sommige indicatoren zijn een percentage van een klein aantal panden. In een
 * buurt met 3 panden betekent "33% heeft meer dan 20 cm water" precies één pand;
 * dat is geen betrouwbaar buurtcijfer. Zulke buurten tonen we als "geen data".
 *
 * Besloten op 8 december 2026 (dataset 20261207):
 *   - Alleen "Waterdiepte bij extreme regen >20cm" (kolom perc_meerdan20cm_excl_onbekend)
 *   - Minder dan 10 panden in Aantal_panden_min_Onbekend -> geen data
 *   - Lege telling -> ook geen data (onbekend is niet aantoonbaar 10 of meer)
 *
 * Werkt overal door:
 *   - In de app via getRawValue (valueRetrieval.js): kaart, tooltip, beeswarm,
 *     gemeentecijfer, kleurschaal en extent lezen allemaal via die functie.
 *   - In het Nederland-cijfer via scripts/precalculate-nederland.js.
 *     Na een wijziging hier dus altijd opnieuw draaien:
 *       VITE_CONFIG_MODE=dev npm run precalculate-nederland
 *
 * De sleutel is de CSV-kolom, niet de indicatortitel: titels veranderen in het
 * portal en verschillen per taal. Wordt een kolom hernoemd, dan waarschuwt
 * precalculate-nederland.js dat de regel niets meer raakt.
 *
 * Dit bestand heeft bewust geen imports, zodat het Node-script het ook kan laden.
 */
/** @type {Record<string, { countColumn: string, minimum: number }>} */
export const MINIMUM_COUNT_RULES = {
  perc_meerdan20cm_excl_onbekend: { countColumn: 'Aantal_panden_min_Onbekend', minimum: 10 }
}

/**
 * Valt deze buurt voor deze kolom onder het minimum, en is de waarde dus "geen data"?
 * @param {string} column - de CSV-kolom waarvan de waarde gelezen wordt
 * @param {Record<string, any> | undefined} properties - de properties van de buurt
 * @returns {boolean}
 */
export function isBelowMinimumCount(column, properties) {
  const rule = MINIMUM_COUNT_RULES[column]
  if (!rule) return false

  const count = properties?.[rule.countColumn]
  if (count === null || count === undefined || count === '') return true

  const numeric = Number(count)
  return Number.isNaN(numeric) || numeric < rule.minimum
}
