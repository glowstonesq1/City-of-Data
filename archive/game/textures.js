import * as THREE from 'three';
import { makeCanvas, canvasTexture } from './util.js';

const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };

function speckle(g, w, h, rng, n, a = 0.08, dark = true) {
  for (let i = 0; i < n; i++) { g.fillStyle = dark ? `rgba(20,20,20,${rng() * a})` : `rgba(255,255,255,${rng() * a})`; g.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 3); }
}
function stains(g, w, h, rng, n) {
  for (let i = 0; i < n; i++) {
    const x = rng() * w, ww = 5 + rng() * 22, hh = 40 + rng() * (h * 0.5), y = rng() < 0.7 ? 0 : rng() * h * 0.5;
    const gr = g.createLinearGradient(0, y, 0, y + hh); gr.addColorStop(0, 'rgba(45,52,40,0.30)'); gr.addColorStop(1, 'rgba(45,52,40,0)');
    g.fillStyle = gr; g.fillRect(x, y, ww, hh);
  }
}

/** Facade tile: 4 bays x 2 floors = 12m x 6.8m. Returns {map, emi} canvases. */
function facadeChawl(rng) {
  const W = 1024, H = 512, c = makeCanvas(W, H), g = c.getContext('2d'), e = makeCanvas(W, H), ge = e.getContext('2d');
  g.fillStyle = '#f1e9da'; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  speckle(g, W, H, rng, 2200, 0.10); stains(g, W, H, rng, 34);
  for (let f = 0; f < 2; f++) for (let b = 0; b < 4; b++) {
    const x0 = b * 256, y0 = f * 256;
    g.fillStyle = 'rgba(80,70,55,0.18)'; g.fillRect(x0 + 6, y0 + 30, 244, 2);                         // lintel shadow
    const open = rng() < 0.62, lit = rng() < (open ? 0.5 : 0.22);
    g.fillStyle = '#4a3426'; g.fillRect(x0 + 62, y0 + 42, 132, 128);                                   // frame
    g.fillStyle = '#161c1f'; g.fillRect(x0 + 70, y0 + 50, 116, 112);                                   // dark interior
    if (lit) { ge.fillStyle = rng() < 0.5 ? 'rgb(255,196,110)' : 'rgb(214,255,205)'; ge.fillRect(x0 + 70, y0 + 50, 116, 112); g.fillStyle = 'rgba(255,200,120,0.5)'; g.fillRect(x0 + 70, y0 + 50, 116, 112); }
    g.fillStyle = '#2e2218'; g.fillRect(x0 + 124, y0 + 50, 4, 112);                                    // mullion
    const sh = ['#3c6b57', '#2f5a7a', '#7a4a2e', '#4d6b3a'][(f * 4 + b + (rng() * 3 | 0)) % 4];
    const slats = (sx, sw) => { g.fillStyle = sh; g.fillRect(sx, y0 + 46, sw, 120); g.fillStyle = 'rgba(0,0,0,0.28)'; for (let y = y0 + 50; y < y0 + 164; y += 9) g.fillRect(sx, y, sw, 2); };
    if (open) { slats(x0 + 36, 28); slats(x0 + 192, 28); } else { slats(x0 + 66, 62); slats(x0 + 126, 62); }
    g.fillStyle = '#d9d0bf'; g.fillRect(x0, y0 + 236, 256, 16); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x0, y0 + 250, 256, 3);   // balcony slab
    g.fillStyle = '#2a2a2a'; g.fillRect(x0, y0 + 190, 256, 3); for (let x = x0 + 4; x < x0 + 256; x += 10) g.fillRect(x, y0 + 190, 2, 46);  // railing
    if (rng() < 0.3) for (let k = 0; k < 3; k++) { g.fillStyle = ['#d33','#39c','#fc3','#3a6','#e8e'][(rng() * 5) | 0]; g.fillRect(x0 + 40 + k * 60 + rng() * 10, y0 + 198, 34, 38); }
    if (rng() < 0.18) { g.fillStyle = '#9aa0a3'; g.fillRect(x0 + 150, y0 + 176, 56, 30); g.fillStyle = '#5b6063'; for (let i = 0; i < 4; i++) g.fillRect(x0 + 155, y0 + 182 + i * 5, 46, 1); }
  }
  return { map: c, emi: e };
}
function facadeApt(rng) {
  const W = 1024, H = 512, c = makeCanvas(W, H), g = c.getContext('2d'), e = makeCanvas(W, H), ge = e.getContext('2d');
  g.fillStyle = '#ecebe6'; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  speckle(g, W, H, rng, 1200, 0.06); stains(g, W, H, rng, 16);
  for (let f = 0; f < 2; f++) for (let b = 0; b < 4; b++) {
    const x0 = b * 256, y0 = f * 256, lit = rng() < 0.4;
    g.fillStyle = '#fafafa'; g.fillRect(x0 + 24, y0 + 38, 208, 150);
    const gr = g.createLinearGradient(0, y0 + 46, 0, y0 + 180); gr.addColorStop(0, '#8fb0c4'); gr.addColorStop(1, '#4e6d82');
    g.fillStyle = gr; g.fillRect(x0 + 32, y0 + 46, 192, 134);
    g.fillStyle = '#fafafa'; g.fillRect(x0 + 126, y0 + 46, 4, 134);
    if (lit) { ge.fillStyle = rng() < 0.7 ? 'rgb(255,214,150)' : 'rgb(190,225,255)'; ge.fillRect(x0 + 32, y0 + 46, 192, 134); g.fillStyle = 'rgba(255,225,170,0.45)'; g.fillRect(x0 + 32, y0 + 46, 192, 134); }
    g.fillStyle = '#c9ccce'; g.fillRect(x0, y0 + 226, 256, 22);
    g.fillStyle = 'rgba(190,220,235,0.55)'; g.fillRect(x0 + 4, y0 + 198, 248, 28); g.fillStyle = '#e8eef0'; g.fillRect(x0 + 4, y0 + 198, 248, 3);
    if (rng() < 0.35) { g.fillStyle = '#d6d8d9'; g.fillRect(x0 + 168, y0 + 190, 64, 34); g.fillStyle = '#8b9093'; for (let i = 0; i < 5; i++) g.fillRect(x0 + 174, y0 + 196 + i * 5, 52, 1); }
  }
  return { map: c, emi: e };
}
/** Shopfront 6m x 3.6m. variant 0 shutter, 1 open shop w/ shelves, 2 open stall with hanging goods. */
function shopfront(rng, variant) {
  const W = 512, H = 256, c = makeCanvas(W, H), g = c.getContext('2d'), e = makeCanvas(W, H), ge = e.getContext('2d');
  g.fillStyle = '#d8d1c3'; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  g.fillStyle = '#3d3a36'; g.fillRect(0, 0, W, 54);                                                       // sign band backing
  if (variant === 0) {
    g.fillStyle = '#8f9498'; g.fillRect(20, 70, 472, 186); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 74; y < 256; y += 8) g.fillRect(20, y, 472, 2);
    for (let i = 0; i < 5; i++) { g.fillStyle = ['#e8d9a0', '#d98', '#9cd'][(rng() * 3) | 0]; g.fillRect(40 + rng() * 380, 90 + rng() * 120, 36, 50); }  // pasted posters
    speckle(g, W, H, rng, 500, 0.15);
  } else {
    g.fillStyle = '#251d16'; g.fillRect(20, 70, 472, 186);
    g.fillStyle = 'rgb(255,210,140)'; g.fillRect(24, 74, 464, 140); ge.fillStyle = 'rgb(255,190,110)'; ge.fillRect(24, 74, 464, 140);
    if (variant === 1) for (let r = 0; r < 3; r++) { g.fillStyle = '#6b4a2a'; g.fillRect(24, 110 + r * 44, 464, 5); for (let k = 0; k < 18; k++) { g.fillStyle = ['#d33', '#fc3', '#39c', '#3a6', '#e8e', '#fff'][(rng() * 6) | 0]; g.fillRect(30 + k * 25 + rng() * 5, 84 + r * 44, 14 + rng() * 6, 24); } }
    else { for (let k = 0; k < 16; k++) { g.fillStyle = ['#f2c200', '#e07b00', '#c33', '#7bb342'][(rng() * 4) | 0]; g.fillRect(30 + k * 28, 76, 9, 28 + rng() * 26); } g.fillStyle = '#7a5532'; g.fillRect(20, 200, 472, 56); g.fillStyle = '#5b3d22'; g.fillRect(20, 200, 472, 8); }
    g.fillStyle = '#4a3426'; g.fillRect(10, 56, 12, 200); g.fillRect(490, 56, 12, 200);
  }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 252, W, 4);
  return { map: c, emi: e };
}

const SIGNS = ['KIRANA STORES', 'MEDICAL', 'TAILOR', 'SWEET MART', 'MOBILE REPAIR', 'BHEL PURI', 'FRESH FRUITS', 'HARDWARE', 'STATIONERS', 'DR. MEHTA CLINIC', 'PRINTING PRESS', 'ELECTRICALS', 'FLOWERS', 'BAKERY', 'CYCLE REPAIR', 'JUICE CENTER', 'LAUNDRY', 'VADA PAV', 'UDUPI CAFE', 'SAHYADRI CHAWL', 'GUPTA HARDWARE', 'SATHE ACCOUNTING', 'KISHOR TAILORS', 'SHIVNERI ROAD', 'TIFFIN KITCHEN', 'CHAI', 'BOOK STALL', 'PHOTO STUDIO', 'JEWELLERS', 'GENERAL STORE', 'DESHMUKH PRESS', 'COLD DRINKS', 'PAAN SHOP', 'READYMADE', 'TEA & SNACKS', 'PHARMACY', 'SALON', 'OPTICIANS', 'ELECTRONICS', 'GRAINS',
  ...['AAJI NIWAS', 'RANADE HEIGHTS', 'MILL TERRACE', 'SEA VIEW APTS', 'CHITNIS ESTATES', 'GIRNI DATA CO-OP', 'SETH TRADING', 'FISH MARKET', 'FRESH CATCH', 'BHEL & CHAAT', 'MILL CANTEEN', 'CITY BUS DEPOT', 'LOGISTICS HUB', 'TEXTILE MART', 'COPY CENTRE', 'SAGAR CAFE', 'KINARA ROAD', 'GIRNI ROAD', 'ICE & COLD STORE', 'BOAT REPAIR', 'JOB BOARD', 'NEIGHBOURHOOD OFFICE']];
/** Signs that belong to the story districts: never picked at random for ordinary shops. */
export const STORY_SIGNS = ['AAJI NIWAS', 'RANADE HEIGHTS', 'MILL TERRACE', 'SEA VIEW APTS', 'CHITNIS ESTATES', 'GIRNI DATA CO-OP', 'SETH TRADING', 'FISH MARKET', 'FRESH CATCH', 'BHEL & CHAAT', 'MILL CANTEEN', 'CITY BUS DEPOT', 'LOGISTICS HUB', 'TEXTILE MART', 'COPY CENTRE', 'SAGAR CAFE', 'KINARA ROAD', 'GIRNI ROAD', 'ICE & COLD STORE', 'BOAT REPAIR', 'JOB BOARD', 'NEIGHBOURHOOD OFFICE'];
const SIGN_COLS = [['#b3261e', '#fff3d6'], ['#1f4e79', '#ffe08a'], ['#2e7d5b', '#ffffff'], ['#f2c200', '#1b1b1b'], ['#6a1b9a', '#ffe8a3'], ['#e07b00', '#ffffff'], ['#111111', '#ffd24d'], ['#ffffff', '#b3261e']];
export function signAtlas() {
  const cw = 256, ch = 64, cols = 8, rows = Math.ceil(SIGNS.length / cols), c = makeCanvas(cw * cols, ch * rows), g = c.getContext('2d');
  const cells = {};
  SIGNS.forEach((name, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, [bg, fg] = SIGN_COLS[i % SIGN_COLS.length];
    g.fillStyle = bg; g.fillRect(x, y, cw, ch); g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(x + 4, y + 4, cw - 8, ch - 8);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 30; g.font = `bold ${fs}px Arial, sans-serif`; while (g.measureText(name).width > cw - 24 && fs > 12) { fs -= 2; g.font = `bold ${fs}px Arial, sans-serif`; }
    g.fillText(name, x + cw / 2, y + ch / 2 + 2);
    cells[name] = { u0: x / c.width, u1: (x + cw) / c.width, v0: 1 - (y + ch) / c.height, v1: 1 - y / c.height };
  });
  return { canvas: c, cells, names: SIGNS };
}

function asphalt(rng) {
  const c = makeCanvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#3b3d40'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, rng, 9000, 0.18); speckle(g, 512, 512, rng, 3000, 0.07, false);
  for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(15,15,15,0.35)'; g.lineWidth = 1 + rng(); g.beginPath(); let x = rng() * 512, y = rng() * 512; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rng() - 0.5) * 60; y += (rng() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(25,25,25,0.22)'; g.beginPath(); g.ellipse(rng() * 512, rng() * 512, 30 + rng() * 50, 14 + rng() * 26, rng() * 3, 0, 7); g.fill(); }
  return c;
}
function paving(rng) {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#a9a398'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) { const k = rng() * 16 - 8; g.fillStyle = `rgb(${158 + k | 0},${154 + k | 0},${146 + k | 0})`; g.fillRect(x + 2, y + 2, 60, 60); }
  speckle(g, 256, 256, rng, 1600, 0.12); return c;
}
function ground(rng) {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#7a6f5f'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, rng, 5000, 0.2); speckle(g, 256, 256, rng, 1200, 0.1, false); return c;
}
function grass(rng) {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#7d8a4e'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${125 + rng() * 25 | 0},${112 + rng() * 25 | 0},${75 + rng() * 20 | 0},0.2)`; g.beginPath(); g.ellipse(rng() * 256, rng() * 256, 8 + rng() * 22, 5 + rng() * 14, rng() * 3, 0, 7); g.fill(); }
  speckle(g, 256, 256, rng, 4000, 0.15); return c;
}
function ballast(rng) {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#5d5a55'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = 70 + rng() * 80 | 0; g.fillStyle = `rgb(${v},${v - 3},${v - 8})`; g.fillRect(rng() * 256, rng() * 256, 2 + rng() * 4, 2 + rng() * 3); }
  return c;
}
function concrete(rng) {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#b6b1a7'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, rng, 2500, 0.14); stains(g, 256, 256, rng, 6);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 126, 256, 2); g.fillRect(126, 0, 2, 256); return c;
}
/** Mumbai-local-style coach side: cream body, red/blue bands, barred windows, doors. 8m x 3.4m */
function coach(rng) {
  const W = 1024, H = 430, c = makeCanvas(W, H), g = c.getContext('2d'), e = makeCanvas(W, H), ge = e.getContext('2d');
  g.fillStyle = '#e9e5d8'; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  g.fillStyle = '#1d4f91'; g.fillRect(0, 0, W, 52); g.fillStyle = '#b3261e'; g.fillRect(0, 352, W, 78); g.fillStyle = '#1b1b1b'; g.fillRect(0, 346, W, 6);
  for (let i = 0; i < 4; i++) {
    const x = 40 + i * 240; g.fillStyle = '#2c3a44'; g.fillRect(x, 90, 150, 130); g.fillStyle = '#8fa6b3'; g.fillRect(x + 6, 96, 138, 118);
    g.fillStyle = '#222'; for (let k = 1; k < 5; k++) g.fillRect(x + 6 + k * 27, 96, 3, 118); ge.fillStyle = 'rgba(255,240,200,0.55)'; ge.fillRect(x + 6, 96, 138, 118);
  }
  [[0, 40], [480 + 0, 0]].forEach(() => 0);
  for (const dx of [0, 497]) { g.fillStyle = '#7a1d18'; g.fillRect(dx + 10, 70, 20, 270); }
  speckle(g, W, H, rng, 2600, 0.12); stains(g, W, H, rng, 16);
  return { map: c, emi: e };
}
function wallplain(rng) {
  const c = makeCanvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#e4dccb'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, rng, 2400, 0.08); stains(g, 256, 256, rng, 3); return c;
}

export function makeTextures(rng) {
  const T = {};
  const pair = p => ({ map: canvasTexture(p.map, { aniso: 8 }), emi: canvasTexture(p.emi, { aniso: 4 }) });
  T.chawl = pair(facadeChawl(rng)); T.apt = pair(facadeApt(rng));
  T.shop = [0, 1, 2].map(v => pair(shopfront(rng, v)));
  T.coach = pair(coach(rng));
  const sa = signAtlas(); T.signs = { map: canvasTexture(sa.canvas, { repeat: false, aniso: 8 }), cells: sa.cells, names: sa.names };
  T.asphalt = canvasTexture(asphalt(rng), { aniso: 8 }); T.paving = canvasTexture(paving(rng), { aniso: 8 });
  T.ground = canvasTexture(ground(rng)); T.grass = canvasTexture(grass(rng)); T.ballast = canvasTexture(ballast(rng)); T.concrete = canvasTexture(concrete(rng)); T.wall = canvasTexture(wallplain(rng));
  return T;
}
