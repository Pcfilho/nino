<!-- Título do PR no padrão conventional commits, ex: feat(mobile): confirmação de dose -->

## O quê
<!-- Resumo curto da mudança. -->

## Por quê
<!-- Problema/oportunidade. Link p/ docs se relevante. -->

Closes #

## Escopo
<!-- Marque os apps/pacotes tocados -->
- [ ] `apps/mobile` (Expo)
- [ ] `apps/api` (NestJS)
- [ ] `packages/shared`
- [ ] infra / tooling / docs

## Checklist
- [ ] `pnpm typecheck` passa
- [ ] `pnpm test` passa
- [ ] `pnpm lint` passa
- [ ] Sem segredos no cliente (keys só em `apps/api`, nunca `EXPO_PUBLIC_*`)
- [ ] **Mobile:** estilo via NativeWind (`className` + `cn()`), sem StyleSheet salvo runtime/Reanimated
- [ ] **Mobile:** texto via `t()` (i18next) — chaves em `src/i18n/resources.ts`, nada hardcoded
- [ ] **Mobile:** cores só de tokens (`src/constants/tokens.js`)
- [ ] **Mobile:** `testID` kebab-case em elementos interativos
- [ ] Analytics via `track(event, props)` quando aplicável

## Screenshots / vídeo
<!-- UI mobile: antes/depois (simulador iOS / emulador Android). -->
