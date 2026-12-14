// Standaard randkleur voor de geselecteerde buurt, in kaart en beeswarm
const DEFAULT_SELECTION_STROKE = "#E1575A"

// "Waterdiepte rond panden bij korte extreme regen >20cm" gebruikt een rood palet
// (#FFBDBE -> #FF0000 -> #700000). De standaardkleur is zelf een rood en valt daar
// weg: helderheidscontrast mediaan 1,56:1, minimaal 1,03:1. Dit blauw haalt mediaan
// 2,04:1 (max 5,16:1) en verschilt daarnaast sterk in kleurtoon, wat deze maat
// niet meetelt.
const WATERDIEPTE_SELECTION_STROKE = "#1D44B8"

// Herkend op kolomnaam, niet op titel. De titel is in het Config Portal al twee
// keer hernoemd ("Waterdiepte bij extreme regen" -> "... bij korte extreme regen"
// -> "Waterdiepte rond panden bij korte extreme regen >20cm"), en de check op de
// titel viel daarbij stil terug op rood. Zelfde aanpak als minimumCountRules.js.
const BLUE_SELECTION_COLUMNS = new Set(["perc_meerdan20cm_excl_onbekend"])

/**
 * Randkleur voor de geselecteerde buurt. Alleen de numerieke waterdiepte-indicator
 * met het rode palet wijkt af; alle andere houden de standaard rode kleur.
 */
export function getSelectionStroke(indicator) {
  const usesBlue = indicator?.numerical === true && BLUE_SELECTION_COLUMNS.has(indicator?.attribute)
  return usesBlue ? WATERDIEPTE_SELECTION_STROKE : DEFAULT_SELECTION_STROKE
}
