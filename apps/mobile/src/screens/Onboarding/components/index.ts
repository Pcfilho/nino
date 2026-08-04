// `NinoMascot` saiu daqui: ele é peça do design system e mora em `@/components/ui/NinoMascot`.
// Não reexportar por este barrel — ele arrasta `OnboardingSteps` → `useOnboarding` →
// `AuthProvider` → `@clerk/expo` real, que foi o que travou o worker do Jest na review #180.
export { NinoIntroStep } from './OnboardingSteps';
export { ProofStep } from './ProofStep';
