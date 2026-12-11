import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../app-context";
import { today, date } from "../domain/models";
import { readWorkbook, type SourceBook } from "../imports/workbook";
import { previewSchedule, applySchedule } from "../imports/schedule";
export default function ImportSchedule({
  onBusy,
  onComplete,
}: {
  onBusy?: (b: boolean) => void;
  onComplete?: (s: string) => void;
}) {
  const { state, allowed, user, workId, replace, can } = useApp();
  const [dest, setDest] = useState(
    new URLSearchParams(location.search).get("workId") ||
      workId ||
      allowed.works[0]?.id ||
      "",
  );
  const [start, setStart] = useState(
    String(allowed.works.find((w) => w.id === dest)?.start || today()),
  );
  const [months, setMonths] = useState(12),
    [book, setBook] = useState<SourceBook | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [receipt, setReceipt] = useState("");
  let preview: ReturnType<typeof previewSchedule> | undefined;
  try {
    if (book) preview = previewSchedule(state, book, dest, start, months);
  } catch {
    /* input validation appears on confirm */
  }
  async function load(file: File) {
    setBusy(true);
    onBusy?.(true);
    setError("");
    setReceipt("");
    try {
      setBook(await readWorkbook(await file.arrayBuffer(), file.name));
    } catch (e) {
      setBook(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  async function commit() {
    if (!book) return;
    setBusy(true);
    onBusy?.(true);
    setError("");
    try {
      const p = previewSchedule(state, book, dest, start, months);
      await replace(applySchedule(state, p.changes, dest, book.name, user));
      const text = `Cronograma gravado: ${p.changes.length} serviços da obra ${allowed.works.find((w) => w.id === dest)?.name}. Valores e execução preservados.`;
      setReceipt(text);
      setBook(null);
      onComplete?.(text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  if (!can("services.edit"))
    return <p>Seu perfil não permite importar cronograma.</p>;
  return (
    <section className="panel">
      <h1>Importar cronograma separado</h1>
      <p>
        Atualiza o planejamento dos serviços existentes. Não cria orçamento,
        recebimento ou serviço genérico chamado CRONOGRAMA.
      </p>
      <p>
        Use uma aba com título Cronograma, código na primeira coluna, descrição
        na segunda e colunas Mês 1, Mês 2… contendo distribuição por período
        (percentuais ou valores). Datas e percentuais acumulados em outros
        formatos precisam de adaptação.
      </p>
      <div className="form-grid">
        <label>
          Obra de destino
          <select
            aria-label="Obra do cronograma"
            value={dest}
            onChange={(e) => {
              setDest(e.target.value);
              setStart(
                String(
                  allowed.works.find((w) => w.id === e.target.value)?.start ||
                    today(),
                ),
              );
              setReceipt("");
            }}
          >
            {allowed.works.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Início do planejamento
          <input
            aria-label="Início do cronograma"
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          Prazo em meses do calendário
          <input
            type="number"
            min={1}
            max={120}
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
          />
        </label>
      </div>
      <label className="upload-area">
        Selecione o cronograma
        <input
          aria-label="Arquivo de cronograma"
          type="file"
          accept=".xlsx,.xlsm,.csv"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
          }}
        />
      </label>
      {busy && <p role="status">Processando…</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {receipt && (
        <p role="status">
          {receipt} <Link to={"/obras/" + dest}>Abrir obra</Link>
        </p>
      )}
      {book && (
        <>
          <h2>Prévia — ainda não gravada</h2>
          <p>
            {preview?.changes.length || 0} serviços correspondentes;{" "}
            {preview?.unmatched.length || 0} sem correspondência (serão
            preservados).
          </p>
          {!preview?.changes.length && (
            <p className="error">
              Importe primeiro o orçamento nesta obra. Confira os códigos e as
              descrições das etapas. Um serviço genérico chamado CRONOGRAMA não
              substitui os itens do orçamento.
            </p>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Serviço</th>
                  <th>Início</th>
                  <th>Conclusão</th>
                </tr>
              </thead>
              <tbody>
                {preview?.changes.slice(0, 100).map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{date(s.start)}</td>
                    <td>{date(s.end)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview?.unmatched.length ? (
            <details>
              <summary>Serviços sem correspondência</summary>
              {preview.unmatched.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </details>
          ) : null}
          <p>
            Confira a obra e as datas. Confirmar substituirá somente datas e
            curva planejada dos serviços correspondentes.
          </p>
          <button
            className="primary"
            disabled={busy || !preview?.changes.length}
            onClick={() => void commit()}
          >
            Confirmar e gravar cronograma
          </button>
        </>
      )}
    </section>
  );
}
