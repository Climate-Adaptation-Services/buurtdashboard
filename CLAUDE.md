# Buurtdashboard SvelteKit App

## ⚠️ VERPLICHT BIJ ELKE RESPONSE

**STOP. Check deze 3 punten voordat je antwoordt:**

1. **NIET INSTEMMEN** - Zeg nooit "je hebt gelijk", "goed punt", etc. Check eerst of de aanname klopt.
2. **ALTERNATIEF** - Noem minimaal 1 andere aanpak, ook als je denkt dat je oplossing goed is.
3. **ONZEKERHEID** - Label wat je niet zeker weet. "Ik denk..." of "Aanname:" gebruiken.

**Bij twijfel**: Vraag of onderzoek eerst. Niet raden en doen alsof je het zeker weet.

---

A SvelteKit-based neighborhood dashboard application with interactive maps, charts, and indicators. Features **progressive loading** for optimal perceived performance.

📖 **For detailed documentation, see [.claude/project.md](.claude/project.md)**

## Quick Start

```bash
npm install          # Install dependencies
npm run dev          # Start development server (http://localhost:5173)
```

## Development Commands

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run check` - Run Svelte type checking
- `npm run precalculate-nederland` - Regenerate Nederland aggregates (after data updates)
- `node scripts/split-csv-per-gemeente.js` - Split de landelijke CSV per gemeente
- `node scripts/simplify-buurt-topojson.js` - Vereenvoudig de buurtgeometrie offline

## Testing

```bash
npx playwright test           # Run all tests
npx playwright test --ui      # Interactive UI mode
```

Tests located in `/tests/`

## Data Management

### Current Dataset
- **Version**: `20261209` (December 2026)
  - Getallen identiek aan 20261207. Wel 20 ongebruikte kolommen geschrapt (257 -> 237),
    waaronder `Wijktype` (de app leest nu `def_wijkty`, zie `districtTypeAbbreviation`
    in `stores.js`) en `Oppervlakte_Water_VSK_m2`
  - **Aangeleverd met komma-decimalen**; voor upload omgezet met
    `scripts/comma-decimals-to-point.js`. Tekstvelden hebben nu echte komma's
    ("Klavergriend, Klippriend…", AHN-jaren "2010, 2009"); eerder stonden daar punten
  - 20261207 t.o.v. 20260922: `ses_woa`, `broze_gezondheid`, `sterk_eenzaam` en
    `percentage_huurwoningen` aangevuld/hersteld (o.a. heel Amsterdam)
- **CSV**: `Buurt2024BuurtdashboardDataset20261209.csv.gz`
- **Data download**: `data-download/Downloadbuurtdashboard_20261209.xlsx`
- **Per gemeente**: `csvdata/per-gemeente-20261209/<gemeentecode>.csv.gz` (342 bestanden)
  - Dit is wat de app daadwerkelijk laadt; de landelijke CSV is alleen nog bron
  - Zie "Data laadt per gemeente" hieronder
- **Config Portal**: Single source of truth for data URLs and indicator configs
  - **Live**: https://buurtdashboard-config-portal.cas-platform.com (= `CONFIG_PORTAL_URL` in `datasets.js`)
  - Domeinen sinds 10 dec 2026 op **cas-platform.com** (DNS bij zxcs, A-record naar Vercel):
    dashboard `buurtdashboard.cas-platform.com`, dev-branch `buurtdashboard-dev.cas-platform.com`
    (gebouwd met `VITE_CONFIG_MODE=dev`), portal `buurtdashboard-config-portal.cas-platform.com`
  - De oude adressen (`*.cas-platform.nl`, `*.vercel.app`) werken nog, maar gebruik ze niet
    in code: overheidsnetwerken (o.a. I&W) blokkeren `*.vercel.app`
  - **Source**: `../buurtdashboard-config-portal/` (sibling folder)
  - **Dev mode**: Use `VITE_CONFIG_MODE=dev npm run dev` to test unpublished changes

### Updating Data
0. **Controleer het decimaalteken.** Staan er komma's in getallen (`0,1737`), zet ze dan
   eerst om: `node scripts/comma-decimals-to-point.js <aangeleverd.csv> generated/<naam>.csv`.
   Check ook of er kolommen verdwenen zijn die de code of het portal nog gebruikt
1. Upload new data files to the bucket (Hetzner, `S3_BASE_URL` in `datasets.js`)
   - CSV (gz) in `csvdata/`, Excel-download in `data-download/`, naast de oude bestanden
2. Update URLs in **Config Portal** (https://buurtdashboard-config-portal.cas-platform.com)
   - CSV Data URL in `dashboard_configs` table
   - Data Download URL
3. Update indicator configs if column names changed (in `indicators` table)
4. Update `DATASET_VERSION` in `src/lib/datasets.js`
5. **Split de CSV per gemeente**: `VITE_CONFIG_MODE=dev node scripts/split-csv-per-gemeente.js`
   - Schrijft naar `generated/csv-per-gemeente/` (gitignored)
   - Upload die map naar `csvdata/per-gemeente-<versie>/` en werk
     `PER_MUNICIPALITY_CSV_BASE` in `src/lib/datasets.js` bij
   - **Zonder deze stap laadt het dashboard geen enkele waarde**
6. Run `VITE_CONFIG_MODE=dev npm run precalculate-nederland`
7. Test with `VITE_CONFIG_MODE=dev npm run dev`
8. Publish to production in Config Portal
9. Commit and deploy

Bij een nieuwe buurt-GeoJSON hoort ook: `node scripts/simplify-buurt-topojson.js`,
resultaat uploaden en `BUURT_GEOJSON_URL` bijwerken. De client vereenvoudigt niet
meer zelf - zie "Data laadt per gemeente".

Note: The precalculate script fetches both CSV URL and indicator config from Config Portal (single source of truth).

### Data laadt per gemeente (sinds 20260922)

De app laadde alle 14.574 buurten x 257 kolommen in een keer: ruim 220 MB geheugen,
waardoor iOS Safari het tabblad afschoot. Nu:

- **Bij opstarten**: alleen de buurtgeometrie (`Buurt2024_presimplified.json.gz`,
  2,4 MB). Die draagt zelf `buurtcode2024`, `buurtnaam`, `gemeentecode` en
  `gemeentenaam`, dus de gemeentefilter werkt zonder CSV.
- **Bij gemeenteselectie**: `src/lib/services/loadMunicipalityData.js` haalt dat ene
  gemeentebestand op (gemiddeld 40 KB) en voegt de waarden toe aan de features van
  die gemeente. Al geladen gemeenten worden overgeslagen.
- **Nederland-brede cijfers** komen uit `static/nederland-aggregates.json`, niet uit
  de ruwe data. Dat bestand bevat ook `ahnOptions`: per indicator welke AHN-versies
  landelijk data hebben en welke jaren daarin voorkomen (gebruikt door `YearSwitch`
  en `GlobalYearSwitch`).
- **De geometrie wordt niet meer in de browser vereenvoudigd.** Dat gebeurde met
  `presimplify()` + `simplify(0.000001)` bij elke lading en kostte een piek van
  237 MB. Nu offline via `scripts/simplify-buurt-topojson.js`.

Resultaat: van ~264 MB naar ~31 MB, download van 17,6 naar 2,9 MB.

**Let op bij wijzigingen**: code die `$allNeighbourhoodsJSONData` gebruikt voor
landelijke cijfers werkt niet meer - buiten de gekozen gemeente hebben features geen
indicatorwaarden. Gebruik `nederlandAggregates`.

### ⚠️ Minimumaantal panden - hardcoded, NIET in het Config Portal

Sinds 8 december 2026 (dataset 20261207) toont **"Waterdiepte rond panden bij korte extreme regen >20cm"**
(`perc_meerdan20cm_excl_onbekend`) **geen data** voor buurten met **minder dan 10 panden**
in `Aantal_panden_min_Onbekend`, en ook als die telling leeg is. Een percentage van een
handvol panden is geen betrouwbaar buurtcijfer. Het gaat om 526 buurten.

- **Regel staat in `src/lib/utils/minimumCountRules.js`.** Pas hem daar aan, niet in het
  portal: wie alleen het portal bekijkt, ziet deze regel niet.
- **Geldt ook voor de statistieken.** In de app via `getRawValue` (kaart, tooltip,
  beeswarm, gemeentecijfer, kleurschaal), voor het Nederland-cijfer via `readValue` in
  `precalculate-nederland.js`.
- **Na een wijziging**: `VITE_CONFIG_MODE=dev npm run precalculate-nederland`. Het script
  meldt hoeveel buurten geraakt worden en waarschuwt als een kolom uit de regel niet in
  de CSV staat (bv. na hernoemen).
- Effect bij invoering: 435 buurten verloren hun waarde; Nederland-mediaan 2,55 -> 2,6%.

### Internationalization
- **Engelse indicatorteksten staan in het Config Portal**, naast de Nederlandse: velden
  `title_en`, `subtitel_en`, `plot_titel_en`, `tekst_vraagteken_en`, `domein_en`. De
  config-CSV levert ze als `Titel EN`, `Subtitel EN`, enz.; `setupIndicators.js` leest ze.
  Leeg = de Nederlandse tekst. Het portal toont "Engels ontbreekt" bij indicatoren zonder
  Engelse titel. (Tot dec 2026 stond dit in een los JSON-bestand dat uit de pas liep.)
- `Domein EN` moet evenveel labels hebben als `Domein`, in dezelfde volgorde: klassen
  worden op positie gekoppeld. Bij een ander aantal valt de app terug op Nederlands
- `nederland-aggregates.json` gebruikt de **Nederlandse klassenamen** als sleutel.
  `indicator.dutchClassNames` (getoond label -> Nederlands label) vertaalt ze in
  `BarPlot.svelte`. Zonder die vertaling blijft een staafgrafiek in het Engels leeg
- UI-teksten (knoppen, meldingen): `src/lib/i18n/nl.js` en `en.js`
- Components use `dutchTitle` for store keys (language-independent)
- **Herken een indicator nooit aan zijn titel** (die verschilt per taal en kan in het
  portal hernoemd worden). Gebruik `isIndicator()` uit `src/lib/utils/indicatorColumns.js`,
  dat op de eerste kolom kijkt

## Key Architecture

### Data Flow
1. Server loads config + CSV
2. Client renders UI with loading states
3. GeoJSON loads in background
4. Progressive enhancement as data arrives

### Key Files
- `src/lib/datasets.js` - All data URLs and version
- `src/lib/stores.js` - Application state
- `src/lib/components/Map.svelte` - Leaflet + D3 map
- `src/lib/services/prepareJSONData.js` - Data processing (geometrie; geen CSV meer)
- `src/lib/services/loadMunicipalityData.js` - Haalt buurtdata per gemeente op
- `src/lib/utils/createIndicatorColorScale.js` - Gedeelde kleurschaal (tegel + modal)
- `src/lib/utils/interactionScope.js` - Beperkt DOM-lookups tot de kaartmodal
- `src/lib/utils/minimumCountRules.js` - Minimumaantal panden per kolom (hardcoded, niet in het portal)
- `src/lib/components/MapModal.svelte` - Uitvergrote kaart naast de grafiek
- `src/lib/utils/indicatorColumns.js` - Speciale gevallen per indicator, op kolom (niet op titel)
- `scripts/precalculate-nederland.js` - Nederland aggregates + ahnOptions
- `generated/` - Uitvoer van de scripts, gitignored; hoort in de bucket, niet in static/

### Performance Features
- Data per gemeente in plaats van landelijk (geheugen: ~264 MB -> ~31 MB)
- Geometrie offline vereenvoudigd, niet in de browser
- Viewport virtualization for large municipalities
- Precalculated Nederland aggregates (13,000+ neighborhoods)
- Per-indicator reactive stores
- IndexedDB caching

## Dependencies

- **Framework**: SvelteKit with adapter-vercel
- **Maps**: Leaflet.js
- **Visualizations**: D3.js
- **Testing**: Playwright
- **Data Processing**: fflate, d3-dsv

## Deployment

Configured for **Vercel** deployment with `@sveltejs/adapter-vercel`.

## Troubleshooting

### Data Not Showing
- Check CSV column names match config `indicator_naam_tabel` field in Supabase
- **Scheidingsteken moet `;` zijn en het decimaalteken een punt.** De app
  normaliseert geen komma's: `parseFloat("39,41")` wordt 39 en `+"39,41"` wordt NaN.
  Een komma-CSV laadt zonder foutmelding en toont stilletjes verkeerde waarden.
  Omzetten: `scripts/comma-decimals-to-point.js`
- **Nederland-cijfer leeg of ontbreekt na een titelwijziging in het portal?**
  `nederland-aggregates.json` is op indicatortitel gesleuteld. Draai na elke
  titelwijziging `VITE_CONFIG_MODE=dev npm run precalculate-nederland` (de console
  toont dan "Geen voorberekende Nederland-waarde voor …")
- Is er een nieuwe CSV? Draai ook `scripts/split-csv-per-gemeente.js` - zonder die
  splitsing vindt de app geen waarden
- Waterdiepte >20cm leeg in een buurt met weinig panden? Dat is bewust: zie
  "Minimumaantal panden" hierboven
- Check browser console for errors
- AHN column naming: old-style uses no underscore (`PET29tm34pAHN4`), new-style uses underscore (`BKBgraad_Tot_percLand_AHN3`)
- Percentage values: 0-1 decimals worden alleen bij `PET*`-kolommen x100 gedaan
  (`calcPercentagesForEveryClass.js`; in `precalculate-nederland.js` via
  `indicatorsNeedingConversion`). `perc*`-kolommen staan al in 0-100 - de
  `perc`-check in `Stat.svelte` kiest alleen het `%`-teken
- Invalid/missing data values: -9999, -9995, -9991 hebben een eigen melding in beeld;
  -99997 (CBS-onderdrukking) telt als gewoon "geen data". Zie `NO_DATA_CODES` en
  `GENERIC_NO_DATA_CODES` in `src/lib/utils/valueRetrieval.js` - zet een code alleen
  in de eerste als er een vertaalsleutel voor bestaat, anders verschijnt de sleutel
  zelf in beeld

### Config Portal Database
- **Dev table**: `indicators` (for testing unpublished changes)
- **Published table**: `indicators_published` (production)
- Key columns:
  - `indicator_naam_tabel` - CSV column name(s), comma-separated for aggregated indicators
  - `domein` - Class labels for aggregated indicators
  - `ahn_version` - Available AHN versions (e.g., "AHN3,AHN5")

### Map Issues
- Verify GeoJSON loaded in stores
- Ensure map container has dimensions
- **Zwarte buurten** = geen geldige waarde. Bij een gemeentewissel is dat kort normaal
  terwijl de data binnenkomt; `isLoadingMunicipalityData` toont zolang een spinner
- **Kaartmodal**: klassenamen zijn afgeleid van `indicator.title`, dus met de modal open
  staat dezelfde indicator twee keer in de DOM. Gebruik `scopedSelect` uit
  `interactionScope.js` voor DOM-lookups, anders landen tooltips op de tegel erachter

For more details, see [.claude/project.md](.claude/project.md).
