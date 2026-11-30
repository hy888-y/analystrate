import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi, type Insights, type Rating, type Summary } from '../api';
import { CallsTable } from '../components/CallsTable';
import { ErrorBox, GradeChip, Loading, Pill, Who } from '../components/ui';
import { day, pct } from '../format';

const RANGES = [{ d: 1, l: 'Latest day' }, { d: 7, l: '7 days' }, { d: 30, l: '30 days' }];
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function InsightsPage() {
  const [days, setDays] = useState(1);
  const [filter, setFilter] = useState<Rating | 'ALL'>('ALL');
  const { data, error } = useApi<Insights>(`/insights?days=${days}`);
  const sum = useApi<Summary>('/summary');
  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;

  const calls = filter === 'ALL' ? data.calls : data.calls.filter((c) => c.rating === filter);
  const period = days === 1 ? day(data.date) : `${day(data.since)} – ${day(data.date)}`;
  const periodName = days === 1 ? 'latest day' : `last ${days} days`;
  const total = data.counts.total || 0;
  const share = (n: number) => (total ? (n / total) * 100 : 0);

  const upsides = data.calls
    .filter((c) => c.rating === 'BUY' && c.target_price && c.entry_price)
    .map((c) => (c.target_price! / c.entry_price! - 1) * 100);
  const avgUpside = avg(upsides);
  const avgTrust = avg(data.calls.map((c) => c.confidence_score).filter((x): x is number => x !== null && x !== undefined));
  const risky = data.calls.filter((c) => c.risk_level === 'High' || c.risk_level === 'Elevated').length;
  const s = sum.data;

  return (
    <div className="page dash">
      {/* ---------- header ---------- */}
      <div className="ph">
        <div>
          <div className="dash-kicker">Dashboard</div>
          <h1>Bursa Malaysia analyst calls at a glance</h1>
          <p>Every broker call is checked against what the price did 12 months later · data up to {day(data.date)}</p>
        </div>
        <div className="tf" style={{ marginLeft: 0 }} role="tablist" aria-label="Period">
          {RANGES.map((r) => (
            <button key={r.d} className={days === r.d ? 'on' : ''} onClick={() => setDays(r.d)}>{r.l}</button>
          ))}
        </div>
      </div>

      {/* ---------- 1. KPI row ---------- */}
      <div className="kpis">
        <div className="kpi">
          <span className="k">Calls · {periodName}</span>
          <b className="num">{total}</b>
          <div className="mix" aria-label="BUY / HOLD / SELL split">
            <i style={{ flex: share(data.counts.BUY), background: 'var(--up)' }} />
            <i style={{ flex: share(data.counts.HOLD), background: 'var(--hold)' }} />
            <i style={{ flex: share(data.counts.SELL), background: 'var(--dn)' }} />
          </div>
          <small><span className="up">{data.counts.BUY} BUY</span> · {data.counts.HOLD} HOLD · <span className="dn">{data.counts.SELL} SELL</span></small>
        </div>
        <div className="kpi">
          <span className="k">Avg BUY upside</span>
          <b className="num up">{avgUpside === null ? '–' : `+${avgUpside.toFixed(1)}%`}</b>
          <small>target vs price on the call date</small>
        </div>
        <div className="kpi">
          <span className="k">Avg trust score</span>
          <b className="num">{avgTrust === null ? '–' : avgTrust.toFixed(0)}<em>/100</em></b>
          <small>how much these calls can be trusted</small>
        </div>
        <div className="kpi">
          <span className="k">Risky calls</span>
          <b className="num" style={{ color: risky ? 'var(--amber)' : undefined }}>{risky}<em>/{total}</em></b>
          <small>Elevated or High on the risk meter</small>
        </div>
        <div className="kpi">
          <span className="k">Market hit rate</span>
          <b className="num">{pct(data.market.hit_rate)}</b>
          <small>of all scored calls played out</small>
        </div>
      </div>

      {/* ---------- 2. Calls + rating changes ---------- */}
      <div className="grid2">
        <section className="panel">
          <div className="ptitle">
            Calls of the {days === 1 ? 'day' : `last ${days} days`}
            <span>{period}</span>
          </div>
          <div className="tabs">
            {(['ALL', 'BUY', 'HOLD', 'SELL'] as const).map((k) => (
              <button key={k} className={`tab ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>
                <div className={`t ${k === 'BUY' ? 'up' : k === 'SELL' ? 'dn' : ''}`}>
                  {k === 'ALL' ? 'All calls' : k === 'BUY' ? '▲ Buy' : k === 'SELL' ? '▼ Sell' : '● Hold'}
                </div>
                <div className="n num">{k === 'ALL' ? data.counts.total : data.counts[k]}</div>
              </button>
            ))}
          </div>
          <CallsTable items={calls} empty="No calls of this type in this period." />
          <div className="pfoot">
            <span>Want to filter or sort every call?</span>
            <Link to="/calls" className="btn">Open screener →</Link>
          </div>
        </section>

        <aside className="panel">
          <div className="ptitle">Latest rating changes <span>{data.changes.length}</span></div>
          <div className="feed">
            {data.changes.map((c) => (
              <Link key={c.id} to={`/stocks/${c.code}`}>
                <div className="h"><span>{c.analyst} · {c.broker}</span><span>{day(c.report_date)}</span></div>
                <p>
                  <span className={c.direction === 'Upgrade' ? 'up' : 'dn'}>{c.direction === 'Upgrade' ? '▲' : '▼'} {c.direction}</span>{' '}
                  <b>{c.stock}</b> <Pill r={c.from!} /> → <Pill r={c.rating} />
                  {c.target_price ? <span className="mu num"> · TP RM{c.target_price.toFixed(2)}</span> : null}
                </p>
              </Link>
            ))}
            {!data.changes.length && <div className="empty">No recent rating changes.</div>}
          </div>
        </aside>
      </div>

      {/* ---------- 3. Top experts + market mood ---------- */}
      <div className="grid2" style={{ marginTop: 20 }}>
        <section className="panel">
          <div className="ptitle">Top experts <span>highest confidence score · ≥30 scored calls</span></div>
          <div className="tbl">
            <table>
              <thead><tr><th>#</th><th>Analyst</th><th>Main sector</th><th>Scored calls</th><th>Hit rate</th><th>Score</th></tr></thead>
              <tbody>
                {data.top.map((a, i) => (
                  <tr key={a.id}>
                    <td className="mu num">{i + 1}</td>
                    <td><Link to={`/analysts/${a.id}`}><Who name={a.name} sub={a.broker} grade={a.grade} /></Link></td>
                    <td>{a.sector ?? '–'}</td>
                    <td className="num">{a.n_evaluated}</td>
                    <td className="num">{pct(a.hit_rate)} <span className="mu">vs {pct(data.market.hit_rate)}</span></td>
                    <td><span className="scorebar"><b className="num">{a.score.toFixed(1)}</b><span className="b"><i style={{ width: `${a.score}%` }} /></span><GradeChip g={a.grade} /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pfoot"><span>Ranked by the Explainable Confidence Score.</span><Link to="/analysts" className="btn">See full rankings →</Link></div>
        </section>

        <aside style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          <section className="panel">
            <div className="ptitle">Market mood <span>all brokers</span></div>
            <div style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
              <div className="mix big">
                <i style={{ flex: data.market.buy_share, background: 'var(--up)' }} />
                <i style={{ flex: data.market.hold_share, background: 'var(--hold)' }} />
                <i style={{ flex: data.market.sell_share, background: 'var(--dn)' }} />
              </div>
              <div className="mood">
                <div><b className="num up">{pct(data.market.buy_share)}</b><span>BUY</span></div>
                <div><b className="num">{pct(data.market.hold_share)}</b><span>HOLD</span></div>
                <div><b className="num dn">{pct(data.market.sell_share)}</b><span>SELL</span></div>
              </div>
            </div>
            <div className="card-ai" style={{ margin: '0 16px 16px' }}>
              <h4>✦ How to read this</h4>
              <p>
                Brokers say BUY about {data.market.buy_to_sell?.toFixed(0)} times as often as SELL.
                A BUY from a Grade A analyst carries more weight than one from a Grade D analyst. <Link to="/method" style={{ color: 'var(--blue)', fontWeight: 600 }}>How it’s scored →</Link>
              </p>
            </div>
          </section>

          {s && (
            <section className="panel">
              <div className="ptitle">What we track</div>
              <div className="cover">
                <Link to="/brokers"><b className="num">{s.brokers}</b><span>brokers</span></Link>
                <Link to="/analysts"><b className="num">{s.analysts}</b><span>analysts</span></Link>
                <Link to="/stocks"><b className="num">{s.stocks}</b><span>stocks</span></Link>
                <Link to="/calls"><b className="num">{s.recommendations.toLocaleString()}</b><span>calls</span></Link>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
