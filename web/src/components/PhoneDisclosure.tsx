import { type ReactNode, useId } from 'react';

const boxed = 'justify-between rounded-lg border border-zinc-300 px-3 dark:border-zinc-700';
const plain = 'w-fit -mx-2 px-2 rounded-lg text-brand-800 dark:text-brand-300';

/** Leave the controls in place on larger screens, with a keyboard-operable
 *  disclosure on phones. No second copy of the links or client bundle. */
export default function PhoneDisclosure({
  label,
  children,
  tablet = false,
  quiet = false,
}: {
  label: ReactNode;
  children: ReactNode;
  tablet?: boolean;
  /** A 展開／收合 text button for the rest of a card, instead of a boxed row; `label` says of what. */
  quiet?: boolean;
}) {
  const id = useId();
  const hidden = tablet ? 'lg:hidden' : 'sm:hidden';
  return (
    <div className="min-w-0">
      <input type="checkbox" id={id} className={`peer sr-only ${hidden}`} aria-controls={`${id}-body`} />
      <label
        htmlFor={id}
        className={`${hidden} flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium ${quiet ? `${plain} peer-checked:[&_.more]:hidden peer-not-checked:[&_.less]:hidden` : `${boxed} peer-checked:mb-3`} peer-checked:[&>span:last-child]:rotate-180 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-700 dark:peer-focus-visible:outline-brand-300`}
      >
        {quiet ? (
          <span>
            <span className="more">展開</span>
            <span className="less">收合</span>
            <span className="sr-only">{label}</span>
          </span>
        ) : (
          <span>{label}</span>
        )}
        <span aria-hidden="true">▾</span>
      </label>
      <div id={`${id}-body`} className={tablet ? 'max-lg:peer-not-checked:hidden' : 'max-sm:peer-not-checked:hidden'}>
        {children}
      </div>
    </div>
  );
}
