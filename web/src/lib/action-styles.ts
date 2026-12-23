// The two buttons a message block offers (ErrorState, EmptyState, sign-in card):
// the next step, and the way around it. 44 px tall for fingers.
const base =
  'inline-flex min-h-10 items-center justify-center rounded-lg px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 pointer-coarse:min-h-11';
export const primaryAction = `${base} bg-brand-700 font-medium text-white hover:bg-brand-800 disabled:cursor-wait disabled:opacity-80`;
export const secondaryAction = `${base} border border-zinc-300 bg-white text-zinc-900 hover:border-brand-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-brand-400`;
