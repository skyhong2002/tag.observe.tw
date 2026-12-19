// Public metadata only. hourAt locates an AI topic in the source's hourly
// report. A video's publication time must come from the video itself.
export interface Article {
  id: number;
  title: string;
  url: string;
  publishedAt: string;
  outlet: string;
}

export interface Video {
  url: string;
  title?: string;
  channel?: string;
  publishedAt?: string;
}

export interface Topic {
  id: string;
  title: string;
  hourAt: string;
  source: string;
  videos: Video[];
}

export interface TopicResult {
  topics: Topic[];
  status: 'ok' | 'empty' | 'partial' | 'unavailable';
  stale: boolean;
}

export interface EvidenceGroup {
  id: string;
  label: string;
  articles: Article[];
  matches: { topic: Topic; reasons: string[]; uncertainties: string[]; articleIds: number[] }[];
}

export interface EvidenceResponse extends Omit<TopicResult, 'topics'> {
  groups: EvidenceGroup[];
  unmatched: Article[];
  dates: string[];
  truncated: boolean;
}
