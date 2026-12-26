import type { DemoStory } from '../../lib/demo';
import { taipeiTime } from '../../lib/taipei-time';

/** Coverage can include many outlets. Its last report need not be the selected headline. */
export default function StoryTimes({ first, last, latest }: DemoStory['times']) {
  const continuing = first && last && Date.parse(last) - Date.parse(first) >= 7 * 86400_000;
  return (
    <>
      {latest && (
        <span>
          · 相關報導至 <time dateTime={latest}>{taipeiTime(latest)}</time>
        </span>
      )}
      {first && (
        <span>
          · {continuing && '延續事件，'}首次上榜 <time dateTime={first}>{taipeiTime(first)}</time>
        </span>
      )}
    </>
  );
}
