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
      <NinoGuide
        variant="inline"
        expression="happy"
        message={body}
        testID={`${testID}-nino-guide`}
      />
    </SheetScreen>
  );
}
