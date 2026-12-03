import { useEffect, useState, type ReactNode } from "react";
import { configureCloud, demoMode, setCloudUser, supabase } from "./client";
export default function CloudGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState(demoMode ? "ready" : "loading"),
    [error, setError] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [recovery, setRecovery] = useState(false),
    [notice, setNotice] = useState("");
  useEffect(() => {
    if (demoMode) return;
    let active = true;
    let unsubscribe = () => {};
    configureCloud()
      .then(async (s) => {
        const {
          data: { subscription },
        } = s.auth.onAuthStateChange((event, session) => {
          if (!active) return;
          setCloudUser(session?.user.id || "");
          if (
            event === "PASSWORD_RECOVERY" ||
            new URLSearchParams(location.search).has("onboarding")
          )
            setRecovery(true);
          setStatus(session ? "ready" : "login");
        });
        unsubscribe = () => subscription.unsubscribe();
        const {
          data: { session },
        } = await s.auth.getSession();
        if (active) {
          setCloudUser(session?.user.id || "");
          setStatus(session ? "ready" : "login");
        }
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setStatus("setup");
        }
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  if (status === "ready" && !recovery) return <>{children}</>;
  return (
    <div className="cloud-login">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            if (!supabase) throw Error("Supabase ainda não configurado.");
            const result = recovery
              ? await supabase.auth.updateUser({ password })
              : await supabase.auth.signInWithPassword({ email, password });
            if (result.error) throw result.error;
            if (recovery) {
              setRecovery(false);
              history.replaceState(null, "", location.pathname);
              setNotice("Senha definida.");
            }
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <img src="/logo.png" alt="Rocha Engenharia" />
        <h1>
          {status === "setup"
            ? "Ambiente aguardando configuração"
            : recovery
              ? "Defina sua senha"
              : "Seu escritório, conectado."}
        </h1>
        <p>
          {status === "setup"
            ? "O acesso de produção só será liberado após a configuração segura do banco de dados."
            : status === "loading"
              ? "Conectando ao ambiente seguro…"
              : "Acesse suas obras e converse com o assistente."}
        </p>
        {status !== "setup" && status !== "loading" && (
          <>
            {!recovery && (
              <label>
                E-mail
                <input
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )}
            <label>
              {recovery ? "Nova senha" : "Senha"}
              <input
                type="password"
                autoComplete={recovery ? "new-password" : "current-password"}
                required
                minLength={recovery ? 12 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button className="primary full" disabled={busy}>
              {busy ? "Aguarde…" : recovery ? "Salvar senha" : "Entrar"}
            </button>
            {!recovery && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (!email) {
                    setError("Informe seu e-mail.");
                    return;
                  }
                  setBusy(true);
                  try {
                    const r = await supabase!.auth.resetPasswordForEmail(
                      email,
                      { redirectTo: location.origin + "/?onboarding=1" },
                    );
                    if (r.error) throw r.error;
                    setNotice(
                      "Se o endereço estiver habilitado, confira o e-mail de recuperação.",
                    );
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Esqueci minha senha
              </button>
            )}
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {status === "setup" && (
          <button type="button" onClick={() => location.reload()}>
            Verificar configuração novamente
          </button>
        )}
      </form>
    </div>
  );
}
