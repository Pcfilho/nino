import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// Mesmo padrão do useFloatingSurfaceMode (FloatingSurface.tsx) pra Reduce Transparency —
// aqui pro Reduce Motion, usado por qualquer animação de celebração (confete, sparkles, pop-in).
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
