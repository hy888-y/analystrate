/* TradingView lightweight-charts (Apache-2.0, github.com/tradingview/lightweight-charts):
   price area + one dot per day of analyst calls; target lines only for the analysts the user picks. */
import { useEffect, useRef, useState } from 'react';
import { useComputedColorScheme } from '@mantine/core';
import { createChart, type IChartApi, type ISeriesApi, type Time } from 'lightweight-charts';
import type { Rec } from '../api';
import { signedPct } from '../format';
import { GRADE_RAW } from './ui';
import { snapToTradingDay } from '../utils/snap';

export type Range = '6M' | '1Y' | '3Y' | 'All';

/** Each analyst's latest call on the stock, if it is still open and has a target. */
export function openTargets(calls: Rec[]): Rec[] {
  const seen = new Set<number>();
  const out: Rec[] = [];
  [...calls].sort((a, b) => (a.report_date < b.report_date ? 1 : -1)).forEach((c) => {
    if (seen.has(c.analyst_id)) return;
    seen.add(c.analyst_id);
    if (c.status === 'in_window' && c.target_chart) out.push(c);
  });
  return out;
}

/** Compact target picker: nothing is drawn until an analyst is selected. */
export function TargetsStrip({ calls, price, selected, onToggle, onClear }: {
  calls: Rec[]; price: number | null; selected: number[]; onToggle: (analystId: number) => void; onClear: () => void;
}) {
  const open = openTargets(calls).sort((a, b) => b.target_chart! - a.target_chart!);
  if (!open.length || price === null) return null;
  const tps = open.map((c) => c.target_chart!);
  const avgTp = tps.reduce((a, b) => a + b, 0) / tps.length;
  const up = (v: number) => (v / price - 1) * 100;
  return (
    <div className="tps">
      <div className="tps-sum">
        <span><span className="tps-k">Open targets</span> <b>{open.length}</b></span>
        <span><span className="tps-k">Average</span> <b className="num">{avgTp.toFixed(3)}</b> <span className={`num ${up(avgTp) >= 0 ? 'up' : 'dn'}`}>{signedPct(up(avgTp))}</span></span>
        <span><span className="tps-k">Range</span> <b className="num">{Math.min(...tps).toFixed(3)} – {Math.max(...tps).toFixed(3)}</b></span>
        <span className="tps-hint">{selected.length ? <button type="button" className="tps-clear" onClick={onClear}>Hide all targets</button> : 'Select an analyst to show their target on the chart'}</span>
      </div>
      <div className="tps-chips">
        {open.map((c) => {
          const on = selected.includes(c.analyst_id);
          const color = on ? pickColor(selected.indexOf(c.analyst_id)) : (GRADE_RAW[c.grade] ?? GRADE_RAW.N);
          return (
            <button key={c.id} type="button" className={`tps-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onToggle(c.analyst_id)}
              style={on ? { borderColor: color, background: `${color}14` } : undefined}>
              <i style={{ background: color }} />
              <span className="nm">{c.analyst}</span>
              {on && <b className="num">{c.target_chart!.toFixed(3)} <span className={up(c.target_chart!) >= 0 ? 'up' : 'dn'}>{signedPct(up(c.target_chart!))}</span></b>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const DAYS: Record<Range, number> = { '6M': 183, '1Y': 365, '3Y': 1095, All: 99999 };
const RATING_C: Record<string, string> = { BUY: '#089981', HOLD: '#787B86', SELL: '#F23645' };
const PICK_C = ['#2563EB', '#D97706', '#7C3AED', '#DB2777', '#0891B2', '#65A30D'];
export const pickColor = (i: number) => PICK_C[i % PICK_C.length];

/** Majority rating of the calls made on one day (ties → HOLD). */
function dayRating(cs: Rec[]): string {
  const n = { BUY: 0, HOLD: 0, SELL: 0 } as Record<string, number>;
  cs.forEach((c) => { n[c.rating] = (n[c.rating] ?? 0) + 1; });
  if (n.BUY > n.SELL && n.BUY >= n.HOLD) return 'BUY';
  if (n.SELL > n.BUY && n.SELL >= n.HOLD) return 'SELL';
  return 'HOLD';
}

export interface Bar { time: string; value: number; open?: number | null; high?: number | null; low?: number | null }

const TV = { up: '#089981', down: '#F23645', ema10: '#2962FF', ema50: '#F5A623' };

function ema(bars: Bar[], n: number) {
  const k = 2 / (n + 1);
  let e: number | null = null;
  return bars.map((b, i) => {
    e = e === null ? b.value : b.value * k + e * (1 - k);
    return { time: b.time as Time, value: e, ok: i >= n - 1 };
  }).filter((x) => x.ok).map(({ time, value }) => ({ time, value }));
}

interface Legend { t: string; o: number | null; h: number | null; l: number | null; c: number; chg: number | null; e10: number | null; e50: number | null }

export function PriceChart({ prices, calls, range, targets = [], focusIds = [] }: {
  prices: Bar[]; calls: Rec[]; range: Range; targets?: Rec[]; focusIds?: number[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | ISeriesApi<'Area'> | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; calls: Rec[] } | null>(null);
  const [legend, setLegend] = useState<Legend | null>(null);
  const dark = useComputedColorScheme('light') === 'dark';
  const focusKey = focusIds.join(',');
  const hasOhlc = prices.length > 0 && prices.filter((p) => p.open != null).length > prices.length * 0.5;

  useEffect(() => {
    if (!box.current || !prices.length) return;
    const grid = dark ? '#1A2538' : '#F0F3FA';
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { color: dark ? '#111A2B' : '#FFFFFF' }, textColor: dark ? '#8B9AB3' : '#131722', fontFamily: '-apple-system, "Trebuchet MS", Roboto, Ubuntu, sans-serif', fontSize: 11 },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: dark ? '#22304A' : '#E0E3EB', scaleMargins: { top: 0.14, bottom: 0.08 } },
      timeScale: { borderColor: dark ? '#22304A' : '#E0E3EB', rightOffset: 6, barSpacing: 6 },
      crosshair: { mode: 0, vertLine: { color: '#9598A1', style: 3, labelBackgroundColor: '#131722' }, horzLine: { color: '#9598A1', style: 3, labelBackgroundColor: '#131722' } },
    });

    // price: real candlesticks when open/high/low are stored, otherwise a close-price area
    const closeFmt = { type: 'price' as const, precision: 3, minMove: 0.001 };
    let series: ISeriesApi<'Candlestick'> | ISeriesApi<'Area'>;
    if (hasOhlc) {
      const cs = chart.addCandlestickSeries({
        upColor: TV.up, downColor: TV.down, borderUpColor: TV.up, borderDownColor: TV.down, wickUpColor: TV.up, wickDownColor: TV.down,
        priceFormat: closeFmt,
      });
      cs.setData(prices.map((p) => {
        const o = p.open ?? p.value, h = p.high ?? Math.max(o, p.value), l = p.low ?? Math.min(o, p.value);
        return { time: p.time as Time, open: o, high: h, low: l, close: p.value };
      }));
      series = cs;
    } else {
      const as = chart.addAreaSeries({ lineColor: '#2962FF', topColor: 'rgba(41,98,255,.18)', bottomColor: 'rgba(41,98,255,0)', lineWidth: 2, priceFormat: closeFmt });
      as.setData(prices.map((p) => ({ time: p.time as Time, value: p.value })));
      series = as;
    }

    // EMA 10 / EMA 50 of the close, like TradingView's default moving averages
    const e10 = ema(prices, 10), e50 = ema(prices, 50);
    const s10 = chart.addLineSeries({ color: TV.ema10, lineWidth: 1, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, priceFormat: closeFmt });
    const s50 = chart.addLineSeries({ color: TV.ema50, lineWidth: 1, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, priceFormat: closeFmt });
    s10.setData(e10); s50.setData(e50);
    const e10m = new Map(e10.map((x) => [x.time as string, x.value]));
    const e50m = new Map(e50.map((x) => [x.time as string, x.value]));
    const idx = new Map(prices.map((p, i) => [p.time, i]));
    const legendAt = (t: string): Legend | null => {
      const i = idx.get(t);
      if (i === undefined) return null;
      const p = prices[i], prev = i > 0 ? prices[i - 1].value : null;
      return { t, o: p.open ?? null, h: p.high ?? null, l: p.low ?? null, c: p.value, chg: prev ? p.value - prev : null, e10: e10m.get(t) ?? null, e50: e50m.get(t) ?? null };
    };
    const last = legendAt(prices[prices.length - 1].time);
    setLegend(last);

    // Each call is snapped to the first trading day on/after its report date; calls outside the price history are skipped.
    const days = prices.map((p) => p.time);
    const shownCalls = focusIds.length ? calls.filter((c) => focusIds.includes(c.analyst_id)) : calls;
    const byDay = new Map<string, Rec[]>();
    shownCalls.forEach((c) => {
      const t = snapToTradingDay(c.report_date, days);
      if (t === undefined) return;
      byDay.set(t, [...(byDay.get(t) ?? []), c]);
    });
    // ONE marker per day: ▲ under the bar for BUY, ▼ over the bar for SELL, ● for HOLD
    series.setMarkers(
      [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([t, cs]) => {
        const r = dayRating(cs);
        const c = cs[0];
        const picked = focusIds.length > 0;
        return {
          time: t as Time,
          position: r === 'SELL' ? ('aboveBar' as const) : r === 'BUY' ? ('belowBar' as const) : ('inBar' as const),
          shape: r === 'BUY' ? ('arrowUp' as const) : r === 'SELL' ? ('arrowDown' as const) : ('circle' as const),
          size: picked ? 1 : 0.7,
          color: picked ? pickColor(focusIds.indexOf(c.analyst_id)) : RATING_C[r],
          text: picked && c.target_chart ? `${c.rating} ${c.target_chart.toFixed(2)}` : '',
        };
      })
    );

    chart.subscribeCrosshairMove((p) => {
      setLegend(p.time ? legendAt(p.time as string) ?? last : last);
      const cs = p.time ? byDay.get(p.time as string) : undefined;
      if (!cs || !p.point) return setTip(null);
      setTip({ x: p.point.x, y: p.point.y, calls: cs });
    });
    chartRef.current = chart;
    seriesRef.current = series;
    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prices, calls, dark, focusKey, hasOhlc]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !prices.length) return;
    const end = new Date(prices[prices.length - 1].time);
    const start = new Date(end.getTime() - DAYS[range] * 864e5);
    if (range === 'All') chart.timeScale().fitContent();
    else chart.timeScale().setVisibleRange({ from: start.toISOString().slice(0, 10) as Time, to: prices[prices.length - 1].time as Time });
  }, [range, prices, dark, focusKey, hasOhlc]);

  // target lines appear only for the analysts picked below the chart
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const lines = targets.filter((c) => c.target_chart).map((c) =>
      series.createPriceLine({ price: c.target_chart!, color: pickColor(focusIds.indexOf(c.analyst_id)), lineStyle: 2, lineWidth: 1,
        axisLabelVisible: true, title: `${c.analyst.split(' ')[0]} TP` }));
    return () => { lines.forEach((l) => { try { series.removePriceLine(l); } catch { /* chart rebuilt */ } }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targets, prices, calls, dark, focusKey, hasOhlc]);

  const w = box.current?.clientWidth ?? 800;
  const f = (v: number | null) => (v === null ? '–' : v.toFixed(3));
  const lc = legend && legend.chg !== null ? (legend.chg >= 0 ? TV.up : TV.down) : undefined;
  return (
    <div className="chartbox" ref={box}>
      {!prices.length && <div className="empty">No Yahoo Finance price history for this stock.</div>}
      {legend && (
        <div className="tvl">
          <div className="tvl-row">
            <span className="mu">{legend.t}</span>
            {hasOhlc && <>
              <span>O<b style={{ color: lc }}>{f(legend.o)}</b></span>
              <span>H<b style={{ color: lc }}>{f(legend.h)}</b></span>
              <span>L<b style={{ color: lc }}>{f(legend.l)}</b></span>
            </>}
            <span>C<b style={{ color: lc }}>{f(legend.c)}</b></span>
            {legend.chg !== null && <b style={{ color: lc }}>{legend.chg >= 0 ? '+' : ''}{legend.chg.toFixed(3)} ({signedPct((legend.chg / (legend.c - legend.chg)) * 100, 2)})</b>}
          </div>
          <div className="tvl-row">
            <span>EMA 10 <b style={{ color: TV.ema10 }}>{f(legend.e10)}</b></span>
            <span>EMA 50 <b style={{ color: TV.ema50 }}>{f(legend.e50)}</b></span>
          </div>
        </div>
      )}
      {tip && (
        <div className="ctip" style={{ left: Math.min(tip.x + 14, w - 262), top: Math.max(56, tip.y - 110) }}>
          {tip.calls.slice(0, 3).map((c) => {
            const up = c.entry_price && c.target_price ? (c.target_price / c.entry_price - 1) * 100 : null;
            return (
              <div key={c.id} style={{ marginBottom: 6 }}>
                <b>{c.analyst}</b> <span className={`pill ${c.rating}`}>{c.rating}</span>
                <div className="mu">{c.broker} · Grade {c.grade}{c.score ? ` (${c.score.toFixed(1)})` : ''}</div>
                <div>Target RM{c.target_price?.toFixed(2) ?? '–'} {up !== null && <span className={up >= 0 ? 'up' : 'dn'}>({signedPct(up)})</span>}</div>
                <div>
                  {c.status === 'in_window' ? <span className="mu">Still inside its 12-month window</span>
                    : c.status === 'evaluated' ? <>12 months later: <b className={c.hit ? 'up' : 'dn'}>{c.hit ? 'played out' : "didn't play out"}</b> ({signedPct((c.return_12m ?? 0) * 100)})</>
                      : <span className="mu">No price data</span>}
                </div>
              </div>
            );
          })}
          {tip.calls.length > 3 && <div className="mu">+{tip.calls.length - 3} more calls this day</div>}
        </div>
      )}
    </div>
  );
}
