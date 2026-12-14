import { useRef } from "react";
import { useBoard } from "@/lib/board/store";

export function Tray() {
  const inputRef = useRef<HTMLInputElement>(null);
  const photos = useBoard((s) => s.photos);
  const placements = useBoard((s) => s.project.placements);
  const placed = new Set(placements.map((item) => item.photoId));
  return (
    <section id="photo-tray" className="sticky bottom-0 border-t border-line bg-paper-2">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-3">
        <button
          type="button"
          className="min-h-11 shrink-0 rounded-xl bg-coral px-4 font-extrabold text-coral-ink"
          onClick={() => inputRef.current?.click()}
        >
          Add children
        </button>
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            if (files.length) void useBoard.getState().addPhotos(files);
          }}
        />
        <p className="hidden text-sm text-ink-soft sm:block">
          {photos.length}/35 · drag onto a free square, or select a square and choose a photo
        </p>
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {photos.length === 0 && (
            <p className="py-2 text-sm text-ink-soft">Upload 10–35 class photos. They stay on this device.</p>
          )}
          {photos.map((photo) => {
            const onBoard = placed.has(photo.id);
            return (
              <button
                key={photo.id}
                type="button"
                className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line bg-paper"
                style={{ outline: onBoard ? "2px solid var(--color-sea)" : undefined, touchAction: "none" }}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  const square = placements.find((item) => item.photoId === photo.id)?.square ?? null;
                  useBoard.getState().startDrag(photo.id, square, event.clientX, event.clientY);
                }}
              >
                <img src={photo.url} alt={photo.name} draggable={false} className="h-full w-full object-cover" />
                {onBoard && <span className="absolute bottom-0 left-0 right-0 bg-sea text-center text-[10px] font-bold text-paper">On board</span>}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
