const PARCEL = '\\d{1,4}\\/\\d{1,3}';
const JOINED = '\\s*(?:,|i|1)\\s*';
const PARCEL_LIST_RE = new RegExp(`(?<![\\d/])(?:\\d{1,4}\\s*i\\s*)?${PARCEL}(?:${JOINED}${PARCEL})*(?![\\d/])`, 'g');
const LIST_SEPARATOR_RE = /(\d{1,4}\/\d{1,3}?|^\d{1,4})\s*(?:,|i|1)\s*(?=\d{1,4}\/)/g;
const SHARED_ROAD_RE = new RegExp(`w\\s+dzia[łl]\\w*\\s+(?:nr\\s*)?${PARCEL}(?:\\s*,\\s*${PARCEL})*,?`, 'gi');
const AMOUNT = '(?:\\d{1,3}(?:[ .]\\d{3}){1,2}|\\d{5,6})';
const CURRENCY = '\\s*(?:z[łl]|[z2]ł)\\.?';
const LOT_RE = new RegExp(
  `(?<=\\s)(\\d{3,5})\\s+(?:[^\\d\\s]\\S*\\s+(?:\\d+\\/\\d\\s+)?){0,4}(${AMOUNT})${CURRENCY}(?:\\s*(${AMOUNT})${CURRENCY})?`, 'giu');

const CONFIRMING_SIGHTINGS = 2;
const ROWS_READ_BY_EYE = [
  { scan: '130981', district: '0005', parcels: '355/3, 354/3, 483/10', area_m2: 670, price: 150000 },
  { scan: '130985', district: '0001', parcels: '70/4', area_m2: 1101, price: 195000 },
  { scan: '131926', district: '0015', parcels: '32/1', area_m2: 1138, price: 216000 },
  { scan: '131927', district: '0015', parcels: '77, 78/1', area_m2: 1434, price: 250000 },
  { scan: '131986', district: '0004', parcels: '106/3, 107/4', area_m2: 985, price: 197000 },
  { scan: '131986', district: '0004', parcels: '106/8, 107/9, 105/1, 108/5', area_m2: 885, price: 177000 },
];

function tableText(text) {
  const lines = String(text || '').split('\n');
  const header = lines.findIndex((line) => /ksi[ęe]g|Nr\s*dzia[łl]ki/i.test(line));
  if (header < 0) return '';
  const body = lines.slice(header + 1);
  const end = body.findIndex((line) => /Warunki\s+przetarg|przetarg\w*\s+zako[ńn]czy|wywieszono/i.test(line));
  return ` ${body.slice(0, end < 0 ? undefined : end).join(' ')} `
    .replace(/[|_—–]+/g, ' ').replace(/-{2,}/g, ' ').replace(/\bg(?=\d\d\b)/g, '8').replace(/\s+/g, ' ');
}

function parcelsBefore(segment) {
  const cleaned = segment
    .replace(/GD\S*\/\d{6,8}\/\d\S*/g, ' ').replace(/GD\S*(?:\s\d+\/\d(?!\d))?/g, ' ')
    .replace(SHARED_ROAD_RE, ' ')
    .replace(/udzia[łl]\w*\s+\d\/\d/gi, ' ').replace(/\d\s*\/?\s*\d?\s*cz[ęe][śs]ci/gi, ' ')
    .replace(/(?:^|\s)\d{1,2}[.),]+(?=\s)/g, ' ');
  const last = [...cleaned.matchAll(PARCEL_LIST_RE)].pop();
  if (!last) return null;
  const rest = cleaned.slice(last.index + last[0].length);
  return /[\d,]/.test(rest) ? null : last[0].replace(LIST_SEPARATOR_RE, '$1, ');
}

export function parseLandRows(text) {
  const table = tableText(text);
  let start = 0;
  return [...table.matchAll(LOT_RE)].map((match) => {
    const row = {
      parcels: parcelsBefore(table.slice(start, match.index)), area_m2: Number(match[1]),
      price: amount(match[2]), secondAmount: match[3] ? amount(match[3]) : null,
    };
    start = match.index + match[0].length;
    return row;
  });
}

export function rowsReadByEye(sourceUrl) {
  const scan = /[?&]id=(\d+)/.exec(sourceUrl || '')?.[1];
  return ROWS_READ_BY_EYE.filter((row) => row.scan === scan).map((row) => ({ ...row, secondAmount: null }));
}

export function numberedRowCount(text) {
  return new Set([...tableText(text).matchAll(/(?<=\s)([1-9])[.)]\s/g)].map((match) => match[1])).size;
}

function amount(text) {
  return Number(text.replace(/\D/g, ''));
}

export function districtOf(text) {
  return /w\s+obr[ęe]b\w*\s+(\d{4})/iu.exec(String(text || '').replace(/\s+/g, ' '))?.[1] ?? null;
}

export function buildPlotCatalog(texts) {
  const plots = new Map(ROWS_READ_BY_EYE.map(({ district, parcels, area_m2 }) => [
    `${district}|${parcels}|${area_m2}`, { district, parcels, area_m2, sightings: 1000 },
  ]));
  for (const text of texts) {
    const district = districtOf(text);
    for (const { parcels, area_m2 } of parseLandRows(text)) {
      if (!district || !parcels) continue;
      const key = `${district}|${parcels}|${area_m2}`;
      const plot = plots.get(key) ?? { district, parcels, area_m2, sightings: 0 };
      plot.sightings += 1;
      plots.set(key, plot);
    }
  }
  return [...plots.values()].sort((a, b) => b.sightings - a.sightings);
}

export function identifyPlot(row, district, catalog) {
  const known = catalog.find((plot) => plot.district === district
    && (plot.area_m2 === row.area_m2 || plot.parcels === row.parcels));
  return known?.sightings >= CONFIRMING_SIGHTINGS ? { parcels: known.parcels, area_m2: known.area_m2 } : null;
}

export function hasUnconfirmedPlots(text, catalog) {
  const district = districtOf(text);
  return parseLandRows(text).some((row) => !identifyPlot(row, district, catalog));
}
