'use client';

import { GraphChart } from 'echarts/charts';
import { TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CAMP_LABEL } from '@/components/CampBar';
import MediaGraphLoading from '@/components/MediaGraphLoading';
import { graphBoundaryDiameter, graphEdgeHasRoom } from '@/lib/graph-edge-boundary.mts';
import { routeEdge } from '@/lib/graph-edge-route.mts';
import { edgeColor, edgeHasArrow } from '@/lib/graph-edge-style.mts';
import { type GraphSelection, highlightedRelationship, sameGraphSelection } from '@/lib/graph-evidence.mts';
import { bindGraphNavigation, GRAPH_ZOOM_MAX, GRAPH_ZOOM_MIN } from '@/lib/graph-navigation.mts';
import { createGraphTooltip } from '@/lib/graph-tooltip.mts';
import {
  displayedGraphEdges,
  edgeWeightWidth,
  LABEL_LINE,
  labelBox,
  labelMaxWidth,
  type MediaCamps,
  mainGraphEdges,
  mediaGraphPositions,
  mediaIconSizes,
  mediaLabelColor,
  mediaVisibleLabels,
} from '@/lib/media-graph.mts';
import { graphMediaIcon, localMediaIcon } from '@/lib/media-icons';
import type { SimilarityEdge, SimilarityNode } from '@/lib/similarity';

echarts.use([GraphChart, TooltipComponent, CanvasRenderer, LabelLayout]);

/** Most lines a view can hold and still have each one led round the outlets it passes. */
const ROUTED = 60;
/** Two outlets can share several kinds of line: each kind keeps its own side. */
const bend = (e: SimilarityEdge) =>
  e.kind === 'citation' || e.relation === 'attributed' ? 0.15 : e.relation === 'same-byline' ? -0.15 : 0.04;

export type { GraphSelection } from '@/lib/graph-evidence.mts';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
function fallbackIcon(node: SimilarityNode, logoSize: number) {
  const pad = ((graphBoundaryDiameter(logoSize) / logoSize - 1) * 64) / 2;
  const label = escapeHtml(/^[a-z]/i.test(node.name) ? node.name.slice(0, 3).toUpperCase() : node.name.slice(0, 2));
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="${-pad} ${-pad} ${64 + 2 * pad} ${64 + 2 * pad}"><rect x="1" y="1" width="62" height="62" rx="14" fill="#fff" stroke="#d4d4d8"/><text x="32" y="39" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="bold" fill="#3f3f46">${label}</text></svg>`)}`;
}
export default function SimilarityGraph({
  nodes,
  edges,
  layoutEdges,
  camps,
  data,
  showAll,
  onSelect,
  selection,
  fullscreen,
  onToggleFullscreen,
  onVisibleCount,
}: {
  nodes: SimilarityNode[];
  edges: SimilarityEdge[];
  layoutEdges: SimilarityEdge[];
  camps: MediaCamps;
  /** Period-wide edges: line widths share one scale across filters and modes. */
  data: { edges: SimilarityEdge[] };
  showAll: boolean;
  onSelect: (selection: GraphSelection) => void;
  selection: GraphSelection;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onVisibleCount?: (count: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const callback = useRef(onSelect);
  const density = useRef(showAll);
  const activeEdges = useRef(edges);
  const pinned = useRef(selection);
  const refresh = useRef<(() => void) | null>(null);
  const navigate = useRef<((action: 'in' | 'out' | 'reset') => void) | null>(null);
  const camera = useRef<{ key: string; zoom: number; center: number[] | null } | null>(null);
  const refit = useRef(false);
  const wasFullscreen = useRef(fullscreen);
  // Entering or leaving fullscreen changes the frame size a lot; the next resize
  // drops the old zoom/center so the whole graph fills the new frame.
  useLayoutEffect(() => {
    if (wasFullscreen.current !== fullscreen) refit.current = true;
    wasFullscreen.current = fullscreen;
  }, [fullscreen]);
  useEffect(() => {
    pinned.current = selection;
    activeEdges.current = edges;
    density.current = showAll;
    refresh.current?.();
  }, [edges, showAll, selection]);
  callback.current = onSelect;
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const read = () => setDark(document.documentElement.dataset.theme === 'dark');
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!ref.current || !nodes.length) return;
    let disposed = false;
    const chart = echarts.init(ref.current);
    let edges = activeEdges.current;
    let overview = mainGraphEdges(edges);
    let focused: GraphSelection = null;
    let neighbors = new Set<string>();
    let visibleEdges = displayedGraphEdges(edges, overview, density.current, null);
    const images = new Map<string, HTMLImageElement>();
    const symbols = new Map<string, { size: number; url: string }>();
    const nodeSymbol = (node: SimilarityNode, size: number) => {
      const cached = symbols.get(node.id);
      if (cached && (zooming || cached.size === size)) return cached.url;
      const image = images.get(node.id);
      const url = image ? graphMediaIcon(image, node.id, dark, size) : fallbackIcon(node, size);
      symbols.set(node.id, { size, url });
      return url;
    };
    const maxWeight = Math.max(1, ...data.edges.map((edge) => edge.count));
    const tooltipContent = createGraphTooltip(nodes, camps, CAMP_LABEL);
    // Fit the labels that will be painted, including the camp prefix.
    const labelled = nodes.map((node) => {
      const camp = camps[node.id];
      return camp ? { ...node, name: `${node.name}\n${CAMP_LABEL[camp]}` } : node;
    });
    const ink = dark ? '#d4d4d8' : '#52525b';
    // Midpoint of the panel's background gradient.
    const paper = dark ? [17, 17, 19] : [254, 254, 254];
    const flatten = (hex: string, opacity: number) =>
      `rgb(${[1, 3, 5].map((i, c) => Math.round(parseInt(hex.slice(i, i + 2), 16) * opacity + paper[c] * (1 - opacity))).join(',')})`;
    let width = chart.getWidth(),
      height = chart.getHeight();
    let positions = mediaGraphPositions(labelled, layoutEdges, width, Math.max(100, height), true);
    const layoutBounds = () => ({
      left: Math.min(...positions.map((p) => p.x)) - (nodes.length === 1 ? 1 : 0),
      right: chart.getWidth() - Math.max(...positions.map((p) => p.x)) - (nodes.length === 1 ? 1 : 0),
      top: Math.min(...positions.map((p) => p.y)) - (nodes.length === 1 ? 1 : 0),
      bottom: chart.getHeight() - Math.max(...positions.map((p) => p.y)) - (nodes.length === 1 ? 1 : 0),
    });
    const cameraKey = nodes.map((node) => node.id).join('|');
    const savedCamera = camera.current?.key === cameraKey ? camera.current : null;
    const rememberCamera = () => {
      const series = (chart.getOption().series as { zoom: number; center: number[] | null }[])[0];
      camera.current = { key: cameraKey, zoom: series.zoom, center: series.center };
    };
    let zoom = savedCamera?.zoom ?? 1;
    let navigating = false;
    // While a zoom is running every frame only resizes the logos and moves the lines it has.
    // Redrawing each logo (a new image, which ECharts loads before it paints) and finding ways
    // round them again waits for the camera to stop; `settled` always follows.
    let zooming = false;
    let names: ReturnType<typeof mediaVisibleLabels> = new Map();
    const bends = new Map<string, number>();
    let tooltipSuppressed = false;
    const hideTooltip = () => {
      tooltipSuppressed = true;
      // setOption can restore ECharts' last tooltip after a click. Keep content
      // disabled until a real mouse/pen movement, not a chart redraw, resumes it.
      chart.setOption({ tooltip: { showContent: false } });
      chart.dispatchAction({ type: 'hideTip' });
    };
    const resumeTooltip = (event: PointerEvent) => {
      if (!tooltipSuppressed || navigating || event.buttons || event.pointerType === 'touch') return;
      tooltipSuppressed = false;
      chart.setOption({ tooltip: { showContent: true } });
    };
    const element = ref.current;
    element.addEventListener('pointermove', resumeTooltip, true);
    const scaledSizes = () => {
      const sizes = mediaIconSizes(nodes, chart.getWidth());
      if (zoom < 1) for (const [id, size] of sizes) sizes.set(id, size * zoom);
      return sizes;
    };
    const nodeData = () => {
      const sizes = scaledSizes();
      if (!zooming) names = mediaVisibleLabels(labelled, positions, sizes, chart.getWidth(), zoom);
      const labels = names;
      return nodes.map((n, i) => ({
        ...positions[i],
        id: n.id,
        name: n.name,
        symbol: `image://${nodeSymbol(n, sizes.get(n.id)!)}`,
        symbolSize: graphBoundaryDiameter(sizes.get(n.id)!),
        symbolKeepAspect: true,
        itemStyle: { opacity: !focused || neighbors.has(n.id) ? 1 : 0.12 },
        label: {
          distance: 7 - (graphBoundaryDiameter(sizes.get(n.id)!) - sizes.get(n.id)!) / 2,
          show: labels.has(n.id),
          fontWeight: focused && 'node' in focused && focused.node === n.id ? 'bold' : 'normal',
          backgroundColor:
            focused && 'node' in focused && focused.node === n.id ? (dark ? '#431407' : '#ffedd5') : dark ? '#111113' : '#fefefe',
          color: mediaLabelColor(camps[n.id], dark),
          formatter: labelled[i].name,
          // As wide as the words: a full-width plate would cut through lines and logos beside the name.
          width: labelBox(labelled[i].name, chart.getWidth()).width + 2,
          opacity: 1,
        },
      }));
    };
    const linkData = () => {
      const sizes = scaledSizes();
      const points = new Map(nodes.map((node, i) => [node.id, positions[i]]));
      // A handful of lines can each go round what is in their way; with every line shown there is no way round.
      const around =
        !zooming && visibleEdges.length <= ROUTED ? mediaVisibleLabels(labelled, positions, sizes, chart.getWidth(), zoom) : null;
      const at = (id: string) => ({ id, x: points.get(id)!.x * zoom, y: points.get(id)!.y * zoom });
      const obstacles = around
        ? nodes.map((node) => ({ ...at(node.id), radius: sizes.get(node.id)! / 2 + 7, label: around.get(node.id) }))
        : [];
      const frame = { width: chart.getWidth() * zoom, height: chart.getHeight() * zoom };
      const curve = (e: SimilarityEdge) => {
        const key = `${e.source}|${e.target}|${e.relation}`;
        if (zooming) return bends.get(key) ?? bend(e);
        const found = around ? routeEdge(at(e.source), at(e.target), bend(e), obstacles, frame) : bend(e);
        bends.set(key, found);
        return found;
      };
      const links = visibleEdges
        .filter((edge) => {
          const a = points.get(edge.source)!,
            b = points.get(edge.target)!;
          return graphEdgeHasRoom(Math.hypot(a.x - b.x, a.y - b.y), zoom, sizes.get(edge.source)!, sizes.get(edge.target)!, 14);
        })
        .map((e) => ({
          e,
          opacity: focused ? (highlightedRelationship(e, focused) ? 0.95 : 0.035) : 0.72,
          width: edgeWeightWidth(e.count, maxWeight),
        }))
        // Opaque edges occlude each other: faded ones first, thin over thick.
        .sort((a, b) => a.opacity - b.opacity || b.width - a.width)
        .map(({ e, opacity, width }) => ({
          source: e.source,
          target: e.target,
          relationship: e,
          // Edges run from the later or citing outlet to its source; the head
          // sits on the source end so arrows follow the text's flow, source
          // to follower. ECharts points a start symbol away from the line.
          // ECharts puts the built-in arrow's tip on the line end, so a thick
          // line's square end pokes out beside the tip. A path symbol is
          // centred on the line end instead: the line stops halfway into
          // the head, where the head is at least as wide as the line.
          symbol: edgeHasArrow(e) ? ['path://M5 0L10 10L5 8L0 10Z', 'circle'] : ['none', 'none'],
          symbolSize: [[Math.max(12, 2 * width + 6), 14], 0],
          lineStyle: {
            width,
            // ECharts draws the line and its arrowhead as two shapes sharing one
            // opacity; translucency would darken where they overlap.
            color: flatten(edgeColor(e, dark), opacity),
            type: e.relation === 'same-byline' ? 'dashed' : 'solid',
            opacity: 1,
            curveness: curve(e),
          },
        }));
      onVisibleCount?.(links.length);
      return links;
    };
    const updateFocus = (value: GraphSelection, force = false) => {
      if (disposed || (!force && sameGraphSelection(focused, value))) return;
      focused = value;
      neighbors = new Set(value && 'node' in value ? [value.node] : []);
      for (const edge of edges)
        if (highlightedRelationship(edge, focused)) {
          neighbors.add(edge.source);
          neighbors.add(edge.target);
        }
      visibleEdges = displayedGraphEdges(edges, overview, density.current, value && 'node' in value ? value.node : null);
      if (value && 'edge' in value)
        visibleEdges = edges.filter((edge) => visibleEdges.includes(edge) || highlightedRelationship(edge, value));
      chart.setOption({ series: [{ id: 'media-network', data: nodeData(), links: linkData() }] });
    };
    refresh.current = () => {
      edges = activeEdges.current;
      overview = mainGraphEdges(edges);
      hideTooltip();
      updateFocus(pinned.current, true);
    };
    const render = () => {
      if (disposed) return;
      chart.setOption({
        animation: false,
        tooltip: {
          trigger: 'item',
          triggerOn: 'mousemove',
          confine: true,
          enterable: false,
          showDelay: 80,
          hideDelay: 100,
          transitionDuration: 0,
          borderWidth: 0,
          padding: 12,
          backgroundColor: dark ? '#18181b' : '#fff',
          textStyle: { color: ink, fontSize: 12 },
          extraCssText:
            'max-width:320px;white-space:normal;overflow-wrap:anywhere;line-height:1.7;box-shadow:0 4px 20px #0003;border-radius:10px;pointer-events:none;',
          formatter: (item: { dataType: string; dataIndex: number; data?: { relationship?: SimilarityEdge } }) => {
            if (item.dataType === 'edge') {
              const edge = item.data?.relationship ?? visibleEdges[item.dataIndex];
              return edge ? tooltipContent({ edge }, edges) : '';
            }
            const node = nodes[item.dataIndex];
            return node ? tooltipContent({ node: node.id }, edges) : '';
          },
        },
        series: [
          {
            id: 'media-network',
            type: 'graph',
            layout: 'none',
            // Pixel bounds match the layout: fitting must not shrink collision gaps.
            preserveAspect: 'contain',
            roam: false,
            // Keep logos fixed in pixels. ECharts 6 treats exactly zero as a
            // missing value (ratio 1); epsilon avoids that fallback.
            nodeScaleRatio: Number.EPSILON,
            // Non-'none' endpoint symbols activate ECharts' circle clipping.
            // Zero-size circles are invisible; padded images keep logos unchanged.
            edgeSymbol: ['circle', 'circle'],
            edgeSymbolSize: [0, 0],
            draggable: false,
            scaleLimit: { min: GRAPH_ZOOM_MIN, max: GRAPH_ZOOM_MAX },
            zoom: savedCamera?.zoom ?? 1,
            center: savedCamera?.center ?? null,
            ...layoutBounds(),
            emphasis: { disabled: true },
            blur: { itemStyle: { opacity: 0.18 }, lineStyle: { opacity: 0.04 }, label: { opacity: 1 } },
            label: {
              show: true,
              silent: true,
              color: ink,
              position: 'bottom',
              distance: 7,
              fontSize: 13,
              formatter: '{b}',
              lineHeight: LABEL_LINE,
              padding: [0, 3],
              borderRadius: 3,
              width: labelMaxWidth(chart.getWidth()),
              overflow: 'break',
            },
            labelLayout: { hideOverlap: true },
            data: nodeData(),
            links: linkData(),
          },
        ],
      });
    };
    render();
    updateFocus(pinned.current, true);
    setReady(true);
    const gestures = bindGraphNavigation(ref.current, {
      zoom: () => zoom,
      scale: (next, origin) => {
        chart.dispatchAction({ type: 'graphRoam', seriesId: 'media-network', zoom: next / zoom, originX: origin.x, originY: origin.y });
        zoom = next;
        zooming = true;
        chart.setOption({ series: [{ id: 'media-network', data: nodeData(), links: linkData() }] });
      },
      pan: (dx, dy) => chart.dispatchAction({ type: 'graphRoam', seriesId: 'media-network', dx, dy }),
      reset: () => {
        zoom = 1;
        zooming = false;
        chart.setOption({ series: [{ id: 'media-network', zoom: 1, center: null, data: nodeData(), links: linkData() }] });
      },
      moving: (value) => {
        if (value && !navigating) {
          hideTooltip();
          updateFocus(pinned.current);
        }
        navigating = value;
      },
      settled: () => {
        rememberCamera();
        zooming = false;
        chart.setOption({ series: [{ id: 'media-network', data: nodeData(), links: linkData() }] });
      },
    });
    navigate.current = gestures.navigate;
    // All icons are same-origin cached assets; an unavailable image keeps its
    // letter tile, never an invisible node or a circular placeholder.
    for (const node of nodes) {
      const src = localMediaIcon(node.id);
      if (!src) continue;
      const img = new Image();
      img.onload = () => {
        if (disposed) return;
        images.set(node.id, img);
        symbols.delete(node.id);
        chart.setOption({ series: [{ id: 'media-network', data: nodeData() }] });
      };
      img.src = src;
    }
    let leaveTimer: ReturnType<typeof setTimeout>;
    chart.on('mouseover', (event) => {
      clearTimeout(leaveTimer);
      if (navigating || event.dataIndex === undefined || pinned.current) return;
      // A pinned selection owns the highlights. ECharts still shows hover
      // cards for other nodes/edges without changing the graph or evidence.
      if (event.dataType === 'node') updateFocus({ node: nodes[event.dataIndex].id });
      else if (event.dataType === 'edge') {
        const edge = (event.data as { relationship?: SimilarityEdge } | null)?.relationship ?? visibleEdges[event.dataIndex];
        if (edge) updateFocus({ edge });
      }
    });
    chart.on('mouseout', () => {
      leaveTimer = setTimeout(() => updateFocus(pinned.current), 180);
    });
    chart.getZr().on('globalout', () => {
      clearTimeout(leaveTimer);
      updateFocus(pinned.current);
    });
    chart.on('click', (event) => {
      hideTooltip();
      if (navigating || event.dataIndex === undefined) return;
      if (event.dataType === 'edge') {
        const edge = (event.data as { relationship?: SimilarityEdge } | null)?.relationship ?? visibleEdges[event.dataIndex];
        if (edge) callback.current(sameGraphSelection(pinned.current, { edge }) ? null : { edge });
      } else if (event.dataType === 'node') {
        const value = { node: nodes[event.dataIndex].id };
        callback.current(sameGraphSelection(pinned.current, value) ? null : value);
      }
    });
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!disposed) {
          chart.resize();
          const nextWidth = chart.getWidth(),
            nextHeight = chart.getHeight();
          if (width === nextWidth && height === nextHeight) return;
          const series = (chart.getOption().series as { center: number[] | null }[])[0];
          const fit = refit.current;
          refit.current = false;
          if (fit) zoom = 1;
          const center = series.center && !fit ? [(series.center[0] * nextWidth) / width, (series.center[1] * nextHeight) / height] : null;
          width = nextWidth;
          height = nextHeight;
          positions = mediaGraphPositions(labelled, layoutEdges, width, Math.max(100, height), true);
          chart.setOption({
            series: [
              {
                id: 'media-network',
                ...layoutBounds(),
                ...(fit ? { zoom: 1 } : {}),
                center,
                data: nodeData(),
                links: linkData(),
                label: { fontSize: 13, width: labelMaxWidth(width) },
              },
            ],
          });
          rememberCamera();
        }
      });
    });
    observer.observe(ref.current);
    return () => {
      element.removeEventListener('pointermove', resumeTooltip, true);
      gestures.dispose();
      rememberCamera();
      disposed = true;
      navigate.current = null;
      clearTimeout(leaveTimer);
      refresh.current = null;
      cancelAnimationFrame(frame);
      observer.disconnect();
      chart.dispose();
    };
  }, [nodes, layoutEdges, camps, data, dark, onVisibleCount]);
  return (
    <div className="relative flex h-full w-full flex-col" aria-busy={nodes.length > 0 && !ready}>
      {nodes.length ? (
        <div
          key="graph-canvas"
          ref={ref}
          className="min-h-0 flex-1 w-full touch-none cursor-grab active:cursor-grabbing"
          role="img"
          aria-label={`媒體關係圖，${nodes.length} 家媒體。可拖曳整張圖、滾輪或雙指縮放；媒體相對位置固定。點選圖示固定高亮相關連線，文章可在圖表下方瀏覽。`}
        />
      ) : (
        <div key="graph-empty" className="flex h-full items-center justify-center p-8 text-center text-sm text-zinc-600 dark:text-zinc-400">
          目前沒有符合媒體篩選的資料，請調整上方藍綠分類或媒體標籤。
        </div>
      )}
      {!!nodes.length && !ready && (
        <div className="absolute inset-0">
          <MediaGraphLoading />
        </div>
      )}
      <fieldset
        aria-label="圖表視野"
        className="mr-3 mb-3 flex shrink-0 self-end overflow-hidden rounded-lg border border-zinc-200 bg-white/95 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/95"
      >
        {(
          [
            ['out', '縮小', '−'],
            ['in', '放大', '＋'],
            ['reset', '重設視野', '重設'],
          ] as const
        ).map(([action, label, text]) => (
          <button
            key={action}
            type="button"
            aria-label={label}
            title={label}
            disabled={!nodes.length}
            onClick={() => navigate.current?.(action)}
            className="min-h-11 min-w-11 px-3 text-sm hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-40 dark:hover:bg-zinc-800"
          >
            {text}
          </button>
        ))}
        <button
          type="button"
          aria-label={fullscreen ? '退出全螢幕' : '全螢幕'}
          title={fullscreen ? '退出全螢幕' : '全螢幕'}
          aria-pressed={fullscreen}
          onClick={onToggleFullscreen}
          className="min-h-11 min-w-11 border-l border-zinc-200 px-3 text-sm hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-brand-600 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={fullscreen ? 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6' : 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6'} />
          </svg>
        </button>
      </fieldset>
    </div>
  );
}
