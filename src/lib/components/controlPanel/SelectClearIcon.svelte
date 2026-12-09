<script>
  /**
   * Inhoud voor het "clear-icon"-slot van svelte-select. De wisknop van svelte-select
   * heeft zelf geen toegankelijke naam (WCAG 4.1.2); deze component levert hetzelfde
   * kruisje als het standaardicoon plus tekst die alleen schermlezers horen.
   * Het icoon is gekopieerd uit svelte-select/ClearIcon.svelte: dat bestand importeren
   * werkt in Vite, maar svelte-check vindt er geen typedeclaratie voor.
   */
  /** @type {string} */
  export let label
</script>

<svg viewBox="-2 -2 50 50" focusable="false" aria-hidden="true">
  <path
    fill="currentColor"
    d="M34.923,37.251L24,26.328L13.077,37.251L9.436,33.61l10.923-10.923L9.436,11.765l3.641-3.641L24,19.047L34.923,8.124
    l3.641,3.641L27.641,22.688L38.564,33.61L34.923,37.251z"
  />
</svg>
<span class="sr-only">{label}</span>

<style>
  svg {
    width: var(--clear-icon-width, 20px);
    height: var(--clear-icon-width, 20px);
    color: var(--clear-icon-color, currentColor);
  }
</style>
