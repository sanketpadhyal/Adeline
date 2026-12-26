import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { getProfilePhoto, observeSession, signOutSession } from './src/auth/firebase/google';
import { MD3DarkTheme, PaperProvider } from 'react-native-paper';
import AuthScreen from './src/auth/AuthScreen';
import DashboardScreen from './src/dashboard/DashboardScreen';
import NotificationsSetup, { needsNotificationPermission } from './src/setup-pages/notifications';
import BackgroundPlaySetup, { needsBackgroundPlayPermission } from './src/setup-pages/backgroundPlay';
import AlertPanel from './src/panel/AlertPanel';
import TopToastHost from './src/ui/TopToast';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const GUEST_SESSION_KEY = 'adeline_guest_session';

const theme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    background: '#131313',
    surface: '#131313',
  },
};

export default function App() {
  const [isGuest, setIsGuest] = useState(false);
  const [guestChecked, setGuestChecked] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [launchDone, setLaunchDone] = useState(false);
  const [setupStep, setSetupStep] = useState<'pending' | 'notifications' | 'backgroundPlay' | 'done'>('pending');

  const [syncFailed, setSyncFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(GUEST_SESSION_KEY)
      .then(value => {
        if (active && value === '1') setIsGuest(true);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setGuestChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    observeSession(nextSignedIn => {
      if (!active) return;
      setSignedIn(nextSignedIn);
      if (nextSignedIn) {
        setIsGuest(false);
        void AsyncStorage.removeItem(GUEST_SESSION_KEY).catch(() => undefined);
      } else {
        setSetupStep('pending');
      }
      setSessionChecked(true);
    }, () => setSyncFailed(true));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!sessionChecked || !guestChecked || launchDone) return;
    let active = true;
    const frame = requestAnimationFrame(() => {
      if (!active) return;
      void SplashScreen.hideAsync().finally(() => {
        if (active) setLaunchDone(true);
      });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [sessionChecked, guestChecked, launchDone]);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    void Promise.all([needsNotificationPermission(), needsBackgroundPlayPermission()]).then(
      ([needsNotif, needsBg]) => {
        if (!active) return;
        if (needsNotif) setSetupStep('notifications');
        else if (needsBg) setSetupStep('backgroundPlay');
        else setSetupStep('done');
      },
    );
    return () => {
      active = false;
    };
  }, [signedIn]);

  const showSetup = (signedIn || isGuest) && (setupStep === 'notifications' || setupStep === 'backgroundPlay');
  const waitingForSignedInCheck = signedIn && setupStep === 'pending';

  return (
    <PaperProvider theme={theme}>
      {showSetup && setupStep === 'notifications' ? (
        <NotificationsSetup
          key="notifications"
          ready={launchDone}
          onDone={() => {
            void needsBackgroundPlayPermission().then(needsBg => {
              setSetupStep(needsBg ? 'backgroundPlay' : 'done');
            });
          }}
        />
      ) : showSetup && setupStep === 'backgroundPlay' ? (
        <BackgroundPlaySetup key="backgroundPlay" ready={launchDone} onDone={() => setSetupStep('done')} />
      ) : isGuest || (signedIn && !waitingForSignedInCheck) ? (
        <DashboardScreen
          key="dashboard"
          profilePhoto={signedIn ? getProfilePhoto() : null}
          signedIn={signedIn}
          ready={launchDone}
          onRequirePermissions={step => setSetupStep(step)}
          onLogout={() => {
            setIsGuest(false);
            setSetupStep('pending');
            void AsyncStorage.removeItem(GUEST_SESSION_KEY).catch(() => undefined);
            if (signedIn) void signOutSession().catch(() => undefined);
          }}
        />
      ) : signedIn || !guestChecked || !sessionChecked ? null : (
        <AuthScreen
          onContinueAsGuest={() => {
            setIsGuest(true);
            void AsyncStorage.setItem(GUEST_SESSION_KEY, '1').catch(() => undefined);
          }}
          ready={launchDone}
        />
      )}
      {signedIn && syncFailed && <AlertPanel name="profileSyncFailed" onClose={() => setSyncFailed(false)} />}
      <TopToastHost />
      <StatusBar style={launchDone ? 'light' : 'dark'} />
    </PaperProvider>
  );
}
