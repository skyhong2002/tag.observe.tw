import type { DemoStory } from '../../lib/demo';
import { taipeiTime } from '../../lib/taipei-time';

/** Matching any major tag does not establish that the story itself has developed. */
export default function StoryTimes({ first, last, latest }: DemoStory['times']) {
  const continuing = first && last && Date.parse(last) - Date.parse(first) >= 7 * 86400_000;
  return (
    <>
      {latest && (
        <span>
          · 同標籤最新報導 <time dateTime={latest}>{taipeiTime(latest)}</time>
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
