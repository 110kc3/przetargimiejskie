import { parseAddress } from '../../core/normalize.js';
import { classifyKind } from '../../core/classify-kind.js';

const PL_MONTH = {
  stycznia: 1, lutego: 2, marca: 3, kwietnia: 4, maja: 5, czerwca: 6,
  lipca: 7, sierpnia: 8, 'września': 9, wrzesnia: 9,
  'października': 10, pazdziernika: 10, listopada: 11, grudnia: 12,
};

export function parsePLN(numStr) {
  if (!numStr) return null;
  const cleaned = String(numStr).replace(/[\s . ]/g, '').replace(/,\d{2}$/, '');
  const n = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseNum(numStr) {
  if (numStr == null) return null;
  const n = Number(String(numStr).replace(/[\s  ]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}


const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
export function romanToInt(s) {
  if (!s || !/^[IVXLCDM]+$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = ROMAN[s[i]];
    const next = ROMAN[s[i + 1]];
    total += next && cur < next ? -cur : cur;
  }
  return total > 0 ? total : null;
}

export function roundFromText(text) {
  const m = /\b([IVXLCDM]{1,6})\s+przetarg\w*\s+ustn/.exec(text || '');
  return m ? romanToInt(m[1]) : null;
}


export function isResultNotice(text) {
  return /informacj\w*\s+o\s+wyniku\s+przetarg/i.test(text || '');
}


function isoDate(day, month, year) {
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso ? iso : null;
}

function monthNumber(name) {
  return PL_MONTH[name.toLowerCase().replace('pażdz', 'paźdz')] ?? null;
}

export function auctionDateFromText(text) {
  const t = text || '';
  const long = /odb[ęe]dzie\s+si[ęe]\s+w\s+dniu\s+(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(\d{4})/i.exec(t);
  if (long) {
    const month = monthNumber(long[2]);
    return month ? isoDate(long[1], month, long[3]) : null;
  }
  const numeric = /(?:odb[ęe]dzie\s+si[ęe]\s+w\s+dniu|data\s+przetargu:)\s+(\d{1,2})\.(\d{1,2})\.(\d{4})/i.exec(t);
  return numeric ? isoDate(numeric[1], Number(numeric[2]), numeric[3]) : null;
}

export function resultDateFromText(text) {
  const t = text || '';
  let m = /dnia\s+(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(\d{4})\s*r\.?\s+w\s+Wydziale/i.exec(t);
  if (m) {
    const mo = PL_MONTH[m[2].toLowerCase()];
    if (mo) return `${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  m = /Kędzierzyn[-\s]?Koźle[,.]?\s*(\d{1,2})\.(\d{2})\.(\d{4})\s*r/i.exec(t);
  return m ? `${m[3]}-${m[2]}-${m[1].padStart(2, '0')}` : null;
}


export function startingPriceFromText(text) {
  const t = text || '';
  let m = /cena\s+wywo[łl]awcza[\s\S]{0,120}?wynosi\w*\s+([\d . ]+,\d{2})\s*z[łl]/i.exec(t);
  if (!m) m = /cena\s+wywo[łl]awcza[\s\S]{0,400}?(\d{1,3}(?:[.\s ]\d{3})*,\d{2})\s*z[łl]/i.exec(t);
  if (!m) m = /(?<![%\d])(\d{1,3}(?:[.\s ]\d{3})*,\d{2})\s*z[łl]/i.exec(t);
  return m ? parsePLN(m[1]) : null;
}

export function achievedPriceFromText(text) {
  const m = /cena\s+osi[ąa]gni[ęe]ta\s+w\s+przetargu\s*(?:wynios[łl]a)?\s*[:\-–]?\s*(\d[\d . ]*,\d{2})\s*z[łl]/i.exec(text || '');
  return m ? parsePLN(m[1]) : null;
}


const OBREB_RE = /obr[ęe]b(?:ie)?\s*:?\s*((?:[A-ZŻŹĆŁŚĄĘÓŃ][a-zżźćłśąęóń]+)(?:[-\s][A-ZŻŹĆŁŚĄĘÓŃ][a-zżźćłśąęóń]+)?)/;
export function obrebFromText(text) {
  const m = OBREB_RE.exec(text || '');
  return m ? m[1].replace(/\s+/g, ' ').trim() : null;
}

export function plotFromText(text) {
  const s = (text || '').replace(/\s+/g, ' ');
  let dzialka_nr = null;
  const nm = /dzia[łl]k\w*\s+nr\s+([\d/]+(?:\s*(?:,|i)\s*[\d/]+)*)\s+o\s+(?:ł[ąa]cznej\s+)?powierzchni/i.exec(s);
  if (nm) {
    const nums = nm[1].split(/\s*(?:,|i)\s*/).map((x) => x.trim()).filter((x) => /^\d+(?:\/\d+)?$/.test(x));
    if (nums.length) dzialka_nr = nums.join(', ');
  }
  let area_m2 = null;
  const am = /o\s+(?:ł[ąa]cznej\s+)?powierzchni\s+(\d+[.,]\d+|\d+)\s*ha\b/i.exec(s);
  if (am) {
    const ha = Number(am[1].replace(',', '.'));
    if (ha > 0) area_m2 = Math.round(ha * 10000);
  }
  return { dzialka_nr, area_m2 };
}


function saleClause(text) {
  const m = /na\s+sprzeda[zż]\s*([\s\S]+)/i.exec(text || '');
  return m ? m[1] : (text || '');
}

const UNIT_NO_RE = /lokal\w*\s+(?:mieszkaln\w+|niemieszkaln\w+|u[żz]ytkow\w+)\s+nr\s+(?:\d+[A-Za-z]?\/)?(\d+[A-Za-z]?(?:-\d+)?)/i;

const FLAT_STREET_RE =
  /przy\s+ul(?:icy)?\.?\s+([A-ZŻŹĆŁŚĄĘÓŃ][A-Za-zŻŹĆŁŚĄĘÓŃżźćłśąęóń.'’\- ]+?)\s+(\d+[A-Za-z]?)\b/;

const OFFICES = [
  { street: /piastowsk/i, number: '17' },
  { street: /skarbow/i, number: '1A' },
  { street: /ligoni/i, number: '5A' },
  { street: /judym/i, number: '4' },
  { street: /piramowicz/i, number: '32' },
];

function isOfficeAddress(street, number) {
  return OFFICES.some((office) => office.street.test(street) && office.number === number.toUpperCase());
}

const TABLE_HEADER_RE = /^\s*Po[łl]o[żz]enie\b/;
const TABLE_END_RE = /^\s*(?:\*|\d{1,2}\.\s+\p{Lu})/u;
const REGISTER_COLUMN_RE = /(?:^|\s)(?:o\s+(?:łącznej\s+)?pow|pow\.|kw\b|dz\.|dzia[łl]|k\.m\.|mapa\b|użytek|OP1K|-\s).*$/iu;
const TABLE_ADDRESS_RE =
  /(?:^|\s)(?:ul\.|ulic[ay]|al\.|pl\.|plac|os\.)\s*((?:\p{Lu}[\p{L}.'’-]*\s+)+)(\d+[A-Za-z]?)((?:\s*,\s*\d+[A-Za-z]?)*)(?:\/(\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?))?/u;

function locationColumn(text) {
  const lines = text.split('\n');
  const headerIndex = lines.findIndex((line) => TABLE_HEADER_RE.test(line));
  if (headerIndex < 0) return null;
  const headerLines = lines.slice(Math.max(0, headerIndex - 3), headerIndex + 4);
  const locationCentre = lines[headerIndex].search(/\S/) + 4.5;
  const registerStart = headerLines.map((line) => line.search(/Oznaczenie/)).find((index) => index >= 0);
  if (registerStart == null) return null;
  const columnLimit = (locationCentre + registerStart + 5) / 2;
  const cells = [];
  for (const line of lines.slice(headerIndex + 1)) {
    if (TABLE_END_RE.test(line)) break;
    const cell = /^(\s*)(\S+(?:\s\S+)*)/.exec(line);
    if (!cell || cell[1].length + cell[2].length / 2 >= columnLimit) continue;
    const value = cell[2].replace(REGISTER_COLUMN_RE, '').trim();
    if (value) cells.push(value);
  }
  return cells.reduce((joined, cell) =>
    joined + (/\p{L}$/u.test(joined) && /^\p{Ll}{1,3}\s+\d/u.test(cell) ? '' : ' ') + cell, '');
}

function addressRawFromLocationColumn(column) {
  const m = TABLE_ADDRESS_RE.exec(column);
  if (!m) return null;
  const street = m[1].replace(/\s+/g, ' ').trim();
  if (isOfficeAddress(street, m[2])) return null;
  return `ul. ${street} ${m[2]}${m[4] ? `/${m[4]}` : ''}`;
}

function streetFromLocationColumn(text) {
  const m = /(?:^|\s)(?:ul\.|ulic[ay])\s*((?:\d+\s+)?\p{Lu}[\p{L}.'’-]+(?:\s+\p{Lu}[\p{L}.'’-]+)*)/u.exec(locationColumn(text) || '');
  return m ? m[1].replace(/\s+/g, ' ').trim() : null;
}

function subjectClause(text) {
  const m = /przedmiotem\s+przetargu\s+jest\s+([\s\S]+)/i.exec(text || '');
  return m ? m[1] : saleClause(text);
}

export function addressRawFromText(text) {
  const column = locationColumn(text || '');
  if (column != null) return addressRawFromLocationColumn(column);
  const c = isResultNotice(text) ? saleClause(text) : subjectClause(text);
  const re = new RegExp(FLAT_STREET_RE.source, 'g');
  let m;
  while ((m = re.exec(c)) !== null) {
    const street = m[1].replace(/\s+/g, ' ').trim();
    if (isOfficeAddress(street, m[2]) || /^,?\s*(?:w\s+)?pok(?:oju|\.)/i.test(c.slice(re.lastIndex))) continue;
    const um = UNIT_NO_RE.exec(c);
    return um ? `ul. ${street} ${m[2]}/${um[1]}` : `ul. ${street} ${m[2]}`;
  }
  return null;
}

const LAND_STREET_RE =
  /\bul(?:icy)?\.?\s+([A-ZŻŹĆŁŚĄĘÓŃ][A-Za-zŻŹĆŁŚĄĘÓŃżźćłśąęóń.'’\- ]+?)(?=\s+dzia[łl]k|\s*,|\s*\.|\s+ksi[ęe]g|\s+w\s+pokoju|\s+\d|\n|$)/g;
export function landStreetFromText(text) {
  const t = text || '';
  const re = new RegExp(LAND_STREET_RE.source, 'g');
  let m;
  while ((m = re.exec(t)) !== null) {
    const street = m[1].replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim();
    if (!street) continue;
    const number = /^\s+(\d+[A-Za-z]?)\b/.exec(t.slice(re.lastIndex))?.[1];
    if (/piastowsk/i.test(street) || (number && isOfficeAddress(street, number))) continue;
    return street;
  }
  return null;
}

function onlyParcelInTable(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => TABLE_HEADER_RE.test(line));
  if (start < 0) return null;
  const length = lines.slice(start).findIndex((line) => TABLE_END_RE.test(line));
  const table = lines.slice(start, length < 0 ? undefined : start + length).join('\n');
  const parcels = new Set([...table.matchAll(/dzia[łl]ka\s+nr\s+(\d+(?:\/\d+)?)/gi)].map((m) => m[1]));
  return parcels.size === 1 ? [...parcels][0] : null;
}

const UNIT_AREA_RE = /powierzchni\s+u[żz]ytkow\w+\s+(\d+[.,]\d+|\d+)\s*m\s*[²2](?!\d)/i;
export function unitAreaFromText(text) {
  const m = UNIT_AREA_RE.exec(text || '');
  return m ? parseNum(m[1]) : null;
}

function kindFromText(text) {
  const c = saleClause(text);
  return classifyKind(c.slice(0, 1200));
}


function isAttachment(text) {
  return /^\s*za[łl][ąa]cznik\s+nr\b/i.test(text);
}

function isUnbuiltParcel(text) {
  return /nieruchomo[śs][ćc]\s+gruntowa/i.test(text)
    && /niezabudowan/i.test(text)
    && !/budynk/i.test(text)
    && onlyParcelInTable(text) != null;
}

export function parseAnnouncement(text, ctx = {}) {
  if (!text || isAttachment(text)) return null;
  const t = text.replace(/\r/g, '');
  const kind = kindFromText(t);
  const isParcelOnly = !addressRawFromText(t) && isUnbuiltParcel(t);
  const isLand = ctx.isLandBoard || kind === 'grunt' || isParcelOnly;

  const round = roundFromText(t);
  const auction_date = auctionDateFromText(t);
  const starting_price_pln = startingPriceFromText(t);

  if (isLand) {
    const plot = plotFromText(t);
    let street = landStreetFromText(t);
    if (!street || (isParcelOnly && kind !== 'grunt')) {
      street = streetFromLocationColumn(t);
      plot.dzialka_nr ??= onlyParcelInTable(t);
    }
    const address_raw = street ? `ul. ${street}` : null;
    if (!plot.dzialka_nr && !address_raw) return null;
    return {
      kind: 'grunt',
      dzialka_nr: plot.dzialka_nr,
      obreb: obrebFromText(t),
      area_m2: plot.area_m2,
      address_raw,
      starting_price_pln,
      auction_date,
      round,
    };
  }

  const address_raw = addressRawFromText(t);
  if (!address_raw) return null;
  const address = parseAddress(address_raw);
  if (!address) return null;
  const area_m2 = unitAreaFromText(t);
  return {
    kind: kind === 'unknown' ? 'mieszkalny' : kind,
    address_raw,
    address,
    area_m2,
    starting_price_pln,
    auction_date,
    round,
  };
}


export function parseResultDoc(text, fallbackDate, sourceUrl, ctx = {}) {
  if (!isResultNotice(text)) return [];
  const t = text.replace(/\r/g, '');
  const notes = [];

  const auction_date = resultDateFromText(t) || fallbackDate || null;
  const round = roundFromText(t);
  const starting_price_pln = startingPriceFromText(t);
  const achieved = achievedPriceFromText(t);
  const sold = achieved != null;
  const negativeStated =
    /wynikiem\s+negatywnym|zako[ńn]czony\s+(?:zosta[łl]\s+)?wynikiem\s+negatywnym/i.test(t) ||
    /nie\s+(?:zosta[łl]o\s+wp[łl]acone\s+wadium|odnotowano\s+wp[łl]at\s+wadi|przyst[ąa]pi)/i.test(t);

  const kind = kindFromText(t);
  const isLand = ctx.isLandBoard || kind === 'grunt';

  if (isLand) {
    const plot = plotFromText(t);
    const street = landStreetFromText(t);
    const address_raw = street ? `ul. ${street}` : null;
    if (!plot.dzialka_nr && !address_raw) return [];
    if (starting_price_pln == null) notes.push('parse: missing starting price');
    if (!sold && !negativeStated) notes.push('parse: no achieved price and no explicit negative outcome');
    return [{
      auction_date,
      source_pdf: sourceUrl,
      kind: 'grunt',
      dzialka_nr: plot.dzialka_nr,
      obreb: obrebFromText(t),
      area_m2: plot.area_m2,
      address_raw,
      round,
      starting_price_pln,
      final_price_pln: sold ? achieved : null,
      outcome: sold ? 'sold' : 'unsold',
      unsold_reason: sold ? null : 'unknown',
      notes,
    }];
  }

  const address_raw = addressRawFromText(t);
  if (!address_raw) return [];
  const address = parseAddress(address_raw);
  if (!address) return [];
  if (address.warning) notes.push(address.warning);
  if (starting_price_pln == null) notes.push('parse: missing starting price');
  if (!sold && !negativeStated) notes.push('parse: no achieved price and no explicit negative outcome');

  return [{
    auction_date,
    source_pdf: sourceUrl,
    kind: kind === 'unknown' ? 'mieszkalny' : kind,
    address_raw,
    address,
    round,
    starting_price_pln,
    final_price_pln: sold ? achieved : null,
    outcome: sold ? 'sold' : 'unsold',
    unsold_reason: sold ? null : 'unknown',
    area_m2: unitAreaFromText(t),
    notes,
  }];
}
