import React, { useEffect, useState } from "react";
import { api } from "./common";

const labels = {
  new: "No account linked",
  incomplete: "Finish adding a USD bank account",
  pending: "Payouts not yet enabled",
  attention: "Check your bank details with Stripe",
  linked: "Test account linked",
};

export default function RentBank({ complex }) {
  const path = `rent-bank?complex=${complex.id}`;
  const [bank, setBank] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    api(path).then(
      (result) => { if (active) setBank(result); },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, [path, attempt]);
  async function connect() {
    setBusy(true);
    try {
      const { url } = await api(path, {});
      if (!url) throw Error();
      window.location.assign(url);
    } catch {
      setBusy(false);
      setError(true);
    }
  }
  if (!error && (!bank || bank.state === "disabled")) return null;
  return (
    <section className="panel" aria-label="Rent deposits" style={{ padding: 16, marginBlock: 12, overflowWrap: "anywhere" }}>
      <strong>Rent deposits · {complex.building}</strong>
      <p>Stripe test mode for all units. Use test details only. No money moves.</p>
      {error ? (
        <p role="alert">Bank setup unavailable. <button onClick={() => retry(attempt + 1)}>Retry</button></p>
      ) : (
        <>
          <p role="status">{labels[bank.state]}{bank.last4 && ` · •••• ${bank.last4}`}</p>
          {bank.state !== "linked" && (
            <button disabled={busy} onClick={connect}>
              {busy ? "Opening Stripe…" : bank.state === "new" ? "Link bank account" : "Continue with Stripe"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
