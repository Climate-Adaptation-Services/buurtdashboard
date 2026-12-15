<script>
  import { indicatorsSelection, URLParams, monitoringOverTijdActive, gebiedsselectieActive } from "$lib/stores"
  import { addURLParameter, removeURLParameter } from "$lib/services/urlManager"
  import { t } from "$lib/i18n/translate.js"
  import { onDestroy, tick } from "svelte"

  export let allIndicators

  const categories = ['Effecten', 'Gebiedskenmerken', 'Kwetsbaarheid']

  let searchText = ''
  let isOpen = false
  /** @type {HTMLDivElement | undefined} */
  let dropdownRef
  let inputContainerRef

  // Plaatsing van het keuzemenu. Standaard onder het invoerveld; is daar te weinig
  // ruimte - wat op lagere laptopschermen gebeurt omdat het filter laag in het
  // controlepaneel staat - dan ernaast. Niet op mobiel: daar is geen breedte over,
  // maar scrollt de pagina wel, want de zijbalk staat daar niet vast.
  const MENU_MAX_HEIGHT = 300
  // Ondergrens voor de hoogte onder het veld. Geldt alleen nog op smalle schermen,
  // waar naast het veld geen optie is maar de pagina wel scrollt.
  const MENU_MIN_HEIGHT = 200
  const SIDE_PLACEMENT_MIN_WIDTH = 800
  const VIEWPORT_MARGIN = 12

  let placeMenuBeside = false
  let menuMaxHeight = MENU_MAX_HEIGHT
  let menuTopOffset = 0

  function updateMenuPlacement() {
    if (!isOpen || !inputContainerRef || typeof window === "undefined") return

    const rect = inputContainerRef.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN
    const wideEnough = window.innerWidth >= SIDE_PLACEMENT_MIN_WIDTH

    // Naast het veld is er altijd de volle hoogte beschikbaar, want het menu mag
    // dan omhoog schuiven. Eronder niet: daar eet elke aangevinkte indicator
    // ruimte op, want de tags lopen om en maken het invoerveld hoger.
    // Vandaar deze vergelijking: kies de plaatsing waar het meeste van de lijst
    // in past, en ga dus pas opzij als het menu er onder het veld echt niet meer
    // helemaal bij kan. Bij zes indicatoren is het invoerveld al twee keer zo
    // hoog als leeg, en dat scheelt rechtstreeks in wat je van de lijst ziet.
    const heightBeside = Math.min(MENU_MAX_HEIGHT, window.innerHeight - 2 * VIEWPORT_MARGIN)

    placeMenuBeside = wideEnough && spaceBelow < heightBeside

    if (placeMenuBeside) {
      // Uitlijnen op het invoerveld, maar omhoog schuiven als het menu anders
      // onder de onderkant van het scherm zou uitkomen
      const available = window.innerHeight - rect.top - VIEWPORT_MARGIN
      menuMaxHeight = heightBeside
      menuTopOffset = Math.min(0, available - menuMaxHeight)
    } else {
      menuMaxHeight = Math.min(MENU_MAX_HEIGHT, Math.max(MENU_MIN_HEIGHT, spaceBelow))
      menuTopOffset = 0
    }
  }

  // Alleen meten bij het openen is niet genoeg. Twee dingen verplaatsen het menu
  // terwijl het openstaat:
  //   1. Elke aangevinkte indicator voegt een tag toe; die lopen om en maken het
  //      invoerveld hoger. selectIndicator() sluit het menu niet, dus dat gebeurt
  //      met het menu open.
  //   2. Het invoerveld zakt als er iets boven verschijnt - de Buurt-kiezer komt
  //      er pas bij zodra een gemeente geladen is. Dan verandert de positie wel
  //      maar de grootte niet, dus een ResizeObserver ziet dat niet.
  // Blijft de gemeten hoogte staan, dan valt de onderste regel van het menu buiten
  // beeld, en de zijbalk heeft geen eigen scroll om daarheen te scrollen.
  // Daarom volgen we zowel de boven- als de onderkant van het invoerveld zolang
  // het menu open is. De lus loopt alleen in die periode en doet een enkele
  // getBoundingClientRect per frame.
  let positionWatcher = null
  let lastRect = null

  function watchPosition() {
    if (!isOpen || !inputContainerRef) {
      positionWatcher = null
      lastRect = null
      return
    }
    const { top, bottom } = inputContainerRef.getBoundingClientRect()
    if (!lastRect || lastRect.top !== top || lastRect.bottom !== bottom) {
      lastRect = { top, bottom }
      updateMenuPlacement()
    }
    positionWatcher = requestAnimationFrame(watchPosition)
  }

  $: if (isOpen) {
    // tick niet nodig: we meten het invoerveld, dat staat er al
    updateMenuPlacement()
    if (positionWatcher === null && typeof requestAnimationFrame !== "undefined") {
      positionWatcher = requestAnimationFrame(watchPosition)
    }
  } else if (positionWatcher !== null) {
    cancelAnimationFrame(positionWatcher)
    positionWatcher = null
    lastRect = null
  }

  onDestroy(() => {
    if (positionWatcher !== null) cancelAnimationFrame(positionWatcher)
  })

  // Tooltip state
  let hoveredTooltip = null
  let tooltipPosition = { x: 0, y: 0 }

  function showTooltip(event, tooltipId) {
    hoveredTooltip = tooltipId
    const rect = event.target.getBoundingClientRect()
    tooltipPosition = {
      x: rect.left + rect.width / 2,
      y: rect.top - 10
    }
  }

  function hideTooltip() {
    hoveredTooltip = null
  }

  // Indicators with year/AHN variants
  $: indicatorsWithYears = allIndicators.filter(ind => ind.AHNversie && ind.AHNversie.length > 0)

  // Filter indicators based on active global filters
  $: filteredByGlobalFilters = allIndicators.filter(ind => {
    // If no filters active, show all
    if (!$monitoringOverTijdActive && !$gebiedsselectieActive) return true

    let passesFilter = true

    // If monitoring filter active, indicator must have year variants
    if ($monitoringOverTijdActive) {
      passesFilter = passesFilter && ind.AHNversie && ind.AHNversie.length > 0
    }

    // If gebiedsselectie filter active, indicator must have BEB variants
    if ($gebiedsselectieActive) {
      const hasBEB = ind.variants && ind.variants.split(",").map(v => v.trim()).some(v => v !== 'M2' && v !== '')
      passesFilter = passesFilter && hasBEB
    }

    return passesFilter
  })

  // Track previous filter states to detect changes
  let prevMonitoringActive = false
  let prevGebiedsselectieActive = false

  // Auto-select filtered indicators when a filter is activated
  $: {
    const monitoringJustActivated = $monitoringOverTijdActive && !prevMonitoringActive
    const gebiedsselectieJustActivated = $gebiedsselectieActive && !prevGebiedsselectieActive
    const monitoringJustDeactivated = !$monitoringOverTijdActive && prevMonitoringActive
    const gebiedsselectieJustDeactivated = !$gebiedsselectieActive && prevGebiedsselectieActive

    // When a filter is activated, select all matching indicators
    if (monitoringJustActivated || gebiedsselectieJustActivated) {
      const titlesToSelect = filteredByGlobalFilters.map(ind => ind.title)
      $indicatorsSelection = titlesToSelect

      // Update URL params
      const newParams = new URLSearchParams($URLParams)
      newParams.delete("indicator")
      titlesToSelect.forEach(title => newParams.append("indicator", title))
      $URLParams = newParams
      addURLParameter()
    }

    // When both filters are deactivated, clear selection
    if ((monitoringJustDeactivated || gebiedsselectieJustDeactivated) &&
        !$monitoringOverTijdActive && !$gebiedsselectieActive) {
      $indicatorsSelection = []
      const newParams = new URLSearchParams($URLParams)
      newParams.delete("indicator")
      $URLParams = newParams
      removeURLParameter()
    }

    // Update previous states
    prevMonitoringActive = $monitoringOverTijdActive
    prevGebiedsselectieActive = $gebiedsselectieActive
  }

  // Group filtered indicators by category. Op dutchCategory: ind.category is in
  // de Engelse versie vertaald ("Effects") en matchte dan nooit, waardoor zoeken
  // altijd "geen indicatoren gevonden" gaf.
  $: indicatorsByCategory = categories.map(category => ({
    category,
    indicators: filteredByGlobalFilters.filter(ind => ind.dutchCategory === category)
  }))

  // Filter indicators based on search and exclude already selected ones
  $: filteredCategories = indicatorsByCategory.map(cat => ({
    ...cat,
    indicators: cat.indicators.filter(ind =>
      !$indicatorsSelection.includes(ind.title) &&
      ind.title.toLowerCase().includes(searchText.toLowerCase())
    )
  })).filter(cat => cat.indicators.length > 0)

  // Always show category headers
  $: showCategoryHeaders = true

  function selectIndicator(title) {
    // Find the indicator object
    const indicator = allIndicators.find(ind => ind.title === title)

    // Check if indicator fits the active filters, if not - deactivate the filters
    if (indicator) {
      // Check monitoring filter
      if ($monitoringOverTijdActive) {
        const hasYears = indicator.AHNversie && indicator.AHNversie.length > 0
        if (!hasYears) {
          $monitoringOverTijdActive = false
        }
      }

      // Check gebiedsselectie filter
      if ($gebiedsselectieActive) {
        const hasBEB = indicator.variants && indicator.variants.split(",").map(v => v.trim()).some(v => v !== 'M2' && v !== '')
        if (!hasBEB) {
          $gebiedsselectieActive = false
        }
      }

    }

    // Add to indicatorsSelection store
    $indicatorsSelection = [...$indicatorsSelection, title]

    // Update URL params
    const newParams = new URLSearchParams($URLParams)
    newParams.append("indicator", title)
    $URLParams = newParams
    addURLParameter()

    // Clear search and keep dropdown open
    searchText = ''
  }

  function removeIndicator(title) {
    // Remove from indicatorsSelection store
    $indicatorsSelection = $indicatorsSelection.filter(i => i !== title)

    // Update URL params
    const newParams = new URLSearchParams($URLParams)
    const currentIndicators = newParams.getAll("indicator")
    newParams.delete("indicator")
    currentIndicators.forEach(indicator => {
      if (indicator !== title) {
        newParams.append("indicator", indicator)
      }
    })
    $URLParams = newParams
    removeURLParameter()
  }

  function clearAll() {
    // Clear indicatorsSelection store
    $indicatorsSelection = []

    // Deactivate filter toggles
    $monitoringOverTijdActive = false
    $gebiedsselectieActive = false

    // Update URL params
    const newParams = new URLSearchParams($URLParams)
    newParams.delete("indicator")
    $URLParams = newParams
    removeURLParameter()
  }

  // --- Toetsenbord (WCAG 2.1.1) ---
  // Het menu klapt niet meer open bij focus: anders moest je met Tab langs alle
  // indicatoren om voorbij het filter te komen. Openen gaat met typen, klikken of
  // pijl omlaag; pijl op/omlaag loopt door de lijst, Escape sluit.
  const FILTER_INPUT_ID = "indicator-filter-input"

  /** @returns {HTMLElement[]} */
  function menuItems() {
    return dropdownRef ? Array.from(dropdownRef.querySelectorAll(".indicator-item")) : []
  }

  function focusFilterInput() {
    document.getElementById(FILTER_INPUT_ID)?.focus()
  }

  /** @param {KeyboardEvent} event */
  async function handleFilterKeydown(event) {
    if (event.key === "Escape" && isOpen) {
      isOpen = false
      focusFilterInput()
      return
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return

    const items = menuItems()
    const current = items.indexOf(/** @type {HTMLElement} */ (document.activeElement))
    const onInput = document.activeElement?.id === FILTER_INPUT_ID
    if (current === -1 && !onInput) return // bv. op een tag-knop: niets doen

    event.preventDefault()
    if (event.key === "ArrowDown") {
      if (!isOpen) {
        isOpen = true
        await tick()
      }
      const next = menuItems()[current + 1]
      next?.focus()
    } else if (current > 0) {
      items[current - 1].focus()
    } else if (current === 0) {
      focusFilterInput()
    }
  }

  // Een gekozen indicator verdwijnt uit de lijst. Zet de focus op de regel die nu op
  // die plek staat, anders valt de toetsenbordfocus terug naar het begin van de pagina.
  /** @param {string} title */
  async function selectFromMenu(title) {
    const index = menuItems().findIndex((item) => item === document.activeElement)
    selectIndicator(title)
    if (index === -1) return
    await tick()
    const items = menuItems()
    if (items.length > 0) items[Math.min(index, items.length - 1)].focus()
    else focusFilterInput()
  }

  // Close dropdown when clicking outside
  function handleClickOutside(event) {
    if (dropdownRef && !dropdownRef.contains(event.target)) {
      isOpen = false
    }
  }
</script>

<svelte:window on:click={handleClickOutside} on:resize={updateMenuPlacement} />

{#if allIndicators && allIndicators.length > 0}
<!-- De keydown-handler vangt pijltjes en Escape op van het zoekveld en de menuknoppen
     binnenin (zie handleFilterKeydown); de div zelf is niet bedienbaar. -->
<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="custom-multiselect" bind:this={dropdownRef} on:keydown={handleFilterKeydown}>
  <label class="filter-label" for="indicator-filter-input">{`Filter ${t("indicatoren")}:`}</label>

  <!-- Global filter toggles -->
  <div class="global-filters">
    <button
      class="filter-toggle"
      class:active={$monitoringOverTijdActive}
      on:click={() => $monitoringOverTijdActive = !$monitoringOverTijdActive}
      on:mouseenter={(e) => showTooltip(e, 'monitoring')}
      on:mouseleave={hideTooltip}
    >
      {t("Monitoring over tijd")}
    </button>
  </div>

  <!-- Custom tooltips - rendered at document level for proper z-index -->
  {#if hoveredTooltip}
    <div class="custom-tooltip" style="left: {tooltipPosition.x}px; top: {tooltipPosition.y}px;">
      {#if hoveredTooltip === 'monitoring'}
        {t("tooltip_monitoring")}
      {/if}
    </div>
  {/if}

  <!-- Divider between filters and indicator selection -->
  {#if $monitoringOverTijdActive}
    <div class="divider"></div>
  {/if}

  <!-- Input area with selected tags -->
  <div class="input-container" bind:this={inputContainerRef} on:click={() => isOpen = true}>
    {#each $indicatorsSelection as selected}
      <span class="tag">
        {selected}
        <button type="button" aria-label="{t('Verwijder')} {selected}" on:click|stopPropagation={() => removeIndicator(selected)}>×</button>
      </span>
    {/each}
    <input
      id="indicator-filter-input"
      type="text"
      placeholder={$indicatorsSelection.length === 0 ? t("Zoek_indicatoren") : ""}
      bind:value={searchText}
      on:input={() => isOpen = true}
      on:click|stopPropagation={() => isOpen = true}
    />
    {#if $indicatorsSelection.length > 0}
      <button type="button" class="clear-all-btn" aria-label={t("Selectie_wissen")} on:click|stopPropagation={clearAll}>×</button>
    {/if}
  </div>

  <!-- Dropdown menu -->
  {#if isOpen}
    <div
      class="dropdown-menu"
      class:beside={placeMenuBeside}
      style="max-height: {menuMaxHeight}px; {placeMenuBeside ? `top: ${menuTopOffset}px;` : ''}"
    >
      {#each filteredCategories as { category, indicators }}
        {#if showCategoryHeaders}
          <div class="category-header">{t(category)}</div>
        {/if}
        {#each indicators as indicator}
          <!-- Knop i.p.v. div: met Enter/spatie te kiezen (WCAG 2.1.1). Geen volledig
               ARIA-combobox; de pijltjes werken via handleFilterKeydown. -->
          <button type="button" class="indicator-item" on:click={() => selectFromMenu(indicator.title)}>
            {indicator.title}
          </button>
        {/each}
      {/each}
      {#if filteredCategories.length === 0}
        <div class="no-results">{t("Geen_indicatoren_gevonden")}</div>
      {/if}
    </div>
  {/if}
</div>
{/if}

<style>
  .custom-multiselect {
    /* Vaste breedte + max-width, NIET width: min(330px, 100%). De zijbalk is
       position: fixed zonder eigen breedte en wordt zo breed als zijn inhoud;
       met een percentage-breedte telt het filter dan als "alle tags op één
       regel" en groeide de zijbalk met elke gekozen indicator (tot >1000px).
       max-width laat het filter op smalle schermen / 400% zoom krimpen (WCAG 1.4.10). */
    width: 330px;
    max-width: 100%;
    color: white;
    font-size: 12px;
    position: relative;
    margin-top: 16px;
  }

  .input-container {
    background: #36575a;
    border: 2px solid white;
    border-radius: 8px;
    padding: 4px;
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: flex-start;
    min-height: 34px;
    cursor: text;
    position: relative;
  }

  /* Was een <p>; dezelfde marges als toen (1em boven, 5px onder) */
  .filter-label {
    display: block;
    margin: 1em 0 5px;
  }

  /* Het invoerveld zelf heeft outline: none; de focus is zichtbaar op de rand (WCAG 2.4.7) */
  .input-container:focus-within {
    outline: 2px solid white;
    outline-offset: 2px;
  }

  .tag {
    background: #36575a;
    color: white;
    padding: 2px 6px;
    border-radius: 3px;
    font-size: 11px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
    border: 1px solid white;
  }

  .tag button {
    background: none;
    border: none;
    color: white;
    cursor: pointer;
    font-size: 14px;
    padding: 0;
    line-height: 1;
    font-weight: bold;
  }

  .tag button:hover {
    opacity: 0.8;
  }

  .input-container input {
    flex: 1;
    min-width: 80px;
    border: none;
    outline: none;
    font-size: 12px;
    padding: 4px;
    padding-right: 70px;
    color: white;
    background: transparent;
  }

  .input-container input::placeholder {
    color: rgba(255, 255, 255, 0.6);
  }

  .clear-all-btn {
    background: none;
    color: white;
    border: none;
    cursor: pointer;
    font-size: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    line-height: 1;
    position: absolute;
    top: 1px;
    right: 4px;
    font-weight: bold;
  }

  .clear-all-btn:hover {
    opacity: 0.7;
  }

  .dropdown-menu {
    position: absolute;
    top: 100%;
    left: 0;
    width: 100%;
    overflow-y: auto;
    background: white;
    border: 1px solid #ccc;
    border-radius: 4px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    z-index: 1000;
    margin-top: 2px;
  }

  /* Naast het invoerveld wanneer er onder te weinig ruimte is */
  .dropdown-menu.beside {
    top: 0;
    left: 100%;
    width: 330px;
    margin-top: 0;
    margin-left: 8px;
  }

  .category-header {
    /* steelblue haalde op #e5e3e3 maar 3,2:1; dit donkerdere blauw haalt 4,5:1 (WCAG 1.4.3) */
    color: #2c5a80;
    background-color: #e5e3e3;
    text-align: center;
    padding: 8px;
    font-weight: normal;
    cursor: default;
  }

  .indicator-item {
    /* knopopmaak neutraliseren zodat het eruitziet als de oude lijstregel */
    display: block;
    width: 100%;
    text-align: left;
    border: none;
    font: inherit;
    padding: 8px 12px;
    cursor: pointer;
    color: black;
    background-color: white;
  }

  .indicator-item:hover,
  .indicator-item:focus-visible {
    background-color: #f0f0f0;
  }

  .indicator-item:focus-visible {
    outline: 2px solid #36575a;
    outline-offset: -2px;
  }

  .no-results {
    padding: 12px;
    text-align: center;
    color: #666;
  }

  .global-filters {
    display: flex;
    gap: 8px;
    margin-bottom: 8px;
  }

  .filter-toggle {
    flex: 1;
    background: transparent;
    color: white;
    border: 1px solid white;
    border-radius: 4px;
    padding: 6px 10px;
    font-size: 11px;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .filter-toggle:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .filter-toggle.active {
    background: white;
    color: #36575a;
    font-weight: 500;
  }

  .divider {
    height: 1px;
    background: rgba(255, 255, 255, 0.3);
    margin: 12px 0;
  }

  .custom-tooltip {
    position: fixed;
    background-color: white;
    color: #333;
    padding: 15px 20px;
    border-radius: 10px;
    font-size: 12px;
    line-height: 1.5;
    max-width: 300px;
    text-align: left;
    transform: translate(-50%, -100%);
    z-index: 99999;
    pointer-events: none;
    box-shadow:
      rgba(0, 0, 0, 0.3) 0px 19px 38px,
      rgba(0, 0, 0, 0.22) 0px 15px 12px;
  }

</style>
