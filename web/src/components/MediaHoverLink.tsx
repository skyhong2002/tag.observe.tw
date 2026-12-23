'use client';

import Link from 'next/link';
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './MediaHoverLink.module.css';
import MediaIcon from './MediaIcon';
import type { MediaKeywords } from './MediaWordCloud';
import { markPreviewClick } from './NavPending';

type Profile = {
  media: string;
  title: string;
  camp: 'blue' | 'green' | 'other';
  last24h: number;
  last7d: number;
  collectingSince: string | null;
  sourceKind: 'publisher' | 'discovery';
};
const camps = { green: '偏綠', blue: '偏藍', other: '其他' };
// Share in-flight requests across links, but let failed requests retry next time.
// A cold API (just after a deploy) can take ~7 s for media-stats, so wait longer than that.
const requests = new Map<string, { expires: number; value: Promise<unknown> }>();
function get<T>(url: string): Promise<T> {
  const cached = requests.get(url);
  if (cached && cached.expires > Date.now()) return cached.value as Promise<T>;
  const value = fetch(url, { signal: AbortSignal.timeout(15000) })
    .then((response) => {
      if (!response.ok) throw new Error('Media data unavailable');
      return response.json() as Promise<T>;
    })
    .catch((error) => {
      requests.delete(url);
      throw error;
    });
  requests.set(url, { expires: Date.now() + 120000, value });
  return value;
}

export default function MediaHoverLink({
  media,
  children,
  className,
  title,
  icon = 14,
}: {
  media: string;
  children: ReactNode;
  className?: string;
  title?: string;
  /** Logo size in px shown before the children; `false` when the caller renders its own mark.
   *  Callers that already lay the link out with flex keep their own gap. */
  icon?: number | false;
}) {
  const [open, setOpen] = useState(false);
  // Opened by a tap: the card takes taps too and offers a link to the media page,
  // so a touch reader never has to guess that a second tap on the name follows it.
  const [tapped, setTapped] = useState(false);
  const [profile, setProfile] = useState<Profile | null | undefined>();
  const [keywords, setKeywords] = useState<MediaKeywords | null | undefined>();
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const anchor = useRef<HTMLAnchorElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const touch = useRef(false);
  const id = useId();
  const label = title ?? (typeof children === 'string' ? children : media);
  const href = `/media/${encodeURIComponent(media)}/`;
  useEffect(() => {
    if (!open) return;
    let active = true;
    setProfile(undefined);
    setKeywords(undefined);
    const timer = setTimeout(() => {
      void get<{ media: Profile[] }>('/api/v1/media-stats').then(
        (data) => {
          if (active) setProfile(data.media.find((item) => item.media === media) ?? null);
        },
        () => {
          if (active) setProfile(null);
        },
      );
      // Discovery sources aggregate other publishers; their own-media keywords
      // would misleadingly appear empty.
      if (media === 'google_news' || media === 'dongtaiwang') return;
      void get<MediaKeywords>(`/api/v1/media/${encodeURIComponent(media)}/keywords?hours=24`).then(
        (data) => {
          if (active) setKeywords(data);
        },
        () => {
          if (active) setKeywords(null);
        },
      );
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, media]);

  useLayoutEffect(() => {
    if (!open || !anchor.current || !card.current) return;
    const reposition = () => {
      if (!anchor.current || !card.current) return;
      const trigger = anchor.current.getBoundingClientRect();
      const bounds = card.current.getBoundingClientRect();
      setPosition({
        left: Math.max(12, Math.min(trigger.left + (trigger.width - bounds.width) / 2, window.innerWidth - bounds.width - 12)),
        top: Math.max(12, trigger.bottom + bounds.height + 12 <= window.innerHeight ? trigger.bottom + 6 : trigger.top - bounds.height - 6),
      });
    };
    reposition();
    const observer = new ResizeObserver(reposition);
    observer.observe(card.current);
    return () => observer.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const inside = (target: EventTarget | null) =>
      target instanceof Node && (!!anchor.current?.contains(target) || !!card.current?.contains(target));
    const outside = (event: PointerEvent) => {
      if (!inside(event.target)) close();
    };
    const scrolled = (event: Event) => {
      if (!card.current?.contains(event.target as Node)) close();
    };
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', dismiss);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', dismiss);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const partialWeek = profile?.collectingSince && Date.now() - Date.parse(profile.collectingSince) < 7 * 86400e3;
  const discovery = profile?.sourceKind === 'discovery' || media === 'google_news' || media === 'dongtaiwang';
  return (
    <>
      <Link
        prefetch={false}
        ref={anchor}
        href={href}
        className={icon === false || /\bflex\b/.test(className ?? '') ? className : `inline-flex items-center gap-1 ${className ?? ''}`}
        aria-label={title}
        aria-describedby={open ? id : undefined}
        // Like the word clouds' cards: a display-only tooltip that never covers
        // a link it can't let through, closing as soon as the pointer leaves.
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch') {
            setTapped(false);
            setOpen(true);
          }
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') setOpen(false);
        }}
        onPointerDown={(event) => {
          touch.current = event.pointerType === 'touch';
        }}
        onFocus={() => {
          if (!touch.current) {
            setTapped(false);
            setOpen(true);
          }
        }}
        onBlur={(event) => {
          // Moving focus into the tapped card's own link keeps it open.
          if (!card.current?.contains(event.relatedTarget as Node)) setOpen(false);
        }}
        onKeyDown={() => {
          touch.current = false;
        }}
        onClick={(event) => {
          // On touch the first tap shows the card and a second tap follows the link.
          if (touch.current && !open && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
            event.preventDefault();
            markPreviewClick(event.nativeEvent);
            setTapped(true);
            setOpen(true);
          } else setOpen(false);
        }}
      >
        {icon !== false && <MediaIcon media={media} title={label} size={icon} />}
        {children}
      </Link>
      {open &&
        createPortal(
          <div
            ref={card}
            id={id}
            {...(tapped ? { role: 'dialog', 'aria-label': `${profile?.title ?? label}的收錄概況` } : { role: 'tooltip' })}
            className={tapped ? `${styles.card} ${styles.tapped}` : styles.card}
            style={position}
          >
            <span className={styles.head}>
              <strong className={styles.title}>{profile?.title ?? label}</strong>
              {tapped && (
                <button type="button" className={styles.close} aria-label="關閉" onClick={() => setOpen(false)}>
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              )}
            </span>
            {profile && (
              <span className={styles.muted}>
                <i className={styles[profile.camp]} />
                {camps[profile.camp]}
              </span>
            )}
            <span className={styles.muted}>{discovery ? '本站透過此來源收錄' : '本站收錄'}</span>
            <div className={styles.counts}>
              <span>
                24 小時<b>{profile ? `${profile.last24h.toLocaleString('zh-TW')} 篇` : '—'}</b>
              </span>
              <span>
                7 天<b>{profile ? `${profile.last7d.toLocaleString('zh-TW')} 篇` : '—'}</b>
              </span>
            </div>
            {profile === undefined && <span className={styles.note}>收錄篇數載入中…</span>}
            {profile === null && <span className={styles.note}>收錄篇數暫時無法取得</span>}
            {partialWeek && <span className={styles.note}>收錄未滿 7 天，以上為已收錄篇數</span>}
            {!discovery && (
              <div className={styles.keywords}>
                <span className={styles.muted}>近 24 小時熱門關鍵字</span>
                {keywords === undefined ? (
                  <p className={styles.note}>關鍵字載入中…</p>
                ) : keywords === null ? (
                  <p className={styles.note}>關鍵字暫時無法取得</p>
                ) : keywords.terms.length ? (
                  <>
                    <div className={styles.terms}>
                      {keywords.terms.slice(0, 5).map((term) => (
                        <span key={term.label}>
                          <span>{term.label}</span>
                          <span>{term.count.toLocaleString('zh-TW')} 篇</span>
                        </span>
                      ))}
                    </div>
                    {/* How the keywords are counted is in SourceMethod (資料來源與計算方式). */}
                    {keywords.capped && <span className={styles.note}>取最新 {keywords.sampledArticles.toLocaleString('zh-TW')} 篇</span>}
                  </>
                ) : (
                  <p className={styles.note}>這段時間尚無足夠的關鍵字</p>
                )}
              </div>
            )}
            {tapped && (
              <Link prefetch={false} href={href} className={styles.go} onClick={() => setOpen(false)}>
                前往{profile?.title ?? label}媒體頁 →
              </Link>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
