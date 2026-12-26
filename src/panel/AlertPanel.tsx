import { Image } from 'expo-image';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { createContext, useContext, useState } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { panels, type PanelName } from './config';

type UniversalProps = {
  visible?: boolean;
  onClose: () => void;
  children: React.ReactNode;
};

const PanelCloseContext = createContext<() => void>(() => {});

export function usePanelClose() {
  return useContext(PanelCloseContext);
}

export function UniversalPanel({ visible = true, onClose, children }: UniversalProps) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = height < 720;
  const [offset] = useState(() => new Animated.Value(height));

  function open() {
    offset.setValue(height);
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
    <PanelCloseContext.Provider value={close}>
      <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent onShow={open} onRequestClose={close}>
        <View style={[styles.root, { paddingTop: insets.top }]}>
          <Pressable accessible={false} style={styles.scrim} onPress={close} />
          <Animated.View
            accessibilityViewIsModal
            onAccessibilityEscape={close}
            style={[styles.sheet, { transform: [{ translateY: offset }] }]}
          >
            <View style={[styles.handleArea, compact && styles.compactHandleArea]} {...drag.panHandlers}>
              <View style={styles.handle} />
            </View>
            <View style={{ paddingBottom: Math.max(insets.bottom + (compact ? 12 : 18), compact ? 20 : 32) }}>
              {children}
            </View>
          </Animated.View>
        </View>
      </Modal>
    </PanelCloseContext.Provider>
  );
}

type Props = { name: PanelName; onClose: () => void; onConfirm?: () => void; diagnostic?: string };

export default function AlertPanel({ name, onClose, onConfirm, diagnostic }: Props) {
  const { height } = useWindowDimensions();
  const compact = height < 720;
  const { title, message } = panels[name];

  return (
    <UniversalPanel onClose={onClose}>
      <Text accessibilityRole="alert" style={[styles.title, compact && styles.compactTitle]}>{title}</Text>
      {name === 'guestConfirmation' ? (
        <View accessibilityElementsHidden style={[styles.guestIllustration, { height: Math.min(174, height * (compact ? 0.19 : 0.22)) }]}>
          <View style={[styles.device, compact && styles.compactDevice]}>
            <View style={styles.deviceHeader}><View style={styles.deviceDot} /><View style={styles.deviceLine} /></View>
            <View style={styles.deviceCard}>
              <MaterialIcons name="headphones" size={compact ? 32 : 38} color="#B8F22E" />
              <View style={styles.cardLines}><View style={styles.cardLine} /><View style={[styles.cardLine, styles.shortCardLine]} /></View>
            </View>
            <View style={styles.deviceFooter}><MaterialIcons name="download-done" size={compact ? 20 : 24} color="#B8F22E" /><Text style={styles.localText}>ON DEVICE</Text></View>
          </View>
          <View style={[styles.localBadge, compact && styles.compactLocalBadge]}><MaterialIcons name="cloud-off" size={compact ? 22 : 27} color="#131313" /></View>
        </View>
      ) : (
        <Image
          source={require('../../assets/sign-in-illustration.png')}
          contentFit="contain"
          accessible={false}
          style={{ width: '100%', height: Math.min(190, height * (compact ? 0.20 : 0.24)) }}
        />
      )}
      <Text style={[styles.message, compact && styles.compactMessage]}>{message}</Text>
      {__DEV__ && diagnostic ? <Text selectable style={[styles.message, compact && styles.compactMessage]}>{diagnostic}</Text> : null}
      <Pressable accessibilityRole="button" onPress={onConfirm ? () => { onClose(); onConfirm(); } : onClose} style={[styles.button, compact && styles.compactButton]}>
        <Text style={styles.label}>{name === 'guestConfirmation' ? panels.guestConfirmation.confirmLabel : 'OK'}</Text>
      </Pressable>
    </UniversalPanel>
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
  compactHandleArea: { paddingTop: 10, paddingBottom: 14 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#62686D' },
  title: { color: '#F7F9F9', fontSize: 21, lineHeight: 27, fontWeight: '800', textAlign: 'center' },
  compactTitle: { fontSize: 19, lineHeight: 24 },
  message: { color: '#A6ABB0', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8, marginBottom: 22 },
  compactMessage: { fontSize: 13, lineHeight: 18, marginTop: 6, marginBottom: 14 },
  button: { backgroundColor: '#F7F9F9', borderRadius: 26, padding: 15, alignItems: 'center' },
  compactButton: { padding: 12 },
  label: { fontSize: 16, fontWeight: '700', color: '#111316' },
  guestIllustration: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  device: { width: 132, height: 142, borderRadius: 22, borderWidth: 2, borderColor: '#5E6064', backgroundColor: '#202124', padding: 12, transform: [{ rotate: '-7deg' }] },
  compactDevice: { width: 112, height: 120, borderRadius: 18, padding: 10 },
  deviceHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 13 },
  deviceDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#B8F22E' },
  deviceLine: { width: 44, height: 4, borderRadius: 2, backgroundColor: '#6C7075' },
  deviceCard: { flex: 1, borderRadius: 12, backgroundColor: '#303238', alignItems: 'center', justifyContent: 'center', gap: 7 },
  cardLines: { gap: 4 },
  cardLine: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#A2A5AA' },
  shortCardLine: { width: 28, alignSelf: 'center' },
  deviceFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 8 },
  localText: { color: '#D5D7D9', fontSize: 8, fontWeight: '700', letterSpacing: 1 },
  localBadge: { position: 'absolute', right: '26%', bottom: 16, width: 46, height: 46, borderRadius: 23, backgroundColor: '#B8F22E', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#131313' },
  compactLocalBadge: { width: 38, height: 38, borderRadius: 19, bottom: 10 },
  cancel: { alignItems: 'center', padding: 14 },
  compactCancel: { padding: 10 },
  cancelLabel: { color: '#F7F9F9', fontSize: 15, fontWeight: '600' },
});
