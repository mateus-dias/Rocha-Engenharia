import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { authenticate } from "./server";
import { accessibleState } from "../domain/access";
import {
  allowedDocs,
  similar,
  expiry,
  links,
  type LinkType,
} from "../domain/documents";
import { can } from "../domain/rules";
import { sum, type Row } from "../domain/models";
type Context = Awaited<ReturnType<typeof authenticate>>;
const bucket = "rocha-documentos-v1";
export async function storage({ db }: Context, create = false) {
  let result = await db.storage.getBucket(bucket);
  if (!result.data && create) {
    await db.storage.createBucket(bucket, {
      public: false,
      fileSizeLimit: 2900000,
      allowedMimeTypes: ["application/pdf", "image/jpeg"],
    });
    result = await db.storage.getBucket(bucket);
  }
  if (!result.data || result.data.public !== false)
    throw Error(
      "Armazenamento privado indisponível. Confira as permissões do Storage.",
    );
  return db.storage.from(bucket);
}
export function access(ctx: Context, id: string) {
  const w = accessibleState(ctx.state, ctx.user).works.find((w) => w.id === id);
  if (!w || !allowedDocs(ctx.user))
    throw Error("Sem acesso aos documentos desta obra.");
  return w;
}
export function decode(raw: string) {
  if (typeof raw !== "string" || raw.length > 3900000)
    throw Error("Arquivo inválido ou acima de 2,9 MB.");
  const bytes = Buffer.from(raw, "base64");
  const mime =
    bytes.subarray(0, 5).toString() === "%PDF-"
      ? "application/pdf"
      : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        ? "image/jpeg"
        : "";
  if (!mime || bytes.length > 2900000)
    throw Error("Selecione PDF ou foto de até 2,9 MB.");
  return {
    bytes,
    mime,
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
}
const meta = z.object({
  name: z.string().trim().min(1).max(200),
  number: z.string().trim().max(60),
  cnpj: z.string().max(20),
  date: z.iso.date(),
  products: z.string().max(3000),
  amount: z.number().int().nonnegative(),
  kind: z.string(),
  ref: z.string().max(160),
});
export async function changeDocs(ctx: Context, b: Record<string, unknown>) {
  const today = () =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
      new Date(),
    );
  const w = access(ctx, String(b.workId)),
    next = structuredClone(ctx.state),
    docs = (next.documents ??= []),
    work = next.works.find((x) => x.id === w.id)!;
  let action = "",
    uploaded = "",
    remove = "";
  if (b.task === "save") {
    const v = meta.parse(b.data);
    if (
      v.kind &&
      (!Object.hasOwn(links, v.kind) ||
        !next[v.kind as LinkType].some(
          (x) => x.workId === w.id && x.id === v.ref,
        ))
    )
      throw Error("Selecione um registro da mesma obra.");
    if (!v.kind) v.ref = "";
    const { bytes, mime, hash } = decode(String(b.raw));
    const id = randomUUID(),
      path = w.id + "/" + id + (mime === "image/jpeg" ? ".jpg" : ".pdf");
    const d: Row = {
      ...v,
      id,
      workId: w.id,
      path,
      hash,
      mime,
      size: bytes.length,
      author: ctx.user.id,
    };
    if (docs.some((x) => x.workId === w.id && x.hash === hash))
      throw Error("Este arquivo já foi salvo nesta obra.");
    if (docs.some((x) => similar(d, x)) && b.acceptDuplicate !== true)
      throw Error("Possível duplicidade. Confira os dados antes de salvar.");
    if (sum(docs, "size") + bytes.length > 1000000000)
      throw Error(
        "Cota de documentos esgotada. Revise os prazos ou amplie a cota.",
      );
    const store = await storage(ctx, true);
    const { error } = await store.upload(path, bytes, {
      contentType: mime,
      upsert: false,
      cacheControl: "0",
    });
    if (error)
      throw Error(
        "Falha ao enviar. Confira a cota de armazenamento e tente novamente.",
      );
    uploaded = path;
    docs.unshift(d);
    action = "Documento anexado: " + v.name + " " + v.number;
  } else {
    if (!can(ctx.user, "works.edit"))
      throw Error("Sem permissão para gerenciar o prazo.");
    if (b.task === "policy") {
      work.docMonths = z.number().int().min(-1).max(600).parse(b.months);
      action =
        "Prazo dos documentos: " +
        (work.docMonths === -1
          ? "permanente"
          : work.docMonths + " meses após conclusão");
    } else if (b.task === "remove" && b.confirm === true) {
      const d = docs.find((x) => x.workId === w.id && x.id === b.id);
      if (!d || (!d.removing && (!expiry(w) || expiry(w) > today())))
        throw Error("O prazo ainda não encerrou.");
      d.removing = true;
      remove = String(d.path);
      action = "Exclusão confirmada: " + d.name + " " + d.number;
    } else throw Error("Ação inválida.");
  }
  next.history.push({
    id: randomUUID(),
    workId: w.id,
    name: action,
    date: today(),
    author: ctx.user.name,
  });
  return { next, uploaded, remove };
}
