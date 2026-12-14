import type { Pt } from "./geometry.ts";

export type Dpi = 150 | 200 | 300;
export type RouteKind = "ladder" | "snake" | "rope";
export type RouteLook = "ladder" | "snake" | "rope" | "vine";
export type DownKind = "snake" | "rope";

export type Framing = {
  scale: number;
  ox: number;
  oy: number;
  rotation: number;
};

export const DEFAULT_FRAMING: Framing = { scale: 1, ox: 0, oy: 0, rotation: 0 };

export type Route = {
  id: string;
  kind: RouteKind;
  look: RouteLook;
  from: number;
  to: number;
  through: number[];
  points: Pt[];
  strokeMm: number;
  bulge: number;
};

export type BoardDesign = {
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
  squares: string[];
  startColor: string;
  finishColor: string;
  grid: string;
  ladderRail: string;
  ladderRung: string;
  downA: string;
  downB: string;
  fallback: [string, string];
  routes: Route[];
  extras: number[];
  routeSquares: number[];
  blocked: number[];
  eligible: number[];
};

export type Placement = {
  photoId: string;
  square: number;
  framing: Framing;
  locked: boolean;
};

export type TextAlign = "left" | "center" | "right";

export type TextObject = {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  fontFamily: "Noto Sans Hebrew" | "Nunito";
  color: string;
  align: TextAlign;
  bold: boolean;
  outlineColor: string;
  outlineWidth: number;
  shadow: boolean;
  rotation: number;
  plate: boolean;
  autoKey?: "title" | "garden" | "start" | "finish";
};

export type Project = {
  id: string;
  name: string;
  designId: string;
  dpi: Dpi;
  placements: Placement[];
  texts: TextObject[];
  shuffleSeed: number;
};

export type PhotoAsset = {
  id: string;
  name: string;
  width: number;
  height: number;
  addedAt: number;
  type: string;
  url: string;
};

export type Selection =
  | { kind: "square"; square: number }
  | { kind: "text"; id: string }
  | null;

export type Tool = "place" | "crop" | "text";
