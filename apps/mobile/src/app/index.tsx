import { Redirect } from 'expo-router';

import { useAuth } from '@/auth/AuthProvider';
import { useAnonReturn } from '@/hooks/useAnonReturn';
import { usePetProfile } from '@/hooks/queries/usePetProfile';

// #227: antes, `/` sempre mandava pro onboarding — não existia "portão" pro usuário que já
// completou o funil e voltou ao app. Agora resolve se ele já tem um pet (usuário autenticado
// com perfil salvo) e cai direto na tab "Hoje"; senão, segue pro onboarding de sempre.
//
// #347: o ramo ANÔNIMO também deixou de ser uma constante. Quem já passou pelo funil e voltou
// sem conta tem cartoon no device (#339) e vai para a casa anônima (`/anon-home`); quem tem job
// em voo vai para `/capture`, onde a retomada calada da #339 mora. Só quem não tem nada vê o
// welcome. A decisão inteira (e o porquê de ela viver num hook e não aqui) está em
// `useAnonReturn`.
export default function Index() {
  const auth = useAuth();
  const profile = usePetProfile();
  // A leitura do device serve dois ramos: o anônimo, e o AUTENTICADO SEM PET (ver abaixo). Quem
  // tem pet nunca paga por ela — o `profile.data` resolve antes.
  const anonymous = !auth.loading && !auth.user;
  const orphaned = !auth.loading && Boolean(auth.user) && !profile.isLoading && !profile.data;
  const anon = useAnonReturn(anonymous || orphaned);

  if (auth.loading) return null;
  if (!auth.user) {
    // Esperar a leitura do device evita o pior dos dois mundos: piscar o welcome e só depois
    // corrigir a rota é justamente o "o app me esqueceu" que a #347 vem apagar.
    if (anon.resolving) return null;
    return <Redirect href={anon.destination} />;
  }
  if (profile.isLoading) return null;
  if (profile.data) return <Redirect href="/daily-digest" />;

  // #347: conta criada NA CASA ANÔNIMA, pet ainda não semeado. Sem este ramo o tutor cai numa
  // ARMADILHA PERMANENTE, e ela não se cura sozinha: ele volta pro welcome, refaz o funil, mas
  // `showSignUpCta` (`app/capture.tsx`) exige `!authUser` — quem já tem sessão nunca reativa o
  // seed, então nunca ganha pet, então cai no welcome de novo em todo cold start, com o cartoon
  // dele sem tela nenhuma (a casa só era alcançável pelo ramo anônimo). O cartoon no disco é a
  // prova de que ele já passou pelo funil; a casa é onde essa prova mora.
  //
  // O `/capture` do `useAnonReturn` NÃO vale aqui: ele existe para a retomada calada do anônimo,
  // e a captura não tem o que fazer com uma sessão que o seed não alcança. Só a casa.
  if (anon.resolving) return null;
  if (anon.destination === '/anon-home') return <Redirect href="/anon-home" />;
  return <Redirect href="/onboarding" />;
}
