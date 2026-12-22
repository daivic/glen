import React from "react";

/**
 * Shared architectural motifs rooted in Glen's hillside villa / terracotta language.
 * Zero idle animation: every movement responds only to intentional focus, hover, press,
 * drag, or meaningful state arrival.
 */

export function ThresholdMark({
  compact = false,
  lit = false,
  open = false,
  memo = false,
  busy = false,
  arrived = false,
}) {
  const cls = [
    "impMark",
    "impThreshold",
    compact && "is-compact",
    (lit || open || busy || arrived) && "is-lit",
    (open || arrived) && "is-open",
    memo && "is-memo",
    busy && "is-busy",
    arrived && "is-arrived",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={cls} aria-hidden="true">
      <svg viewBox="0 0 88 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Quiet cypress silhouette echoing hills.svg */}
        <path
          className="impCypress"
          d="M11 43v-7c-3.5-1.8-1.4-13 0-15.6 1.5 2.7 3.6 13.7.4 15.6v7Z"
          fill="#4e583f"
        />

        {/* Miniature linen memorandum sheet tucked behind side wing */}
        <g className="impMemoSheet">
          <rect
            x="55"
            y="14"
            width="15"
            height="19"
            rx="1.5"
            fill="#fff8ee"
            stroke="#c5b49f"
            strokeWidth="1"
          />
          <line x1="58" y1="19" x2="67" y2="19" stroke="#b6552d" strokeWidth="1" strokeLinecap="round" opacity="0.65" />
          <line x1="58" y1="22.5" x2="65" y2="22.5" stroke="#b8aa99" strokeWidth="1" strokeLinecap="round" />
          <line x1="58" y1="26" x2="66" y2="26" stroke="#b8aa99" strokeWidth="1" strokeLinecap="round" />
        </g>

        {/* Villa main gable & warm terracotta side wing */}
        <path d="M21 43V21l15-11 16 11v22Z" fill="#fff5df" stroke="#d9cfc2" strokeWidth="0.9" strokeLinejoin="round" />
        <path d="M52 21h21v22H52Z" fill="#d59b70" />
        <path
          d="M18.5 21.8 36 8.5h22.5L75.5 21.8H51.5L36 11.4 20.5 21.8Z"
          fill="#ac4e2e"
        />

        {/* Warm interior glow behind windows & arched doorway */}
        <g className="impWindows">
          <rect className="impWin" x="27.5" y="21.5" width="4.5" height="6.5" rx="0.8" />
          <rect className="impWin" x="40" y="21.5" width="4.5" height="6.5" rx="0.8" />
          <rect className="impWin impWinSide" x="55.5" y="25" width="4" height="6.5" rx="0.6" />
          <rect className="impWin impWinSide" x="62" y="25" width="4" height="6.5" rx="0.6" />
          <rect className="impWin impWinSide" x="68" y="25" width="3.2" height="6.5" rx="0.6" />
        </g>

        {/* Arched threshold interior (revealed when door swings inward) */}
        <path
          className="impDoorGlow"
          d="M32 43v-9.5a4 4 0 0 1 8 0V43Z"
          fill="#f3d6a5"
        />
        {/* Door leaf pivoted on left jamb */}
        <path
          className="impDoorLeaf"
          d="M32 43v-9.5a4 4 0 0 1 8 0V43Z"
          fill="#55382c"
        />

        {/* Ground threshold line */}
        <line x1="6" y1="43.5" x2="82" y2="43.5" stroke="#d5c8b7" strokeWidth="1" strokeLinecap="round" />

        {/* Small tactile brass key resting beside the threshold */}
        <g className="impKey">
          <circle cx="77" cy="38.5" r="3" fill="none" stroke="#993e1e" strokeWidth="1.4" />
          <path
            d="M74 38.5h-7.5M68.5 38.5v2.4M71 38.5v1.8"
            stroke="#993e1e"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </span>
  );
}

export function FilingCabinetMark({
  variant = "empty",
  active = false,
  pressed = false,
}) {
  const cls = [
    "impMark",
    "impFolio",
    `impFolio--${variant}`,
    active && "is-active",
    pressed && "is-pressed",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={cls} aria-hidden="true">
      <svg viewBox="0 0 72 56" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Subtle ground line */}
        <line x1="10" y1="51.5" x2="62" y2="51.5" stroke="#dfd5c7" strokeWidth="1" strokeLinecap="round" />

        {/* Terracotta architectural archive back */}
        <path
          className="impFolioBack"
          d="M15 21.5 22 15h28l7 6.5V49a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2V21.5Z"
          fill={variant === "select" ? "#ede4d7" : "#ac4e2e"}
        />

        {/* Back sheet */}
        <g className="impSheet impSheet--back">
          <rect
            x="22"
            y="13"
            width="28"
            height="28"
            rx="2"
            fill="#f6f2eb"
            stroke="#d4c7b5"
            strokeWidth="1"
          />
        </g>

        {/* Middle sheet */}
        <g className="impSheet impSheet--mid">
          <rect
            x="20"
            y="16"
            width="32"
            height="27"
            rx="2"
            fill="#fff8ee"
            stroke="#d4c7b5"
            strokeWidth="1"
          />
          <line x1="25" y1="22" x2="43" y2="22" stroke="#c5b6a3" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="25" y1="26" x2="39" y2="26" stroke="#d9cfc2" strokeWidth="1.2" strokeLinecap="round" />
        </g>

        {/* Front sheet */}
        <g className="impSheet impSheet--front">
          <rect
            x="21.5"
            y="19"
            width="29"
            height="25"
            rx="2"
            fill="#fffdf9"
            stroke="#cbbba6"
            strokeWidth="1"
          />
          {variant === "search" ? (
            <>
              <circle cx="34.5" cy="27.5" r="3.4" stroke="#b6552d" strokeWidth="1.25" />
              <line x1="37" y1="30" x2="39.5" y2="32.5" stroke="#b6552d" strokeWidth="1.25" strokeLinecap="round" />
            </>
          ) : (
            <>
              <line x1="26.5" y1="25" x2="41.5" y2="25" stroke="#b6552d" strokeWidth="1.25" strokeLinecap="round" opacity="0.72" />
              <line x1="26.5" y1="29" x2="45.5" y2="29" stroke="#cfc2b1" strokeWidth="1.15" strokeLinecap="round" />
              <line x1="26.5" y1="33" x2="38" y2="33" stroke="#dfd5c7" strokeWidth="1.15" strokeLinecap="round" />
            </>
          )}
        </g>

        {/* Front pocket with arched doorway notch */}
        <path
          className="impFolioFront"
          d="M15 29h15.5a5.5 5.5 0 0 0 11 0H57v20a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2V29Z"
          fill={variant === "select" ? "#f5ede3" : "#b6552d"}
          stroke={variant === "select" ? "#d5c7b6" : "none"}
          strokeWidth={variant === "select" ? "1" : "0"}
        />
        {/* Sunlit brass/ochre lintel detail */}
        <path
          className="impFolioTab"
          d="M31.5 39.5h9"
          stroke={variant === "select" ? "#b6552d" : "#f3d6a5"}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function UploadFolioMark({
  drag = false,
  picked = false,
  hover = false,
}) {
  const cls = [
    "impMark",
    "impUploadFolio",
    hover && "is-hover",
    drag && "is-drag",
    picked && "is-picked",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={cls} aria-hidden="true">
      <svg viewBox="0 0 40 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M6 12.5 10.5 8h19L34 12.5V27a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V12.5Z"
          fill="#d59b70"
          opacity="0.38"
        />
        <g className="impUploadSheet">
          <rect
            x="11"
            y="5"
            width="18"
            height="19"
            rx="1.8"
            fill="#fffdf9"
            stroke="#c5b49f"
            strokeWidth="1.1"
          />
          <line x1="15" y1="10.5" x2="25" y2="10.5" stroke="#b6552d" strokeWidth="1.2" strokeLinecap="round" opacity="0.78" />
          <line x1="15" y1="14" x2="23" y2="14" stroke="#cfc2b1" strokeWidth="1.1" strokeLinecap="round" />
        </g>
        <path
          className="impUploadPocket"
          d="M6 16h9.5a4.5 4.5 0 0 0 9 0H34v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V16Z"
          fill="#b6552d"
        />
        <circle className="impUploadSeal" cx="20" cy="23.5" r="2.2" fill="#f3d6a5" />
      </svg>
    </span>
  );
}
