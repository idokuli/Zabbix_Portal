"use client";
import {
  CategoryScale,
  Chart as ChartJS,
  type ChartOptions,
  Tooltip as ChartTooltip,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
} from "chart.js";
import ZoomPlugin from "chartjs-plugin-zoom";
import { type ReactNode, useEffect, useRef } from "react";
import { Line } from "react-chartjs-2";
import { cn } from "@/lib/utils";
import type { AlertEvent, SeriesThreshold } from "../api";
import { useThemeMode } from "../context/ThemeContext";
import { formatAxisTick, formatDateTime, formatDateTimeCompact, formatTime } from "../datetime";
import { severityOf } from "../severity";
import { formatSizeValue, isByteUnit } from "../utils";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ChartTooltip,
  Filler,
  ZoomPlugin,
);

// One accent per series; the first is the "headline" series and the only one with an area fill.
const SERIES_COLORS = ["#378ADD", "#EF9F27", "#1D9E75", "#7F77DD", "#D85A30", "#D4537E"];

export type ChartSeries = {
  id: string;
  name: string;
  units: string;
  points: Array<{ clock: number; value: number }>;
  thresholds?: SeriesThreshold[];
};

export type ChartMarker = {
  x: number;
  y: number;
  color: string;
  shape: "circle" | "triangle";
  label: string;
};

// An alert rule's level on one series: the graph shades the stretch where the value was beyond it
// (between the line and the level), so an alert reads as "for how long, and by how much" instead
// of a dot at the moment it fired.
export type ChartBreach = {
  seriesId: string;
  operator: ">" | "<" | ">=" | "<=";
  threshold: number;
  color: string;
};

const BREACH_OPERATORS = new Set([">", "<", ">=", "<="]);
const LABEL_MIN_WIDTH = 24; // px a shaded stretch must span to be worth a value label
const MAX_BREACH_LABELS = 3;

// One breach per alert rule that fired on a charted item inside the visible range. The rule's own
// operator/threshold come with each event, so no extra request is needed. Text-match rules
// (contains / !contains) have no numeric level and are skipped.
export const breachesFromEvents = (
  events: AlertEvent[],
  seriesIds: string[],
  rangeFrom: number,
  nowSec: number,
): ChartBreach[] => {
  const byRule = new Map<number, AlertEvent>();
  for (const e of events) {
    if (
      !seriesIds.includes(e.item_id) ||
      !BREACH_OPERATORS.has(e.operator) ||
      e.fired_at < rangeFrom ||
      e.fired_at > nowSec
    ) {
      continue;
    }
    const seen = byRule.get(e.rule_id);
    if (!seen || e.fired_at > seen.fired_at) {
      byRule.set(e.rule_id, e);
    }
  }
  return [...byRule.values()].map((e) => ({
    seriesId: e.item_id,
    operator: e.operator as ChartBreach["operator"],
    threshold: e.threshold,
    color: severityOf(e.severity).color,
  }));
};

// How far past the rule's level a value is: positive means the rule would be firing.
const breachExcess = (b: ChartBreach, value: number) =>
  b.operator === ">" || b.operator === ">=" ? value - b.threshold : b.threshold - value;

// Rate and size units get scaled to something readable (4,000,000 bps -> 4 Mbps);
// everything else keeps its own unit text.
export const formatChartValue = (v: number | null, units: string): string => {
  if (v === null) {
    return "—";
  }
  const abs = Math.abs(v);
  if (units === "%") {
    return `${Number(v.toFixed(abs < 10 ? 2 : 1))}%`;
  }
  if (units === "bps") {
    if (abs >= 1e9) {
      return `${Number((v / 1e9).toFixed(2))} Gbps`;
    }
    if (abs >= 1e6) {
      return `${Number((v / 1e6).toFixed(2))} Mbps`;
    }
    if (abs >= 1e3) {
      return `${Number((v / 1e3).toFixed(1))} kbps`;
    }
    return `${Number(v.toFixed(0))} bps`;
  }
  if (isByteUnit(units)) {
    return formatSizeValue(v, units);
  }
  const u = units ? ` ${units}` : "";
  if (abs >= 1e6) {
    return `${Number((v / 1e6).toFixed(2))}M${u}`;
  }
  if (abs >= 1e3) {
    return `${Number((v / 1e3).toFixed(1))}K${u}`;
  }
  return `${Number(v.toFixed(2))}${u}`;
};

const stats = (points: ChartSeries["points"]) => {
  if (points.length === 0) {
    return null;
  }
  const vals = points.map((p) => p.value);
  return {
    last: vals[vals.length - 1] as number,
    min: Math.min(...vals),
    max: Math.max(...vals),
    avg: vals.reduce((a, b) => a + b, 0) / vals.length,
  };
};

// Capacity metrics (disk, volumes) don't spike and recover — they step up and stay. They get a
// different treatment: used/free bar, stepped line on a fitted axis, and a days-until-full estimate.
const CAPACITY_NAME_RE = /disk|space|storage|filesystem|inode|volume|partition/i;
const FORECAST_MIN_SPAN_MIN = 60;

export type ChartMode = "line" | "capacity";

const detectMode = (series: ChartSeries[]): ChartMode => {
  const s = series[0];
  return series.length === 1 && s?.units === "%" && CAPACITY_NAME_RE.test(s.name)
    ? "capacity"
    : "line";
};

// Least-squares slope in units/day, or null with too few points.
const slopePerDay = (points: ChartSeries["points"]): number | null => {
  const first = points[0];
  if (!first || points.length < 3) {
    return null;
  }
  const n = points.length;
  const xs = points.map((p) => (p.clock - first.clock) / 86400);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = points.reduce((a, p) => a + p.value, 0) / n;
  let num = 0;
  let den = 0;
  points.forEach((p, i) => {
    num += ((xs[i] as number) - mx) * (p.value - my);
    den += ((xs[i] as number) - mx) ** 2;
  });
  return den === 0 ? 0 : num / den;
};

const spanMinutes = (points: ChartSeries["points"]) => {
  const first = points[0];
  const last = points[points.length - 1];
  return first && last ? (last.clock - first.clock) / 60 : 0;
};

// Growth in %/day over the visible window plus a days-until-full estimate; needs >= 1 h of history.
const capacityForecast = (points: ChartSeries["points"]) => {
  const last = points[points.length - 1];
  const perDay = slopePerDay(points);
  if (!last || perDay === null || spanMinutes(points) < FORECAST_MIN_SPAN_MIN) {
    return { tooShort: true as const };
  }
  const daysToFull = perDay > 0.01 ? (100 - last.value) / perDay : null;
  return { tooShort: false as const, perDay, daysToFull };
};

const TREND_MIN_SPAN_MIN = 5;
const TREND_STABLE_FRACTION = 0.05;

// Direction and total change over the visible window. "Stable" means the total drift is under
// 5% of the average level, so ordinary noise doesn't read as a trend.
const seriesTrend = (points: ChartSeries["points"]) => {
  const span = spanMinutes(points);
  const perDay = slopePerDay(points);
  if (perDay === null || span < TREND_MIN_SPAN_MIN) {
    return null;
  }
  const mean = points.reduce((a, p) => a + p.value, 0) / points.length;
  const drift = perDay * (span / 1440);
  const flat = Math.abs(drift) < TREND_STABLE_FRACTION * Math.max(Math.abs(mean), 1e-9);
  return {
    dir: flat ? ("flat" as const) : drift > 0 ? ("up" as const) : ("down" as const),
    change: Math.abs(drift),
  };
};

const formatSpan = (m: number) =>
  m < 60
    ? `${Math.round(m)} min`
    : m < 1440
      ? `${Math.round(m / 60)} h`
      : `${Math.round(m / 1440)} d`;

const usedColor = (pct: number) =>
  pct >= 90 ? "var(--ov-danger)" : pct >= 75 ? "var(--ov-warning)" : "var(--ov-success)";

const formatDays = (d: number) =>
  d < 1 ? "under a day" : d < 60 ? `${Math.round(d)} days` : `${Math.round(d / 30)} months`;

type FillCtx = {
  chart: { ctx: CanvasRenderingContext2D; chartArea?: { top: number; bottom: number } };
};

const areaFill = (color: string) => (context: FillCtx) => {
  const { ctx, chartArea } = context.chart;
  if (!chartArea) {
    return `${color}20`;
  }
  const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  g.addColorStop(0, `${color}38`);
  g.addColorStop(1, `${color}00`);
  return g;
};

// Gap breaks, alert-threshold lines and cross-graph hover sync are one switchable bundle so they can
// be compared against the plain chart: add ?extras=off to the page URL to turn them all off.
const chartExtrasEnabled = () =>
  typeof window === "undefined" ||
  new URLSearchParams(window.location.search).get("extras") !== "off";

const SYNC_EVENT = "series-chart-hover";
const GAP_FACTOR = 3;

// A host that stops reporting leaves a hole; without a break the line just joins across it and
// "no data" looks like "flat". Insert a null point wherever the spacing exceeds 3x the typical interval.
const withGaps = (points: ChartSeries["points"]): Array<{ x: number; y: number | null }> => {
  const out: Array<{ x: number; y: number | null }> = [];
  if (points.length < 3) {
    return points.map((p) => ({ x: p.clock, y: p.value }));
  }
  const deltas = points.slice(1).map((p, i) => p.clock - (points[i] as { clock: number }).clock);
  const median = [...deltas].sort((a, b) => a - b)[Math.floor(deltas.length / 2)] as number;
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (prev && median > 0 && p.clock - prev.clock > median * GAP_FACTOR) {
      out.push({ x: prev.clock + median, y: null });
    }
    out.push({ x: p.clock, y: p.value });
  });
  return out;
};

// Vertical hairline under the cursor, or at the time another graph is being hovered.
const crosshairPlugin = (color: string, textColor: string, getSyncX: () => number | null) => ({
  id: "crosshair",
  afterDatasetsDraw: (chart: ChartJS) => {
    const { ctx, chartArea, scales } = chart;
    if (!chartArea) {
      return;
    }
    const el = (chart.tooltip?.getActiveElements() ?? [])[0]?.element;
    const syncX = getSyncX();
    const syncPx = syncX !== null && scales.x ? scales.x.getPixelForValue(syncX) : null;
    const px = el ? el.x : syncPx;
    if (px === null || px < chartArea.left || px > chartArea.right) {
      return;
    }
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, chartArea.top);
    ctx.lineTo(px, chartArea.bottom);
    ctx.stroke();
    if (!el && syncX !== null) {
      ctx.setLineDash([]);
      ctx.fillStyle = textColor;
      ctx.font = "10px sans-serif";
      ctx.textAlign = px > chartArea.right - 50 ? "right" : "left";
      ctx.fillText(
        formatTime(syncX),
        px + (ctx.textAlign === "right" ? -4 : 4),
        chartArea.top + 10,
      );
    }
    ctx.restore();
  },
});

// Dashed line at each trigger level, so you can see how close a metric is to alerting.
const thresholdPlugin = (thresholds: SeriesThreshold[], units: string) => ({
  id: "thresholds",
  afterDatasetsDraw: (chart: ChartJS) => {
    const { ctx, chartArea, scales } = chart;
    if (!chartArea || !scales.y) {
      return;
    }
    for (const t of thresholds) {
      const y = scales.y.getPixelForValue(t.value);
      if (y < chartArea.top || y > chartArea.bottom) {
        continue;
      }
      const color = severityOf(t.severity).color;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(chartArea.left, y);
      ctx.lineTo(chartArea.right, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = "10px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(
        `trigger ${t.operator} ${formatChartValue(t.value, units)}`,
        chartArea.right - 2,
        y - 4,
      );
      ctx.restore();
    }
  },
});

// Shades each stretch where a series was beyond an alert rule's level, between the line and the
// level, and labels the worst value of the stretch. Drawn before the datasets so the line stays on
// top; the dashed level and its label are drawn after.
const breachPlugin = (breaches: ChartBreach[], series: ChartSeries[]) => ({
  id: "alertBreaches",
  beforeDatasetsDraw: (chart: ChartJS) => {
    const { ctx, chartArea, scales } = chart;
    if (!chartArea || !scales.x || !scales.y) {
      return;
    }
    const xs = scales.x;
    const ys = scales.y;
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      chartArea.left,
      chartArea.top,
      chartArea.right - chartArea.left,
      chartArea.bottom - chartArea.top,
    );
    ctx.clip();
    for (const b of breaches) {
      const target = series.find((s) => s.id === b.seriesId);
      const pts = target?.points ?? [];
      const unit = target?.units ?? "";
      if (pts.length < 2) {
        continue;
      }
      const ty = ys.getPixelForValue(b.threshold);
      const deltas = pts.slice(1).map((p, i) => p.clock - (pts[i] as { clock: number }).clock);
      const median = [...deltas].sort((a, c) => a - c)[Math.floor(deltas.length / 2)] as number;
      const maxGap = median * GAP_FACTOR;
      let run: Array<[number, number]> = [];
      let worst: { x: number; y: number; value: number; excess: number } | null = null;
      // Every stretch is shaded, but a noisy series hovering around the level makes dozens of
      // tiny ones — so only the widest few get a value label, or the labels pile up.
      const labels: Array<{ x: number; y: number; value: number; excess: number }> = [];
      const flush = () => {
        if (run.length >= 1) {
          const first = run[0] as [number, number];
          const last = run[run.length - 1] as [number, number];
          ctx.beginPath();
          ctx.moveTo(first[0], first[1]);
          for (const [x, y] of run.slice(1)) {
            ctx.lineTo(x, y);
          }
          ctx.lineTo(last[0], ty);
          ctx.lineTo(first[0], ty);
          ctx.closePath();
          ctx.fillStyle = b.color;
          ctx.globalAlpha = 0.34;
          ctx.fill();
          ctx.globalAlpha = 1;
          if (worst && last[0] - first[0] >= LABEL_MIN_WIDTH) {
            labels.push(worst);
          }
        }
        run = [];
        worst = null;
      };
      pts.forEach((p, i) => {
        const prev = pts[i - 1];
        const joined = !!prev && p.clock - prev.clock <= maxGap;
        if (!joined) {
          flush();
        }
        const px = xs.getPixelForValue(p.clock);
        const py = ys.getPixelForValue(p.value);
        const ex = breachExcess(b, p.value);
        const prevEx = prev ? breachExcess(b, prev.value) : 0;
        // Where the line crosses the rule's level between the previous point and this one.
        const crossX = prev
          ? xs.getPixelForValue(prev.clock + (p.clock - prev.clock) * (prevEx / (prevEx - ex)))
          : px;
        if (ex > 0) {
          if (run.length === 0 && joined && prevEx <= 0) {
            run.push([crossX, ty]);
          }
          run.push([px, py]);
          if (!worst || ex > worst.excess) {
            worst = { x: px, y: py, value: p.value, excess: ex };
          }
        } else if (run.length > 0) {
          if (joined) {
            run.push([crossX, ty]);
          }
          flush();
        }
      });
      flush();
      const above = b.operator === ">" || b.operator === ">=";
      ctx.fillStyle = b.color;
      ctx.font = "600 10px sans-serif";
      ctx.textAlign = "center";
      for (const l of labels.sort((a, c) => c.excess - a.excess).slice(0, MAX_BREACH_LABELS)) {
        const wantY = above ? l.y - 5 : l.y + 13;
        ctx.fillText(
          formatChartValue(l.value, unit),
          l.x,
          Math.min(Math.max(wantY, chartArea.top + 10), chartArea.bottom - 3),
        );
      }
    }
    ctx.restore();
  },
  afterDatasetsDraw: (chart: ChartJS) => {
    const { ctx, chartArea, scales } = chart;
    if (!chartArea || !scales.y) {
      return;
    }
    const drawn = new Set<string>();
    for (const b of breaches) {
      const key = `${b.operator}${b.threshold}`;
      const y = scales.y.getPixelForValue(b.threshold);
      if (drawn.has(key) || y < chartArea.top || y > chartArea.bottom) {
        continue;
      }
      drawn.add(key);
      const units = series.find((s) => s.id === b.seriesId)?.units ?? "";
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(chartArea.left, y);
      ctx.lineTo(chartArea.right, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = b.color;
      ctx.font = "10px sans-serif";
      ctx.textAlign = "right";
      // Below the line: the trigger-level label from thresholdPlugin sits above its own line.
      ctx.fillText(
        `alert rule ${b.operator} ${formatChartValue(b.threshold, units)}`,
        chartArea.right - 2,
        y + 12,
      );
      ctx.restore();
    }
  },
});

const Stat = ({ label, value }: { label: string; value: string }) => (
  <span className="whitespace-nowrap">
    {label} <b className="font-medium tabular-nums text-text">{value}</b>
  </span>
);

export const SeriesChart = ({
  series,
  minutes,
  markers = [],
  breaches = [],
  lineColor,
  refreshing = false,
  onZoomRange,
  chartMode,
}: {
  series: ChartSeries[];
  minutes: number;
  markers?: ChartMarker[];
  breaches?: ChartBreach[];
  lineColor?: string;
  refreshing?: boolean;
  onZoomRange?: (visibleMinutes: number) => void;
  chartMode?: ChartMode;
}) => {
  const { mode } = useThemeMode();
  const isDark = mode === "dark";
  // biome-ignore lint/suspicious/noExplicitAny: chartjs-plugin-zoom resetZoom ref
  const chartRef = useRef<any>(null);
  const extras = chartExtrasEnabled();
  const sourceId = useRef(Math.random().toString(36).slice(2));
  const syncX = useRef<number | null>(null);

  const plotRef = useRef<HTMLDivElement>(null);

  // Tell the other graphs which moment is being hovered so they can draw the same time marker.
  useEffect(() => {
    const el = plotRef.current;
    if (!extras || !el) {
      return;
    }
    const broadcast = (clientX: number | null) => {
      const chart = chartRef.current;
      const area = chart?.chartArea;
      const rect = chart?.canvas?.getBoundingClientRect();
      let x: number | null = null;
      if (clientX !== null && area && rect) {
        const px = clientX - rect.left;
        x =
          px >= area.left && px <= area.right
            ? (chart.scales.x.getValueForPixel(px) ?? null)
            : null;
      }
      window.dispatchEvent(
        new CustomEvent(SYNC_EVENT, { detail: { x, source: sourceId.current } }),
      );
    };
    const move = (e: MouseEvent) => broadcast(e.clientX);
    const leave = () => broadcast(null);
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    return () => {
      el.removeEventListener("mousemove", move);
      el.removeEventListener("mouseleave", leave);
    };
  }, [extras]);

  useEffect(() => {
    if (!extras) {
      return;
    }
    const onSync = (e: Event) => {
      const d = (e as CustomEvent<{ x: number | null; source: string }>).detail;
      if (d.source === sourceId.current) {
        return;
      }
      syncX.current = d.x;
      chartRef.current?.draw();
    };
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, [extras]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: minutes is a deliberate re-run trigger, not read in the body
  useEffect(() => {
    chartRef.current?.resetZoom();
  }, [minutes]);

  const tick = isDark ? "#8a8a8a" : "#6b6b6b";
  const grid = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.07)";
  const surface = isDark ? "#141414" : "#ffffff";

  const nowSec = Math.floor(Date.now() / 1000);
  const rangeFrom = nowSec - minutes * 60;
  const colors = series.map((_, i) =>
    i === 0 && lineColor ? lineColor : (SERIES_COLORS[i % SERIES_COLORS.length] as string),
  );
  const head = series[0];
  const headStats = head ? stats(head.points) : null;
  const units = head?.units ?? "";
  const nonNegative = units === "%" || units === "bps";
  const capacity = (chartMode ?? detectMode(series)) === "capacity";
  const thresholds = extras ? (head?.thresholds ?? []) : [];
  const activeBreaches = extras ? breaches : [];
  const levels = [...thresholds.map((t) => t.value), ...activeBreaches.map((b) => b.threshold)];
  // The level line is always drawn (it shows how close the value is); the legend entry only
  // makes sense when some stretch of the visible data actually crossed a level.
  const shadedBreaches = activeBreaches.filter((b) =>
    series.find((s) => s.id === b.seriesId)?.points.some((p) => breachExcess(b, p.value) > 0),
  );
  const forecast = capacity && head ? capacityForecast(head.points) : null;
  const trend = !capacity && head ? seriesTrend(head.points) : null;
  const showBar = units === "%" && !!headStats;

  const data = {
    datasets: [
      ...series.map((s, i) => ({
        label: s.name,
        data: extras ? withGaps(s.points) : s.points.map((p) => ({ x: p.clock, y: p.value })),
        borderColor: colors[i] as string,
        backgroundColor: i === 0 ? areaFill(colors[i] as string) : "transparent",
        fill: i === 0,
        borderWidth: i === 0 ? 2 : 1.5,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: colors[i] as string,
        pointHoverBorderColor: surface,
        pointHoverBorderWidth: 2,
        tension: capacity ? 0 : 0.25,
        stepped: capacity,
        spanGaps: !extras,
      })),
      ...(markers.length > 0
        ? [
            {
              label: "__markers",
              data: markers.map((m) => ({ x: m.x, y: m.y })),
              showLine: false,
              fill: false,
              pointStyle: markers.map((m) => m.shape),
              pointRadius: 5,
              pointHoverRadius: 7,
              pointBackgroundColor: markers.map((m) => m.color),
              pointBorderColor: surface,
              pointBorderWidth: 1.5,
              borderColor: "transparent",
              backgroundColor: "transparent",
            },
          ]
        : []),
    ],
  };

  const options: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 200 },
    interaction: { mode: "nearest", intersect: false, axis: "x" },
    plugins: {
      legend: { display: false },
      zoom: {
        zoom: {
          wheel: { enabled: true },
          pinch: { enabled: true },
          mode: "x",
          onZoomComplete: ({ chart }) => {
            const x = chart.scales.x;
            if (x) {
              onZoomRange?.((x.max - x.min) / 60);
            }
          },
        },
        pan: { enabled: true, mode: "x" },
      },
      tooltip: {
        backgroundColor: isDark ? "#1c1c1c" : "#ffffff",
        borderColor: isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.14)",
        borderWidth: 1,
        padding: 9,
        cornerRadius: 6,
        titleColor: tick,
        bodyColor: isDark ? "#f2f2f2" : "#1a1a1a",
        titleFont: { size: 10, weight: "normal" },
        bodyFont: { size: 11 },
        displayColors: series.length > 1,
        boxWidth: 8,
        boxHeight: 2,
        callbacks: {
          title: (items) => {
            const raw = items[0]?.raw as { x: number } | undefined;
            if (!raw) {
              return "";
            }
            return minutes >= 1440 ? formatDateTime(raw.x) : formatTime(raw.x);
          },
          afterBody: (items) => {
            const item = items[0];
            const y = (item?.raw as { y: number | null } | undefined)?.y;
            const seriesId = item ? series[item.datasetIndex]?.id : undefined;
            if (y === null || y === undefined || seriesId === undefined) {
              return [];
            }
            return activeBreaches
              .filter((b) => b.seriesId === seriesId && breachExcess(b, y) > 0)
              .map(
                (b) => `Beyond alert rule ${b.operator} ${formatChartValue(b.threshold, units)}`,
              );
          },
          label: (ctx) => {
            if (ctx.dataset.label === "__markers") {
              return ` ${markers[ctx.dataIndex]?.label ?? ""}`;
            }
            const name = series.length > 1 ? `${ctx.dataset.label}: ` : "";
            return ` ${name}${formatChartValue(ctx.parsed.y, units)}`;
          },
        },
      },
    },
    scales: {
      x: {
        type: "linear",
        min: rangeFrom,
        max: nowSec,
        grid: { display: false },
        border: { display: false },
        ticks: {
          maxTicksLimit: 5,
          color: tick,
          font: { size: 10 },
          maxRotation: 0,
          callback: (v) => formatAxisTick(Number(v), minutes),
        },
      },
      y: {
        // Capacity: fit the axis to the data (a 0–100% axis flattens slow growth), cap at 100%.
        ...(capacity ? { grace: "20%", max: 100 } : nonNegative ? { suggestedMin: 0 } : {}),
        // Keep trigger levels inside the visible range so the alert line is never off-screen.
        ...(levels.length > 0
          ? {
              suggestedMax: Math.max(...levels) * 1.03,
              suggestedMin: Math.min(...levels),
            }
          : {}),
        grid: { color: grid, drawTicks: false },
        border: { display: false },
        ticks: {
          maxTicksLimit: 4,
          color: tick,
          font: { size: 10 },
          padding: 8,
          callback: (v) => (typeof v === "number" ? formatChartValue(v, units) : v),
        },
      },
    },
  };

  return (
    <div
      className={cn(
        "flex h-full min-h-[170px] flex-col gap-2 transition-opacity",
        refreshing && "opacity-70",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-2xl font-medium leading-none tabular-nums text-text">
          {formatChartValue(headStats?.last ?? null, units)}
        </span>
        {headStats && capacity && (
          <span className="flex gap-3 text-xs text-text-muted">
            <Stat label="used" value={formatChartValue(headStats.last, units)} />
            <Stat label="free" value={formatChartValue(100 - headStats.last, units)} />
          </span>
        )}
        {headStats && !capacity && (
          <span className="flex gap-3 text-xs text-text-muted">
            <Stat label="min" value={formatChartValue(headStats.min, units)} />
            <Stat label="avg" value={formatChartValue(headStats.avg, units)} />
            <Stat label="max" value={formatChartValue(headStats.max, units)} />
          </span>
        )}
      </div>

      {(showBar || trend) && headStats && (
        <div>
          {showBar && (
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-raised">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${Math.min(headStats.last, 100)}%`,
                  backgroundColor: usedColor(headStats.last),
                }}
              />
            </div>
          )}
          <p className={cn("text-xs text-text-muted", showBar && "mt-1.5")}>
            {capacity
              ? forecast === null || forecast.tooShort
                ? "Pick a range of 1 h or more to estimate when it fills up"
                : forecast.daysToFull === null
                  ? "Stable — not growing over this range"
                  : `Full in about ${formatDays(forecast.daysToFull)} at +${Number(forecast.perDay.toFixed(2))}%/day`
              : trend?.dir === "flat"
                ? `Stable over the last ${formatSpan(minutes)}`
                : trend
                  ? `${trend.dir === "up" ? "Up" : "Down"} ${formatChartValue(trend.change, units)} over the last ${formatSpan(minutes)}`
                  : ""}
          </p>
        </div>
      )}

      <div ref={plotRef} className="relative min-h-[90px] flex-1">
        <Line
          ref={chartRef}
          data={data}
          options={options}
          plugins={[
            crosshairPlugin(isDark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.3)", tick, () =>
              extras ? syncX.current : null,
            ),
            ...(extras && thresholds.length > 0 ? [thresholdPlugin(thresholds, units)] : []),
            ...(activeBreaches.length > 0 ? [breachPlugin(activeBreaches, series)] : []),
          ]}
          onDoubleClick={() => chartRef.current?.resetZoom()}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-text-muted">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {shadedBreaches.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <i
                className="inline-block h-2 w-3 rounded-[2px]"
                style={{ backgroundColor: shadedBreaches[0]?.color, opacity: 0.45 }}
              />
              Beyond alert rule
            </span>
          )}
          {series.map((s, i) => (
            <span key={s.id} className="inline-flex items-center gap-1.5">
              <i
                className="inline-block h-0.5 w-2.5 rounded-full"
                style={{ backgroundColor: colors[i] }}
              />
              {s.name}
              {series.length > 1 && (
                <b className="font-medium tabular-nums text-text">
                  {formatChartValue(stats(s.points)?.last ?? null, s.units)}
                </b>
              )}
            </span>
          ))}
        </span>
        <span className="inline-flex items-center gap-1.5 text-text-faint">
          {formatDateTimeCompact(rangeFrom)} → {formatDateTimeCompact(nowSec)}
          <i
            className={cn(
              "inline-block size-1.5 rounded-full",
              refreshing ? "animate-pulse bg-warning" : "bg-success",
            )}
          />
        </span>
      </div>
    </div>
  );
};

export const ChartEmpty = ({ label, action }: { label: string; action?: ReactNode }) => (
  <div className="flex h-full min-h-[170px] flex-col items-center justify-center gap-2 p-4 text-center">
    <p className="text-sm font-medium text-text-muted">{label}</p>
    <p className="max-w-[240px] text-xs text-text-faint">
      No recordings in this window. Try a wider range to find when data was last collected.
    </p>
    {action}
  </div>
);
