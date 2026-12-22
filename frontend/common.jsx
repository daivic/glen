import React, { Activity, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Building2, ChevronDown, ChevronRight, House } from "lucide-react";
import { prefersReducedMotion } from "./controlMotion.js";
import "./disclosure.css";
export const money = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n % 1 ? 2 : 0,
  }).format(n || 0);
export const date = (d) =>
  d === "9999-12-31"
    ? "Month-to-month"
    : d
      ? new Date(d.slice(0, 10) + "T12:00").toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "—";
export let today = new Date().toLocaleDateString("sv-SE");
export let month = today.slice(0, 7);
export function setBusinessDate(day) {
  if (day) {
    today = day;
    month = day.slice(0, 7);
  }
}
export const sum = (a) =>
  a.reduce((n, i) => n + Math.round(i.amount * 100), 0) / 100;
export const initial = (s) =>
  s
    ?.split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("");
export { formatUnitName } from "./displayUnitName.js";
export const status = (p) =>
  p.occupied
    ? "Occupied"
    : p.booked
      ? "Reserved"
      : p.is_available
        ? "Vacant"
        : "Off market";
export function Logo() {
  return (
    <div className="logo">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="292 104 1532 687"
        fill="currentColor"
        role="img"
        aria-label="glen"
        preserveAspectRatio="xMidYMid meet"
      >
        <g transform="translate(292 0) scale(1.22 1) translate(-292 0)">
          <g id="g">
            <path d="M453 312C420 264 326 270 327 373C327 417 349 447 381 455C348 397 362 287 453 312Z" />
            <path d="M495 289L574 297L588 259L625.5 285L612 321.5L532 315C555 336 565 361 565 388C565 468 476 520 412 505.5L395 520C386 527 382 535 381 543C345 541 332 518 358 495L375 480C435 494 529 439 528.5 361C528.5 330 517 310 495 289Z" />
            <path d="M319 465Q337 476 351 477L344 482ZM304 573Q318 582 333 585L324 587Z" />
            <path d="M527 635C518 628 431 621 405 619C381 617 345 644 344 677Q342 712 362 735C322 720 307 693 307 657C307 636 314 623 328 611C341 600 351 592 370 593.5C492 603 516 608 527 635Z" />
            <path d="M294 733C326 754 356 764 404 763.5C506 763.5 581 704 582.5 630C583 603 574 581 554 567L590 592C610 606 619 625 619 654C619 733 536 789.5 440 789.5Q379 789.5 336 762Z" />
          </g>
          <g id="l">
            <path d="M615 123.5H645Q672 123.5 672 150H652ZM728.5 104.5L765.5 130.5V559.5H745Q728.5 559.5 728.5 542ZM616 578H784.5V559L821 585V604H652.5Z" />
          </g>
          <g id="e">
            <path d="M871.5 393C872 328 908 281.5 959 281.5Q992 281.5 1011 310C971 298 919 329 910.5 393.5Z" />
            <path d="M1035 280C1082 313 1097 356 1090 418.5H871C872 476 896 520 940 540Q909 505 908 444.5H1127C1135 377 1112 334 1074 307Z" />
            <path d="M868 557C911 586 1013 611 1084 524L1120.5 550C1091 587 1049 610 1000 610Q943 610 901 580Z" />
          </g>
          <g id="n">
            <path d="M1123.5 282.5H1153Q1179.5 282.5 1179.5 309H1160ZM1236.5 264L1264 283.5Q1245 299 1235.5 316Z" />
            <path d="M1381.5 326.5C1347 283 1284 290 1247 333Q1236 346 1236 360V543Q1236 559.5 1252 559.5H1272.5V387Q1272.5 371 1283 359C1308 328 1346 315 1381.5 326.5Z" />
            <path d="M1411 273Q1452.5 303 1452.5 367V543Q1452.5 559.5 1469 559.5H1489.5V394Q1489.5 327 1448 299Z" />
            <path d="M1123.5 578H1291.5V559L1328.5 585V604H1160ZM1340 578H1508V559L1545.5 585V604H1376.5Z" />
          </g>
        </g>
      </svg>
    </div>
  );
}
export function Tag({ children }) {
  let s = String(children).toLowerCase();
  return (
    <span
      className={
        "tag " +
        (/paid|occupied|approved|resolved|active/.test(s)
          ? "good"
          : /open|pending|vacant|normal|^due$/.test(s)
            ? "warn"
            : /urgent|overdue|rejected/.test(s)
              ? "bad"
              : /progress|reserved|scheduled/.test(s)
                ? "blue"
                : "")
      }
    >
      {s}
    </span>
  );
}
export function Thumb({ p }) {
  return p?.images?.length ? (
    <img className="thumb" src={p.images[0].url} alt="" />
  ) : (
    <span className="thumb">
      <House />
    </span>
  );
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Building2 />
      {children || "No records yet"}
    </div>
  );
}
export function Row({ title, sub, left, right, onClick }) {
  return (
    <button className="row" onClick={onClick}>
      {left}
      <div className="grow">
        <b>{title}</b>
        <small>{sub}</small>
      </div>
      {right}
      {onClick && <ChevronRight size={16} />}
    </button>
  );
}
export function Parts({ items, className = "" }) {
  const list = items.filter(
    (x) => x !== null && x !== undefined && x !== false && x !== "",
  );
  if (!list.length) return null;
  return (
    <span className={className ? "parts " + className : "parts"}>
      {list.map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </span>
  );
}
export function Disclosure({
  summary,
  meta,
  className = "",
  open,
  onToggle,
  children,
}) {
  const isControlled = open !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(Boolean(open));
  const targetOpen = isControlled ? Boolean(open) : uncontrolledOpen;

  const [detailsOpen, setDetailsOpen] = useState(targetOpen);
  const [phase, setPhase] = useState(targetOpen ? "open" : "closed");

  const detailsRef = useRef(null);
  const panelRef = useRef(null);
  const prevTargetRef = useRef(targetOpen);
  const cleanupRef = useRef(null);
  const suppressNativeToggleRef = useRef(false);

  const setNativeOpen = (next) => {
    if (detailsRef.current && detailsRef.current.open !== next) {
      suppressNativeToggleRef.current = true;
    }
    setDetailsOpen(next);
  };

  useLayoutEffect(() => {
    if (prevTargetRef.current === targetOpen) return;
    prevTargetRef.current = targetOpen;

    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }

    const panel = panelRef.current;
    const reduced = prefersReducedMotion() || !panel;

    if (targetOpen) {
      setNativeOpen(true);
      if (reduced) {
        if (panel) {
          panel.style.transition = "";
          panel.style.height = "";
          panel.style.opacity = "";
        }
        setPhase("open");
      } else {
        setPhase("opening");
      }
    } else {
      if (reduced) {
        if (panel) {
          panel.style.transition = "";
          panel.style.height = "";
          panel.style.opacity = "";
        }
        setNativeOpen(false);
        setPhase("closed");
      } else {
        setPhase("closing");
      }
    }
  }, [targetOpen]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    if (phase === "opening") {
      const fromHeight = panel.getBoundingClientRect().height;
      const fromOpacity =
        fromHeight > 0 ? parseFloat(getComputedStyle(panel).opacity) || 0 : 0;

      panel.style.transition = "none";
      panel.style.height = "auto";
      const toHeight = panel.scrollHeight;

      if (toHeight <= 0 || Math.abs(toHeight - fromHeight) < 1) {
        panel.style.transition = "";
        panel.style.height = "";
        panel.style.opacity = "";
        setPhase("open");
        return;
      }

      panel.style.height = `${fromHeight}px`;
      panel.style.opacity = String(fromOpacity);
      void panel.offsetHeight;

      panel.style.transition =
        "height 200ms var(--ease, cubic-bezier(0.2, 0.8, 0.2, 1)), opacity 160ms ease-out";
      panel.style.height = `${toHeight}px`;
      panel.style.opacity = "1";

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        panel.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
        cleanupRef.current = null;
        panel.style.transition = "";
        panel.style.height = "";
        panel.style.opacity = "";
        setPhase("open");
      };
      const onEnd = (e) => {
        if (e.target === panel && e.propertyName === "height") finish();
      };
      panel.addEventListener("transitionend", onEnd);
      const timer = setTimeout(finish, 230);
      cleanupRef.current = () => {
        done = true;
        panel.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
      };
      return;
    }

    if (phase === "closing") {
      const fromHeight = panel.getBoundingClientRect().height;
      const fromOpacity = parseFloat(getComputedStyle(panel).opacity) || 1;

      if (fromHeight <= 0) {
        panel.style.transition = "";
        panel.style.height = "";
        panel.style.opacity = "";
        setNativeOpen(false);
        setPhase("closed");
        return;
      }

      panel.style.transition = "none";
      panel.style.height = `${fromHeight}px`;
      panel.style.opacity = String(fromOpacity);
      void panel.offsetHeight;

      panel.style.transition =
        "height 170ms var(--ease, cubic-bezier(0.2, 0.8, 0.2, 1)), opacity 130ms ease-out";
      panel.style.height = "0px";
      panel.style.opacity = "0";

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        panel.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
        cleanupRef.current = null;
        panel.style.transition = "";
        panel.style.height = "";
        panel.style.opacity = "";
        setNativeOpen(false);
        setPhase("closed");
      };
      const onEnd = (e) => {
        if (e.target === panel && e.propertyName === "height") finish();
      };
      panel.addEventListener("transitionend", onEnd);
      const timer = setTimeout(finish, 200);
      cleanupRef.current = () => {
        done = true;
        panel.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
      };
    }
  }, [phase]);

  useEffect(() => {
    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  }, []);

  const handleSummaryClick = (e) => {
    if (e.target?.closest?.("a, button, input, select, textarea")) return;
    e.preventDefault();
    const nextOpen = !targetOpen;
    if (!isControlled) {
      setUncontrolledOpen(nextOpen);
    }
    if (onToggle) {
      const el = detailsRef.current;
      const currentTarget = el
        ? new Proxy(el, {
            get(target, prop) {
              if (prop === "open") return nextOpen;
              const val = target[prop];
              return typeof val === "function" ? val.bind(target) : val;
            },
          })
        : { open: nextOpen };
      onToggle({ ...e, currentTarget, target: currentTarget });
    }
  };

  const handleNativeToggle = (e) => {
    if (suppressNativeToggleRef.current) {
      suppressNativeToggleRef.current = false;
      return;
    }
    const nextOpen = Boolean(e.currentTarget?.open);
    if (nextOpen !== targetOpen) {
      if (!isControlled) {
        setUncontrolledOpen(nextOpen);
      }
      onToggle?.(e);
    }
  };

  const visualState =
    phase === "opening" || phase === "open" ? "open" : phase;

  return (
    <details
      ref={detailsRef}
      className={`fold${className ? " " + className : ""}`}
      open={detailsOpen}
      data-state={visualState}
      onToggle={handleNativeToggle}
    >
      <summary onClick={handleSummaryClick}>
        <span className="foldLabel">
          <span className="foldTitle">{summary}</span>
          {meta ? <span className="foldMeta">{meta}</span> : null}
        </span>
        <ChevronDown className="foldChevron" size={16} aria-hidden="true" />
      </summary>
      <div ref={panelRef} className="foldPanel">
        <Activity mode={detailsOpen ? "visible" : "hidden"}>
          <div className="foldBody">{children}</div>
        </Activity>
      </div>
    </details>
  );
}
export function Field({
  label,
  name,
  type = "text",
  value,
  optional,
  options,
  ...props
}) {
  let common = {
    name,
    defaultValue: value ?? "",
    required: !optional,
    ...props,
  };
  return (
    <label>
      {label}
      {options ? (
        <select {...common}>
          {options.map((x) =>
            Array.isArray(x) ? (
              <option key={x[0]} value={x[0]}>
                {x[1]}
              </option>
            ) : (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
      ) : type === "textarea" ? (
        <textarea {...common} />
      ) : (
        <input type={type} {...common} />
      )}
    </label>
  );
}
export const Amount = (props) => (
  <Field type="number" step=".01" min=".01" max="99999999.99" {...props} />
);
export async function api(path, data) {
  const r = await fetch(path.startsWith("/") ? path : "/api/" + path, {
    headers: {
      "X-Glen": "1",
      "Content-Type": "application/json",
    },
    ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
  });
  if (r.status === 401) {
    localStorage.session = Date.now();
    localStorage.out = 1;
    location.reload();
  }
  if (!r.ok) throw Error((await r.text()).slice(0, 180));
  if (path.startsWith("pdf")) return r.blob();
  const out = await r.json();
  if (out.success === false) throw Error(out.message);
  return out;
}
export function download(b, name) {
  const url = URL.createObjectURL(b),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function readFile(f) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(Error("File unavailable"));
    r.readAsDataURL(f);
  });
}
