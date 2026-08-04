// Barril do design system. Uma exceção deliberada: `NinoMascot` NÃO entra aqui — importá-lo pelo
// barril arrasta a árvore inteira e produz um deadlock Clerk/Jest. A cerca
// `scripts/check-nino-mascot-imports.js` cobra isso mecanicamente; ver o topo de `NinoMascot.tsx`.

// --- Shells de tela (docs/design/padroes-de-tela.md §3) ---
export { Screen, type ScreenProps, type ScreenVariant } from './Screen';
export { SheetScreen, type SheetScreenProps } from './SheetScreen';
export { FormScreen, type FormScreenProps } from './FormScreen';

// --- Tipografia (§4) ---
export { Text, type NinoTextProps, type TextRole } from './Text';
export { SectionHeader, type SectionHeaderProps } from './SectionHeader';

// --- Ação (§5) ---
export { Button, type ButtonProps } from './Button';
export { type ButtonVariant, type ButtonSize } from './button-classes';

// --- Entrada (§6) ---
export {
  TextField,
  TextFieldInput,
  FIELD_SURFACE,
  TEXT_FIELD_INPUT,
  type TextFieldProps,
  type TextFieldInputProps,
} from './TextField';
export { DateField, type DateFieldProps } from './DateField';
export { TimeField, type TimeFieldProps } from './TimeField';
export { FieldError, type FieldErrorProps } from './FieldError';

// --- Exibição (§7) ---
export { Card } from './Card';
export { ListItem, type ListItemProps } from './ListItem';
export { StatusChip, type StatusChipProps, type StatusChipStatus } from './StatusChip';
export { Chip, type ChipProps } from './Chip';
export { TraitChip, type TraitChipProps } from './TraitChip';
export { ChoiceList, type ChoiceListProps, type ChoiceOption } from './ChoiceList';
export { Banner, type BannerProps, type BannerTone } from './Banner';
export { Loading, type LoadingProps } from './Loading';
export { Skeleton, type SkeletonProps } from './Skeleton';
export { Avatar, type AvatarProps } from './Avatar';
export { EmptyState, type EmptyStateProps } from './EmptyState';
export { FloatingSurface, type FloatingSurfaceProps } from './FloatingSurface';
export { SFSymbol, type SFSymbolProps, type SFSymbolName } from './SFSymbol';

// --- Mascote com fala (§ nino-guide.md) ---
export { NinoGuide, NINO_GUIDE_STAGE_MASCOT_SIZE, type NinoGuideProps } from './NinoGuide';

// --- Efeitos ---
export { Confetti, type ConfettiProps } from './Confetti';
export { Sparkles, type SparklesProps } from './Sparkles';

// --- Sheets e conteúdo de funil ---
export { BottomSheet, type BottomSheetProps } from './BottomSheet';
export { PermissionWarmUpSheet, type PermissionWarmUpSheetProps } from './PermissionWarmUpSheet';
export {
  CartoonReasonStep,
  type CartoonReasonStepProps,
  type RatingTag,
} from './CartoonReasonStep';
