import type { NinoPose } from '@nino/shared';
import { Image } from 'expo-image';
import { View } from 'react-native';

// Caminho DIRETO, nunca o barrel `@/components/ui`: pelo barrel o mascote arrasta
// `AuthProvider` → `@clerk/expo` real, que abre um MessagePort que nunca fecha e trava o worker
// do Jest (review #180). A cerca é `scripts/check-nino-mascot-imports.js`, e este arquivo entra
// lá em PERMITIDO_PELO_CANON pelo mesmo motivo que o `PetIdentityCard` e o header do Dr. Pet:
// §6 do canon, "legítimo — identidade, não anfitrião". Avatar não tem fala, então não é NinoGuide.
import { NinoMascot } from './NinoMascot';

/** 48pt — o avatar de identidade que specs 07/11/12 já usam (header do Dr. Pet, tile de cuidado). */
const DEFAULT_SIZE = 48;

export interface AvatarProps {
  testID?: string;
  /** Retrato do pet (cutout do Companheiro). Ausente/nulo cai no mascote de marca. */
  uri?: string | null;
  /** @default 48 */
  size?: number;
  /** @default 'resting' */
  fallbackPose?: NinoPose;
}

/**
 * Retrato circular do pet (`padroes-de-tela.md` §7) — substitui os `<Image>` crus dimensionados
 * caso a caso.
 *
 * O fallback é o Arquétipo (mascote de marca) e não uma silhueta cinza: é a mesma escolha que o
 * `EmptyState` já faz quando não há `portraitUrl`, e a doutrina "nunca vazio" (spec-03) vale
 * igual num slot de 48pt.
 */
export function Avatar({ testID, uri, size = DEFAULT_SIZE, fallbackPose = 'resting' }: AvatarProps) {
  return (
    <View
      testID={testID}
      className="items-center justify-center overflow-hidden rounded-full bg-muted"
      style={{ width: size, height: size }}
    >
      {uri ? (
        <Image
          testID={testID ? `${testID}-image` : undefined}
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="cover"
        />
      ) : (
        <NinoMascot
          testID={testID ? `${testID}-fallback` : undefined}
          size={size}
          pose={fallbackPose}
        />
      )}
    </View>
  );
}
