import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { State, Kind, Row } from "../domain/models";
// Teste opt-in do ambiente autenticado; mantém a demonstração pública intacta.
const onlineChoice = new URLSearchParams(location.search).get("online");
if (onlineChoice === "1") sessionStorage.setItem("rocha-online-preview", "1");
if (onlineChoice === "0") sessionStorage.removeItem("rocha-online-preview");
export const demoMode =
  import.meta.env.VITE_DEMO_MODE === "true" &&
  sessionStorage.getItem("rocha-online-preview") !== "1";
export let supabase: SupabaseClient | null = null;
export let cloudUserId = "";
let revision = 0;
export function setCloudUser(id: string) {
  cloudUserId = id;
  revision = 0;
}
export async function configureCloud() {
  const r = await fetch("/.netlify/functions/config", { cache: "no-store" });
  if (!r.ok)
    throw Error("A integração ainda não foi configurada na hospedagem.");
  const c = await r.json();
  if (!c.url || !c.key)
    throw Error(
      "Configure o projeto Supabase antes de usar o ambiente de produção.",
    );
  supabase = createClient(c.url, c.key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return supabase;
}
export async function api(body: Record<string, unknown>) {
  if (!supabase) throw Error("Banco não configurado.");
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error("Sua sessão expirou. Entre novamente.");
  const payload = JSON.stringify({ ...body, revision });
  if (new TextEncoder().encode(payload).length > 4_000_000)
    throw Error(
      "Esta operação excede 4 MB. Reduza as fotos ou o tamanho da planilha/backup.",
    );
  const r = await fetch("/.netlify/functions/workspace", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: payload,
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Não foi possível concluir a operação.");
  if (data.revision !== undefined) revision = data.revision;
  return data;
}
export const cloudRepository = {
  async load(): Promise<State> {
    return (await api({ operation: "load" })).state;
  },
  async save(state: State): Promise<void> {
    await api({ operation: "replace", state });
  },
};
export async function cloudAction(
  operation: "save" | "delete" | "duplicate",
  kind: Kind,
  row: Row,
): Promise<State> {
  return (await api({ operation, kind, row })).state;
}
export async function logoutCloud() {
  await supabase?.auth.signOut();
  setCloudUser("");
}
