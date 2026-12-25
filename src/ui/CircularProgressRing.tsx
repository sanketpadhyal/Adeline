import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

function CircularProgressRing({
  progress,
  size = 26,
  stroke = 2.6,
  color = '#B8F22E',
  trackColor = 'rgba(255, 255, 255, 0.2)',
  showPercent = false,
  textColor = '#FFFFFF',
}: {
  progress: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  showPercent?: boolean;
  textColor?: string;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const half = size / 2;
  const rightDeg = clamped <= 0.5 ? clamped * 360 - 135 : 45;
  const leftDeg = clamped <= 0.5 ? -135 : (clamped - 0.5) * 360 - 135;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: half,
          borderWidth: stroke,
          borderColor: trackColor,
        }}
      />
      <View style={[styles.halfClipRight, { width: half, height: size, left: half }]}>
        <View
          style={{
            position: 'absolute',
            left: -half,
            width: size,
            height: size,
            borderRadius: half,
            borderWidth: stroke,
            borderTopColor: color,
            borderRightColor: color,
            borderBottomColor: 'transparent',
            borderLeftColor: 'transparent',
            transform: [{ rotate: `${rightDeg}deg` }],
          }}
        />
      </View>
      {clamped > 0.5 && (
        <View style={[styles.halfClipLeft, { width: half, height: size, left: 0 }]}>
          <View
            style={{
              position: 'absolute',
              left: 0,
              width: size,
              height: size,
              borderRadius: half,
              borderWidth: stroke,
              borderBottomColor: color,
              borderLeftColor: color,
              borderTopColor: 'transparent',
              borderRightColor: 'transparent',
              transform: [{ rotate: `${leftDeg}deg` }],
            }}
          />
        </View>
      )}
      {showPercent ? (
        <Text style={{ color: textColor, fontSize: 7.5, fontWeight: '700' }}>
          {Math.round(clamped * 100)}
        </Text>
      ) : (
        <View
          style={{
            width: Math.max(4, size * 0.28),
            height: Math.max(4, size * 0.28),
            borderRadius: 2,
            backgroundColor: color,
          }}
        />
      )}
    </View>
  );
}

export default memo(CircularProgressRing);

const styles = StyleSheet.create({
  halfClipRight: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
  halfClipLeft: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
});
