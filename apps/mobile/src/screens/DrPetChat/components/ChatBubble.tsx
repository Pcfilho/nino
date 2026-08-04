import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { ChatMessage } from '@nino/shared';

import { Text } from '@/components/ui';
import { colors, radius } from '@/constants/tokens';

export interface ChatBubbleProps {
  message: ChatMessage;
}

// ~135deg do protótipo (aconchego-morno-v2-final.html:934) traduzido pra start/end fracionário.
const USER_GRADIENT_START = { x: 0, y: 0 };
const USER_GRADIENT_END = { x: 1, y: 1 };

const RADIUS_LARGE = parseInt(radius.xl, 10);
const RADIUS_SMALL = 7; // "cantinho" do protótipo (aconchego-morno-v2-final.html:933-934) — não é
// valor de escala, é constante de design apontando pro lado de quem enviou.

// Raio assimétrico + `borderCurve` sempre juntos no mesmo objeto de `style` (mesma regra do
// FloatingSurface.tsx — misturar com `rounded-*` do Tailwind dessincronizaria o valor nativo).
// Cantinho aponta pro lado de quem enviou: bottom-left no assistente (self-start), bottom-right
// no usuário (self-end). Nunca vira GlassView (bolha é conteúdo, sempre opaca — a regressão de
// cantos individuais #40778 é só em GlassView).
const ASSISTANT_BUBBLE_STYLE = {
  borderTopLeftRadius: RADIUS_LARGE,
  borderTopRightRadius: RADIUS_LARGE,
  borderBottomRightRadius: RADIUS_LARGE,
  borderBottomLeftRadius: RADIUS_SMALL,
  borderCurve: 'continuous' as const,
  overflow: 'hidden' as const,
};
const USER_BUBBLE_STYLE = {
  borderTopLeftRadius: RADIUS_LARGE,
  borderTopRightRadius: RADIUS_LARGE,
  borderBottomLeftRadius: RADIUS_LARGE,
  borderBottomRightRadius: RADIUS_SMALL,
  borderCurve: 'continuous' as const,
  overflow: 'hidden' as const,
};
// px-4 py-3 em px (escala Tailwind padrão 4=16px/3=12px) — ver comentário no branch `isUser`
// sobre por que isso não pode ser `className` no LinearGradient.
const BUBBLE_PADDING = { paddingHorizontal: 16, paddingVertical: 12 };

// Bolha de mensagem (#203) — falha do assistente vira copy gentil e recuperável, nunca uma
// mensagem vazia ou um erro cru (`content` fica '' quando `status === 'failed'`, ver
// chat.service.ts). Raio assimétrico + gradiente do usuário (#229, protótipo aconchego-morno-v2).
export function ChatBubble({ message }: ChatBubbleProps) {
  const { t } = useTranslation();
  const isUser = message.role === 'user';
  const failed = message.status === 'failed';

  const bubbleContent = failed ? (
    <Text className="text-sm text-destructive">{t('drPet.failed')}</Text>
  ) : (
    <Text className={isUser ? 'text-primary-foreground' : 'text-foreground'}>{message.content}</Text>
  );

  // Nenhuma das duas bolhas carrega margem própria: o respiro entre elas é o `gap-3` do container
  // da conversa (`padroes-de-tela.md` §2, gap de ITEM de lista). Com os dois, o espaço dobrava.
  if (isUser) {
    // LinearGradient é componente nativo de terceiro sem `cssInterop` registrado neste repo
    // (mesmo gotcha do FloatingSurface.tsx) — `className` nele seria um no-op silencioso, por
    // isso o padding vai em `style` enquanto o View pai carrega o raio+borderCurve.
    return (
      <View className="max-w-[80%] self-end" style={USER_BUBBLE_STYLE}>
        <LinearGradient
          colors={[colors['primary-gradient-start'], colors.primary]}
          start={USER_GRADIENT_START}
          end={USER_GRADIENT_END}
          style={BUBBLE_PADDING}
          testID={`dr-pet-message-${message.id}`}
        >
          {bubbleContent}
        </LinearGradient>
      </View>
    );
  }

  return (
    <View
      className="max-w-[80%] self-start border border-sage/40 bg-card px-4 py-3"
      style={ASSISTANT_BUBBLE_STYLE}
      testID={`dr-pet-message-${message.id}`}
    >
      {bubbleContent}
    </View>
  );
}
