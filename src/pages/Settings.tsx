import { useApp } from "../app-context";
import { seed } from "../domain/seed";
import { parseBackup } from "../repositories/local";
import { download } from "./Reports";
import { useState } from "react";
export default function Settings() {
  const { state, replace, can, notify } = useApp(),
    [busy, setBusy] = useState(false);
  async function reset(empty: boolean) {
    if (
      !confirm(
        "Os dados atuais serão substituídos. Exporte uma cópia antes. Continuar?",
      )
    )
      return;
    setBusy(true);
    try {
      await replace(seed(empty));
      notify(
        empty
          ? "Demonstração vazia iniciada."
          : "Dados demonstrativos restaurados.",
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SEU AMBIENTE DE DEMONSTRAÇÃO</div>
          <h1>Configurações</h1>
          <p>Cuide dos dados e conheça os limites deste protótipo.</p>
        </div>
      </div>
      <div className="chart-grid">
        <section className="panel">
          <h3>Cópia dos dados locais</h3>
          <p>
            Os dados ficam somente neste navegador e dispositivo. Exporte um
            arquivo para guardar uma cópia.
          </p>
          {can("settings") && (
            <button
              onClick={() =>
                download(
                  JSON.stringify(state, null, 2),
                  "rocha-backup.json",
                  "application/json",
                )
              }
            >
              Exportar backup JSON
            </button>
          )}
          {can("settings") && (
            <label className="file-label">
              Importar backup JSON
              <input
                type="file"
                accept=".json,application/json"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    if (file.size > 100_000_000)
                      throw Error("Arquivo maior que 100 MB.");
                    const backup = parseBackup(await file.text());
                    if (
                      confirm(
                        "Substituir os dados atuais pelo backup selecionado?",
                      )
                    ) {
                      await replace(backup);
                      notify("Backup importado.");
                    }
                  } catch (err) {
                    notify("Importação recusada: " + (err as Error).message);
                  }
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </section>
        <section className="panel">
          <h3>Recomeçar a apresentação</h3>
          <p>
            Restaure os exemplos ou inicie sem obras. As duas ações substituem
            os dados atuais.
          </p>
          {can("settings") ? (
            <div className="inline">
              <button disabled={busy} onClick={() => reset(false)}>
                Restaurar dados de demonstração
              </button>
              <button disabled={busy} onClick={() => reset(true)}>
                Iniciar demonstração vazia
              </button>
            </div>
          ) : (
            <p>Disponível para o administrador.</p>
          )}
        </section>
        <section className="panel">
          <h3>Instalar como aplicativo</h3>
          <p>
            No Chrome ou Edge, use a opção “Instalar aplicativo” no menu do
            navegador quando disponível.
          </p>
          <p>
            No iPhone ou iPad, abra pelo Safari, toque em Compartilhar e escolha
            “Adicionar à Tela de Início”.
          </p>
          <p>
            Abra o sistema uma vez com internet para baixar os recursos. Após o
            cache ser concluído, as áreas principais ficam disponíveis offline.
          </p>
        </section>
        <section className="panel">
          <h3>Sobre esta versão</h3>
          <p>
            Protótipo comercial • versão 2.0. O login e as permissões são
            simulações locais e não oferecem proteção real. Não insira dados
            sigilosos.
          </p>
          <p>
            A versão definitiva terá login seguro e sincronização entre
            dispositivos. Esta demonstração mantém os dados somente neste
            navegador.
          </p>
        </section>
      </div>
    </>
  );
}
