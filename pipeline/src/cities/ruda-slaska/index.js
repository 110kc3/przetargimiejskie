import { makeBipInfoCity } from '../../core/bipinfo-bip.js';

export const rudaSlaska = makeBipInfoCity({
  id: 'ruda-slaska',
  teryt: '2472011',
  label: 'Ruda Śląska',
  voivodeship: 'slaskie',
  authority: 'Prezydent Miasta Ruda Śląska',
  origin: 'https://rudaslaska.bip.info.pl',
  boardIndex: '20',
  boards: ['4479', '4478'],
});

export default rudaSlaska;
