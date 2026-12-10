<script>
  import { AHNSelecties, allMunicipalitiesJSONData, configStore, neighbourhoodsInMunicipalityJSONData, tooltipRegion } from "$lib/stores"
  import { tick } from "svelte"
  import { getIndicatorAttribute } from "$lib/utils/getIndicatorAttribute"
  import { t } from "$lib/i18n/translate.js"
  import { sanitizeClassName } from "$lib/utils/sanitizeClassName.js"
  import InfoIcon from "./InfoIcon.svelte"

  export let indicator

  // De uitleg verschijnt bij hover én bij toetsenbordfocus, en Escape verbergt hem
  // (WCAG 2.1.1 en 1.4.13). Voorheen alleen via CSS-hover op een <h3>: niet te
  // bereiken met het toetsenbord en onzichtbaar voor schermlezers.
  let infoVisible = false
  $: infoId = "indicator-info-tekst-" + sanitizeClassName(indicator.title)
  // Bij geaggregeerde indicatoren staat hier ook de uitleg over de kaartkleuren.
  // Die had eerst een eigen (ander) i-tje op de kaart, alleen bedienbaar met de muis.
  $: mapInfoId = "indicator-info-kaart-" + sanitizeClassName(indicator.title)
  $: describedBy = indicator.aggregatedIndicator === true ? `${infoId} ${mapInfoId}` : infoId

  /** @type {HTMLDivElement | undefined} */
  let infoElement
  let indicatorInfoPosition = 0

  // Plaats de ballon pas op het moment dat hij verschijnt. Verborgen staat hij op
  // display: none en telt hij niet mee in de layout.
  // Voorheen stond hij altijd in de layout (visibility: hidden) en werd hij in
  // afterUpdate geplaatst op basis van zijn eigen, verouderde positie. Na het kiezen
  // van indicatoren klopte die niet meer: de onzichtbare ballon van de meest rechtse
  // tegel stak dan buiten beeld en de pagina scrolde ~65px horizontaal.
  async function showInfo() {
    infoVisible = true
    await tick()
    const tile = infoElement?.closest(".indicator-div")
    if (!infoElement || !tile) return
    const tileRect = tile.getBoundingClientRect()
    // clientWidth: zonder de verticale scrollbalk, anders net te veel ruimte
    const spaceToRight = document.documentElement.clientWidth - tileRect.right
    // Past hij rechts naast de tegel, dan daar; anders over de tegel heen, links uitgelijnd
    indicatorInfoPosition = spaceToRight >= infoElement.offsetWidth + 10 ? tileRect.width : 0
  }

  function hideInfo() {
    infoVisible = false
  }

  function handleCategoryMouseOver(e) {
    tooltipRegion.set({
      'region': t('Categorie'),
      'center': [e.clientX, e.clientY],
      'name': indicator.category
    })
  }

  function handleCategoryMouseOut() {
    tooltipRegion.set(null)
  }
</script>

<!-- Knop i.p.v. <h3>: focusbaar, en geen lege kop "i" in de kopstructuur.
     aria-describedby laat schermlezers de beschrijving voorlezen, ook als de ballon verborgen is. -->
<button
  type="button"
  class="question-mark"
  aria-label="{t('Uitleg')}: {indicator.title}"
  aria-describedby={describedBy}
  on:mouseenter={showInfo}
  on:mouseleave={hideInfo}
  on:focus={showInfo}
  on:blur={hideInfo}
  on:keydown={(e) => {
    if (e.key === "Escape") hideInfo()
  }}
>
  <InfoIcon size={28} fill={$configStore.mainColor} color="white" />
</button>
<img
  class="category"
  src="{(indicator.dutchCategory || indicator.category) + $configStore.categoryPath}.png"
  alt={indicator.category}
  on:mouseover={handleCategoryMouseOver}
  on:mouseout={handleCategoryMouseOut}
/>
<div
  class={"indicator-info indicator-info-" + sanitizeClassName(indicator.title)}
  class:visible={infoVisible}
  bind:this={infoElement}
  role="tooltip"
  style="left:{indicatorInfoPosition}px"
>
  <p class="title" style="background-color:{$configStore.mainColor}">
    <strong>{indicator.title}</strong>
  </p>
  <hr />
  <p class="description" id={infoId}>{indicator.description}</p>
  {#if indicator.aggregatedIndicator === true}
    <p class="description map-explanation" id={mapInfoId}>{t("multi-indicator-map-explanation")}</p>
  {/if}
</div>

<style>
  .question-mark {
    position: absolute;
    right: 5px;
    top: 5px;
    z-index: 10;
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    font-size: 14px;
  }

  .category {
    width: 28px;
    height: 28px;
    padding: 0;
    margin: 0;
    position: absolute;
    border-radius: 50%;
    top: 5px;
    left: 5px;
    z-index: 10;
    object-fit: contain;
  }

  /* Was een <h3> met een "i" als tekst; nu een knop met het gedeelde InfoIcon.
     Het rondje zit in het icoon, de knop zelf is doorzichtig. */
  .question-mark {
    margin: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    cursor: default;
    box-sizing: border-box;
  }

  .question-mark:focus-visible {
    outline: 2px solid #36575b;
    outline-offset: 2px;
  }

  /* display: none i.p.v. visibility: hidden - zie showInfo() */
  .indicator-info {
    display: none;
    position: absolute;
    /* min(): niet breder dan het scherm, anders scrolt de pagina op smalle
       schermen en bij 400% zoom horizontaal (WCAG 1.4.10). 60px = padding + marge */
    width: min(300px, calc(100vw - 60px));
    background-color: white;
    top: 0;
    z-index: 1000;
    box-shadow: rgba(0, 0, 0, 0.35) 0px 5px 15px;
    border-radius: 20px;
    padding: 10px 20px;
    pointer-events: none;
  }

  .title {
    padding: 3px 10px;
    border-radius: 50px;
    color: white;
    display: inline-block;
    margin: 0;
    margin-bottom: 0.5rem;
  }

  hr {
    width: 100%;
    margin: 0.5rem 0;
    clear: both;
  }

  .description {
    margin: 0;
  }

  .map-explanation {
    margin-top: 0.5rem;
  }

  .indicator-info.visible {
    display: block;
  }

</style>
