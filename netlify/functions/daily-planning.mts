import { reminder } from "../../src/domain/documents";
import type { Config } from "@netlify/functions";
import { serviceClient } from "../../src/cloud/server";
import { type State, type Row } from "../../src/domain/models";
import { procurementText } from "../../src/assistant/procurement";
import { insights } from "../../src/assistant/insights";
import { accessibleState } from "../../src/domain/access";
import { sendPush, subscriptions } from "../../src/cloud/push";
export const config: Config = { schedule: "0 11 * * *" };
export default async () => {
  const db = serviceClient(),
    date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  let committed: State | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await db
      .from("rocha_workspace")
      .select("data,revision")
      .eq("id", "main")
      .single();
    if (error) throw Error("Falha ao ler planejamento.");
    const state = { ...data.data, stock: data.data.stock || [] } as State;
    if (state.history.some((h) => h.agentRun === date))
      return Response.json({ alreadyProcessed: true });
    const admin = state.users.find(
      (u) => u.role === "Administrador" && u.status === "Ativo",
    );
    if (!admin) return Response.json({ skipped: true });
    const next = structuredClone(state);
    next.history = next.history.filter(
      (h) =>
        !h.agentRun ||
        String(h.date) >=
          new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
    );
    next.history.push({
      id: crypto.randomUUID(),
      name: "Análise preventiva diária executada",
      date,
      author: "Agente Rocha",
      agentRun: date,
    });
    for (const w of state.works.filter(
      (w) => !["Concluída", "Cancelada"].includes(String(w.status)),
    )) {
      const scoped: Row = { ...admin, role: "Gestor", workIds: w.id };
      const days = [10, 15, 20, 30].includes(Number(w.planningDays))
        ? Number(w.planningDays)
        : 15;
      next.history.push({
        id: crypto.randomUUID(),
        name: `Análise preventiva: ${w.name}`,
        workId: w.id,
        date,
        author: "Agente Rocha",
        agentReport: true,
        notes: procurementText(state, scoped, days, date, w.id).slice(0, 6000),
        alerts: JSON.stringify(insights(state, scoped)),
      });
    }
    const reports = next.history.filter((h) => h.agentReport).slice(-120);
    const reportIds = new Set(reports.map((h) => h.id));
    next.history = next.history.filter(
      (h) => !h.agentReport || reportIds.has(h.id),
    );
    if (new TextEncoder().encode(JSON.stringify(next)).length > 4_000_000)
      throw Error(
        "Ambiente acima do limite transacional; arquive relatórios antigos.",
      );
    const { error: saveError } = await db.rpc("rocha_commit", {
      expected_revision: Number(data.revision),
      next_data: next,
      actor_id: admin.id,
      action_name: "agent:daily-planning",
    });
    if (!saveError) {
      committed = next;
      break;
    }
    if (!saveError.message.includes("revision_conflict"))
      throw Error("Falha ao salvar análise preventiva.");
  }
  if (!committed) throw Error("Análise adiada por alterações simultâneas.");
  let sent = 0,
    failed = 0;
  for (const user of committed.users.filter(
    (u) => u.status === "Ativo" && subscriptions(u).length,
  )) {
    const view = accessibleState(committed, user);
    for (const w of view.works) {
      const alert = reminder(w, view.documents || [], date);
      if (alert && [30, 15, 7, 0].includes(alert.days))
        await sendPush(
          user,
          "Documentos da obra",
          alert.text,
          "docs-" + w.id + "-" + date,
        ).catch(() => null);
    }
    const reports = view.history.filter(
      (h) => h.agentReport && h.date === date,
    );
    if (!reports.length) continue;
    const count = insights(committed, user).length;
    try {
      const result = await sendPush(
        user,
        "Planejamento das obras",
        `${reports.length} obra(s) analisada(s). ${count} alerta(s) para conferir no cronograma. Toque para abrir.`,
        "daily-" + date,
      );
      sent += result.sent;
      failed += result.failed;
    } catch {
      failed++;
    }
  }
  return Response.json({ ok: true, sent, failed });
};
