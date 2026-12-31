export default function TrendStroke({ color, dash }: { color: string; dash?: number[] }) {
  return (
    <svg width="22" height="10" aria-hidden="true" className="shrink-0">
      <path d="M0 5h22" stroke={color} strokeWidth="2.5" strokeDasharray={dash?.join(' ')} />
    </svg>
  );
}
