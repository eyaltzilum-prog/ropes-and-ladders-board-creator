import { cells } from './grid.js';
import { designs, getEligibleSquares } from './designs.js';

let state = { designId: 'space', photos: [], texts: [], dpi: 300 };
let canvas, ctx;

async function init() {
  canvas = document.getElementById('board-canvas');
  ctx = canvas.getContext('2d');
  window.addEventListener('resize', () => { resize(); render(); });
  resize();
  renderDesignList();
  document.getElementById('photo-upload').onchange = handleUpload;
  document.getElementById('auto-distribute').onclick = () => autoDistribute(false);
  document.getElementById('shuffle').onclick = () => autoDistribute(true);
  document.getElementById('add-text').onclick = addText;
  document.getElementById('export-png').onclick = () => exportBoard('png');
  document.getElementById('export-jpg').onclick = () => exportBoard('jpg');
  render();
  document.getElementById('status').textContent = 'Ready — choose a design and upload photos.';
}

function resize() {
  const c = document.getElementById('board-container');
  canvas.width = c.clientWidth * 2;
  canvas.height = c.clientHeight * 2;
  canvas.style.width = c.clientWidth + 'px';
  canvas.style.height = c.clientHeight + 'px';
}

function getDesign() { return designs.find(d => d.id === state.designId); }

function renderDesignList() {
  const list = document.getElementById('design-list');
  list.innerHTML = designs.map(d => `<button data-id="${d.id}" class="${d.id===state.designId?'active':''}"><strong>${d.name}</strong><br><small>${d.description}</small></button>`).join('');
  list.querySelectorAll('button').forEach(b => b.onclick = () => { state.designId = b.dataset.id; renderDesignList(); render(); });
}

function handleUpload(e) {
  Array.from(e.target.files).forEach(file => {
    if (state.photos.length >= 35) return;
    const r = new FileReader();
    r.onload = () => {
      const p = { id: Date.now()+Math.random(), dataUrl: r.result, placed: null, img: new Image() };
      p.img.onload = render;
      p.img.src = r.result;
      state.photos.push(p);
      document.getElementById('photo-count').textContent = `(${state.photos.length} / 35)`;
    };
    r.readAsDataURL(file);
  });
}

function autoDistribute(shuffle) {
  const design = getDesign();
  const eligible = getEligibleSquares(design).map(c => c.number);
  const avail = eligible.filter(n => !state.photos.some(p => p.placed === n));
  if (shuffle) avail.sort(() => Math.random()-0.5);
  state.photos.filter(p => !p.placed).forEach((p,i) => { if (i < avail.length) p.placed = avail[i]; });
  render();
}

function addText() {
  const t = prompt('Text (Hebrew OK):', 'גן ילדים');
  if (t) { state.texts.push({ text: t, x: 0.5, y: 0.05, size: 28, color: '#fff' }); render(); }
}

function render() {
  const w = canvas.width, h = canvas.height;
  const design = getDesign();
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle = design.background;
  ctx.fillRect(0,0,w,h);
  ctx.strokeStyle = design.frameColor;
  ctx.lineWidth = 16;
  ctx.strokeRect(20,20,w-40,h-40);
  cells.forEach(cell => {
    const x = cell.x*w, y = cell.y*h, cw = cell.w*w, ch = cell.h*h;
    const ci = (cell.number + cell.col) % design.squareColors.length;
    ctx.fillStyle = design.squareColors[ci];
    ctx.fillRect(x,y,cw,ch);
    ctx.strokeStyle = '#333'; ctx.lineWidth = 1; ctx.strokeRect(x,y,cw,ch);
    const photo = state.photos.find(p => p.placed === cell.number);
    if (photo && photo.img.complete) {
      ctx.save(); ctx.beginPath(); ctx.rect(x,y,cw,ch); ctx.clip();
      const sc = Math.max(cw/photo.img.width, ch/photo.img.height);
      ctx.drawImage(photo.img, x+(cw-photo.img.width*sc)/2, y+(ch-photo.img.height*sc)/2, photo.img.width*sc, photo.img.height*sc);
      ctx.restore();
    }
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.font = `bold ${Math.max(12, cw*0.2)}px system-ui`;
    ctx.strokeText(cell.number, x+4, y+16); ctx.fillText(cell.number, x+4, y+16);
  });
  design.routes.forEach(r => {
    const s = cells.find(c => c.number === r.start), e = cells.find(c => c.number === r.end);
    if (!s || !e) return;
    ctx.strokeStyle = r.color; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo((s.x+s.w/2)*w, (s.y+s.h/2)*h);
    ctx.lineTo((e.x+e.w/2)*w, (e.y+e.h/2)*h);
    ctx.stroke();
  });
  state.texts.forEach(t => {
    ctx.fillStyle = t.color; ctx.font = `bold ${t.size}px system-ui`;
    ctx.textAlign = 'center'; ctx.direction = 'rtl';
    ctx.fillText(t.text, t.x*w, t.y*h);
  });
}

function exportBoard(fmt) {
  const dpi = +document.getElementById('dpi-select').value || 300;
  const pw = Math.round(400/25.4*dpi), ph = Math.round(300/25.4*dpi);
  const c = document.createElement('canvas'); c.width = pw; c.height = ph;
  const old = canvas, oldc = ctx; canvas = c; ctx = c.getContext('2d');
  render(); canvas = old; ctx = oldc;
  const a = document.createElement('a');
  a.href = c.toDataURL(fmt === 'jpg' ? 'image/jpeg' : 'image/png');
  a.download = `board-${dpi}dpi.${fmt}`;
  a.click();
}

init();
