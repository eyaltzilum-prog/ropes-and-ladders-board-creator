import { cellsUnderStroke } from "./overlap.ts";
import { CELLS, columnRun, routeThrough, type Pt } from "./geometry.ts";
import type { BoardDesign, DownKind, Route, RouteKind, RouteLook } from "./types.ts";

export type RouteInput = {
  id: string;
  kind: RouteKind;
  from: number;
  to: number;
  bulge?: number;
  strokeMm?: number;
  through?: number[];
  points?: Pt[];
  look?: RouteLook;
};

export type DesignInput = {
  format: "ropes-and-ladders-design-v1";
  id: string;
  name: string;
  world: string;
  blurb: string;
  title: string;
  downKind: DownKind;
  downLook: Exclude<RouteLook, "ladder">;
  background: string | null;
  palette: string[];
  paletteSalt: number;
  startColor: string;
  finishColor: string;
  grid: string;
  ladderRail: string;
  ladderRung: string;
  downA: string;
  downB: string;
  fallback: [string, string];
  extras?: number[];
  routes: RouteInput[];
  note?: string;
};

function paintSquares(palette: string[], salt: number, start: string, finish: string): string[] {
  const colors = CELLS.map(
    (cell) => palette[(cell.rowFromTop * salt + cell.columnFromLeft) % palette.length] ?? palette[0],
  );
  colors[0] = start;
  colors[99] = finish;
  return colors;
}

export function finalizeDesign(input: DesignInput): { design: BoardDesign | null; errors: string[] } {
  const errors: string[] = [];
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(input.id)) errors.push("Id must be 2–41 lowercase letters, numbers, or hyphens.");
  if (!input.name.trim()) errors.push("Name is required.");
  if (input.palette.length < 2) errors.push("Provide at least two square colours.");
  if (!input.routes.length) errors.push("Add at least one route.");
  const extras = [...new Set(input.extras ?? [1, 100])].filter((n) => n >= 1 && n <= 100);
  const routes: Route[] = [];
  const routeSquares = new Set<number>();

  for (const raw of input.routes) {
    if (raw.from < 1 || raw.from > 100 || raw.to < 1 || raw.to > 100) {
      errors.push(`Route ${raw.id} must stay on squares 1–100.`);
      continue;
    }
    if (raw.kind === "ladder" && !(raw.from < raw.to)) {
      errors.push(`Ladder ${raw.id} must climb from a lower square to a higher one.`);
    }
    if (raw.kind !== "ladder" && !(raw.from > raw.to)) {
      errors.push(`Route ${raw.id} must descend from a higher square to a lower one.`);
    }
    let through: number[] = [];
    let points: Pt[] = [];
    try {
      if (raw.points && raw.points.length >= 2) {
        points = raw.points.map((p) => ({ x: p.x, y: p.y }));
        through = raw.through ?? [raw.from, raw.to];
      } else if (raw.through && raw.through.length >= 2) {
        through = [...raw.through];
        points = routeThrough(through, raw.bulge ?? 0);
      } else {
        through = columnRun(raw.from, raw.to);
        points = routeThrough(through, raw.bulge ?? 0);
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : `Could not build route ${raw.id}.`);
      continue;
    }
    const strokeMm = raw.strokeMm ?? 7.2;
    const look: RouteLook = raw.look ?? (raw.kind === "ladder" ? "ladder" : input.downLook);
    const route: Route = {
      id: raw.id,
      kind: raw.kind,
      look,
      from: raw.from,
      to: raw.to,
      through,
      points,
      strokeMm,
      bulge: raw.bulge ?? 0,
    };
    routes.push(route);
    for (const square of cellsUnderStroke(points, strokeMm)) routeSquares.add(square);
    routeSquares.add(raw.from);
    routeSquares.add(raw.to);
  }

  const blockedSet = new Set<number>([...routeSquares, ...extras]);
  const eligible: number[] = [];
  for (let n = 1; n <= 100; n++) if (!blockedSet.has(n)) eligible.push(n);
  if (eligible.length < 35) {
    errors.push(`Only ${eligible.length} photo-safe squares. Shorten a route or reduce its curve so at least 35 remain.`);
  }
  if (errors.length) return { design: null, errors };

  const design: BoardDesign = {
    format: "ropes-and-ladders-design-v1",
    id: input.id,
    name: input.name,
    world: input.world,
    blurb: input.blurb,
    title: input.title,
    downKind: input.downKind,
    downLook: input.downLook,
    background: input.background,
    palette: input.palette,
    paletteSalt: input.paletteSalt,
    squares: paintSquares(input.palette, input.paletteSalt, input.startColor, input.finishColor),
    startColor: input.startColor,
    finishColor: input.finishColor,
    grid: input.grid,
    ladderRail: input.ladderRail,
    ladderRung: input.ladderRung,
    downA: input.downA,
    downB: input.downB,
    fallback: input.fallback,
    routes,
    extras,
    routeSquares: [...routeSquares].sort((a, b) => a - b),
    blocked: [...blockedSet].sort((a, b) => a - b),
    eligible,
  };
  return { design, errors: [] };
}

function must(input: DesignInput): BoardDesign {
  const { design, errors } = finalizeDesign(input);
  if (!design) throw new Error(`${input.id}: ${errors.join(" ")}`);
  return design;
}

function ladder(id: string, from: number, to: number, bulge = 6.5): RouteInput {
  return { id, kind: "ladder", from, to, bulge, strokeMm: 7.2 };
}
function slide(kind: "snake" | "rope", id: string, from: number, to: number, bulge = -6.5): RouteInput {
  return { id, kind, from, to, bulge, strokeMm: 7.4 };
}

const spaceInput: DesignInput = {
  format: "ropes-and-ladders-design-v1",
  id: "space",
  name: "Space",
  world: "Snakes & ladders",
  blurb: "Comet snakes and rocket ladders on a starry frame.",
  title: "מסע בחלל",
  downKind: "snake",
  downLook: "snake",
  background: "/themes/space.jpg",
  palette: ["#C9D4FF", "#FFE1A8", "#DCC8FF", "#B7F0EA", "#FFD0E4"],
  paletteSalt: 1,
  startColor: "#B7F0C8",
  finishColor: "#FFE1A8",
  grid: "#24305C",
  ladderRail: "#F7F8FF",
  ladderRung: "#F0C14A",
  downA: "#6D4AFF",
  downB: "#FFE58A",
  fallback: ["#141833", "#9AADFF"],
  extras: [1, 100],
  routes: [
    ladder("space-ladder-2", 2, 22, 6),
    { ...ladder("space-ladder-comet", 7, 47, 18), strokeMm: 8.2 },
    ladder("space-ladder-15", 15, 35, 7),
    ladder("space-ladder-41", 41, 61, -6),
    ladder("space-ladder-72", 72, 92, 6),
    slide("snake", "space-snake-98", 98, 78, -7),
    slide("snake", "space-snake-96", 96, 76, 7),
    slide("snake", "space-snake-87", 87, 67, -6),
    slide("snake", "space-snake-99", 99, 79, 6),
    slide("snake", "space-snake-70", 70, 50, -7),
    slide("snake", "space-snake-45", 45, 25, 8),
  ],
};

const seaInput: DesignInput = {
  format: "ropes-and-ladders-design-v1",
  id: "sea",
  name: "Under the Sea",
  world: "Ropes & ladders",
  blurb: "Anchor ropes and coral ladders inside a reef frame.",
  title: "מתחת לים",
  downKind: "rope",
  downLook: "rope",
  background: "/themes/sea.jpg",
  palette: ["#B7E6F8", "#FFE08A", "#C9F6DE", "#FFD0B5", "#D9E4FF"],
  paletteSalt: 2,
  startColor: "#B6F0C9",
  finishColor: "#FFE08A",
  grid: "#0E4E66",
  ladderRail: "#FF8A6A",
  ladderRung: "#FFF6EA",
  downA: "#E6C39A",
  downB: "#A56B3C",
  fallback: ["#08556E", "#D9F6FF"],
  extras: [1, 100],
  routes: [
    ladder("sea-ladder-3", 3, 23, 6),
    { ...ladder("sea-ladder-kelp", 8, 48, 18), strokeMm: 8.2 },
    ladder("sea-ladder-16", 16, 36, -6),
    ladder("sea-ladder-42", 42, 62, 7),
    ladder("sea-ladder-73", 73, 93, -6),
    ladder("sea-ladder-11", 11, 31, 6),
    slide("rope", "sea-rope-97", 97, 77, 7),
    slide("rope", "sea-rope-95", 95, 75, -7),
    slide("rope", "sea-rope-69", 69, 49, 6),
    slide("rope", "sea-rope-64", 64, 44, -6),
    slide("rope", "sea-rope-90", 90, 70, 7),
    slide("rope", "sea-rope-80", 80, 60, -6),
    slide("rope", "sea-rope-58", 58, 38, 8),
  ],
};

const forestInput: DesignInput = {
  format: "ropes-and-ladders-design-v1",
  id: "forest",
  name: "Enchanted Forest",
  world: "Vines & ladders",
  blurb: "Flowering vines and wooden ladders in a forest frame.",
  title: "יער הקסמים",
  downKind: "rope",
  downLook: "vine",
  background: "/themes/forest.jpg",
  palette: ["#C7E8A4", "#FFE3A3", "#F6C7B8", "#D5EDB8", "#F3D27A"],
  paletteSalt: 3,
  startColor: "#B6E7A0",
  finishColor: "#F3D27A",
  grid: "#245C32",
  ladderRail: "#8A5A32",
  ladderRung: "#F6E0B5",
  downA: "#2E8A45",
  downB: "#A8DE7A",
  fallback: ["#1C5C34", "#F6E7B4"],
  extras: [1, 100],
  routes: [
    ladder("forest-ladder-5", 5, 25, 6),
    { ...ladder("forest-ladder-oak", 10, 50, -18), strokeMm: 8.2 },
    ladder("forest-ladder-22", 22, 42, -6),
    ladder("forest-ladder-46", 46, 66, 7),
    ladder("forest-ladder-63", 63, 83, -6),
    ladder("forest-ladder-74", 74, 94, 6),
    slide("rope", "forest-vine-97", 97, 57, 7),
    slide("rope", "forest-vine-99", 99, 79, -6),
    slide("rope", "forest-vine-96", 96, 76, 7),
    slide("rope", "forest-vine-88", 88, 48, -7),
    slide("rope", "forest-vine-91", 91, 71, 6),
    slide("rope", "forest-vine-40", 40, 20, -8),
  ],
};

export const BUILTIN_INPUTS: DesignInput[] = [spaceInput, seaInput, forestInput];
export const BUILTINS: BoardDesign[] = BUILTIN_INPUTS.map(must);

export function resolveDesign(id: string, custom: BoardDesign[]): BoardDesign {
  return custom.find((d) => d.id === id) ?? BUILTINS.find((d) => d.id === id) ?? BUILTINS[0];
}

export function isBuiltinId(id: string): boolean {
  return BUILTINS.some((d) => d.id === id);
}

export function serializeDesign(design: BoardDesign): DesignInput {
  return {
    format: "ropes-and-ladders-design-v1",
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
    note: "Photo-safe squares are calculated from route geometry when this file is imported. Do not add a handwritten block list.",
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
  };
}
