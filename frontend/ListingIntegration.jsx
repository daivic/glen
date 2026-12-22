import React, { useState } from "react";
import { date } from "./common";
import "./listings.css";

export function ListingIntegration({ data, refresh }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [token, setToken] = useState("");
  const [message, show] = useState("");

  async function key(method) {
    show("");
    setPending(true);
    try {
      const res = await fetch("/api/distribution", {
        method,
        headers: { "X-Glen": "1" },
      });
      if (!res.ok) throw Error(await res.text());
      const result = await res.json();
      setToken(result.key || "");
      await refresh();
    } catch (e) {
      show(e.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="lsIntegration">
      <button
        type="button"
        className="secondary lsIntegrationBtn"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Listing integrations
      </button>
      {open && (
        <div className="lsFeedBody">
          <p className="lsFeedNote">
            Shares live ads and withdrawal requests with a connected service.
            Drafts stay private. Glen doesn’t post ads for you.
          </p>
          <div className="lsFeedEndpoint">
            <code>GET {location.origin}/api/inventory</code>
            <span className="lsFeedNote">Requires key</span>
          </div>
          <div className="lsFeedRow">
            {data?.distribution?.length ? (
              <>
                <small>
                  Active since {date(data.distribution[0].created)} · Revoking
                  stops future access.
                </small>
                <button
                  type="button"
                  className="link"
                  disabled={pending}
                  onClick={() => key("DELETE")}
                >
                  Revoke feed key
                </button>
              </>
            ) : (
              <button
                type="button"
                className="link"
                disabled={pending}
                onClick={() => key("POST")}
              >
                Create read-only feed key
              </button>
            )}
          </div>
          {token && (
            <label>
              Copy this private key now. It appears only once.
              <input
                readOnly
                value={token}
                onFocus={(e) => e.target.select()}
              />
            </label>
          )}
          {message && <p role="alert">{message}</p>}
        </div>
      )}
    </div>
  );
}
