import { type Row, type State, day, today, money, date, sum } from "./models";
import { can } from "./rules";
export const links = {
  entries: "Financeiro",
  purchases: "Compras",
  measurements: "Medições",
  invoices: "Faturamentos",
};
export type LinkType = keyof typeof links;
export const allowedDocs = (u: Row) =>
  can(u, "works.edit") || Object.keys(links).some((k) => can(u, k + ".create"));
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function expiry(w: Row) {
  const n = Number(w.docMonths ?? -1);
  if (n < 0 || !w.realEnd || w.status !== "Concluída") return "";
  const d = new Date(w.realEnd + "T12:00Z"),
    wanted = d.getUTCDate();
  if (!Number.isFinite(+d) || !Number.isInteger(n) || n > 600) return "";
  d.setUTCMonth(d.getUTCMonth() + n + 1, 0);
  d.setUTCDate(Math.min(wanted, d.getUTCDate()));
  return d.toISOString().slice(0, 10);
}
export function reminder(w: Row, docs: Row[], at = today()) {
  const end = expiry(w);
  if (!end || !docs.some((d) => d.workId === w.id && !d.removing)) return null;
  const days = Math.round(day(end) - day(at));
  return {
    days,
    end,
    text:
      w.name +
      " · " +
      (days <= 0
        ? "Prazo encerrado. Revise os arquivos."
        : "Prazo dos documentos termina em " +
          date(end) +
          ". Baixe ou prorrogue."),
  };
}
export function similar(d: Row, r: Row) {
  return (
    d.workId === r.workId &&
    !d.removing &&
    ((!!d.hash && d.hash === r.hash) ||
      ((d.cnpj && r.cnpj
        ? d.cnpj === r.cnpj
        : norm(d.name.trim()) === norm(r.name.trim())) &&
        ((!!d.number && d.number === r.number) ||
          (!!d.amount && d.amount === r.amount && d.date === r.date))))
  );
}
export function docAnswer(q: string, db: State) {
  const t = norm(q);
  if (
    !/\b(documentos?|notas? fiscais|notas? fiscal|nfs?|nfe|notas?)\b/.test(t) ||
    /cadastr|lancar|excluir|libera|anexar|editar/.test(t)
  )
    return;
  const docs = (db.documents || []).filter((d) => !d.removing);
  const words = t.match(/[a-z0-9]+/g) || [];
  const name = (d: Row) =>
    norm(
      [
        d.name,
        d.number,
        d.cnpj,
        d.products,
        d.date,
        db.works.find((w) => w.id === d.workId)?.name,
      ].join(" "),
    );
  const keys = words.filter(
    (x) =>
      (x.length >= 3 || /^\d+$/.test(x)) &&
      !/^(notas?|fiscal|fiscais|documentos?|valor|total|obra|das|dos|para|com|qual|quais|liste|mostrar|quanto|foram|todos|todas|consultar|nfe|mostre|temos|tem|por|buscar|busque|encontre|procure|quero|ver|minhas|sao|somar|soma|dos|fornecedor|empresa|recebidas|meus|documento|quanto|gastei|listar|emitidas|totalizar|esta|desta)$/.test(
        x,
      ),
  );
  const hits = docs.filter((d) => keys.every((k) => name(d).includes(k)));
  return {
    source: "Documentos",
    text:
      (keys.length
        ? "Busca: " + keys.join(", ")
        : "Todos os documentos acessíveis") +
      " · " +
      hits.length +
      " arquivo(s) · Soma dos valores informados: " +
      money(sum(hits)) +
      "\n" +
      hits
        .slice(0, 12)
        .map(
          (d) =>
            d.name +
            " " +
            (d.number || "") +
            " · " +
            date(d.date) +
            " · " +
            money(Number(d.amount)),
        )
        .join("\n"),
    links: db.works
      .filter((w) => hits.some((d) => d.workId === w.id))
      .map((w) => ({
        label: w.name,
        to: "/obras/" + w.id + "?tab=Documentos",
      })),
  };
}
