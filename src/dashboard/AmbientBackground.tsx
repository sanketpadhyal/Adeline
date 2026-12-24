import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

type MeshPalette = {
  base: string;
  topLeft: string;
  topRight: string;
  center: string;
};

const MESH_PALETTES: readonly MeshPalette[] = [
  { base: '#0A0D0E', topLeft: '#7A1C2E', topRight: '#3B4A58', center: '#0C464D' },
  { base: '#0A0B0E', topLeft: '#4C2875', topRight: '#1E466E', center: '#123A4A' },
  { base: '#0C0B0A', topLeft: '#753319', topRight: '#5A1B32', center: '#2B243D' },
  { base: '#090D0B', topLeft: '#184A3C', topRight: '#244A63', center: '#2C421C' },
  { base: '#0B0A0E', topLeft: '#6A1F4B', topRight: '#4A2B18', center: '#1C2E4A' },
];

const SESSION_MESH = MESH_PALETTES[Math.floor(Math.random() * MESH_PALETTES.length)];

export default function AmbientBackground() {
  return (
    <View pointerEvents="none" style={styles.container}>
      <View style={[styles.meshArea, { backgroundColor: SESSION_MESH.base }]}>
        <View style={[styles.orb, styles.orbTopLeft, { backgroundColor: SESSION_MESH.topLeft }]} />
        <View style={[styles.orb, styles.orbTopRight, { backgroundColor: SESSION_MESH.topRight }]} />
        <View style={[styles.orb, styles.orbCenter, { backgroundColor: SESSION_MESH.center }]} />
        <BlurView
          intensity={100}
          tint="dark"
          experimentalBlurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(19, 19, 19, 0.10)', 'rgba(19, 19, 19, 0.45)', '#131313']}
          locations={[0, 0.62, 1]}
          style={StyleSheet.absoluteFill}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#131313',
  },
  meshArea: {
    width: '100%',
    height: '58%',
    overflow: 'hidden',
  },
  orb: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.9,
  },
  orbTopLeft: {
    width: 280,
    height: 260,
    top: -70,
    left: -60,
  },
  orbTopRight: {
    width: 260,
    height: 240,
    top: -60,
    right: -60,
  },
  orbCenter: {
    width: 340,
    height: 250,
    top: 75,
    alignSelf: 'center',
  },
});
