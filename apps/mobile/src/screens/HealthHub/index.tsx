import { router } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Screen, SFSymbol, Skeleton, StatusChip, Text, type SFSymbolName } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { useDiets } from '@/hooks/queries/useDiets';
import { useImmunizations } from '@/hooks/queries/useImmunizations';
import { useMedicalRecords } from '@/hooks/queries/useMedicalRecords';
import { useMedicationAgenda, useMedications } from '@/hooks/queries/useMedications';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { useWeights } from '@/hooks/queries/useWeights';
import { trackWithSession } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { medicationReminderCopy } from '@/lib/medications/reminderCopy';
import { useSettingsStore } from '@/stores/useSettingsStore';

import {
  dietsStatus,
  medicalHistoryStatus,
  medicationsStatus,
  vaccinationsStatus,
  weightsStatus,
  type SectionStatus,
} from './sectionStatus';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/** `'loading'` = shimmer de 1 linha; `null` = sem status (erro de fetch), card segue navegável. */
type SectionSlot = SectionStatus | 'loading' | null;

/**
 * spec-12 §5: título e tile entram na hora, e só o STATUS espera. Um hub que fica em branco
 * enquanto carrega é pior que um que se preenche, então nada aqui devolve "carregando" para a
 * tela inteira — a espera é por seção. Erro de fetch OMITE o status em vez de mostrar mensagem:
 * o card do hub existe para navegar, e navegar continua funcionando sem o dado.
 */
function statusSlot(
  queries: { data?: unknown; error?: unknown }[],
  petMissing: boolean,
  derive: () => SectionStatus
): SectionSlot {
  if (queries.some((query) => query.error)) return null;
  if (queries.some((query) => query.data === undefined)) return petMissing ? null : 'loading';
  return derive();
}

// Aba "Saúde" (#227) — hub que reúne vacina/medicação/peso/dieta/histórico médico, que antes
// viviam espalhados na pilha de botões do Perfil (achado da Lupa no #223: hierarquia de botão
// quebrada). Perfil agora foca em identidade; esta tela foca em cuidado.
//
// spec-12: deixou de ser MENU e virou DASHBOARD. Antes eram cinco `Card` cujo conteúdo inteiro era
// um `Button variant="secondary"` — contêiner duplo, zero informação, e o tutor tinha que entrar
// em cinco telas para saber se estava tudo em dia. Agora cada seção é um card achatado (tile +
// título + linha de status semântica + chevron) e a pergunta "está tudo em dia?" se responde sem
// nenhuma navegação. A derivação de cada status mora em `sectionStatus.ts`.
export function HealthHubScreen() {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const profile = usePetProfile();
  const petId = profile.data?.id ?? '';
  const petName = profile.data?.name ?? t('common.petFallbackName');
  const date = useMemo(() => today(), []);

  const immunizations = useImmunizations(petId);
  // A copy de lembrete viaja daqui pelo motivo documentado em `lib/medications/reminderCopy.ts`:
  // hub e agenda dividem a MESMA `queryKey` de medicações, então qualquer um dos dois pode ser
  // quem dispara o fetch. A ponta que passasse `undefined` deixaria os lembretes sem reagendar
  // até o próximo fetch de verdade, e sem sintoma nenhum na tela.
  const medications = useMedications(petId, medicationReminderCopy(t, petVoiceEnabled));
  const agenda = useMedicationAgenda(petId, date);
  const weights = useWeights(petId);
  const diets = useDiets(petId);
  const records = useMedicalRecords(petId);

  const trackedRef = useRef(false);
  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    trackWithSession('health_hub_viewed');
  }, []);

  // Sem pet resolvido, as queries nascem desabilitadas e nunca sairiam do `data === undefined` —
  // shimmer eterno. Aqui isso vira "sem status", que é o mesmo tratamento do erro de fetch.
  const petMissing = !profile.isLoading && !petId;

  return (
    <Screen variant="list" testID="health-hub-screen" scrollTestID="health-hub-scroll">
      {/* #377: header saiu daqui — agora é declarado em `(tabs)/(health)/_layout.tsx` (regra
          derivada 3, docs/design/navegacao.md §2.1: headerShown é do _layout, nunca da tela).
          spec-12 §4: a subtitle também saiu — com status em cada linha, o hub não precisa mais se
          explicar, porque a explicação virou informação. */}
      <HubCard
        testID="health-hub-vaccinations"
        title={t('petProfile.vaccinations')}
        symbol="syringe.fill"
        tile="bg-mint-soft"
        iconColor={colors.confirm}
        slot={statusSlot([immunizations], petMissing, () =>
          vaccinationsStatus(t, immunizations.data ?? [])
        )}
        onPress={() => router.push({ pathname: '/vaccinations', params: { petId } })}
      />
      {/* DESVIO DECLARADO da tabela §2: ela pede `peach-soft` (#FBEADF) para os dois tiles de
          ROTINA, e esse token nunca chegou a `tokens.js` — ele é uma PROPOSTA da spec-02 §7 que
          não desceu junto com a spec. `peach-highlight` é o pêssego-superfície que existe hoje;
          `accent`/`brand-peach` é a identidade saturada, forte demais para tile de 46pt ao lado
          de `mint-soft` e `muted`. A família (rotina = pêssego) fica de pé; o hex exato volta
          para a Design Director junto com a decisão de adicionar o token. */}
      <HubCard
        testID="health-hub-medications"
        title={t('petProfile.medications')}
        symbol="pills.fill"
        tile="bg-peach-highlight"
        iconColor={colors.primary}
        slot={statusSlot([medications, agenda], petMissing, () =>
          medicationsStatus(t, { medications: medications.data ?? [], doses: agenda.data ?? [] })
        )}
        onPress={() => router.push({ pathname: '/medications', params: { petId } })}
      />
      <HubCard
        testID="health-hub-weights"
        title={t('petProfile.weights')}
        symbol="scalemass.fill"
        tile="bg-mint-glow-end"
        iconColor={colors['sage-ink']}
        slot={statusSlot([weights], petMissing, () => weightsStatus(t, weights.data ?? []))}
        onPress={() => router.push({ pathname: '/weights', params: { petId } })}
      />
      <HubCard
        testID="health-hub-diets"
        title={t('petProfile.diets')}
        symbol="fork.knife"
        tile="bg-peach-highlight"
        iconColor={colors.primary}
        slot={statusSlot([diets], petMissing, () => dietsStatus(t, diets.data ?? [], petName))}
        onPress={() => router.push({ pathname: '/diets', params: { petId } })}
      />
      <HubCard
        testID="health-hub-medical-history"
        title={t('petProfile.medicalHistory')}
        symbol="folder.fill"
        tile="bg-muted"
        iconColor={colors['ink-soft']}
        slot={statusSlot([records], petMissing, () => medicalHistoryStatus(t, records.data ?? []))}
        onPress={() => router.push({ pathname: '/medical-history', params: { petId } })}
      />
    </Screen>
  );
}

interface HubCardProps {
  testID: string;
  title: string;
  symbol: SFSymbolName;
  /** Classe de fundo do tile — tabela NORMATIVA da spec-12 §2. */
  tile: string;
  iconColor: string;
  slot: SectionSlot;
  onPress: () => void;
}

/**
 * O card de seção da spec-12 §2: o card É o botão, um alvo por seção, sem pílula interna.
 *
 * As cores dos tiles marcam FAMÍLIAS (preventivo = menta, rotina = pêssego, arquivo = neutro),
 * não cinco seções decoradas — trocar uma quebra a leitura das outras.
 */
function HubCard({ testID, title, symbol, tile, iconColor, slot, onPress }: HubCardProps) {
  const status = slot === 'loading' ? null : slot;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      // A11y da §6: um alvo por card, com rótulo composto ("Carteira de vacinação, 4 vacinas, em
      // dia"). O ponto semântico do chip já é decorativo dentro do próprio `StatusChip`.
      accessibilityLabel={status ? `${title}, ${status.label}` : title}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4"
      // `borderCurve` não tem equivalente em className (mesmo motivo do `Card`).
      style={{ borderCurve: 'continuous' }}
    >
      <View className={cn('h-[46px] w-[46px] items-center justify-center rounded-[14px]', tile)}>
        <SFSymbol name={symbol} size={22} color={iconColor} />
      </View>
      <View className="flex-1 gap-2">
        <Text role="heading">{title}</Text>
        {slot === 'loading' ? (
          <Skeleton testID={`${testID}-status-loading`} className="h-[14px] w-[140px] rounded-full" />
        ) : status ? (
          <StatusChip testID={`${testID}-status`} status={status.status} label={status.label} />
        ) : null}
      </View>
      <SFSymbol name="chevron.right" size={15} color={colors['ink-mute']} />
    </Pressable>
  );
}
