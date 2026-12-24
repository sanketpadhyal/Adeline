export const panels = {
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
