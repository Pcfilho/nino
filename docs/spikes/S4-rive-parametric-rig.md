# S4 — Rig paramétrico Rive

> ⏸ **ADIADO (ADR 0001, 2026-06-27):** V1 usa cartoon estático + Set de Expressões; rig Rive é
> norte futuro. Este spike sai do M0 — mantido como referência pra quando o norte reabrir.

**Objetivo:** provar o caminho 🟢 "alta viabilidade": **1 rig de gato** com cor da pelagem, cor dos
olhos e padrão **data-bound** + **state machine** (idle/feliz/dormindo/lembrete/comemorar) rodando
num **dev build** Expo. Princípio anti-monstro: **rig autoral fixo + reskin por parâmetros** (a IA
pinta a fantasia; esqueleto e animação são autorais).

**Status:** ✅ contrato arte↔código pronto e testado (`src/lib/mascot/rig-contract.ts`).
🟡 falta o arquivo `.riv` + dev build.

## Contrato arte↔código (o .riv DEVE expor estes inputs)
De `rig-contract.ts` — o `.riv` precisa expor, com **estes nomes**:
- **Inputs de data-binding:** `furColor` (cor), `eyeColor` (cor), `pattern` (enum:
  `solid|tabby|bicolor|tricolor|spotted`).
- **State machine** "Nino" com estados: `idle | happy | sleeping | remind | celebrate`.
- **Arquétipos** (1 .riv por tipo de corpo): `cat-nenis`, `cat-timtim`, `dog-bubu`. Começar pelo
  **cat-nenis**.

O app converte o `petSchema` (visão→schema, S3) nesses inputs via `mapPetSchemaToRig()` — esse é o
caminho **S4 → M4** (rig do pet a partir do schema).

## O que você precisa fornecer
- Conta no **editor Rive** e o `.riv` do `cat-nenis` autorado conforme o contrato acima (use as
  fotos do **Nenis** como referência de cor/padrão).
- Um **dev build** do Expo (rive-react-native não roda em Expo Go).

## Como rodar (dev build)
```bash
npx expo install rive-react-native     # runtime grátis (sem royalty)
# adicionar o config plugin do Rive no app.json e gerar dev build:
npx expo prebuild && npx expo run:ios   # ou run:android
```
Coloque o `.riv` em `assets/rive/nino.riv`. Tela de spike (ajuste a API à versão instalada —
data binding / setInputState):

```tsx
// src/app/(spikes)/rig.tsx  (criar quando houver dev build + .riv)
import { useRef } from 'react';
import { View } from 'react-native';
import Rive, { RiveRef } from 'rive-react-native';
import { Button } from '@/components/ui';
import { mapPetSchemaToRig, RIG_STATES } from '@/lib/mascot/rig-contract';

// schema de exemplo (no app vem de extractPetSchema)
const rig = mapPetSchemaToRig({ species:'cat', breedGuess:'SRD', baseColor:'#E8A14B',
  pattern:'tabby', markings:[], eyeColor:'#4CAF50', earType:'ereta', traits:[] });

export default function RigSpike() {
  const ref = useRef<RiveRef>(null);
  return (
    <View className="flex-1 items-center justify-center gap-3">
      <Rive ref={ref} resourceName="nino" stateMachineName="Nino" style={{ width: 280, height: 280 }} />
      {RIG_STATES.map((s) => (
        <Button key={s} testID={`rig-state-${s}`} title={s}
          onPress={() => ref.current?.fireState('Nino', s) /* ou setInputState p/ enum/cor */ } />
      ))}
    </View>
  );
}
```

## Critério de aceite
- [ ] `cat-nenis.riv` carrega num dev build e anima (state machine roda);
- [ ] `furColor`/`eyeColor`/`pattern` mudam o visual em runtime (data binding);
- [ ] os 5 estados disparam (idle/happy/sleeping/remind/celebrate);
- [ ] trocar cor/padrão **não quebra** a animação (ortogonais).

## Decide
Prova o caminho paramétrico 🟢 e destrava **M4** (rig do pet a partir do schema) e **M24** (Nino
evolui com o cuidado → dirige os estados). É pré-requisito do **S1** (image-skin).
