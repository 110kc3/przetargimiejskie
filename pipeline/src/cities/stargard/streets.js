import { parseAddress } from '../../core/normalize.js';

const STREET_NAMES = new Map([
  ['Hetmana Stefana Czarnieckiego', 'Czarnieckiego'],
  ['Adama Mickiewicza', 'Mickiewicza'],
  ['Alei Gryfa', 'Aleja Gryfa'],
  ['Placu Lubelskim', 'Plac Lubelski'],
]);
const SURNAMES = /^(?:Konopnickiej|Skłodowskiej|Orzeszkowej)$/;

function nominativeAdjective(street) {
  if (/\s/.test(street) || SURNAMES.test(street)) return street;
  return street.replace(/(sk|ck|dzk)iej$/, '$1a').replace(/(ow|n)ej$/, '$1a');
}

export function canonicalStreetAddress(raw) {
  const address = parseAddress(raw);
  if (!address) return null;
  const street = STREET_NAMES.get(address.street) || nominativeAdjective(address.street);
  const unit = address.apt ? `/${address.apt}` : '';
  return parseAddress(`${street} ${address.building}${unit}`);
}
