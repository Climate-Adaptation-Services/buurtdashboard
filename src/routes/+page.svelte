<script>
  import ControlPanel from "$lib/components/controlPanel/ControlPanel.svelte"
  import Indicator from "$lib/components/Indicator.svelte"
  import Map from "$lib/components/Map.svelte"
  import Tooltip from "$lib/components/Tooltip.svelte"
  import Tutorial from "$lib/components/Tutorial.svelte"

  import {
    neighbourhoodSelection,
    indicatorsSelection,
    municipalitySelection,
    modal,
    mapModal,
    URLParams,
    allNeighbourhoodsJSONData,
    nederlandAggregates,
    configStore,
    isUpdatingIndicators,
    lang,
  } from "$lib/stores"
  import { setupIndicators } from "$lib/services/setupIndicators.js"
  import Modal from "svelte-simple-modal"
  import { t } from "$lib/i18n/translate.js"
  import { browser } from "$app/environment"
  import LoadingIcon from "$lib/components/LoadingIcon.svelte"
  import { setLanguage } from "$lib/utils/setLanguage.js"
  import { processURLParameters } from "$lib/services/urlManager.js"
  import { initializeURLManagement } from "$lib/services/urlManager.js"
  import { setupAHNSelecties } from "$lib/services/setupAHNSelecties.js"
  import { getIndicatorAttribute } from "$lib/utils/getIndicatorAttribute.js"
  import { onMount, tick } from "svelte"
  import { BUURT_GEOJSON_URL, MUNICIPALITY_JSON_URL } from "$lib/datasets"
  import { prepareJSONData, processMunicipalityData } from "$lib/services/prepareJSONData"
  import { ensureMunicipalityDataLoaded, isLoadingMunicipalityData } from "$lib/services/loadMunicipalityData"
  import { gunzipSync, strFromU8 } from "fflate"

  export let data



  let screenWidth = 1000 //default value
  let mapWidth
  let mapHeight
  const indicatorHeight = 650

  // Set Nederland aggregates immediately for fast initial load
  if (data.nederlandAggregates) {
    nederlandAggregates.set(data.nederlandAggregates)
  }

  // Set dashboard config with portal URLs (single source of truth)
  if (data.dashboardConfig) {
    configStore.set(data.dashboardConfig)
  }

  // Taal vóór de eerste render zetten. t() leest de taal niet reactief, dus het
  // zijpaneel (dat meteen getekend wordt) bleef anders Nederlands in de Engelse versie.
  // Kan hier veilig: ssr staat uit (+layout.js).
  setLanguage(data)

  let displayedIndicators = []
  let allIndicators = []
  let isInitialized = false
  let showTutorial = false

  // GeoJSON data will be loaded client-side for progressive rendering
  let municipalityGeoJson = null
  let neighbourhoodGeoJson = null
  let isLoadingGeoJSON = true

  // Load GeoJSON data client-side after component mounts
  onMount(async () => {
    // Setup AHN selections first (de taal staat al, zie boven)
    setupAHNSelecties(data)

    // Setup indicators immediately so UI can be shown
    allIndicators = setupIndicators(data, "Effecten", "Gebiedskenmerken", "Kwetsbaarheid")
    displayedIndicators = allIndicators
    isInitialized = true

    // Wait for Svelte to render the UI and browser to paint, then remove loading screen
    await tick()
    await new Promise(resolve => requestAnimationFrame(resolve))
    const loader = document.getElementById('app-loading')
    if (loader) loader.remove()

    // Load all data in background — municipality first so map appears early
    ;(async () => {
      try {
        // De landelijke CSV wordt niet meer in één keer ingeladen; de gegevens
        // komen per gemeente binnen via ensureMunicipalityDataLoaded.
        const municipalityFetch = fetch(MUNICIPALITY_JSON_URL)
        const neighbourhoodFetch = fetch(BUURT_GEOJSON_URL)

        // Process municipality as soon as it arrives (small file ~500KB)
        // This sets allMunicipalitiesJSONData → map overlay disappears
        municipalityGeoJson = await municipalityFetch.then(r => r.json())
        await processMunicipalityData(municipalityGeoJson, MUNICIPALITY_JSON_URL)

        const neighbourhoodResponse = await neighbourhoodFetch
        const neighbourhoodBuffer = await neighbourhoodResponse.arrayBuffer()
        const decompressed = gunzipSync(new Uint8Array(neighbourhoodBuffer))
        neighbourhoodGeoJson = JSON.parse(strFromU8(decompressed))

        // Lege CSV: de geometrie wordt verwerkt, de waarden volgen per gemeente
        await prepareJSONData([municipalityGeoJson, neighbourhoodGeoJson], [], {
          municipalityUrl: MUNICIPALITY_JSON_URL,
          neighbourhoodUrl: BUURT_GEOJSON_URL
        })

        // Was er al een gemeente gekozen via de URL, dan die meteen ophalen
        if ($municipalitySelection) {
          await ensureMunicipalityDataLoaded($municipalitySelection)
        }

        isLoadingGeoJSON = false
      } catch (error) {
        console.error('Error loading data:', error)
        isLoadingGeoJSON = false
      }
    })()
  })

  // Paginataal volgt de gekozen taal, zodat schermlezers de juiste uitspraak
  // gebruiken (WCAG 3.1.1). app.html begint op "nl".
  $: if (browser && $lang) document.documentElement.lang = $lang

  $: pageTitle = $configStore?.dashboardTitle || "Buurtdashboard"
  // t() leest de taal niet reactief; door $lang mee te geven wordt de tekst
  // opnieuw bepaald zodra setLanguage() in onMount de taal heeft gezet.
  const translateForLang = (/** @type {string} */ _currentLang, /** @type {string} */ key) => t(key)
  $: skipLinkText = translateForLang($lang, "Naar_indicatoren")

  // Check if we're in an iframe
  const isIframe = browser && window.parent !== window

  // Version marker for debugging (dev mode only)
  if (browser && import.meta.env.DEV) {
    console.log('%c🔧 Buurtdashboard Version Check', 'background: #222; color: #bada55; font-size: 14px; padding: 4px;');
    console.log('Mode:', isIframe ? '🖼️ IFRAME' : '🌐 STANDALONE');
    console.log('Cache version: 6');
  }

  // Load URL params if standalone page (not in iframe)
  // Only run once on mount to avoid overwriting postMessage params
  let hasLoadedStandaloneParams = false
  $: if (browser && !isIframe && !hasLoadedStandaloneParams) {
    URLParams.set(new URLSearchParams(window.location.search))
    hasLoadedStandaloneParams = true
  }

  // Listen for postMessage from parent if iframe
  $: if (browser && isIframe) {
    initializeURLManagement()
  }

  // zodra allNeighbourhoodsJSONData geladen is, lees de url parameters
  let urlParametersProcessed = false
  $: if ($allNeighbourhoodsJSONData && !urlParametersProcessed) {
    processURLParameters()
    urlParametersProcessed = true
  }


  // Buurtgegevens van de gekozen gemeente bijladen zodra er een selectie is
  $: if (browser && $municipalitySelection && $allNeighbourhoodsJSONData) {
    ensureMunicipalityDataLoaded($municipalitySelection).catch((error) => {
      console.error('Kon gemeentegegevens niet laden:', error)
    })
  }

  // Only react to indicator selection changes after initialization
  $: if (isInitialized) {
    onChangeIndicatorenSelectie($indicatorsSelection)
  }

  function onChangeIndicatorenSelectie(_) {
    // Directly update displayed indicators without clearing first
    const newDisplayedIndicators = $indicatorsSelection.length === 0 ? allIndicators : allIndicators.filter((d) => $indicatorsSelection.includes(d["title"]))

    // Only do the complex reset if indicators actually changed
    if (JSON.stringify(displayedIndicators.map(d => d.title)) !== JSON.stringify(newDisplayedIndicators.map(d => d.title))) {
      const tempGemeenteSelection = $municipalitySelection
      const tempBuurtSelection = $neighbourhoodSelection

      // Set flag to prevent zoom during this temporary change
      isUpdatingIndicators.set(true)

      municipalitySelection.set(null)
      neighbourhoodSelection.set(null)

      displayedIndicators = newDisplayedIndicators

      // Restore selections after a brief delay
      setTimeout(() => {
        municipalitySelection.set(tempGemeenteSelection)
        neighbourhoodSelection.set(tempBuurtSelection)
        // Clear flag after restoration completes
        setTimeout(() => isUpdatingIndicators.set(false), 10)
      }, 1)
    }
  }
</script>

<svelte:window bind:innerWidth={screenWidth} />

<svelte:head>
  <title>{pageTitle}</title>
  <link href="https://fonts.googleapis.com/css?family=Roboto" rel="stylesheet" />
</svelte:head>

<!-- Toegankelijkheid: skiplink langs het bedieningspaneel en een (onzichtbare) h1,
     zodat schermlezers de pagina kunnen overzien. De tegeltitels zijn h2. -->
<a href="#indicatoren" class="skip-link">{skipLinkText}</a>
<h1 class="sr-only">{pageTitle}</h1>

<div class="container" style="justify-content:{screenWidth < 800 ? 'center' : 'left'}">
  <div class="sidebar" style="position:{screenWidth > 800 ? 'fixed' : 'relative'}">
    <div class="control-panel"><ControlPanel {allIndicators} on:openTutorial={() => showTutorial = true} /></div>
    <div class="map" class:dordrecht={$configStore.categoryPath === '-dordrecht'} bind:clientWidth={mapWidth} bind:clientHeight={mapHeight}>
      <Map {mapWidth} {mapHeight} mapType={"main map"} />
    </div>
  </div>

  <!-- <main> is het landmark voor de indicatoren en het doel van de skiplink -->
  <main id="indicatoren" class="indicators" style="margin-left:{screenWidth > 800 ? 400 : 0}px">
    {#each displayedIndicators as indicator (indicator.title)}
      {#if getIndicatorAttribute(indicator, indicator.attribute)}
        <div
          class="indicator"
          style="height:{indicatorHeight}px"
          data-indicator-title={indicator.dutchTitle || indicator.title}
          data-indicator-type={indicator.numerical ? 'numerical' : 'categorical'}
        >
          <Indicator {indicatorHeight} {indicator} isLoading={isLoadingGeoJSON || $isLoadingMunicipalityData} />
        </div>
      {/if}
    {/each}
  </main>

  <Tooltip />

  <Modal show={$modal}></Modal>

  <!-- Eigen instantie voor de uitvergrote kaart: bredere window, eigen context-key -->
  <Modal
    show={$mapModal}
    key="map-modal"
    styleWindow={{ width: "min(1100px, 92vw)" }}
    ariaLabel={t("Kaart_vergroten")}
  ></Modal>
</div>

<!-- Tutorial overlay -->
<Tutorial bind:isOpen={showTutorial} />

<style>
  .container {
    display: flex;
    flex-wrap: wrap;
  }

  .sidebar {
    flex: 1;
    display: flex;
    flex-direction: column;
    /* position: fixed maakt hier een eigen stapelcontext. Zonder z-index valt die
       terug op de DOM-volgorde en komen de indicatoren erbovenop - waardoor het
       keuzemenu van het indicatorfilter erachter verdween. */
    z-index: 10;
    /* min() zodat de sidebar nooit breder wordt dan het scherm: een vaste 400px
       liep op iPhones van 375 en 390px buiten beeld */
    min-width: min(400px, 100%);
    height: 100vh;
    /* dvh volgt de zichtbare hoogte op iOS, waar 100vh de adresbalk negeert */
    height: 100dvh;
  }

  /* Let op: `.indicators` is ook een interne klassenaam van svelte-select (het
     bakje met de chevron en het kruisje in de gemeente- en buurtkiezer). Een kale
     .indicators-regel raakt dat element mee en laat de value-container naar 0px
     krimpen, waardoor de gemeentekiezer leeg lijkt. Vandaar de kindselector: de
     indicatorkolom is het enige directe kind van .container met deze klasse. */
  .container > .indicators {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    min-width: min(360px, 100%);
    /* Eigen stapelcontext, zodat de z-indexen binnen de indicatorkaarten
       (BEBSwitch en LoadingIcon staan op 1000) alleen binnen deze kolom gelden en
       niet met de zijbalk concurreren. De z-index op .sidebar hierboven is
       daarvoor niet genoeg: die kolom is zelf geen stapelcontext, dus schoven die
       kinderen bij het scrollen alsnog over het keuzemenu heen. 1 volstaat, de
       zijbalk staat op 10. <Tooltip /> en de modal staan buiten deze kolom en
       blijven dus overal bovenop. */
    position: relative;
    z-index: 1;
  }



  .control-panel {
    flex: 3;
    margin-top: 20px;
  }

  .map {
    flex: 6;
  }

  .map.dordrecht {
    flex: 3;
  }

  /* Onder 800px staat de sidebar boven de indicatoren in plaats van ernaast.
     De vaste hoogte van 100dvh knelt daar: het controlepaneel is over de volle
     breedte hoger dan zijn 1/3 en kan niet krimpen onder zijn eigen inhoud
     (min-height: auto op flexitems), waardoor de kaart de rest kreeg. Laat de
     sidebar meegroeien en geef de kaart een eigen hoogte. */
  @media (max-width: 800px) {
    .sidebar {
      height: auto;
    }

    .control-panel {
      flex: 0 0 auto;
    }

    .map {
      flex: 0 0 auto;
      height: 60dvh;
    }

    .map.dordrecht {
      flex: 0 0 auto;
    }
  }

  .indicator {
    flex: 1;
    margin: 10px;
    /* 360px plus 2x10px marge is 380px en past niet op een iPhone SE (375px) */
    min-width: min(360px, calc(100% - 20px));
    max-width: 450px;
    background-color: white;
    border-radius: 10px;
  }


</style>
