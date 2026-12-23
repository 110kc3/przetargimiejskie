import { parseAddress } from '../../core/normalize.js';
import { classifyKind } from '../../core/classify-kind.js';


export function toAscii(s) {
  return (s || '')
    .toLowerCase()
    .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e')
    .replace(/ł/g, 'l').replace(/ń/g, 'n').replace(/ó/g, 'o')
    .replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z');
}

export function parsePLN(s) {
  if (!s) return null;
  const cleaned = String(s).replace(/[\s ]/g, '');
  const m = /^(\d{1,3}(?:[.,]\d{3})*|\d+)(?:[,.]\d{2})?$/.exec(cleaned);
  if (m) return Number(m[1].replace(/[.,]/g, ''));
  const fallback = cleaned.replace(/\./g, '').replace(/,.*/, '').replace(/[^\d]/g, '');
  const n = Number(fallback);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseArea(s) {
  if (s == null) return null;
  const n = Number(String(s).replace(/[\s ]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const PL_MONTHS = {
  stycznia: 1, styczen: 1, styczeń: 1,
  lutego: 2, luty: 2,
  marca: 3, marzec: 3,
  kwietnia: 4, kwiecien: 4, kwiecień: 4,
  maja: 5, maj: 5,
  czerwca: 6, czerwiec: 6,
  lipca: 7, lipiec: 7,
  sierpnia: 8, sierpien: 8, sierpień: 8,
  wrzesnia: 9, września: 9, wrzesien: 9, wrzesień: 9,
  pazdziernika: 10, października: 10, pazdziernik: 10, październik: 10,
  listopada: 11, listopad: 11,
  grudnia: 12, grudzien: 12, grudzień: 12,
};

function iso(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parseDateText(s) {
  if (!s) return null;
  const num = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(s);
  if (num) {
    const d = Number(num[1]), m = Number(num[2]);
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) return iso(num[3], m, d);
  }
  const word = /(\d{1,2})\s+([A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]{3,})\s+(\d{4})/.exec(s);
  if (word) {
    const mon = PL_MONTHS[word[2].toLowerCase()] ?? PL_MONTHS[toAscii(word[2])];
    const d = Number(word[1]);
    if (mon && d >= 1 && d <= 31) return iso(word[3], mon, d);
  }
  return null;
}


const PL_ORDINALS = { pierwsz: 1, drug: 2, trzec: 3, czwart: 4, piat: 5, szost: 6 };
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };

export function roundFromText(s) {
  const t = toAscii(s || '');
  const w = /\b(pierwsz|drug|trzec|czwart|piat|szost)\w*\s+przetarg/.exec(t);
  if (w) return PL_ORDINALS[w[1]] ?? null;
  const r = /\b(viii|vii|vi|iv|ix|iii|ii|i|v|x)\s+przetarg/.exec(t);
  if (r) return ROMAN[r[1]] ?? null;
  return null;
}

export function isCancellation(title) {
  return /odwo[łl]a/i.test(title || '');
}


const PL_UP = 'A-ZĄĆĘŁŃÓŚŹŻ';
const PL_LOW = 'a-ząćęłńóśźż';

const FLAT_SLASH_RE = new RegExp(
  `(?:Os\\.|Osiedle|ul\\.|ulicy|przy\\s+ul\\.?)\\s+([${PL_UP}][${PL_UP}${PL_LOW}0-9. \\t]*?)[ \\t]+(\\d+[A-Za-z]?)\\s*/\\s*(\\d+[A-Za-z]?)\\b`,
);
const FLAT_NOSLASH_RE = new RegExp(
  `(?:Os\\.|Osiedle|ul\\.|ulicy|przy\\s+ul\\.?)\\s+([${PL_UP}][${PL_UP}${PL_LOW}0-9. \\t]*?)[ \\t]+(\\d+[A-Za-z]?)\\b`,
);
const LOKAL_NR_RE = /lokal\w*\s+(?:mieszkaln\w+\s+)?nr\.?\s*(\d+[A-Za-z]?)/i;

function extractFlatAddress(text) {
  const slash = FLAT_SLASH_RE.exec(text);
  if (slash) {
    const raw = `${slash[1].trim().replace(/\s+/g, ' ')} ${slash[2]}/${slash[3]}`;
    const address = parseAddress(raw);
    if (address) return { address_raw: raw, address };
  }
  const m = FLAT_NOSLASH_RE.exec(text);
  if (m) {
    const apt = (LOKAL_NR_RE.exec(text) || [])[1] || null;
    const raw = apt ? `${m[1].trim().replace(/\s+/g, ' ')} ${m[2]}/${apt}` : `${m[1].trim().replace(/\s+/g, ' ')} ${m[2]}`;
    const address = parseAddress(raw);
    if (address) return { address_raw: raw, address };
  }
  return null;
}

const TOWN_MAP = {
  jarocinie: 'Jarocin', witaszycach: 'Witaszyce', siedleminie: 'Siedlemin',
  potarzycy: 'Potarzyca', luszczanowie: 'Łuszczanów', wilkowyi: 'Wilkowyja',
  cielczy: 'Cielcza', golinie: 'Golina', bachorzewie: 'Bachorzew',
  mieszkowie: 'Mieszków', roszkowie: 'Roszków', prusach: 'Prusy',
  tarcach: 'Tarce', radlinie: 'Radlin', zakrzewie: 'Zakrzew',
};
function nominativeTown(loc) {
  if (!loc) return null;
  const raw = loc.trim();
  const key = toAscii(raw);
  if (TOWN_MAP[key]) return TOWN_MAP[key];
  if (/inie$/i.test(raw)) return raw.replace(/inie$/i, 'in');
  if (/owie$/i.test(raw)) return raw.replace(/owie$/i, 'ów');
  if (/ycach$/i.test(raw)) return raw.replace(/ycach$/i, 'yce');
  if (/ycy$/i.test(raw)) return raw.replace(/ycy$/i, 'yca');
  return raw;
}

function flatten(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function noticeKind(subject) {
  const flat = flatten(subject);
  if (/nieruchomo[śs]ci\s+lokalow|lokal\w*\s+mieszkaln/i.test(flat)) return 'mieszkalny';
  if (/nieruchomo[śs]ci\s+zabudowanej(?!\p{L})/iu.test(flat)) return 'zabudowana';
  return /dzia[łl]k/i.test(flat) ? 'grunt' : classifyKind(flat);
}

const PARCEL = '\\d+(?:\\/\\d+)?';
const PARCELS = `${PARCEL}(?:(?:\\s*,\\s*|\\s+i\\s+|\\s+oraz\\s+)(?:nr\\s+)?${PARCEL})*`;
const AMOUNT = '(\\d[\\d .]*(?:,\\d{2})?)\\s*z[łl]';
const PARCEL_AREA_RE = new RegExp(`(${PARCEL})\\s+o\\s+pow\\w*\\.?\\s*(\\d+[.,]\\d+)\\s*ha`, 'giu');
const PARCEL_LIST_RE = new RegExp(
  `dzia[łl]\\w*\\s+ewidencyjn\\w*\\s+nr\\s*:?\\s*(${PARCELS})(?:\\s+o\\s+[łl][ąa]cznej\\s+powierzchni\\s*:?\\s*(\\d+[.,]\\d+)\\s*ha)?`, 'iu');
const LOT_PRICE_RE = new RegExp(
  `dzia[łl]\\w*\\s+(?:nr\\s+)?(${PARCELS})(?:\\s+o\\s+pow\\w*\\.?\\s*[\\d.,]+\\s*ha|\\s+wraz\\s+z\\s+½\\s+udzia[łl]u\\s+w\\s+dzia[łl]ce\\s+(?:nr\\s+)?${PARCEL})?\\s*`
  + `(?:Cena\\s+wywo[łl]awcza\\s*(?:wynosi\\s*)?:|wynosi(?:[łl]a)?\\s*:|:|–)\\s*${AMOUNT}`, 'giu');
const LOT_FINAL_RE = new RegExp(
  `osi[ąa]gni[ęe]ta\\s+w\\s+przetargu\\s+dla\\s+dzia[łl]\\w*\\s+nr\\s+(${PARCELS})\\s+wynios[łl]a\\s*:\\D{0,40}${AMOUNT}`, 'giu');
const LOT_BUYER_RE = new RegExp(`nabywc[ąa]\\s+dzia[łl]\\w*\\s+nr\\s+(${PARCELS})\\s+zosta`, 'giu');
const LOT_COURSE_RE = new RegExp(`(?:Do\\s+przetargu|Dla)\\s+dzia[łl]\\w*\\s+nr\\s+(${PARCELS})\\s`, 'gu');

function parcelList(text) {
  return text.match(new RegExp(PARCEL, 'g')) || [];
}

function parcelAreas(flat) {
  const areas = new Map();
  for (const [, parcel, hectares] of flat.matchAll(PARCEL_AREA_RE)) {
    if (!areas.has(parcel)) areas.set(parcel, Math.round(parseArea(hectares) * 10000));
  }
  return areas;
}

function pricedLots(flat) {
  const lots = new Map();
  for (const match of flat.matchAll(LOT_PRICE_RE)) {
    const parcels = parcelList(match[1]);
    const key = parcels.join(', ');
    if (!lots.has(key)) lots.set(key, { parcels, starting_price_pln: parsePLN(match[2]), priceEnd: match.index + match[0].length });
  }
  return [...lots.values()];
}

function lotArea(parcels, areas) {
  return parcels.every((parcel) => areas.has(parcel))
    ? parcels.reduce((total, parcel) => total + areas.get(parcel), 0) : null;
}

function lotFinalPrice(flat, lot) {
  const namesLot = (match) => parcelList(match[1]).some((parcel) => lot.parcels.includes(parcel));
  const named = [...flat.matchAll(LOT_FINAL_RE)].find(namesLot);
  if (named) return parsePLN(named[2]);
  const afterStart = flat.slice(lot.priceEnd).split(/Cena\s+wywo[łl]awcza/i)[0];
  const direct = new RegExp(`cena\\s+osi[ąa]gni[ęe]ta\\s+w\\s+przetargu\\s+wynosi\\s*:\\s*${AMOUNT}`, 'iu').exec(afterStart);
  if (direct) return parsePLN(direct[1]);
  const courses = [...flat.matchAll(LOT_COURSE_RE)];
  const course = courses.findIndex(namesLot);
  if (course < 0) return null;
  const section = flat.slice(courses[course].index, courses[course + 1]?.index);
  return /uzyskano\s+cen/i.test(section) ? extractFinalPrice(section) : null;
}

function parcelLabel(obreb, dzialka_nr) {
  return [obreb, dzialka_nr ? `dz. nr ${dzialka_nr}` : null].filter(Boolean).join(', ') || null;
}

function landLots(body) {
  const flat = flatten(body);
  const areas = parcelAreas(flat);
  const priced = pricedLots(flat);
  const listed = PARCEL_LIST_RE.exec(flat);
  const parcels = areas.size ? [...areas.keys()] : parcelList(listed?.[1] ?? '');
  const totalArea = !areas.size && listed?.[2] ? Math.round(parseArea(listed[2]) * 10000) : null;
  const lots = priced.length ? priced : [{ parcels, starting_price_pln: extractStartingPrice(body), priceEnd: 0 }];
  return lots.filter((lot) => lot.parcels.length).map((lot) => ({
    ...lot, single: lots.length === 1, dzialka_nr: lot.parcels.join(', '), area_m2: lotArea(lot.parcels, areas) ?? (priced.length ? null : totalArea),
  }));
}

const OBREB_LABEL_RE = new RegExp(`obr[ęe]b\\w*\\s+([${PL_UP}][${PL_LOW}]+)`);
const POLOZ_TOWN_RE = new RegExp(
  `po[łl]o[żz]on\\w*\\s+w\\s+([${PL_UP}][${PL_LOW}]+)`,
);

function extractObreb(text) {
  const lbl = OBREB_LABEL_RE.exec(text);
  if (lbl) return lbl[1];
  const m = POLOZ_TOWN_RE.exec(text);
  return m ? nominativeTown(m[1]) : null;
}

const DZIALKA_RE = /dzia[łl][kc]\w*\s+(?:ewidencyjn\w*\s+)?(?:nr\.?|numer)?\s*:?\s*(?:[-–]\s*|[a-z]\)\s*)?(\d+(?:\/\d+)?)/i;

function extractDzialki(text) {
  const first = DZIALKA_RE.exec(text);
  if (!first) return { dzialka_nr: null, count: 0 };
  const all = new Set();
  for (const m of text.matchAll(/\b(\d{1,4}\/\d{1,4})\b/g)) all.add(m[1]);
  return { dzialka_nr: first[1], count: Math.max(all.size, 1) };
}


function extractArea(text, kind) {
  if (kind === 'grunt') {
    const ha = /o\s+pow\w*\.?\s*([\d]+[.,]\d+|\d+)\s*ha\b/i.exec(text);
    if (ha) {
      const v = parseArea(ha[1]);
      return v == null ? null : Math.round(v * 10000);
    }
    const m2 = /o\s+pow\w*\.?\s*([\d][\d.,]*)\s*m\s*[²2]/i.exec(text);
    return m2 ? parseArea(m2[1]) : null;
  }
  const lokal = /powierzchni\w*\s+lokalu\s+([\d][\d.,]*)\s*m\s*[²2]/i.exec(text);
  if (lokal) return parseArea(lokal[1]);
  const uzyt = /powierzchni\w*\s+u[żz]ytkow\w*[^\d]{0,20}([\d][\d.,]*)\s*m\s*[²2]/i.exec(text);
  if (uzyt) return parseArea(uzyt[1]);
  const bare = /\bo\s+pow\w*\.?\s*([\d][\d.,]*)\s*m\s*[²2]/i.exec(text);
  return bare ? parseArea(bare[1]) : null;
}

function amountBeforeZl(region) {
  const m = /([\d][\d\s .,]*\d|\d)\s*z[łl]/i.exec(region);
  return m ? parsePLN(m[1]) : null;
}

function extractStartingPrice(text) {
  const t = toAscii(text);
  const idx = t.search(/cena\s+wywolawcza/);
  if (idx >= 0) {
    const p = amountBeforeZl(text.slice(idx, idx + 140));
    if (p != null) return p;
  }
  const brutto = /([\d][\d\s .,]*\d)\s*z[łl]\s*brutto/i.exec(text);
  return brutto ? parsePLN(brutto[1]) : null;
}

function extractFinalPrice(text) {
  const t = toAscii(text);
  let idx = t.search(/uzyskano\s+cen\w*\s+w\s+wysokosci/);
  if (idx < 0) idx = t.search(/cena\s+osiagni[ęe]t\w*/);
  if (idx < 0) idx = t.search(/osiagni[ęe]t\w*\s+cen/);
  if (idx < 0) return null;
  return amountBeforeZl(text.slice(idx, idx + 120));
}

function extractAnnounceDate(text) {
  const flat = flatten(text);
  const venue = /przetarg\s+odb[ęe]dzie\s+si[ęe]\s+(?:w\s+siedzibie|w\s+dniu|dnia)/i.exec(flat);
  const start = venue ? venue.index : flat.search(/odb[ęe]dzie\s+si[ęe]/i);
  return start < 0 ? null : parseDateText(flat.slice(start, start + 220));
}

function heldOnDate(text) {
  const flat = flatten(text);
  const held = /przeprowadzono\s+w\s+dniu:?.{0,80}?(\d{1,2}(?:\.\d{1,2}\.|\s+\p{L}+\s+)\d{4})\s*r/iu.exec(flat);
  return held ? parseDateText(held[1]) : null;
}

function extractResultDate(text, title) {
  const held = heldOnDate(text || '');
  if (held) return held;
  const bi = (text || '').search(/w\s+dniu\s/i);
  if (bi >= 0) {
    const d = parseDateText(text.slice(bi, bi + 45));
    if (d) return d;
  }
  const ti = (title || '').search(/z\s+dnia\s/i);
  if (ti >= 0) return parseDateText(title.slice(ti, ti + 45));
  return null;
}

const UNSOLD_RE = /wynik\w*\s+negatywn|niewstawieni|nie\s+przyst[ąa]pi[łl]|brak\s+(?:oferent|uczestnik|os[óo]b\s+dopuszczon)|nie\s+wp[łl]ac|brak\s+wp[łl]at\s+wadium|nie\s+wy[łl]oniono|zako[ńn]czy[łl]\s+si[ęe]\s+wynikiem\s+negatywn/i;


function announcedSubject(body) {
  const start = body.search(/OG[ŁL]ASZA/);
  return start < 0 ? body : body.slice(start);
}

export function parseAnnouncement(text, title, sourceUrl) {
  return announcedLots(String(text || ''), title, sourceUrl)[0];
}

function announcedLots(body, title, sourceUrl) {
  const subject = announcedSubject(body);
  const kind = noticeKind(subject.split(/\bw\s+s[ąa]siedztwie\b/i)[0] || title || '');
  const shared = {
    kind, auction_date: extractAnnounceDate(body), round: roundFromText(title) ?? roundFromText(subject), detail_url: sourceUrl,
  };
  if (kind === 'grunt') return announcedLandLots(body, subject, shared);
  const found = extractFlatAddress(title || '') || extractFlatAddress(subject) || extractFlatAddress(body);
  return [{
    ...shared, address_raw: found?.address_raw ?? null, address: found?.address ?? null, dzialka_nr: null, obreb: null,
    area_m2: extractArea(body, kind), starting_price_pln: extractStartingPrice(body), notes: [],
  }];
}

function announcedLandLots(body, subject, shared) {
  const obreb = extractObreb(subject) ?? extractObreb(body);
  const land = { ...shared, address: null, obreb };
  const lots = landLots(subject);
  if (lots.length <= 1 && (subject.match(/Cena:/g) || []).length > 1) return [];
  if (!lots.length) {
    const parcel = announcedParcel(subject);
    return [{
      ...land, address_raw: parcelLabel(obreb, parcel), dzialka_nr: parcel, area_m2: announcedArea(subject),
      starting_price_pln: announcedPrice(subject), notes: [],
    }];
  }
  return lots.map((lot) => ({
    ...land, address_raw: parcelLabel(obreb, lot.dzialka_nr), dzialka_nr: lot.dzialka_nr,
    area_m2: lot.area_m2 ?? (lot.single ? announcedArea(subject) : null),
    starting_price_pln: lot.starting_price_pln ?? announcedPrice(subject), notes: lotNotes(lot),
  }));
}

function announcedParcel(subject) {
  const flat = flatten(subject);
  const identified = new RegExp(`identyfikator\\s*:\\s*[\\d_ .]+(?:AR[_ .]*\\d+[_ .,]*)??(\\d+/\\d+)`, 'iu').exec(flat);
  return identified ? identified[1] : extractDzialki(subject).dzialka_nr;
}

function announcedArea(subject) {
  const total = /POWIERZCHNIA\s+NIERUCHOMO[ŚS]CI\s*:\s*(\d+[.,]\d+)\s*ha/iu.exec(flatten(subject));
  return total ? Math.round(parseArea(total[1]) * 10000) : extractArea(subject, 'grunt');
}

function announcedPrice(subject) {
  const stated = new RegExp(`CENA\\s+(?:WYWO[ŁL]AWCZA|NIERUCHOMO[ŚS]CI)\\s*(?:wynosi)?\\s*:\\D{0,40}${AMOUNT}`, 'iu').exec(flatten(subject));
  return stated ? parsePLN(stated[1]) : extractStartingPrice(subject);
}

export function parseAnnouncementLots(text, title, sourceUrl) {
  const body = String(text || '');
  const header = /Lp\.\s+Numer\s+Pow\.\s+Klasy/.exec(body);
  if (!header) return announcedLots(body, title, sourceUrl);
  const base = parseAnnouncement(body, title, sourceUrl);
  if (base.kind !== 'grunt') return [base];
  const end = body.indexOf('Księga wieczysta', header.index);
  if (end < 0 || !base.auction_date || !base.obreb) return [];
  const table = body.slice(header.index, end);
  const areas = new Map();
  for (const row of table.matchAll(/^\s*(?:\d+\.\s+)?(\d+\/\d+)\s+(\d+[.,]\d{4})\s+\S+/gm)) {
    const area = parseArea(row[2]);
    if (!area || areas.has(row[1])) return [];
    areas.set(row[1], Math.round(area * 10000));
  }
  const prices = [...table.matchAll(/(\d{1,3}(?:\.\d{3})*,\d{2})\s*zł/g)].map(m => parsePLN(m[1]));
  const groups = [...body.matchAll(/DLA\s+DZIAŁEK\s+NR\s+([\d/, \t]+)\s*\r?\n([\s\S]*?)(?=DLA\s+DZIAŁEK\s+NR|POZOSTAŁE INFORMACJE|$)/g)];
  if (!areas.size || !groups.length || groups.length !== prices.length) return [];
  const covered = new Set();
  const lots = [];
  for (const [index, group] of groups.entries()) {
    const parcels = group[1].split(',').map(s => s.trim());
    if (!parcels.length || new Set(parcels).size !== parcels.length
      || parcels.some(p => !/^\d+\/\d+$/.test(p) || !areas.has(p) || covered.has(p))) return [];
    const deposit = /wadium\s+w\s+wysokości\s+20%\s+ceny\s+wywoławczej,\s*tj\.\s*([\d.,]+)\s*zł/.exec(group[2]);
    if (!deposit || !prices[index] || parsePLN(deposit[1]) * 5 !== prices[index]) return [];
    for (const parcel of parcels) covered.add(parcel);
    lots.push({ ...base, address: null, address_raw: `${base.obreb}, dz. nr ${parcels.join(', ')}`,
      dzialka_nr: parcels.join(', '), area_m2: parcels.reduce((sum, p) => sum + areas.get(p), 0),
      starting_price_pln: prices[index],
      notes: [PACKAGE_NOTE],
    });
  }
  return covered.size === areas.size ? lots : [];
}

const BUYER_NAMED_RE = /nabywc[ąa]\s[^.]{0,80}?zosta[łl]/i;
const PACKAGE_NOTE = 'Łączna cena i powierzchnia dotyczą całego pakietu działek.';

function lotNotes(lot) {
  return [
    ...(lot.parcels.length > 1 ? [PACKAGE_NOTE] : []),
    ...(lot.starting_price_pln == null ? ['parse: missing starting price'] : []),
  ];
}

function unsoldReason(body) {
  if (/wadium/i.test(body) && /brak\s+wp[łl]at|nie\s+wp[łl]ac/i.test(body)) return 'brak wpłaty wadium';
  return /niewstawieni|nie\s+przyst[ąa]pi[łl]/i.test(body) ? 'brak uczestników' : 'wynik negatywny';
}

export function parseResultDoc(text, fallbackDate, sourceUrl) {
  const body = String(text || '');
  if (!body.trim()) return [];
  const isResult =
    /informacj\w*\s+(?:z\s+dnia\s+[\d.]+\s*r?\.?\s+)?o\s+wynik/i.test(body) ||
    /uzyskano\s+cen/i.test(body) ||
    /cena\s+osi[ąa]gni[ęe]t/i.test(body) ||
    UNSOLD_RE.test(body);
  if (!isResult) return [];
  if (isCancellation(body.slice(0, 400))) return [];

  const flat = flatten(body);
  const kind = noticeKind(body);
  const auction_date = extractResultDate(body, '') || fallbackDate || null;
  const shared = { kind, auction_date, round: roundFromText(body), source_pdf: sourceUrl };
  const unsold = UNSOLD_RE.test(body);
  const reasonIfUnsold = unsoldReason(body);

  if (kind === 'grunt') {
    const obreb = extractObreb(body);
    const buyers = new Set([...flat.matchAll(LOT_BUYER_RE)].flatMap((match) => parcelList(match[1])));
    return landLots(body).map((lot) => {
      const achieved = lot.single && !unsold ? extractFinalPrice(body) : null;
      const final_price_pln = lotFinalPrice(flat, lot) ?? achieved;
      const sold = final_price_pln != null || lot.parcels.some((parcel) => buyers.has(parcel));
      return {
        ...shared, address: null, address_raw: parcelLabel(obreb, lot.dzialka_nr), dzialka_nr: lot.dzialka_nr, obreb,
        area_m2: lot.area_m2 ?? (lot.single ? extractArea(body, kind) : null),
        starting_price_pln: lot.starting_price_pln, final_price_pln,
        outcome: sold ? 'sold' : (unsold ? 'unsold' : 'open'),
        unsold_reason: sold || !unsold ? null : reasonIfUnsold,
        notes: lotNotes(lot),
      };
    });
  }

  const found = extractFlatAddress(body);
  if (!found) return [];
  const achieved = unsold ? null : extractFinalPrice(body);
  const starting_price_pln = extractStartingPrice(body);
  return [{
    ...shared, address_raw: found.address_raw, address: found.address, dzialka_nr: null, obreb: null,
    area_m2: extractArea(body, kind),
    starting_price_pln, final_price_pln: achieved,
    outcome: unsold ? 'unsold' : (achieved != null || BUYER_NAMED_RE.test(flat) ? 'sold' : 'open'),
    unsold_reason: unsold ? reasonIfUnsold : null,
    notes: starting_price_pln == null ? ['parse: missing starting price'] : [],
  }];
}

export function isBuiltPropertyWithoutNumber(text) {
  const flat = flatten(text);
  return /informacj\w*\s+o\s+wynik/i.test(flat) && noticeKind(flat) === 'zabudowana'
    && !/lokal/i.test(flat) && parcelAreas(flat).size > 0 && !extractFlatAddress(text);
}
