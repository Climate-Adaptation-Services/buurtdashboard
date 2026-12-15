<script>
  import {
    districtTypeJSONData,
    districtTypeAbbreviation,
    allNeighbourhoodsJSONData,
    municipalitySelection,
    neighbourhoodsInMunicipalityJSONData,
    neighbourhoodSelection,
    selectedNeighbourhoodJSONData,
    configStore,
    getIndicatorStore,
    nederlandAggregates,
  } from "$lib/stores"
  import { scaleLinear, scaleBand, stack } from "d3"
  import { checkContrast } from "$lib/utils/checkContrast"
  import { getRegionName } from "$lib/utils/getRegionName"
  import { barPlotMouseOut, barPlotMouseOver } from "$lib/events/barPlotMouseEvents"
  import {
    calcPercentagesForEveryClassMultiIndicator,
    calcPercentagesForEveryClassSingleIndicator,
  } from "$lib/utils/calcPercentagesForEveryClass"
  import { sanitizeClassName } from "$lib/utils/sanitizeClassName.js"
  import { formatDutchNumber } from "$lib/utils/valueRetrieval.js"

  import { createEventDispatcher } from "svelte"
  import { warnMissingNederlandValue } from "$lib/utils/warnMissingNederlandValue"

  export let graphWidth
  export let indicatorHeight
  export let indicator
  export let indicatorValueColorscale
  export let aggregated

  const dispatch = createEventDispatcher()

  const margin = { bottom: 100, top: 30, left: 30, right: 30 }

  const calcPercentagesForEveryClass = aggregated ? calcPercentagesForEveryClassMultiIndicator : calcPercentagesForEveryClassSingleIndicator

  // Get the indicator-specific store for reactivity
  // Use dutchTitle for store key to ensure consistency across languages
  const indicatorStore = getIndicatorStore(indicator.dutchTitle || indicator.title)

  // Always use per-indicator store for year selection
  $: effectiveYearSelection = $indicatorStore

  // Use per-indicator BEB selection from store
  $: effectiveBEBSelection = $indicatorStore?.beb || 'hele_buurt'

  // Check if AHN5 is selected - Nederland statistics not available for AHN5
  // Check for AHNversie being a non-empty string (indicator has AHN versions configured)
  $: isAHN5Selected = effectiveYearSelection && effectiveYearSelection.baseYear === 'AHN5' && indicator.AHNversie && indicator.AHNversie.length > 0

  // Simplified function - always show percentages in bar plot
  function getDisplayValue(percentageValue) {
    return formatDutchNumber(percentageValue, 1)
  }

  /** @type {Record<string, any> | null} */
  let nederlandValues = null
  $: {
    // Force reactivity by reading the effective selections
    const yearSelection = effectiveYearSelection;
    const bebSelection = effectiveBEBSelection;

    // Try cached values first, fall back to client-side calculation if needed
    nederlandValues = null // Reset first

    if ($nederlandAggregates && $nederlandAggregates.aggregates) {
      // dutchTitle: het precalculate-script gebruikt de Nederlandse titel als sleutel.
      // indicator.title is in de Engelse versie vertaald en matcht dan nooit.
      let cached = $nederlandAggregates.aggregates[indicator.dutchTitle || indicator.title];

      if (cached !== undefined) {
        // Check for BEB variants first
        if (cached && cached.hele_buurt !== undefined && cached.bebouwde_kom !== undefined) {
          // BEB indicator - get the correct variant
          cached = cached[bebSelection];
        }

        if (cached && typeof cached === 'object' && !Array.isArray(cached)) {
          // Check if this is a year-based value, AHN-based value, or class-based aggregated value
          const selectedYear = yearSelection?.baseYear;

          // If selectedYear is specified and exists in cache, use it (handles both years like "2020" and AHN versions like "AHN2")
          if (selectedYear && cached[selectedYear] !== undefined) {
            nederlandValues = { ...cached[selectedYear], group: 'Nederland' };
          } else if (!selectedYear || !Object.keys(cached).some(key => /^\d{4}$/.test(key) || /^AHN\d+$/.test(key))) {
            // No years or AHN versions in keys, so it's class-based aggregated data (Landbedekking, etc)
            nederlandValues = { ...cached, group: 'Nederland' };
          }
        }
      }
    }

    // De voorberekende waarden staan onder de Nederlandse klassenaam ("Zeer laag").
    // Zet ze om naar de getoonde labels ("Very low"). Zonder dit herkent de grafiek
    // in het Engels geen enkele klasse en blijft hij leeg, of krijgt een balk NaN.
    if (nederlandValues && indicator.dutchClassNames) {
      const source = nederlandValues;
      /** @type {Record<string, any>} */
      const translated = { group: 'Nederland' };
      Object.keys(indicator.classes).forEach(label => {
        const dutchLabel = indicator.dutchClassNames[label] ?? label;
        if (dutchLabel in source) translated[label] = source[dutchLabel];
      });
      nederlandValues = translated;
    }

    // Geen terugval meer op allNeighbourhoodsJSONData: die bevat sinds de
    // per-gemeente-lading buiten de gekozen gemeente geen waarden. De berekening
    // deelde dan door alle 14.574 buurten terwijl er een vijftigtal gevuld waren,
    // wat een stille en veel te lage Nederland-balk opleverde.
    if (!nederlandValues) {
      warnMissingNederlandValue(indicator, 'BarPlot')
    }
  }
  let barPlotData = []
  let regios = []

  $: {
    // Build barPlotData based on current selection state
    const data = []
    const regions = []

    // 1. Nederland (skip if AHN5 selected - no Nederland data for AHN5)
    if (nederlandValues && !isAHN5Selected) {
      data.push(nederlandValues)
      regions.push("Nederland")
    }

    // 2. Gemeente
    if ($municipalitySelection !== null && effectiveYearSelection && $allNeighbourhoodsJSONData) {
      const gemeenteData = calcPercentagesForEveryClass(indicator, $neighbourhoodsInMunicipalityJSONData, "Gemeente")
      if (gemeenteData && typeof gemeenteData === 'object' && Object.keys(gemeenteData).length > 1) {
        data.push(gemeenteData)
        regions.push("Gemeente")
      }
    }

    // 3. Buurt
    if ($neighbourhoodSelection !== null && effectiveYearSelection && $allNeighbourhoodsJSONData && $selectedNeighbourhoodJSONData) {
      const buurtData = calcPercentagesForEveryClass(indicator, { type: "FeatureCollection", features: [$selectedNeighbourhoodJSONData] }, "Buurt")
      if (buurtData && typeof buurtData === 'object' && Object.keys(buurtData).length > 1) {
        data.push(buurtData)
        regions.push("Buurt")
      }

      // 4. Wijktype
      if ($selectedNeighbourhoodJSONData.properties[$districtTypeAbbreviation]) {
        const wijktypeData = calcPercentagesForEveryClass(indicator, $districtTypeJSONData, "Wijktype")
        if (wijktypeData && typeof wijktypeData === 'object' && Object.keys(wijktypeData).length > 1) {
          data.push(wijktypeData)
          regions.push("Wijktype")
        }
      }
    }

    barPlotData = data
    regios = regions
    // Dispatch data to parent for legend
    dispatch('dataUpdate', { barPlotData: data })
  }
  // Create stacked data for D3 visualization
  $: stackedData = (() => {
    if (!indicator.classes || barPlotData.length === 0) return []

    const classKeys = Object.keys(indicator.classes)

    // Validate data structure - each item should have at least one class key
    const isValid = barPlotData.every(item =>
      item && typeof item === 'object' && classKeys.some(key => key in item)
    )

    if (!isValid) return []

    try {
      return stack().keys(classKeys)(barPlotData)
    } catch (error) {
      console.warn(`Failed to create stack for "${indicator.title}":`, error)
      return []
    }
  })()

  $: xScale = scaleLinear()
    .domain([0, 100])
    .range([margin.left, graphWidth - margin.right])

  $: yScale = scaleBand()
    .domain(regios)
    .range([0, (indicatorHeight - margin.top - margin.bottom) * (barPlotData.length / 2)])

  // Safe bandwidth calculation - provides fallback for NaN cases
  $: safeBandwidth = yScale && regios.length > 0 ? (yScale.bandwidth() || 0) : 0
</script>

<svg class={"barplot_" + sanitizeClassName(indicator.title)} style="height:74%">
  <g class="inner-chart-bar" transform="translate(0, {margin.top})">
    <!-- Show AHN5 notice for Nederland when AHN5 is selected (before other bars) -->
    {#if isAHN5Selected && graphWidth > 0}
      <text style="fill:#645F5E" x={graphWidth / 2} text-anchor="middle" font-size="15px" y={-5}
        >Nederland</text
      >
      <text style="fill:#888; font-style:italic" x={graphWidth / 2} text-anchor="middle" font-size="11px" y={12}
        >Niet voor heel Nederland beschikbaar</text
      >
    {/if}
    {#each stackedData as stacked, i}
      {#if graphWidth > 0}
      <g class="stack" fill={indicatorValueColorscale(stacked.key)}>
        {#each stacked as st}
          <rect
            on:mouseover={() => barPlotMouseOver(indicator, indicatorValueColorscale, st, stacked)}
            on:mouseout={barPlotMouseOut(indicator, st, stacked)}
            class={"barplot_rect" + sanitizeClassName(indicator.title) + sanitizeClassName(stacked.key) + st.data.group}
            x={xScale(st[0])}
            y={yScale(st.data.group) + (isAHN5Selected ? 30 : 0)}
            width={xScale(st[1]) - xScale(st[0])}
            height={yScale.bandwidth() / 2.0}
            stroke-width="4"
            style={st.data.group === "Nederland" && $configStore && $configStore.dashboardTitle === "Buurtdashboard Dordrecht"
              ? "visibility: hidden;"
              : ""}
          >
          </rect>
          {#if xScale(st[1]) - xScale(st[0]) > 40}
            <text
              text-anchor="middle"
              x={xScale(st[0]) + (xScale(st[1]) - xScale(st[0])) / 2}
              y={yScale(st.data.group) + 1.5 + (isAHN5Selected ? 30 : 0)}
              fill={checkContrast(indicatorValueColorscale(stacked.key)) ? "white" : "black"}
              dy="1.1em"
              font-size="14px"
              pointer-events="none">{getDisplayValue(st.data[stacked.key])}%</text
            >
          {/if}
        {/each}
      </g>
      {/if}
    {/each}
    {#each regios as regio, i}
      {#if regio !== "Nederland" || !($configStore && $configStore.dashboardTitle === "Buurtdashboard Dordrecht")}
        {#if graphWidth > 0 && safeBandwidth > 0}
          <text style="fill:#645F5E" x={graphWidth / 2} text-anchor="middle" font-size="15px" y={i * safeBandwidth - 5 + (isAHN5Selected ? 30 : 0)}
            >{getRegionName(regio)}</text
          >
        {/if}
      {/if}
    {/each}
  </g>
</svg>

<style>
  svg {
    width: 100%;
  }

  rect {
    transition: width 1.2s ease-out, x 1.2s ease-out;
  }
</style>
