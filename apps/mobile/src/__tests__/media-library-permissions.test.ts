import { IOSConfig } from 'expo/config-plugins';

const plugins = require('../../app.json').expo.plugins as (string | [string, Record<string, any>])[];

function pluginConfig(name: string): Record<string, any> {
  const entry = plugins.find((p) => (Array.isArray(p) ? p[0] : p) === name);
  if (!entry) throw new Error(`plugin ausente em app.json: ${name}`);
  return Array.isArray(entry) ? (entry[1] ?? {}) : {};
}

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

  it('pede só a permissão granular de foto no Android', () => {
    expect(mediaLibrary.granularPermissions).toEqual(['photo']);
  });
});
