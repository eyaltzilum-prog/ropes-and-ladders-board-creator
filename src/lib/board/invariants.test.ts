import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUILTINS } from "./designs.ts";
import { cellByNumber, CELLS, pixelSize } from "./geometry.ts";
import { cellsUnderStroke } from "./overlap.ts";
import { buildPdf } from "./pdf.ts";
import { DEFAULT_FRAMING } from "./framing.ts";
import { planDistribution } from "./placement.ts";

describe("board geometry", () => {
  it("numbers 100 squares in a zigzag", () => {
    assert.equal(CELLS.length, 100);
    assert.equal(new Set(CELLS.map((cell) => cell.number)).size, 100);
    for (let n = 1; n <= 10; n++) {
      const cell = cellByNumber(n);
      assert.equal(cell.columnFromLeft, n - 1);
      assert.equal(cell.rowFromTop, 9);
    }
    for (let n = 11; n <= 20; n++) {
      const cell = cellByNumber(n);
      assert.equal(cell.columnFromLeft, 20 - n);
      assert.equal(cell.rowFromTop, 8);
    }
    const one = cellByNumber(1);
    const hundred = cellByNumber(100);
    assert.ok(Math.abs(one.x - 20) < 0.001);
    assert.ok(Math.abs(one.y - 252.4) < 0.02);
    assert.equal(hundred.columnFromLeft, 0);
    assert.equal(hundred.rowFromTop, 0);
    assert.ok(Math.abs(hundred.y - 22) < 0.02);
  });

  it("matches print pixel sizes", () => {
    assert.deepEqual(pixelSize(300), { width: 4724, height: 3543 });
    assert.deepEqual(pixelSize(200), { width: 3150, height: 2362 });
    assert.deepEqual(pixelSize(150), { width: 2362, height: 1772 });
  });
});

describe("designs", () => {
  it("keeps routes legal and at least 35 photo squares", () => {
    assert.equal(BUILTINS.length, 3);
    for (const design of BUILTINS) {
      assert.equal(design.squares.length, 100);
      assert.ok(design.eligible.length >= 35, `${design.id} eligible ${design.eligible.length}`);
      const eligible = new Set(design.eligible);
      for (const square of design.blocked) assert.equal(eligible.has(square), false);
      for (const route of design.routes) {
        if (route.kind === "ladder") assert.ok(route.from < route.to, route.id);
        else assert.ok(route.from > route.to, route.id);
        assert.equal(eligible.has(route.from), false);
        assert.equal(eligible.has(route.to), false);
        const hit = cellsUnderStroke(route.points, route.strokeMm);
        for (const square of hit) assert.equal(eligible.has(square), false);
      }
      const wiggly = design.routes.find((route) => Math.abs(route.bulge) >= 16);
      assert.ok(wiggly, design.id);
      const extra = cellsUnderStroke(wiggly.points, wiggly.strokeMm).filter((n) => !wiggly.through.includes(n));
      assert.ok(extra.length > 0, `${design.id} curve should block a square outside its spine`);
    }
  });

  it("places 35 photos, keeps locks, and repeats the same spread", () => {
    const design = BUILTINS[0];
    const photos = Array.from({ length: 35 }, (_, i) => ({ id: `p${String(i).padStart(2, "0")}`, addedAt: i }));
    const first = planDistribution({ eligible: design.eligible, photos, placements: [], seed: null });
    const second = planDistribution({ eligible: design.eligible, photos, placements: [], seed: null });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.equal(first.placements.length, 35);
    assert.equal(new Set(first.placements.map((p) => p.square)).size, 35);
    assert.deepEqual(
      first.placements.map((p) => p.square),
      second.placements.map((p) => p.square),
    );
    for (const placement of first.placements) assert.ok(design.eligible.includes(placement.square));
    const lockSquare = design.eligible[0];
    const locked = planDistribution({
      eligible: design.eligible,
      photos,
      placements: [{ photoId: "p00", square: lockSquare, locked: true, framing: { ...DEFAULT_FRAMING } }],
      seed: null,
    });
    assert.equal(locked.ok, true);
    if (!locked.ok) return;
    assert.equal(locked.placements.find((p) => p.photoId === "p00")?.square, lockSquare);
    assert.equal(new Set(locked.placements.map((p) => p.square)).size, 35);
    const shuffled = planDistribution({ eligible: design.eligible, photos, placements: [], seed: 4 });
    const again = planDistribution({ eligible: design.eligible, photos, placements: [], seed: 4 });
    assert.equal(shuffled.ok && again.ok, true);
    if (!shuffled.ok || !again.ok) return;
    assert.deepEqual(
      shuffled.placements.map((p) => [p.photoId, p.square]),
      again.placements.map((p) => [p.photoId, p.square]),
    );
    const tooMany = planDistribution({
      eligible: design.eligible.slice(0, 4),
      photos: photos.slice(0, 6),
      placements: [],
      seed: null,
    });
    assert.equal(tooMany.ok, false);
  });
});

describe("pdf", () => {
  it("sets a 400 × 300 mm page", () => {
    const pdf = Buffer.from(buildPdf(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]), 400, 300, 2, 1));
    const text = pdf.toString("latin1");
    assert.match(text, /MediaBox \[0 0 1133\.86 850\.39\]/);
    assert.ok(text.startsWith("%PDF-1.4"));
  });
});
