import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OCCURRENCES = resolve(ROOT, 'assets/gbif-occurrences.json');
const OUTPUT = resolve(ROOT, 'assets/geo-sites.json');
const SOIL_SAMPLER = resolve(ROOT, 'scripts/muestrear-suelo-offline.py');
const USER_AGENT = 'BioCultivo-Practica06/1.0 (educational geospatial viewer)';
const MAX_SITES_PER_REQUEST = 100;

function distanceKm(a, b) {
    const radians = Math.PI / 180;
    const lat1 = a.lat * radians; const lat2 = b.lat * radians;
    const deltaLat = (b.lat - a.lat) * radians; const deltaLon = (b.lon - a.lon) * radians;
    const chord = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(chord), Math.sqrt(Math.max(0, 1 - chord)));
}

function findGeoHotspots(points) {
    const cells = new Map();
    points.forEach((point) => {
        const lat = Number(point.lat); const lon = Number(point.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return;
        const row = Math.min(179, Math.floor(lat + 90));
        const column = Math.min(359, Math.floor(lon + 180));
        const key = `${row}:${column}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push({ ...point, lat, lon });
    });

    return [...cells.values()].map((records) => {
        let x = 0; let y = 0; let z = 0;
        records.forEach(({ lat, lon }) => {
            const latitude = lat * Math.PI / 180; const longitude = lon * Math.PI / 180;
            x += Math.cos(latitude) * Math.cos(longitude);
            y += Math.sin(latitude);
            z += Math.cos(latitude) * Math.sin(longitude);
        });
        const center = {
            lat: Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI,
            lon: Math.atan2(z, x) * 180 / Math.PI
        };
        const representative = records.reduce((best, record) => distanceKm(center, record) < distanceKm(center, best) ? record : best);
        const placeCounts = new Map();
        const countryCounts = new Map();
        records.forEach((record) => {
            const place = [record.locality, record.stateProvince, record.country].find((value) => typeof value === 'string' && value.trim());
            if (place) placeCounts.set(place.trim(), (placeCounts.get(place.trim()) ?? 0) + 1);
            if (typeof record.country === 'string' && record.country.trim()) countryCounts.set(record.country.trim(), (countryCounts.get(record.country.trim()) ?? 0) + 1);
        });
        const region = [...placeCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
        const country = [...countryCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
        const place = region && country && !region.toLowerCase().includes(country.toLowerCase()) ? `${region}, ${country}` : region || country;
        return {
            lat: representative.lat, lon: representative.lon, count: records.length,
            place, country, countryCode: representative.countryCode ?? null,
            stateProvince: representative.stateProvince ?? null
        };
    }).sort((a, b) => b.count - a.count);
}

function selectDistinctGeoClusters(clusters, limit = 30, minDistanceKm = 70) {
    const selected = [];
    clusters.forEach((cluster) => {
        if (cluster.count < 2 || selected.length >= limit) return;
        if (selected.every((other) => distanceKm(other, cluster) >= minDistanceKm)) selected.push(cluster);
    });
    return selected;
}

function collectMapSites(file) {
    const sites = new Map();
    for (const [scientificName, species] of Object.entries(file.species ?? {})) {
        const hotspots = selectDistinctGeoClusters(findGeoHotspots(species.points ?? []));
        for (const hotspot of hotspots) {
            const key = `${hotspot.lat.toFixed(3)},${hotspot.lon.toFixed(3)}`;
            const existing = sites.get(key) ?? {
                key,
                lat: Number(hotspot.lat.toFixed(3)),
                lon: Number(hotspot.lon.toFixed(3)),
                place: hotspot.place || `${hotspot.lat.toFixed(3)}°, ${hotspot.lon.toFixed(3)}°`,
                location: {
                    locality: hotspot.place || null,
                    region: hotspot.stateProvince,
                    country: hotspot.country,
                    countryCode: hotspot.countryCode,
                    feature: 'foco de ocurrencias GBIF',
                    addressType: 'localidad',
                    source: 'GBIF occurrence records'
                },
                occurrenceCounts: {}
            };
            const previousMaxCount = Math.max(0, ...Object.values(existing.occurrenceCounts));
            existing.occurrenceCounts[scientificName] = hotspot.count;
            if (hotspot.count > previousMaxCount) existing.place = hotspot.place || existing.place;
            sites.set(key, existing);
        }
    }
    return [...sites.values()];
}

async function getJson(url, provider, timeoutMs = 90_000) {
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const response = await fetch(url, {
            headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
            signal: AbortSignal.timeout(timeoutMs)
        });
        if (response.ok) return response.json();
        if (![429, 502, 503, 504].includes(response.status) || attempt === 3) {
            throw new Error(`${provider} respondió HTTP ${response.status}.`);
        }
        const retryAfter = Number(response.headers.get('retry-after'));
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : (attempt + 1) * 5000;
        console.warn(`${provider} respondió HTTP ${response.status}; reintento en ${Math.ceil(delayMs / 1000)} s.`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    throw new Error(`${provider} no respondió tras varios reintentos.`);
}

function makeOpenMeteoUrl(endpoint, sites, parameters) {
    const url = new URL(endpoint);
    url.search = new URLSearchParams({
        latitude: sites.map((site) => site.lat).join(','),
        longitude: sites.map((site) => site.lon).join(','),
        ...parameters
    });
    return url;
}

function numericValues(values) {
    return (values ?? []).map(Number).filter((value) => Number.isFinite(value) && value > -900);
}

function average(values) {
    const valid = numericValues(values);
    return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}

function sum(values) {
    const valid = numericValues(values);
    return valid.length ? valid.reduce((total, value) => total + value, 0) : null;
}

function round(value, digits = 1) {
    return value == null ? null : Number(value.toFixed(digits));
}

function responseLocations(response, count) {
    if (Array.isArray(response)) return response;
    return count === 1 ? [response] : [];
}

async function fetchClimate(sites, startDate, endDate) {
    const weatherByKey = new Map();
    const climateByKey = new Map();
    const batches = [];
    for (let offset = 0; offset < sites.length; offset += MAX_SITES_PER_REQUEST) {
        batches.push(sites.slice(offset, offset + MAX_SITES_PER_REQUEST));
    }

    let completed = 0;
    for (const batch of batches) {
        const forecastUrl = makeOpenMeteoUrl('https://api.open-meteo.com/v1/forecast', batch, {
            current: 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m',
            daily: 'temperature_2m_mean,precipitation_sum,shortwave_radiation_sum,wind_speed_10m_max',
            past_days: '7', forecast_days: '1', timezone: 'auto'
        });
        const archiveUrl = makeOpenMeteoUrl('https://archive-api.open-meteo.com/v1/archive', batch, {
            daily: 'temperature_2m_mean,precipitation_sum,shortwave_radiation_sum',
            start_date: startDate, end_date: endDate, timezone: 'auto'
        });
        const [forecast, archive] = await Promise.all([
            getJson(forecastUrl, 'Open-Meteo forecast'),
            getJson(archiveUrl, 'Open-Meteo historical archive')
        ]);
        const forecasts = responseLocations(forecast, batch.length);
        const archives = responseLocations(archive, batch.length);
        batch.forEach((site, index) => {
            weatherByKey.set(site.key, forecasts[index] ?? null);
            const daily = archives[index]?.daily ?? {};
            climateByKey.set(site.key, {
                annualPrecipitationMm: round(sum(daily.precipitation_sum), 1),
                annualMeanTempC: round(average(daily.temperature_2m_mean), 2),
                solarRadiation: round(average(daily.shortwave_radiation_sum), 2),
                period: { start: startDate, end: endDate }
            });
        });
        completed += batch.length;
        console.log(`  Clima: ${completed}/${sites.length} focos descargados.`);
    }
    return { weatherByKey, climateByKey };
}

function sampleSoil(sites) {
    const result = spawnSync('python', [SOIL_SAMPLER], {
        input: JSON.stringify(sites.map(({ key, lat, lon }) => ({ key, lat, lon }))),
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true
    });
    if (result.error || result.status !== 0) {
        const detail = result.stderr?.trim() || result.error?.message || 'No se pudieron consultar los GeoTIFF.';
        throw new Error(`${detail} Instala la dependencia con: python -m pip install -r scripts/requirements-offline.txt`);
    }
    return JSON.parse(result.stdout);
}

const occurrences = JSON.parse(await readFile(OCCURRENCES, 'utf8'));
const sites = collectMapSites(occurrences);
if (!sites.length) throw new Error('El JSON de GBIF no contiene focos que aparezcan en el globo.');
console.log(`Preparando fichas para ${sites.length} focos visibles del globo…`);

const today = new Date();
const end = new Date(today.getTime() - 5 * 86_400_000);
const start = new Date(end.getTime() - 364 * 86_400_000);
const startDate = start.toISOString().slice(0, 10);
const endDate = end.toISOString().slice(0, 10);
const { weatherByKey, climateByKey } = await fetchClimate(sites, startDate, endDate);
console.log('  Muestreando pH y textura de suelo en los GeoTIFF de OpenLandMap…');
const soilByKey = sampleSoil(sites);

const limitations = [];
const generatedAt = new Date().toISOString();
const siteSnapshots = sites.map((site) => {
    const forecast = weatherByKey.get(site.key);
    const climate = climateByKey.get(site.key) ?? {};
    const soil = soilByKey[site.key] ?? { ph: null, clayPct: null, sandPct: null };
    const siteLimitations = [];
    if (forecast?.current?.temperature_2m == null || forecast?.current?.relative_humidity_2m == null) {
        siteLimitations.push('Open-Meteo no devolvió todas las variables meteorológicas para este foco.');
    }
    if (climate.annualPrecipitationMm == null || climate.annualMeanTempC == null || climate.solarRadiation == null) {
        siteLimitations.push('Open-Meteo Archive no devolvió todas las variables anuales para este foco.');
    }
    if (soil.ph == null || soil.clayPct == null || soil.sandPct == null) {
        siteLimitations.push('OpenLandMap no tiene cobertura de suelo para alguna propiedad en este foco.');
    }
    limitations.push(...siteLimitations.map((message) => `${site.place}: ${message}`));

    return {
        ...site,
        location: {
            ...site.location,
            elevationMeters: forecast?.elevation ?? null
        },
        weather: {
            current: forecast?.current ?? {},
            daily: forecast?.daily ?? {},
            elevation: forecast?.elevation ?? null,
            gridCoordinates: forecast ? { lat: forecast.latitude, lon: forecast.longitude } : null
        },
        climate: {
            ...climate,
            radiationUnit: 'MJ/m²/día'
        },
        soil,
        biodiversity: { count: null, occurrences: [] },
        suitability: null,
        rules: [],
        limitations: siteLimitations,
        sources: {
            weather: 'Open-Meteo',
            climate: 'Open-Meteo Historical Archive',
            soil: 'OpenLandMap (pH superficial; textura 0–30 cm)',
            location: 'GBIF occurrence records',
            biodiversity: 'GBIF occurrence sample'
        },
        fetchedAt: generatedAt
    };
});

const output = {
    source: 'GBIF, Open-Meteo Forecast, Open-Meteo Historical Archive y OpenLandMap',
    generatedAt,
    speciesCount: Object.keys(occurrences.species ?? {}).length,
    visibleSiteCount: siteSnapshots.length,
    climatePeriod: { start: startDate, end: endDate },
    soilDepth: { ph: 'superficie (0 cm)', texture: '0–30 cm' },
    sites: siteSnapshots
};
await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
console.log(`Ficha local generada: ${siteSnapshots.length} focos visibles.`);
console.log(`Datos de suelo ausentes: ${siteSnapshots.filter((site) => site.soil.ph == null || site.soil.clayPct == null || site.soil.sandPct == null).length} focos.`);
if (limitations.length) console.log(`Limitaciones de cobertura registradas: ${limitations.length}.`);
console.log(`Archivo actualizado: ${OUTPUT}`);
