import type { PermissionWarmUpKind } from '@/lib/permissionWarmUp';
import type { RatingTag } from '@/components/ui';
import type { ShareCardFormat } from '@/screens/Capture/components/ShareCard';
import { create } from 'zustand';

export type PermissionWarmUpSource = 'capture' | 'medication-calendar' | 'daily-digest';

// #338: as duas telas que disparam o sheet de consent (o CTA da câmera/galeria em `/capture` e
// o CTA da prova em `Onboarding`).
export type ConsentSheetSource = 'capture' | 'onboarding';

/** De quem é o próximo cartoon — mesma união de `AnotherCartoonScreen` (#347). */
export type AnotherCartoonSubject = 'same_pet' | 'other_pet';

interface AnotherCartoonAction {
  subject: AnotherCartoonSubject;
  tags: RatingTag[];
}

/** Os dois templates de card do PetShare (RG de identidade e aniversário) — `PetShareCard`
 * reexporta este tipo em vez de declarar o próprio, mesmo molde de `AnotherCartoonSubject`. */
export type PetShareTemplate = 'identity' | 'birthday';

/** As duas ações do sheet `/share-format` (compartilhar/salvar) — `ShareFormatScreen` reexporta
 * este tipo em vez de declarar o próprio, mesmo molde de `PetShareTemplate`. */
export type ShareIntent = 'share' | 'save';

// #508: mesma conversão do `PetShareChoice` — o sheet `/share-format` virou rota nativa
// `formSheet` e só ele sabe o FORMATO escolhido (stories/feed); a INTENÇÃO (compartilhar/salvar)
// já foi decidida na origem, no toque que abriu a rota, e chega ao sheet como param. O par
// completo volta por aqui porque quem EXECUTA captureRef/Sharing/MediaLibrary é a ORIGEM
// (`SingleReveal` e `AnonHomeScreen` seguram os `ShareCard` pré-renderizados fora da tela) — a
// UIKit descarta uma apresentação (a folha nativa de compartilhar) feita DURANTE o dismiss do
// formSheet que a chamou, então captura e share têm que rodar DEPOIS que o sheet já fechou, e só
// a origem sobrevive a esse fechamento.
export interface ShareChoice {
  format: ShareCardFormat;
  intent: ShareIntent;
}

// A rota `/pet-share-format` (conversão do antigo `SharePickerSheet`, prop `visible`) só escolhe
// o FORMATO (stories/feed) — o template já foi decidido na origem, no toque que abriu a rota. O
// par completo viaja de volta porque quem executa o compartilhamento é a ORIGEM (`PetShareScreen`
// segura os refs dos `PetShareCard`, pré-renderizados fora da tela para os dois templates): sem o
// `template` no marcador, o efeito de foco teria que confiar em estado local sobrevivendo à
// navegação para o sheet e de volta — e essa é exatamente a suposição frágil que a #508 puniu.
export interface PetShareChoice {
  template: PetShareTemplate;
  format: ShareCardFormat;
}

/** O que sobra do sheet "Fazer um cartoon novo" do Perfil (#369) quando ele vira rota: só o
 * motivo — a pergunta "de quem" não existe nesta porta (o `petId` já viaja na navegação). */
interface NewCartoonAction {
  tags: RatingTag[];
}

interface SheetReturnState {
  permissionAction: { kind: PermissionWarmUpKind; source: PermissionWarmUpSource } | null;
  signUpCompleted: boolean;
  // #338: o Consent aceito em si vai para `useConsentStore` (setConsent, dentro da rota
  // `/consent`) — este campo é só o MARCADOR de que a rota fechou e por qual porta, para a tela
  // de origem saber que pode continuar (ou não) a ação que estava pendurada.
  consentResolution: { source: ConsentSheetSource; accepted: boolean } | null;
  // #347: marcador do que o tutor escolheu no sheet "Fazer outro" antes de a rota fechar — a
  // casa anônima consome no próprio foco e decide a navegação (empilhar `/capture`).
  anotherCartoonAction: AnotherCartoonAction | null;
  // Marcador do sheet `/pet-share-format` — a origem consome no próprio foco e faz o
  // captureRef/share com o ref certo (template + formato, ver `PetShareChoice`).
  petShareChoice: PetShareChoice | null;
  // Marcador do sheet `/share-format` (#508) — a origem (`SingleReveal` ou `AnonHomeScreen`)
  // consome no próprio foco e executa captureRef + Sharing/MediaLibrary com o par certo.
  shareChoice: ShareChoice | null;
  // #369: mesmo mecanismo, porta do Perfil — o `/new-cartoon` grava o motivo aqui antes de
  // `router.back()`, e o Perfil consome no próprio foco para empilhar `/capture` com o `petId`
  // que só ele tem.
  newCartoonAction: NewCartoonAction | null;
  completePermissionWarmUp: (action: { kind: PermissionWarmUpKind; source: PermissionWarmUpSource }) => void;
  consumePermissionAction: () => void;
  completeSignUp: () => void;
  consumeSignUpCompletion: () => void;
  resolveConsent: (resolution: { source: ConsentSheetSource; accepted: boolean }) => void;
  consumeConsentResolution: () => void;
  completeAnotherCartoon: (action: AnotherCartoonAction) => void;
  consumeAnotherCartoonAction: () => void;
  completePetShareChoice: (choice: PetShareChoice) => void;
  consumePetShareChoiceAction: () => void;
  completeShareChoice: (choice: ShareChoice) => void;
  consumeShareChoiceAction: () => void;
  completeNewCartoon: (action: NewCartoonAction) => void;
  consumeNewCartoonAction: () => void;
}

// Rotas formSheet não aceitam callbacks. Este estado é efêmero (não persistido) e devolve ao
// fluxo subjacente apenas a ação que o tutor confirmou antes de a rota fechar.
export const useSheetReturnStore = create<SheetReturnState>((set) => ({
  permissionAction: null,
  signUpCompleted: false,
  consentResolution: null,
  anotherCartoonAction: null,
  petShareChoice: null,
  shareChoice: null,
  newCartoonAction: null,
  completePermissionWarmUp: (action) => set({ permissionAction: action }),
  consumePermissionAction: () => set({ permissionAction: null }),
  completeSignUp: () => set({ signUpCompleted: true }),
  consumeSignUpCompletion: () => set({ signUpCompleted: false }),
  resolveConsent: (resolution) => set({ consentResolution: resolution }),
  consumeConsentResolution: () => set({ consentResolution: null }),
  completeAnotherCartoon: (action) => set({ anotherCartoonAction: action }),
  consumeAnotherCartoonAction: () => set({ anotherCartoonAction: null }),
  completePetShareChoice: (choice) => set({ petShareChoice: choice }),
  consumePetShareChoiceAction: () => set({ petShareChoice: null }),
  completeShareChoice: (choice) => set({ shareChoice: choice }),
  consumeShareChoiceAction: () => set({ shareChoice: null }),
  completeNewCartoon: (action) => set({ newCartoonAction: action }),
  consumeNewCartoonAction: () => set({ newCartoonAction: null }),
}));
