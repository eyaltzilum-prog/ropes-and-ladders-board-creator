import { useEffect, useRef, useState } from "react";
import { BUILTINS, resolveDesign } from "@/lib/board/designs";
import { pixelSize } from "@/lib/board/geometry";
import { isSoft } from "@/lib/board/framing";
import { downloadDesignTemplate, downloadProject, exportBoard, openJsonFile } from "@/lib/board/export";
import { loadSession, photoBin, saveSession } from "@/lib/board/storage";
import { sessionFromState, useBoard } from "@/lib/board/store";
import type { Dpi, PhotoAsset } from "@/lib/board/types";
import { BoardView } from "./BoardView";
import { Inspector } from "./Inspector";
import { Tray } from "./Tray";

export function EditorApp() {
  const project = useBoard((s) => s.project);
  const photos = useBoard((s) => s.photos);
  const customDesigns = useBoard((s) => s.customDesigns);
  const hydrated = useBoard((s) => s.hydrated);
  const message = useBoard((s) => s.message);
  const tool = useBoard((s) => s.tool);
  const drag = useBoard((s) => s.drag);
  const exporting = useBoard((s) => s.exporting);
  const past = useBoard((s) => s.past.length);
  const future = useBoard((s) => s.future.length);
  const design = resolveDesign(project.designId, customDesigns);
  const worlds = [...BUILTINS, ...customDesigns];
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const dragging = drag !== null;
  const cropping = useBoard((s) => s.crop !== null);
  const softCount = project.placements.filter((placement) => {
    const photo = photos.find((item) => item.id === placement.photoId);
    return photo ? isSoft(photo, placement.framing, project.dpi) : false;
  }).length;

  useEffect(() => {
    let cancel = false;
    void loadSession()
      .then(async (session) => {
        if (cancel || !session) return;
        const restored: PhotoAsset[] = [];
        for (const meta of session.photos) {
          const blob = photoBin.get(meta.id);
          if (!blob) continue;
          const url = URL.createObjectURL(blob);
          try {
            const img = new Image();
            img.src = url;
            await img.decode();
            restored.push({ ...meta, url, width: img.naturalWidth || meta.width, height: img.naturalHeight || meta.height });
          } catch {
            URL.revokeObjectURL(url);
          }
        }
        if (!cancel) useBoard.getState().applySession(session, restored);
      })
      .catch(() => useBoard.getState().setMessage("Couldn’t reopen the saved board."))
      .finally(() => {
        if (!cancel) useBoard.getState().setHydrated(true);
      });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void saveSession(sessionFromState()).catch(() => {
        useBoard.getState().setMessage("Couldn’t save on this device. Download a backup.");
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [hydrated, project, photos, customDesigns]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) useBoard.getState().redo();
        else useBoard.getState().undo();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        useBoard.getState().redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!dragging && !cropping) return;
    const move = (event: PointerEvent) => {
      const store = useBoard.getState();
      if (store.drag) store.dragMove(event.clientX, event.clientY);
      if (store.crop) store.cropMove(event.clientX, event.clientY);
    };
    const up = () => {
      const store = useBoard.getState();
      if (store.drag) store.dragEnd();
      if (store.crop) store.cropEnd();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, cropping]);

  const pixels = pixelSize(project.dpi);
  const ghost = drag?.moved ? photos.find((photo) => photo.id === drag.photoId) : undefined;

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-line bg-paper-2">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 pt-3">
          <div className="mr-2 shrink-0">
            <p className="text-lg font-extrabold leading-none">Ropes & Ladders</p>
            <p className="text-xs font-bold text-ink-soft">Kindergarten print studio</p>
          </div>
          <input
            aria-label="Board name"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3"
            value={project.name}
            onFocus={() => useBoard.getState().beginGesture()}
            onBlur={() => useBoard.getState().endGesture()}
            onChange={(event) => useBoard.getState().setName(event.target.value)}
          />
        </div>
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-3 py-2">
          <button type="button" className="min-h-11 shrink-0 rounded-xl border border-line bg-paper px-3 font-bold" disabled={past === 0} onClick={() => useBoard.getState().undo()}>
            Undo
          </button>
          <button type="button" className="min-h-11 shrink-0 rounded-xl border border-line bg-paper px-3 font-bold" disabled={future === 0} onClick={() => useBoard.getState().redo()}>
            Redo
          </button>
          <button type="button" className="min-h-11 shrink-0 rounded-xl bg-coral px-3 font-extrabold text-coral-ink" onClick={() => useBoard.getState().autoDistribute("even")}>
            Auto distribute
          </button>
          <button type="button" className="min-h-11 shrink-0 rounded-xl border border-line bg-paper px-3 font-bold" onClick={() => useBoard.getState().autoDistribute("shuffle")}>
            Shuffle
          </button>
          {(["place", "crop", "text"] as const).map((item) => (
            <button
              key={item}
              type="button"
              className="min-h-11 shrink-0 rounded-xl border border-line px-3 font-bold"
              style={{ background: tool === item ? "var(--color-ink)" : "var(--color-paper)", color: tool === item ? "var(--color-paper)" : "var(--color-ink)" }}
              onClick={() => useBoard.getState().setTool(item)}
            >
              {item === "place" ? "Place" : item === "crop" ? "Crop" : "Text"}
            </button>
          ))}
          <button type="button" className="min-h-11 shrink-0 rounded-xl border border-line bg-paper px-3 font-bold" onClick={() => useBoard.getState().addText()}>
            Add text
          </button>
          <label className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-paper px-2 text-sm font-bold">
            DPI
            <select
              className="bg-transparent"
              value={project.dpi}
              onChange={(event) => useBoard.getState().setDpi(Number(event.target.value) as Dpi)}
            >
              <option value={150}>150</option>
              <option value={200}>200</option>
              <option value={300}>300</option>
            </select>
          </label>
          {(["jpg", "png", "pdf"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              disabled={exporting}
              className="min-h-11 shrink-0 rounded-xl bg-ink px-3 font-extrabold text-paper disabled:opacity-50"
              onClick={() => void exportBoard(kind)}
            >
              {kind.toUpperCase()}
            </button>
          ))}
        </div>
      </header>
      {message && (
        <div className="bg-ink text-paper" role="status">
          <div className="mx-auto flex max-w-7xl items-start justify-between gap-3 px-3 py-2 text-sm">
            <p>{message}</p>
            <button type="button" className="min-h-11 font-bold" onClick={() => useBoard.getState().setMessage(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      {softCount > 0 && (
        <p className="mx-auto max-w-7xl px-3 pt-3 text-sm font-bold text-coral">
          {softCount} photo{softCount === 1 ? "" : "s"} may look soft at {project.dpi} dpi ({pixels.width} × {pixels.height} px).
        </p>
      )}
      <div className="mx-auto grid max-w-7xl gap-3 p-3 lg:grid-cols-[16rem_minmax(0,1fr)_18rem]">
        <div className="order-2 flex gap-2 overflow-x-auto lg:order-1 lg:flex-col">
          {worlds.map((world) => (
            <button
              key={world.id}
              type="button"
              className="min-w-44 overflow-hidden rounded-2xl border border-line bg-paper-2 text-left lg:min-w-0"
              style={{ outline: world.id === design.id ? "2px solid var(--color-ink)" : undefined }}
              onClick={() => useBoard.getState().setDesign(world.id)}
            >
              {world.background && <img src={world.background} alt="" className="h-16 w-full object-cover" />}
              <span className="block px-3 py-2">
                <span className="block font-extrabold">{world.name}</span>
                <span className="block text-xs font-bold text-ink-soft">{world.world}</span>
                <span className="block text-xs text-ink-soft">{world.eligible.length} photo squares</span>
              </span>
            </button>
          ))}
          <p className="min-w-56 px-1 text-xs text-ink-soft lg:min-w-0">
            Hatched squares are crossed by a route, or are start and finish. {design.blurb}
          </p>
          <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => useBoard.getState().resetPlacements()}>
            Clear placements
          </button>
          {confirmReset ? (
            <button type="button" className="min-h-11 rounded-xl bg-coral px-3 text-sm font-extrabold text-coral-ink" onClick={() => { useBoard.getState().startOver(); setConfirmReset(false); }}>
              Confirm start over
            </button>
          ) : (
            <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => setConfirmReset(true)}>
              Start over
            </button>
          )}
          <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => void downloadProject()}>
            Backup
          </button>
          <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => fileRef.current?.click()}>
            Restore / import design
          </button>
          <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => downloadDesignTemplate()}>
            Design template
          </button>
          <input
            ref={fileRef}
            className="sr-only"
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void openJsonFile(file);
            }}
          />
        </div>
        <div className="order-1 lg:order-2">
          <BoardView />
        </div>
        <div className="order-3">
          <Inspector />
        </div>
      </div>
      <Tray />
      {ghost && drag && (
        <img
          src={ghost.url}
          alt=""
          className="pointer-events-none fixed z-50 h-16 w-16 rounded-xl object-cover shadow-lg"
          style={{ left: drag.x + 12, top: drag.y + 12 }}
        />
      )}
    </div>
  );
}
