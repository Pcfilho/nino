import type { PetProfile, Species } from '@nino/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Avatar, Text } from '@/components/ui';
import { colors, radius } from '@/constants/tokens';
import { approximateAgeFromBirthdate } from '@/lib/pets/birthdate';

const CARD_RADIUS = parseInt(radius.card, 10);
const HEADER_HEIGHT = 104;
const AVATAR_SIZE = 96;
const AVATAR_BORDER = 4;
const HEADER_GRADIENT_START = { x: 0, y: 0.2 };
const HEADER_GRADIENT_END = { x: 1, y: 0.8 };

const SPECIES_EMOJI: Record<Species, string> = { dog: '🐶', cat: '🐱' };

interface PetIdentityCardProps {
  pet: PetProfile;
  latestWeightKg: number | null;
}

export function PetIdentityCard({ pet, latestWeightKg }: PetIdentityCardProps) {
  const { t } = useTranslation();
  const age = pet.birthdate ? approximateAgeFromBirthdate(pet.birthdate) : null;

  return (
    <View
      className="bg-card"
      style={{ borderRadius: CARD_RADIUS, borderCurve: 'continuous', overflow: 'hidden' }}
      testID="pet-identity-card"
    >
      <View style={{ height: HEADER_HEIGHT }} testID="pet-identity-header">
        <LinearGradient
          colors={[colors['peach-glow-start'], colors['peach-glow-end']]}
          start={HEADER_GRADIENT_START}
          end={HEADER_GRADIENT_END}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={{
            position: 'absolute',
            top: -30,
            right: -20,
            width: 120,
            height: 120,
            borderRadius: 60,
            backgroundColor: `${colors.card}29`,
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: -40,
            left: -10,
            width: 90,
            height: 90,
            borderRadius: 45,
            backgroundColor: `${colors.card}1F`,
          }}
        />
        <Text className="absolute left-5 top-3.5 text-xs font-bold uppercase tracking-widest text-foreground">
          {t('petProfile.idCardLabel')}
        </Text>
      </View>

      <View
        style={{ marginTop: -(AVATAR_SIZE / 2 + AVATAR_BORDER) }}
        className="items-center"
        testID="pet-identity-avatar"
      >
        <View
          accessible
          accessibilityLabel={t('petProfile.imageLabel', { name: pet.name })}
          style={{
            borderRadius: AVATAR_SIZE / 2 + AVATAR_BORDER,
            borderWidth: AVATAR_BORDER,
            borderColor: colors.card,
            overflow: 'hidden',
          }}
        >
          <Avatar
            testID="pet-identity-portrait"
            uri={pet.avatarUri ?? pet.photoUri}
            size={AVATAR_SIZE}
          />
        </View>
      </View>

      <View className="items-center px-6 pb-1 pt-3">
        <Text className="text-2xl font-bold">{pet.name}</Text>
        <View className="mt-2 flex-row items-center gap-1.5 rounded-pill bg-mint-soft px-3 py-1.5">
          <Text className="text-xs font-bold text-foreground">
            {SPECIES_EMOJI[pet.species]} {t(`petProfile.species.${pet.species}`)}
            {pet.breed ? ` · ${pet.breed}` : ''}
          </Text>
        </View>
      </View>

      <View className="flex-row px-6 py-4">
        <Stat
          testID="pet-profile-stat-age"
          label={t('petProfile.stats.age')}
          value={age === null ? t('common.unknownValue') : t('petProfile.stats.ageValue', { count: age })}
        />
        <View className="w-px bg-border" />
        <Stat
          testID="pet-profile-stat-weight"
          label={t('petProfile.stats.weight')}
          value={
            latestWeightKg === null
              ? t('common.unknownValue')
              : t('petProfile.stats.weightValue', { weight: latestWeightKg })
          }
        />
        <View className="w-px bg-border" />
        <Stat
          testID="pet-profile-stat-size"
          label={t('petProfile.stats.size')}
          value={pet.sizeCategory ? t(`petProfile.size.${pet.sizeCategory}`) : t('common.unknownValue')}
        />
      </View>

      {pet.birthdateIsEstimated ? (
        <Text className="pb-2 text-center text-xs text-muted-foreground">{t('petProfile.estimated')}</Text>
      ) : null}

      <Text className="pb-3.5 text-center font-mono text-xs text-ink-mute" testID="pet-identity-seal">
        ✦ {t('petProfile.identitySeal')} ✦
      </Text>
    </View>
  );
}

function Stat({ testID, label, value }: { testID: string; label: string; value: string }) {
  return (
    <View className="flex-1 items-center" testID={testID}>
      <Text className="text-base font-bold">{value}</Text>
      <Text className="mt-0.5 text-xs text-muted-foreground">{label}</Text>
    </View>
  );
}
