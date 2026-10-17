import { useState } from "react";
import { useApp } from "../app-context";
import { date, num } from "../domain/models";
import { Badge, Empty } from "../components/ui-elements";
import { photosFrom } from "../components/Photos";
import Reports from "./Reports";
export default function Diary() {
  const { allowed: state, can, open, remove } = useApp(),
    [query, setQuery] = useState(""),
    [day, setDay] = useState(""),
    [reportId, setReportId] = useState("");
  const diaries = [...state.diaries]
    .filter(
      (r) =>
        (!day || r.date === day) &&
        JSON.stringify({ ...r, photos: "" })
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">ROTINA E EVIDÊNCIAS DA EXECUÇÃO</div>
          <h1>Diário de obras</h1>
          <p>
            Equipe, atividades, materiais, condições do tempo e ocorrências do
            dia.
          </p>
        </div>
        {can("diaries.create") && (
          <button
            className="primary"
            onClick={() =>
              open("diaries", {
                id: "",
                name: "Diário de acompanhamento",
                status: "Rascunho",
                workforce: 0,
                photos: "[]",
              })
            }
          >
            + Novo diário
          </button>
        )}
      </div>
      {reportId ? (
        <>
          <button onClick={() => setReportId("")}>← Voltar aos diários</button>
          <Reports initialReport="Diário de obras" initialRecordId={reportId} />
        </>
      ) : (
        <section className="panel">
          <div className="toolbar">
            <input
              aria-label="Pesquisar diário"
              placeholder="Buscar nas anotações…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <input
              aria-label="Filtrar data do diário"
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </div>
          {!diaries.length ? (
            <Empty />
          ) : (
            diaries.map((r) => (
              <article className="diary-card" key={r.id}>
                <div className="section-label">
                  <div>
                    <small>
                      {state.works.find((w) => w.id === r.workId)?.name}
                    </small>
                    <h2>
                      {r.name} • {date(r.date)}
                    </h2>
                  </div>
                  <Badge>{r.status}</Badge>
                </div>
                <p>
                  {r.owner || "Responsável não informado"} •{" "}
                  {r.weather || "Tempo não informado"} • {num(r, "workforce")}{" "}
                  pessoas • {r.shift || ""}
                </p>
                <div className="diary-detail">
                  {[
                    ["Atividades realizadas", r.activities],
                    ["Materiais", r.materials],
                    ["Equipamentos", r.equipment],
                    ["Segurança / DDS", r.safety],
                    ["Ocorrências", r.issues],
                    ["Visitas", r.visitors],
                    ["Próximas atividades", r.nextSteps],
                  ]
                    .filter(([, v]) => v)
                    .map(([key, v]) => (
                      <div key={String(key)}>
                        <h3>{key}</h3>
                        <p>{v}</p>
                      </div>
                    ))}
                </div>
                <div className="photo-grid">
                  {photosFrom(r.photos).map((p, i) => (
                    <figure key={i}>
                      <img src={p.data} alt={p.caption} />
                      <figcaption>{p.caption}</figcaption>
                    </figure>
                  ))}
                </div>
                <div className="inline">
                  {can("diaries.edit") && (
                    <button onClick={() => open("diaries", r)}>
                      Editar diário
                    </button>
                  )}
                  {can("export") && (
                    <button onClick={() => setReportId(r.id)}>
                      Exportar relatório do diário
                    </button>
                  )}
                  {can("diaries.delete") && (
                    <button onClick={() => remove("diaries", r)}>
                      Excluir diário
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      )}
    </>
  );
}
