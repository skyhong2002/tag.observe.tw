// Shared geometry also keeps a pending or disabled action from shifting its neighbours.
const base = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium leading-5';
export const primaryAction = `${base} bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-zinc-950 dark:hover:bg-brand-300`;
export const secondaryAction = `${base} border border-zinc-300 bg-white text-zinc-900 hover:border-brand-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-brand-400`;
export const quietAction = `${base} text-brand-800 hover:bg-brand-50 hover:underline dark:text-brand-300 dark:hover:bg-brand-950`;
