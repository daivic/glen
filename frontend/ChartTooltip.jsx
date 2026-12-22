import React from "react";
import "./charts.css";

/**
 * Unified, quiet dashboard tooltip card shared across Glen's financial charts.
 * Pure presentational component rendered inside Recharts <Tooltip content={...} />.
 */
export default function ChartTooltip({
  title,
  badge,
  hero,
  heroTone,
  rows = [],
  summaryRows = [],
  note,
}) {
  return (
    <div className="glenTip">
      <div className="glenTipHead">
        <span className="glenTipTitle">{title}</span>
        {badge ? <span className="glenTipBadge">{badge}</span> : null}
      </div>

      {hero !== undefined && hero !== null && hero !== "" ? (
        <div className={`glenTipHero${heroTone ? ` is-${heroTone}` : ""}`}>
          {hero}
        </div>
      ) : null}

      {rows.length > 0 ? (
        <div className="glenTipRows">
          {rows.map((r) => (
            <div
              className={`glenTipRow${r.muted ? " isMuted" : ""}`}
              key={r.key || r.label}
            >
              <span className="glenTipLabel">
                {r.color ? (
                  <span
                    className="glenTipSwatch"
                    style={{ background: r.color }}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{r.label}</span>
              </span>
              <b className="glenTipVal">{r.value}</b>
            </div>
          ))}
        </div>
      ) : null}

      {summaryRows.length > 0 ? (
        <div className="glenTipRows glenTipSummary">
          {summaryRows.map((r) => (
            <div
              className={`glenTipRow${r.muted ? " isMuted" : ""}`}
              key={r.key || r.label}
            >
              <span className="glenTipLabel">
                {r.color ? (
                  <span
                    className="glenTipSwatch"
                    style={{ background: r.color }}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{r.label}</span>
              </span>
              <b className="glenTipVal">{r.value}</b>
            </div>
          ))}
        </div>
      ) : null}

      {note ? <div className="glenTipNote">{note}</div> : null}
    </div>
  );
}
