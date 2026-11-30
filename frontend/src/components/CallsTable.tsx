import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Rec } from '../api';
import { day, rm, signedPct } from '../format';
import { Pill, Risk, Who } from './ui';

type Col = 'analyst' | 'stock';

function Outcome({ r }: { r: Rec }) {
  if (r.status === 'in_window') return <span className="mu">⏳ in window</span>;
  if (r.status !== 'evaluated') return <span className="mu">no price data</span>;
  return (
    <span>
      <b className={r.hit ? 'up' : 'dn'}>{r.hit ? '✓ Hit' : '✗ Miss'}</b>{' '}
      <span className="mu num">{signedPct((r.return_12m ?? 0) * 100)}</span>
      {r.note === 'delisted_exit' && <span className="mu"> · delisted</span>}
    </span>
  );
}

/** Recommendation trust score (Explainable Confidence Score of this call, as known on the call date). */
export function Trust({ v }: { v: number | null }) {
  if (v === null || v === undefined) return <span className="mu">–</span>;
  const c = v >= 60 ? 'var(--up)' : v >= 50 ? 'var(--blue)' : v >= 40 ? 'var(--amber)' : 'var(--dn)';
  return (
    <span className="trust" title="Trust score of this call (0–100), from what was known on the call date">
      <b className="num">{v.toFixed(0)}</b>
      <span className="b"><i style={{ width: `${v}%`, background: c }} /></span>
    </span>
  );
}

const FACTOR_PLAIN: Record<string, string> = {
  success: 'Track record',
  tp_accuracy: 'Target price accuracy',
  experience: 'Experience',
  sector: 'Sector skill',
  consensus: 'Agrees with other analysts',
  call_type: 'Call-type record',
};
const FACTOR_COLORS = ['#1E40AF', '#2563EB', '#3B82F6', '#60A5FA', '#93C5FD', '#BFDBFE'];

const RISK_NAMES: Record<string, string> = {
  track: 'Weak record on this stock',
  volatility: 'Jumpy stock price',
  implied_move: 'Big promised move',
  confidence: 'Low trust score',
  alignment: 'Goes against other analysts',
};
const RISK_BANDS = [
  { label: 'Low', to: 35, c: '#16A34A' },
  { label: 'Moderate', to: 50, c: '#84CC16' },
  { label: 'Elevated', to: 65, c: '#F59E0B' },
  { label: 'High', to: 100, c: '#DC2626' },
];

const trustWord = (v: number) => (v >= 60 ? ['Strong', 'var(--up)'] : v >= 50 ? ['Fair', 'var(--blue)'] : v >= 40 ? ['Weak', 'var(--amber)'] : ['Low', 'var(--dn)']);
const levelTag = (v: number) => (v >= 60 ? <span className="lv good">strong</span> : v < 40 ? <span className="lv bad">weak</span> : null);

function Details({ r }: { r: Rec }) {
  const k = r.risk;
  const scope = !k ? '' : k.prior_scope === 'stock' ? `${k.prior_n} earlier resolved calls on this stock`
    : k.prior_scope === 'analyst' ? `${k.prior_n} earlier resolved calls (any stock)` : 'market average (no history yet)';

  const score = r.confidence_score ?? 0;
  const [tw, tc] = trustWord(score);
  const factors = [...(r.confidence ?? [])].map((f, i) => ({ ...f, color: FACTOR_COLORS[i % FACTOR_COLORS.length] }));
  const sorted = [...factors].sort((a, b) => b.points - a.points);
  const isNew = factors.some((f) => f.key === 'experience' && f.value === 0);

  const riskRows = k ? Object.entries(k.components).map(([key, val]) => {
    const w = k.weights_used[key] ?? 0;
    return { key, val, w, pts: (val ?? 0) * w };
  }).sort((a, b) => b.pts - a.pts) : [];
  const rs = r.risk_score ?? 0;
  const band = RISK_BANDS.find((b) => rs < b.to) ?? RISK_BANDS[RISK_BANDS.length - 1];

  return (
    <div className="details why">
      {/* ---------------- TRUST ---------------- */}
      <section className="why-card">
        <div className="why-top">
          <div className="why-gauge" style={{ ['--p' as string]: `${score}`, ['--c' as string]: tc }}>
            <b className="num">{score.toFixed(0)}</b><small>/100</small>
          </div>
          <div className="why-head">
            <span className="why-k">Why trust this call?</span>
            <span className="why-verdict" style={{ color: tc }}>{tw} trust</span>
            <span className="why-sub">Built only from what was known on {day(r.report_date)}</span>
          </div>
        </div>

        <div className="why-build">
          <span className="why-k">How the {score.toFixed(0)} points add up</span>
          <div className="why-stack">
            {factors.map((f) => <i key={f.key} style={{ width: `${f.points}%`, background: f.color }} title={`${FACTOR_PLAIN[f.key] ?? f.label}: +${f.points.toFixed(1)}`} />)}
          </div>
          <div className="why-scale"><span>0</span><span>50</span><span>100</span></div>
        </div>

        <div className="why-rows">
          {sorted.map((f) => (
            <div className="why-row" key={f.key}>
              <span className="dot" style={{ background: f.color }} />
              <span className="t">
                <b>{FACTOR_PLAIN[f.key] ?? f.label} {levelTag(f.value)}</b>
                <small>{f.evidence}</small>
              </span>
              <span className="meter" title={`Factor score ${f.value.toFixed(0)} / 100`}>
                <i style={{ width: `${f.value}%`, background: f.color }} />
              </span>
              <span className="wt num">×{Math.round(f.weight * 100)}%</span>
              <b className="pts num">+{f.points.toFixed(1)}</b>
            </div>
          ))}
        </div>
        {isNew && <p className="why-note">ⓘ This analyst had no scored calls yet on this date, so most factors use the market average.</p>}
      </section>

      {/* ---------------- RISK ---------------- */}
      {k && (
        <section className="why-card">
          <div className="why-top">
            <div className="why-gauge" style={{ ['--p' as string]: `${rs}`, ['--c' as string]: band.c }}>
              <b className="num">{rs.toFixed(0)}</b><small>/100</small>
            </div>
            <div className="why-head">
              <span className="why-k">What drives its risk?</span>
              <span className="why-verdict" style={{ color: band.c }}>{r.risk_level ?? band.label} risk</span>
              <span className="why-sub">Higher = less likely to play out</span>
            </div>
          </div>

          <div className="why-build">
            <span className="why-k">Where it sits on the risk meter</span>
            <div className="why-bands">
              {RISK_BANDS.map((b, i) => {
                const from = i ? RISK_BANDS[i - 1].to : 0;
                return <span key={b.label} style={{ flex: b.to - from, background: b.c, opacity: b.label === band.label ? 1 : 0.25 }}>{b.label}</span>;
              })}
              <em style={{ left: `${rs}%` }} />
            </div>
          </div>

          <div className="why-rows">
            {riskRows.map(({ key, val, w, pts }, i) => (
              <div className="why-row" key={key}>
                <span className="dot" style={{ background: (val ?? 0) >= 65 ? '#DC2626' : (val ?? 0) >= 50 ? '#F59E0B' : '#16A34A' }} />
                <span className="t">
                  <b>{RISK_NAMES[key] ?? key} {i === 0 && <span className="lv bad">biggest driver</span>}</b>
                  <small>
                    {key === 'track' && `${k.prior_hit_rate.toFixed(0)}% hits · ${scope}`}
                    {key === 'volatility' && (k.volatility_annual !== null ? `${k.volatility_annual}% a year, trailing 1 year` : 'not enough price history')}
                    {key === 'implied_move' && (k.implied_move_pct !== null ? `target is ${k.implied_move_pct}% away from the price` : 'no target price')}
                    {key === 'confidence' && `trust score ${k.confidence_score?.toFixed(0) ?? '–'}`}
                    {key === 'alignment' && (k.peers ? `${k.peer_share?.toFixed(0)}% of ${k.peers} other analysts held the same view (most said ${k.peer_view})` : 'no other analyst view in the previous 90 days')}
                  </small>
                </span>
                <span className="meter" title={`Signal ${val === null ? '–' : val.toFixed(0)} / 100`}>
                  <i style={{ width: `${val ?? 0}%`, background: (val ?? 0) >= 65 ? '#DC2626' : (val ?? 0) >= 50 ? '#F59E0B' : '#16A34A' }} />
                </span>
                <span className="wt num">×{Math.round(w * 100)}%</span>
                <b className="pts num">{val === null ? '–' : `+${pts.toFixed(1)}`}</b>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function CallsTable({ items, show = ['analyst', 'stock'], empty = 'No calls match.' }: { items: Rec[]; show?: Col[]; empty?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!items.length) return <div className="empty">{empty}</div>;
  const cols = 8 + show.length;
  return (
    <div className="tbl">
      <table>
        <thead>
          <tr>
            <th>DATE</th>
            {show.includes('stock') && <th>STOCK</th>}
            {show.includes('analyst') && <th>ANALYST</th>}
            <th>CALL</th><th>PRICE</th><th>TARGET</th><th>UPSIDE</th><th title="Recommendation trust score">TRUST</th><th>12M RESULT</th><th>RISK</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => {
            const up = r.entry_price && r.target_price ? (r.target_price / r.entry_price - 1) * 100 : null;
            return (
              <Fragment key={r.id}>
                <tr className="click" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                  <td className="num mu">{day(r.report_date)}</td>
                  {show.includes('stock') && (
                    <td>
                      <Link to={`/stocks/${r.code}`} onClick={(e) => e.stopPropagation()}><b>{r.stock}</b></Link>{' '}
                      <span className="mu num">{r.code}</span>
                    </td>
                  )}
                  {show.includes('analyst') && (
                    <td>
                      <Link to={`/analysts/${r.analyst_id}`} onClick={(e) => e.stopPropagation()}>
                        <Who name={r.analyst} sub={r.broker} grade={r.grade} size="sm" />
                      </Link>
                    </td>
                  )}
                  <td>{r.from ? <><Pill r={r.from} /> <span className="mu">→</span> </> : null}<Pill r={r.rating} /></td>
                  <td className="num">{rm(r.entry_price)}</td>
                  <td className="num">{rm(r.target_price)}</td>
                  <td className={`num ${up === null ? 'mu' : up >= 0 ? 'up' : 'dn'}`}>{up === null ? '–' : signedPct(up)}</td>
                  <td><Trust v={r.confidence_score} /></td>
                  <td><Outcome r={r} /></td>
                  <td><Risk level={r.risk_level} /></td>
                </tr>
                {open === r.id && (
                  <tr className="detail"><td colSpan={cols}><Details r={r} /></td></tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <div className="tblnote">Click a call to see why it can (or can’t) be trusted and what drives its risk.</div>
    </div>
  );
}
