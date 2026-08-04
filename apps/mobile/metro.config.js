const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const path = require('path');
const buildModules = require('./config/build-modules');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Monorepo: observar a raiz e resolver node_modules nos dois níveis (linker hoisted).
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// @nino/shared resolve via `main` (dist, buildado) — resolução clássica do Metro.
// NÃO habilitar unstable_enablePackageExports: quebra a resolução de expo-router e outros
// pacotes RN (exports maps → browser/source variants errados → runtime crash).
config.resolver.sourceExts.push(...buildModules.metro.sourceExts);

module.exports = withNativeWind(config, { input: './src/global.css' });
