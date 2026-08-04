import { IOSConfig } from 'expo/config-plugins';

const plugins = require('../../app.json').expo.plugins as (string | [string, Record<string, any>])[];

function pluginConfig(name: string): Record<string, any> {
  const entry = plugins.find((p) => (Array.isArray(p) ? p[0] : p) === name);
  if (!entry) throw new Error(`plugin ausente em app.json: ${name}`);
  return Array.isArray(entry) ? (entry[1] ?? {}) : {};
}

// #340 — POR QUE `photosPermission` ESTÁ DELIBERADAMENTE AUSENTE do expo-media-library.
//
// app.json é JSON e não aceita comentário, então o racional mora aqui, junto da prova.
//
// `expo-media-library` mapeia `photosPermission -> NSPhotoLibraryUsageDescription`, a MESMA
// chave que `expo-image-picker` usa pra explicar a leitura da galeria no funil principal. Os
// plugins rodam na ordem do array e `applyPermissions` faz
// `infoPlist[k] = fornecido || existente || default`: um valor fornecido pelo plugin de baixo
// SOBRESCREVE o que o de cima escreveu. Como media-library vem DEPOIS de image-picker, passar
// `photosPermission` trocava "O Nino usa suas fotos para gerar o cartoon" (verdade: leitura,
// pra gerar) por "O Nino salva o cartoon na sua galeria" (mentira, e invertida) bem no toque de
// "escolher da galeria" do funil que estamos enviando. Rejeição de rotina na App Review.
//
// O caminho de salvar da #340 é WRITE-ONLY (`requestPermissionsAsync(true)`), então acesso de
// leitura nunca é necessário aqui: basta `savePhotosPermission`
// (-> NSPhotoLibraryAddUsageDescription). Omitindo `photosPermission`, o `||` cai pro valor
// que o image-picker já escreveu e a string do picker sobrevive.
//
// Se alguém "consertar" isso adicionando a chave de volta, este teste quebra. Não adicione.
describe('#340 — expo-media-library não sequestra a permissão de leitura da galeria', () => {
  const mediaLibrary = pluginConfig('expo-media-library');
  const imagePicker = pluginConfig('expo-image-picker');

  it('não passa photosPermission (a chave é do expo-image-picker)', () => {
    expect(mediaLibrary).not.toHaveProperty('photosPermission');
    expect(mediaLibrary.savePhotosPermission).toEqual(expect.any(String));
  });

  it('image-picker roda ANTES de media-library (ordem é o que torna a colisão perigosa)', () => {
    const names = plugins.map((p) => (Array.isArray(p) ? p[0] : p));

    expect(names.indexOf('expo-image-picker')).toBeLessThan(names.indexOf('expo-media-library'));
  });

  // A prova de verdade: roda o MESMO `applyPermissions` do @expo/config-plugins, na ordem real
  // dos plugins, e olha o plist resultante.
  it('o plist mesclado mantém a string de LEITURA do picker e ganha a de ESCRITA do save', () => {
    let infoPlist: Record<string, any> = { ...require('../../app.json').expo.ios.infoPlist };

    infoPlist = IOSConfig.Permissions.applyPermissions(
      {
        NSPhotoLibraryUsageDescription: 'Allow $(PRODUCT_NAME) to access your photos',
        NSCameraUsageDescription: 'Allow $(PRODUCT_NAME) to access your camera',
      },
      {
        NSPhotoLibraryUsageDescription: imagePicker.photosPermission,
        NSCameraUsageDescription: imagePicker.cameraPermission,
      },
      infoPlist
    );

    infoPlist = IOSConfig.Permissions.applyPermissions(
      {
        NSPhotoLibraryUsageDescription: 'Allow $(PRODUCT_NAME) to access your photos',
        NSPhotoLibraryAddUsageDescription: 'Allow $(PRODUCT_NAME) to save photos',
      },
      {
        NSPhotoLibraryUsageDescription: mediaLibrary.photosPermission,
        NSPhotoLibraryAddUsageDescription: mediaLibrary.savePhotosPermission,
      },
      infoPlist
    );

    expect(infoPlist.NSPhotoLibraryUsageDescription).toBe(
      'O Nino usa suas fotos para gerar o cartoon do seu pet.'
    );
    expect(infoPlist.NSPhotoLibraryAddUsageDescription).toBe(
      'O Nino salva o cartoon do seu pet na sua galeria.'
    );
  });

  // #340 (Android) — sem `granularPermissions` o plugin usa o default ['photo','video','audio'] e
  // o app passa a PEDIR ACESSO A ÁUDIO pra escrever um PNG. Só 'photo' é necessário.
  it('pede só a permissão granular de foto no Android', () => {
    expect(mediaLibrary.granularPermissions).toEqual(['photo']);
  });
});
