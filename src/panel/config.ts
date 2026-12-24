export const panels = {
  updateUnavailable: {
    title: 'Update check unavailable',
    message: 'App updates haven’t been connected yet.',
  },
  guestConfirmation: {
    title: 'Continue as a guest?',
    message: 'Your data will stay on this device. Guest mode does not use cloud storage.',
    confirmLabel: 'Continue as guest',
  },
  profileSyncFailed: {
    title: 'Couldn’t save your profile',
    message: 'You’re signed in. We’ll try again next time you open Adeline.',
  },
  googleUnavailable: {
    title: 'Google sign-in is unavailable',
    message: 'You can continue as a guest.',
  },
  googleFailed: {
    title: 'Couldn’t sign in',
    message: 'Try Google again or continue as a guest.',
  },
} as const;

export type PanelName = keyof typeof panels;
