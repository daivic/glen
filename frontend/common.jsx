import React from "react";
import { Building2, ChevronRight, House } from "lucide-react";
export const money = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n % 1 ? 2 : 0,
  }).format(n || 0);
export const date = (d) =>
  d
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
      <svg viewBox="0 0 40 40" width="37" fill="currentColor">
        <path d="M2 17 20 3l18 14v7L20 10 2 24zM6 24l14-11 14 11v12h-7V26l-7-5-7 5v10H6zM16 28l4-3 4 3v8h-8z" />
      </svg>
      Glen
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
          : /open|pending|vacant|normal|due/.test(s)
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
export async function api(path, data, token = localStorage.glen) {
  const r = await fetch(path.startsWith("/") ? path : "/api/" + path, {
    headers: {
      Authorization: "Bearer " + (token || ""),
      "Content-Type": "application/json",
    },
    ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
  });
  if (r.status === 401) {
    delete localStorage.glen;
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
