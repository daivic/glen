import React, { useState } from "react";
import { Field, api } from "./common";

export function AuthenticatorField() {
  return (
    <Field
      name="code"
      label="Authenticator code"
      inputMode="numeric"
      pattern="[0-9]{6}"
      maxLength={6}
      autoComplete="one-time-code"
      placeholder="6 digits"
    />
  );
}

export default function Enrollment({ login, back, Logo, error, clear }) {
  const [setup, set] = useState(null),
    [busy, wait] = useState(false);
  return (
    <div className="auth">
      <div className="art">
        <img src="/hills.svg" alt="" />
      </div>
      <form
        key={setup ? "confirm" : "start"}
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget));
          wait(true);
          clear("");
          try {
            if (!setup) {
              const result = await api("setup", values);
              set({ ...result, ...values });
            } else {
              await login("register", {
                email: setup.email,
                setup: setup.setup,
                ...values,
              });
            }
          } catch (e) {
            clear(e.message);
          } finally {
            wait(false);
          }
        }}
      >
        <Logo />
        {setup ? (
          <>
            <h2>Connect your authenticator</h2>
            <p>
              Scan this QR code in your authenticator app for {setup.email}.
              Keep the setup key private.
            </p>
            <img
              style={{ width: 196, alignSelf: "center", maxWidth: "100%" }}
              src={"data:image/png;base64," + setup.qr}
              alt="Authenticator setup QR code"
            />
            <details>
              <summary>Enter the key manually</summary>
              <code style={{ overflowWrap: "anywhere" }}>{setup.secret}</code>
            </details>
            {setup.fresh && (
              <div className="pair">
                <Field label="First name" name="firstName" maxLength={100} />
                <Field label="Last name" name="lastName" maxLength={100} />
              </div>
            )}
            <Field
              name="password"
              type="password"
              label={
                setup.fresh
                  ? "Choose a password (12+ characters)"
                  : "Current password"
              }
              autoComplete={setup.fresh ? "new-password" : "current-password"}
              minLength={setup.fresh ? 12 : 1}
            />
            <AuthenticatorField />
          </>
        ) : (
          <>
            <h2>Set up private access</h2>
            <p>
              Use the setup code provided by your administrator. It expires
              after 24 hours. A rental invitation is separate.
            </p>
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
            />
            <Field
              name="setup"
              type="password"
              label="Setup code"
              autoComplete="off"
            />
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {setup ? "Verify and sign in" : "Continue"}
        </button>
        <button type="button" className="link" disabled={busy} onClick={back}>
          Back to sign in
        </button>
      </form>
    </div>
  );
}
