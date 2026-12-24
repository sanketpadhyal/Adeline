import { Image } from 'expo-image';
import { useState } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { panels, type PanelName } from './config';

type Props = { name: PanelName; onClose: () => void; onConfirm?: () => void; diagnostic?: string };

export default function AlertPanel({ name, onClose, onConfirm, diagnostic }: Props) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [offset] = useState(() => new Animated.Value(height));
  const { title, message } = panels[name];

  function open() {
    Animated.spring(offset, {
      toValue: 0,
      speed: 18,
      bounciness: 2,
      useNativeDriver: true,
    }).start();
  }

  function close() {
    Animated.timing(offset, {
      toValue: height,
      duration: 230,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onClose();
    });
  }

  const drag = PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) => dy > 5 && dy > Math.abs(dx),
    onPanResponderMove: (_, { dy }) => offset.setValue(Math.max(0, dy)),
    onPanResponderRelease: (_, { dy, vy }) => {
      if (dy > 64 || vy > 0.8) close();
      else open();
    },
    onPanResponderTerminate: open,
  });

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onShow={open} onRequestClose={close}>
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Pressable accessible={false} style={styles.scrim} onPress={close} />
        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={[styles.sheet, { transform: [{ translateY: offset }] }]}
        >
          <View style={styles.handleArea} {...drag.panHandlers}>
            <View style={styles.handle} />
          </View>
          <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 18, 32) }}>
            <Text accessibilityRole="alert" style={styles.title}>{title}</Text>
            <Image
              source={require('../../assets/sign-in-illustration.png')}
              contentFit="contain"
              accessible={false}
              style={{ width: '100%', height: Math.min(190, height * 0.24) }}
            />
            <Text style={styles.message}>{message}</Text>
            {__DEV__ && diagnostic ? <Text selectable style={styles.message}>{diagnostic}</Text> : null}
            <Pressable accessibilityRole="button" onPress={onConfirm ? () => { close(); onConfirm(); } : close} style={styles.button}>
              <Text style={styles.label}>{name === 'guestConfirmation' ? panels.guestConfirmation.confirmLabel : 'OK'}</Text>
            </Pressable>
            {onConfirm && <Pressable accessibilityRole="button" onPress={close} style={styles.cancel}>
              <Text style={styles.cancelLabel}>Cancel</Text>
            </Pressable>}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.68)' },
  sheet: {
    width: '100%',
    maxWidth: 560,
    flexShrink: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    backgroundColor: '#131313',
  },
  handleArea: { alignItems: 'center', paddingTop: 12, paddingBottom: 24 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#62686D' },
  title: { color: '#F7F9F9', fontSize: 21, lineHeight: 27, fontWeight: '800', textAlign: 'center' },
  message: { color: '#A6ABB0', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8, marginBottom: 22 },
  button: { backgroundColor: '#F7F9F9', borderRadius: 26, padding: 15, alignItems: 'center' },
  label: { fontSize: 16, fontWeight: '700', color: '#111316' },
  cancel: { alignItems: 'center', padding: 14 },
  cancelLabel: { color: '#F7F9F9', fontSize: 15, fontWeight: '600' },
});
