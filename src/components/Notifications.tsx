import { useState } from "react";
import { supabase, demoMode } from "../cloud/client";
export default function Notifications() {
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  async function call(body: unknown) {
    const {
      data: { session },
    } = await supabase!.auth.getSession();
    if (!session) throw Error("Entre novamente.");
    const r = await fetch("/.netlify/functions/notifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body),
    });
    const result = await r.json();
    if (!r.ok) throw Error(result.error || "Não foi possível ativar.");
    return result;
  }
  async function enable() {
    setBusy(true);
    try {
      if (demoMode) throw Error("Notificações disponíveis no ambiente online.");
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      )
        throw Error(
          "Este navegador não oferece notificações. No iPhone, instale o app na tela inicial e abra por ele.",
        );
      const permission = await Notification.requestPermission();
      if (permission !== "granted")
        throw Error(
          "Permita as notificações nas configurações do navegador para continuar.",
        );
      const { publicKey } = await call({ operation: "config" });
      if (!publicKey) throw Error("Configuração das notificações pendente.");
      const registration = await navigator.serviceWorker.ready;
      const bytes = Uint8Array.from(
        atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")),
        (c) => c.charCodeAt(0),
      );
      const sub =
        (await registration.pushManager.getSubscription()) ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: bytes,
        }));
      await call({ operation: "subscribe", subscription: sub.toJSON() });
      const test = await call({ operation: "test" });
      setNotice(
        test.sent
          ? "Notificações ativadas. Um aviso de teste foi enviado."
          : "Permissão salva, mas o teste não foi entregue. Tente novamente.",
      );
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function disable() {
    setBusy(true);
    try {
      if (demoMode) throw Error("Disponível no ambiente online.");
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.getSubscription();
      if (sub) {
        await call({ operation: "unsubscribe", subscription: sub.toJSON() });
        await sub.unsubscribe();
      }
      setNotice("Notificações desativadas neste aparelho.");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>Notificações do aplicativo</h2>
      <p>
        Análise diária às 8h (Brasília), com histórico no cronograma. A entrega
        depende da permissão, da conexão e das configurações do celular.
      </p>
      <button disabled={busy} onClick={enable}>
        {busy ? "Ativando…" : "Ativar notificações neste aparelho"}
      </button>
      <button disabled={busy} onClick={disable}>
        Desativar neste aparelho
      </button>
      <p role="status">{notice}</p>
    </section>
  );
}
