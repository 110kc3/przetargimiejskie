const chelmNotice = (key, date, documentId) => ({
  key,
  date,
  url: `https://umchelm.bip.lubelskie.pl/index.php?id=55&action=details&document_id=${documentId}`,
});

export const RETIRED_HISTORY = {
  'kedzierzyn-kozle': {
    keys: [
      'skarbowej|1A|',
      'ligonia|5A|',
      'judyma|4|',
      'grzegorza piramowicza|32|',
      'targowej|7|7',
      'fryderyka chopina|15|15',
    ],
    rows: [
      {
        key: 'pocztowej|7|',
        date: null,
        url: 'https://bip.kedzierzynkozle.pl/artykul/127/30143/ogloszenie-o-przetargu-pisemnym-ograniczonym',
      },
    ],
    land_keys: ['addr|ul. judyma'],
    land_addresses: ['ul. Judyma'],
  },
  krakow: {
    land_keys: [
      'addr|ul. karola knausa i ul',
      'addr|ul. lubockiej',
      'addr|ul. chmielnej',
      'addr|ul. do sanktuarium bożego miłosierdzia',
      'dz|p-38|101/9, 101/5, 101/8, 101/10',
      'dz|p-48|501/1',
      'dz|s-23|716',
    ],
  },
  zgorzelec: {
    land_keys: ['dz|15/57, 15/58', 'dz|20/4'],
  },
  kwidzyn: {
    land_keys: ['dz|106/3'],
  },
  jarocin: {
    keys: ['malopolskiej oraz zarzadzenia nr|160|'],
    land_keys: ['dz|jarocin|1146/17'],
  },
  chojnice: {
    keys: ['nr|49|11'],
  },
  'ruda-slaska': {
    land_keys: ['addr|f plaskowickiej|8|'],
  },
  chelm: {
    keys: ['lubelskiej|65|'],
    rows: [
      chelmNotice('pocztowej|2B|', '2024-08-30', '2066509'),
      chelmNotice('ceramicznej|38A|', '2022-08-26', '1787959'),
      chelmNotice('g stephensona|4|2A', '2021-04-29', '1629130'),
      chelmNotice('g stephensona|4|2A', '2021-05-18', '1636122'),
      chelmNotice('ogrodowej|43|', '2019-03-11', '1479051'),
      chelmNotice('ogrodowej|43|', '2019-05-29', '1392560'),
      chelmNotice('powstancow warszawy|2A|', '2018-10-24', '1311252'),
      chelmNotice('partyzantow|4|', '2004-09-14', '1152696'),
      chelmNotice('partyzantow|4|', '2017-02-08', '1140919'),
      chelmNotice('gen wl andersa|1|', '2017-02-03', '1139981'),
      chelmNotice('nowy swiat|6|12', '2016-07-01', '1079559'),
      chelmNotice('kowalskiej|8|', '2016-03-03', '1047009'),
      chelmNotice('jordana|12|', '2016-02-11', '1038063'),
      chelmNotice('lubelskiej|145|', '2004-09-14', '778166'),
      chelmNotice('lubelskiej|145|', '2012-08-30', '1079541'),
      chelmNotice('lubelskiej|145|', '2015-08-19', '985776'),
      chelmNotice('lwowskiej|9|', '2013-05-14', '716614'),
      chelmNotice('lubelskiej|72A|', '2012-01-30', '739514'),
      chelmNotice('wladyslawa broniewskiego|14|', '2004-09-14', '1152676'),
      chelmNotice('wolynskiej|65A|5', '1997-08-21', '2339390'),
      chelmNotice('droga meczennikow|4|15', '1997-08-21', '1851966'),
      chelmNotice('reformackiej|31|38', '1997-08-21', '2365869'),
    ],
  },
  lubliniec: {
    land_keys: ['dz|240701, 858', 'dz|240701'],
  },
};
