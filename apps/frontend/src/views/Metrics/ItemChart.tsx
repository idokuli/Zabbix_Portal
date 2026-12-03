"use client";
import { useEffect, useRef, useState } from "react";
import { type AlertEvent, api, type ItemHistory } from "../../app/api";
import { breachesFromEvents, ChartEmpty, SeriesChart } from "../../app/components/SeriesChart";
import { PERIOD_OPTIONS } from "./shared";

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

export const ItemChart = ({
  itemid,
  minutes,
  alertEvents = [],
  lineColor,
  onPeriodChange,
}: {
  itemid: string;
  minutes: number;
  alertEvents?: AlertEvent[];
  lineColor?: string;
  onPeriodChange?: (delta: number) => void;
}) => {
  const [data, setData] = useState<ItemHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const prevItemId = useRef("");

  useEffect(() => {
    let cancelled = false;
    const isNewItem = prevItemId.current !== itemid;
    prevItemId.current = itemid;
    if (isNewItem) {
      setLoading(true);
      setData(null);
    }
    const load = () => {
      setRefreshing(true);
      api
        .getItemHistory(itemid, minutes)
        .then((res) => {
          if (!cancelled) {
            setData(res);
          }
        })
        .catch(() => {
          if (!cancelled && isNewItem) {
            setData(null);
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
  }, [itemid, minutes]);

  if (loading) {
    return (
      <div className="h-full min-h-[170px] animate-pulse rounded-[var(--radius-md)] bg-surface-raised" />
    );
  }

  const currentIdx = PERIOD_OPTIONS.findIndex((o) => o.minutes === minutes);
  if (!data || data.history.length === 0) {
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
      series={[
        {
          id: itemid,
          name: data.item_name,
          units: data.units,
          points: data.history,
          thresholds: data.thresholds,
        },
      ]}
      minutes={minutes}
      breaches={breachesFromEvents(alertEvents, [itemid], nowSec - minutes * 60, nowSec)}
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
