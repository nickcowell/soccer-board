// Soccer Diagram App v4.2.1
// Fix: stable Undo/Redo integrated cleanly (no patching), resolves blank render.
// Includes: Save/Load, Preset Formations, Curved Arrows + Handles, Goals, Penalty-arc clipping, Dashed tools, Vertical stripes, PNG export.

// --- Field constants ---
const FIELD_LENGTH = 105;
const FIELD_WIDTH  = 68;
const PEN_AREA_DEPTH = 16.5;
const PEN_AREA_WIDTH = 40.32;
const GOAL_AREA_DEPTH = 5.5;
const GOAL_AREA_WIDTH = 18.32;
const CENTER_CIRCLE_RADIUS = 9.15;
const PENALTY_MARK_DIST = 11;
const CORNER_ARC_RADIUS = 1;
const PENALTY_ARC_RADIUS = 9.15;
const GOAL_WIDTH = 7.32;
const GOAL_DEPTH = 2.0;

// --- Canvas & state ---
const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');

let tool = 'select';
let isMouseDown = false;
let selectedId = null;
let hoverId = null;
let shiftKey = false;
let altKey = false;

const objects = [];
const players = [];

// --- Undo/Redo ---
const undoStack = [];
const redoStack = [];
function snapshot() { return JSON.parse(JSON.stringify({ players, objects })); }
function updateUndoRedoButtons() {
  const u = document.getElementById('undoBtn');
  const r = document.getElementById('redoBtn');
  if (!u || !r) return;
  u.disabled = undoStack.length === 0;
  r.disabled = redoStack.length === 0;
}
function pushHistory(_label='') { undoStack.push(snapshot()); redoStack.length = 0; updateUndoRedoButtons(); }
function restoreState(state) {
  players.length = 0; objects.length = 0;
  state.players.forEach(p => players.push(p));
  state.objects.forEach(o => objects.push(o));
  selectedId = null; render(); updateUndoRedoButtons();
}
function undo() {
  if (undoStack.length === 0) return;
  const current = snapshot();
  const prev = undoStack.pop();
  redoStack.push(current);
  restoreState(prev);
}
function redo() {
  if (redoStack.length === 0) return;
  const current = snapshot();
  const next = redoStack.pop();
  undoStack.push(current);
  restoreState(next);
}

// --- Scaling with margin for goals ---
const totalWidthMeters = FIELD_LENGTH + 2*GOAL_DEPTH;
let scale = Math.min(canvas.width / totalWidthMeters, canvas.height / FIELD_WIDTH);
let origin = {
  x: (canvas.width - FIELD_LENGTH * scale) / 2,
  y: (canvas.height - FIELD_WIDTH * scale) / 2
};

// --- Utils ---
function m2pxX(m) { return origin.x + m * scale; }
function m2pxY(m) { return origin.y + m * scale; }
function px2mX(px) { return (px - origin.x) / scale; }
function px2mY(py) { return (py - origin.y) / scale; }
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function nextId() { return 'id_' + Math.random().toString(36).slice(2); }

// --- Formations ---
const formations = {
  '433': (side) => {
    const X = (v) => (side === 'A') ? v : FIELD_LENGTH - v;
    const Y = (v) => v;
    return [
      { role:'GK', num:1,  x:X(8),  y:Y(FIELD_WIDTH/2) },
      { role:'RB', num:2,  x:X(24), y:Y(FIELD_WIDTH - 10) },
      { role:'RCB',num:4,  x:X(22), y:Y(FIELD_WIDTH/2 + 8) },
      { role:'LCB',num:5,  x:X(22), y:Y(FIELD_WIDTH/2 - 8) },
      { role:'LB', num:3,  x:X(24), y:Y(10) },
      { role:'DM', num:6,  x:X(42), y:Y(FIELD_WIDTH/2) },
      { role:'AMR',num:8,  x:X(52), y:Y(FIELD_WIDTH/2 + 10) },
      { role:'AML',num:10, x:X(52), y:Y(FIELD_WIDTH/2 - 10) },
      { role:'RW', num:7,  x:X(72), y:Y(FIELD_WIDTH/2 + 16) },
      { role:'CF', num:9,  x:X(78), y:Y(FIELD_WIDTH/2) },
      { role:'LW', num:11, x:X(72), y:Y(FIELD_WIDTH/2 - 16) },
    ];
  },
  '4231': (side) => {
    const X = (v) => (side === 'A') ? v : FIELD_LENGTH - v;
    const Y = (v) => v;
    return [
      { role:'GK', num:1,  x:X(8),  y:Y(FIELD_WIDTH/2) },
      { role:'RB', num:2,  x:X(24), y:Y(FIELD_WIDTH - 10) },
      { role:'RCB',num:4,  x:X(22), y:Y(FIELD_WIDTH/2 + 8) },
      { role:'LCB',num:5,  x:X(22), y:Y(FIELD_WIDTH/2 - 8) },
      { role:'LB', num:3,  x:X(24), y:Y(10) },
      { role:'DMR',num:6,  x:X(40), y:Y(FIELD_WIDTH/2 + 6) },
      { role:'DML',num:8,  x:X(40), y:Y(FIELD_WIDTH/2 - 6) },
      { role:'AMR',num:7,  x:X(58), y:Y(FIELD_WIDTH/2 + 12) },
      { role:'AMC',num:10, x:X(58), y:Y(FIELD_WIDTH/2) },
      { role:'AML',num:11, x:X(58), y:Y(FIELD_WIDTH/2 - 12) },
      { role:'CF', num:9,  x:X(78), y:Y(FIELD_WIDTH/2) },
    ];
  },
  '352': (side) => {
    const X = (v) => (side === 'A') ? v : FIELD_LENGTH - v;
    const Y = (v) => v;
    return [
      { role:'GK', num:1,  x:X(8),  y:Y(FIELD_WIDTH/2) },
      { role:'RCB',num:2,  x:X(22), y:Y(FIELD_WIDTH/2 + 12) },
      { role:'CB', num:4,  x:X(22), y:Y(FIELD_WIDTH/2) },
      { role:'LCB',num:5,  x:X(22), y:Y(FIELD_WIDTH/2 - 12) },
      { role:'RWB',num:7,  x:X(36), y:Y(FIELD_WIDTH - 8) },
      { role:'LWB',num:11, x:X(36), y:Y(8) },
      { role:'DM', num:6,  x:X(42), y:Y(FIELD_WIDTH/2) },
      { role:'AMR',num:8,  x:X(56), y:Y(FIELD_WIDTH/2 + 10) },
      { role:'AML',num:10, x:X(56), y:Y(FIELD_WIDTH/2 - 10) },
      { role:'ST1',num:9,  x:X(76), y:Y(FIELD_WIDTH/2 + 8) },
      { role:'ST2',num:3,  x:X(76), y:Y(FIELD_WIDTH/2 - 8) },
    ];
  },
  '442': (side) => {
    const X = (v) => (side === 'A') ? v : FIELD_LENGTH - v;
    const Y = (v) => v;
    return [
      { role:'GK', num:1,  x:X(8),  y:Y(FIELD_WIDTH/2) },
      { role:'RB', num:2,  x:X(24), y:Y(FIELD_WIDTH - 10) },
      { role:'RCB',num:4,  x:X(22), y:Y(FIELD_WIDTH/2 + 8) },
      { role:'LCB',num:5,  x:X(22), y:Y(FIELD_WIDTH/2 - 8) },
      { role:'LB', num:3,  x:X(24), y:Y(10) },
      { role:'RM', num:7,  x:X(48), y:Y(FIELD_WIDTH - 12) },
      { role:'RCM',num:8,  x:X(46), y:Y(FIELD_WIDTH/2 + 6) },
      { role:'LCM',num:6,  x:X(46), y:Y(FIELD_WIDTH/2 - 6) },
      { role:'LM', num:11, x:X(48), y:Y(12) },
      { role:'ST1',num:9,  x:X(74), y:Y(FIELD_WIDTH/2 + 8) },
      { role:'ST2',num:10, x:X(74), y:Y(FIELD_WIDTH/2 - 8) },
    ];
  },
};

function applyFormation(team, code) {
  const layout = formations[code](team);
  // remove existing team players
  for (let i = players.length - 1; i >= 0; i--) {
    if (players[i].team === team) players.splice(i, 1);
  }
  const color = (team === 'A') ? '#2f77ff' : '#ff3b30';
  const gkColor = (team === 'A') ? '#2ecc71' : '#ffd60a';
  layout.forEach(p => {
    players.push({
      id: nextId(),
      type: 'player',
      team,
      role: p.role,
      num: p.num,
      x: p.x, y: p.y,
      radius: 0.95,
      color: (p.role === 'GK') ? gkColor : color,
    });
  });
  render();
  pushHistory('apply formation ' + team + ' ' + code);
}

// --- Init players ---
function initPlayers() {
  players.length = 0;
  applyFormation('A', '433');
  applyFormation('B', '433');
}

// --- Pitch drawing ---
function drawPitch() {
  ctx.save();
  // grass
  ctx.fillStyle = '#146b1e';
  ctx.fillRect(origin.x, origin.y, FIELD_LENGTH*scale, FIELD_WIDTH*scale);
  // stripes vertical
  const stripes = 8;
  const stripeL = (FIELD_LENGTH / stripes) * scale;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#155f1b' : '#146b1e';
    ctx.fillRect(origin.x + i*stripeL, origin.y, stripeL, FIELD_WIDTH*scale);
  }
  // boundaries
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.strokeRect(origin.x, origin.y, FIELD_LENGTH*scale, FIELD_WIDTH*scale);
  // halfway
  ctx.beginPath();
  ctx.moveTo(m2pxX(FIELD_LENGTH/2), m2pxY(0));
  ctx.lineTo(m2pxX(FIELD_LENGTH/2), m2pxY(FIELD_WIDTH));
  ctx.stroke();
  // center circle + spot
  ctx.beginPath();
  ctx.arc(m2pxX(FIELD_LENGTH/2), m2pxY(FIELD_WIDTH/2), CENTER_CIRCLE_RADIUS*scale, 0, Math.PI*2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(m2pxX(FIELD_LENGTH/2), m2pxY(FIELD_WIDTH/2), 0.2*scale, 0, Math.PI*2);
  ctx.fillStyle = '#fff'; ctx.fill();
  // areas
  drawEnds(true);
  drawEnds(false);
  // goals
  drawGoals();
  // corners
  drawCornerArc(0, 0);
  drawCornerArc(0, FIELD_WIDTH);
  drawCornerArc(FIELD_LENGTH, 0);
  drawCornerArc(FIELD_LENGTH, FIELD_WIDTH);
  ctx.restore();
}

function drawEnds(left) {
  const x0 = left ? 0 : FIELD_LENGTH;
  const sign = left ? 1 : -1;
  const paY = (FIELD_WIDTH - PEN_AREA_WIDTH)/2;

  rectLine(x0, paY, PEN_AREA_DEPTH*sign, PEN_AREA_WIDTH);
  rectLine(x0, (FIELD_WIDTH-GOAL_AREA_WIDTH)/2, GOAL_AREA_DEPTH*sign, GOAL_AREA_WIDTH);

  const pmx = x0 + sign * PENALTY_MARK_DIST;
  const pmy = FIELD_WIDTH/2;
  ctx.beginPath();
  ctx.arc(m2pxX(pmx), m2pxY(pmy), 0.2*scale, 0, Math.PI*2);
  ctx.fillStyle = '#fff'; ctx.fill();

  // penalty arc outside the box
  const paR = PENALTY_ARC_RADIUS;
  const boxEdgeX = x0 + sign * PEN_AREA_DEPTH;
  let cosT = (boxEdgeX - pmx)/paR;
  cosT = Math.max(-1, Math.min(1, cosT));
  const t = Math.acos(cosT);
  const start = left ? -t : Math.PI - t;
  const end   = left ?  t : Math.PI + t;

  const arcPath = new Path2D();
  arcPath.arc(m2pxX(pmx), m2pxY(pmy), paR*scale, start, end);

  const paXpx1 = m2pxX(Math.min(x0, x0 + PEN_AREA_DEPTH*sign));
  const paXpx2 = m2pxX(Math.max(x0, x0 + PEN_AREA_DEPTH*sign));
  const paYpx1 = m2pxY(paY);
  const paYpx2 = m2pxY(paY + PEN_AREA_WIDTH);
  const paPx = Math.min(paXpx1, paXpx2);
  const paPy = Math.min(paYpx1, paYpx2);
  const paPw = Math.abs(paXpx2 - paXpx1);
  const paPh = Math.abs(paYpx2 - paYpx1);

  ctx.save();
  ctx.beginPath();
  ctx.rect(origin.x, origin.y, FIELD_LENGTH*scale, FIELD_WIDTH*scale);
  ctx.rect(paPx, paPy, paPw, paPh);
  ctx.clip('evenodd');
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.stroke(arcPath);
  ctx.restore();
}

function rectLine(x, y, w, h) {
  const x1 = m2pxX(x);
  const y1 = m2pxY(y);
  const x2 = m2pxX(x + w);
  const y2 = m2pxY(y + h);
  ctx.strokeRect(Math.min(x1,x2), Math.min(y1,y2), Math.abs(x2-x1), Math.abs(y2-y1));
}

function drawCornerArc(xm, ym) {
  const cx = m2pxX(xm);
  const cy = m2pxY(ym);
  const r = CORNER_ARC_RADIUS * scale;
  let start = 0, end = 0;
  if (xm === 0 && ym === 0) { start = 0; end = Math.PI/2; }
  else if (xm === 0 && ym === FIELD_WIDTH) { start = -Math.PI/2; end = 0; }
  else if (xm === FIELD_LENGTH && ym === 0) { start = Math.PI/2; end = Math.PI; }
  else { start = Math.PI; end = Math.PI*1.5; }
  ctx.beginPath(); ctx.arc(cx, cy, r, start, end); ctx.strokeStyle = '#fff'; ctx.stroke();
}

function drawGoals() {
  const yTop = (FIELD_WIDTH/2) - (GOAL_WIDTH/2);
  function goalRect(xStartMeters, depthMeters) {
    const x = m2pxX(xStartMeters);
    const y = m2pxY(yTop);
    const w = depthMeters * scale;
    const h = (GOAL_WIDTH) * scale;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 6; ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 2;
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.strokeRect(x, y, w, h);
    ctx.shadowColor = 'transparent'; ctx.globalAlpha = 0.4; ctx.lineWidth = 1;
    const step = Math.max(0.5 * scale, 6);
    for (let xx = x + step; xx < x + w - 1; xx += step) { ctx.beginPath(); ctx.moveTo(xx, y+1); ctx.lineTo(xx, y+h-1); ctx.stroke(); }
    for (let yy = y + step; yy < y + h - 1; yy += step) { ctx.beginPath(); ctx.moveTo(x+1, yy); ctx.lineTo(x+w-1, yy); ctx.stroke(); }
    ctx.restore();
  }
  goalRect(-GOAL_DEPTH, GOAL_DEPTH);
  goalRect(FIELD_LENGTH, GOAL_DEPTH);
}

// --- Objects & players drawing ---
function drawPlayers() {
  players.forEach(p => {
    const x = m2pxX(p.x), y = m2pxY(p.y);
    ctx.beginPath();
    ctx.arc(x, y, p.radius*scale, 0, Math.PI*2);
    ctx.fillStyle = p.color; ctx.fill();
    ctx.lineWidth = (p.id === selectedId) ? 3 : 1.6;
    ctx.strokeStyle = (p.id === selectedId) ? '#fffb' : '#0008'; ctx.stroke();

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = `${Math.max(10, Math.round(p.radius*scale*1.4))}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(String(p.num), x, y);
    ctx.fillText(String(p.num), x, y);
    ctx.restore();
  });
}

function drawObjects() {
  objects.forEach(o => {
    switch(o.kind) {
      case 'cone': drawCone(o); break;
      case 'ball': drawBall(o); break;
      case 'line': drawLine(o, false); break;
      case 'dashedLine': drawLine(o, true); break;
      case 'arrow': drawArrow(o, false); break;
      case 'dashedArrow': drawArrow(o, true); break;
      case 'curveArrow': drawCurveArrow(o); break;
      case 'circle': drawCircle(o); break;
      case 'rect': drawRect(o); break;
    }
    if (o.id === selectedId) {
      const bb = getObjectBoundingBox(o);
      ctx.save(); ctx.setLineDash([6,4]); ctx.strokeStyle = '#fffb'; ctx.lineWidth = 2;
      ctx.strokeRect(bb.x, bb.y, bb.w, bb.h); ctx.restore();
    }
  });
}

function drawCone(o) {
  const x = m2pxX(o.x), y = m2pxY(o.y), r = o.size * scale;
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r*0.9, y + r*0.6); ctx.lineTo(x - r*0.9, y + r*0.6);
  ctx.closePath(); ctx.fillStyle = '#ff7f11'; ctx.fill(); ctx.strokeStyle = '#0008'; ctx.stroke();
}
function drawBall(o) {
  const x = m2pxX(o.x), y = m2pxY(o.y), r = o.size * scale;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fillStyle = '#fafafa'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.stroke();
}
function drawLine(o, dashed) {
  ctx.save(); if (dashed) ctx.setLineDash([12, 10]);
  ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#ffffff';
  const a = { x: m2pxX(o.x1), y: m2pxY(o.y1) }, b = { x: m2pxX(o.x2), y: m2pxY(o.y2) };
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
}
function drawArrow(o, dashed) {
  drawLine(o, dashed);
  const a = { x: m2pxX(o.x1), y: m2pxY(o.y1) }, b = { x: m2pxX(o.x2), y: m2pxY(o.y2) };
  const angle = Math.atan2(b.y - a.y, b.x - a.x), headLen = 14;
  ctx.save(); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - headLen * Math.cos(angle - Math.PI/6), b.y - headLen * Math.sin(angle - Math.PI/6));
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - headLen * Math.cos(angle + Math.PI/6), b.y - headLen * Math.sin(angle + Math.PI/6));
  ctx.stroke(); ctx.restore();
}
function drawCurveArrow(o) {
  // Ensure control point
  if (typeof o.cx !== 'number' || typeof o.cy !== 'number') {
    const mx = (o.x1 + o.x2)/2, my = (o.y1 + o.y2)/2;
    const dx = o.x2 - o.x1, dy = o.y2 - o.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy/len, ny = dx/len;
    const bulge = (o.curv || 0.25) * len * 0.5;
    o.cx = mx + nx * bulge; o.cy = my + ny * bulge;
  }
  const a = { x: m2pxX(o.x1), y: m2pxY(o.y1) };
  const c = { x: m2pxX(o.cx), y: m2pxY(o.cy) };
  const b = { x: m2pxX(o.x2), y: m2pxY(o.y2) };

  ctx.save();
  ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(c.x, c.y, b.x, b.y); ctx.stroke();

  // Arrowhead tangent at end
  const t = 0.999;
  const dx = 2*(1-t)*(c.x - a.x) + 2*t*(b.x - c.x);
  const dy = 2*(1-t)*(c.y - a.y) + 2*t*(b.y - c.y);
  const angle = Math.atan2(dy, dx);
  const headLen = 14;
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - headLen * Math.cos(angle - Math.PI/6), b.y - headLen * Math.sin(angle - Math.PI/6));
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - headLen * Math.cos(angle + Math.PI/6), b.y - headLen * Math.sin(angle + Math.PI/6));
  ctx.stroke();
  ctx.restore();

  // Handles if selected
  if (o.id === selectedId) {
    const r = 7;
    ctx.save();
    // guide lines
    ctx.setLineDash([6,4]); ctx.strokeStyle = '#ffffff88';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
    // dots
    function dot(ptx, pty, fill) {
      ctx.beginPath(); ctx.arc(ptx, pty, r, 0, Math.PI*2);
      ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#0009'; ctx.stroke();
    }
    dot(a.x, a.y, '#3ba1ff'); // start
    dot(c.x, c.y, '#ffd60a'); // control
    dot(b.x, b.y, '#ff6b6b'); // end
    ctx.restore();
  }
}
function drawCircle(o) { ctx.beginPath(); ctx.arc(m2pxX(o.x), m2pxY(o.y), o.r * scale, 0, Math.PI*2); ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke(); }
function drawRect(o) { const x1 = m2pxX(o.x1), y1 = m2pxY(o.y1), x2 = m2pxX(o.x2), y2 = m2pxY(o.y2); ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.strokeRect(Math.min(x1,x2), Math.min(y1,y2), Math.abs(x2-x1), Math.abs(y2-y1)); }

function getObjectBoundingBox(o) {
  switch(o.kind) {
    case 'cone': {
      const x = m2pxX(o.x), y = m2pxY(o.y), r = o.size*scale; return { x: x - r, y: y - r, w: 2*r, h: 2*r };
    }
    case 'ball': {
      const x = m2pxX(o.x), y = m2pxY(o.y), r = o.size*scale; return { x: x - r, y: y - r, w: 2*r, h: 2*r };
    }
    case 'circle': {
      const x = m2pxX(o.x), y = m2pxY(o.y), r = o.r*scale; return { x: x - r, y: y - r, w: 2*r, h: 2*r };
    }
    case 'curveArrow': {
      const x1 = m2pxX(o.x1), y1 = m2pxY(o.y1), x2 = m2pxX(o.x2), y2 = m2pxY(o.y2), xc = m2pxX(o.cx ?? o.x1), yc = m2pxY(o.cy ?? o.y1);
      const minX = Math.min(x1, x2, xc), maxX = Math.max(x1, x2, xc);
      const minY = Math.min(y1, y2, yc), maxY = Math.max(y1, y2, yc);
      return { x: minX-8, y: minY-8, w: (maxX-minX)+16, h: (maxY-minY)+16 };
    }
    default: {
      const x1 = m2pxX(o.x1), y1 = m2pxY(o.y1), x2 = m2pxX(o.x2), y2 = m2pxY(o.y2);
      return { x: Math.min(x1,x2)-6, y: Math.min(y1,y2)-6, w: Math.abs(x2-x1)+12, h: Math.abs(y2-y1)+12 };
    }
  }
}

// --- Hit-testing ---
function hitTestPlayer(pt) {
  let hit = null, minD = Infinity;
  players.forEach(p => {
    const d = distance({x: m2pxX(p.x), y: m2pxY(p.y)}, pt);
    if (d <= p.radius*scale + 6 && d < minD) { hit = p; minD = d; }
  });
  return hit;
}
function hitTestObject(pt) {
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i]; const bb = getObjectBoundingBox(o);
    if (pt.x >= bb.x && pt.x <= bb.x + bb.w && pt.y >= bb.y && pt.y <= bb.y + bb.h) return o;
  }
  return null;
}

// --- Interaction ---
let dragOffset = null;
let draggingId = null;
let creationObj = null;
let dragHandle = null; // 'start'|'control'|'end' for curveArrow

function hitCurveHandles(o, pt) {
  const a = { x: m2pxX(o.x1), y: m2pxY(o.y1) };
  const b = { x: m2pxX(o.x2), y: m2pxY(o.y2) };
  const c = { x: m2pxX(o.cx ?? o.x1), y: m2pxY(o.cy ?? o.y1) };
  const th = 12;
  function near(p){ return Math.hypot(pt.x - p.x, pt.y - p.y) <= th; }
  if (near(a)) return 'start';
  if (near(c)) return 'control';
  if (near(b)) return 'end';
  return null;
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  isMouseDown = true;
  const pt = { x: e.offsetX, y: e.offsetY };

  if (tool === 'select') {
    const p = hitTestPlayer(pt);
    if (p) {
      selectedId = p.id; draggingId = p.id; dragHandle = null;
      dragOffset = { dx: px2mX(pt.x) - p.x, dy: px2mY(pt.y) - p.y }; render(); return;
    }
    const o = hitTestObject(pt);
    if (o) {
      selectedId = o.id; draggingId = o.id; dragHandle = null;
      if (o.kind === 'curveArrow') {
        const h = hitCurveHandles(o, pt);
        if (h) { dragHandle = h; render(); return; }
      }
      const bb = getObjectBoundingBox(o);
      dragOffset = { dx: (pt.x - bb.x) / scale, dy: (pt.y - bb.y) / scale }; render(); return;
    }
    selectedId = null; draggingId = null; dragHandle = null;
  } else {
    const mx = px2mX(pt.x), my = px2mY(pt.y);
    switch(tool) {
      case 'cone': objects.push({ id: nextId(), kind: 'cone', x: mx, y: my, size: 0.6 }); selectedId = objects[objects.length-1].id; break;
      case 'ball': objects.push({ id: nextId(), kind: 'ball', x: mx, y: my, size: 0.5 }); selectedId = objects[objects.length-1].id; break;
      case 'circle': creationObj = { id: nextId(), kind: 'circle', x: mx, y: my, r: 0.5 }; objects.push(creationObj); selectedId = creationObj.id; break;
      case 'rect': creationObj = { id: nextId(), kind: 'rect', x1: mx, y1: my, x2: mx, y2: my }; objects.push(creationObj); selectedId = creationObj.id; break;
      case 'line': creationObj = { id: nextId(), kind: 'line', x1: mx, y1: my, x2: mx, y2: my }; objects.push(creationObj); selectedId = creationObj.id; break;
      case 'dashedLine': creationObj = { id: nextId(), kind: 'dashedLine', x1: mx, y1: my, x2: mx, y2: my }; objects.push(creationObj); selectedId = creationObj.id; break;
      case 'arrow': creationObj = { id: nextId(), kind: 'arrow', x1: mx, y1: my, x2: mx, y2: my }; objects.push(creationObj); selectedId = creationObj.id; break;
      case 'dashedArrow': creationObj = { id: nextId(), kind: 'dashedArrow', x1: mx, y1: my, x2: mx, y2: my }; objects.push(creationObj); selectedId = creationObj.id; break;
      case 'curveArrow': {
        const obj = { id: nextId(), kind: 'curveArrow', x1: mx, y1: my, x2: mx, y2: my, curv: altKey ? 0.4 : 0.25 };
        obj.cx = mx; obj.cy = my; // will update on move
        creationObj = obj; objects.push(creationObj); selectedId = creationObj.id; break;
      }
    }
  }
  render();
});

canvas.addEventListener('pointermove', (e) => {
  const pt = { x: e.offsetX, y: e.offsetY };
  if (!isMouseDown) {
    const hp = hitTestPlayer(pt), ho = hitTestObject(pt);
    hoverId = hp ? hp.id : (ho ? ho.id : null);
    canvas.style.cursor = hoverId ? 'pointer' : 'default'; return;
  }

  if (tool === 'select') {
    if (!draggingId) return;
    const pIdx = players.findIndex(p => p.id === draggingId);
    if (pIdx >= 0) {
      const p = players[pIdx];
      let mx = px2mX(pt.x) - dragOffset.dx, my = px2mY(pt.y) - dragOffset.dy;
      mx = Math.max(0.5, Math.min(FIELD_LENGTH - 0.5, mx));
      my = Math.max(0.5, Math.min(FIELD_WIDTH - 0.5, my));
      p.x = mx; p.y = my; render(); return;
    }
    const oIdx = objects.findIndex(o => o.id === draggingId);
    if (oIdx >= 0) {
      const o = objects[oIdx];
      if (o.kind === 'curveArrow' && dragHandle) {
        const mx = px2mX(pt.x), my = px2mY(pt.y);
        if (dragHandle === 'start') { o.x1 = mx; o.y1 = my; }
        else if (dragHandle === 'end') { o.x2 = mx; o.y2 = my; }
        else if (dragHandle === 'control') { o.cx = mx; o.cy = my; }
        render(); return;
      }
      const bb = getObjectBoundingBox(o);
      const dx = (pt.x - (bb.x + (dragOffset.dx*scale))) / scale;
      const dy = (pt.y - (bb.y + (dragOffset.dy*scale))) / scale;
      switch(o.kind) {
        case 'cone': case 'ball': o.x += dx; o.y += dy; break;
        case 'circle': o.x += dx; o.y += dy; break;
        case 'rect': o.x1 += dx; o.y1 += dy; o.x2 += dx; o.y2 += dy; break;
        default: o.x1 += dx; o.y1 += dy; o.x2 += dx; o.y2 += dy; break;
      }
      render(); return;
    }
  } else if (creationObj) {
    const mx = px2mX(pt.x), my = px2mY(pt.y);
    if (creationObj.kind === 'circle') {
      const rx = mx - creationObj.x, ry = my - creationObj.y;
      creationObj.r = Math.max(0.2, Math.hypot(rx, ry));
    } else {
      if (shiftKey && creationObj.kind !== 'curveArrow') {
        const dx = mx - creationObj.x1, dy = my - creationObj.y1;
        if (Math.abs(dx) > Math.abs(dy)) { creationObj.x2 = creationObj.x1 + dx; creationObj.y2 = creationObj.y1; }
        else { creationObj.x2 = creationObj.x1; creationObj.y2 = creationObj.y1 + dy; }
      } else {
        creationObj.x2 = mx; creationObj.y2 = my;
        if (creationObj.kind === 'curveArrow') {
          creationObj.curv = altKey ? 0.4 : 0.25;
          const midx = (creationObj.x1 + creationObj.x2)/2;
          const midy = (creationObj.y1 + creationObj.y2)/2;
          const dx = creationObj.x2 - creationObj.x1, dy = creationObj.y2 - creationObj.y1;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy/len, ny = dx/len;
          const bulge = (creationObj.curv) * len * 0.5;
          creationObj.cx = midx + nx * bulge;
          creationObj.cy = midy + ny * bulge;
        }
      }
    }
    render();
  }
});

canvas.addEventListener('pointerup', () => {
  isMouseDown = false;
  if (draggingId || creationObj || dragHandle) { pushHistory('pointer edit'); }
  draggingId = null; creationObj = null; dragHandle = null;
});

document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (mod && e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); redo(); return; }

  if (e.key === 'Shift') shiftKey = true;
  if (e.key === 'Alt') altKey = true;
  if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
    const pIdx = players.findIndex(p => p.id === selectedId);
    if (pIdx >= 0) { players.splice(pIdx, 1); selectedId = null; render(); pushHistory('delete player'); return; }
    const oIdx = objects.findIndex(o => o.id === selectedId);
    if (oIdx >= 0) { objects.splice(oIdx, 1); selectedId = null; render(); pushHistory('delete object'); return; }
  }
  if (e.key.toLowerCase() === 'v') setTool('select');
});
document.addEventListener('keyup', (e) => { if (e.key === 'Shift') shiftKey = false; if (e.key === 'Alt') altKey = false; });

// Toolbar
const toolbar = document.querySelector('.toolbar');
toolbar.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tool]'); if (!btn) return;
  setTool(btn.getAttribute('data-tool'));
});
function setTool(name) {
  tool = name;
  document.querySelectorAll('.toolbar button[data-tool]').forEach(b => b.classList.toggle('active', b.getAttribute('data-tool') === tool));
}

// Export PNG
document.getElementById('exportBtn').addEventListener('click', () => {
  const off = document.createElement('canvas'); off.width = canvas.width; off.height = canvas.height;
  const octx = off.getContext('2d');
  const bg = getComputedStyle(document.body).backgroundColor || '#0e1621';
  octx.fillStyle = bg; octx.fillRect(0, 0, off.width, off.height);
  octx.drawImage(canvas, 0, 0);
  const url = off.toDataURL('image/png');
  const a = document.createElement('a'); a.href = url; a.download = 'soccer-diagram.png'; a.click();
});

// Save/Load
document.getElementById('saveBtn').addEventListener('click', () => {
  const data = { players, objects };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'soccer-layout.json'; a.click();
  URL.revokeObjectURL(url);
});
document.getElementById('loadBtn').addEventListener('click', () => { document.getElementById('fileInput').click(); });
document.getElementById('fileInput').addEventListener('change', (e) => {
  const file = e.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (Array.isArray(data.players) && Array.isArray(data.objects)) {
        players.length = 0; objects.length = 0;
        data.players.forEach(p => players.push(p));
        data.objects.forEach(o => objects.push(o));
        selectedId = null; render(); pushHistory('load');
      } else { alert('Invalid layout file.'); }
    } catch (err) { alert('Could not load layout: ' + err.message); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

// Formation controls
document.getElementById('applyBlue').addEventListener('click', () => {
  const code = document.getElementById('formationSelect').value;
  applyFormation('A', code);
});
document.getElementById('applyRed').addEventListener('click', () => {
  const code = document.getElementById('formationSelect').value;
  applyFormation('B', code);
});

function render() { ctx.clearRect(0, 0, canvas.width, canvas.height); drawPitch(); drawObjects(); drawPlayers(); updateUndoRedoButtons(); }

// Boot
initPlayers(); render(); pushHistory('init'); updateUndoRedoButtons();

// Hook buttons (after boot to ensure they exist)
document.getElementById('undoBtn').addEventListener('click', undo);
document.getElementById('redoBtn').addEventListener('click', redo);
