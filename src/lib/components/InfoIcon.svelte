<script>
  /**
   * Het ene i-icoon van het dashboard: gevuld rondje met een getekende i.
   * Gebruikt in de tegel (rechtsboven) en voor "Intro dashboard" in de zijbalk,
   * zodat alle i-tjes er hetzelfde uitzien. Op wit: groen rondje, witte i;
   * in de donkere zijbalk omgekeerd.
   * Decoratief (aria-hidden): de knop eromheen draagt de naam.
   */
  /** @type {number} */
  export let size = 28
  /** Kleur van het rondje */
  export let fill = "#36575B"
  /** Kleur van de i */
  export let color = "white"
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <circle cx="12" cy="12" r="12" fill={fill} />
  <circle cx="12" cy="7.2" r="1.7" fill={color} />
  <rect x="10.7" y="10.2" width="2.6" height="8.2" rx="1.3" fill={color} />
</svg>

<style>
  svg {
    display: block;
  }
</style>
