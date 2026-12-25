import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type ToastListener = (message: string) => void;

const listeners = new Set<ToastListener>();

export function showTopToast(message: string) {
  const text = message.trim();
  if (!text) return;
  for (const listener of listeners) listener(text);
}

export default function TopToastHost() {
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<string | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    Animated.timing(anim, {
      toValue: 0,
      duration: 180,
      easing: Easing.bezier(0.4, 0, 1, 1),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMessage(null);
    });
  };

  useEffect(() => {
    const onMessage: ToastListener = text => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setMessage(text);
      anim.stopAnimation();
      Animated.timing(anim, {
        toValue: 1,
        duration: 240,
        easing: Easing.bezier(0.05, 0.7, 0.1, 1),
        useNativeDriver: true,
      }).start();
      hideTimerRef.current = setTimeout(() => {
        hideTimerRef.current = null;
        Animated.timing(anim, {
          toValue: 0,
          duration: 200,
          easing: Easing.bezier(0.4, 0, 1, 1),
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished) setMessage(null);
        });
      }, 3600);
    };
    listeners.add(onMessage);
    return () => {
      listeners.delete(onMessage);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [anim]);

  if (!message) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          top: insets.top + 10,
          opacity: anim,
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [-28, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable onPress={dismiss} style={styles.card}>
        <Text style={styles.text} numberOfLines={3}>
          {message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 22,
    right: 22,
    zIndex: 9998,
    elevation: 9998,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    backgroundColor: '#F4F4F5',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 10,
  },
  text: {
    color: '#27272A',
    fontSize: 14.5,
    fontWeight: '500',
    lineHeight: 20,
  },
});
