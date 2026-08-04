import type { CoreVaccineKey } from '@nino/shared';

// O nome canônico de cada vacina do núcleo (WSAVA VGG 2024) é uma CHAVE de i18n, e este mapa é o
// único lugar do app onde ela existe. Saiu de `VaccinationWallet` no #404 (regra 1) porque ganhou
// um segundo leitor: a lista rotula a linha do núcleo por ele, e o formulário em rota própria
// (`ImmunizationForm`) semeia por ele o nome de um registro NOVO, a partir do `coreVaccineKey` que
// viaja por param.
//
// É este mapa que permite ao param carregar a CHAVE e nunca o nome já resolvido: com o mapa
// duplicado nas duas telas, o nome que a linha mostra e o nome que o registro grava divergiriam no
// dia em que a copy mudasse de um lado só — a "segunda verdade" que a regra 2 do padrão proíbe.
export const coreVaccineNameKeys: Record<
  CoreVaccineKey,
  | 'vaccinations.defaults.dogPolyvalent'
  | 'vaccinations.defaults.catTrivalent'
  | 'vaccinations.defaults.rabies'
> = {
  dog_polyvalent: 'vaccinations.defaults.dogPolyvalent',
  cat_trivalent: 'vaccinations.defaults.catTrivalent',
  rabies: 'vaccinations.defaults.rabies',
};
