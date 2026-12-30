import { docAnswer } from "../domain/documents";
import { insights } from "../assistant/insights";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Send,
  Mic,
  Square,
  Check,
  X,
  Paperclip,
  ShieldCheck,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import { useApp } from "../app-context";
import {
  localAnswer,
  prepareAction,
  type Answer,
  type AgentAction,
} from "../assistant/engine";
import { fields, titles } from "../components/Fields";
import { demoMode, supabase } from "../cloud/client";
import { buildReport } from "../exports/model";
import { exportReport } from "../exports/files";
const ImportBudget = lazy(() => import("./ImportBudget"));
type SpeechEvent = {
  results: ArrayLike<ArrayLike<{ transcript: string }>> & { length: number };
  resultIndex: number;
};
type SpeechEngine = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechFactory = new () => SpeechEngine;
type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  answer?: Answer;
  actionState?: "done" | "cancelled";
};
export default function Assistant() {
  const ctx = useApp(),
    [importing, setImporting] = useState(false),
    [importBusy, setImportBusy] = useState(false),
    [messages, setMessages] = useState<Message[]>([]),
    [draft, setDraft] = useState(""),
    [busy, setBusy] = useState(false),
    [fallback, setFallback] = useState(demoMode),
    [source, setSource] = useState("Automático"),
    [providers, setProviders] = useState<string[]>([]),
    [listening, setListening] = useState(false),
    [error, setError] = useState(""),
    [pending, setPending] = useState<AgentAction | undefined>(),
    [pendingMessage, setPendingMessage] = useState("");
  const thread = useRef<HTMLDivElement>(null),
    lastActivity = useRef(Date.now()),
    end = useRef<HTMLDivElement>(null),
    speech = useRef<SpeechEngine | null>(null),
    recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    recordTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    active = useRef(true),
    sending = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      speech.current?.stop();
      recorder.current?.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
      clearTimeout(recordTimer.current);
    };
  }, []);
  useEffect(() => {
    thread.current?.scrollTo({
      top: thread.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy, fallback]);
  useEffect(() => {
    if (demoMode) return;
    async function load() {
      try {
        const r = await request({ operation: "providers", message: "" });
        if (active.current) {
          setProviders(r.providers || []);
          setFallback(!r.providers?.length);
        }
      } catch {}
    }
    void load();
  }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        sending.current ||
        importing ||
        listening ||
        draft.trim() ||
        Date.now() - lastActivity.current < 30 * 60_000
      )
        return;
      setMessages([]);
      setPending(undefined);
      setPendingMessage("");
      setError("");
      lastActivity.current = Date.now();
    }, 60_000);
    return () => clearInterval(timer);
  }, [draft, listening, importing]);
  const alerts = insights(ctx.state, ctx.user);
  useEffect(() => {
    if (!alerts.length) return;
    const key = "rocha-alerts:" + ctx.user.id;
    const signature = JSON.stringify(alerts);
    if (sessionStorage.getItem(key) !== signature) {
      ctx.notify(
        `${alerts.length} alerta(s) requerem atenção. Consulte os avisos no chat.`,
      );
      sessionStorage.setItem(key, signature);
    }
  }, [JSON.stringify(alerts)]);
  async function request(body: Record<string, unknown>, path = "assistant") {
    const {
      data: { session },
    } = await supabase!.auth.getSession();
    if (!session) throw Error("Entre novamente no sistema.");
    const r = await fetch("/.netlify/functions/" + path, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok) throw Error(data.error || "Serviço indisponível.");
    return data;
  }
  async function send(text = draft) {
    if (!text.trim() || sending.current) return;
    lastActivity.current = Date.now();
    sending.current = true;
    setError("");
    setBusy(true);
    setDraft("");
    setMessages((m) => [
      ...m.slice(-99),
      { id: crypto.randomUUID(), role: "user", text },
    ]);
    try {
      let answer: Answer;
      const lookup = docAnswer(text, ctx.allowed);
      if (lookup) answer = lookup;
      else if (demoMode)
        answer = localAnswer(text, ctx.state, ctx.user, pending, "");
      else {
        answer = await request({
          message: text,
          provider: "auto",
          previous: pending,
          workId: "",
          history: messages
            .slice(-12)
            .map(({ role, text }) => ({ role, text: text.slice(0, 2000) })),
        });
      }
      setSource(answer.source);
      setFallback(
        !!(answer as Answer & { fallback?: boolean }).fallback || demoMode,
      );
      const id = crypto.randomUUID();
      setMessages((m) => [
        ...m.slice(-99),
        { id, role: "assistant", text: answer.text, answer },
      ]);
      setPending(answer.action);
      setPendingMessage(answer.action ? id : "");
    } catch (e) {
      setError((e as Error).message);
      setDraft(text);
      setFallback(true);
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }
  async function confirmAction() {
    if (!pending || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      if (pending.kind === "measurements" && pending.operation === "save") {
        const draft = pending.row;
        const original = draft.id
          ? ctx.allowed.measurements.find((r) => r.id === draft.id)
          : undefined;
        const service = ctx.allowed.services.find(
          (r) => r.id === draft.serviceId,
        );
        if (draft.id && !original) throw Error("Medição indisponível.");
        if (service && draft.workId && draft.workId !== service.workId)
          throw Error("O serviço não pertence à obra. Confira o pedido.");
        ctx.open(
          "measurements",
          original || {
            ...draft,
            workId: draft.workId || service?.workId || "",
            serviceId: service?.id || "",
            expected: draft.amount ? String(Number(draft.amount) / 100) : "",
          },
        );
        setPending(undefined);
        setPendingMessage("");
        return;
      }
      const checked = prepareAction(pending, ctx.state, ctx.user);
      if (checked.missing.length)
        throw Error("Complete os campos obrigatórios antes de confirmar.");
      if (checked.action.operation === "delete")
        await ctx.executeDelete(checked.action.kind, checked.action.row);
      else await ctx.save(checked.action.kind, checked.action.row);
      setMessages((m) =>
        m.map((x) =>
          x.id === pendingMessage ? { ...x, actionState: "done" } : x,
        ),
      );
      setPending(undefined);
      setPendingMessage("");
      ctx.notify("Alteração confirmada e gravada.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }
  async function microphone() {
    if (listening) {
      speech.current?.stop();
      recorder.current?.stop();
      return;
    }
    setError("");
    if (
      !confirm(
        "A transcrição de voz pode ser processada pelo serviço de reconhecimento do navegador ou, se habilitado, pelo Groq. O texto aparecerá para revisão antes do envio. Permitir?",
      )
    )
      return;
    const w = window as unknown as {
      SpeechRecognition?: SpeechFactory;
      webkitSpeechRecognition?: SpeechFactory;
    };
    const Factory = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (Factory) {
      const s = new Factory();
      speech.current = s;
      s.lang = "pt-BR";
      s.continuous = false;
      s.interimResults = false;
      s.onresult = (e) => {
        const text = Array.from(e.results)
          .map((r) => r[0].transcript)
          .join(" ");
        setDraft((d) => [d, text].filter(Boolean).join(" "));
      };
      s.onerror = (e) => {
        if (active.current)
          setError(
            "Não foi possível transcrever: " +
              e.error +
              ". Você pode digitar o pedido.",
          );
      };
      s.onend = () => {
        if (active.current) setListening(false);
      };
      try {
        s.start();
        setListening(true);
      } catch {
        setError("Microfone indisponível. Verifique a permissão do navegador.");
      }
      return;
    }
    if (demoMode || !providers.includes("groq")) {
      setError(
        "Este navegador não oferece transcrição de voz. Use Chrome/Safari atualizado, digite, ou habilite Groq no servidor.",
      );
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = media;
      const r = new MediaRecorder(media);
      recorder.current = r;
      const chunks: BlobPart[] = [];
      let size = 0;
      r.ondataavailable = (e) => {
        size += e.data.size;
        if (size > 3_000_000) {
          r.stop();
          return;
        }
        chunks.push(e.data);
      };
      r.onstop = async () => {
        media.getTracks().forEach((t) => t.stop());
        clearTimeout(recordTimer.current);
        if (!active.current) return;
        setListening(false);
        if (size > 3_000_000) {
          setError("Áudio acima do limite de 3 MB.");
          return;
        }
        setBusy(true);
        try {
          const form = new FormData();
          form.append(
            "audio",
            new Blob(chunks, { type: r.mimeType }),
            "audio." + (r.mimeType.includes("mp4") ? "mp4" : "webm"),
          );
          const {
            data: { session },
          } = await supabase!.auth.getSession();
          const res = await fetch("/.netlify/functions/transcribe", {
            method: "POST",
            headers: { Authorization: `Bearer ${session?.access_token}` },
            body: form,
          });
          const data = await res.json();
          if (!res.ok) throw Error(data.error);
          if (active.current)
            setDraft((d) => [d, data.text].filter(Boolean).join(" "));
        } catch (e) {
          if (active.current) setError((e as Error).message);
        } finally {
          if (active.current) setBusy(false);
        }
      };
      r.start(1000);
      setListening(true);
      recordTimer.current = setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 60000);
    } catch {
      setError("Não foi possível abrir o microfone. Confira a permissão.");
    }
  }
  return (
    <section className="assistant-shell" aria-label="Assistente Rocha">
      <div
        className="assistant-thread"
        ref={thread}
        aria-live="polite"
        aria-label="Conversa com o assistente"
      >
        {alerts.length > 0 && (
          <details className="assistant-review">
            <summary>
              {alerts.length} aviso(s) das obras e do financeiro
            </summary>
            {alerts.map((a) => (
              <p key={a.id}>{a.text}</p>
            ))}
            <button
              disabled={busy}
              onClick={() =>
                void send(
                  "Analise os alertas, cruze as informações e recomende ações sem alterar dados.",
                )
              }
            >
              Analisar avisos
            </button>
          </details>
        )}
        {!messages.length && (
          <div className="assistant-welcome">
            <img src="/logo.png" alt="Rocha Engenharia" />
            <h1>Como posso ajudar sua obra hoje?</h1>
            <p>
              Consulte seus números, acompanhe os prazos ou me peça para
              preparar uma tarefa.
            </p>
            <div className="assistant-suggestions">
              {[
                "Como estão as obras?",
                "Quais obras estão atrasadas?",
                "Mostre o resumo financeiro",
                "Ajuda",
              ].map((s) => (
                <button key={s} onClick={() => void send(s)} disabled={busy}>
                  {s}
                </button>
              ))}
            </div>
            <p className="assistant-hint">
              <ShieldCheck size={16} /> Os valores são calculados pelos dados do
              sistema. Você revisa as alterações antes de gravar.
            </p>
          </div>
        )}
        {messages.map((m) => (
          <article key={m.id} className={"assistant-message " + m.role}>
            <strong>{m.role === "user" ? "Você" : "Assistente Rocha"}</strong>
            <div className="assistant-text">{m.text}</div>
            {m.answer && (
              <>
                <small className="muted">{m.answer.source}</small>
                {m.answer.chart && m.answer.chart.length > 0 && (
                  <div className="assistant-chart">
                    <ResponsiveContainer width="100%" height={250}>
                      <BarChart data={m.answer.chart.slice(0, 15)}>
                        <XAxis dataKey="name" hide />
                        <YAxis domain={[0, 100]} unit="%" />
                        <Tooltip />
                        <Legend />
                        <Bar
                          dataKey="previsto"
                          name="Previsto (%)"
                          fill="#bcc3ce"
                        />
                        <Bar
                          dataKey="realizado"
                          name="Realizado (%)"
                          fill="#dc2626"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                {m.answer.links?.some((l) => l.to === "/relatorios") &&
                  ctx.can("export") && (
                    <div className="assistant-links">
                      {(["pdf", "docx", "xlsx", "csv"] as const).map(
                        (format) => (
                          <button
                            disabled={busy}
                            key={format}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await exportReport(
                                  buildReport(
                                    ctx.allowed,
                                    "Resumo geral das obras",
                                  ),
                                  format,
                                );
                              } catch (e) {
                                setError((e as Error).message);
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            Baixar resumo {format.toUpperCase()}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                {m.answer.links && (
                  <div className="assistant-links">
                    {m.answer.links.map((l) =>
                      l.to === "/importar" ? (
                        <button key={l.to} onClick={() => setImporting(true)}>
                          {l.label}
                        </button>
                      ) : (
                        <Link key={l.to} to={l.to}>
                          {l.label}
                        </Link>
                      ),
                    )}
                  </div>
                )}
                {m.answer.action && m.id !== pendingMessage && (
                  <p className="muted">
                    {m.actionState === "done"
                      ? "Alteração gravada."
                      : m.actionState === "cancelled"
                        ? "Operação cancelada."
                        : "Proposta anterior substituída. Nenhuma alteração executada por esta mensagem."}
                  </p>
                )}
              </>
            )}
          </article>
        ))}
        {importing && (
          <section
            className="assistant-import"
            aria-label="Importar planilha na conversa"
          >
            <button disabled={importBusy} onClick={() => setImporting(false)}>
              <X size={16} /> Fechar importação
            </button>
            <Suspense
              fallback={<p role="status">Preparando leitura da planilha…</p>}
            >
              <ImportBudget
                embedded
                onBusy={setImportBusy}
                onComplete={(text) => {
                  setImporting(false);
                  lastActivity.current = Date.now();
                  setMessages((m) => [
                    ...m.slice(-99),
                    { id: crypto.randomUUID(), role: "assistant", text },
                  ]);
                }}
              />
            </Suspense>
          </section>
        )}
        {pending && (
          <section className="assistant-review">
            <h2>
              {pending.operation === "delete"
                ? "Revisar exclusão"
                : "Revisar alteração"}{" "}
              · {titles[pending.kind]}
            </h2>
            {pending.operation === "delete" ? (
              <p>
                Excluir “{pending.row.name}”?{" "}
                {pending.kind === "works"
                  ? "Os serviços, medições, compras, diário e lançamentos vinculados também serão removidos."
                  : ""}{" "}
                Confira os vínculos antes de confirmar.
              </p>
            ) : pending.kind === "measurements" ? (
              <p>
                Confira a obra, o período e os serviços no boletim. O valor
                informado será usado para conferência. A gravação só ocorre na
                tela de medição.
              </p>
            ) : (
              <div className="form-grid">
                {fields[pending.kind]
                  .filter(
                    (f) =>
                      f.key !== "photos" &&
                      f.key !== "password" &&
                      f.key !== "workIds",
                  )
                  .map((f) => (
                    <label key={f.key}>
                      {f.label}
                      {f.required ? " *" : ""}
                      {f.options || f.ref ? (
                        <select
                          value={String(pending.row[f.key] || "")}
                          onChange={(e) =>
                            setPending((p) => ({
                              ...p!,
                              row: { ...p!.row, [f.key]: e.target.value },
                            }))
                          }
                        >
                          <option value="">Selecione</option>
                          {f.options?.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                          {f.ref &&
                            ctx.allowed[f.ref].map((r) => (
                              <option value={r.id} key={r.id}>
                                {r.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <input
                          type={
                            f.type === "date"
                              ? "date"
                              : ["money", "number"].includes(f.type || "")
                                ? "number"
                                : "text"
                          }
                          step={f.type === "money" ? "0.01" : "any"}
                          value={
                            f.type === "money"
                              ? Number(pending.row[f.key] || 0) / 100
                              : String(pending.row[f.key] ?? "")
                          }
                          onChange={(e) => {
                            const val =
                              f.type === "money"
                                ? Math.round(Number(e.target.value) * 100)
                                : f.type === "number"
                                  ? Number(e.target.value)
                                  : e.target.value;
                            setPending((p) => ({
                              ...p!,
                              row: { ...p!.row, [f.key]: val },
                            }));
                          }}
                        />
                      )}
                    </label>
                  ))}
              </div>
            )}
            <div className="inline">
              <button
                className={
                  pending.operation === "delete" ? "danger" : "primary"
                }
                disabled={busy}
                onClick={() => void confirmAction()}
              >
                <Check size={16} />
                {pending.operation === "delete"
                  ? "Confirmar exclusão"
                  : pending.kind === "measurements"
                    ? "Abrir boletim"
                    : "Confirmar e gravar"}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  setMessages((m) =>
                    m.map((x) =>
                      x.id === pendingMessage
                        ? { ...x, actionState: "cancelled" }
                        : x,
                    ),
                  );
                  setPending(undefined);
                  setPendingMessage("");
                }}
              >
                <X size={16} />
                Cancelar
              </button>
            </div>
          </section>
        )}
        {fallback && (
          <article
            className="assistant-message assistant"
            aria-label="Ações guiadas"
          >
            <strong>Assistente Rocha</strong>
            <div className="assistant-links">
              <p>
                IA temporariamente indisponível. Escolha uma ação ou tente
                novamente.
              </p>
              {[
                "Como estão as obras?",
                "Quais obras estão atrasadas?",
                "Resumo financeiro",
                "Gerar relatório",
                "Cadastre obra",
                "Cadastre despesa",
                "Cadastre receita",
                "Cadastre compra",
                "Cadastre serviço",
              ].map((label) => (
                <button
                  key={label}
                  disabled={busy}
                  onClick={() => {
                    const a = localAnswer(label, ctx.state, ctx.user);
                    const id = crypto.randomUUID();
                    setMessages((m) => [
                      ...m.slice(-99),
                      { id, role: "assistant", text: a.text, answer: a },
                    ]);
                    setPending(a.action);
                    setPendingMessage(a.action ? id : "");
                    setSource(a.source);
                  }}
                >
                  {label}
                </button>
              ))}
              <button disabled={busy} onClick={() => setImporting(true)}>
                Importar Excel
              </button>
            </div>
          </article>
        )}
        {busy && <p role="status">Analisando…</p>}
        <div ref={end} />
      </div>
      <div className="assistant-compose">
        <small className="muted" aria-label="Processamento automático">
          {busy ? "Analisando com IA…" : `Processamento automático · ${source}`}
        </small>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <textarea
            aria-label="Mensagem ao assistente"
            placeholder="Pergunte ou descreva o que deseja fazer…"
            value={draft}
            maxLength={6000}
            rows={2}
            onChange={(e) => {
              lastActivity.current = Date.now();
              setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <div className="assistant-compose-actions">
            <button
              type="button"
              aria-label="Importar planilha"
              disabled={busy || importBusy}
              onClick={() => setImporting(true)}
            >
              <Paperclip size={19} />
            </button>
            <span>
              {listening
                ? "Ouvindo… revise o texto antes de enviar"
                : "Enter para enviar · Shift+Enter para nova linha"}
            </span>
            <button
              type="button"
              aria-label={listening ? "Parar gravação" : "Usar microfone"}
              disabled={busy}
              onClick={() => void microphone()}
            >
              {listening ? <Square size={18} /> : <Mic size={19} />}
            </button>
            <button
              className="primary"
              aria-label="Enviar mensagem"
              disabled={busy || listening || !draft.trim()}
            >
              <Send size={18} />
            </button>
          </div>
        </form>
        {demoMode && (
          <small>
            Prévia demonstrativa · IA externa e sincronização em nuvem ainda não
            ativadas.
          </small>
        )}
        <small>
          O assistente pode interpretar algo incorretamente. Revise dados e
          ações. A conversa reinicia após 30 minutos sem atividade. Registros
          salvos permanecem.
        </small>
      </div>
    </section>
  );
}
