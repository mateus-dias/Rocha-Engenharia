import ImportSchedule from "./ImportSchedule";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../app-context";
import { money, today } from "../domain/models";
import {
  readWorkbook,
  type SourceBook,
  type ColumnMapping,
} from "../imports/workbook";
import {
  previewBudget,
  importBudget,
  type ImportPreview,
} from "../imports/budget";
import { Metric } from "../components/ui-elements";
export default function ImportBudget({
  embedded = false,
  onComplete,
  onBusy,
}: {
  embedded?: boolean;
  onComplete?: (message: string) => void;
  onBusy?: (busy: boolean) => void;
} = {}) {
  const { state, allowed, user, can, replace, notify, workId, setWorkId } =
    useApp();
  const [mode, setMode] = useState(
    new URLSearchParams(location.search).get("type") === "schedule"
      ? "schedule"
      : "budget",
  );
  const [receipt, setReceipt] = useState("");
  const [book, setBook] = useState<SourceBook | null>(null),
    [preview, setPreview] = useState<ImportPreview | null>(null),
    [original, setOriginal] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [name, setName] = useState(""),
    [client, setClient] = useState(""),
    [start, setStart] = useState(today()),
    [months, setMonths] = useState(2),
    [dest, setDest] = useState(
      new URLSearchParams(location.search).get("workId") ||
        (new URLSearchParams(location.search).has("new")
          ? "new"
          : workId || "new"),
    ),
    [updateContract, setUpdateContract] = useState(false);
  async function load(file: File) {
    setBusy(true);
    onBusy?.(true);
    setError("");
    setReceipt("");
    try {
      const bytes = await file.arrayBuffer();
      const source = await readWorkbook(bytes, file.name);
      const p = previewBudget(source);
      setBook(source);
      setPreview(p);
      setName(p.name);
      setMonths(p.months);
      // Keep parsed provenance, not a multi-megabyte formatted workbook inside transactional JSON.
      setOriginal("");
    } catch (e) {
      setBook(null);
      setPreview(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  function remap(mapping: ColumnMapping, header?: number) {
    if (!book || !preview) return;
    setPreview(
      previewBudget(book, preview.sheet, mapping, header ?? preview.header),
    );
  }
  async function commit() {
    if (!book || !preview) return;
    setBusy(true);
    onBusy?.(true);
    setError("");
    try {
      const next = importBudget(
        state,
        book,
        preview,
        {
          name,
          client,
          start,
          months,
          workId: dest === "new" ? undefined : dest,
          createWork: dest === "new",
          confirmContractUpdate: updateContract,
          originalBase64: original,
        },
        user,
      );
      await replace(next);
      setReceipt(
        `Gravado no sistema: ${preview.lines.length} serviços. Obra: ${next.works.find((w) => w.id === next.budgets.at(-1)!.workId)?.name}. Total: ${money(preview.total)}.`,
      );
      setWorkId(String(next.budgets.at(-1)!.workId));
      notify(
        `${preview.lines.length} serviços importados. Nenhum recebimento foi criado.`,
      );
      if (embedded)
        onComplete?.(
          `${preview.lines.length} serviços e orçamento importados na obra ${next.works.find((w) => w.id === next.budgets.at(-1)!.workId)?.name || name}. Total: ${money(preview.total)}. Nenhum recebimento foi criado.`,
        );
      else {
        setBook(null);
        setPreview(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  if (!can("budgets.create"))
    return (
      <section className="panel">
        <h1>Importação de orçamento</h1>
        <p>Seu perfil não permite importar orçamentos.</p>
      </section>
    );
  return (
    <>
      <div className="segmented">
        <button
          disabled={busy}
          className={mode === "budget" ? "active" : ""}
          onClick={() => setMode("budget")}
        >
          Orçamento com cronograma
        </button>
        <button
          disabled={busy}
          className={mode === "schedule" ? "active" : ""}
          onClick={() => setMode("schedule")}
        >
          Cronograma separado
        </button>
      </div>
      {mode === "schedule" ? (
        <ImportSchedule onBusy={onBusy} onComplete={onComplete} />
      ) : (
        <>
          {receipt && (
            <section className="panel" role="status">
              <h2>Importação concluída e conferida no banco</h2>
              <p>{receipt}</p>
              <Link to={"/obras/" + workId + "?tab=Orçamentos"}>
                Ver orçamentos gravados
              </Link>
              <p>
                Você pode sair e entrar novamente. A prévia não é necessária
                para manter os registros.
              </p>
            </section>
          )}
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                PLANILHA DA LICITAÇÃO → ACOMPANHAMENTO
              </div>
              <h1>Importar orçamento Excel</h1>
              <p>
                Reconhecimento de serviços, preços, BDI, memória de cálculo e
                cronograma.
              </p>
            </div>
            {!embedded && <Link to="/orcamentos">Voltar aos orçamentos</Link>}
          </div>
          <section className="panel">
            <label className="upload-area">
              Selecione a planilha recebida
              <input
                aria-label="Arquivo de orçamento"
                type="file"
                accept=".xlsx,.xlsm,.csv"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) load(f);
                }}
              />
              <small>
                .xlsx, .xlsm ou .csv • Até 20 MB • Leitura local, sem envio para
                serviços externos.
              </small>
            </label>
            {busy && <p role="status">Processando o arquivo…</p>}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </section>
          {book && preview && (
            <>
              <div className="metrics">
                <Metric
                  label="Serviços reconhecidos"
                  value={preview.lines.length}
                />
                <Metric
                  label="Subtotal sem BDI"
                  value={money(preview.subtotal)}
                />
                <Metric
                  label="BDI e ajustes"
                  value={money(preview.bdiAmount)}
                  detail={`Taxa reconhecida ${(preview.bdi * 100).toLocaleString("pt-BR")}%`}
                />
                <Metric
                  label="Total da planilha"
                  value={money(preview.total)}
                />
              </div>
              <section className="panel">
                <h2>1. Confira o reconhecimento — prévia ainda não gravada</h2>
                <p>
                  Os dados lidos das abas serão preservados no orçamento. Guarde
                  também seu arquivo Excel original. As tabelas de referência e
                  a memória não serão duplicadas como serviços.
                </p>
                <div className="sheet-tags">
                  {book.sheets.map((s) => (
                    <span key={s.name}>
                      <strong>{s.name}</strong>
                      <small>
                        {s.role} • {s.rows.length} linhas
                      </small>
                    </span>
                  ))}
                </div>
                <div className="form-grid">
                  <label>
                    Aba com os itens
                    <select
                      aria-label="Aba do orçamento"
                      value={preview.sheet}
                      onChange={(e) =>
                        setPreview(previewBudget(book, e.target.value))
                      }
                    >
                      {book.sheets.map((s) => (
                        <option key={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Processo identificado
                    <input
                      readOnly
                      value={preview.process || "Não informado"}
                    />
                  </label>
                </div>
                <details className="mapping" open={preview.errors.length > 0}>
                  <summary>
                    Ajustar colunas para outro modelo de planilha
                  </summary>
                  <p>
                    O reconhecimento é automático para cabeçalhos conhecidos. Em
                    modelos diferentes, confirme as colunas antes de gravar.
                  </p>
                  <label>
                    Linha do cabeçalho
                    <input
                      aria-label="Linha do cabeçalho"
                      type="number"
                      min={1}
                      max={200}
                      value={preview.header + 1}
                      onChange={(e) =>
                        remap(
                          preview.mapping,
                          Math.max(0, Number(e.target.value) - 1),
                        )
                      }
                    />
                  </label>
                  <div className="form-grid">
                    {Object.entries(preview.mapping).map(([key, index]) => (
                      <label key={key}>
                        {
                          {
                            code: "Código",
                            description: "Descrição",
                            unit: "Unidade",
                            quantity: "Quantidade",
                            unitPrice: "Preço unitário selecionado",
                            amount: "Total selecionado",
                            referenceUnitPrice: "Preço de referência",
                            referenceAmount: "Total de referência",
                            notes: "Observações",
                            stage: "Etapa",
                          }[key]
                        }
                        <select
                          aria-label={"Coluna " + key}
                          value={index}
                          onChange={(e) =>
                            remap({
                              ...preview.mapping,
                              [key]: Number(e.target.value),
                            })
                          }
                        >
                          <option value={-1}>Não utilizar</option>
                          {book.sheets
                            .find((s) => s.name === preview.sheet)!
                            .rows[Math.max(0, preview.header)]?.map((c, i) => (
                              <option value={i} key={i}>
                                {String.fromCharCode(65 + i)} —{" "}
                                {String(c.value ?? "Sem título")}
                              </option>
                            ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </details>
                {preview.errors.length > 0 && (
                  <div className="error" role="alert">
                    <strong>Revise antes de importar</strong>
                    {preview.errors.map((e, i) => (
                      <p key={i}>{e}</p>
                    ))}
                  </div>
                )}
                <details className="mapping">
                  <summary>
                    Observações da leitura ({preview.warnings.length})
                  </summary>
                  {preview.warnings.map((w, i) => (
                    <p className="muted" key={i}>
                      {w}
                    </p>
                  ))}
                </details>
                <div className="table-scroll import-preview">
                  <table>
                    <thead>
                      <tr>
                        <th>Linha / código</th>
                        <th>Etapa / serviço</th>
                        <th>Un.</th>
                        <th>Qtd.</th>
                        <th>Preço escolhido</th>
                        <th>Total sem BDI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.lines.slice(0, 100).map((l) => (
                        <tr key={l.sourceRow}>
                          <td>
                            {l.sourceRow} / {l.code}
                          </td>
                          <td>
                            <small>{l.stage}</small>
                            <br />
                            {l.description}
                          </td>
                          <td>{l.unit}</td>
                          <td>{l.quantity.toLocaleString("pt-BR")}</td>
                          <td>
                            {Number(l.unitPrice).toLocaleString("pt-BR", {
                              maximumFractionDigits: 6,
                            })}
                          </td>
                          <td>{money(Math.round(l.baseExact * 100))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="muted">
                  {preview.lines.length > 100
                    ? "Prévia das primeiras 100 linhas. Todos os itens reconhecidos serão importados. "
                    : ""}
                  Arredondamentos residuais e BDI serão rateados em centavos
                  para fechar o total contratado da planilha. A importação não
                  comprova execução física nem cria dinheiro recebido.
                </p>
              </section>
              <section className="panel">
                <h2>2. Escolha a obra e confirme</h2>
                <div className="form-grid">
                  <label>
                    Destino
                    <select
                      aria-label="Obra de destino"
                      value={dest}
                      onChange={(e) => setDest(e.target.value)}
                    >
                      {can("works.create") && (
                        <option value="new">Criar uma nova obra</option>
                      )}
                      {allowed.works.map((w) => (
                        <option value={w.id} key={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Nome do orçamento / obra
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  {dest === "new" && (
                    <label>
                      Cliente
                      <input
                        placeholder="Cliente a definir"
                        value={client}
                        onChange={(e) => setClient(e.target.value)}
                      />
                    </label>
                  )}
                  <label>
                    Início do planejamento
                    <input
                      aria-label="Início do planejamento"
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
                      step={1}
                      value={months}
                      onChange={(e) => setMonths(Number(e.target.value))}
                    />
                    <small>
                      {preview.months} períodos reconhecidos. Datas relativas,
                      pois a planilha não informa o início real.
                    </small>
                  </label>
                </div>
                {dest !== "new" && (
                  <label className="check-inline">
                    <input
                      type="checkbox"
                      checked={updateContract}
                      onChange={(e) => setUpdateContract(e.target.checked)}
                    />
                    Somar o total deste orçamento ao contratado da obra
                    existente
                  </label>
                )}
                <p className="muted">
                  A obra nova será criada como Planejada, sem custo real
                  inferido. Todas as alterações serão gravadas juntas; arquivo e
                  aba repetidos na mesma obra serão bloqueados.
                </p>
                <button
                  className="primary"
                  disabled={busy || preview.errors.length > 0 || !name.trim()}
                  onClick={commit}
                >
                  {busy
                    ? "Importando…"
                    : `Importar ${preview.lines.length} serviços e concluir`}
                </button>
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
              </section>
            </>
          )}
        </>
      )}
    </>
  );
}
