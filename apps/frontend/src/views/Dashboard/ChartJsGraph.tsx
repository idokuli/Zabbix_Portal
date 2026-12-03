"use client";
import { useEffect, useRef, useState } from "react";
import { type AlertEvent, api, type GraphData, type Problem } from "../../app/api";
import {
  breachesFromEvents,
  ChartEmpty,
  type ChartMarker,
  SeriesChart,
} from "../../app/components/SeriesChart";
import { severityOf } from "../../app/severity";
import { PERIOD_OPTIONS } from "./shared";

const nearestPoint = (points: GraphData["series"][number]["points"], clock: number) =>
  points.reduce((best, p) => (Math.abs(p.clock - clock) < Math.abs(best.clock - clock) ? p : best));

// Problems are anchored to the graph's primary series at the nearest sampled point by clock.
// (Alert-rule events are not dots any more: SeriesChart shades the stretch beyond each rule's level.)
const buildMarkers = (
  data: GraphData,
  problems: Problem[],
  rangeFrom: number,
  nowSec: number,
): ChartMarker[] => {
  const markers: ChartMarker[] = [];
  const primary = data.series[0];
  if (primary && primary.points.length > 0) {
    for (const p of problems) {
      if (p.clock < rangeFrom || p.clock > nowSec) {
        continue;
      }
      markers.push({
        x: p.clock,
        y: nearestPoint(primary.points, p.clock).value,
        color: severityOf(p.severity).color,
        shape: "triangle",
        label: `Problem · ${p.severity_name}: ${p.name}`,
      });
    }
  }
  return markers;
};

const closestPeriodIndex = (visibleMinutes: number) => {
  let idx = 0;
  let best = Number.POSITIVE_INFINITY;
  PERIOD_OPTIONS.forEach((o, i) => {
    const diff = Math.abs(o.minutes - visibleMinutes);
    if (diff < best) {
      best = diff;
      idx = i;
    }
  });
  return idx;
};

export const ChartJsGraph = ({
  graphid,
  minutes,
  alertEvents = [],
  problems = [],
  lineColor,
  onPeriodChange,
}: {
  graphid: string;
  minutes: number;
  alertEvents?: AlertEvent[];
  problems?: Problem[];
  lineColor?: string;
  onPeriodChange?: (delta: number) => void;
}) => {
  const [data, setData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const prevGraphId = useRef("");

  useEffect(() => {
    let cancelled = false;
    // Full skeleton only when the graph itself changes; a period change refreshes in place.
    const isNewGraph = prevGraphId.current !== graphid;
    prevGraphId.current = graphid;
    if (isNewGraph) {
      setLoading(true);
      setError(false);
      setData(null);
    }
    const load = () => {
      setRefreshing(true);
      api
        .getDashboardGraphData(graphid, minutes)
        .then((res) => {
          if (!cancelled) {
            setData(res);
            setError(false);
          }
        })
        .catch(() => {
          if (!cancelled && isNewGraph) {
            setError(true);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
            setRefreshing(false);
          }
        });
    };
    load();
    const timer = setInterval(load, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [graphid, minutes]);

  if (loading) {
    return (
      <div className="h-full min-h-[170px] animate-pulse rounded-[var(--radius-md)] bg-surface-raised" />
    );
  }
  if (error) {
    return <ChartEmpty label="Failed to load data" />;
  }

  const currentIdx = PERIOD_OPTIONS.findIndex((o) => o.minutes === minutes);
  if (!data || data.series.length === 0 || data.series.every((s) => s.points.length === 0)) {
    const larger = currentIdx >= 0 ? PERIOD_OPTIONS.slice(currentIdx + 1, currentIdx + 4) : [];
    return (
      <ChartEmpty
        label={`No data in the last ${PERIOD_OPTIONS[currentIdx]?.label ?? `${minutes} min`}`}
        action={
          onPeriodChange && larger.length > 0 ? (
            <div className="mt-1 flex flex-wrap justify-center gap-1.5">
              {larger.map((o, i) => (
                <button
                  key={o.label}
                  type="button"
                  onClick={() => onPeriodChange(i + 1)}
                  className="cursor-pointer rounded-full border border-border px-2.5 py-0.5 text-xs text-text-muted hover:bg-surface-raised hover:text-text"
                >
                  {o.label}
                </button>
              ))}
            </div>
          ) : undefined
        }
      />
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  return (
    <SeriesChart
      series={data.series.map((s) => ({
        id: s.itemid,
        name: s.name,
        units: s.units,
        points: s.points,
        thresholds: s.thresholds,
      }))}
      minutes={minutes}
      markers={buildMarkers(data, problems, nowSec - minutes * 60, nowSec)}
      breaches={breachesFromEvents(
        alertEvents,
        data.series.map((s) => s.itemid),
        nowSec - minutes * 60,
        nowSec,
      )}
      lineColor={lineColor}
      refreshing={refreshing}
      onZoomRange={(visible) => {
        const idx = closestPeriodIndex(visible);
        if (onPeriodChange && currentIdx !== -1 && idx !== currentIdx) {
          onPeriodChange(idx - currentIdx);
        }
      }}
    />
  );
};
