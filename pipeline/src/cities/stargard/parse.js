import { parseAddress } from '../../core/normalize.js';
import { classifyKind } from '../../core/classify-kind.js';
import { canonicalStreetAddress } from './streets.js';

const PL_MONTHS = {
  stycznia:1,luty:2,lutego:2,marca:3,kwietnia:4,maja:5,
  czerwca:6,lipca:7,sierpnia:8,wrzesnia:9,pazdziernika:10,
  listopada:11,grudnia:12,styczen:1,marzec:3,kwiecien:4,maj:5,
  czerwiec:6,lipiec:7,sierpien:8,wrzesien:9,pazdziernik:10,
  listopad:11,grudzien:12,
};

function isoDate(day, monthName, year) {
  const key = monthName.toLowerCase()
    .replace(/[óo]/g,'o').replace(/[ń]/g,'n').replace(/[ź]/g,'z')
    .replace(/[ś]/g,'s').replace(/[ć]/g,'c').replace(/[ł]/g,'l')
    .replace(/[ą]/g,'a').replace(/[ę]/g,'e').replace(/[ż]/g,'z');
  const mon = PL_MONTHS[key];
  if (!mon) return null;
  return `${year}-${String(mon).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}

export function parsePLN(s) {
  if (!s) return null;
  const cleaned = s.replace(/\s/g,'').replace(',','.');
  const m = /^(\d+(?:\.\d{3})*)(?:\.\d+)?$/.exec(cleaned);
  if (m) return Number(m[1].replace(/\./g,''));
  const fallback = Number(cleaned.replace(/,.*/, '').replace(/\./g,''));
  return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
}

export function parseArea(s) {
  if (!s) return null;
  const n = Number(s.replace(/\s/g,'').replace(',','.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function roundFromText(text) {
  const t = (text || '').toLowerCase();
  const m = /\b(i{1,3}|iv|vi{0,3}|ix|x)\s+(?:przetarg|rokowania)/i.exec(t);
  if (m) {
    const ROMAN = {I:1,II:2,III:3,IV:4,V:5,VI:6,VII:7,VIII:8,IX:9,X:10};
    return ROMAN[m[1].toUpperCase()] ?? null;
  }
  const misreadNumeral = /(?:^|\s)(li|il|ll|11|ili|ill|lll|111)\s+(?:przetarg|rokowania)/i.exec(t);
  if (misreadNumeral) return misreadNumeral[1].length;
  if (/\bpierwsz\w+\s+(?:przetarg|rokowania)/i.test(t)) return 1;
  if (/\bdrug\w+\s+(?:przetarg|rokowania)/i.test(t)) return 2;
  if (/\btrzeci\w*\s+(?:przetarg|rokowania)/i.test(t)) return 3;
  if (/\bczwart\w+\s+(?:przetarg|rokowania)/i.test(t)) return 4;
  if (/\bpi[ąa]t\w+\s+(?:przetarg|rokowania)/i.test(t)) return 5;
  if (/\bprzetarg\b|\brokowania\b/i.test(t)) return 1;
  return null;
}

export function htmlToText(html) {
  if (!html) return '';
  let s = html
    .replace(/<br\s*\/?>/gi,' ').replace(/<\/p>/gi,' ')
    .replace(/<\/div>/gi,' ').replace(/<\/li>/gi,' ');
  s = s.replace(/<[^>]+>/g,' ');
  s = s
    .replace(/&#x([0-9a-fA-F]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16)))
    .replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(parseInt(d,10)))
    .replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&')
    .replace(/&lt;/gi,'<').replace(/&gt;/gi,'>');
  return s.replace(/\s+/g,' ').trim();
}

export function isSaleAnnouncement(titleOrSlug) {
  const t = (titleOrSlug || '').toLowerCase();
  if (/najem|dzier[zz]aw|wynajem|bezprzetarg/.test(t)) return false;
  if (/\bwykaz\b|informacj\w+\s+o\s+wynik|odwo[ll]ani|uniewa[zz]ni/.test(t)) return false;
  return /sprzeda/.test(t) && (/przetarg|rokowania/.test(t));
}

export function isFlatAnnouncement(text) {
  const t = (text || '').toLowerCase();
  return /lokal\w*\s+mieszkaln|lokalu\s+mieszkaln/.test(t);
}

export function auctionDateFromText(text) {
  if (!text) return null;
  const lab = /DATA\s+PRZETARGU\s+(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(\d{4})/i.exec(text);
  if (lab) return isoDate(lab[1],lab[2],lab[3]);
  const inline = /odb[ęe]d[ąz]\w*\s+si[ęe]\s+w\s+dniu\s+(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(\d{4})/i.exec(text);
  if (inline) return isoDate(inline[1],inline[2],inline[3]);
  const num = /DATA\s+PRZETARGU[\s\S]{0,40}?(\d{1,2})\.(\d{1,2})\.(\d{4})/i.exec(text);
  if (num) return `${num[3]}-${num[2].padStart(2,'0')}-${num[1].padStart(2,'0')}`;
  return null;
}

export function areaFromText(text) {
  if (!text) return null;
  const lab = /POWIERZCHNIA\s+([\d.,]+)\s*m[²2]/i.exec(text);
  if (lab) return parseArea(lab[1]);
  const ut = /powierzchni\w*\s+u.+ytkow\w*\s+([\d.,]+)\s*m[²2]/i.exec(text);
  if (ut) return parseArea(ut[1]);
  return null;
}

export function priceFromText(text) {
  if (!text) return null;
  const lab = /WARTO.{1,3}\s+NIERUCHOMO.{1,3}\s+([\d\s.,]+)\s*z./i.exec(text);
  if (lab) return parsePLN(lab[1]);
  const cena = /cena\s+wywo.+awcza[\s\S]{0,80}?([\d\s.,]+)\s*z./i.exec(text);
  if (cena) return parsePLN(cena[1]);
  return null;
}

export function addressFromTitle(title, url) {
  let t = (title || '').replace(/\s*[-–—|].*?TBS.*$/i,'').trim();
  t = t.replace(/^\s*Lokal\s+(?:nie)?mieszkaln\w*\s+(?:przy\s+)?/i,'').trim();
  t = t.replace(/\s*[-–—]\s*(i{1,3}|iv|vi{0,3}|ix|x)\s+(przetarg|rokowania)[\s\S]*/i,'').trim();
  t = t.replace(/\s*[-–—]\s*(pierwszy|drugi|trzeci|czwart|pi[ąa]t)\w*[\s\S]*/i,'').trim();
  t = t.replace(/\s*(i|ii|iii|iv|v)\s+przetarg[\s\S]*/i,'').trim();
  if (!t) return null;
  const address = canonicalStreetAddress(t);
  if (address) return { address_raw:t, address };
  if (url) {
    const slug = url.replace(/\/$/,'').split('/').pop() || '';
    const addrSlug = slug
      .replace(/^lokal-mieszkaln\w*-/,'')
      .replace(/-(i{1,3}|iv|vi{0,3}|ix|x)-(?:przetarg|rokowania).*$/,'')
      .replace(/-na-sprzedaz.*$/,'');
    const raw = addrSlug.replace(/-/g,' ');
    const addr2 = canonicalStreetAddress(raw);
    if (addr2) return { address_raw:raw, address:addr2 };
  }
  return null;
}

export function parseTbsDetail(html, url) {
  const text = htmlToText(html);
  const titleM = /<title[^>]*>([^<]+)<\/title>/i.exec(html) ||
    /property="og:title"[^>]*content="([^"]+)"/i.exec(html) ||
    /content="([^"]+)"[^>]*property="og:title"/i.exec(html);
  const title = titleM ? htmlToText(titleM[1]) : '';
  if (!isFlatAnnouncement(title)) return null;
  const addrResult = addressFromTitle(title, url);
  if (!addrResult) return null;
  const kind = classifyKind(text);
  return {
    kind: kind === 'unknown' ? 'mieszkalny' : kind,
    address_raw: addrResult.address_raw,
    address: addrResult.address,
    area_m2: areaFromText(text),
    starting_price_pln: priceFromText(text),
    auction_date: auctionDateFromText(text),
    round: roundFromText(title + ' ' + text.slice(0,400)),
    detail_url: url,
  };
}

export function parseBipResultList(html, baseUrl) {
  if (!html) return [];
  const BIP_BASE = baseUrl || 'https://bip.stargard.eu';
  let h = html
    .replace(/&#x([0-9a-fA-F]+);/gi,(_,c)=>String.fromCodePoint(parseInt(c,16)))
    .replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(parseInt(d,10)))
    .replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&');
  const out = [];
  const entryRe = /<span[^>]*class="[^"]*text-uppercase[^"]*"[^>]*>\s*(Wynik\d+\/\d+)\s*<\/span>([\s\S]*?)(?=<span[^>]*class="[^"]*text-uppercase|$)/gi;
  let m;
  while ((m = entryRe.exec(h)) !== null) {
    const symbol = m[1].trim();
    const chunk = m[2];
    const dateM = /(\d{4}-\d{2}-\d{2})/.exec(chunk);
    const date = dateM ? dateM[1] : null;
    const linkM = /href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(chunk);
    if (!linkM) continue;
    const hrefRaw = linkM[1];
    const summaryText = htmlToText(linkM[2]);
    const href = hrefRaw.startsWith('http')
      ? hrefRaw
      : `${BIP_BASE}/${hrefRaw.replace(/^\//,'')}`;
    const kind = saleKind(summaryText);
    if (!kind) continue;
    out.push({ symbol, date, href, text:summaryText, kind });
  }
  return out;
}

function saleObject(text) {
  const event = /(?:odby[łl]|o\s+wyniku)[\s\S]+/i.exec(text || '')?.[0] || '';
  return /(?:na\s+(?:sprzedaż|zbycie)|dotycząc\w+\s+(?:sprzedaży|zbycia))\s+([\s\S]+)/i.exec(event)?.[1] || '';
}

export function saleKind(text) {
  const object = saleObject(text);
  if (/^(?:lokal|boks|garaż|nieruchomości\s+lokalow)/i.test(object)) return classifyKind(object.slice(0, 120));
  if (/^\S*\s*pomieszcze|(?<!nie)zabudowan/i.test(object.slice(0, 120))) return null;
  return /^(?:dział|nieruchomości)/i.test(object) ? 'grunt' : null;
}

const TBS_OFFICE_RE = /struga/i;
const STREET_ADDRESS_RE =
  /przy\s+(?:ul\.|ulicy|al\.|pl\.|os\.)?\s*(\p{Lu}[\p{L}.\- ]+?)\s+(\d+[A-Za-z]?)(?:\/(\d+[A-Za-z]?))?(?=\s+(?:w\s+Stargardzie|wraz\b|\())/gu;

function unitNumber(text) {
  const joined = /oznaczonych\s+numerami\s+(\d+)\s+i\s+(\d+)/i.exec(text);
  if (joined) return `${joined[1]},${joined[2]}`;
  return /lokalu\s+(?:nie)?mieszkaln\w*\s+nr\s+(\d+[A-Za-z]?)/i.exec(text)?.[1] || null;
}

function staircaseLetter(text) {
  return /klatce\s+([A-Z])\s+budynku\s+przy/.exec(text)?.[1] || '';
}

export function addressFromBipText(text) {
  for (const [, street, number, slashUnit] of (text || '').matchAll(STREET_ADDRESS_RE)) {
    if (TBS_OFFICE_RE.test(street)) continue;
    const building = /[A-Za-z]$/.test(number) ? number : number + staircaseLetter(text);
    const unit = slashUnit || unitNumber(text);
    const address_raw = `ul. ${street.trim()} ${building}${unit ? `/${unit}` : ''}`;
    const address = canonicalStreetAddress(address_raw);
    if (address) return { address_raw, address };
  }
  return null;
}

export function resultDateFromText(text) {
  for (const [, day, month, year] of (text || '').matchAll(/(?<!(?:^|\s)(?:z|od|do)\s)(?:w\s+dniu|dnia)\s+(\d{1,2})\s+(\p{L}+)\s+(\d{4})/giu)) {
    const date = isoDate(day, month, year);
    if (date) return date;
  }
  return null;
}

const PARCEL_GROUP_RE =
  /(\d+(?:\/\d+)?(?:\s*(?:,|i)\s*(?:nr\s*)?\d+(?:\/\d+)?)*)\s+o\s+(?:łącznej\s+)?powierzchni\s+([\dO]+,\s?\d+)/gi;

export function landSubject(text) {
  const parcels = [];
  let hectares = 0;
  for (const group of (text || '').matchAll(PARCEL_GROUP_RE)) {
    if (/części\s+działki\s+(?:nr\s*)?$/i.test(text.slice(0, group.index))) continue;
    parcels.push(...group[1].match(/\d+(?:\/\d+)?/g));
    hectares += parseArea(group[2].replace(/O/g, '0')) || 0;
  }
  const district = /obrębie\s+(\d+)(\s?O(?=\s))?/.exec(text || '');
  if (!parcels.length || !hectares || !district) return null;
  const street = /przy\s+ul(?:\.|icy)\s+((?:\p{Lu}\p{L}{0,3}\.\s+)?\p{Lu}[\p{L}-]*(?:\s+\p{Lu}[\p{L}-]*)*)/u.exec(text)?.[1];
  return {
    kind: 'grunt',
    parcels,
    dzialka_nr: parcels.join(', '),
    obreb: district[1] + (district[2] ? '0' : ''),
    area_m2: Math.round(hectares * 10000),
    address_raw: street ? `ul. ${street}` : null,
  };
}

const AMOUNT = String.raw`(\d[\d .]*(?:,\d{2})?)\s*zł`;
const STARTING_PRICE_RE = new RegExp(String.raw`cena\s+wywoławcza[^:\d]{0,60}:?\s*${AMOUNT}`, 'gi');
const HIGHEST_PRICE_RE = new RegExp(String.raw`(?:najwyższa\s+(?:wylicytowana\s+)?cena|cena\s+za\s+nabycie|zaoferowana\s+została\s+cena)(?:nr\s+[\d/]+|[^:\d]){0,80}:?\s*${AMOUNT}`, 'gi');

function singleAmount(text, pattern) {
  const amounts = [...text.matchAll(pattern)].map((m) => parsePLN(m[1]));
  return amounts.length === 1 ? amounts[0] : null;
}

export function resultOutcome(text) {
  const flat = (text || '').replace(/\s+/g, ' ').replace(/(?<=\d )[O0]{3}\b/g, '000');
  const starting_price_pln = singleAmount(flat, STARTING_PRICE_RE);
  const highest = singleAmount(flat, HIGHEST_PRICE_RE);
  if (/wynikiem\s+negatywnym|bez\s+wybrania\s+nabywcy/i.test(flat)) {
    return { starting_price_pln, final_price_pln: null, outcome: 'unsold', unsold_reason: 'unknown' };
  }
  if (highest && /nabywc\S+\s+[^.]{0,60}zosta[łl]|ustalon\S+\s+jako\s+nabywc/i.test(flat)) {
    return { starting_price_pln, final_price_pln: highest, outcome: 'sold', unsold_reason: null };
  }
  return { starting_price_pln, final_price_pln: null, outcome: 'archived', unsold_reason: null };
}

export function resultSubject(text, kind = saleKind(text)) {
  if (!kind) return null;
  if (kind === 'grunt') {
    const land = landSubject(saleObject(text));
    if (!land) return null;
    const { parcels: _parcels, ...subject } = land;
    return subject;
  }
  const located = addressFromBipText(text);
  if (!located) return null;
  const area = /pow(?:ierzchni\w*)?[.,]?\s+(?:użytkow\w*\s+)?([\d.,]+)\s*m[²2]/i.exec(text)?.[1];
  const joinedUnits = located.address.apt?.includes('-');
  return { kind, ...located, area_m2: joinedUnits ? null : parseArea(area) };
}

export function parseResultDoc(text, _publishedDate, url) {
  const [summary] = (text || '').split('\f');
  const subject = resultSubject(summary);
  const auction_date = resultDateFromText(summary) || resultDateFromText((text || '').replace(/\s+/g, ' '));
  if (!subject || !auction_date) return [];
  return [{
    ...subject,
    ...resultOutcome(text),
    buyer: null,
    auction_date,
    round: roundFromText(summary),
    source_pdf: url || null,
    notes: [],
  }];
}

export function attachmentUrls(html, baseUrl) {
  return [...(html || '').matchAll(/href="\/?(api\/download\/file\?id=\d+)"/g)].map((m) => `${baseUrl}/${m[1]}`);
}

export function parseBipAnnouncementList(html, baseUrl) {
  return (html || '').split(/<span[^>]*class="[^"]*text-uppercase[^"]*"[^>]*>\s*(?=przet\d)/i).slice(1).flatMap((entry) => {
    const date = /(\d{4}-\d{2}-\d{2})/.exec(entry)?.[1];
    const link = /href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(entry);
    if (!date || !link) return [];
    return [{ date, href: new URL(link[1], `${baseUrl}/`).href, text: htmlToText(link[2]) }];
  });
}

function lotSections(announced) {
  return announced.split(/\s\d[).]\s+(?=[IVX]+\s+przetarg|\p{L}*ieruchomoś)/iu)
    .filter((section) => section.match(PARCEL_GROUP_RE));
}

export function announcedLandLots(text) {
  const announced = /ogłasza(?!.*ogłasza)([\s\S]+)/i.exec(text || '')?.[1] || '';
  const object = /sprzedaż([\s\S]+)/i.exec(announced)?.[1];
  if (!object || /lokal|pomieszcze|garaż|boks/i.test(object.slice(0, 220))) return [];
  const district = /obrębie\s+\d+/i.exec(object)?.[0] || '';
  const lots = lotSections(announced).map((section) => {
    const lot = landSubject(/obrębie/i.test(section) ? section : `${section} ${district}`);
    return lot && { ...lot, round: roundFromText(section) ?? roundFromText(announced) };
  });
  if (!lots.length || lots.includes(null)) throw new Error('BIP land lots are unreadable');
  return lots;
}

export function priceOpenLots(lots, documentText) {
  const flat = (documentText || '').replace(/\s+/g, ' ');
  const scheduled = /Przetargi?\s+odbęd\S+\s+się[\s\S]{0,200}?dnia\s+(\d{1,2})\s+(\p{L}+)\s+(\d{4})/iu.exec(flat);
  const auction_date = scheduled ? isoDate(scheduled[1], scheduled[2], scheduled[3]) : null;
  const starts = lots.map((lot) => flat.indexOf(lot.parcels[0]));
  return lots.map(({ parcels: _parcels, ...lot }, index) => {
    const section = starts[index] < 0 ? '' : flat.slice(starts[index], starts[index + 1]);
    const starting_price_pln = singleAmount(section, STARTING_PRICE_RE);
    if (!auction_date || !starting_price_pln) throw new Error('BIP land notice has no readable date or price');
    return { ...lot, auction_date, starting_price_pln };
  });
}

export function parseTbsLandDetail(html, url) {
  const title = htmlToText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '');
  if (!/nieruchomości gruntowe niezabudowane/i.test(title)) return [];
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1] || '';
  const text = htmlToText(main);
  const parcelsText = /NR DZIAŁKI\s+([\s\S]*?)POW\. DZIAŁKI/i.exec(text)?.[1];
  const areasText = /POW\. DZIAŁKI\s+([\s\S]*?)CENA WYWOŁAWCZA/i.exec(text)?.[1];
  const pricesText = /CENA WYWOŁAWCZA\s+([\s\S]*?)(?=WADIUM|DATA PRZETARGU|LOKALIZACJA)/i.exec(text)?.[1];
  const numbered = (t) => [...(t || '').matchAll(/(\d+)\)\s*([\s\S]*?)(?=\d+\)|$)/g)];
  const parcels = numbered(parcelsText), areas = numbered(areasText), prices = numbered(pricesText);
  if (!parcels.length || parcels.length !== areas.length || parcels.length !== prices.length) throw new Error('TBS land columns are ambiguous');
  const dateMatch = /Przetargi?\s+odbędą?\s+się[\s\S]{0,300}?dnia\s+(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(\d{4})/i.exec(text);
  const auction_date = dateMatch ? isoDate(dateMatch[1],dateMatch[2],dateMatch[3]) : null;
  return parcels.map((m, index) => {
    if (areas[index][1] !== m[1] || prices[index][1] !== m[1]) throw new Error('TBS land lot indices differ');
    const nr = m[2].match(/\d+\/\d+/g);
    const area = /([\d.,]+)\s*ha/.exec(areas[index][2])?.[1];
    const price = /([\d .]+,\d{2})\s*zł/.exec(prices[index][2])?.[1];
    if (!nr?.length || !area || !price) throw new Error('TBS land lot fields missing');
    return { kind:'grunt', dzialka_nr:nr.join(', '), obreb:/obr\.\s*(\d+)/i.exec(title)?.[1] || null,
      area_m2:Math.round(parseArea(area)*10000),starting_price_pln:parsePLN(price),
      auction_date,round:null,detail_url:url };
  });
}
