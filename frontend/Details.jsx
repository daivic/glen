import { residentShare } from "./collectionsChart";
import ComplexForm from "./ComplexForm";
import { PropertyAddressBlock } from "./PropertyStart";
import TermActions from "./TermActions";
import ImportRoll from "./ImportRoll.jsx";
import { BillForm } from "./Bills";
import { ExpenseAccount } from "./Reports";
import { PaymentDetails, paymentState } from "./Payments";
import { ChannelForm } from "./Listings";
import { ListingIntegration } from "./ListingIntegration.jsx";
import { PurchaseFields, Investment } from "./Investment.jsx";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Bell,
  Feather,
  CalendarDays,
  Search,
  ArrowRight,
  Building2,
  UserRound,
  LogOut,
  ArrowLeftRight,
  Download,
  MessageSquare,
  ChevronRight,
  KeyRound,
  ShieldCheck,
  Settings,
  X,
  CornerDownLeft,
} from "lucide-react";
import { CopyButton, TraySurface } from "./DialogCraft.jsx";
import { computeHighlightRect } from "./dialogCraft.js";
import "./operations.css";
import {
  Field,
  Amount,
  Row,
  Tag,
  Empty,
  Thumb,
  date,
  today,
  api,
  download,
  readFile,
  Parts,
  money,
  status,
  initial,
} from "./common";
function Info({ values }) {
  return (
    <dl>
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
function CommandPalette({
  config,
  host,
  user,
  data,
  leases,
  applications,
  prop,
  go,
  open,
  close,
  askGlen,
  openNotifications,
}) {
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(0);
  const itemRefs = useRef([]);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const highlightReadyRef = useRef(false);
  const [highlight, setHighlight] = useState({
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    ready: false,
    animated: false,
  });

  const raw = q.trim();
  const term = raw.toLowerCase();
  const match = (s) => s.toLowerCase().includes(term);
  const pages = (
    host
      ? [
          "Overview",
          "Listings",
          "Projections",
          "Valuation",
          "Tenants",
          "Books",
          "Expenses",
        ]
      : ["Home", ...(config.neighbors ? ["Neighbors"] : []), "Find a home"]
  )
    .concat([
      "Payments",
      "Leases",
      "Maintenance",
      "Applications",
      "Documents",
      "Messages",
      "Notifications",
      "Settings",
    ])
    .filter(
      (name) =>
        match(name) || (host && name === "Overview" && match("properties")),
    );
  const results = term
    ? [
        ...data.properties
          .filter(
            (a) =>
              (host ? a.host_id === user : a.host_id !== user) &&
              match(a.name + " " + a.city + " " + a.address_line1),
          )
          .map((a) => [a, a.name, a.city, "Property details"]),
        ...leases
          .filter((l) => match(l.tenant))
          .map((l) => [l, l.tenant, prop(l).name, "Lease details"]),
        ...applications
          .filter((a) => match(a.name))
          .map((a) => [
            a,
            a.name,
            "Application — " + prop(a).name,
            "Application",
          ]),
      ]
    : [];
  const visiblePages = term ? pages : pages.slice(0, 5);
  const jump = (name) =>
    name === "Settings"
      ? open(name)
      : name === "Notifications"
      ? openNotifications()
      : go(name);
  const actions = [
    () => askGlen(raw, Boolean(raw)),
    ...results.map(([a, , , t]) => () => open(t, a)),
    ...visiblePages.map((name) => () => jump(name)),
  ];
  const cursor = Math.min(pick, Math.max(0, actions.length - 1));

  useEffect(() => {
    const el = itemRefs.current[cursor];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [cursor]);

  useLayoutEffect(() => {
    const measure = () => {
      const rect = computeHighlightRect(listRef.current, itemRefs.current[cursor]);
      if (!rect) return;
      const animated = highlightReadyRef.current;
      highlightReadyRef.current = true;
      setHighlight({ ...rect, ready: true, animated });
    };
    measure();
    const listEl = listRef.current;
    if (!listEl || typeof ResizeObserver !== "function") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(listEl);
    return () => ro.disconnect();
  }, [cursor, raw, results.length, visiblePages.length]);

  return (
    <div className="finder paletteInner">
      <div className="paletteHead">
        <div className="queryBox">
          <Search size={17} aria-hidden="true" />
          <input
            ref={inputRef}
            autoFocus
            role="combobox"
            aria-label="Search or ask Glen"
            aria-expanded="true"
            aria-controls="palette-listbox"
            aria-activedescendant={`palette-opt-${cursor}`}
            placeholder="Search or ask Glen…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPick(0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setPick((i) => Math.min(actions.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setPick((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && actions[cursor]) {
                e.preventDefault();
                actions[cursor]();
              } else if (e.key === "Escape") {
                e.preventDefault();
                close();
              }
            }}
          />
          {q && (
            <button
              type="button"
              className="paletteClear"
              aria-label="Clear search"
              onClick={() => {
                setQ("");
                setPick(0);
                inputRef.current?.focus();
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>
        <button
          type="button"
          className="paletteClose"
          aria-label="Close"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>
      <div
        id="palette-listbox"
        role="listbox"
        ref={listRef}
        className={highlight.ready ? "paletteList hasHighlight" : "paletteList"}
      >
        {highlight.ready && (
          <div
            className={
              "paletteHighlight" +
              (cursor === 0 ? " isAccent" : "") +
              (highlight.animated ? " isAnimated" : "")
            }
            aria-hidden="true"
            style={{
              transform: `translate3d(${highlight.left}px, ${highlight.top}px, 0)`,
              width: `${highlight.width}px`,
              height: `${highlight.height}px`,
            }}
          />
        )}
        <div
          id="palette-opt-0"
          role="option"
          aria-selected={cursor === 0}
          ref={(el) => (itemRefs.current[0] = el)}
          onMouseEnter={() => setPick(0)}
          className={
            "finderItem askItem" + (cursor === 0 ? " active" : "")
          }
        >
          <Row
            title={raw ? `Ask Glen: “${raw}”` : "Ask Glen"}
            sub={
              raw
                ? undefined
                : host
                  ? "Rent, cash flow, bills, or valuation"
                  : "Payments, leases, or maintenance"
            }
            left={
              <span className="rowIcon accent" aria-hidden="true">
                <Feather size={16} />
              </span>
            }
            right={
              cursor === 0 ? (
                <span className="paletteEnter" aria-hidden="true">
                  <CornerDownLeft size={13} />
                </span>
              ) : null
            }
            onClick={() => askGlen(raw, Boolean(raw))}
          />
        </div>
        {!!results.length && (
          <div className="paletteGroup">
            <h3>Matches</h3>
            {results.map(([a, name, sub, t], i) => {
              const idx = i + 1;
              return (
                <div
                  key={i}
                  id={`palette-opt-${idx}`}
                  role="option"
                  aria-selected={cursor === idx}
                  ref={(el) => (itemRefs.current[idx] = el)}
                  onMouseEnter={() => setPick(idx)}
                  className={cursor === idx ? "finderItem active" : "finderItem"}
                >
                  <Row
                    title={name}
                    sub={sub}
                    left={
                      <span className="rowIcon" aria-hidden="true">
                        {t === "Property details" ? (
                          <Building2 size={15} />
                        ) : (
                          <UserRound size={15} />
                        )}
                      </span>
                    }
                    right={
                      cursor === idx ? (
                        <span className="paletteEnter" aria-hidden="true">
                          <CornerDownLeft size={13} />
                        </span>
                      ) : null
                    }
                    onClick={() => open(t, a)}
                  />
                </div>
              );
            })}
          </div>
        )}
        {!!visiblePages.length && (
          <div className="paletteGroup">
            <h3>Go to</h3>
            {visiblePages.map((name, i) => {
              const idx = 1 + results.length + i;
              return (
                <div
                  key={name}
                  id={`palette-opt-${idx}`}
                  role="option"
                  aria-selected={cursor === idx}
                  ref={(el) => (itemRefs.current[idx] = el)}
                  onMouseEnter={() => setPick(idx)}
                  className={cursor === idx ? "finderItem active" : "finderItem"}
                >
                  <Row
                    title={name}
                    left={
                      <span className="rowIcon" aria-hidden="true">
                        <ArrowRight size={15} />
                      </span>
                    }
                    right={
                      cursor === idx ? (
                        <span className="paletteEnter" aria-hidden="true">
                          <CornerDownLeft size={13} />
                        </span>
                      ) : null
                    }
                    onClick={() => jump(name)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
export default function Details({
  data,
  refresh,
  props,
  applications,
  leases,
  charges,
  go,
  open,
  prop,
  byLease,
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
  toast,
  askGlen,
  openNotifications,
  title,
  item: x,
}) {
  const [q, setQ] = useState(""),
    [image, setImage] = useState(0);
  const [pick, setPick] = useState(0);
  const p = prop(x),
    property = x.property_id,
    owner = p.host_id === user;
  const record = data.investments.find((i) => i.property_id === property);
  const act = (path, more, msg) => run(path, { property, ...more }, msg);
  const submit = (label, fn) => (children) =>
    (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            let f = new FormData(e.target);
            await fn(Object.fromEntries(f), f);
          } catch (e) {
            setError(e.message);
          }
        }}
      >
        {children}
        <button disabled={busy} className="primary">
          {busy ? "Saving…" : label}
        </button>
      </form>
    );
  const approved = applications.filter((a) => a.status === "APPROVED");
  const mine = leases.filter((l) => l.property_id === property),
    app = applications.find((a) => a.property_id === property);
  const preview = (
    <div className="flex">
      <Thumb p={p} />
      <b>{p.name}</b>
    </div>
  );
  const message = (to, name) => (
    <button className="secondary" onClick={() => chat(p, to, name)}>
      <MessageSquare />
      Message {name}
    </button>
  );
  const active = leases.filter(
    (l) => l.start_date <= today && l.end_date >= today,
  );
  const leaseForm = (x) => (
    <button className="primary" onClick={() => open("Lease terms", x)}>
      Set lease terms
    </button>
  );
  const offline = mine.find((l) => l.offline);
  switch (title) {
    case "Migrate from AppFolio":
    case "Import rent roll":
      return host ? (
        <ImportRoll
          appfolio={title === "Migrate from AppFolio"}
          draft={x.draft}
          {...{ data, run, busy, go, config }}
        />
      ) : null;
    case "Connect resident":
      return owner
        ? submit("Connect verified account", (v) =>
            act(
              "connect-resident",
              { ...v, id: x.lease_id },
              "Resident connected",
            ),
          )(
            <>
              {preview}
              <p>
                Confirm the account belongs to {x.tenant} using a trusted
                contact method. This grants access to the existing lease,
                attached PDF, payment history and future charges.
              </p>
              <Field
                name="to"
                label="Approved account"
                options={[
                  ["", "Choose account"],
                  ...approved
                    .filter((a) => a.property_id === property)
                    .map((a) => [a.application_id, a.name + " (" + a.email + ")"]),
                ]}
              />
              <Field
                name="email"
                type="email"
                label="Re-enter verified email"
              />
            </>,
          )
        : null;
    case "New bill":
    case "New vendor":
    case "Edit vendor":
    case "Bill details":
      return host ? (
        <BillForm
          {...{ data, x, title, props, prop, open, run, submit, busy }}
        />
      ) : null;
    case "Invite tenant": {
      const options = props
        .filter(
          (a) =>
            !a.booked ||
            leases.some((l) => l.offline && l.property_id === a.property_id),
        )
        .map((a) => [a.property_id, a.name]);
      if (!options.length)
        return (
          <p>
            Add a property without an active or upcoming lease first. You can
            keep it off the market.
          </p>
        );
      if (q)
        return (
          <>
            <p>
              Share this private link with the intended tenant only. It works
              once and expires in seven days. After they join, verify their
              identity in Applications. For imports, connect the existing lease.
            </p>
            <input
              aria-label="Invitation link"
              value={q}
              readOnly
              onFocus={(e) => e.target.select()}
            />
            <CopyButton
              className="primary"
              text={q}
              label="Copy invitation"
              onCopied={() => toast("Invitation copied")}
              onError={() => setError("Select and copy the link above.")}
            />
          </>
        );
      return submit("Create invitation", async (v) => {
        let res = await api("invite?property=" + v.property, {});
        setQ(location.origin + "/?invite=" + res.token);
      })(
        <>
          <p>
            Invite an existing tenant without a rental application. A new link
            replaces any previous invitation for this property. Verify the
            tenant before creating a lease.
          </p>
          <Field
            label="Property"
            options={options}
            name="property"
            value={property}
          />
        </>,
      );
    }
    case "Tenant invitation":
      return submit("Accept invitation", async (v) => {
        if (
          await run(
            "join",
            { id: x.id, property: x.property, ...v },
            "Invitation accepted",
          )
        )
          go("Applications");
      })(
        <>
          <p>
            Join {x.name} with {x.owner}? Your account name, email and phone
            number will be shared with the host. This does not sign a lease.
          </p>
          <Field label="Phone" name="phone" type="tel" />
        </>,
      );
    case "Recovery code":
      return q ? (
        <>
          <p>
            Save this code somewhere private. It works once and is invalidated
            by a password change or a new code.
          </p>
          <input
            aria-label="Recovery code"
            readOnly
            value={q}
            onFocus={(e) => e.target.select()}
          />
        </>
      ) : (
        submit("Generate recovery code", async (v) =>
          setQ((await api("recovery", v)).code),
        )(<Field name="current" type="password" label="Current password" />)
      );
    case "Account": {
      const signOut = async () => {
        await api("logout", {});
        localStorage.session = Date.now();
        location.assign("/");
      };
      return (
        <TraySurface title="Account" className="prefs opsDialog">
          <div className="profile">
            <span className="avatar">{initial(me.name)}</span>
            <div className="profileMeta">
              <b>{me.name}</b>
              <small>{me.email}</small>
              <div className="opsRoleMeta">
                {host ? "Host account" : "Renter account"}
              </div>
            </div>
          </div>
          <div className="opsRows">
            <button
              type="button"
              className="dialogRow"
              onClick={() => open("Settings")}
            >
              <span className="rowIcon" aria-hidden="true">
                <Settings size={16} />
              </span>
              <span className="grow">
                Workspace &amp; security settings
              </span>
              <ChevronRight
                size={15}
                className="rowChevron"
                aria-hidden="true"
              />
            </button>
          </div>
          <div className="opsDivider" />
          <div className="opsRows">
            <button
              type="button"
              className="dialogRow dangerRow"
              onClick={signOut}
            >
              <span className="rowIcon danger" aria-hidden="true">
                <LogOut size={16} />
              </span>
              <span className="grow">Sign out</span>
            </button>
          </div>
        </TraySurface>
      );
    }
    case "Settings": {
      const hasSecurity = !me.email.endsWith("@demo.glen.invalid");
      return (
        <TraySurface title="Settings" className="prefs opsDialog">
          <h3 className="opsSectionLabel">Workspace</h3>
          <div className="opsRows">
            {(!config.demo || hasSecurity) && <button type="button" className="dialogRow" onClick={switchRole}>
              <span className="rowIcon" aria-hidden="true">
                <ArrowLeftRight size={16} />
              </span>
              <span className="grow">
                Switch to {host ? "renter" : "host"} view
              </span>
              <ChevronRight
                size={15}
                className="rowChevron"
                aria-hidden="true"
              />
            </button>}
            {config.demo && (
              <button
                type="button"
                className="dialogRow"
                onClick={() =>
                  login(
                    me.email.startsWith("demo@") ? "renter" : "demo",
                    {},
                    me.email.startsWith("demo@") ? "Renter" : "Host",
                  )
                }
              >
                <span className="rowIcon" aria-hidden="true">
                  <UserRound size={16} />
                </span>
                <span className="grow">
                  Open {me.email.startsWith("demo@") ? "renter" : "host"} demo
                </span>
                <ChevronRight
                  size={15}
                  className="rowChevron"
                  aria-hidden="true"
                />
              </button>
            )}
            <button
              type="button"
              className="dialogRow"
              onClick={() => open("Account")}
            >
              <span className="rowIcon" aria-hidden="true">
                <UserRound size={16} />
              </span>
              <span className="grow">
                Account
                <span className="opsRowSub">
                  <Parts items={[me.name, me.email]} />
                </span>
              </span>
              <ChevronRight
                size={15}
                className="rowChevron"
                aria-hidden="true"
              />
            </button>
          </div>
          {host && <ListingIntegration data={data} refresh={refresh} />}
          {hasSecurity && (
            <>
              <h3 className="opsSectionLabel">Security</h3>
              <div className="opsRows">
                {config.private && (
                  <div className="dialogMetaRow">
                    Two-step verification enabled
                  </div>
                )}
                <button
                  type="button"
                  className="dialogRow"
                  onClick={() => open("Change password")}
                >
                  <span className="rowIcon" aria-hidden="true">
                    <KeyRound size={16} />
                  </span>
                  <span className="grow">Change password</span>
                  <ChevronRight
                    size={15}
                    className="rowChevron"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  className="dialogRow"
                  onClick={() => open("Recovery code")}
                >
                  <span className="rowIcon" aria-hidden="true">
                    <ShieldCheck size={16} />
                  </span>
                  <span className="grow">Recovery code</span>
                  <ChevronRight
                    size={15}
                    className="rowChevron"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </>
          )}
          <div className="opsDivider" />
          <div className="opsRows">
            <button
              type="button"
              className="dialogRow dangerRow"
              onClick={async () => {
                await api("logout", {});
                localStorage.session = Date.now();
                location.assign("/");
              }}
            >
              <span className="rowIcon danger" aria-hidden="true">
                <LogOut size={16} />
              </span>
              <span className="grow">Sign out</span>
            </button>
          </div>
        </TraySurface>
      );
    }
    case "Change password":
      return submit("Change password", (v) => run("password", v))(
        <>
          <Field label="Current password" type="password" name="current" />
          <Field
            label="New password"
            name="password"
            type="password"
            minLength={config.private ? 12 : 8}
          />
        </>,
      );
    case "Search":
      return (
        <CommandPalette
          config={config}
          {...{
            host,
            user,
            data,
            leases,
            applications,
            prop,
            go,
            open,
            close,
            askGlen,
            openNotifications,
          }}
        />
      );
    case "Notifications": {
      const expiring = leases.filter(
        (l) =>
          l.end_date >= today &&
          Date.parse(l.end_date) - Date.parse(today) <= 30 * 86400000,
      );
      const fresh = (n) => x.unread?.includes(n.id);
      const newNotices = data.notices.filter((n) => !!fresh(n));
      const earlierNotices = data.notices.filter((n) => !fresh(n));
      const groups = [
        ...(newNotices.length ? [["New", newNotices, true]] : []),
        ...(earlierNotices.length
          ? [[newNotices.length ? "Earlier" : "Recent", earlierNotices, false]]
          : []),
      ];
      return (
        <div className="finder noticesDialog opsDialog">
          {!!expiring.length && (
            <>
              <h3>Ending soon</h3>
              <div className="opsNoticeList">
                {expiring
                  .sort((a, b) => a.end_date.localeCompare(b.end_date))
                  .map((l) => (
                    <Row
                      key={l.lease_id}
                      left={
                        <span className="rowIcon accent" aria-hidden="true">
                          <CalendarDays size={15} />
                        </span>
                      }
                      title={prop(l).name}
                      sub={l.tenant + " — Ends " + date(l.end_date)}
                      onClick={() => open("Lease details", l)}
                    />
                  ))}
              </div>
            </>
          )}
          {groups.map(([group, list, isNew]) => (
            <React.Fragment key={group}>
              <h3>{group}</h3>
              <div className="opsNoticeList">
                {list.map((n) => (
                  <Row
                    key={n.id}
                    left={
                      <span
                        className={isNew ? "rowIcon accent" : "rowIcon"}
                        aria-hidden="true"
                      >
                        <Bell size={15} />
                      </span>
                    }
                    title={n.body}
                    sub={
                      n.page +
                      " — " +
                      new Date(n.created).toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })
                    }
                    onClick={() => go(n.page)}
                  />
                ))}
              </div>
            </React.Fragment>
          ))}
          {!expiring.length && !data.notices.length && (
            <Empty>
              You're caught up. No upcoming lease deadlines or updates.
            </Empty>
          )}
        </div>
      );
    }
    case "Track ad":
    case "Update ad":
      return <ChannelForm item={x} run={run} busy={busy} />;
    case "Listing text":
      return (
        <textarea
          rows={12}
          readOnly
          defaultValue={x.text}
          onFocus={(e) => e.target.select()}
        />
      );
    case "Add property":
    case "Add unit":
    case "Edit property":
      if (title === "Add property" && !x.single)
        return (
          <ComplexForm
            {...{ open, submit, run, x }}
            existingProperties={props}
          />
        );
      const group = data.groups.find((g) => g.property_id === property);
      const unitMode = title === "Add unit";

      return submit(x.property_id ? "Save changes" : title, async (v, f) => {
        if (group && v.title === group.building + " · " + group.unit)
          v.title = "";
        if (unitMode && v.unit.trim() && v.address === x.address_line1)
          v.address += ", Unit " + v.unit.trim();
        if (
          group &&
          v.address.endsWith(", Unit " + group.unit) &&
          v.unit.trim()
        )
          v.address = v.address.slice(0, -group.unit.length) + v.unit.trim();
        let files = f.getAll("photos").filter((a) => a.size);
        if (files.reduce((n, a) => n + a.size, 0) > 8 * 1024 * 1024)
          throw Error("Choose photos totaling 8 MB or less.");
        await run(
          "property",
          {
            ...v,
            title:
              v.title.trim() ||
              (v.building.trim() && v.unit.trim()
                ? v.building.trim() + " · " + v.unit.trim()
                : ""),
            id: x.property_id,
            financing: v.clearInvestment ? "clear" : v.financing,
            valued: v.valuation ? today : undefined,
            available: !!v.available,
            photos: await Promise.all(files.map(readFile)),
            remove: f.getAll("remove"),
            amenities: f.getAll("amenities"),
          },
          x.property_id ? "Property updated" : "Property added",
        );
      })(
        <>
          {!unitMode && !x.property_id && (
            <PropertyAddressBlock
              label="Street address and unit"
              initial={x}
              existingProperties={props}
              open={open}
            />
          )}
          <div className="pair">
            <Field
              label="Property name"
              name="title"
              value={x.title}
              optional
              placeholder="Optional"
            />
            <Field
              label="Type"
              name="kind"
              value={x.property_type || "APARTMENT"}
              options={["HOME", "APARTMENT", "ROOM"]}
            />
          </div>
          <div className="pair">
            <Field
              label="Apartment complex"
              name="building"
              readOnly={unitMode}
              list="buildings"
              optional
              maxLength={90}
              placeholder="Optional"
              value={
                x.building ||
                data.groups.find((g) => g.property_id === property)?.building
              }
            />
            <datalist id="buildings">
              {[...new Set(data.groups.map((g) => g.building))].map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
            <Field
              label="Unit number"
              name="unit"
              optional={!unitMode}
              maxLength={32}
              placeholder="e.g. 201"
              value={data.groups.find((g) => g.property_id === property)?.unit}
            />
          </div>
          {(unitMode || Boolean(x.property_id)) && (
            <>
              <Field
                label="Street address and unit"
                name="address"
                value={x.address_line1}
              />
              <div className="triple">
                <Field label="City" name="city" value={x.city} />
                <Field label="State" name="state" value={x.state} />
                <Field label="ZIP code" name="zip" value={x.zip_code} />
              </div>
            </>
          )}
          <div className="pair">
            <Amount
              label="Monthly rent ($)"
              name="rent"
              value={x.rent_amount || ""}
            />
            <Field
              label="Area (sq ft)"
              name="area"
              type="number"
              min="1"
              optional
              value={x.square_footage}
            />
          </div>
          <div className="pair">
            <Field
              label="Bedrooms"
              name="beds"
              type="number"
              min="0"
              value={x.bedrooms ?? 1}
            />
            <Field
              label="Bathrooms"
              name="baths"
              type="number"
              min="0"
              step=".5"
              value={x.bathrooms ?? 1}
            />
          </div>
          <PurchaseFields record={record} />
          <Field
            label="Description"
            name="description"
            type="textarea"
            optional
            value={x.description}
          />
          <div className="checks">
            {[
              "Parking",
              "Laundry",
              "Air conditioning",
              "Pets allowed",
              "Balcony",
              "Gym",
            ].map((s) => (
              <label key={s}>
                <input
                  type="checkbox"
                  name="amenities"
                  value={s}
                  defaultChecked={x.amenities?.includes(s)}
                />
                {s}
              </label>
            ))}
          </div>
          {x.images?.map((a) => (
            <label className="check" key={a.id}>
              <img className="thumb" src={a.url} />
              <input type="checkbox" name="remove" value={a.id} />
              Remove photo
            </label>
          ))}
          <label>
            Photos (8 MB total)
            <input
              type="file"
              name="photos"
              accept="image/jpeg,image/png,image/webp"
              multiple
            />
          </label>
          {!x.booked && (
            <label className="check">
              <input
                type="checkbox"
                defaultChecked={x.is_available ?? true}
                name="available"
              />
              List for rent
            </label>
          )}
        </>,
      );
    case "Property details":
      return (
        <>
          {p.images && (
            <>
              <img className="cover" src={p.images[image].url} />
              {p.images.length > 1 && (
                <div className="flex gallery">
                  {p.images.map((a, i) => (
                    <button key={i} onClick={() => setImage(i)}>
                      <img className="thumb" src={a.url} />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="between">
            <h2>{p.name}</h2>
            <Tag>{status(p)}</Tag>
          </div>
          <p>
            {p.address_line1}, {p.city}, {p.state} {p.zip_code}
          </p>
          <b>{money(p.rent_amount)} / month</b>
          <p>
            <Parts
              items={[
                p.property_type,
                p.bedrooms + " bed",
                p.bathrooms + " bath",
                p.square_footage && p.square_footage + " sq ft",
              ]}
            />
          </p>
          {p.description}
          <small>{p.amenities?.join(", ")}</small>
          {mine.map((l) => (
            <Row
              key={l.lease_id}
              title={l.tenant}
              sub={
                l.end_date === "9999-12-31"
                  ? "Month-to-month"
                  : "Lease ends " + date(l.end_date)
              }
              onClick={() => open("Lease details", l)}
            />
          ))}
          {owner ? (
            <>
              {data.groups.find((g) => g.property_id === property) && (
                <button
                  className="link"
                  onClick={() =>
                    go(
                      "Valuation",
                      data.groups.find((g) => g.property_id === property)
                        .building,
                    )
                  }
                >
                  View complex valuation
                </button>
              )}
              <Investment
                record={record}
                property={p}
                open={open}
                run={run}
                busy={busy}
              />
              {applications
                .filter((a) => a.property_id === property)
                .map((a) => (
                  <Row
                    key={a.application_id}
                    title={a.name}
                    sub="Application"
                    right={<Tag>{a.status}</Tag>}
                    onClick={() => open("Application", a)}
                  />
                ))}
              <button
                className="primary"
                onClick={() => open("Edit property", p)}
              >
                Edit property
              </button>
              {p.is_available && !p.booked && (
                <CopyButton
                  className="secondary"
                  text={location.origin + "/?listing=" + property}
                  label="Copy listing link"
                  onCopied={() => toast("Listing link copied")}
                  onError={() => setQ(location.origin + "/?listing=" + property)}
                />
              )}
              {q && (
                <input readOnly value={q} onFocus={(e) => e.target.select()} />
              )}
              {!mine.length && (
                <button
                  className="danger"
                  onClick={() => open("Delete property", p)}
                >
                  Delete property
                </button>
              )}
            </>
          ) : (
            <>
              {app && app.status !== "WITHDRAWN" ? (
                <button
                  className="primary"
                  onClick={() => open("Application", app)}
                >
                  View application
                </button>
              ) : (
                p.is_available &&
                !p.booked && (
                  <button
                    className="primary"
                    onClick={() => open("Apply for rental", p)}
                  >
                    Apply now
                  </button>
                )
              )}
              {message(p.host_id, p.owner)}
            </>
          )}
        </>
      );
    case "Delete property":
      return (
        <>
          <p>
            Delete {p.name} and its photos? Properties with activity must be
            kept. Uncheck “List for rent” to take one off the market.
          </p>
          <button
            className="danger"
            disabled={busy}
            onClick={() => act("delete", {}, "Property deleted")}
          >
            Confirm deletion
          </button>
        </>
      );
    case "Apply for rental":
      return submit("Submit application", (v) =>
        act("apply", v, "Application submitted"),
      )(
        <>
          {preview}
          <p>
            <Parts items={[me.name, me.email]} />
          </p>
          <Field name="phone" label="Phone" type="tel" />
          <Field
            label="Preferred move-in date"
            name="move"
            type="date"
            min={today}
          />
          <Field label="Rental history" name="history" type="textarea" />
          <Field label="Employment details" name="employment" type="textarea" />
          <Field
            label="Message to host"
            optional
            name="notes"
            type="textarea"
          />
        </>,
      );
    case "Application":
      return (
        <>
          {preview}
          <Tag>{x.status}</Tag>
          <Info
            values={{
              Applicant: x.name,
              Email: x.email,
              Phone: x.personal_info?.phone,
              "Move-in date": date(x.personal_info?.move),
              "Rental history": x.rental_history,
              Employment: x.employment_details,
              Notes: x.personal_info?.notes,
            }}
          />
          {x.status === "PENDING" && (
            <div className="pair">
              {(owner ? ["APPROVED", "REJECTED"] : ["WITHDRAWN"]).map(
                (s, i) => (
                  <button
                    className={i ? "danger" : "primary"}
                    key={s}
                    disabled={busy}
                    onClick={() =>
                      act("decision", { id: x.application_id, status: s })
                    }
                  >
                    {
                      {
                        APPROVED: "Approve",
                        REJECTED: "Reject",
                        WITHDRAWN: "Withdraw",
                      }[s]
                    }
                  </button>
                ),
              )}
            </div>
          )}
          {owner &&
            x.status === "APPROVED" &&
            (offline ? (
              <button
                className="primary"
                onClick={() => open("Connect resident", offline)}
              >
                Connect existing lease
              </button>
            ) : (
              leaseForm(x)
            ))}
          {owner ? message(x.guest_id, x.name) : message(p.host_id, p.owner)}
        </>
      );
    case "Create lease":
      return approved.length ? (
        approved.map((a) => (
          <Row
            key={a.application_id}
            title={a.name}
            sub={prop(a).name}
            onClick={() => open("Lease terms", a)}
          />
        ))
      ) : (
        <>
          <p>
            Approve a rental application first. To invite a renter, copy the
            listing link from an available property.
          </p>
          <button className="primary" onClick={() => go("Applications")}>
            View applications
          </button>
        </>
      );
    case "Lease terms":
      return submit("Create lease", (v) =>
        act("lease", { id: x.application_id, ...v }, "Lease created"),
      )(
        <>
          {preview}
          <b>{x.name}</b>
          <Field
            label="Lease term"
            name="kind"
            options={[
              ["fixed", "Fixed term"],
              ["monthly", "Month-to-month"],
            ]}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="pair">
            <Field
              type="date"
              label="Start date"
              name="start"
              value={x.parsed?.start || today}
            />
            {q !== "monthly" && (
              <Field
                type="date"
                label="End date"
                name="end"
                value={x.parsed?.end}
              />
            )}
          </div>
          <Amount
            label="Monthly rent ($)"
            name="rent"
            value={x.parsed?.rent || p.rent_amount}
          />
          <Amount
            label="Security deposit ($)"
            name="deposit"
            value={x.parsed?.deposit || 0}
            min="0"
          />
          <p>
            This reserves the home, closes pending applications and schedules
            full rent monthly from the start date{" "}
            {q === "monthly"
              ? "on a rolling schedule through the next 24 months"
              : "through the inclusive end date"}
            . Upload your signed PDF in Leases.
          </p>
        </>,
      );
    case "Rental agreement draft":
      return (
        <div className="draft">
          <h2>Residential rental agreement</h2>
          <p>Draft for review — {date(today)}</p>
          <p>
            {p.owner} (landlord) agrees to rent {p.address_line1}, {p.city},{" "}
            {p.state} {p.zip_code} to {x.tenant} (tenant) from{" "}
            {date(x.start_date)}
            {x.end_date === "9999-12-31"
              ? " on a month-to-month basis"
              : " through " + date(x.end_date)}
            .
          </p>
          <p>
            Monthly rent is {money(x.rent_amount)}, first due on{" "}
            {date(x.start_date)} and then monthly according to the payment
            schedule. The security deposit is {money(x.security_deposit)}, due
            at the start of the term.
          </p>
          <p>
            The tenant will keep the home clean and promptly report maintenance
            issues. The landlord will maintain the premises as required by
            applicable law.
          </p>
          <p>
            Additional terms and required local disclosures should be attached
            before signing. Both parties should review this draft for local
            legal requirements.
          </p>
          <p>Landlord __________________ Date __________</p>
          <p>Tenant ___________________ Date __________</p>
          <button className="primary" onClick={() => window.print()}>
            Print or save as PDF
          </button>
        </div>
      );
    case "Lease details":
      return (
        <>
          {preview}
          <Info
            values={{
              Tenant: x.tenant,
              Email: x.email,
              Phone:
                x.phone_number ||
                applications.find(
                  (a) =>
                    a.guest_id === x.guest_id && a.property_id === property,
                )?.personal_info?.phone,
              Host: p.owner,
              Start: date(x.start_date),
              End: date(x.end_date),
              ...(x.monthly_from
                ? { "Monthly from": date(x.monthly_from) }
                : {}),
              "Monthly rent": money(x.rent_amount),
              Deposit: money(x.security_deposit),
            }}
          />
          {owner && <TermActions lease={x} {...{ charges, submit, act }} />}
          {x.pdf && (
            <button
              className="secondary"
              onClick={async () => {
                try {
                  download(await api("pdf?id=" + x.lease_id), "lease.pdf");
                } catch (e) {
                  setError(e.message);
                }
              }}
            >
              <Download />
              Download lease PDF
            </button>
          )}
          {owner &&
            submit(x.pdf ? "Replace PDF" : "Upload lease PDF", async (v) =>
              act("document", {
                id: x.lease_id,
                pdf: await readFile(v.document),
              }),
            )(
              <label>
                Signed lease (PDF, 8 MB max)
                <input
                  name="document"
                  required
                  type="file"
                  accept="application/pdf"
                />
              </label>,
            )}
          <button className="secondary" onClick={() => window.print()}>
            Print lease summary
          </button>
          {x.prior_end || x.final_day ? (
            <p>
              See the original agreement and any amendments for the signed
              terms.
            </p>
          ) : (
            <button
              className="secondary"
              onClick={() => open("Rental agreement draft", x)}
            >
              Generate agreement draft
            </button>
          )}
          {owner && x.offline ? (
            <>
              <p>
                Offline resident. No account has access yet. First imported
                rent due {date(x.first_due)}.
              </p>
              <button
                className="secondary"
                onClick={() => open("Invite tenant", x)}
              >
                Invite resident
              </button>
              {approved.some((a) => a.property_id === property) && (
                <button
                  className="primary"
                  onClick={() => open("Connect resident", x)}
                >
                  Connect existing lease
                </button>
              )}
            </>
          ) : owner ? (
            message(x.guest_id, x.tenant)
          ) : (
            message(p.host_id, p.owner)
          )}
          <b>Payment schedule</b>
          {charges
            .filter((a) => a.lease_id === x.lease_id)
            .reverse()
            .map((a) => (
              <Row
                key={a.payment_id}
                title={a.payment_type + " — " + money(host ? a.amount : residentShare(a))}
                sub={date(a.payment_date)}
                right={<Tag>{paymentState(a, host)}</Tag>}
                onClick={() => open("Payment details", a)}
              />
            ))}
        </>
      );
    case "Payment details":
      return (
        <>
          {preview}
          <PaymentDetails
            p={charges.find((c) => c.payment_id === x.payment_id) || x}
            {...{ owner, act, byLease, config, busy, data }}
          />
          {!owner && message(p.host_id, p.owner)}
        </>
      );
    case "New request":
    case "Add expense": {
      const repair = title === "New request",
        options = (host ? props : active.map(prop)).map((a) => [
          a.property_id,
          a.name,
        ]);
      if (!options.length)
        return (
          <p>
            {host
              ? "Add a property first."
              : "You need an active lease to submit a request."}
          </p>
        );
      return submit(repair ? "Submit request" : "Save expense", (v) =>
        run(repair ? "repair" : "expense", v),
      )(
        <>
          <Field
            label="Property"
            name="property"
            options={options}
            value={x.property_id}
          />
          <Field label="Description" name="title" value={x.name} />
          {repair ? (
            <>
              <Field
                label="Priority"
                name="priority"
                options={["Normal", "Urgent", "Low"]}
              />
              <Field label="Details" name="notes" type="textarea" optional />
            </>
          ) : (
            <>
              <ExpenseAccount data={data} />
              <Amount
                label="Amount ($)"
                name="amount"
                value={x.parsed?.amount}
              />
              <Field
                label="Date"
                name="date"
                type="date"
                max={today}
                value={x.parsed?.date || today}
              />
            </>
          )}
        </>,
      );
    }
    case "Expense":
      return (
        <>
          {preview}
          <Info
            values={{
              Description: x.title,
              Account: data.chart.find((a) => a.code === x.account)?.name,
              Amount: money(x.amount),
              Date: date(x.incurred),
            }}
          />
        </>
      );
    case "Request details":
      return (
        <>
          {preview}
          <Info
            values={{
              Issue: x.title,
              Priority: x.priority,
              Reported: date(x.created),
              From: x.name,
              Details: x.notes,
              Status: x.status,
            }}
          />
          {owner &&
            submit("Update status", (v) => act("resolve", { id: x.id, ...v }))(
              <Field
                label="Status"
                name="status"
                options={["Open", "In progress", "Resolved"]}
                value={x.status}
              />,
            )}
          {owner && (
            <>
              <button
                className="secondary"
                onClick={() =>
                  open("New bill", {
                    repair: x.id,
                    title: x.title,
                    property_id: x.property_id,
                  })
                }
              >
                Add vendor bill
              </button>
              {data.bills
                .filter((b) => b.repair_id === x.id)
                .map((b) => (
                  <Row
                    key={b.id}
                    title={b.vendor + " — " + b.invoice}
                    sub={b.status}
                    onClick={() => open("Bill details", b)}
                  />
                ))}
            </>
          )}
          {x.reporter !== p.host_id &&
            (owner ? message(x.reporter, x.name) : message(p.host_id, p.owner))}
        </>
      );
    case "New message": {
      const choices = new Map();
      for (let a of host
        ? [...applications, ...leases.filter((l) => !l.offline)]
        : [...props, ...applications, ...leases]) {
        const place = prop(a),
          to = host ? a.guest_id : place.host_id,
          name = host ? a.tenant || a.name : place.owner;
        choices.set(
          place.property_id + to,
          <Row
            key={place.property_id + to}
            title={name}
            sub={place.name}
            onClick={() => chat(place, to, name)}
          />,
        );
      }
      return choices.size ? (
        [...choices.values()]
      ) : (
        <Empty>No contacts yet</Empty>
      );
    }
  }
}
