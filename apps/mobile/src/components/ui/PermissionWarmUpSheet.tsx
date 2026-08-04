import { Button } from './Button';
import { NinoGuide } from './NinoGuide';
import { SheetScreen } from './SheetScreen';
import { Text } from './Text';

export interface PermissionWarmUpSheetProps {
  title: string;
  body: string;
  continueLabel: string;
  postponeLabel: string;
  testID: string;
  onContinue: () => void;
  onPostpone: () => void;
}

// Conteúdo do warm-up apresentado pela rota nativa formSheet (#164). A rota traduz o fechamento
// por gesto em adiamento; este componente preserva o conteúdo, os eventos e os testIDs.
//
// O par com o `_layout` é o que fecha o #574 aqui: as OPÇÕES são `fitToContents` (regra de altura,
// `navegacao.md` §4.2.1 — sem rolagem e sem teclado, a altura é o conteúdo) e o CONTEÚDO é o
// `SheetScreen`, que soma o inset de baixo ao respiro do rodapé. O `pb-8` fixo que existia aqui
// media até a BORDA do sheet e deixava os botões sob o home indicator; o inset de topo que o
// acompanhava era do tempo em que esta rota nascia como card de tela cheia (a `presentation`
// morava no render), e num formSheet de verdade o topo é do sheet nativo.
export function PermissionWarmUpSheet({
  title,
  body,
  continueLabel,
  postponeLabel,
  testID,
  onContinue,
  onPostpone,
}: PermissionWarmUpSheetProps) {
  return (
    <SheetScreen
      testID={testID}
      footer={
        <>
          <Button testID={`${testID}-continue`} title={continueLabel} onPress={onContinue} />
          <Button testID={`${testID}-postpone`} variant="ghost" title={postponeLabel} onPress={onPostpone} />
        </>
      }
    >
      <Text role="heading" className="text-center">
        {title}
      </Text>
      {/* #314: `body` já é primeira pessoa do Nino ("Preciso da câmera pra…"), e o censo do canon
          chama esta tela de "o caso mais puro da lei do anfitrião"
          (docs/design/components/nino-guide.md:280) — então a fala vai pro balão.
          `inline` (88pt) E NÃO `stage` (160pt), pela régua do canon: "o tamanho do mascote é
          inversamente proporcional à decisão que a tela pede" (addendum-mascote-guia.md:97) —
          aceitar/adiar uma permissão é a faixa de DECISÃO (20-24% da largura = 78-94pt), não a de
          beat. Com `fitToContents` o sheet passou a caber no conteúdo em vez do contrário, então
          `stage` não corta mais os botões; continua sendo escolha de papel, não de orçamento. */}
      <NinoGuide
        variant="inline"
        expression="happy"
        message={body}
        testID={`${testID}-nino-guide`}
      />
    </SheetScreen>
  );
}
