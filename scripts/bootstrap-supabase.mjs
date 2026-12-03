// Executar somente em máquina administrativa com variáveis seguras; nunca no navegador.
import { createClient } from "@supabase/supabase-js";
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_SECRET_KEY,
  site = process.env.SITE_URL;
if (!url || !key || !site)
  throw Error("Configure SUPABASE_URL, SUPABASE_SECRET_KEY e SITE_URL.");
if (!site.startsWith("https://")) throw Error("SITE_URL precisa usar HTTPS.");
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: existing, error: readError } = await db
  .from("rocha_workspace")
  .select("id")
  .eq("id", "main")
  .maybeSingle();
if (readError) throw Error("Aplique primeiro a migração SQL.");
if (existing)
  throw Error(
    "Banco já inicializado. Este script não substitui dados existentes.",
  );
const admins = [
  { email: "mateus.dias@mateusdiastech.com.br", name: "Mateus Dias" },
  {
    email: "admin@rochaengenharia.com.br",
    name: "Administrador Rocha Engenharia",
  },
];
const existingUsers = [];
for (let page = 1; ; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 100 });
  if (error) throw error;
  existingUsers.push(...data.users);
  if (data.users.length < 100) break;
}
const users = [];
for (const a of admins) {
  let auth = existingUsers.find((u) => u.email?.toLowerCase() === a.email);
  if (!auth) {
    const { data, error } = await db.auth.admin.inviteUserByEmail(a.email, {
      redirectTo: site.replace(/\/$/, "") + "/?onboarding=1",
    });
    if (error || !data.user)
      throw Error(
        "Convite não concluído para " +
          a.email +
          ". Verifique limite de e-mails e SMTP; o script pode ser repetido sem duplicar usuários.",
      );
    auth = data.user;
  }
  users.push({
    id: auth.id,
    name: a.name,
    email: a.email,
    role: "Administrador",
    status: "Ativo",
    workIds: "",
    permissions: "",
  });
}
const state = {
  version: 1,
  revision: 2,
  users,
  works: [],
  services: [],
  measurements: [],
  invoices: [],
  entries: [],
  purchases: [],
  contacts: [],
  budgets: [],
  diaries: [],
  quotations: [],
  history: [],
};
const { error } = await db
  .from("rocha_workspace")
  .insert({ id: "main", revision: 0, data: state });
if (error) throw error;
console.log(
  "Ambiente inicializado sem dados de demonstração; dois administradores vinculados aos IDs do Supabase Auth. Senhas serão definidas pelos titulares nos convites.",
);
