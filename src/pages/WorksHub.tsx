import { lazy, Suspense, useState } from "react";
import Records from "./Records";
import Notifications from "../components/Notifications";
import { useApp } from "../app-context";
import { accessibleState } from "../domain/access";
const Importer = lazy(() => import("./ImportBudget"));
export default function WorksHub() {
  const { state, user, can, setWorkId } = useApp(),
    [tab, set] = useState("Minhas obras");
  return (
    <>
      <div className="module-tabs">
        {[
          "Minhas obras",
          ...(can("budgets.create") ? ["Importar Excel"] : []),
          "Notificações",
        ].map((t) => (
          <button
            key={t}
            className={t === tab ? "active" : ""}
            onClick={() => {
              if (t === "Importar Excel") setWorkId("");
              set(t);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Minhas obras" ? (
        <Records kind="works" />
      ) : tab === "Importar Excel" ? (
        <Suspense fallback="Carregando…">
          <Importer />
        </Suspense>
      ) : (
        <>
          <Notifications />
          <section className="panel">
            <h2>Histórico do agente</h2>
            <p>
              Todos os projetos autorizados • avisos ativados por aparelho.
              Ajuste a antecedência em Editar obra.
            </p>
            <div style={{ maxHeight: "50vh", overflow: "auto" }}>
              {accessibleState(state, user)
                .history.filter((h) => h.agentReport)
                .reverse()
                .map((h) => (
                  <details key={h.id}>
                    <summary>
                      {h.date} · {h.name}
                    </summary>
                    <p style={{ whiteSpace: "pre-wrap" }}>{h.notes}</p>
                  </details>
                ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
