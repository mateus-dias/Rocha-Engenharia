import { useState, useRef } from "react";
import {
  Clock,
  Camera,
  FileText,
  Eye,
  Download,
  Pencil,
  Image,
  ArrowLeft,
  Sparkles,
} from "lucide-react";
import { useApp } from "../app-context";
import { supabase } from "../cloud/client";
import { type Row, money, sum, num, today, date } from "../domain/models";
import {
  links,
  type LinkType,
  norm,
  similar,
  allowedDocs,
  reminder,
} from "../domain/documents";
import "./documents.css";
const blank = {
  name: "",
  cnpj: "",
  number: "",
  date: "",
  products: "",
  value: "",
};
function cents(v: string) {
  const t = v.trim().replace(/^R\$\s*/, "");
  if (!t) return 0;
  if (
    !/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(t) &&
    !/^\d+\.\d{1,2}$/.test(t)
  )
    return NaN;
  return Math.round(
    Number(
      (t.includes(",") || /\.\d{3}$/.test(t)
        ? t.replaceAll(".", "")
        : t
      ).replace(",", "."),
    ) * 100,
  );
}
async function prepare(f: File) {
  let blob: Blob = f;
  if (f.type !== "application/pdf") {
    const img = await createImageBitmap(f);
    const canvas = document.createElement("canvas"),
      scale = Math.min(1, 2400 / Math.max(img.width, img.height));
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject()), "image/jpeg", 0.87),
    );
  }
  if (blob.size > 2900000)
    throw Error("Arquivo acima de 2,9 MB. Reduza o tamanho antes de enviar.");
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
const fileName = (d: Row) =>
  String(d.name + "-" + (d.number || "documento")).replace(
    /[^a-zA-Z0-9_-]/g,
    "_",
  ) +
  "-" +
  d.id.slice(0, 8) +
  (d.mime === "application/pdf" ? ".pdf" : ".jpg");
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export default function Documents() {
  const { allowed: db, user, can, documentAction } = useApp(),
    w = db.works[0];
  const docs = (db.documents || []).filter((d) => d.workId === w.id);
  const [related, relate] = useState(
    new URLSearchParams(location.search).get("ref") || "",
  );
  const [adding, add] = useState(false),
    [v, set] = useState(blank),
    [kind, link] = useState(""),
    [ref, pick] = useState(""),
    [raw, file] = useState(""),
    [filename, title] = useState(""),
    [ai, info] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [q, query] = useState(""),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [min, low] = useState(""),
    [max, high] = useState(""),
    [filter, choose] = useState(""),
    [policy, edit] = useState(false),
    [months, period] = useState(
      [-1, 0, 6, 12, 24].includes(Number(w.docMonths ?? -1))
        ? String(w.docMonths ?? -1)
        : "custom",
    ),
    [detail, show] = useState(""),
    [dup, accept] = useState(false);
  const lock = useRef(false);
  if (!allowedDocs(user)) return <p>Sem acesso aos documentos desta obra.</p>;
  const alert = reminder(w, docs),
    keep = Number(w.docMonths ?? -1),
    records = kind ? db[kind as LinkType] : [];
  const amount = cents(v.value),
    data = { ...v, amount, kind, ref, cnpj: v.cnpj.replace(/\D/g, "") };
  const match = docs.find((d) => similar(d, { ...data, id: "", workId: w.id }));
  const filtered = docs.filter(
    (d) =>
      (!related || d.ref === related) &&
      norm(
        [d.name, d.number, d.cnpj, d.products, d.filename].join(" "),
      ).includes(norm(q)) &&
      (!from || String(d.date) >= from) &&
      (!to || String(d.date) <= to) &&
      (!min || num(d, "amount") >= cents(min)) &&
      (!max || num(d, "amount") <= cents(max)),
  );
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail((e as Error)?.message || "Não foi possível concluir.");
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  async function api(payload: object) {
    const token = (await supabase?.auth.getSession())?.data.session
      ?.access_token;
    if (!token)
      throw Error("Entre no ambiente online para acessar os arquivos.");
    const r = await fetch("/.netlify/functions/documents", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...payload, workId: w.id }),
    });
    if (!r.ok) throw Error("Documento indisponível.");
    return r.json();
  }
  async function load(d: Row) {
    const { url } = await api({ task: "read", id: d.id });
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw Error("Falha ao baixar " + d.name);
    return r.blob();
  }
  function reset() {
    set(blank);
    link("");
    pick("");
    file("");
    title("");
    info("");
    fail("");
    accept(false);
  }
  function select(f?: File) {
    if (f)
      void run(async () => {
        reset();
        const raw = await prepare(f);
        const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
        const hash = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          (n) => n.toString(16).padStart(2, "0"),
        ).join("");
        if (docs.some((d) => d.hash === hash))
          throw Error("Este arquivo já foi salvo nesta obra.");
        file(raw);
        title(f.name);
        info("Lendo documento…");
        try {
          const fields = await api({ task: "extract", raw });
          set({
            ...fields,
            date: /^\d{4}-\d\d-\d\d$/.test(fields.date) ? fields.date : "",
          });
          info("Dados lidos pela IA · Confira antes de salvar.");
        } catch {
          info("Leitura automática indisponível. Preencha os dados abaixo.");
        }
      });
  }
  function field(k: keyof typeof blank, label: string, required = false) {
    return (
      <label>
        {label}
        <input
          required={required}
          type={k === "date" ? "date" : "text"}
          maxLength={k === "number" ? 60 : k === "cnpj" ? 20 : 200}
          value={v[k]}
          onChange={(e) => {
            set({ ...v, [k]: e.target.value });
            accept(false);
          }}
        />
      </label>
    );
  }
  const change = (payload: object) =>
    documentAction({ ...payload, workId: w.id });
  if (adding)
    return (
      <form
        className="docs note rp-box"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            if (!Number.isSafeInteger(amount) || !v.name.trim())
              throw Error("Confira o nome e o valor em reais.");
            await change({ task: "save", raw, data, acceptDuplicate: dup });
            reset();
            add(false);
            relate("");
            query("");
            start("");
            end("");
            low("");
            high("");
          });
        }}
      >
        <fieldset disabled={busy}>
          <h2>
            <button
              type="button"
              aria-label="Voltar"
              onClick={() => {
                if (!raw || confirm("Descartar este preenchimento?")) {
                  reset();
                  add(false);
                }
              }}
            >
              <ArrowLeft />
            </button>{" "}
            Adicionar nota
          </h2>
          <div className="doc-buttons">
            {[true, false].map((camera) => (
              <label key={String(camera)}>
                {camera ? <Camera /> : <FileText />}
                {camera ? "Fotografar" : "Anexar PDF ou foto"}
                <input
                  type="file"
                  accept={camera ? "image/*" : "image/*,application/pdf"}
                  capture={camera ? "environment" : undefined}
                  onChange={(e) => {
                    select(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            ))}
          </div>
          {filename && (
            <div>
              <FileText size={16} /> {filename}{" "}
              <button type="button" onClick={reset}>
                ×
              </button>
            </div>
          )}
          {ai && (
            <div className="doc-ai">
              <Sparkles size={18} /> {ai}
            </div>
          )}
          {field("name", "Fornecedor ou documento", true)}
          {field("date", "Emissão", true)}
          {field("value", "Valor (R$)")}
          <details>
            <summary>
              Número, CNPJ e produtos {v.number && " · NF " + v.number}
            </summary>
            {field("number", "Número da nota")}
            {field("cnpj", "CNPJ")}
            <label>
              Itens e valores
              <textarea
                maxLength={3000}
                value={v.products}
                onChange={(e) => set({ ...v, products: e.target.value })}
              />
            </label>
          </details>
          <label>
            Vincular a
            <select
              value={kind}
              onChange={(e) => {
                link(e.target.value);
                pick("");
              }}
            >
              <option value="">Somente à obra</option>
              {Object.entries(links).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {kind && (
            <label>
              Registro
              <select
                required
                value={ref}
                onChange={(e) => pick(e.target.value)}
              >
                <option value="">Selecione</option>
                {records
                  .filter((r) => r.workId === w.id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.type || r.date} · {money(num(r, "amount"))}{" "}
                      {r.serviceId &&
                        db.services.find((x) => x.id === r.serviceId)?.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {match && (
            <label>
              <input
                type="checkbox"
                checked={dup}
                onChange={(e) => accept(e.target.checked)}
              />{" "}
              Possível duplicidade com {match.name} de {date(match.date)}.
              Conferi e é outra nota.
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={!raw || (!!match && !dup)}>
            {busy ? "Aguarde…" : "Salvar nota"}
          </button>
        </fieldset>
      </form>
    );
  return (
    <div className="docs">
      <div className="rp-line">
        <h2>Documentos e notas fiscais</h2>
        <button
          className="primary rp-right"
          disabled={busy}
          onClick={() => {
            reset();
            add(true);
          }}
        >
          ＋ Adicionar
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {alert && alert.days <= 30 && <p className="doc-ai">{alert.text}</p>}
      <section className="rp-box rp-pad">
        {related && (
          <button onClick={() => relate("")}>
            Exibindo vinculados · Ver todos
          </button>
        )}
        <div className="doc-filter">
          <input
            placeholder="Buscar fornecedor ou nota"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
          {["Período", "Valor"].map((x) => (
            <button key={x} onClick={() => choose(filter === x ? "" : x)}>
              {x}
              {(x === "Valor" ? min || max : from || to) ? " •" : ""}　⌄
            </button>
          ))}
        </div>
        {filter && (
          <div className="rp-line">
            {filter === "Período" ? (
              <>
                <label>
                  De
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => start(e.target.value)}
                  />
                </label>
                <label>
                  Até
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => end(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  Mínimo (R$)
                  <input value={min} onChange={(e) => low(e.target.value)} />
                </label>
                <label>
                  Máximo (R$)
                  <input value={max} onChange={(e) => high(e.target.value)} />
                </label>
              </>
            )}
            <button
              onClick={() => {
                start("");
                end("");
                low("");
                high("");
                choose("");
              }}
            >
              Limpar filtros
            </button>
          </div>
        )}
        <div className="doc-row headings">
          <b>Documento</b>
          <b>Data</b>
          <b>Valor</b>
          <b>Vínculo</b>
        </div>
        {!filtered.length && (
          <p>
            {docs.length
              ? "Nenhum resultado."
              : "Use + Adicionar para guardar a primeira nota desta obra."}
          </p>
        )}
        {filtered.map((d) => (
          <div key={d.id}>
            <div className="doc-row">
              <button
                className="doc-name"
                onClick={() => show(detail === d.id ? "" : d.id)}
              >
                {d.mime === "application/pdf" ? (
                  <FileText color="#cc2222" />
                ) : (
                  <Image color="#275ddd" />
                )}
                <span>
                  {d.name}
                  <small>
                    {d.number ? "NF " + d.number + " · " : ""}
                    {d.mime === "application/pdf" ? "PDF" : "Foto"}
                  </small>
                </span>
              </button>
              <span>{date(d.date)}</span>
              <span>{d.amount ? money(num(d, "amount")) : "—"}</span>
              <span>{links[d.kind as LinkType] || "Obra"}</span>
              <div>
                {!d.removing && (
                  <>
                    <button
                      aria-label="Visualizar"
                      disabled={busy}
                      onClick={() => {
                        const tab = window.open("about:blank", "_blank");
                        if (tab) tab.opener = null;
                        void run(async () => {
                          try {
                            const { url } = await api({
                              task: "read",
                              id: d.id,
                            });
                            if (tab) tab.location.replace(url);
                            else location.assign(url);
                          } catch (e) {
                            tab?.close();
                            throw e;
                          }
                        });
                      }}
                    >
                      <Eye size={18} />
                    </button>{" "}
                    <button
                      aria-label="Baixar"
                      disabled={busy}
                      onClick={() =>
                        run(async () => download(await load(d), fileName(d)))
                      }
                    >
                      <Download size={18} />
                    </button>
                  </>
                )}
                {(d.removing || (alert && alert.days <= 0)) &&
                  can("works.edit") && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Excluir definitivamente o arquivo de " +
                              d.name +
                              "? Guarde uma cópia antes. Os lançamentos serão preservados.",
                          )
                        )
                          void run(() =>
                            change({ task: "remove", id: d.id, confirm: true }),
                          );
                      }}
                    >
                      {d.removing ? "Finalizar limpeza" : "Excluir arquivo"}
                    </button>
                  )}
              </div>
            </div>
            {detail === d.id && (
              <p>
                {d.cnpj} · {d.products} ·{" "}
                {d.kind &&
                  db[d.kind as LinkType].find((x) => x.id === d.ref)?.name}
              </p>
            )}
          </div>
        ))}
      </section>
      <div className="rp-box rp-bar">
        <Clock />
        <b>Prazo de armazenamento</b>
        <span>
          {keep < 0
            ? "Permanente"
            : keep
              ? "Até " + keep + " meses após a conclusão da obra"
              : "Até a conclusão da obra"}
          <small>
            {keep >= 0
              ? "Avisos: 30, 15 e 7 dias antes, quando aplicável. Exclusão só após confirmação."
              : "Sem exclusão automática."}
          </small>
        </span>
        {can("works.edit") && (
          <button className="rp-link rp-right" onClick={() => edit(!policy)}>
            <Pencil size={15} /> Alterar
          </button>
        )}
        {policy && (
          <div className="rp-line">
            <select value={months} onChange={(e) => period(e.target.value)}>
              {[-1, 0, 6, 12, 24].map((n) => (
                <option key={n} value={n}>
                  {n < 0
                    ? "Permanente"
                    : n === 0
                      ? "Até a conclusão"
                      : n + " meses após conclusão"}
                </option>
              ))}
              <option value="custom">Personalizado</option>
            </select>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n =
                  months === "custom"
                    ? Number(new FormData(e.currentTarget).get("custom"))
                    : Number(months);
                void run(async () => {
                  await change({ task: "policy", months: n });
                  edit(false);
                });
              }}
            >
              {months === "custom" && (
                <input
                  type="number"
                  name="custom"
                  required
                  defaultValue={keep > 0 ? keep : undefined}
                  min="1"
                  max="600"
                  placeholder="Meses"
                />
              )}
              <button disabled={busy}>Salvar prazo</button>
            </form>
          </div>
        )}
      </div>
      <div className="rp-line">
        <small>
          Arquivos desta obra: {(sum(docs, "size") / 1e6).toFixed(2)} MB
          {user.role === "Administrador" &&
            " · Espaço estimado restante para documentos: " +
              Math.max(0, 1000 - sum(db.documents || [], "size") / 1e6).toFixed(
                1,
              ) +
              " MB de 1.000 MB (não inclui outros usos)."}
        </small>
        <button
          className="rp-right"
          disabled={busy || !docs.length}
          onClick={() =>
            run(async () => {
              const Zip = (await import("jszip")).default,
                z = new Zip();
              for (const d of docs.filter((x) => !x.removing))
                z.file(fileName(d), await load(d));
              download(
                await z.generateAsync({ type: "blob" }),
                "Documentos.zip",
              );
            })
          }
        >
          {busy ? "Aguarde…" : "Baixar todos em ZIP"}
        </button>
      </div>
    </div>
  );
}
