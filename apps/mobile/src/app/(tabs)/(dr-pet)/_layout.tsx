import { Stack } from 'expo-router';

// Stack próprio (#227) só pra dar ancestralidade — Native Tabs não renderiza header nenhum sozinho.
//
// `headerShown: false` para a raiz "dr-pet", e isso é a MESMA exceção do `/daily-digest`
// (`docs/design/navegacao.md` §4.3): a tela já desenha o próprio cabeçalho, e este aqui não é
// substituível pelo nativo — a spec-07 pede avatar de 46pt (cutout do cartoon sobre disco radial),
// subtítulo "o {nome} de jaleco 🩺" e ponto de status online, e um `headerLargeTitle` renderiza
// texto, não isso.
//
// **Medido no device (gate de 2026-07-29), porque a primeira versão ligou o nativo e quebrou duas
// coisas de uma vez:** o título nativo caía em y=73 e o cabeçalho próprio em y=74, dois "Dr. Bidu"
// empilhados; e o disclaimer CFMV, que é o item sticky 0 do scroll (#195), foi empurrado para y=10,
// atrás da status bar — some da tela um texto REGULATÓRIO que a spec-07 exige sempre visível.
//
// A regra derivada 3 continua honrada: quem decide `headerShown` é o `_layout`, e o valor é `false`.
// Pagar o débito da cerca nunca significou ligar o header — significou tirar a decisão de dentro da
// tela.
export default function DrPetLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
