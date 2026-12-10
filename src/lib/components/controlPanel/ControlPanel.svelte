<script>
  import { createEventDispatcher } from "svelte"
  import {
    allMunicipalitiesJSONData,
    allNeighbourhoodsJSONData,
    neighbourhoodSelection,
    municipalityCodeAbbreviation,
    districtTypeAbbreviation,
    municipalitySelection,
    selectedNeighbourhoodJSONData,
    neighbourhoodCodeAbbreviation,
    neighbourhoodNameAbbreviation,
    municipalityNameAbbreviation,
    modal,
    neighbourhoodsInMunicipalityJSONData,
    configStore,
  } from "$lib/stores"
  import lodash from "lodash"
  const { orderBy } = lodash
  import OverDitDashboard from "$lib/components/OverDitDashboard.svelte"
  import { bind } from "svelte-simple-modal"
  import IndicatorFilter from "./indicatorFilter.svelte"
  import GemeenteSelect from "./GemeenteSelect.svelte"
  import BuurtSelect from "./BuurtSelect.svelte"
  import InfoIcon from "$lib/components/InfoIcon.svelte"
  import { t } from "$lib/i18n/translate.js"

  const dispatch = createEventDispatcher()

  export let allIndicators

  let lijstAlleGemeentesVoorDropdown
  let lijstAlleBuurtenInMunicipalityVoorDropdown
  $: if ($allMunicipalitiesJSONData?.features) {
    lijstAlleGemeentesVoorDropdown = $allMunicipalitiesJSONData.features
      .filter(municipality => municipality?.properties) // Filter out null/invalid features
      .map((municipality) => {
        return {
          value: municipality.properties[$municipalityCodeAbbreviation],
          label: limitDropdownLabelLength(municipality.properties[$municipalityNameAbbreviation]),
        }
      })
    lijstAlleGemeentesVoorDropdown = orderBy(lijstAlleGemeentesVoorDropdown, [(municipality) => municipality.label], ["asc"])
  }
  $: if ($municipalitySelection !== null && $neighbourhoodsInMunicipalityJSONData?.features) {
    lijstAlleBuurtenInMunicipalityVoorDropdown = $neighbourhoodsInMunicipalityJSONData.features
      .filter(neighbourhood => neighbourhood?.properties) // Filter out null/invalid features
      .map((neighbourhood) => {
        return {
          value: neighbourhood.properties[$neighbourhoodCodeAbbreviation],
          label: limitDropdownLabelLength(neighbourhood.properties[$neighbourhoodNameAbbreviation]),
        }
      })
    lijstAlleBuurtenInMunicipalityVoorDropdown = orderBy(
      lijstAlleBuurtenInMunicipalityVoorDropdown,
      [(neighbourhood) => neighbourhood.label],
      ["asc"],
    )
  }

  $: districtType =
    $allNeighbourhoodsJSONData && $neighbourhoodSelection !== null && $selectedNeighbourhoodJSONData && $selectedNeighbourhoodJSONData.properties[$districtTypeAbbreviation]
      ? $selectedNeighbourhoodJSONData.properties[$districtTypeAbbreviation]
      : t("geen_wijktype")

  function limitDropdownLabelLength(label) {
    return label.length > 31 ? label.slice(0, 29) + "..." : label
  }

  const laatMeerInfoPanelZien = (type) => {
    modal.set(bind(OverDitDashboard, { type: type }))
  }
</script>

<!-- <div class='selection'></div> -->

<div class="search">
  <div>
    {#if $configStore.sidebarImage}
      <!-- Achtergrondafbeelding, decoratief -->
      <img src={$configStore.sidebarImage} class="dord-icon" alt="" />
    {/if}
    <!-- Echte knoppen en een link met de tekst erin, zodat ze met het toetsenbord
         werken en een naam hebben voor schermlezers (WCAG 2.1.1, 4.1.2). De iconen
         zijn decoratief: de tekst ernaast is de naam. -->
    <div class="download-and-about top-icons">
      <button type="button" class="about intro-icon" on:click={() => laatMeerInfoPanelZien("intro")}>
        <!-- Zelfde i-icoon als in de tegels, omgekeerd voor de donkere zijbalk -->
        <InfoIcon size={30} fill="white" color={$configStore.backgroundColor || "#36575B"} />
        <span class="download-and-about-text">Intro dashboard</span>
      </button>
      <!-- Original carousel code (kept for reference):
      <div class="about" on:click={() => laatMeerInfoPanelZien("graphs")}>
        <img src="./uitleg-grafieken.png" width="40px" />
        <p class="download-and-about-text">{t("Uitleg_grafieken")}</p>
      </div>
      -->
      <button type="button" class="about" on:click={() => dispatch('openTutorial')}>
        <!-- Studentenpetje; neemt de witte tekstkleur van de knop over -->
        <svg class="tutorial-icon" width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
          <polygon points="12,3 23,8.5 12,14 1,8.5" />
          <path d="M5.5 12.1 L12 15.4 L18.5 12.1 V16.3 C18.5 18.2 15.6 19.8 12 19.8 C8.4 19.8 5.5 18.2 5.5 16.3 Z" />
          <line x1="20.6" y1="9.3" x2="20.6" y2="15.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
          <circle cx="20.6" cy="16" r="1.2" />
        </svg>
        <span class="download-and-about-text">Tutorial</span>
      </button>
      <a
        class="download download-icon"
        href={$configStore.dataDownloadLocation}
        download="BuurtdashboardDataDownload.xlsx"
      >
        <img src="./download.png" width="30px" alt="" />
        <span class="download-and-about-text">Download data</span>
      </a>
    </div>
    <br />
    <GemeenteSelect {lijstAlleGemeentesVoorDropdown} />
    <BuurtSelect {lijstAlleBuurtenInMunicipalityVoorDropdown} />
    {#if $neighbourhoodSelection !== null}
      <p style="color:white">{t("Wijktype")}: <strong>{districtType}</strong></p>
    {/if}
    <IndicatorFilter {allIndicators} />
  </div>
</div>

<style>
  .search {
    padding: 10px 40px 10px 40px;
  }

  .download-and-about {
    display: flex;
    justify-content: space-evenly;
    align-items: center;
    margin-top: 0px;
    margin-bottom: 0px;
    color: white;
  }

  .download,
  .about {
    float: left;
    display: flex;
    justify-content: center;
    align-items: center;
    flex-direction: column;
    cursor: pointer;
    /* knop- en linkopmaak van de browser neutraliseren */
    background: none;
    border: none;
    padding: 0;
    margin: 0;
    font: inherit;
    color: inherit;
    text-decoration: none;
  }

  .download:focus-visible,
  .about:focus-visible {
    outline: 2px solid white;
    outline-offset: 4px;
    border-radius: 4px;
  }

  /* Opacity in plaats van visibility: visibility: hidden haalt de tekst ook bij
     schermlezers weg, en dan hebben de knoppen geen naam. */
  .download-and-about-text {
    display: block;
    opacity: 0;
    margin-top: 5px;
    margin-bottom: 0px;
  }

  .download:hover .download-and-about-text,
  .about:hover .download-and-about-text,
  .download:focus-visible .download-and-about-text,
  .about:focus-visible .download-and-about-text {
    opacity: 1;
  }

  .dord-icon {
    position: absolute;
    top: -20px;
    left: 0;
    width: 100%;
    height: 65%;
    z-index: -1000;
  }

</style>
