import type { SimilarityData, SimilarityEdge } from './similarity';

/** What the similarity graph says today, small enough for a home panel:
 *  who publishes a story first, who follows, who gets cited and who cites. */
export interface GraphOutlet {
  media: string;
  name: string;
  /** Distinct articles in the period. */
  count: number;
  /** The outlet most often on the other end of those links. */
  partner: string | null;
  partnerName: string | null;
}
export interface GraphSummary {
  hours: number;
  outlets: number;
  similarityEdges: number;
  citationEdges: number;
  pairs: number;
  citations: number;
  analyzed: number;
  /** Earliest in a story group that another outlet later matched. */
  earliest: GraphOutlet[];
  /** Matched a story another outlet had published earlier. */
  later: GraphOutlet[];
  /** Credited by name in other outlets' articles. */
  cited: GraphOutlet[];
  /** Credited another outlet by name. */
  citing: GraphOutlet[];
}
const TOP = 5;
export function graphSummary(data: SimilarityData | null): GraphSummary | null {
  if (!data) return null;
  const nodes = new Map(data.nodes.map((n) => [n.id, n]));
  const name = (id: string) => nodes.get(id)?.name ?? id;
  const similarity = data.edges.filter((e) => e.kind === 'similarity');
  const citation = data.edges.filter((e) => e.kind === 'citation');
  // Similarity edges point from the later outlet to its group's earliest;
  // citation edges from the citing outlet to the cited one.
  const tally = (edges: SimilarityEdge[], self: 'source' | 'target') => {
    const other = self === 'source' ? 'target' : 'source';
    const partners = new Map<string, Map<string, number>>();
    for (const e of edges) {
      const counts = partners.get(e[self]) ?? new Map<string, number>();
      counts.set(e[other], (counts.get(e[other]) ?? 0) + e.count);
      partners.set(e[self], counts);
    }
    return (id: string) => [...(partners.get(id) ?? [])].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
  };
  const list = (key: 'earliest' | 'later' | 'incoming' | 'outgoing', partnerOf: (id: string) => string | null, externalToo = false) =>
    data.nodes
      .filter((n) => n[key] > 0 && (externalToo || !n.external))
      .sort((x, y) => y[key] - x[key] || y.articles - x.articles)
      .slice(0, TOP)
      .map((n) => {
        const partner = partnerOf(n.id);
        return { media: n.id, name: n.name, count: n[key], partner, partnerName: partner ? name(partner) : null };
      });
  return {
    hours: data.hours ?? 24,
    outlets: data.nodes.filter((n) => !n.external).length,
    similarityEdges: similarity.length,
    citationEdges: citation.length,
    pairs: data.index.pairs,
    citations: data.index.citations,
    analyzed: data.index.analyzed,
    earliest: list(
      'earliest',
      tally(
        similarity.flatMap((edge) => [edge, { ...edge, source: edge.target, target: edge.source }]),
        'target',
      ),
    ),
    later: list(
      'later',
      tally(
        similarity.flatMap((edge) => [edge, { ...edge, source: edge.target, target: edge.source }]),
        'source',
      ),
    ),
    cited: list('incoming', tally(citation, 'target'), true),
    citing: list('outgoing', tally(citation, 'source')),
  };
}

/** The same day's graph through the public API. About 2 MB, so only when the reader asks for it. */
export async function fetchHomeGraph(signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<GraphSummary> {
  const response = await fetcher('/api/v1/similarity?hours=24&threshold=0.65', { signal, headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`Home graph: ${response.status}`);
  const data = (await response.json()) as SimilarityData;
  if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error('Invalid graph response');
  return graphSummary(data) as GraphSummary;
}
