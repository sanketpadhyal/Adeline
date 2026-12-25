import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

type BackCallback = () => boolean;

const stack: { id: number; handler: BackCallback }[] = [];
let nextId = 1;
let subscribed = false;

function ensureSubscribed() {
  if (subscribed) return;
  subscribed = true;
  BackHandler.addEventListener('hardwareBackPress', () => {
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      if (stack[i].handler()) return true;
    }
    return false;
  });
}

export function registerBackHandler(handler: BackCallback): () => void {
  ensureSubscribed();
  const id = nextId++;
  stack.push({ id, handler });
  return () => {
    const idx = stack.findIndex(item => item.id === id);
    if (idx !== -1) stack.splice(idx, 1);
  };
}

export function useAppBackHandler(active: boolean, onBack: () => void) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    return registerBackHandler(() => {
      onBackRef.current();
      return true;
    });
  }, [active]);
}
