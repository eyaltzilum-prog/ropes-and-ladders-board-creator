import { create } from "zustand";
import { BUILTINS, finalizeDesign, isBuiltinId, resolveDesign, type DesignInput } from "./designs.ts";
import { DEFAULT_FRAMING, clampFrame } from "./framing.ts";
import { cellAt } from "./geometry.ts";
import { planDistribution } from "./placement.ts";
import { photoBin, type PhotoMeta, type SessionFile } from "./storage.ts";
import type { BoardDesign, Dpi, Framing, PhotoAsset, Placement, Project, Selection, TextObject, Tool } from "./types.ts";

export type DragState = {
  photoId: string;
  fromSquare: number | null;
  startX: number;
  startY: number;
  x: number;
  y: number;
  hover: number | null;
  overTray: boolean;
  moved: boolean;
};

export type CropDrag = {
  photoId: string;
  x: number;
  y: number;
  start: Framing;
};

type Snapshot = {
  project: Project;
  photos: PhotoAsset[];
  customDesigns: BoardDesign[];
};

type State = {
  project: Project;
  photos: PhotoAsset[];
  customDesigns: BoardDesign[];
  past: Snapshot[];
  future: Snapshot[];
  gesture: Snapshot | null;
  selection: Selection;
  tool: Tool;
  message: string | null;
  drag: DragState | null;
  crop: CropDrag | null;
  hydrated: boolean;
  exporting: boolean;
};

function baseText(partial: Omit<TextObject, "fontFamily" | "color" | "align" | "bold" | "outlineColor" | "outlineWidth" | "shadow" | "rotation" | "plate"> & Partial<TextObject>): TextObject {
  return {
    fontFamily: "Noto Sans Hebrew",
    color: "#1b2440",
    align: "center",
    bold: true,
    outlineColor: "#fffaf3",
    outlineWidth: 0.35,
    shadow: false,
    rotation: 0,
    plate: true,
    ...partial,
  };
}

export function defaultTexts(design: BoardDesign): TextObject[] {
  return [
    baseText({ id: "title", text: design.title, x: 232, y: 11, width: 148, fontSize: 7.2, autoKey: "title" }),
    baseText({ id: "finish", text: "סיום", x: 46, y: 11, width: 40, fontSize: 4.6, autoKey: "finish" }),
    baseText({ id: "garden", text: "גן הילדים", x: 248, y: 289.2, width: 130, fontSize: 5.2, autoKey: "garden" }),
    baseText({ id: "start", text: "התחלה", x: 46, y: 289.2, width: 42, fontSize: 4.6, autoKey: "start" }),
  ];
}

export function createProject(designId = "space"): Project {
  const design = resolveDesign(designId, []);
  return {
    id: "local",
    name: "My class board",
    designId: design.id,
    dpi: 300,
    placements: [],
    texts: defaultTexts(design),
    shuffleSeed: 1,
  };
}

function snap(state: Pick<State, "project" | "photos" | "customDesigns">): Snapshot {
  return structuredClone({
    project: state.project,
    photos: state.photos,
    customDesigns: state.customDesigns,
  });
}

function designsOf(state: Pick<State, "customDesigns">): BoardDesign[] {
  return [...BUILTINS, ...state.customDesigns];
}

function keepLegal(project: Project, design: BoardDesign): { project: Project; dropped: number } {
  const eligible = new Set(design.eligible);
  const kept: Placement[] = [];
  let dropped = 0;
  for (const placement of project.placements) {
    if (eligible.has(placement.square) && !kept.some((item) => item.square === placement.square)) kept.push(placement);
    else dropped += 1;
  }
  const texts = project.texts.map((text) =>
    text.autoKey === "title" ? { ...text, text: design.title } : text,
  );
  return { project: { ...project, designId: design.id, placements: kept, texts }, dropped };
}

async function decodeFile(file: Blob): Promise<{ url: string; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("unreadable");
  }
  return { url, width: img.naturalWidth, height: img.naturalHeight };
}

export const useBoard = create<State & Actions>((set, get) => ({
  project: createProject(),
  photos: [],
  customDesigns: [],
  past: [],
  future: [],
  gesture: null,
  selection: null,
  tool: "place",
  message: null,
  drag: null,
  crop: null,
  hydrated: false,
  exporting: false,

  setHydrated: (value) => set({ hydrated: value }),
  setExporting: (value) => set({ exporting: value }),
  setMessage: (message) => set({ message }),
  setTool: (tool) => set({ tool }),
  select: (selection) => set({ selection }),

  beginGesture: () => {
    if (get().gesture) return;
    set({ gesture: snap(get()) });
  },
  endGesture: () => {
    const gesture = get().gesture;
    if (!gesture) return;
    const changed = JSON.stringify(gesture.project) !== JSON.stringify(get().project);
    set({
      gesture: null,
      past: changed ? [...get().past, gesture].slice(-40) : get().past,
      future: changed ? [] : get().future,
    });
  },

  undo: () => {
    const { past, future } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({
      project: prev.project,
      photos: prev.photos,
      customDesigns: prev.customDesigns,
      past: past.slice(0, -1),
      future: [snap(get()), ...future].slice(0, 40),
      selection: null,
      drag: null,
      crop: null,
      message: null,
    });
  },
  redo: () => {
    const { future, past } = get();
    if (!future.length) return;
    const next = future[0];
    set({
      project: next.project,
      photos: next.photos,
      customDesigns: next.customDesigns,
      future: future.slice(1),
      past: [...past, snap(get())].slice(-40),
      selection: null,
      drag: null,
      crop: null,
    });
  },

  setName: (name) => set({ project: { ...get().project, name } }),
  setDpi: (dpi) => {
    const before = snap(get());
    set({ project: { ...get().project, dpi }, past: [...get().past, before].slice(-40), future: [] });
  },

  setDesign: (designId) => {
    const design = resolveDesign(designId, get().customDesigns);
    const before = snap(get());
    const { project, dropped } = keepLegal(get().project, design);
    set({
      project,
      past: [...get().past, before].slice(-40),
      future: [],
      message: dropped
        ? `${dropped} photo${dropped === 1 ? "" : "s"} went back to the tray. Those squares are reserved on ${design.name}.`
        : null,
    });
  },

  addPhotos: async (files) => {
    const room = 35 - get().photos.length;
    if (room <= 0) {
      set({ message: "This board holds 35 children. Remove one before adding another." });
      return;
    }
    const batch = [...files].slice(0, room);
    const skipped = files.length - batch.length;
    const added: PhotoAsset[] = [];
    let failed = 0;
    for (const file of batch) {
      try {
        const decoded = await decodeFile(file);
        const meta: PhotoAsset = {
          id: crypto.randomUUID(),
          name: file.name || "child",
          width: decoded.width,
          height: decoded.height,
          addedAt: Date.now() + added.length,
          type: file.type || "image/jpeg",
          url: decoded.url,
        };
        photoBin.set(meta.id, file);
        added.push(meta);
      } catch {
        failed += 1;
      }
    }
    if (!added.length) {
      set({ message: "Couldn’t read those photos. Use JPG or PNG." });
      return;
    }
    const before = snap(get());
    const photos = [...get().photos, ...added].slice(0, 35);
    const notes = [
      skipped ? `Only 35 photos fit. ${skipped} not added.` : "",
      failed ? `${failed} file${failed === 1 ? "" : "s"} couldn’t be read.` : "",
    ].filter(Boolean);
    set({
      photos,
      past: [...get().past, before].slice(-40),
      future: [],
      message: notes.join(" ") || null,
    });
  },

  removePhoto: (photoId) => {
    const before = snap(get());
    set({
      photos: get().photos.filter((p) => p.id !== photoId),
      project: {
        ...get().project,
        placements: get().project.placements.filter((p) => p.photoId !== photoId),
      },
      past: [...get().past, before].slice(-40),
      future: [],
    });
  },

  autoDistribute: (mode) => {
    const state = get();
    const design = resolveDesign(state.project.designId, state.customDesigns);
    const seed = mode === "shuffle" ? state.project.shuffleSeed + 1 : null;
    const plan = planDistribution({
      eligible: design.eligible,
      photos: state.photos.map((p) => ({ id: p.id, addedAt: p.addedAt })),
      placements: state.project.placements,
      seed,
    });
    if (!plan.ok) {
      set({ message: plan.message });
      return;
    }
    const before = snap(state);
    const verb = plan.mode === "shuffle" ? "Shuffled" : "Placed";
    const lockedNote = plan.locked ? ` ${plan.locked} locked photo${plan.locked === 1 ? "" : "s"} stayed put.` : "";
    set({
      project: {
        ...state.project,
        placements: plan.placements,
        shuffleSeed: seed ?? state.project.shuffleSeed,
      },
      past: [...state.past, before].slice(-40),
      future: [],
      message: `${verb} ${plan.placed} ${plan.placed === 1 ? "child" : "children"}.${lockedNote} Crop stays with each child when you move them.`,
    });
  },

  assignPhoto: (photoId, square) => {
    const state = get();
    const design = resolveDesign(state.project.designId, state.customDesigns);
    if (!design.eligible.includes(square)) {
      set({ message: `Square ${square} is reserved so the route stays visible.` });
      return;
    }
    const mine = state.project.placements.find((p) => p.photoId === photoId);
    const other = state.project.placements.find((p) => p.square === square);
    if (mine?.locked && mine.square !== square) {
      set({ message: "That child is locked. Unlock them before moving." });
      return;
    }
    if (other?.locked && other.photoId !== photoId) {
      set({ message: `Square ${square} is locked. Unlock it before replacing that child.` });
      return;
    }
    if (mine && other && mine.photoId === other.photoId) {
      set({ selection: { kind: "square", square } });
      return;
    }
    const before = snap(state);
    let placements = state.project.placements.map((p) => ({ ...p, framing: { ...p.framing } }));
    let message: string | null = null;
    if (mine && other) {
      placements = placements.map((p) => {
        if (p.photoId === mine.photoId) return { ...p, square: other.square };
        if (p.photoId === other.photoId) return { ...p, square: mine.square };
        return p;
      });
      message = "Swapped. Each child’s crop stayed with them.";
    } else if (mine) {
      placements = placements.map((p) => (p.photoId === photoId ? { ...p, square } : p));
    } else if (other) {
      placements = placements.filter((p) => p.photoId !== other.photoId);
      placements.push({ photoId, square, locked: false, framing: { ...DEFAULT_FRAMING } });
      message = "Replaced the photo on this square. The other child is back in the tray.";
    } else {
      placements.push({ photoId, square, locked: false, framing: { ...DEFAULT_FRAMING } });
    }
    set({
      project: { ...state.project, placements },
      past: [...state.past, before].slice(-40),
      future: [],
      selection: { kind: "square", square },
      message,
      drag: null,
    });
  },

  unplace: (photoId) => {
    const placement = get().project.placements.find((p) => p.photoId === photoId);
    if (!placement) return;
    if (placement.locked) {
      set({ message: "That child is locked. Unlock them before returning them to the tray." });
      return;
    }
    const before = snap(get());
    set({
      project: {
        ...get().project,
        placements: get().project.placements.filter((p) => p.photoId !== photoId),
      },
      past: [...get().past, before].slice(-40),
      future: [],
      drag: null,
      message: "Back in the tray. Their crop is kept for next time.",
    });
  },

  setFraming: (photoId, framing) => {
    const next = clampFrame(framing);
    set({
      project: {
        ...get().project,
        placements: get().project.placements.map((p) => (p.photoId === photoId ? { ...p, framing: next } : p)),
      },
    });
  },

  toggleLock: (photoId) => {
    const before = snap(get());
    set({
      project: {
        ...get().project,
        placements: get().project.placements.map((p) => (p.photoId === photoId ? { ...p, locked: !p.locked } : p)),
      },
      past: [...get().past, before].slice(-40),
      future: [],
    });
  },

  addText: () => {
    const before = snap(get());
    const text = baseText({
      id: `text-${crypto.randomUUID()}`,
      text: "טקסט",
      x: 200,
      y: 150,
      width: 70,
      fontSize: 6,
    });
    set({
      project: { ...get().project, texts: [...get().project.texts, text] },
      past: [...get().past, before].slice(-40),
      future: [],
      selection: { kind: "text", id: text.id },
      tool: "text",
    });
  },

  updateText: (id, patch) => {
    set({
      project: {
        ...get().project,
        texts: get().project.texts.map((text) => {
          if (text.id !== id) return text;
          const next = { ...text, ...patch };
          if (patch.text != null && patch.text !== text.text) delete next.autoKey;
          return next;
        }),
      },
    });
  },

  deleteText: (id) => {
    const before = snap(get());
    const selection = get().selection;
    const still = selection?.kind === "text" && selection.id === id ? null : selection;
    set({
      project: { ...get().project, texts: get().project.texts.filter((text) => text.id !== id) },
      past: [...get().past, before].slice(-40),
      future: [],
      selection: still,
    });
  },

  moveText: (id, x, y) => {
    set({
      project: {
        ...get().project,
        texts: get().project.texts.map((text) =>
          text.id === id ? { ...text, x: Math.min(390, Math.max(10, x)), y: Math.min(292, Math.max(8, y)) } : text,
        ),
      },
    });
  },

  resetPlacements: () => {
    const design = resolveDesign(get().project.designId, get().customDesigns);
    const before = snap(get());
    set({
      project: { ...get().project, placements: [], texts: defaultTexts(design) },
      past: [...get().past, before].slice(-40),
      future: [],
      selection: null,
      message: "Board cleared. Photos are still in the tray.",
    });
  },

  startOver: () => {
    set({
      project: createProject(get().project.designId),
      photos: [],
      past: [],
      future: [],
      selection: null,
      drag: null,
      message: "Started a new board.",
    });
  },

  importDesign: (input) => {
    if (isBuiltinId(input.id)) {
      set({ message: "That id belongs to a built-in world. Give the file a new id, such as playground." });
      return;
    }
    const { design, errors } = finalizeDesign(input);
    if (!design) {
      set({ message: errors[0] ?? "That design file isn’t valid." });
      return;
    }
    const before = snap(get());
    const customDesigns = [...get().customDesigns.filter((d) => d.id !== design.id), design];
    const { project, dropped } = keepLegal({ ...get().project, designId: design.id }, design);
    set({
      customDesigns,
      project,
      past: [...get().past, before].slice(-40),
      future: [],
      message: dropped
        ? `${design.name} is ready. ${dropped} photos returned to the tray.`
        : `${design.name} is ready. ${design.eligible.length} squares can hold photos.`,
    });
  },

  applySession: (session, photos) => {
    const customDesigns: BoardDesign[] = [];
    const problems: string[] = [];
    for (const input of session.designs ?? []) {
      if (isBuiltinId(input.id)) continue;
      const result = finalizeDesign(input);
      if (result.design) customDesigns.push(result.design);
      else problems.push(result.errors[0] ?? input.id);
    }
    let project = session.project;
    const design = resolveDesign(project.designId, customDesigns);
    const legal = keepLegal(project, design);
    project = legal.project;
    const known = new Set(photos.map((p) => p.id));
    project = {
      ...project,
      placements: project.placements.filter((p) => known.has(p.photoId)),
      dpi: project.dpi === 150 || project.dpi === 200 || project.dpi === 300 ? project.dpi : 300,
    };
    set({
      project,
      photos,
      customDesigns,
      past: [],
      future: [],
      selection: null,
      message: problems.length ? `Some designs were skipped: ${problems[0]}` : null,
    });
  },

  startDrag: (photoId, fromSquare, x, y) => {
    const placement = get().project.placements.find((p) => p.photoId === photoId);
    if (placement?.locked) {
      set({ message: "That child is locked. Unlock them before moving.", selection: { kind: "square", square: placement.square } });
      return;
    }
    set({
      drag: { photoId, fromSquare, startX: x, startY: y, x, y, hover: fromSquare, overTray: false, moved: false },
      selection: fromSquare ? { kind: "square", square: fromSquare } : get().selection,
    });
  },
  dragMove: (x, y) => {
    const drag = get().drag;
    if (!drag) return;
    const board = document.getElementById("board-surface")?.getBoundingClientRect();
    const tray = document.getElementById("photo-tray")?.getBoundingClientRect();
    let hover: number | null = null;
    if (board && x >= board.left && x <= board.right && y >= board.top && y <= board.bottom && board.width > 0) {
      const mx = ((x - board.left) / board.width) * 400;
      const my = ((y - board.top) / board.height) * 300;
      hover = cellAt(mx, my)?.number ?? null;
    }
    const overTray = !!tray && x >= tray.left && x <= tray.right && y >= tray.top && y <= tray.bottom;
    const moved = drag.moved || Math.hypot(x - drag.startX, y - drag.startY) > 6;
    set({ drag: { ...drag, x, y, hover, overTray, moved } });
  },
  dragEnd: () => {
    const drag = get().drag;
    if (!drag) return;
    if (drag.moved && drag.overTray && drag.fromSquare != null) {
      get().unplace(drag.photoId);
    } else if (drag.moved && drag.hover != null && drag.hover !== drag.fromSquare) {
      get().assignPhoto(drag.photoId, drag.hover);
    }
    if (get().drag) set({ drag: null });
  },

  startCrop: (photoId, x, y) => {
    const placement = get().project.placements.find((p) => p.photoId === photoId);
    if (!placement) return;
    set({
      crop: { photoId, x, y, start: { ...placement.framing } },
      gesture: get().gesture ?? snap(get()),
      selection: { kind: "square", square: placement.square },
      tool: "crop",
    });
  },
  cropMove: (x, y) => {
    const crop = get().crop;
    const board = document.getElementById("board-surface")?.getBoundingClientRect();
    if (!crop || !board || board.width <= 0) return;
    const tileW = (35.1 / 400) * board.width;
    const tileH = (24.7 / 300) * board.height;
    get().setFraming(crop.photoId, {
      ...crop.start,
      ox: crop.start.ox + (x - crop.x) / tileW,
      oy: crop.start.oy + (y - crop.y) / tileH,
    });
  },
  cropEnd: () => {
    set({ crop: null });
    get().endGesture();
  },
}));

type Actions = {
  setHydrated: (value: boolean) => void;
  setExporting: (value: boolean) => void;
  setMessage: (message: string | null) => void;
  setTool: (tool: Tool) => void;
  select: (selection: Selection) => void;
  beginGesture: () => void;
  endGesture: () => void;
  undo: () => void;
  redo: () => void;
  setName: (name: string) => void;
  setDpi: (dpi: Dpi) => void;
  setDesign: (designId: string) => void;
  addPhotos: (files: File[]) => Promise<void>;
  removePhoto: (photoId: string) => void;
  autoDistribute: (mode: "even" | "shuffle") => void;
  assignPhoto: (photoId: string, square: number) => void;
  unplace: (photoId: string) => void;
  setFraming: (photoId: string, framing: Framing) => void;
  toggleLock: (photoId: string) => void;
  addText: () => void;
  updateText: (id: string, patch: Partial<TextObject>) => void;
  deleteText: (id: string) => void;
  moveText: (id: string, x: number, y: number) => void;
  resetPlacements: () => void;
  startOver: () => void;
  importDesign: (input: DesignInput) => void;
  applySession: (session: SessionFile, photos: PhotoAsset[]) => void;
  startDrag: (photoId: string, fromSquare: number | null, x: number, y: number) => void;
  dragMove: (x: number, y: number) => void;
  dragEnd: () => void;
  startCrop: (photoId: string, x: number, y: number) => void;
  cropMove: (x: number, y: number) => void;
  cropEnd: () => void;
};

export function sessionFromState(): SessionFile {
  const { project, photos, customDesigns } = useBoard.getState();
  return {
    project,
    photos: photos.map(({ url: _url, ...meta }) => meta satisfies PhotoMeta),
    designs: customDesigns.map((design) => ({
      format: design.format,
      id: design.id,
      name: design.name,
      world: design.world,
      blurb: design.blurb,
      title: design.title,
      downKind: design.downKind,
      downLook: design.downLook,
      background: design.background,
      palette: design.palette,
      paletteSalt: design.paletteSalt,
      startColor: design.startColor,
      finishColor: design.finishColor,
      grid: design.grid,
      ladderRail: design.ladderRail,
      ladderRung: design.ladderRung,
      downA: design.downA,
      downB: design.downB,
      fallback: design.fallback,
      extras: design.extras,
      routes: design.routes.map((route) => ({
        id: route.id,
        kind: route.kind,
        look: route.look,
        from: route.from,
        to: route.to,
        bulge: route.bulge,
        strokeMm: route.strokeMm,
        through: route.through,
        points: route.points,
      })),
    })),
  };
}
