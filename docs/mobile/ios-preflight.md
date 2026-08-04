# iOS build preflight (local)

> Desde a issue #213 (pós-incidente #212, cota de GitHub Actions esgotada), o CI remoto roda
> **só lint + unit**. Build/E2E nativo iOS é responsabilidade **local** — de quem abre o PR e
> de quem revisa. Este doc é o checklist pra isso.

## Quando rodar isto

Antes de abrir ou aprovar um PR que toque:

- `apps/mobile/package.json` (deps nativas)
- `apps/mobile/app.json` / `apps/mobile/app.config.js` (config Expo, plugins)
- `apps/mobile/eas.json`
- `pnpm-lock.yaml` (se a mudança envolve pacote nativo do mobile)

Uma dependência nativa quebrada não aparece no `pnpm typecheck`/`pnpm lint` — só se manifesta
num build/launch real. `pod install`/`xcodebuild` sozinhos também não bastam (ver Gotcha 2):
o passo que importa é abrir o app no simulador e ver se ele fica de pé.

## Passo a passo

```bash
pnpm install                    # se o lockfile mudou
pnpm --filter @nino/shared build
pnpm mobile ios                 # expo prebuild (automático) + pod install + build + instala + abre
```

`pnpm mobile ios` já roda com `EXPO_USE_PRECOMPILED_MODULES=false` embutido (ver Gotcha 2) —
não precisa setar nada à mão pro caminho feliz.

**Critério de sucesso:** o app abre no simulador (tela de captura/onboarding ou a tela que a
mudança afeta), sem cair pra Home Screen. Se cair, veja se apareceu um crash report novo:

```bash
find "$HOME/Library/Logs/DiagnosticReports" -iname "Nino-*.ips" -newermt "-5 minutes"
```

Um `.ips` com `namespace: DYLD` é o Gotcha 2 voltando (verifique se o `pod install` rodou
mesmo com a env var — `cat apps/mobile/ios/Podfile.properties.json` não é confiável pra isso,
veja a nota abaixo).

Rebuild do zero (equivalente ao que quebra numa máquina nova ou depois de um `git clean`):

```bash
rm -rf apps/mobile/ios
pnpm mobile ios
```

## Gotcha 1 — deployment target do Clerk (SPM)

**Sintoma:** `pod install` falha:

```
undefined method 'package_product_dependencies' for nil
  .../react-native/scripts/cocoapods/spm.rb:98:in 'block in SPMManager#add_spm_to_target'
```

**Causa:** `@clerk/expo` (ClerkKit via Swift Package Manager) exige iOS 17.0. O Podfile
default é 16.4 — sem o deployment target certo, o pod do Clerk não linka e o post-install hook
do RN crasha tentando anexar os produtos SPM a um target inexistente.

**Já corrigido, nada a fazer** — `apps/mobile/app.json` fixa isso via `expo-build-properties`:

```json
["expo-build-properties", { "ios": { "deploymentTarget": "17.0" } }]
```

Só relevante se alguém remover/reduzir esse `deploymentTarget` no futuro (ex.: #179, achado
originalmente porque derrubou um build do EAS pelo mesmo motivo).

## Gotcha 2 — ABI mismatch ExpoCamera/ExpoModulesCore (módulos pré-compilados)

**Sintoma:** `pod install` e o build (`xcodebuild`) completam **com sucesso**, o app instala,
mas crasha 100% das vezes no launch:

```
Termination: DYLD, Symbol missing
Symbol not found: _$s15ExpoModulesCore6RecordPAAE4from10dictionary10appContextxSDySSypG_AA03AppH0CtKFZ
Referenced from: .../Nino.app/Frameworks/ExpoCamera.framework/ExpoCamera
Expected in:     .../Nino.app/Frameworks/ExpoModulesCore.framework/ExpoModulesCore
```

**Causa:** o Podfile deste projeto baixa `ExpoModulesCore.xcframework`/`ExpoCamera.xcframework`
pré-compilados por padrão (`EXPO_USE_PRECOMPILED_MODULES`). Nesta combinação de versões
(`expo-camera@56.0.8`/`expo-modules-core@56.0.15`), os dois binários publicados não são
ABI-compatíveis entre si — nenhum sinal disso aparece no build, só em runtime.

**Já corrigido** — `pnpm mobile ios` roda com `EXPO_USE_PRECOMPILED_MODULES=false` (força
`pod install` a compilar `ExpoModulesCore`/`ExpoCamera`/etc a partir do source local, mesma
árvore, sem mismatch possível). Se você rodar `pod install` direto (não via `pnpm mobile ios`),
setar a env var manualmente:

```bash
EXPO_USE_PRECOMPILED_MODULES=false pod install
```

**Nota:** `apps/mobile/ios/Podfile.properties.json` (gerado, gitignored) **não é uma fonte
confiável** pra saber se o modo source está ativo — o campo `EXPO_USE_PRECOMPILED_MODULES`
nele pode ficar `"true"` mesmo com a env var setada corretamente (comportamento observado, não
totalmente explicado). Pra confirmar de verdade, olhe o log de build: módulos Expo compilando
(`Compiling expo-modules-core Pods/ExpoModulesCore » ...`) = modo source ativo. Baixando
xcframework pronto sem nenhuma linha de compilação = modo pré-compilado (volta o bug).

**Efeito colateral:** compilar do source é mais lento que baixar binário pronto — é o trade-off
aceito pra não reintroduzir o crash. Foi essa lentidão (sem cache) que motivou o timeout do job
de CI que existiu brevemente (#181/#210) e ajudou a estourar a cota do incidente #212 — dado
relevante se alguém tentar automatizar isto de novo no futuro.

## Referências

- #188 — Gotcha 2, causa raiz completa
- #179 — Gotcha 1, causa raiz completa
- #181 / #210 — tentativa de automatizar isto via CI (fechada sem merge, ver #213)
- #212 / #213 — incidente de cota e a decisão de mover build/E2E nativo pra local
