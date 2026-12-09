<script>
  import { AHNSelecties, allMunicipalitiesJSONData, configStore, neighbourhoodsInMunicipalityJSONData, tooltipRegion } from "$lib/stores"
  import { afterUpdate } from "svelte"
  import { getIndicatorAttribute } from "$lib/utils/getIndicatorAttribute"
  import { t } from "$lib/i18n/translate.js"
  import { sanitizeClassName } from "$lib/utils/sanitizeClassName.js"

  export let indicator

  let indicatorInfoPosition
  let isRightmost = false

  afterUpdate(() => {
    const className = "indicator-info-" + sanitizeClassName(indicator.title)
    const infoElement = document.getElementsByClassName(className)[0]
    if (!infoElement) return

    const rect = infoElement.getBoundingClientRect()
    const spaceToRight = window.innerWidth - rect.right

    // If there's less than 310px space to the right (tooltip width 300px + small margin),
    // indicator is rightmost -> position tooltip flush with RIGHT edge (overlapping)
    // Otherwise -> position tooltip to the right of indicator (not overlapping)
    isRightmost = spaceToRight < 310

    // Get the actual indicator element width from the DOM
    const indicatorElement = infoElement.closest('.indicator-div')
    const indicatorRect = indicatorElement ? indicatorElement.getBoundingClientRect() : null
    // 400 als noodgreep wanneer de meting mislukt; graphWidth was hier altijd undefined
    const actualIndicatorWidth = indicatorRect ? indicatorRect.width : 400

    // Position flush with indicator borders:
    // - If rightmost: position at left edge (0px) flush with left side
    // - If not rightmost: position at indicator's right edge (actualIndicatorWidth) to be flush
    indicatorInfoPosition = isRightmost ? 0 : actualIndicatorWidth
  })

  // De uitleg verschijnt bij hover én bij toetsenbordfocus, en Escape verbergt hem
  // (WCAG 2.1.1 en 1.4.13). Voorheen alleen via CSS-hover op een <h3>: niet te
  // bereiken met het toetsenbord en onzichtbaar voor schermlezers.
  let infoVisible = false
  $: infoId = "indicator-info-tekst-" + sanitizeClassName(indicator.title)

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
  style="background-color:{$configStore.mainColor}"
  aria-label="{t('Uitleg')}: {indicator.title}"
  aria-describedby={infoId}
  on:mouseenter={() => (infoVisible = true)}
  on:mouseleave={() => (infoVisible = false)}
  on:focus={() => (infoVisible = true)}
  on:blur={() => (infoVisible = false)}
  on:keydown={(e) => {
    if (e.key === "Escape") infoVisible = false
  }}
>
  <span aria-hidden="true">i</span>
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
  role="tooltip"
  style="left:{indicatorInfoPosition}px"
>
  <p class="title" style="background-color:{$configStore.mainColor}">
    <strong>{indicator.title}</strong>
  </p>
  <hr />
  <p class="description" id={infoId}>{indicator.description}</p>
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

  /* Was een <h3>; dezelfde opmaak, plus de knopopmaak van de browser uitgezet */
  .question-mark {
    margin: 0;
    border: none;
    border-radius: 50%;
    color: white;
    font-family: inherit;
    font-weight: bold;
    cursor: default;
    box-sizing: border-box;
  }

  .question-mark:focus-visible {
    outline: 2px solid #36575b;
    outline-offset: 2px;
  }

  .indicator-info {
    visibility: hidden;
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

  .indicator-info.visible {
    visibility: visible;
  }

</style>
