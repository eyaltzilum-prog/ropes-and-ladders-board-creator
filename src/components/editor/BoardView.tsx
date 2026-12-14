import { useEffect, useRef, useState } from "react";
import { CELLS, GROUT_MM, tileOf } from "@/lib/board/geometry";
import { isSoft, photoLayout } from "@/lib/board/framing";
import { loadThemeImage, paintBoard, themeImageCache } from "@/lib/board/paint";
import { resolveDesign } from "@/lib/board/designs";
import { useBoard } from "@/lib/board/store";
import { dominantRtl, wrapText } from "@/lib/board/textwrap";
import type { TextObject } from "@/lib/board/types";

function fontCss(text: TextObject, fontPx: number): string {
  const family = text.fontFamily === "Nunito" ? "Nunito, sans-serif" : '"Noto Sans Hebrew", Nunito, sans-serif';
  return `${text.bold ? 800 : 700} ${fontPx}px ${family}`;
}

export function BoardView() {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [artTick, setArtTick] = useState(0);
  const project = useBoard((s) => s.project);
  const photos = useBoard((s) => s.photos);
  const customDesigns = useBoard((s) => s.customDesigns);
  const selection = useBoard((s) => s.selection);
  const tool = useBoard((s) => s.tool);
  const drag = useBoard((s) => s.drag);
  const design = resolveDesign(project.designId, customDesigns);
  const eligible = new Set(design.eligible);

  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setBox({ w: rect.width, h: rect.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancel = false;
    if (!design.background) return;
    void loadThemeImage(design.background).then(() => {
      if (!cancel) setArtTick((n) => n + 1);
    });
    return () => {
      cancel = true;
    };
  }, [design.background]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || box.w < 2 || box.h < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(box.w * dpr);
    const height = Math.round(box.h * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    paintBoard(ctx, {
      width,
      height,
      design,
      background: design.background ? (themeImageCache.get(design.background) ?? null) : null,
      mode: "editor",
    });
  }, [box.w, box.h, design, artTick]);

  return (
    <div
      id="board-surface"
      ref={surfaceRef}
      className="relative w-full overflow-hidden rounded-2xl bg-ink shadow-lg"
      style={{ aspectRatio: "4 / 3", touchAction: "none", containerType: "size" }}
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      {CELLS.map((cell) => {
        const placement = project.placements.find((item) => item.square === cell.number);
        const photo = placement ? photos.find((item) => item.id === placement.photoId) : undefined;
        const selected = selection?.kind === "square" && selection.square === cell.number;
        const open = eligible.has(cell.number);
        const hover = drag?.hover === cell.number;
        const occupied = Boolean(placement);
        const soft = photo && placement ? isSoft(photo, placement.framing, project.dpi) : false;
        const cropping = selected && tool === "crop" && Boolean(photo);
        const tile = tileOf(cell);
        let shadow: string | undefined;
        if (hover) shadow = open ? (occupied ? "inset 0 0 0 3px var(--color-gold)" : "inset 0 0 0 3px var(--color-sea)") : "inset 0 0 0 3px var(--color-coral)";
        else if (selected) shadow = "inset 0 0 0 2px var(--color-ink)";
        const tileW = (tile.w / 400) * box.w;
        const tileH = (tile.h / 300) * box.h;
        const layout = photo && placement && tileW > 0 ? photoLayout({ w: tileW, h: tileH }, photo, placement.framing) : null;
        return (
          <div
            key={cell.number}
            className="absolute"
            style={{
              left: `${(cell.x / 400) * 100}%`,
              top: `${(cell.y / 300) * 100}%`,
              width: `${(cell.w / 400) * 100}%`,
              height: `${(cell.h / 300) * 100}%`,
              boxShadow: shadow,
              zIndex: cropping ? 20 : 1,
            }}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              const store = useBoard.getState();
              store.select({ kind: "square", square: cell.number });
              if (!placement) return;
              if (store.tool === "crop") {
                store.startCrop(placement.photoId, event.clientX, event.clientY);
                return;
              }
              store.startDrag(placement.photoId, cell.number, event.clientX, event.clientY);
            }}
          >
            {photo && placement && layout && (
              <div
                className="absolute"
                style={{
                  left: `${(GROUT_MM / cell.w) * 100}%`,
                  top: `${(GROUT_MM / cell.h) * 100}%`,
                  width: `${((cell.w - GROUT_MM * 2) / cell.w) * 100}%`,
                  height: `${((cell.h - GROUT_MM * 2) / cell.h) * 100}%`,
                  overflow: cropping ? "visible" : "hidden",
                }}
              >
                <img
                  src={photo.url}
                  alt={photo.name}
                  draggable={false}
                  className="absolute max-w-none"
                  style={{
                    width: layout.dw,
                    height: layout.dh,
                    left: layout.left,
                    top: layout.top,
                    transform: `rotate(${placement.framing.rotation}deg)`,
                    transformOrigin: "center center",
                  }}
                />
              </div>
            )}
            <span
              className="pointer-events-none absolute z-30 rounded bg-paper-2 font-extrabold leading-none text-ink"
              style={{ left: "4%", top: "4%", fontSize: "1.35cqh", padding: "0.15cqh 0.35cqh" }}
            >
              {cell.number}
            </span>
            {placement?.locked && (
              <span className="pointer-events-none absolute right-[6%] top-[6%] z-30 rounded bg-ink px-1 text-[0.9cqh] font-bold text-paper">
                Lock
              </span>
            )}
            {soft && (
              <span className="pointer-events-none absolute bottom-[8%] left-[6%] z-30 rounded bg-coral px-1 text-[0.9cqh] font-bold text-coral-ink">
                Soft
              </span>
            )}
          </div>
        );
      })}
      {box.w > 0 &&
        project.texts.map((text) => (
          <BoardText key={text.id} text={text} boardW={box.w} boardH={box.h} />
        ))}
    </div>
  );
}

function BoardText({ text, boardW, boardH }: { text: TextObject; boardW: number; boardH: number }) {
  const selected = useBoard((s) => s.selection?.kind === "text" && s.selection.id === text.id);
  const fontPx = (text.fontSize / 300) * boardH;
  const widthPx = (text.width / 400) * boardW;
  const lines = wrapText(text.text || " ", widthPx, (sample) => measure(fontCss(text, fontPx), sample));
  const blockH = lines.length * fontPx * 1.28;
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  return (
    <div
      className="absolute z-40"
      style={{
        left: `${((text.x - text.width / 2) / 400) * 100}%`,
        top: `${((text.y / 300) * boardH - blockH / 2) / boardH * 100}%`,
        width: `${(text.width / 400) * 100}%`,
        transform: `rotate(${text.rotation}deg)`,
        transformOrigin: "center center",
        outline: selected ? "2px solid var(--color-coral)" : undefined,
        background: text.plate ? "rgba(255,250,243,0.9)" : "transparent",
        borderRadius: "0.4rem",
        padding: "0.15rem 0.3rem",
        touchAction: "none",
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        event.preventDefault();
        const store = useBoard.getState();
        store.select({ kind: "text", id: text.id });
        store.setTool("text");
        store.beginGesture();
        drag.current = { x: text.x, y: text.y, px: event.clientX, py: event.clientY };
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        const surface = document.getElementById("board-surface")?.getBoundingClientRect();
        if (!current || !surface) return;
        useBoard.getState().moveText(
          text.id,
          current.x + ((event.clientX - current.px) / surface.width) * 400,
          current.y + ((event.clientY - current.py) / surface.height) * 300,
        );
      }}
      onPointerUp={() => {
        if (!drag.current) return;
        drag.current = null;
        useBoard.getState().endGesture();
      }}
    >
      <div
        dir="auto"
        lang={dominantRtl(text.text) ? "he" : "en"}
        className="pointer-events-none"
        style={{
          font: fontCss(text, fontPx),
          color: text.color,
          textAlign: text.align,
          lineHeight: 1.28,
          textShadow: text.shadow ? "0 1px 2px rgba(27,36,64,0.35)" : "none",
          WebkitTextStroke: text.outlineWidth > 0 ? `${(text.outlineWidth / 300) * boardH}px ${text.outlineColor}` : undefined,
        }}
      >
        {lines.map((line, index) => (
          <div key={index}>{line || " "}</div>
        ))}
      </div>
    </div>
  );
}

function measure(font: string, sample: string): number {
  const canvas = measureCanvas();
  const ctx = canvas.getContext("2d");
  if (!ctx) return sample.length * 10;
  ctx.font = font;
  return ctx.measureText(sample).width;
}

let sharedCanvas: HTMLCanvasElement | null = null;
function measureCanvas(): HTMLCanvasElement {
  if (!sharedCanvas) sharedCanvas = document.createElement("canvas");
  return sharedCanvas;
}
