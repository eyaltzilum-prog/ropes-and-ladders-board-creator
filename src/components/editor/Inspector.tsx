import { pixelSize } from "@/lib/board/geometry";
import { isSoft } from "@/lib/board/framing";
import { resolveDesign } from "@/lib/board/designs";
import { DEFAULT_FRAMING } from "@/lib/board/types";
import { useBoard } from "@/lib/board/store";

export function Inspector() {
  const project = useBoard((s) => s.project);
  const photos = useBoard((s) => s.photos);
  const customDesigns = useBoard((s) => s.customDesigns);
  const selection = useBoard((s) => s.selection);
  const design = resolveDesign(project.designId, customDesigns);
  const placement = selection?.kind === "square" ? project.placements.find((item) => item.square === selection.square) : undefined;
  const photo = placement ? photos.find((item) => item.id === placement.photoId) : undefined;
  const text = selection?.kind === "text" ? project.texts.find((item) => item.id === selection.id) : undefined;
  const open = selection?.kind === "square" ? design.eligible.includes(selection.square) : false;
  const soft = photo && placement ? isSoft(photo, placement.framing, project.dpi) : false;
  const pixels = pixelSize(project.dpi);
  const unplaced = photos.filter((item) => !project.placements.some((place) => place.photoId === item.id));

  return (
    <aside className="flex flex-col gap-4 rounded-2xl border border-line bg-paper-2 p-3">
      {selection?.kind === "square" && !open && (
        <p className="text-sm text-ink">
          Square {selection.square} is reserved. A rope, snake, ladder, or the start/finish mark uses it, so a photo would hide the child or the route.
        </p>
      )}
      {selection?.kind === "square" && open && !photo && (
        <div>
          <h2 className="font-extrabold">Square {selection.square}</h2>
          <p className="mt-1 text-sm text-ink-soft">Choose a child. Helpful on a tablet when dragging is awkward.</p>
          <div className="mt-2 flex max-h-52 flex-col gap-2 overflow-auto">
            {photos.map((item) => (
              <button
                key={item.id}
                type="button"
                className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-paper px-2 text-left"
                onClick={() => useBoard.getState().assignPhoto(item.id, selection.square)}
              >
                <img src={item.url} alt="" className="h-9 w-9 rounded-lg object-cover" />
                <span className="truncate text-sm font-bold">{item.name}</span>
              </button>
            ))}
            {photos.length === 0 && <p className="text-sm text-ink-soft">Add photos in the tray first.</p>}
          </div>
        </div>
      )}
      {photo && placement && selection?.kind === "square" && (
        <div className="flex flex-col gap-3">
          <h2 className="font-extrabold">Square {selection.square}</h2>
          <p className="text-sm text-ink-soft">Crop stays with this child when you move or swap them.</p>
          {soft && (
            <p className="rounded-xl bg-coral px-3 py-2 text-sm font-bold text-coral-ink">
              This photo is smaller than its print size at {project.dpi} dpi. It may look soft. Use a larger file, zoom out, or export at a lower dpi.
            </p>
          )}
          <label className="text-sm font-bold">
            Zoom
            <input
              className="mt-1 w-full"
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={placement.framing.scale}
              onPointerDown={() => useBoard.getState().beginGesture()}
              onPointerUp={() => useBoard.getState().endGesture()}
              onChange={(event) =>
                useBoard.getState().setFraming(photo.id, { ...placement.framing, scale: Number(event.target.value) })
              }
            />
          </label>
          <label className="text-sm font-bold">
            Rotate
            <input
              className="mt-1 w-full"
              type="range"
              min={-180}
              max={180}
              step={1}
              value={placement.framing.rotation}
              onPointerDown={() => useBoard.getState().beginGesture()}
              onPointerUp={() => useBoard.getState().endGesture()}
              onChange={(event) =>
                useBoard.getState().setFraming(photo.id, { ...placement.framing, rotation: Number(event.target.value) })
              }
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => {
              const store = useBoard.getState();
              store.beginGesture();
              store.setFraming(photo.id, { ...DEFAULT_FRAMING });
              store.endGesture();
            }}>
              Reset crop
            </button>
            <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => useBoard.getState().toggleLock(photo.id)}>
              {placement.locked ? "Unlock" : "Lock"}
            </button>
            <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => useBoard.getState().unplace(photo.id)}>
              Return to tray
            </button>
            <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => useBoard.getState().removePhoto(photo.id)}>
              Delete photo
            </button>
          </div>
          <p className="text-sm text-ink-soft">Switch to Crop and drag the face inside the square. Switch to Place to move the child.</p>
          {unplaced.length > 0 && (
            <div>
              <p className="text-sm font-bold">Replace with</p>
              <div className="mt-2 flex gap-2 overflow-x-auto">
                {unplaced.map((item) => (
                  <button key={item.id} type="button" className="h-12 w-12 shrink-0 overflow-hidden rounded-lg" onClick={() => useBoard.getState().assignPhoto(item.id, selection.square)}>
                    <img src={item.url} alt={item.name} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {text && (
        <div className="flex flex-col gap-3">
          <h2 className="font-extrabold">Text</h2>
          <textarea
            dir="auto"
            className="min-h-20 rounded-xl border border-line bg-paper p-2"
            value={text.text}
            onFocus={() => useBoard.getState().beginGesture()}
            onBlur={() => useBoard.getState().endGesture()}
            onChange={(event) => useBoard.getState().updateText(text.id, { text: event.target.value })}
          />
          <label className="text-sm font-bold">
            Font
            <select
              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-paper px-2"
              value={text.fontFamily}
              onChange={(event) => useBoard.getState().updateText(text.id, { fontFamily: event.target.value as typeof text.fontFamily })}
            >
              <option value="Noto Sans Hebrew">Hebrew + numbers</option>
              <option value="Nunito">Nunito</option>
            </select>
          </label>
          <label className="text-sm font-bold">
            Size
            <input className="mt-1 w-full" type="range" min={3} max={16} step={0.2} value={text.fontSize} onPointerDown={() => useBoard.getState().beginGesture()} onPointerUp={() => useBoard.getState().endGesture()} onChange={(event) => useBoard.getState().updateText(text.id, { fontSize: Number(event.target.value) })} />
          </label>
          <label className="text-sm font-bold">
            Width
            <input className="mt-1 w-full" type="range" min={16} max={220} step={1} value={text.width} onPointerDown={() => useBoard.getState().beginGesture()} onPointerUp={() => useBoard.getState().endGesture()} onChange={(event) => useBoard.getState().updateText(text.id, { width: Number(event.target.value) })} />
          </label>
          <label className="text-sm font-bold">
            Rotation
            <input className="mt-1 w-full" type="range" min={-180} max={180} step={1} value={text.rotation} onPointerDown={() => useBoard.getState().beginGesture()} onPointerUp={() => useBoard.getState().endGesture()} onChange={(event) => useBoard.getState().updateText(text.id, { rotation: Number(event.target.value) })} />
          </label>
          <div className="flex flex-wrap gap-2">
            {(["left", "center", "right"] as const).map((align) => (
              <button key={align} type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" style={{ outline: text.align === align ? "2px solid var(--color-ink)" : undefined }} onClick={() => useBoard.getState().updateText(text.id, { align })}>
                {align}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-bold">
              Colour
              <input type="color" className="mt-1 block h-11 w-14" value={text.color} onChange={(event) => useBoard.getState().updateText(text.id, { color: event.target.value })} />
            </label>
            <label className="text-sm font-bold">
              Outline
              <input type="color" className="mt-1 block h-11 w-14" value={text.outlineColor} onChange={(event) => useBoard.getState().updateText(text.id, { outlineColor: event.target.value })} />
            </label>
            <label className="text-sm font-bold">
              Outline size
              <input className="mt-1 block w-28" type="range" min={0} max={1.5} step={0.05} value={text.outlineWidth} onChange={(event) => useBoard.getState().updateText(text.id, { outlineWidth: Number(event.target.value) })} />
            </label>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={text.shadow} onChange={(event) => useBoard.getState().updateText(text.id, { shadow: event.target.checked })} />
            Shadow
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={text.plate} onChange={(event) => useBoard.getState().updateText(text.id, { plate: event.target.checked })} />
            Plate behind text
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={text.bold} onChange={(event) => useBoard.getState().updateText(text.id, { bold: event.target.checked })} />
            Bold
          </label>
          <button type="button" className="min-h-11 rounded-xl border border-line bg-paper px-3 text-sm font-bold" onClick={() => useBoard.getState().deleteText(text.id)}>
            Delete text
          </button>
        </div>
      )}
      {!selection && <p className="text-sm text-ink-soft">Select a square or a text label. Hatched squares cannot hold photos.</p>}
      <div className="border-t border-line pt-3 text-sm text-ink-soft">
        <p>
          {design.eligible.length} photo-safe squares · {design.blocked.length} reserved
        </p>
        <p className="mt-1">
          Print {project.dpi} dpi · {pixels.width} × {pixels.height} px · PDF 400 × 300 mm
        </p>
        <p className="mt-1">Arrow chips show where a rope, snake, or ladder sends the player. Crop is kept per child.</p>
      </div>
    </aside>
  );
}
