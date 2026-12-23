import Enrollment, { AuthenticatorField } from "./Enrollment";
import { Payments, events } from "./Payments";
import Books from "./Books";
import { BookOpen } from "lucide-react";
import { Appraisal } from "./Appraisal.jsx";
import { Listings } from "./Listings";
import { Choice } from "./Choice.jsx";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Calculator,
  Megaphone,
  FolderOpen,
  ChartSpline,
  Feather,
  LayoutDashboard,
  Users,
  Files,
  FileText,
  Wallet,
  ReceiptText,
  Wrench,
  MessageSquare,
  Settings,
  Search,
  Bell,
  ChevronDown,
  Plus,
  Menu,
  X,
  Send,
  MapPin,
  House,
  AlertCircle,
  Info,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import "@fontsource-variable/source-serif-4/index.css";
import "./earth.css";
import "./owner.css";
import "./refinement.css";
import "./craftShell.css";
import {
  computeNavDirection,
  createToastPayload,
  getNextNavFocusIndex,
  getRouteKey,
  getToastDuration,
  measureNavGlider,
  resolveActiveNavKey,
} from "./craftShell.js";
import { Documents } from "./Documents";
import { Projections } from "./Projections";
import { Assistant } from "./Assistant";
import {
  Logo,
  setBusinessDate,
  api,
  initial,
  Field,
  money,
  date,
  month,
  today,
  status,
  Tag,
  Empty,
  Row,
  Thumb,
  sum,
  Parts,
  formatUnitName,
} from "./common";
import Neighbors from "./Neighbors";
import ResidentHome from "./ResidentHome";
import Repairs from "./Repairs";
const Complexes = React.lazy(() => import("./Complexes"));
const Overview = React.lazy(() => import("./Overview"));
const SpendingExplorer = React.lazy(() => import("./SpendingExplorer.jsx"));
import Details from "./Details";
import { PeopleViews } from "./PeopleViews.jsx";
import MonthPicker from "./MonthPicker.jsx";
import OverviewPeriodControl from "./OverviewPeriodControl.jsx";
import {
  DEFAULT_OVERVIEW_PERIOD,
  resolveOverviewSelected,
  resolveOverviewOverduePaymentsDrill,
} from "./overviewPeriodModel.js";
import { STATUSES } from "./portfolioModel.js";
import CalendarView, {
  CalendarViewToggle,
  isCalendarSupported,
  resolveInitialCalendarMonth,
} from "./CalendarView.jsx";
const params = new URLSearchParams(location.search);
const invite = params.get("invite");
const listing = params.get("listing");
const icons = {
  Overview: LayoutDashboard,
  Home: House,
  Neighbors: Users,
  Listings: Megaphone,
  Valuation: Calculator,
  Documents: FolderOpen,
  Projections: ChartSpline,
  "Find a home": Search,
  Tenants: Users,
  Applications: Files,
  Leases: FileText,
  Payments: Wallet,
  Books: BookOpen,
  Expenses: ReceiptText,
  Maintenance: Wrench,
  Messages: MessageSquare,
  Notifications: Bell,
};
const create = {
  Tenants: "Invite tenant",
  Overview: "Add property",
  Listings: "Add property",
  Maintenance: "New request",
  Expenses: "Add expense",
  Leases: "Create lease",
  Messages: "New message",
};
const filters = {
  Applications: ["Pending", "Approved", "Rejected", "Withdrawn"],
  Payments: ["Unpaid", "Paid", "Overdue", "Scheduled"],
  Maintenance: ["Open", "Resolved"],
  Leases: ["Expiring", "Active", "Upcoming", "Expired"],
  Tenants: ["Active", "Upcoming", "Expired"],
};

function App() {
  const [enroll, setEnroll] = useState(false);
  const [reset, setReset] = useState(false);
  const [config, setConfig] = useState(),
    [data, setData] = useState(),
    [error, setError] = useState(""),
    [signup, setRegister] = useState(!!listing || !!invite),
    [role, setRole] = useState(
      invite || listing ? "Renter" : localStorage.role || "Host",
    );
  const register = signup && !config?.private;
  async function refresh() {
    const token = localStorage.session;
    const next = await api("state");
    if (localStorage.session === token) {
      setBusinessDate(next.me[0].today);
      setData(next);
    }
  }
  async function login(url, body = {}, as = role) {
    try {
      setError("");
      await api(url, body);
      localStorage.session = Date.now();
      localStorage.role = as;
      delete localStorage.out;
      setRole(as);
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    api("config")
      .then(async (c) => {
        delete localStorage.glen;
        if (c.authenticated) {
          if (invite || listing) localStorage.role = "Renter";
          await refresh();
        } else if (c.demo && params.get("demo") === "host")
          await login("demo", {}, "Host");
        else if (c.demo && params.get("demo") === "renter")
          await login("renter", {}, "Renter");
        setConfig(c);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!data) return;
    const sync = (e) => {
      if (e.key === "session") location.reload();
    };
    window.addEventListener("storage", sync);
    const poll = () => {
      if (!document.hidden) refresh().catch(() => {});
    };
    const feed = new EventSource("/api/events");
    feed.onmessage = () => refresh().catch(() => {});
    const id = setInterval(poll, 15000);
    window.addEventListener("focus", poll);
    return () => {
      feed.close();
      clearInterval(id);
      window.removeEventListener("focus", poll);
      window.removeEventListener("storage", sync);
    };
  }, [!!data]);
  if (data && config)
    return (
      <Workspace
        {...{ config, data, refresh, role, login }}
        key={data.me[0].user_id}
        switchRole={() => {
          localStorage.role = role === "Host" ? "Renter" : "Host";
          location.assign("/");
        }}
      />
    );
  if (config?.private && enroll)
    return (
      <Enrollment
        {...{ login, Logo, error }}
        clear={setError}
        back={() => {
          setEnroll(false);
          setError("");
        }}
      />
    );
  if (reset)
    return (
      <div className="auth">
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("reset", Object.fromEntries(new FormData(e.target)));
              setReset(false);
              setError("Password reset. Sign in with your new password.");
            } catch (e) {
              setError(e.message);
            }
          }}
        >
          <Logo />
          <h2>Reset password</h2>
          <p>Enter the single-use recovery code you saved in Settings.</p>
          <Field name="current" label="Recovery code" />
          <Field
            name="password"
            type="password"
            label="New password"
            minLength={config?.private ? 12 : 8}
          />
          {error && <p role="alert">{error}</p>}
          <button className="primary">Reset password</button>
          <button
            type="button"
            onClick={() => {
              setError("");
              setReset(false);
            }}
          >
            Back to sign in
          </button>
        </form>
      </div>
    );
  if (!config && !error)
    return (
      <div className="empty">
        <Logo />
      </div>
    );
  return (
    <div className="auth">
      <div className="art">
        <img src="/hills.svg" alt="" />
      </div>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          login(
            register ? "register" : "login",
            Object.fromEntries(new FormData(e.target)),
          );
        }}
      >
        <Logo />
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        {invite && !config?.private && (
          <p>Sign in or register as a renter to accept the invitation.</p>
        )}
        {listing && !config?.private && (
          <p>Sign in or register to view the shared listing.</p>
        )}
        <div className="tabs">
          {["Host", "Renter"].map((r) => (
            <button
              key={r}
              type="button"
              className={role === r ? "on" : ""}
              onClick={() => setRole(r)}
            >
              {r}
            </button>
          ))}
        </div>
        {register && (
          <div className="pair">
            <Field label="First name" name="firstName" />
            <Field label="Last name" name="lastName" />
          </div>
        )}
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field
          label="Password"
          name="password"
          type="password"
          minLength={register ? 8 : 1}
          autoComplete={register ? "new-password" : "current-password"}
        />
        {config?.private && <AuthenticatorField />}
        {error && <p role="alert">{error}</p>}
        <button className="primary">
          {register ? "Create account" : "Sign in"}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            if (config?.private) setEnroll(true);
            else setRegister(!register);
            setError("");
          }}
        >
          {config?.private
            ? "Set up private access"
            : register
            ? "Already registered? Sign in"
            : "Create an account"}
        </button>
        {!register && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setError("");
              setReset(true);
            }}
          >
            Reset with recovery code
          </button>
        )}
        {config?.demo && (
          <button
            type="button"
            className="secondary"
            onClick={() => login(role === "Host" ? "demo" : "renter")}
          >
            Explore {role.toLowerCase()} demo
          </button>
        )}
      </form>
    </div>
  );
}
function Workspace({ data, role, config, refresh, login, switchRole }) {
  const me = data.me[0],
    user = me.user_id,
    host = role === "Host";
  const scenario =
    config.demo &&
    host &&
    data.files.find((f) => f.name === "Demo assumptions.txt" && !f.property_id);
  const initialComplex =
    host && data.complexes?.find((c) => location.hash === "#complex=" + c.id);
  const home = host ? "Overview" : data.leases.some(l => l.guest_id === user) ? "Home" : "Find a home";
  const [assistant, showAssistant] = useState(false);
  const [dialogue, setDialogue] = useState([]);
  const [prompt, setPrompt] = useState(null);
  const [rentOnly, setRentOnly] = useState(false);
  const [page, setPage] = useState(
      params.has("payment") ? "Payments" : initialComplex ? "Properties" :
      !host && config.neighbors && location.hash === "#neighbors" ? "Neighbors" : home,
    ),
    [modal, setModal] = useState(null),
    [filter, setFilter] = useState(initialComplex?.id || "All"),
    [selected, setSelected] = useState(month),
    [overviewPeriod, setOverviewPeriod] = useState(DEFAULT_OVERVIEW_PERIOD),
    [overviewMonth, setOverviewMonth] = useState(month),
    [search, setSearch] = useState(""),
    [menu, setMenu] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(null),
    [thread, setThread] = useState(null),
    [period, setPeriod] = useState("All dates"),
    [scrolled, setScrolled] = useState(false);
  const [calendarMode, setCalendarMode] = useState(false);
  const [complexTab, setComplexTab] = useState("Units");
  const [gallery, setGallery] = useState({
    query: "",
    filter: "All",
    sort: "attention",
    expanded: false,
    filterOpen: false,
  });
  const overviewScrollRef = useRef(null);
  const pendingScrollRef = useRef(null);
  const navRef = useRef(null);
  const navBtnRefs = useRef(new Map());
  const gliderInitializedRef = useRef(false);
  const lastGliderKeyRef = useRef("");
  const [glider, setGlider] = useState({
    ready: false,
    animate: false,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const toastSeqRef = useRef(0);
  const toastTimerRef = useRef(null);
  const toastExitRef = useRef(null);
  const [toastPaused, setToastPaused] = useState(false);
  const overviewSelected = resolveOverviewSelected({
    period: overviewPeriod,
    pickedMonth: overviewMonth,
    currentMonth: month,
  });
  const activeComplex =
    host &&
    page === "Properties" &&
    data.complexes?.find((c) => c.id === filter);
  useEffect(() => {
    history.replaceState(
      null,
      "",
      "/" + (activeComplex ? "#complex=" + activeComplex.id : ""),
    );
  }, [activeComplex?.id]);
  useEffect(() => {
    if (host && page === "Properties" && !activeComplex) {
      setPage("Overview");
      setFilter("All");
      setCalendarMode(false);
      setComplexTab("Units");
    }
  }, [host, page, activeComplex]);
  useEffect(() => {
    if (!host) return;
    const syncHash = () => {
      const target = data.complexes?.find(
        (c) => location.hash === "#complex=" + c.id,
      );
      if (target) {
        overviewScrollRef.current = null;
        setPage("Properties");
        setFilter(target.id);
        setCalendarMode(false);
        setComplexTab("Units");
        window.scrollTo(0, 0);
      } else if (location.hash.startsWith("#complex=")) {
        setPage("Overview");
        setFilter("All");
        setCalendarMode(false);
        setComplexTab("Units");
      }
    };
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [host, data.complexes]);
  useEffect(() => {
    if (page !== "Overview" || !pendingScrollRef.current) return;
    const req = pendingScrollRef.current;
    pendingScrollRef.current = null;
    requestAnimationFrame(() => {
      if (req.type === "restore") {
        window.scrollTo(0, req.y || 0);
      } else if (req.type === "gallery") {
        const el = document.getElementById("overview-properties");
        const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)")
          .matches
          ? "auto"
          : "smooth";
        if (el) el.scrollIntoView({ behavior, block: "start" });
      }
    });
  }, [page, gallery.filter]);
  const mine = (x) => (host ? x.host_id === user : x.guest_id === user);
  const props = data.properties.filter((p) =>
    host
      ? p.host_id === user
      : p.host_id !== user && p.is_available && !p.booked,
  );
  const applications = data.applications.filter(mine),
    leases = data.leases.filter(mine),
    charges = data.payments.filter(mine),
    payments = events(charges, host),
    repairs = data.repairs.filter((r) =>
      host ? r.host_id === user : r.reporter === user && r.host_id !== user,
    ),
    expenses = data.expenses;
  const prop = (x) =>
    data.properties.find((p) => p.property_id === x.property_id) || {};
  const byLease = (x) => leases.find((l) => l.lease_id === x.lease_id);
  const messages = data.messages.filter(
    (m) => host === (prop(m).host_id === user),
  );
  const conversations = new Map();
  for (const m of [...messages].reverse()) {
    const other = m.sender_id === user ? m.receiver_id : m.sender_id,
      key = m.property_id + other;
    if (!conversations.has(key))
      conversations.set(key, {
        property_id: m.property_id,
        to: other,
        name: m.sender_id === user ? m.receiver : m.sender,
        notes: m.content,
      });
  }
  function open(title, item = {}) {
    setModal({ title, item });
    setError("");
    setMenu(false);
    showAssistant(false);
  }
  function askGlen(text = "", submit = false) {
    close();
    setMenu(false);
    setPrompt(text ? { text, submit, id: Date.now() } : null);
    showAssistant(true);
  }
  function openNotifications() {
    setMenu(false);
    open("Notifications", { unread: unread.map((n) => n.id) });
    api("seen", {})
      .then(refresh)
      .catch((e) => setError(e.message));
  }
  function close() {
    setModal(null);
    setError("");
  }
  useEffect(() => {
    if (modal) {
      const d = document.querySelector("[role=dialog]");
      if (!d.contains(document.activeElement))
        d.querySelector("button").focus();
    }
  }, [modal]);
  function returnToOverview() {
    showAssistant(false);
    pendingScrollRef.current =
      overviewScrollRef.current !== null
        ? { type: "restore", y: overviewScrollRef.current }
        : { type: "gallery" };
    overviewScrollRef.current = null;
    setPage("Overview");
    setFilter("All");
    setCalendarMode(false);
    setComplexTab("Units");
    setMenu(false);
    setSearch("");
    close();
    setThread(null);
  }
  function go(p, f = "All") {
    showAssistant(false);
    setCalendarMode(false);
    if (host && p === "Properties") {
      const targetComplex = data.complexes?.find((c) => c.id === f);
      if (targetComplex) {
        overviewScrollRef.current = page === "Overview" ? window.scrollY : null;
        setRentOnly(false);
        setPeriod("All dates");
        setPage("Properties");
        setFilter(targetComplex.id);
        setComplexTab("Units");
        setMenu(false);
        setSearch("");
        close();
        setThread(null);
        window.scrollTo(0, 0);
        setScrolled(false);
        return;
      }
      const nextStatus = STATUSES.includes(f) ? f : "All";
      setGallery((g) => ({
        ...g,
        query: "",
        filter: nextStatus,
        filterOpen: nextStatus !== "All" ? true : g.filterOpen,
      }));
      setRentOnly(false);
      setPeriod("All dates");
      setPage("Overview");
      setFilter("All");
      setComplexTab("Units");
      setMenu(false);
      setSearch("");
      close();
      setThread(null);
      if (page === "Overview") {
        requestAnimationFrame(() => {
          const el = document.getElementById("overview-properties");
          const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)")
            .matches
            ? "auto"
            : "smooth";
          if (el) el.scrollIntoView({ behavior, block: "start" });
        });
      } else {
        pendingScrollRef.current = { type: "gallery" };
      }
      return;
    }
    const resetNavigation = () => {
      setMenu(false);
      setSearch("");
      close();
      setThread(null);
      window.scrollTo(0, 0);
      setScrolled(false);
    };
    const overdueRentDrill = resolveOverviewOverduePaymentsDrill({
      host,
      fromPage: page,
      targetPage: p,
      filterArg: f,
    });
    if (overdueRentDrill) {
      setRentOnly(overdueRentDrill.rentOnly);
      setPeriod(overdueRentDrill.period);
      setPage(p);
      setComplexTab("Units");
      setFilter(overdueRentDrill.filter);
      resetNavigation();
      return;
    }
    setRentOnly(
      page === "Overview" &&
        p === "Payments" &&
        ["Due month", "Paid", "Unpaid"].includes(f),
    );
    setPeriod(
      page === "Overview" &&
        p === "Payments" &&
        ["Due month", "Paid", "Unpaid"].includes(f)
        ? selected
        : host && p === "Payments" && f === "All"
        ? month
        : "All dates",
    );
    setPage(p);
    setComplexTab("Units");
    setFilter(
      f === "Due month"
        ? "All"
        : f === "Paid" && page === "Overview"
        ? "Collected"
        : f,
    );
    resetNavigation();
  }
  function chat(p, to, name) {
    go("Messages");
    setThread({ property_id: p.property_id, to, name });
  }
  useEffect(() => {
    if (invite)
      api("invitation?token=" + encodeURIComponent(invite))
        .then((info) => open("Tenant invitation", { ...info, id: invite }))
        .catch((e) => showToast(e.message, "error"));
    if (listing) {
      let p = data.properties.find((p) => p.property_id === listing);
      if (p) open("Property details", p);
      else showToast("This listing is unavailable.", "error");
    }
    if (params.has("payment"))
      showToast(
        params.get("payment") === "cancel"
          ? "Checkout canceled"
          : "Checking payment confirmation…",
        "info",
      );
  }, []);
  function dismissToast(immediate = false) {
    clearTimeout(toastTimerRef.current);
    clearTimeout(toastExitRef.current);
    if (immediate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setToast(null);
      setToastPaused(false);
      return;
    }
    setToast((curr) => (curr ? { ...curr, closing: true } : null));
    toastExitRef.current = setTimeout(() => {
      setToast(null);
      setToastPaused(false);
    }, 150);
  }
  function showToast(input, explicitTone) {
    clearTimeout(toastTimerRef.current);
    clearTimeout(toastExitRef.current);
    const next = createToastPayload(input, explicitTone, ++toastSeqRef.current);
    setToastPaused(false);
    setToast(next);
  }
  useEffect(() => {
    if (!toast || toast.closing || toastPaused) return;
    toastTimerRef.current = setTimeout(
      () => dismissToast(false),
      getToastDuration(toast.tone),
    );
    return () => clearTimeout(toastTimerRef.current);
  }, [toast?.id, toast?.closing, toastPaused]);
  useEffect(() => {
    return () => {
      clearTimeout(toastTimerRef.current);
      clearTimeout(toastExitRef.current);
    };
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        close();
        setMenu(false);
        dismissToast(false);
      }
      if (e.key === "Tab") {
        const dialog = document.querySelector("[role=dialog]");
        if (dialog) {
          const nodes = dialog.querySelectorAll(
            "button:not(:disabled),input,textarea,select",
          );
          const first = nodes[0],
            last = nodes[nodes.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            last.focus();
            e.preventDefault();
          } else if (!e.shiftKey && document.activeElement === last) {
            first.focus();
            e.preventDefault();
          }
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        open("Search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  async function run(path, body, msg = "Changes saved") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await api(path, body);
      if (path === "password") {
        await api("logout", {});
        localStorage.session = Date.now();
        location.assign("/");
        return;
      }
      if (res.url) {
        location.assign(res.url);
        return;
      }
      await refresh();
      close();
      if (res.complex) go("Properties", res.complex);
      if (path !== "message") showToast(msg, "success");
      return true;
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const pending = applications.filter((a) => a.status === "PENDING");
  const unread = data.notices.filter((n) => !n.seen);
  const reminders = leases.filter(
    (l) =>
      l.end_date >= today &&
      Date.parse(l.end_date) - Date.parse(today) <= 30 * 86400000,
  );
  const nav = host
    ? [
        [
          "Overview",
          "Listings",
          "Tenants",
          "Applications",
          "Leases",
        ],
        ["Payments", "Books", "Expenses", "Projections", "Valuation"],
        ["Maintenance", "Messages", "Notifications", "Documents"],
      ]
    : [
        ["Home", "Payments", "Maintenance", "Leases", "Documents", "Messages", ...(config.neighbors ? ["Neighbors"] : []), "Notifications"],
        ["Find a home", "Applications"],
      ];
  const navOrder = nav.flat();
  const activeNavKey = resolveActiveNavKey({
    page,
    activeComplex,
    modalTitle: modal?.title,
  });
  const routeKey = getRouteKey({ page, activeComplex });
  const prevRouteRef = useRef({ page, complexId: activeComplex?.id || null });
  const navDirRef = useRef("none");
  if (
    prevRouteRef.current.page !== page ||
    prevRouteRef.current.complexId !== (activeComplex?.id || null)
  ) {
    navDirRef.current = computeNavDirection({
      prevPage: prevRouteRef.current.page,
      prevComplexId: prevRouteRef.current.complexId,
      nextPage: page,
      nextComplexId: activeComplex?.id || null,
      navOrder,
    });
    prevRouteRef.current = { page, complexId: activeComplex?.id || null };
  }
  useLayoutEffect(() => {
    const navEl = navRef.current;
    const btnEl = navBtnRefs.current.get(activeNavKey);
    const nextBox = measureNavGlider(navEl, btnEl);
    if (!nextBox) {
      setGlider((curr) => (curr.ready ? { ...curr, ready: false } : curr));
      return;
    }
    const keyChanged =
      gliderInitializedRef.current && lastGliderKeyRef.current !== activeNavKey;
    gliderInitializedRef.current = true;
    lastGliderKeyRef.current = activeNavKey;
    setGlider({
      ready: true,
      animate: keyChanged,
      x: nextBox.x,
      y: nextBox.y,
      width: nextBox.width,
      height: nextBox.height,
    });
    if (keyChanged && btnEl?.scrollIntoView) {
      btnEl.scrollIntoView({ block: "nearest" });
    }
  }, [activeNavKey, menu, host]);
  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const sync = () => {
      const btnEl = navBtnRefs.current.get(lastGliderKeyRef.current);
      const nextBox = measureNavGlider(navEl, btnEl);
      if (!nextBox) return;
      setGlider((curr) =>
        curr.ready &&
        curr.x === nextBox.x &&
        curr.y === nextBox.y &&
        curr.width === nextBox.width &&
        curr.height === nextBox.height
          ? curr
          : {
              ready: true,
              animate: false,
              x: nextBox.x,
              y: nextBox.y,
              width: nextBox.width,
              height: nextBox.height,
            },
      );
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
    ro?.observe(navEl);
    window.addEventListener("resize", sync);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, []);
  function handleNavKeyDown(e) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const buttons = navOrder
      .map((k) => navBtnRefs.current.get(k))
      .filter(Boolean);
    const currentIdx = buttons.indexOf(document.activeElement);
    if (currentIdx === -1) return;
    const nextIdx = getNextNavFocusIndex(currentIdx, buttons.length, e.key);
    if (nextIdx >= 0 && buttons[nextIdx]) {
      e.preventDefault();
      buttons[nextIdx].focus();
    }
  }
  const action = activeComplex
    ? "Add unit"
    : !host && page === "Leases"
    ? null
    : create[page];
  function handleComplexTabChange(nextTab) {
    setComplexTab(nextTab);
    setCalendarMode(false);
  }
  const calendarSupported = isCalendarSupported({
    host,
    page,
    activeComplex,
    complexTab,
  });
  const showCalendar = calendarSupported && calendarMode;
  const showTopLevelCalendar = showCalendar && !activeComplex;
  useEffect(() => {
    if (!calendarSupported && calendarMode) {
      setCalendarMode(false);
    }
  }, [calendarSupported, calendarMode]);
  const matches = (...values) =>
    values.join(" ").toLowerCase().includes(search.toLowerCase());
  const context = {
    filter,
    refresh,
    data,
    props,
    applications,
    leases,
    payments,
    charges,
    expenses,
    repairs,
    go,
    open,
    prop,
    byLease,
    selected,
    host,
    user,
    me,
    chat,
    run,
    busy,
    close,
    config,
    login,
    switchRole,
    setError,
    toast: showToast,
    askGlen,
    openNotifications,
    gallery,
    setGallery,
  };
  const periodKey = (x) => x.incurred || x.paid_on || x.payment_date;
  const rows = (
    {
      Applications: applications,

      Expenses: expenses,
      Leases: leases,
      Tenants: leases,
      Maintenance: repairs,
    }[page] || props
  )
    .map((x) => {
      const p = prop(x);
      const state =
        x.lease_id && !x.payment_id
          ? x.start_date > today
            ? "Upcoming"
            : x.end_date < today
            ? "Expired"
            : "Active"
          : x.status || status(p);
      return { x, p, state };
    })
    .filter(
      ({ x, p, state }) =>
        (!rentOnly || x.payment_type === "Rent") &&
        matches(
          p.name,
          data.groups.find((g) => g.property_id === p.property_id)?.building,
          data.groups.find((g) => g.property_id === p.property_id)?.unit,
          p.address_line1,
          p.city,
          x.name,
          x.title,
          x.tenant,
          x.email,
          x.payment_type,
          byLease(x)?.tenant,
        ) &&
        (filter === "All" ||
          (filter === "Expiring" && reminders.includes(x)) ||
          state.toUpperCase() === filter.toUpperCase() ||
          (filter === "Open" && state === "In progress") ||
          (filter === "Unpaid" && !x.paid_on)) &&
        (period === "All dates" || periodKey(x)?.startsWith(period)),
    );
  const financial = page === "Expenses";
  return (
    <div className={scrolled ? "app scrolled" : "app"}>
      {menu && <div className="shade" onClick={() => setMenu(false)} />}
      <aside className={menu ? "show" : ""}>
        <Logo />
        <nav
          ref={navRef}
          className={glider.ready ? "hasGlider" : ""}
          onKeyDown={handleNavKeyDown}
        >
          <span
            className="navGlider"
            aria-hidden="true"
            data-ready={glider.ready ? "true" : "false"}
            data-animate={glider.animate ? "true" : "false"}
            style={{
              "--glider-x": `${glider.x}px`,
              "--glider-y": `${glider.y}px`,
              "--glider-w": `${glider.width}px`,
              "--glider-h": `${glider.height}px`,
            }}
          />
          {nav.map((group, i) => (
            <React.Fragment key={i}>
              {(host || i > 0) && <div className="caption">
                {host ? ["Management", "Finances", "Operations"][i] : "Home hunting"}
              </div>}
              {group.map((key) => {
                const Icon = icons[key],
                  n =
                    key === "Applications" && host
                      ? pending.length
                      : key === "Messages"
                      ? messages.filter(
                          (m) => m.receiver_id === user && !m.is_read,
                        ).length
                      : key === "Notifications"
                      ? unread.length
                      : 0,
                  reminder =
                    key === "Notifications" && n === 0 && reminders.length > 0;
                return (
                  <button
                    key={key}
                    ref={(el) => {
                      if (el) navBtnRefs.current.set(key, el);
                      else navBtnRefs.current.delete(key);
                    }}
                    className={activeNavKey === key ? "active" : ""}
                    aria-current={
                      activeNavKey === key && key !== "Notifications"
                        ? "page"
                        : undefined
                    }
                    onClick={() =>
                      key === "Notifications" ? openNotifications() : go(key)
                    }
                  >
                    <Icon />
                    {key}
                    {n > 0 ? (
                      <em>{n}</em>
                    ) : (
                      reminder && (
                        <i
                          className="navDot"
                          title="Leases ending within 30 days"
                          aria-label="Leases ending within 30 days"
                        />
                      )
                    )}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </nav>
        <div className="bottom">
          <button
            className="sideAccount"
            aria-label="Account"
            onClick={() => open("Account")}
          >
            <span className="avatar">{initial(me.name)}</span>
            <span className="sideAccountName">
              <b>{me.name}</b>
              <small>{host ? "Property manager" : "Account profile"}</small>
            </span>
          </button>
          <button
            className="sideSettings"
            aria-label="Settings"
            title="Settings"
            onClick={() => open("Settings")}
          >
            <Settings />
          </button>
        </div>
      </aside>
      <main>
        <header className={scrolled ? "scrolled" : ""}>
          <div className="headerBar">
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <div className="brand-mobile">
            <Logo />
          </div>
          <button
            aria-label="Search or ask Glen"
            className="search"
            onClick={() => open("Search")}
          >
            <Search />
            <span>Search or ask Glen</span>
            <kbd>
              {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}
            </kbd>
          </button>
          </div>
        </header>
        <article>
          {activeComplex && (
            <button
              type="button"
              className="link"
              style={{ marginBottom: 12 }}
              onClick={returnToOverview}
            >
              ← Back to overview
            </button>
          )}
          <div className="heading">
            <h1>
              {page === "Overview"
                ? "Portfolio overview"
                : activeComplex?.building || page}
            </h1>
            <div className="flex">
              {!showCalendar && page === "Overview" && props.length > 0 && (
                <OverviewPeriodControl
                  period={overviewPeriod}
                  onPeriodChange={setOverviewPeriod}
                  pickedMonth={overviewMonth}
                  onMonthPick={(ym) => {
                    setOverviewMonth(ym);
                    setOverviewPeriod("Month");
                  }}
                  maxMonth={month}
                />
              )}
              {!showCalendar && activeComplex && props.length > 0 && (
                <MonthPicker
                  value={selected}
                  onChange={setSelected}
                  maxMonth={month}
                />
              )}
              {calendarSupported && (
                <CalendarViewToggle
                  active={showCalendar}
                  section={activeComplex ? complexTab : page}
                  onToggle={() => setCalendarMode((v) => !v)}
                />
              )}
              {host && !activeComplex && page === "Tenants" && (
                <button
                  className="secondary"
                  onClick={() => open("Import rent roll")}
                >
                  Import rent roll
                </button>
              )}
              {action && (
                <button
                  className="primary"
                  onClick={() =>
                    open(
                      action,
                      activeComplex
                        ? {
                            building: activeComplex.building,
                            address_line1: activeComplex.address,
                            city: activeComplex.city,
                            state: activeComplex.state,
                            zip_code: activeComplex.zip,
                            is_available: false,
                          }
                        : {},
                    )
                  }
                >
                  <Plus />
                  {action}
                </button>
              )}
            </div>
          </div>
          {config.demo && scenario && (
            <details className="scenario" key={page}>
              <summary>
                <span>
                  {scenario.preview.split("\n")[0]} — View assumptions
                </span>
                <ChevronDown className="foldChevron" size={14} aria-hidden="true" />
              </summary>
              <p>{scenario.preview.split("\n").slice(1).join("\n\n")}</p>
            </details>
          )}
          {error && !modal && <p role="alert">{error}</p>}
          <div className="pageStage" data-dir={navDirRef.current} key={routeKey}>
          {showTopLevelCalendar && (
            <CalendarView
              ctx={context}
              section={page}
              initialMonth={resolveInitialCalendarMonth({
                page,
                activeComplex: null,
                selected,
                period,
                today,
              })}
            />
          )}
          <React.Activity mode={showTopLevelCalendar ? "hidden" : "visible"}>
          {!host && page === "Neighbors" ? (
            <Neighbors key={user} {...{ user, config }} />
          ) : !host && page === "Home" ? (
            <ResidentHome {...context} />
          ) : page === "Payments" ? (
            <Payments
              {...context}
              {...{
                period,
                setPeriod,
                search,
                setSearch,
                setFilter,
                rentOnly,
                setRentOnly,
              }}
            />
          ) : page === "Books" && host ? (
            <Books {...context} />
          ) : page === "Listings" ? (
            <Listings {...context} />
          ) : page === "Valuation" ? (
            <Appraisal {...context} />
          ) : page === "Documents" ? (
            <>
              {!host && leases.some(l => l.pdf) && <section className="panel flush">
                {leases.filter(l => l.pdf).map(l => <Row key={l.lease_id} title={prop(l).name}
                  sub={`Shared lease PDF · ${date(l.start_date)}`} onClick={() => open("Lease details", l)} />)}
              </section>}
              <Documents {...context} />
            </>
          ) : page === "Projections" ? (
            <Projections {...context} />
          ) : page === "Properties" && host && activeComplex ? (
            <React.Suspense fallback={<p>Loading properties…</p>}>
              <Complexes
                key={activeComplex.id}
                {...context}
                complex={activeComplex}
                activeTab={complexTab}
                onTabChange={handleComplexTabChange}
                calendarMode={showCalendar}
              />
            </React.Suspense>
          ) : page === "Overview" || (page === "Properties" && host) ? (
            <React.Suspense
              fallback={<div className="empty">Loading portfolio…</div>}
            >
              <Overview
                {...context}
                overviewPeriod={overviewPeriod}
                selected={overviewSelected}
              />
            </React.Suspense>
          ) : host && (page === "Maintenance" || page === "Expenses") ? (
            <React.Suspense fallback={<div className="empty">Loading insights…</div>}>
              <SpendingExplorer
                key={`global-${page}-${filter}`}
                mode={page === "Maintenance" ? "maintenance" : "expenses"}
                ctx={context}
                initialFilter={filter}
              />
            </React.Suspense>
          ) : host &&
            (page === "Tenants" ||
              page === "Applications" ||
              page === "Leases") ? (
            <PeopleViews
              {...context}
              page={page}
              search={search}
              setSearch={setSearch}
              setFilter={setFilter}
            />
          ) : page === "Messages" ? (
            <Inbox
              {...{
                conversations,
                thread,
                setThread,
                messages,
                prop,
                user,
                run,
                busy,
              }}
            />
          ) : (
            <>
              <div className="tools">
                <input
                  placeholder={"Search " + page.toLowerCase()}
                  aria-label="Filter results"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {filters[page] && (
                  <Choice
                    label="Status"
                    value={filter}
                    onChange={setFilter}
                    options={["All", ...filters[page]].map((f) => [f, f])}
                  />
                )}
                {financial && (
                  <>
                    {rentOnly && (
                      <button onClick={() => setRentOnly(false)}>
                        Rent only ×
                      </button>
                    )}
                    <input
                      type="month"
                      aria-label="Month"
                      value={period === "All dates" ? "" : period}
                      onChange={(e) => setPeriod(e.target.value || "All dates")}
                    />
                    {period !== "All dates" && (
                      <button onClick={() => setPeriod("All dates")}>
                        All dates
                      </button>
                    )}
                    <b>{money(sum(rows.map((r) => r.x)))} total</b>
                  </>
                )}
              </div>
              {!rows.length ? (
                <div className="panel">
                  <Empty>
                    {search || filter !== "All" || period !== "All dates"
                      ? "No matching records"
                      : "No records yet"}
                  </Empty>
                </div>
              ) : page === "Find a home" ? (
                <div className="grid">
                  {rows.map(({ p }) => (
                    <button
                      key={p.property_id}
                      className="panel card"
                      onClick={() => open("Property details", p)}
                    >
                      <Thumb p={p} />
                      <div>
                        <div className="between">
                          <h2>{p.name}</h2>
                          <Tag>{host ? status(p) : "Available"}</Tag>
                        </div>
                        <p>
                          <MapPin />
                          {p.address_line1}, {p.city}
                        </p>
                        <div className="between">
                          <b>{money(p.rent_amount)} / mo</b>
                          <small>
                            {p.bedrooms} bed, {p.bathrooms} bath
                          </small>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <section className="panel flush">
                  {page === "Maintenance" ? (
                    <Repairs list={rows.map((r) => r.x)} {...{ prop, open }} />
                  ) : (
                    rows.map(({ p, x, state }) => {
                      const app = page === "Applications",
                        exp = page === "Expenses";
                      return (
                        <Row
                          key={
                            x.application_id ||
                            x.payment_id ||
                            x.id ||
                            x.lease_id
                          }
                          title={!host ? p.name : app ? x.name : exp ? x.title : x.tenant}
                          left={<Thumb p={p} />}
                          sub={
                            (host ? p.name + " — " : "") +
                            (app
                              ? date(x.submitted_at)
                              : financial
                              ? date(periodKey(x))
                              : date(x.start_date) + " – " + date(x.end_date))
                          }
                          right={
                            <>
                              {financial && <b>{money(x.amount)}</b>}
                              {!exp && <Tag>{state}</Tag>}
                            </>
                          }
                          onClick={() =>
                            open(
                              app
                                ? "Application"
                                : exp
                                ? "Expense"
                                : "Lease details",
                              x,
                            )
                          }
                        />
                      );
                    })
                  )}
                </section>
              )}
            </>
          )}
          </React.Activity>
          </div>
        </article>
      </main>
      {modal && (
        <div
          className="shade modal"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) close();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={modal.title === "Search" ? "Search or ask Glen" : modal.title}
            className={modal.title === "Search" ? "panel palette" : "panel"}
            key={modal.title}
          >
            {modal.title !== "Search" && (
              <div className="between">
                <h2>{modal.title}</h2>
                <button type="button" aria-label="Close" onClick={close}>
                  <X />
                </button>
              </div>
            )}
            <Details
              {...context}
              props={
                activeComplex
                  ? props.filter((p) =>
                      data.groups.some(
                        (g) =>
                          g.complex_id === activeComplex.id &&
                          g.property_id === p.property_id,
                      ),
                    )
                  : props
              }
              {...modal}
            />
            {error && <p role="alert">{error}</p>}
          </section>
        </div>
      )}
      {assistant && (
        <Assistant
          {...context}
          dialogue={dialogue}
          setDialogue={setDialogue}
          initialPrompt={prompt}
          clearInitialPrompt={() => setPrompt(null)}
          dismiss={() => showAssistant(false)}
        />
      )}
      {toast && (
        <div
          key={toast.id}
          className="toast"
          role={toast.tone === "error" ? "alert" : "status"}
          aria-live={toast.tone === "error" ? "assertive" : "polite"}
          data-tone={toast.tone}
          data-state={toast.closing ? "closing" : "open"}
          onMouseEnter={() => setToastPaused(true)}
          onMouseLeave={() => setToastPaused(false)}
          onFocus={() => setToastPaused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) {
              setToastPaused(false);
            }
          }}
        >
          <span className="toastMark" aria-hidden="true">
            {toast.tone === "success" ? (
              <svg viewBox="0 0 16 16" fill="none">
                <path
                  className="toastCheckPath"
                  d="M3.5 8.4L6.6 11.4L12.6 4.8"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : toast.tone === "error" ? (
              <AlertCircle size={14} />
            ) : (
              <Info size={14} />
            )}
          </span>
          <span className="toastMessage">{toast.message}</span>
          <button
            type="button"
            className="toastClose"
            aria-label="Dismiss notification"
            onClick={() => dismissToast(false)}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
function Inbox({
  conversations,
  thread,
  setThread,
  messages,
  prop,
  user,
  run,
  busy,
}) {
  const list = thread
    ? messages.filter(
        (m) =>
          m.property_id === thread.property_id &&
          [m.sender_id, m.receiver_id].includes(thread.to),
      )
    : [];
  useEffect(() => {
    document
      .querySelector(".stream")
      ?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [list.length, thread]);
  useEffect(() => {
    if (thread && list.some((m) => m.receiver_id === user && !m.is_read))
      api("read", { to: thread.to, property: thread.property_id }).catch(
        () => {},
      );
  }, [thread, list.length]);
  const entries = [...conversations];
  if (!entries.length && !thread) {
    return (
      <div className="panel inbox inboxEmpty">
        <div className="opsEmpty">
          <span className="opsEmptyIcon" aria-hidden="true">
            <MessageSquare size={20} />
          </span>
          <h2>No messages yet</h2>
        </div>
      </div>
    );
  }
  return (
    <div className={"panel inbox " + (thread ? "inboxOpen" : "inboxListOnly")}>
      <div className="threads">
        {entries.map(([k, x]) => {
          const unread = messages.some(
            (m) =>
              m.property_id === x.property_id &&
              m.sender_id === x.to &&
              !m.is_read,
          );
          const isActive =
            thread &&
            thread.property_id === x.property_id &&
            thread.to === x.to;
          return (
            <div
              key={k}
              className={
                "inboxThreadItem" +
                (isActive ? " isActive" : "") +
                (unread ? " isUnread" : "")
              }
            >
              <Row
                left={<span className="avatar">{initial(x.name)}</span>}
                right={
                  unread ? (
                    <span className="inboxUnread" aria-label="Unread">
                      <i />
                    </span>
                  ) : null
                }
                title={
                  <span className="inboxTitle">
                    <span className="inboxName">{x.name}</span>
                    <span className="inboxPlace">
                      {formatUnitName(prop(x).name)}
                    </span>
                  </span>
                }
                sub={x.notes}
                onClick={() => setThread(x)}
              />
            </div>
          );
        })}
      </div>
      {thread && (
        <div className="conversation">
          <div className="inboxConvHead">
            <button
              type="button"
              className="inboxBack"
              aria-label="Back to messages"
              onClick={() => setThread(null)}
            >
              ← Messages
            </button>
            <b>
              {thread.name} — {formatUnitName(prop(thread).name)}
            </b>
          </div>
          <div className="stream">
            {list.map((m) => (
              <div
                key={m.message_id}
                className={m.sender_id === user ? "self" : ""}
              >
                {m.content}
                <small>
                  <Parts
                    items={[
                      new Date(m.sent_at).toLocaleString(),
                      m.sender_id === user && (m.is_read ? "Read" : "Sent"),
                    ]}
                  />
                </small>
              </div>
            ))}
          </div>
          <form
            key={thread.to + thread.property_id}
            className="flex"
            onSubmit={async (e) => {
              e.preventDefault();
              let f = e.target;
              if (
                await run(
                  "message",
                  {
                    property: thread.property_id,
                    to: thread.to,
                    notes: f.notes.value,
                  },
                  "Message sent",
                )
              )
                f.reset();
            }}
          >
            <input required name="notes" placeholder="Write a message" />
            <button className="primary" aria-label="Send" disabled={busy}>
              <Send />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
