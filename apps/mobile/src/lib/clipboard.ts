export async function copyText(text: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
  await Clipboard.setStringAsync(text);
}
