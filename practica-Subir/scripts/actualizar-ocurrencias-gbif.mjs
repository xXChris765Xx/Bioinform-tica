import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = resolve(ROOT, 'assets/gbif-occurrences.json');
const GBIF_SEARCH_URL = 'https://api.gbif.org/v1/occurrence/search';
const RECORDS_PER_COUNTRY = 300;
const SPECIES = [
    { commonName: 'Limonero', scientificName: 'Citrus limon' },
    { commonName: 'Tomate', scientificName: 'Solanum lycopersicum' },
    { commonName: 'Frijol', scientificName: 'Phaseolus vulgaris' }
];

async function searchGbif(parameters) {
    const url = new URL(GBIF_SEARCH_URL);
    url.search = parameters.toString();
    const response = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'BioCultivo-Practica06/1.0 (educational geospatial viewer)' },
        signal: AbortSignal.timeout(30_000)
    });
    if (!response.ok) throw new Error(`GBIF respondió HTTP ${response.status} para ${url.searchParams.get('scientificName')}.`);
    return response.json();
}

function validPoint(record) {
    const lat = Number(record.decimalLatitude);
    const lon = Number(record.decimalLongitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

    return {
        lat,
        lon,
        key: record.key ?? null,
        year: record.year ?? null,
        locality: record.locality ?? null,
        stateProvince: record.stateProvince ?? null,
        country: record.country ?? record.countryCode ?? null,
        countryCode: record.countryCode ?? null,
        datasetKey: record.datasetKey ?? null,
        license: record.license ?? null
    };
}

async function collectSpecies(species) {
    const base = new URLSearchParams({
        scientificName: species.scientificName,
        hasCoordinate: 'true',
        occurrenceStatus: 'PRESENT'
    });
    const facetsQuery = new URLSearchParams(base);
    facetsQuery.set('facet', 'country');
    facetsQuery.set('facetLimit', '5');
    facetsQuery.set('facetMincount', '1');
    facetsQuery.set('limit', '0');
    const overview = await searchGbif(facetsQuery);
    const countryCounts = overview.facets?.find((facet) => facet.field?.toLowerCase() === 'country')?.counts ?? [];
    const countries = countryCounts.filter((entry) => /^[A-Z]{2}$/.test(entry.name)).slice(0, 5);
    const pages = await Promise.all(countries.map(async (entry) => {
        const query = new URLSearchParams(base);
        query.set('country', entry.name);
        query.set('limit', String(RECORDS_PER_COUNTRY));
        query.set('offset', '0');
        return searchGbif(query);
    }));

    let records = pages.flatMap((page) => page.results ?? []);
    if (!records.length) {
        const query = new URLSearchParams(base);
        query.set('limit', String(RECORDS_PER_COUNTRY));
        query.set('offset', '0');
        const page = await searchGbif(query);
        records = page.results ?? [];
    }

    const seen = new Set();
    const points = records.flatMap((record) => {
        const point = validPoint(record);
        if (!point) return [];
        const identity = point.key ?? `${point.lat}:${point.lon}:${point.year ?? ''}`;
        if (seen.has(identity)) return [];
        seen.add(identity);
        return [point];
    });
    if (!points.length) throw new Error(`GBIF no devolvió coordenadas para ${species.scientificName}; no se guardó un archivo incompleto.`);

    return [species.scientificName, {
        commonName: species.commonName,
        scientificName: species.scientificName,
        count: Number(overview.count ?? 0),
        loaded: points.length,
        countries: countries.map((entry) => entry.name),
        points
    }];
}

const entries = await Promise.all(SPECIES.map(async (species) => {
    console.log(`Descargando ${species.scientificName}…`);
    const entry = await collectSpecies(species);
    console.log(`  ${entry[1].loaded} coordenadas guardadas de ${entry[1].count.toLocaleString('es-MX')} registros GBIF.`);
    return entry;
}));

const output = {
    source: 'GBIF Occurrence API',
    sourceUrl: GBIF_SEARCH_URL,
    generatedAt: new Date().toISOString(),
    sampling: `Hasta ${RECORDS_PER_COUNTRY} observaciones en cada uno de los cinco países con más registros.`,
    species: Object.fromEntries(entries)
};

await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
console.log(`Archivo actualizado: ${OUTPUT}`);
