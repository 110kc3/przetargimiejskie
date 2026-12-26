import { getText } from './fetch.js';
import { todayWarsaw } from './build-properties.js';
import { classifyKind, LAND_KIND } from './classify-kind.js';
import { findAuctionDate, parseAreaSqm } from './engine-fields.js';
import {
  addressFromNotice, canonicalizeEngineRecords, enrichFromAttachments, isStaleNotice, roundFromTitle,
} from './engine-records.js';
import { attachmentText, attachmentUrlsFromHtml, parseNoticeText } from './engine-attachments.js';
import { htmlToFlatText } from './html-text.js';

export const PL_MONTHS = {
  stycznia: '01',
  lutego: '02',
  marca: '03',
  kwietnia: '04',
  maja: '05',
  czerwca: '06',
  lipca: '07',
  sierpnia: '08',
  września: '09',
  wrzesnia: '09',
  października: '10',
  pazdziernika: '10',
  listopada: '11',
  grudnia: '12',
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export function cleanText(html) {
  return htmlToFlatText(html);
}

export function parsePlDate(text) {
  if (!text) return null;
  const iso = text.match(/(20\d{2})[-.](0[1-9]|1[0-2])[-.](0[1-9]|[12]\d|3[01])/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dot = text.match(/(0[1-9]|[12]\d|3[01])\.(0[1-9]|1[0-2])\.(20\d{2})/);
  if (dot) return `${dot[3]}-${dot[2]}-${dot[1]}`;
  const m = text.match(/(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(20\d{2})/i);
  if (m) {
    const day = m[1].padStart(2, '0');
    const mon = PL_MONTHS[m[2].toLowerCase()];
    if (mon) return `${m[3]}-${mon}-${day}`;
  }
  return null;
}

export function parsePrice(text) {
  if (!text) return null;
  const m = text.match(/([\d\s.]+(?:,\d{2})?)\s*(?:z[łl]|PLN)/i);
  if (!m) return null;
  const cleaned = m[1].replace(/\s+/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function parseParcelNumber(text) {
  if (!text) return null;
  const m = text.match(/(?:dzia[łl]k[aie]|nr\s+ewid(?:\.|yjny)?)\s*(?:nr\s*)?([0-9]+(?:\/[0-9]+)?)/i);
  return m ? m[1] : null;
}

export function parseBipInfoDoc(html, url = '', options = {}) {
  const text = cleanText(html);
  const cityId = options.id || 'bipinfo';

  const docIdMatch = url.match(/iddok=(\d+)/);
  const sourceId = docIdMatch ? docIdMatch[1] : null;

  let title = '';
  const metaTitleMatch = html.match(/Tytuł dokumentu:[\s\S]*?<div class="div-table-col"[^>]*><span>([\s\S]*?)<\/span>/i);
  if (metaTitleMatch) {
    title = cleanText(metaTitleMatch[1]);
  } else {
    const titleMatch = html.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/i) || html.match(/<title>([\s\S]*?)<\/title>/i);
    if (titleMatch) {
      title = cleanText(titleMatch[1]);
    }
  }

  const auctionDate = findAuctionDate(text);

  const priceMatch = text.match(/cena\s+wywo[łl]awcza\s*(?:wynosi)?:?\s*([\d\s.]+(?:,\d{2})?\s*z[łl])/i);
  const price = priceMatch ? parsePrice(priceMatch[1]) : null;

  const depositMatch = text.match(/wadium\s*(?:w\s+wysoko[śs]ci)?:?\s*([\d\s.]+(?:,\d{2})?\s*z[łl])/i);
  const deposit = depositMatch ? parsePrice(depositMatch[1]) : null;

  const parcel = parseParcelNumber(text);

  const area = parseAreaSqm(text);

  const kind = classifyKind(text);
  const propertyType = kind && kind !== 'unknown' ? kind : (/lokal/i.test(text) ? 'lokal' : 'grunt');
  const isResult = /wynik|informacja o wyniku|rozstrzygnię/i.test(title);

  return {
    id: `${cityId}-${isResult ? 'result-' : ''}${sourceId || Math.random().toString(36).slice(2, 8)}`,
    source_id: sourceId,
    title: title || text.slice(0, 150),
    url,
    auction_date: auctionDate,
    price,
    deposit,
    parcel,
    area,
    address: null,
    property_type: propertyType,
    type: isResult ? 'result' : 'announcement',
    attachments: attachmentUrlsFromHtml(html, url),
    raw_text: text.slice(0, 1500),
  };
}

const MAX_DOCUMENTS = 80;
const MAX_ATTACHMENT_READS = 30;
const BOARD_HISTORY_DAYS = 120;
const BOARD_ROW = /<tr class="(?:odd|even)">[\s\S]*?<\/tr>/gi;
const DOCUMENT_ROW = /<a\s+(?:class="hilited"\s+)?href=['"](dokument\.php\?iddok=(\d+)[^'"]*)['"][^>]*>/gi;
const BOARD_MENU_LINK = /<a\s[^>]*href=['"]index\.php\?idmp=(\d+)[^'"]*['"][^>]*>\s*Rok\s+(20\d{2})\s*-\s*Zbycie[^<]*<\/a>/gi;
const NOT_AN_OFFER = /wykaz|wynik|najem|najmu|dzier[żz]aw|u[żz]yczen|bezprzetarg|odwo[łl]ani|uniewa[żz]ni/i;
const RESULT_DATE = /w\s+dniu\s+(\d{1,2}\.\d{1,2}\.20\d{2})[\s\S]{0,160}?odby[łl]/i;
const ACHIEVED_PRICE = /osi[ąa]gni[ęe]t\w*\s+cen\w*[^0-9]{0,80}?(\d[\d\s.]*,\d{2})\s*z[łl]|cen\w*\s+osi[ąa]gni[ęe]t\w*[^0-9]{0,80}?(\d[\d\s.]*,\d{2})\s*z[łl]/i;
const NEGATIVE_RESULT = /wynikiem\s+negatywnym/i;
const SALE_SUBJECT = /Przedmiotem\s+sprzeda[żz]y[\s\S]*?(?=\s2\.\s|$)/i;
const PARCEL_WITH_AREA = /\bnr\s+(\d+(?:\/\d+)?)\s+o\s+powierzchni\s+(\d+,\d+)\s*ha\b/gi;
const PRECINCT = /obr[ęe]b\s+ewidencyjny\s+\d+,\s*([^,]+),/i;
const LAND_PRICE = /cena\s+wywo[łl]awcza\s*(?:\(netto\))?\s+do\s+przetargu[^.:]{0,120}?wynosi:?\s*(\d[\d.\s]*,\d{2})\s*z[łl]/i;

export function saleBoardsFromIndex(html, today) {
  const oldest = new Date(Date.parse(`${today}T00:00:00Z`) - BOARD_HISTORY_DAYS * 864e5).getUTCFullYear();
  const boards = new Map();
  for (const [, id, year] of String(html || '').matchAll(BOARD_MENU_LINK)) {
    if (Number(year) >= oldest) boards.set(id, { id, year: Number(year) });
  }
  return [...boards.values()].sort((a, b) => b.year - a.year);
}

export function parseBipInfoBoardPage(html, { origin, boardId, page }) {
  const boardRows = (String(html || '').match(BOARD_ROW) || []).join('\n');
  const rows = [...boardRows.matchAll(DOCUMENT_ROW)].map((match) => ({
    id: match[2], url: new URL(match[1].replace(/&amp;/g, '&'), `${origin}/`).href,
  }));
  const rowCount = [...String(html || '').matchAll(/<tr class="(?:odd|even)">/gi)].length;
  const isRequestedPage = new RegExp(`name='idmp' type=hidden value=${boardId}>`).test(html)
    && new RegExp(`name='istr' type=hidden value=${page}>`).test(html);
  const isExplicitlyEmpty = rowCount === 0 && /<span>brak dokument[óo]w<\/span>/i.test(html);
  return {
    rows, isExplicitlyEmpty,
    recognised: isRequestedPage && rowCount === rows.length && (rows.length > 0 || isExplicitlyEmpty),
  };
}

async function readBoard(boardId, { origin, maxPages, fetchText }) {
  const documents = new Map();
  for (let page = 1; page <= maxPages; page++) {
    const url = `${origin}/index.php?idmp=${boardId}&r=r${page > 1 ? `&istr=${page}` : ''}`;
    let parsed;
    try {
      parsed = parseBipInfoBoardPage(await fetchText(url, { userAgent: BROWSER_UA }), { origin, boardId, page });
    } catch (err) {
      console.error(`  bipinfo: board ${boardId} page ${page} failed: ${err.message}`);
      return { documents, complete: false };
    }
    for (const row of parsed.rows) documents.set(row.id, row.url);
    if (!parsed.recognised) return { documents, complete: false };
    if (parsed.isExplicitlyEmpty) return { documents, complete: true };
  }
  return { documents, complete: false };
}

async function resolveBoards(options, { origin, fetchText, today }) {
  const configured = options.boards || (options.idmp ? [options.idmp] : []);
  if (!options.boardIndex) return { boards: configured, complete: true };
  try {
    const html = await fetchText(`${origin}/index.php?idmp=${options.boardIndex}&r=r`, { userAgent: BROWSER_UA });
    const found = saleBoardsFromIndex(html, today);
    const currentYear = Number(today.slice(0, 4));
    const complete = found.filter((board) => board.year === currentYear).length >= configured.length;
    if (found.length > 0) return { boards: found.map((board) => board.id), complete };
  } catch (err) {
    console.error(`  bipinfo: board index failed: ${err.message}`);
  }
  return { boards: configured, complete: false };
}

export async function crawlBipInfoDocuments(options, { fetchText = getText, today = todayWarsaw() } = {}) {
  const origin = (options.origin || (options.host ? `https://${options.host}` : '')).replace(/\/$/, '');
  const maxPages = options.maxPages || 5;
  const resolved = await resolveBoards(options, { origin, fetchText, today });
  let complete = resolved.complete && resolved.boards.length > 0;
  const urls = new Map();
  for (const boardId of resolved.boards) {
    const board = await readBoard(boardId, { origin, maxPages, fetchText });
    if (!board.complete) complete = false;
    for (const [id, url] of board.documents) if (!urls.has(id)) urls.set(id, url);
  }
  if (urls.size > MAX_DOCUMENTS) complete = false;

  const documents = [];
  for (const url of [...urls.values()].slice(0, MAX_DOCUMENTS)) {
    try {
      const parsed = parseBipInfoDoc(await fetchText(url, { userAgent: BROWSER_UA }), url, options);
      if (parsed.title) documents.push(parsed);
      else complete = false;
    } catch (err) {
      complete = false;
      console.error(`  bipinfo: document failed (${url}): ${err.message}`);
    }
  }
  console.error(`  ${options.id}: ${documents.length} document(s) on board(s) ${resolved.boards.join(', ')}; ${complete ? 'complete' : 'incomplete'} read`);
  return { documents, complete };
}

function isSaleOffer(document) {
  return /przetarg/i.test(document.title) && /sprzeda|zby/i.test(document.title) && !NOT_AN_OFFER.test(document.title);
}

function hasKnownPurpose(document) {
  return isSaleOffer(document) || NOT_AN_OFFER.test(document.title);
}

function verifiedEmptyStreams(documents, { listings, land }, today) {
  if (!documents.every(hasKnownPurpose)) return { valid_empty: false, valid_empty_land: false };
  const published = new Set([...listings, ...land].map((record) => record.detail_url));
  const unresolved = documents.filter((document) =>
    isSaleOffer(document) && !published.has(document.url) && !isStaleNotice(document, today));
  const isLand = (document) => classifyKind(document.title) === LAND_KIND;
  return {
    valid_empty: listings.length === 0 && unresolved.every(isLand),
    valid_empty_land: land.length === 0 && unresolved.length === 0,
  };
}

export function landSubjectFromText(text) {
  const parcels = [...String(text || '').matchAll(PARCEL_WITH_AREA)];
  if (parcels.length === 0) return null;
  const areaHa = parcels.reduce((sum, match) => sum + parseFloat(match[2].replace(',', '.')), 0);
  return {
    parcel: [...new Set(parcels.map((match) => match[1]))].join(', '),
    obreb: PRECINCT.exec(text)?.[1].replace(/\s+/g, ' ').trim() ?? null,
    area: Math.round(areaHa * 10000),
  };
}

function withLandSubject(document, text) {
  if (!text || !isSaleOffer(document) || classifyKind(document.title) !== LAND_KIND) return document;
  const subject = landSubjectFromText(SALE_SUBJECT.exec(text)?.[0]);
  if (!subject) return document;
  const price = LAND_PRICE.exec(text)?.[1];
  return {
    ...document, ...subject, raw_text: '', attachment_text: '',
    price: document.price ?? (price ? parsePrice(`${price} zł`) : null),
  };
}

export async function activeFromBipInfoDocuments({ documents, complete }, { fetchText = attachmentText, today = todayWarsaw() } = {}) {
  const fullTexts = new Map();
  const fetchAndKeepText = async (url) => {
    const text = await fetchText(url);
    fullTexts.set(url, text);
    return text;
  };
  const withAttachments = await enrichFromAttachments(documents, { fetchText: fetchAndKeepText, limit: MAX_ATTACHMENT_READS });
  const enriched = withAttachments.map((document) => withLandSubject(document, fullTexts.get(document.attachments?.[0])));
  const { listings, wykaz, land } = canonicalizeEngineRecords(enriched, { today });
  const proof = complete ? verifiedEmptyStreams(enriched, { listings, land }, today) : { valid_empty: false, valid_empty_land: false };
  return { listings, wykaz, land, ...proof };
}

function isSaleResult(document) {
  return document.type === 'result' && /sprzeda|zby/i.test(document.title) && !/najem|najmu|dzier[żz]aw/i.test(document.title);
}

export async function resultRefsFromBipInfoDocuments({ documents }, { fetchText = attachmentText } = {}) {
  const refs = [];
  for (const document of documents.filter(isSaleResult)) {
    if (!document.attachments.length) continue;
    try {
      const text = await fetchText(document.attachments[0]);
      refs.push({ text: `${document.title}\n${text}`, pdf_url: document.url, auction_date: null });
    } catch (err) {
      console.error(`  bipinfo: result attachment failed (${document.attachments[0]}): ${err.message}`);
    }
  }
  return refs;
}

function resultOutcome(text) {
  const achieved = ACHIEVED_PRICE.exec(text);
  if (achieved) {
    const price = parsePrice(`${achieved[1] || achieved[2]} zł`);
    return price ? { outcome: 'sold', final_price_pln: price, unsold_reason: null } : null;
  }
  return NEGATIVE_RESULT.test(text) ? { outcome: 'unsold', final_price_pln: null, unsold_reason: 'unknown' } : null;
}

export function parseBipInfoResult(text, fallbackDate, sourceUrl) {
  const [title, ...bodyLines] = String(text || '').split('\n');
  const body = bodyLines.join('\n');
  const outcome = resultOutcome(body);
  const auctionDate = parsePlDate(RESULT_DATE.exec(body)?.[1]?.replace(/^(\d)\./, '0$1.').replace(/\.(\d)\./, '.0$1.')) || fallbackDate;
  if (!outcome || !auctionDate) return [];
  const kind = classifyKind(title);
  const notice = parseNoticeText(body);
  const shared = {
    kind, auction_date: auctionDate, round: roundFromTitle(title), source_pdf: sourceUrl,
    starting_price_pln: notice.starting_price_pln, ...outcome, notes: [],
  };
  if (kind === LAND_KIND) {
    const subject = landSubjectFromText(body);
    return subject
      ? [{ ...shared, dzialka_nr: subject.parcel, obreb: subject.obreb, address_raw: null, area_m2: subject.area }]
      : [];
  }
  const found = kind === 'unknown' ? null : addressFromNotice(title, body);
  return found ? [{ ...shared, ...found, area_m2: null, share: notice.share }] : [];
}

export function makeBipInfoCity(options) {
  let documentsPromise = null;
  const readDocuments = () => (documentsPromise ??= crawlBipInfoDocuments(options));

  return {
    id: options.id,
    engine: 'bipinfo-bip',
    teryt: options.teryt,
    label: options.label,
    voivodeship: options.voivodeship,
    authority: options.authority || `Prezydent Miasta ${options.label}`,
    host: options.host || (options.origin ? new URL(options.origin).host : ''),
    source: options.origin ? `${options.origin}` : `https://${options.host}`,
    contact: options.contact || `bip@${options.id}.pl`,
    crawlActive: async () => activeFromBipInfoDocuments(await readDocuments()),
    crawlResults: async () => resultRefsFromBipInfoDocuments(await readDocuments()),
    parseResultDoc: parseBipInfoResult,
  };
}
