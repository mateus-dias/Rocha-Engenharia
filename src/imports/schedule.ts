import { type State, type Row, uid, day } from "../domain/models";
import { can, validate } from "../domain/rules";
import { type SourceBook, normalize } from "./workbook";
import { schedule, addMonths } from "./budget";
export interface ScheduleChange {
  id: string;
  name: string;
  start: string;
  end: string;
  plan: string;
}
export function previewSchedule(
  state: State,
  book: SourceBook,
  workId: string,
  start: string,
  months: number,
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
    !Number.isFinite(day(start)) ||
    !Number.isInteger(months) ||
    months < 1 ||
    months > 120
  )
    throw Error("Informe início válido e prazo de 1 a 120 meses.");
  const plans = schedule(book),
    changes: ScheduleChange[] = [],
    unmatched: string[] = [];
  for (const s of state.services.filter((s) => s.workId === workId)) {
    let parts = plans.get(normalize(s.name)) || plans.get("code:" + s.code);
    let code = String(s.code || "");
    while (!parts && code.includes(".")) {
      code = code.slice(0, code.lastIndexOf("."));
      parts = plans.get("code:" + code);
    }
    parts ||= plans.get(normalize(s.stage));
    if (!parts) {
      unmatched.push(s.name);
      continue;
    }
    const first = parts.findIndex((n) => n > 0),
      last = parts.reduce((a, n, i) => (n > 0 ? i : a), 0);
    const a = addMonths(start, Math.round((months * first) / parts.length));
    const b = addMonths(
      start,
      Math.round((months * (last + 1)) / parts.length),
    );
    let total = 0;
    const plan = parts
      .map((n, i) => {
        total += n * 100;
        return `${addMonths(start, Math.round((months * (i + 1)) / parts.length))}:${Math.min(100, Math.round(total * 1000) / 1000)}`;
      })
      .filter((p) => p.split(":")[0] >= a && p.split(":")[0] <= b)
      .join(";");
    changes.push({ id: s.id, name: s.name, start: a, end: b, plan });
  }
  return { changes, unmatched, recognized: plans.size > 0 };
}
export function applySchedule(
  state: State,
  changes: ScheduleChange[],
  workId: string,
  file: string,
  user: Row,
): State {
  if (!can(user, "services.edit"))
    throw Error("Seu perfil não permite alterar o cronograma.");
  if (!changes.length)
    throw Error(
      "Nenhum serviço correspondente. Importe primeiro o orçamento ou confira códigos, etapas e descrições.",
    );
  const next = structuredClone(state);
  for (const change of changes) {
    const s = next.services.find(
      (s) => s.id === change.id && s.workId === workId,
    );
    if (!s) throw Error("Serviço não encontrado nesta obra.");
    Object.assign(s, {
      start: change.start,
      end: change.end,
      plan: change.plan,
      scheduleSource: "Cronograma importado: " + file,
    });
    validate("services", s, next);
  }
  next.history.push({
    id: uid(),
    name: "Importação de cronograma: " + file,
    workId,
    date: new Date().toISOString(),
    actor: user.name,
    notes: `${changes.length} serviços atualizados. Valores, quantidades e execução preservados.`,
  });
  return next;
}
