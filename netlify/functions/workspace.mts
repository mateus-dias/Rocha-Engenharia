import { storage, changeDocs } from "../../src/cloud/documents";
import { reprice } from "../../src/domain/reprice";
import { commitSheet } from "../../src/domain/bulletin";
import { z } from "zod";
import { authenticate } from "../../src/cloud/server";
import { accessibleState } from "../../src/domain/access";
import {
  saveRecord,
  deleteRecord,
  duplicateRecord,
} from "../../src/domain/actions";
import {
  kinds,
  type Kind,
  type Row,
  type State,
} from "../../src/domain/models";
import { parseBackup } from "../../src/repositories/backup";
export default async (request: Request) => {
  try {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const text = await request.text();
    if (text.length > 4_000_000) throw Error("Operação excede 4 MB.");
    const body = JSON.parse(text),
      ctx = await authenticate(request),
      { db, state, user, auth, revision } = ctx;
    if (body.operation === "load")
      return Response.json(
        { state: accessibleState(state, user), revision },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (body.revision !== revision)
      return Response.json(
        {
          error:
            "Os dados mudaram em outro dispositivo. Atualize a página antes de tentar novamente.",
        },
        { status: 409 },
      );
    let next: State;
    let uploaded = "",
      remove = "";
    if (body.operation === "documents") {
      ({ next, uploaded, remove } = await changeDocs(ctx, body));
    } else if (body.operation === "adjust")
      next = reprice(state, body.adjustment, user);
    else if (body.operation === "bulletin") {
      next = commitSheet(state, body.sheet, user);
    } else if (body.operation === "replace") {
      if (user.role !== "Administrador")
        throw Error(
          "Importação/restauração completa disponível apenas ao administrador.",
        );
      next = parseBackup(JSON.stringify(body.state));
      // Backup não pode criar acesso ou substituir IDs de autenticação.
      next.users = state.users;
      next.documents = state.documents || [];
      next.history.push({
        id: crypto.randomUUID(),
        name: "Importação/restauração revisada pelo administrador",
        author: user.name,
        date: new Date().toISOString().slice(0, 10),
      });
    } else {
      if (!kinds.includes(body.kind)) throw Error("Módulo inválido.");
      const kind = body.kind as Kind;
      let row = z
        .object({ id: z.string(), name: z.string() })
        .catchall(z.union([z.string(), z.number().finite(), z.boolean()]))
        .parse(body.row) as Row;
      if (!row || typeof row.name !== "string") throw Error("Dados inválidos.");
      const original = state[kind].find((r) => r.id === row.id);
      if (
        original &&
        !accessibleState(state, user)[kind].some((r) => r.id === original.id)
      )
        throw Error("Registro fora do seu acesso.");
      if (kind === "users") {
        delete row.pushSubscriptions;
        if (original?.pushSubscriptions)
          row.pushSubscriptions = original.pushSubscriptions;
        if (user.role !== "Administrador")
          throw Error("Somente o administrador gerencia acessos.");
        if (body.operation === "delete")
          throw Error(
            "Para revogar o acesso, altere a situação para Inativo. O histórico será preservado.",
          );
        if ("password" in row && row.password)
          throw Error(
            "Senhas são definidas pelo próprio usuário no link de convite/recuperação.",
          );
        if (!original) {
          const email = String(row.email || "")
            .trim()
            .toLowerCase();
          if (state.users.some((u) => String(u.email).toLowerCase() === email))
            throw Error("E-mail já cadastrado.");
          const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
            redirectTo: new URL(request.url).origin + "/?onboarding=1",
          });
          if (error || !data.user)
            throw Error(
              "Não foi possível convidar o usuário. Verifique e-mail, limite de envio e Auth no Supabase.",
            );
          row = { ...row, id: data.user.id };
        } else if (row.email !== original.email)
          throw Error(
            "O e-mail de autenticação não pode ser alterado neste formulário.",
          );
      }
      if (kind === "measurements" && body.operation === "save" && !original)
        throw Error("Abra o novo boletim em Medições e atualize a página.");
      if (body.operation === "save") next = saveRecord(state, kind, row, user);
      else {
        if (!original) throw Error("Registro não encontrado.");
        const visible = accessibleState(state, user)[kind].some(
          (r) => r.id === original.id,
        );
        if (!visible) throw Error("Registro fora do seu acesso.");
        if (body.operation === "delete")
          next = deleteRecord(state, kind, original, user);
        else if (body.operation === "duplicate")
          next = duplicateRecord(state, kind, original, user);
        else throw Error("Operação inválida.");
      }
    }
    if (state.documents?.length && body.operation !== "documents") {
      for (const d of state.documents) {
        if (!next.works.some((w) => w.id === d.workId))
          throw Error("Preserve a obra com documentos anexados.");
        if (
          d.ref &&
          ["measurements", "entries", "invoices", "purchases"].includes(
            String(d.kind),
          ) &&
          !next[d.kind as Kind].some(
            (r) => r.id === d.ref && r.workId === d.workId,
          )
        )
          throw Error("Registro vinculado a documento. Preserve o vínculo.");
      }
    }
    if (JSON.stringify(next).length > 4_000_000) {
      if (uploaded) await (await storage(ctx)).remove([uploaded]);
      throw Error(
        "Ambiente acima do limite transacional de 4 MB. Exporte/arquive anexos antes de adicionar novos.",
      );
    }
    next.users = next.users.map(({ password: _, ...u }) => u as Row);
    const { data, error } = await db.rpc("rocha_commit", {
      expected_revision: revision,
      next_data: next,
      actor_id: auth.id,
      action_name:
        body.operation === "bulletin"
          ? "bulletin:measurements"
          : body.operation + ":" + (body.kind || "backup"),
    });
    if (error && uploaded && error.message.includes("revision_conflict"))
      await (await storage(ctx)).remove([uploaded]);
    if (error)
      throw Error(
        error.message.includes("revision_conflict")
          ? "Os dados mudaram. Atualize antes de salvar."
          : "Não foi possível gravar no banco.",
      );
    let currentRevision = Number(data);
    if (remove) {
      const deleted = await (await storage(ctx)).remove([remove]);
      if (!deleted.error) {
        next.documents = next.documents?.filter((d) => d.path !== remove);
        const done = await db.rpc("rocha_commit", {
          expected_revision: currentRevision,
          next_data: next,
          actor_id: auth.id,
          action_name: "documents:removed",
        });
        if (!done.error) currentRevision = Number(done.data);
        else
          throw Error(
            "Arquivo removido. Atualize a página e conclua a limpeza.",
          );
      }
    }
    return Response.json(
      {
        state: accessibleState(
          next,
          next.users.find((u) => u.id === user.id) || user,
        ),
        revision: currentRevision,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    const message = (e as Error).message;
    return Response.json(
      { error: message },
      {
        status: message.startsWith("AUTH:")
          ? 401
          : message.includes("Os dados mudaram")
            ? 409
            : 400,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
};
