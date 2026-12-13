import { cells } from './grid.js';

function squaresBetween(start, end) {
  const blocked = new Set([start, end]);
  const steps = Math.abs(end - start);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const midN = Math.round(start + (end - start) * t);
    if (midN >= 1 && midN <= 100) blocked.add(midN);
  }
  return blocked;
}

export const designs = [
  {
    id: 'space',
    name: 'Space Adventure',
    theme: 'space',
    description: 'Colorful space with rockets, planets, and comet ropes',
    background: '#0a0e27',
    squareColors: ['#1e3a8a', '#3b82f6', '#60a5fa', '#93c5fd', '#dbeafe'],
    frameColor: '#fbbf24',
    routes: [
      { type: 'ladder', start: 4, end: 25, color: '#fbbf24' },
      { type: 'ladder', start: 21, end: 42, color: '#f59e0b' },
      { type: 'ladder', start: 36, end: 55, color: '#fbbf24' },
      { type: 'ladder', start: 48, end: 67, color: '#f59e0b' },
      { type: 'ladder', start: 62, end: 81, color: '#fbbf24' },
      { type: 'rope', start: 96, end: 78, color: '#ef4444' },
      { type: 'rope', start: 89, end: 68, color: '#f97316' },
      { type: 'rope', start: 73, end: 52, color: '#ef4444' },
      { type: 'rope', start: 47, end: 28, color: '#f97316' },
      { type: 'rope', start: 32, end: 12, color: '#ef4444' }
    ]
  },
  {
    id: 'sea',
    name: 'Under the Sea',
    theme: 'sea',
    description: 'Ocean world with fish, seaweed, and octopus ropes',
    background: '#0c4a6e',
    squareColors: ['#0e7490', '#06b6d4', '#22d3ee', '#67e8f9', '#a5f3fc'],
    frameColor: '#10b981',
    routes: [
      { type: 'ladder', start: 7, end: 26, color: '#34d399' },
      { type: 'ladder', start: 18, end: 39, color: '#10b981' },
      { type: 'ladder', start: 33, end: 54, color: '#34d399' },
      { type: 'ladder', start: 51, end: 72, color: '#10b981' },
      { type: 'ladder', start: 64, end: 85, color: '#34d399' },
      { type: 'rope', start: 98, end: 79, color: '#f43f5e' },
      { type: 'rope', start: 87, end: 65, color: '#fb7185' },
      { type: 'rope', start: 74, end: 53, color: '#f43f5e' },
      { type: 'rope', start: 58, end: 37, color: '#fb7185' },
      { type: 'rope', start: 41, end: 19, color: '#f43f5e' }
    ]
  },
  {
    id: 'forest',
    name: 'Enchanted Forest',
    theme: 'forest',
    description: 'Magical forest with trees, animals, and vine ropes',
    background: '#14532d',
    squareColors: ['#166534', '#16a34a', '#22c55e', '#4ade80', '#86efac'],
    frameColor: '#a16207',
    routes: [
      { type: 'ladder', start: 3, end: 24, color: '#d97706' },
      { type: 'ladder', start: 16, end: 35, color: '#b45309' },
      { type: 'ladder', start: 29, end: 48, color: '#d97706' },
      { type: 'ladder', start: 45, end: 66, color: '#b45309' },
      { type: 'ladder', start: 59, end: 80, color: '#d97706' },
      { type: 'rope', start: 97, end: 76, color: '#7c3aed' },
      { type: 'rope', start: 84, end: 63, color: '#8b5cf6' },
      { type: 'rope', start: 71, end: 50, color: '#7c3aed' },
      { type: 'rope', start: 56, end: 34, color: '#8b5cf6' },
      { type: 'rope', start: 39, end: 17, color: '#7c3aed' }
    ]
  }
];

designs.forEach(design => {
  const blocked = new Set();
  design.routes.forEach(route => {
    squaresBetween(route.start, route.end).forEach(n => blocked.add(n));
    blocked.add(route.start);
    blocked.add(route.end);
  });
  design.blockedSquares = blocked;
  design.eligibleCount = 100 - blocked.size;
});

export function getEligibleSquares(design) {
  return cells.filter(c => !design.blockedSquares.has(c.number));
}