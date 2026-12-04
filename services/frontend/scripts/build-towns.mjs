// Makes public/data/towns.json, the places of about 5,000 people or more that label the map beside the ranked cities
// (docs/decisions/0009-mapbox-globe.md).
//
//   curl -O https://download.geonames.org/export/dump/cities5000.zip && unzip cities5000.zip
//   node scripts/build-towns.mjs cities5000.txt
//
// The source is GeoNames, licensed CC BY 4.0, and credited in the About sheet. Each row is [name, lat, lon, population
// in thousands, ISO country code], biggest first, with a trailing 1 when a city in src/data/cities.json already labels
// the place. The code tells apart towns that share a name when searching.
import { readFileSync, writeFileSync } from 'node:fs'

const input = process.argv[2]
if (!input) {
  console.error('usage: node scripts/build-towns.mjs <cities5000.txt>')
  process.exit(1)
}

const MIN_POPULATION = 5000
// Sections of a city, and places that are gone, are not towns to label.
const SKIP_FEATURES = new Set(['PPLX', 'PPLQ', 'PPLH', 'PPLW', 'PPLR'])
// A town is the same place as a ranked city when it has the same name within 50 km, or sits within 8 km of it.
const SAME_NAME_KM = 50
const SAME_SPOT_KM = 8

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const RAD = Math.PI / 180
function km(lat1, lon1, lat2, lon2) {
  const a = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)))
}

const cities = JSON.parse(readFileSync(new URL('../src/data/cities.json', import.meta.url), 'utf8')).map(([name, , lat, lon]) => ({ n: norm(name), lat, lon }))
const listed = (name, lat, lon) =>
  cities.some((c) => {
    const d = km(lat, lon, c.lat, c.lon)
    return d <= SAME_SPOT_KM || (d <= SAME_NAME_KM && c.n === name)
  })

const towns = []
for (const line of readFileSync(input, 'utf8').split('\n')) {
  const f = line.split('\t')
  if (f.length < 15) continue
  const population = Number(f[14])
  const lat = Number(Number(f[4]).toFixed(3))
  const lon = Number(Number(f[5]).toFixed(3))
  if (!(population >= MIN_POPULATION) || !Number.isFinite(lat) || !Number.isFinite(lon) || SKIP_FEATURES.has(f[7])) continue
  const row = [f[1], lat, lon, Math.round(population / 1000), f[8]]
  if (listed(norm(f[1]), lat, lon)) row.push(1)
  towns.push(row)
}
towns.sort((a, b) => b[3] - a[3] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))

const out = new URL('../public/data/towns.json', import.meta.url)
writeFileSync(out, '[\n' + towns.map((t) => JSON.stringify(t)).join(',\n') + '\n]\n')
console.log(`${towns.length} towns, ${towns.filter((t) => t[5]).length} of them already labelled as cities`)
