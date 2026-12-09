import { env } from "./env";
import { createClient } from "@supabase/supabase-js";
import { type State, type Row } from "../domain/models";
export function serviceClient() {
  const url = env("SUPABASE_URL"),
    key = env("SUPABASE_SECRET_KEY");
  if (!url || !key) throw Error("Configuração do banco pendente.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function authenticate(request: Request) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw Error("AUTH: entre no sistema.");
  const db = serviceClient();
  const {
    data: { user: auth },
    error,
  } = await db.auth.getUser(token);
  if (error || !auth) throw Error("AUTH: sessão inválida.");
  const { data, error: loadError } = await db
    .from("rocha_workspace")
    .select("data,revision")
    .eq("id", "main")
    .single();
  if (loadError) throw Error("Banco ainda não inicializado.");
  const state = { ...data.data, stock: data.data.stock || [] } as State,
    user = state.users.find(
      (u: Row) => u.id === auth.id && u.status === "Ativo",
    );
  if (!user)
    throw Error("AUTH: seu acesso não foi autorizado pelo administrador.");
  return { db, state, user, auth, revision: Number(data.revision) };
}
