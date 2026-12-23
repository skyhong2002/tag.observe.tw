import { type ReactNode, useId } from 'react';

/** Leave the controls in place on larger screens, with a keyboard-operable
 *  disclosure on phones. No second copy of the links or client bundle. */
export default function PhoneDisclosure({ label, children, tablet = false }: { label: ReactNode; children: ReactNode; tablet?: boolean }) {
  const id = useId();
  const hidden = tablet ? 'lg:hidden' : 'sm:hidden';
  return (
    <div className="min-w-0">
      <input type="checkbox" id={id} className={`peer sr-only ${hidden}`} aria-controls={`${id}-body`} />
      <label
        htmlFor={id}
        className={`${hidden} flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-300 px-3 text-sm font-medium peer-checked:mb-3 peer-checked:[&>span:last-child]:rotate-180 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-700 dark:border-zinc-700 dark:peer-focus-visible:outline-brand-300`}
      >
        <span>{label}</span>
        <span aria-hidden="true">▾</span>
      </label>
      <div id={`${id}-body`} className={tablet ? 'max-lg:peer-not-checked:hidden' : 'max-sm:peer-not-checked:hidden'}>
        {children}
      </div>
    </div>
  );
}
