import { useState } from "react";
import { type ReportImage } from "../exports/model";
export function photosFrom(value: unknown): ReportImage[] {
  try {
    const list = JSON.parse(String(value || "[]"));
    return Array.isArray(list)
      ? list.filter(
          (p) =>
            typeof p.data === "string" &&
            /^data:image\/(jpeg|png);base64,/.test(p.data) &&
            p.width > 0 &&
            p.height > 0,
        )
      : [];
  } catch {
    return [];
  }
}
export default function Photos({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (v: string) => void;
}) {
  const photos = photosFrom(value),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function add(file: File) {
    if (photos.length >= 8) throw Error("Limite de oito fotos por diário.");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type))
      throw Error("Use uma foto JPG, PNG ou WebP.");
    if (file.size > 12 * 1024 * 1024) throw Error("A foto deve ter até 12 MB.");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(Error("Não foi possível abrir a imagem."));
        image.src = url;
      });
      const scale = Math.min(
          1,
          1200 / Math.max(image.naturalWidth, image.naturalHeight),
        ),
        canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas
        .getContext("2d")!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.76);
      onChange(
        JSON.stringify([
          ...photos,
          {
            data,
            caption: file.name,
            width: canvas.width,
            height: canvas.height,
          },
        ]),
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return (
    <section className="photo-editor">
      <h3>Registro fotográfico</h3>
      <label>
        Adicionar foto
        <input
          aria-label="Foto do diário"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          disabled={busy || photos.length >= 8}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            setError("");
            try {
              await add(file);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
              e.target.value = "";
            }
          }}
        />
        <small>
          Até 8 fotos por diário. As fotos são reduzidas localmente para
          facilitar o armazenamento e a exportação.
        </small>
      </label>
      {error && <p className="error">{error}</p>}
      <div className="photo-grid">
        {photos.map((photo, i) => (
          <div key={i}>
            <img src={photo.data} alt={photo.caption || "Foto da obra"} />
            <label>
              Legenda
              <input
                value={photo.caption}
                onChange={(e) =>
                  onChange(
                    JSON.stringify(
                      photos.map((p, j) =>
                        j === i ? { ...p, caption: e.target.value } : p,
                      ),
                    ),
                  )
                }
              />
            </label>
            <button
              type="button"
              onClick={() =>
                onChange(JSON.stringify(photos.filter((_, j) => i !== j)))
              }
            >
              Remover foto
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
