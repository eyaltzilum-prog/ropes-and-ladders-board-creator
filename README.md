# Ropes & Ladders

A kindergarten print studio for personalised 40 × 30 cm boards. Each world has the same 100-square zigzag, its own frame, and its own ropes, snakes, or vines. Photos, crops, and Hebrew text stay editable and export to JPG, PNG, and a 400 × 300 mm PDF.

## Run

```bash
npm run dev
```

The studio opens with three built-in worlds: Space, Under the Sea, and Enchanted Forest. Boards save in the browser. Use Backup / Restore to move a class to another computer.

## Layout

- `src/lib/board/geometry.ts` — the fixed 10×10 map in millimetres
- `src/lib/board/designs.ts` — world data and the importer
- `src/lib/board/overlap.ts` — which squares a route actually crosses
- `src/lib/board/placement.ts` — even distribution, shuffle, locks
- `src/lib/board/paint.ts` — one renderer for the screen and for print
- `src/lib/board/store.ts` — editor state, undo, and local projects
- `src/components/editor/` — the studio UI

## Add a world

You do not need to change the editor.

1. In the studio, choose **Design template**. That downloads the current world as JSON.
2. Give it a new `id` (for example `playground`), a name, colours, and a 4:3 `background` image URL or data URL.
3. Edit `routes`. A ladder must climb (`from` lower than `to`). A rope or snake must descend. Leave `points` out and the route is drawn down one column, or supply a polyline in page millimetres.
4. Choose **Restore / import design**. The studio blocks every square the stroke crosses, plus `extras` (start and finish by default). Import fails if fewer than 35 squares remain free.

To ship the world in the repo instead, add the same object to `BUILTIN_INPUTS` in `src/lib/board/designs.ts` and put the painting in `public/themes/`.
