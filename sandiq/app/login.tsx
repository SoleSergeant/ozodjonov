"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type ReactNode } from "react";
import { Archive } from "../lib/archive";

const OFFLINE =
  "Cannot reach your archive. Check your connection. If that's fine, its Supabase project may be paused.";

/** Only a refused sign-in means the email or password is wrong. */
function signInMessage(status?: number) {
  if (status === 429) return "Too many attempts. Wait a few minutes and retry.";
  if (status && status >= 400 && status < 500)
    return "Sign-in failed. Check your email and password.";
  return OFFLINE;
}

export function Login({
  children,
}: {
  children: (archive: Archive, signOut: () => Promise<void>) => ReactNode;
}) {
  const [db, setDB] = useState<SupabaseClient>(),
    [archive, setArchive] = useState<Archive>(),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true,
      dispose = () => {};
    fetch("/api/files", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw Error("Supabase setup is pending.");
        const config = (await response.json()) as { url: string; key: string };
        if (!active) return;
        const client = createClient(config.url, config.key, {
          auth: { detectSessionInUrl: false },
        });
        setDB(client);
        const { data } = client.auth.onAuthStateChange((_event, session) => {
          if (!active) return;
          const uid = session?.user.id;
          setArchive((prev) =>
            uid
              ? prev?.userId === uid
                ? prev
                : new Archive(client, uid, config)
              : undefined,
          );
        });
        dispose = () => data.subscription.unsubscribe();
      })
      .catch(() => {
        if (active)
          fail(
            "Your archive is offline. Check the Supabase configuration and reload.",
          );
      });
    return () => {
      active = false;
      dispose();
    };
  }, []);
  if (archive && db)
    return children(archive, async () => {
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error) throw error;
      setArchive(undefined);
    });
  return (
    <main className="gate">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!db || busy) return;
          const form = new FormData(e.currentTarget);
          setBusy(true);
          fail("");
          try {
            const { error } = await db.auth.signInWithPassword({
              email: String(form.get("email")).trim(),
              password: String(form.get("password")),
            });
            if (error) fail(signInMessage(error.status));
          } catch {
            fail(OFFLINE);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="logo">
          <img width="37" alt="" src="/favicon.svg" />
          Sandiq
        </div>
        <h1>Open your archive</h1>
        <label>
          Email
          <input required type="email" name="email" autoComplete="username" />
        </label>
        <label>
          Password
          <input
            required
            type="password"
            name="password"
            autoComplete="current-password"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={!db || busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
