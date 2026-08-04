import { CaptureScreen } from '@/screens/Capture';

// Rota do corredor do hook (balde 4 FULL-SCREEN, `navegacao.md` §2). Reexporta a tela DIRETO, sem
// um componente intermediário: `useFocusEffect` da escolha de formato (#508) só chega em quem a
// navegação de fato monta, e o `export default` é o que garante que `CaptureScreen` É esse
// componente — envolvê-la em outro a empurraria um nível para baixo e o efeito voltaria a nunca
// disparar.
export default CaptureScreen;
