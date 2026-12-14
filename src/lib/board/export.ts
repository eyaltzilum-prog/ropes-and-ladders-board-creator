import { resolveDesign, serializeDesign, type DesignInput } from "./designs.ts";
import { pixelSize } from "./geometry.ts";
import { buildPdf } from "./pdf.ts";
import { ensureFonts, loadThemeImage, paintBoard, type PaintPlacement } from "./paint.ts";
import { downloadBlob, photoBin } from "./storage.ts";
import { sessionFromState, useBoard } from "./store.ts";
import type { PhotoAsset, Project } from "./types.ts";

function safeName(value: string): string {
  const cleaned = value.replace(/[^\w\u0590-\u05FF\- ]+/g, "").trim().slice(0, 40);
  return cleaned || "board";
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function loadPhoto(photo: PhotoAsset): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = photo.url;
  await img.decode();
  return img;
}

export async function exportBoard(kind: "jpg" | "png" | "pdf"): Promise<void> {
  const state = useBoard.getState();
  state.setExporting(true);
  try {
    await ensureFonts();
    const design = resolveDesign(state.project.designId, state.customDesigns);
    const background = await loadThemeImage(design.background);
    const { width, height } = pixelSize(state.project.dpi);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not prepare the print canvas.");
    ctx.fillStyle = "#fffaf3";
    ctx.fillRect(0, 0, width, height);
    const placements: PaintPlacement[] = [];
    for (const placement of state.project.placements) {
      const photo = state.photos.find((item) => item.id === placement.photoId);
      if (!photo) continue;
      placements.push({
        square: placement.square,
        image: await loadPhoto(photo),
        photoWidth: photo.width,
        photoHeight: photo.height,
        framing: placement.framing,
      });
    }
    paintBoard(ctx, {
      width,
      height,
      design,
      background,
      mode: "export",
      placements,
      texts: state.project.texts,
    });
    const base = `${safeName(state.project.name)}-${design.id}-${state.project.dpi}dpi`;
    if (kind === "png") {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Could not build the PNG.");
      downloadBlob(blob, `${base}.png`);
      state.setMessage(`PNG saved at ${width} × ${height} px.`);
      return;
    }
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!jpeg) throw new Error("Could not build the JPG.");
    if (kind === "jpg") {
      downloadBlob(jpeg, `${base}.jpg`);
      state.setMessage(`JPG saved at ${width} × ${height} px.`);
      return;
    }
    const pdf = buildPdf(new Uint8Array(await jpeg.arrayBuffer()), 400, 300, width, height);
    downloadBlob(new Blob([Uint8Array.from(pdf)], { type: "application/pdf" }), `${base}.pdf`);
    state.setMessage(`PDF saved on a 400 × 300 mm page, from a ${width} × ${height} px render.`);
  } catch (error) {
    state.setMessage(error instanceof Error ? error.message : "Export failed.");
  } finally {
    useBoard.getState().setExporting(false);
  }
}

export async function downloadProject(): Promise<void> {
  const session = sessionFromState();
  const photos = [];
  for (const meta of session.photos) {
    const blob = photoBin.get(meta.id);
    if (!blob) continue;
    photos.push({ ...meta, dataUrl: await blobToDataUrl(blob) });
  }
  const file = {
    format: "ropes-and-ladders-project-v1" as const,
    project: session.project,
    photos,
    designs: session.designs,
  };
  downloadBlob(new Blob([JSON.stringify(file)], { type: "application/json" }), `${safeName(session.project.name)}.json`);
  useBoard.getState().setMessage("Backup downloaded. Open it on another computer with Restore.");
}

export function downloadDesignTemplate(): void {
  const state = useBoard.getState();
  const design = resolveDesign(state.project.designId, state.customDesigns);
  const pack = serializeDesign(design);
  pack.id = "playground";
  pack.name = "Playground";
  pack.world = "Your next world";
  pack.blurb = "Duplicate a starter, then change colours, routes, and artwork.";
  downloadBlob(new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" }), "playground-design.json");
}

function isDesignInput(value: unknown): value is DesignInput {
  return !!value && typeof value === "object" && (value as DesignInput).format === "ropes-and-ladders-design-v1";
}

function isProject(value: unknown): value is Project {
  if (!value || typeof value !== "object") return false;
  const project = value as Project;
  return typeof project.designId === "string" && Array.isArray(project.placements) && Array.isArray(project.texts);
}

export async function openJsonFile(file: File): Promise<void> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    useBoard.getState().setMessage("That file isn’t JSON.");
    return;
  }
  if (!data || typeof data !== "object") {
    useBoard.getState().setMessage("That file isn’t a board or a design.");
    return;
  }
  const record = data as { format?: string; project?: unknown; photos?: unknown; designs?: unknown };
  if (record.format === "ropes-and-ladders-design-v1" && isDesignInput(data)) {
    useBoard.getState().importDesign(data);
    return;
  }
  if (record.format !== "ropes-and-ladders-project-v1" || !isProject(record.project) || !Array.isArray(record.photos)) {
    useBoard.getState().setMessage("Unrecognised file. Use a board backup or a design JSON.");
    return;
  }
  const photos: PhotoAsset[] = [];
  for (const item of (record.photos as { id: string; name?: string; width?: number; height?: number; addedAt?: number; type?: string; dataUrl?: string }[]).slice(0, 35)) {
    if (!item?.dataUrl || !item.id) continue;
    try {
      const blob = await (await fetch(item.dataUrl)).blob();
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.src = url;
      await img.decode();
      photoBin.set(item.id, blob);
      photos.push({
        id: item.id,
        name: item.name || "child",
        width: img.naturalWidth || item.width || 1,
        height: img.naturalHeight || item.height || 1,
        addedAt: item.addedAt || photos.length,
        type: item.type || blob.type || "image/jpeg",
        url,
      });
    } catch {
      /* skip a broken photo */
    }
  }
  const designs = Array.isArray(record.designs) ? record.designs.filter(isDesignInput) : [];
  useBoard.getState().applySession(
    {
      project: record.project,
      photos: photos.map(({ url: _url, ...meta }) => meta),
      designs,
    },
    photos,
  );
  useBoard.getState().setMessage(`Restored ${photos.length} photos.`);
}
