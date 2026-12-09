import Notifications from "../components/Notifications";
import { useApp } from "../app-context";
import { seed } from "../domain/seed";
import { parseBackup } from "../repositories/local";
import { download } from "./Reports";
import { useState } from "react";
import { demoMode } from "../cloud/client";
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
          <div className="eyebrow">SEU AMBIENTE DE TRABALHO</div>
          <h1>Configurações</h1>
          <p>Cuide dos dados, dos acessos e das opções de uso.</p>
        </div>
      </div>
      <Notifications />
      <div className="chart-grid">
        <section className="panel">
          <h3>Cópia dos dados</h3>
          <p>
            {demoMode
              ? "Os dados ficam somente neste navegador e dispositivo."
              : "Os dados são gravados no banco centralizado. Guarde backups periódicos também fora da aplicação."}{" "}
            Exporte um arquivo para manter uma cópia.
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
        {demoMode && (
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
        )}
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
            A instalação mantém a interface disponível após o primeiro acesso.
            No ambiente de produção, login, leitura atualizada e gravações
            dependem de internet; não há fila silenciosa de alterações offline.
          </p>
        </section>
        <section className="panel">
          <h3>Sobre esta versão</h3>
          <p>Versão 3.0 · Assistente, cronogramas, importação e relatórios.</p>
          <p>
            {demoMode
              ? "Demonstração local, com login simulado. Não utilize dados sigilosos."
              : "Autenticação Supabase e persistência centralizada. Permissões verificadas no servidor. Atualize a página para receber as alterações feitas por outros usuários."}
          </p>
          <p>
            O motor próprio não consome créditos de IA e aceita consultas e
            comandos estruturados. Provedores externos são opcionais e têm
            cotas, disponibilidade e políticas próprias. Grok não é ativado como
            API gratuita. A transcrição depende da compatibilidade do navegador
            ou de um provedor habilitado.
          </p>
        </section>
      </div>
    </>
  );
}
