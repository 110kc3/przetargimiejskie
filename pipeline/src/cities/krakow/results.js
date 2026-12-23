import { areaFromText, htmlToText, parsePLN } from '../../core/finn-bip.js';
import { classifyKind } from '../../core/classify-kind.js';
import { stripTags } from '../../core/html-text.js';
import { parseAddress } from '../../core/normalize.js';
import { builtAddress, haAreaFromItem, landStreet, noticeDate, obrebFromItem, parcelFromItem, roundFromItem, unwrapInlineFormatting } from './parse.js';

const AMOUNT = '(\\d[\\d\\s.]*(?:,\\s?\\d{2})?)\\s*(?:z[łl]|brutto)';
const START_PRICE_PATTERN = `cen[aęy]\\s+wywo[łl]awcz[aąe](?:[^.]|\\.(?=\\S)){0,140}?\\bwynosi(?:[łl]a)?\\s*:?\\s*${AMOUNT}`;
const START_PRICE_RE = new RegExp(START_PRICE_PATTERN, 'giu');
const ACHIEVED_RE = new RegExp(`zosta[łl]a?\\s+ustalon\\w*\\s+na\\s+kwot[ęe]\\s+${AMOUNT}`, 'iu');
const BUYER_RE = /nabywc(?:[ąa]|ami)\s[^.]{0,160}?(?:ustalon|zosta[łl])/iu;
const NEGATIVE_RE = /wynikiem\s+negatywny|nikt\s+nie\s+wp[łl]aci[łl]a?\s+wadium/iu;
const SHARED_NEGATIVE_RE = /przetargi\s(?:[^.]|\.(?=\s*(?:nieruchomo|\d)))*?zako[ńn]czy[łl]y\s+si[ęe]\s+wynikiem\s+negatywnym/iu;
const OWNER_INTRO_RE = /nieruchomo[śs]ci\s+(?:stanowi[ąa]cych\s+w[łl]asno[śs][ćc]|pozostaj[ąa]cych)[^.:]{0,80}?Gminy\s+Miejskiej\s+Krak[óo]w[.:]?/giu;
const SUBJECT = '(?:przys[łl]uguj[ąa]cego|udzia[łl]u|lokal(?:u|i)|gara[żz](?:u|y)|prawa\\s+u[żz]ytkowania|nieruchomo[śs](?:ci|[ćc]\\s+gruntowej)|zabudowanej|Nr\\s+U\\d|dzia[łl]ki|l\\s+okalu)';
const ORDINAL = '(?:(?:pierwsz|drug|trzec|czwart|pi[ąa]t|sz[óo]st)\\p{L}*\\s+przetarg)';
const LOT_START_RE = new RegExp(`(?:•|(?<=\\s)\\d{1,2}[.)]|\\s[-–])\\s*(?=${SUBJECT}|${ORDINAL})|(?=${ORDINAL})|na\\s+sprzeda[żz]\\s*:?\\s*(?=${SUBJECT})|(?<=[.,]\\s)(?=lokalu\\s+(?:mieszkalnego|o\\s+przeznaczeniu)[^.,]{0,40}?\\sNr\\s)`, 'giu');
const PARCEL_WITH_AREA_RE = /(\d+(?:\/\d+)?)\s*,?\s+o\s+pow(?:ierzchni|\.)\s+(\d+[.,]\d+)\s*ha/giu;
const DISTRICT_LETTERS = [[/[Śś]r[óo]dmie[śs]ci/u, 'S'], [/Krowodrz/iu, 'K'], [/Podg[óo]rz/iu, 'P'], [/Now(?:a|ej)\s+Hu/iu, 'NH']];
const EXPLICIT_ADDRESS_RE = /\(o\s+(?:numerze\s+adresowym|adresie)\s*:?\s*((?:ul|pl|al|os)\.|Plac)?\s*([^()]+?)\s+(\d+[A-Za-z]?)\/(\d+[A-Za-z]?)/u;
const MISTYPED_PRICE_RATIO = 20;
const DAY_MS = 86400000;
const LONGEST_PUBLICATION_DELAY_DAYS = 300;
const PACKAGE_NOTE = 'Łączna cena i powierzchnia dotyczą całego pakietu działek.';

export function noticeBody(html) {
  const source = String(html || '');
  const start = source.indexOf('<div class="news_short">');
  const end = source.indexOf('<div class="metkaBox');
  const body = start < 0 ? source : source.slice(start, end > start ? end : undefined);
  return htmlToText(unwrapInlineFormatting(body).replace(/<li\b[^>]*>/gi, ' • ')).replace(/\s+/g, ' ')
    .replace(OWNER_INTRO_RE, ' ');
}

export function isLeaseNotice(html) {
  const text = noticeBody(html);
  return /(?:oddanie|oddania|odda[ćc])[^.]{0,80}?(?:w\s+dzier[żz]aw|w\s+najem)|na\s+najem|na\s+dzier[żz]aw/iu.test(text) && !/na\s+sprzeda[żz]/iu.test(text);
}

export function publicationDate(html) {
  const plain = stripTags(String(html || ''), ' ');
  return /Data\s+publikacji\s*:\s*(\d{4}-\d{2}-\d{2})/u.exec(plain)?.[1] ?? null;
}

export function auctionDate(html) {
  const stated = noticeDate(html, { isResult: true });
  const published = publicationDate(html);
  if (!stated || !published) return stated;
  const delayDays = (Date.parse(published) - Date.parse(stated)) / DAY_MS;
  const nextYear = `${Number(stated.slice(0, 4)) + 1}${stated.slice(4)}`;
  return delayDays > LONGEST_PUBLICATION_DELAY_DAYS && nextYear <= published ? nextYear : stated;
}

function complaint(text) {
  if (!/rozstrzygni[ęe]ci\w*\s+skargi/iu.test(text) || new RegExp(START_PRICE_PATTERN, 'iu').test(text)) return null;
  return { annulled: /uniewa[żz]ni[łl]\s+przetarg/iu.test(text) };
}

export function annulledAuction(html) {
  const text = noticeBody(html);
  if (!complaint(text)?.annulled) return null;
  const date = new RegExp('przeprowadzeniem\\s+(w\\s+dniu\\s+\\d{1,2}\\s+\\p{L}+\\s+\\d{4}\\s*r\\.)', 'iu').exec(text)?.[1];
  const key = lotIdentity(text.slice(text.search(/na\s+sprzeda[żz]/iu)).replace(/^na\s+sprzeda[żz]\s+/iu, ''))?.address?.key;
  return key && date ? { key, auction_date: noticeDate(`${date} w siedzibie`, { isResult: true }) } : null;
}

function unpricedLot(text) {
  const end = text.search(/\.\s+Przetarg\s+zako[ńn]czy[łl]\s+si[ęe]\s+wynikiem\s+negatywnym/u);
  const start = end < 0 ? null : lotStart(text.slice(0, end));
  return start === null ? [] : [{ subject: text.slice(start, end), tail: text.slice(end), starting_price_pln: null }];
}

function lotStart(window) {
  const starts = [...window.matchAll(LOT_START_RE)];
  const numberedOrListed = starts.filter((match) => !/^na\s/iu.test(match[0]));
  const last = starts.at(-1);
  if (!last) return null;
  const opening = numberedOrListed.at(-1);
  return opening && opening.index < last.index && /przetarg/iu.test(window.slice(opening.index, last.index)) ? opening.index : last.index;
}

export function splitResultLots(text) {
  const prices = [...text.matchAll(START_PRICE_RE)];
  if (!prices.length) return unpricedLot(text);
  const starts = prices.map((price, index) => {
    const from = index ? prices[index - 1].index + prices[index - 1][0].length : 0;
    const offset = lotStart(text.slice(from, price.index));
    return offset === null ? null : from + offset;
  });
  return prices.map((price, index) => {
    const priceEnd = price.index + price[0].length;
    return {
      subject: starts[index] === null ? '' : text.slice(starts[index], price.index),
      tail: text.slice(priceEnd, starts[index + 1] ?? prices[index + 1]?.index),
      starting_price_pln: parsePLN(price[1].trim()),
    };
  });
}

function ownOutcome({ subject, tail }) {
  const achieved = ACHIEVED_RE.exec(tail);
  if (achieved) return { outcome: 'sold', final_price_pln: parsePLN(achieved[1].trim()) };
  if (BUYER_RE.test(tail)) return { outcome: 'sold', final_price_pln: null };
  return NEGATIVE_RE.test(tail) || NEGATIVE_RE.test(subject) ? { outcome: 'unsold', final_price_pln: null } : null;
}

function namedLotCount(statement) {
  const points = /pkt\.?\s*((?:\d+(?:\s*,\s*|\s+i\s+|\s+oraz\s+)?)+)/iu.exec(statement);
  return points ? points[1].match(/\d+/g).length : null;
}

export function lotOutcomes(lots) {
  const outcomes = lots.map(ownOutcome);
  let pending = [];
  lots.forEach((lot, index) => {
    if (!outcomes[index]) pending.push(index);
    const shared = SHARED_NEGATIVE_RE.exec(lot.tail);
    if (!shared) return;
    const covered = outcomes[index]?.outcome === 'unsold' ? [...pending, index] : pending;
    const named = namedLotCount(shared[0]);
    if (named === null || named === covered.length) {
      for (const lotIndex of pending) outcomes[lotIndex] = { outcome: 'unsold', final_price_pln: null };
    }
    pending = [];
  });
  return outcomes;
}

function landParcels(subject) {
  const [owned, shared] = subject.split(/\s+oraz\s+udzia[łl](?:u|[óo]w)/iu);
  const parcels = [...owned.matchAll(PARCEL_WITH_AREA_RE)].map((match) => ({
    parcel: match[1], area: Math.round(Number(match[2].replace(',', '.')) * 10000),
  }));
  return { parcels: [...new Map(parcels.map((item) => [item.parcel, item])).values()], sharedRoad: Boolean(shared), owned };
}

function statedTotalArea(subject) {
  const total = /(?:[łl][ąa]czn\w*\s+powierzchni\w*|powierzchni\s+[łl][ąa]cznej)\s+(\d+[.,]\d+)\s*ha/iu.exec(subject);
  return total ? Math.round(Number(total[1].replace(',', '.')) * 10000) : null;
}

function districtLabel(subject) {
  const [, letters, number] = /w\s+obr[ęe]bie\s+([A-Z]{1,2})?\s?-?\s?(\d+)/u.exec(subject) ?? [];
  if (!number) return obrebFromItem(subject);
  const [, inferred] = DISTRICT_LETTERS.find(([name]) => name.test(subject)) ?? [];
  return letters || inferred ? `${letters ?? inferred}-${Number(number)}` : null;
}

function landIdentity(subject) {
  const { parcels, sharedRoad, owned } = landParcels(subject);
  const total = statedTotalArea(subject);
  const area_m2 = parcels.length ? parcels.reduce((sum, { area }) => sum + area, 0) : haAreaFromItem(subject);
  if (total !== null && total !== area_m2) return null;
  const dzialka_nr = parcels.map(({ parcel }) => parcel).join(', ') || parcelFromItem(owned);
  if (!dzialka_nr) return null;
  const street = landStreet(subject);
  const share = /udzia[łl]u\s+wynosz[ąa]cego\s+(\d+\/\d+)\s+cz[ęe][śs]ci/iu.exec(owned)?.[1];
  const notes = [
    parcels.length > 1 && PACKAGE_NOTE,
    share && `Cena dotyczy udziału ${share} w nieruchomości.`,
    sharedRoad && 'Cena obejmuje także udział w działkach drogowych.',
    /prawa\s+u[żz]ytkowania\s+wieczystego/iu.test(owned) && 'Cena dotyczy prawa użytkowania wieczystego.',
  ].filter(Boolean);
  return { kind: 'grunt', dzialka_nr, obreb: districtLabel(subject), area_m2, address_raw: street ? `ul. ${street}` : null, notes };
}

function lotKind(subject) {
  const heading = subject.split(/\s(?:wraz\s+z|z\s+kt[óo]rego)\s|\.\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])/u)[0];
  if (/lokal\p{L}*\s+(?:mieszkaln|\(?\s*mieszkaln)/iu.test(heading)) return 'mieszkalny';
  if (/gara[żz]/iu.test(heading)) return 'garaz';
  if (/lokal\p{L}*\s+(?:u[żz]ytkow|o\s+(?:innym\s+)?przeznaczeniu)/iu.test(heading)) return 'uzytkowy';
  if (/(?:^|sprzeda[żz]\s+)Nr\s+U\d/u.test(heading)) return 'uzytkowy';
  const sentence = subject.split(/\.\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])/)[0];
  const kind = classifyKind(sentence);
  return kind === 'unknown' && /dzia[łl]\p{L}*\s+(?:oznaczon\p{L}*\s+)?nr/iu.test(sentence) ? 'grunt' : kind;
}

function isOutsideCity(subject) {
  return /w\s+miejscowo[śs]ci\s+(?!Krak[óo]w)[A-ZŁŚŻŹĆ]/u.test(subject);
}

function isGarageWithoutBuilding(subject) {
  return lotKind(subject) === 'garaz' && /w\s+zespole\s+gara[żz]y/iu.test(subject) && !builtAddress(subject);
}

function explicitAddress(subject) {
  const stated = EXPLICIT_ADDRESS_RE.exec(subject);
  if (!stated) return null;
  const address_raw = `ul. ${stated[2]} ${stated[3]}/${stated[4]}`;
  const address = parseAddress(address_raw);
  return address && { address_raw, address };
}

function pricesOf(lot, outcome) {
  const mistyped = lot.starting_price_pln !== null && outcome.final_price_pln > lot.starting_price_pln * MISTYPED_PRICE_RATIO;
  return { starting_price_pln: mistyped ? null : lot.starting_price_pln, ...outcome };
}

function reportedOutcome(outcome, identity, auction_date, annulled) {
  const isAnnulled = annulled.some((auction) => auction.key === identity.address?.key && auction.auction_date === auction_date);
  if (isAnnulled) return { outcome: 'unsold', final_price_pln: null, unsold_reason: 'przetarg unieważniony' };
  return { ...outcome, unsold_reason: outcome.outcome === 'unsold' ? 'unknown' : null };
}

function lotIdentity(subject) {
  const kind = lotKind(subject);
  if (kind === 'grunt') return landIdentity(subject);
  if (kind === 'unknown') return null;
  const found = explicitAddress(subject) ?? builtAddress(subject);
  if (!found) return kind === 'zabudowana' ? landIdentity(subject) : null;
  return { kind, ...found, area_m2: areaFromText(subject), notes: [] };
}

function unitLabel(subject) {
  return /(?:oznaczon\p{L}*\s+)?Nr\s+([A-Z]{1,2}\s?-?\s?\d+[A-Za-z]?)\b/u.exec(subject)?.[1].replace(/\s/g, '') ?? null;
}

function separateUnits(entries) {
  const sharing = (record) => entries.filter((entry) => entry.record?.address?.key === record.address.key).length > 1;
  return entries.map((entry) => {
    const { record, lot } = entry;
    const label = record?.address && !record.address.apt && sharing(record) ? unitLabel(lot.subject) : null;
    if (!label) return entry;
    const { street_norm, building } = record.address;
    return { ...entry, record: { ...record, address_raw: `${record.address_raw}/${label}`,
      address: { ...record.address, apt: label, key: `${street_norm}|${building}|${label}` } } };
  });
}

function isReadComplaint(html) {
  const decision = complaint(noticeBody(html));
  return Boolean(decision) && (!decision.annulled || Boolean(annulledAuction(html)));
}

export function readResultNotice(html, url = null, annulled = []) {
  const text = noticeBody(html);
  const auction_date = auctionDate(html);
  const lots = splitResultLots(text);
  const outcomes = lotOutcomes(lots);
  const entries = separateUnits(lots.map((lot, index) => {
    const outsideScope = isOutsideCity(lot.subject) || isGarageWithoutBuilding(lot.subject);
    const identity = outcomes[index] && !outsideScope ? lotIdentity(lot.subject) : null;
    return { lot, outsideScope, record: identity && {
      auction_date, source_pdf: url, ...identity, round: roundFromItem(lot.subject),
      ...pricesOf(lot, reportedOutcome(outcomes[index], identity, auction_date, annulled)),
    } };
  }));
  const unread = entries.filter(({ record, outsideScope }) => !record && !outsideScope).map(({ lot }) => lot);
  const finals = new Set(outcomes.map((outcome) => outcome?.final_price_pln));
  const missedSale = [...text.matchAll(new RegExp(ACHIEVED_RE, 'giu'))].some((match) => !finals.has(parsePLN(match[1].trim())));
  return {
    records: entries.map(({ record }) => record).filter(Boolean),
    unread,
    complete: isLeaseNotice(html) || isReadComplaint(html) || (Boolean(auction_date) && lots.length > 0 && !unread.length && !missedSale),
  };
}
