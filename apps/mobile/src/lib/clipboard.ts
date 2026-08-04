export async function copyText(text: string): Promise<void> {
  // Lazy-load the native module so importing this helper remains safe in non-native contexts.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
  await Clipboard.setStringAsync(text);
}
