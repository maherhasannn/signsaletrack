import { phaseAt } from "./clock";

/**
 * Draws the worker check-in app onto a 2D canvas (used as the 3D phone's screen texture).
 * Coordinates are in a 390×844 "points" space scaled to the canvas.
 */
const W = 390;
const H = 844;
const ORANGE = "#ea580c";
const ORANGE_SOFT = "#ffedd5";
const INK = "#0f172a";
const MUTED = "#64748b";
const GREEN = "#059669";

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function font(ctx: CanvasRenderingContext2D, size: number, weight = 600) {
  ctx.font = `${weight} ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
}

function check(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, progress = 1) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = r * 0.28;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const p = ease(progress);
  const a = { x: cx - r * 0.45, y: cy + r * 0.02 };
  const b = { x: cx - r * 0.1, y: cy + r * 0.38 };
  const c = { x: cx + r * 0.5, y: cy - r * 0.35 };
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  if (p < 0.4) {
    const k = p / 0.4;
    ctx.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
  } else {
    ctx.lineTo(b.x, b.y);
    const k = (p - 0.4) / 0.6;
    ctx.lineTo(b.x + (c.x - b.x) * k, b.y + (c.y - b.y) * k);
  }
  ctx.stroke();
  ctx.restore();
}

function header(ctx: CanvasRenderingContext2D, step: number) {
  // status bar
  font(ctx, 15, 600);
  ctx.fillStyle = INK;
  ctx.fillText("11:02", 34, 34);
  ctx.fillRect(330, 24, 22, 11);
  ctx.fillRect(353, 27, 2, 5);
  // app bar
  font(ctx, 20, 800);
  ctx.fillStyle = INK;
  ctx.fillText("Sign", 24, 92);
  let x = 24 + ctx.measureText("Sign").width;
  ctx.fillStyle = ORANGE;
  ctx.fillText("Sale", x, 92);
  x += ctx.measureText("Sale").width;
  ctx.fillStyle = INK;
  ctx.fillText("Track", x, 92);
  rr(ctx, 300, 72, 66, 28, 14);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  font(ctx, 12, 600);
  ctx.fillStyle = INK;
  ctx.fillText("Español", 310, 91);

  // shift card
  ctx.save();
  ctx.shadowColor = "rgba(15,23,42,0.08)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  rr(ctx, 20, 114, 350, 104, 18);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();
  font(ctx, 11, 700);
  ctx.fillStyle = MUTED;
  ctx.fillText("TODAY'S SHIFT", 38, 140);
  font(ctx, 19, 700);
  ctx.fillStyle = INK;
  ctx.fillText("Pool City #1290", 38, 166);
  font(ctx, 13, 500);
  ctx.fillStyle = MUTED;
  ctx.fillText("610 Chauvet Dr · 11am–4pm", 38, 188);
  rr(ctx, 38, 196, 120, 14, 4);
  ctx.fillStyle = ORANGE_SOFT;
  ctx.fill();
  font(ctx, 10, 700);
  ctx.fillStyle = "#c2410c";
  ctx.fillText("SIGN: UP TO 50% OFF", 44, 207);

  // progress
  for (let i = 0; i < 4; i++) {
    rr(ctx, 20 + i * 89, 236, 81, 6, 3);
    ctx.fillStyle = i < step ? ORANGE : "#e2e8f0";
    ctx.fill();
  }
}

function viewfinder(ctx: CanvasRenderingContext2D, t: number, label: string, subject: "sheet" | "signs", flashAt: number) {
  font(ctx, 11, 700);
  ctx.fillStyle = MUTED;
  ctx.fillText(subject === "sheet" ? "STEP 2 OF 4" : "STEP 3 OF 4", 24, 272);
  font(ctx, 17, 700);
  ctx.fillStyle = INK;
  ctx.fillText(label, 24, 296);

  const x = 20, y = 312, w = 350, h = 420;
  ctx.save();
  rr(ctx, x, y, w, h, 22);
  ctx.clip();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#1e293b");
  g.addColorStop(1, "#334155");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  const wob = Math.sin(t * 2.2) * 3;
  ctx.translate(x + w / 2 + wob, y + h / 2 + Math.cos(t * 1.7) * 2);
  if (subject === "sheet") {
    ctx.rotate(-0.06);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-110, -150, 220, 290);
    ctx.fillStyle = "#0f172a";
    font(ctx, 14, 800);
    ctx.fillText("SIGN-IN SHEET", -90, -118);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(-92, -88 + i * 26);
      ctx.lineTo(92, -88 + i * 26);
      ctx.stroke();
    }
    ctx.strokeStyle = "#1d4ed8";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-88, -96 + i * 26);
      ctx.bezierCurveTo(-60, -110 + i * 26, -30, -84 + i * 26, 10 + i * 8, -98 + i * 26);
      ctx.stroke();
    }
  } else {
    ctx.rotate(0.05);
    ctx.fillStyle = ORANGE;
    rr(ctx, -130, -90, 260, 170, 10);
    ctx.fill();
    ctx.fillStyle = "#fff";
    font(ctx, 26, 900);
    ctx.textAlign = "center";
    ctx.fillText("STORE CLOSING", 0, -30);
    font(ctx, 40, 900);
    ctx.fillText("UP TO 50%", 0, 20);
    font(ctx, 18, 800);
    ctx.fillText("EVERYTHING MUST GO", 0, 56);
    ctx.textAlign = "left";
    ctx.fillStyle = "#78350f";
    ctx.fillRect(-6, 80, 12, 120);
  }
  ctx.restore();

  // corner brackets
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 3;
  const m = 26, L = 26;
  for (const [cx, cy, sx, sy] of [[x + m, y + m, 1, 1], [x + w - m, y + m, -1, 1], [x + m, y + h - m, 1, -1], [x + w - m, y + h - m, -1, -1]] as const) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + L * sy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + L * sx, cy);
    ctx.stroke();
  }
  // GPS chip inside viewfinder
  rr(ctx, x + 16, y + h - 46, 142, 28, 14);
  ctx.fillStyle = "rgba(15,23,42,0.6)";
  ctx.fill();
  ctx.fillStyle = "#4ade80";
  ctx.beginPath();
  ctx.arc(x + 32, y + h - 32, 4, 0, Math.PI * 2);
  ctx.fill();
  font(ctx, 11, 600);
  ctx.fillStyle = "#fff";
  ctx.fillText("GPS ±8 m · live", x + 42, y + h - 28);

  // shutter
  const pressed = t > flashAt - 0.25 && t < flashAt;
  ctx.beginPath();
  ctx.arc(W / 2, 780, 30, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, 780, pressed ? 18 : 22, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();

  // flash
  if (t > flashAt && t < flashAt + 0.45) {
    ctx.fillStyle = `rgba(255,255,255,${1 - (t - flashAt) / 0.45})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function gps(ctx: CanvasRenderingContext2D, t: number) {
  font(ctx, 11, 700);
  ctx.fillStyle = MUTED;
  ctx.fillText("STEP 4 OF 4", 24, 272);
  font(ctx, 17, 700);
  ctx.fillStyle = INK;
  ctx.fillText("Confirming your location", 24, 296);

  const x = 20, y = 312, w = 350, h = 420;
  ctx.save();
  rr(ctx, x, y, w, h, 22);
  ctx.clip();
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(x, y, w, h);
  // streets
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 16;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x - 20, y + 40 + i * 95);
    ctx.lineTo(x + w + 20, y + 10 + i * 95);
    ctx.stroke();
  }
  ctx.lineWidth = 12;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 50 + i * 90, y - 10);
    ctx.lineTo(x + 30 + i * 90, y + h + 10);
    ctx.stroke();
  }
  // store block
  ctx.fillStyle = "#e2e8f0";
  rr(ctx, x + 170, y + 120, 110, 80, 8);
  ctx.fill();
  font(ctx, 11, 700);
  ctx.fillStyle = MUTED;
  ctx.fillText("STORE", x + 205, y + 165);

  // geofence + pulse
  const cx = x + 160, cy = y + 220;
  ctx.fillStyle = "rgba(234,88,12,0.10)";
  ctx.strokeStyle = "rgba(234,88,12,0.45)";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(cx + 30, cy - 40, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  for (let k = 0; k < 2; k++) {
    const p = ((t * 0.9 + k * 0.5) % 1);
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + p * 46, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(37,99,235,${0.5 * (1 - p)})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fillStyle = "#2563eb";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#fff";
  ctx.stroke();
  ctx.restore();

  const k = ease((t - 4.9) / 0.6);
  ctx.save();
  ctx.globalAlpha = k;
  rr(ctx, 40, 660 - 10 * (1 - k), 310, 48, 24);
  ctx.fillStyle = "#fff";
  ctx.fill();
  check(ctx, 68, 684 - 10 * (1 - k), 14, GREEN, k);
  font(ctx, 15, 700);
  ctx.fillStyle = INK;
  ctx.fillText("38 m from store · inside zone", 92, 689 - 10 * (1 - k));
  ctx.restore();
}

function approved(ctx: CanvasRenderingContext2D, t: number) {
  const local = t - 6.4;
  const k = ease(local / 0.5);
  ctx.save();
  ctx.globalAlpha = k;
  rr(ctx, 20, 262, 350, 210, 22);
  ctx.fillStyle = "#ecfdf5";
  ctx.fill();
  ctx.strokeStyle = "#6ee7b7";
  ctx.lineWidth = 2;
  ctx.stroke();
  check(ctx, W / 2, 322, 34, GREEN, Math.min(1, local / 0.7));
  ctx.textAlign = "center";
  font(ctx, 20, 800);
  ctx.fillStyle = "#064e3b";
  ctx.fillText("Checked in & approved", W / 2, 390);
  font(ctx, 14, 500);
  ctx.fillStyle = "#047857";
  ctx.fillText("11:02 AM · 2 photos · GPS verified", W / 2, 416);
  font(ctx, 12, 600);
  ctx.fillStyle = "#059669";
  ctx.fillText("Approved by your regional manager", W / 2, 444);
  ctx.restore();

  const k2 = ease((local - 0.5) / 0.5);
  ctx.save();
  ctx.globalAlpha = k2;
  ctx.shadowColor = "rgba(5,150,105,0.35)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  rr(ctx, 20, 500 + 14 * (1 - k2), 350, 92, 22);
  ctx.fillStyle = GREEN;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.textAlign = "center";
  font(ctx, 24, 800);
  ctx.fillStyle = "#fff";
  ctx.fillText("I'm on post", W / 2, 555 + 14 * (1 - k2));
  font(ctx, 12, 500);
  ctx.fillStyle = MUTED;
  ctx.fillText("Tap once an hour while you work · last check 0 min", W / 2, 624);

  rr(ctx, 20, 652, 350, 120, 22);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.textAlign = "left";
  font(ctx, 15, 700);
  ctx.fillStyle = INK;
  ctx.fillText("Clock out", 40, 684);
  rr(ctx, 40, 700, 310, 52, 14);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.textAlign = "center";
  font(ctx, 15, 700);
  ctx.fillStyle = "#fff";
  ctx.fillText("📷  Photo of sign-out sheet", W / 2, 732);
  ctx.textAlign = "left";
  ctx.restore();
}

export function drawScreen(ctx: CanvasRenderingContext2D, t: number) {
  const scale = ctx.canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, W, H);
  const { phase } = phaseAt(t);
  const step = phase === "sheet" ? 1 : phase === "signs" ? 2 : phase === "gps" ? 3 : 4;
  header(ctx, step);
  if (phase === "sheet") viewfinder(ctx, t, "Photo of the paper sign-in sheet", "sheet", 2.15);
  else if (phase === "signs") viewfinder(ctx, t, "Photo of your signs", "signs", 4.15);
  else if (phase === "gps") gps(ctx, t);
  else approved(ctx, t);

  // glass sheen
  const g = ctx.createLinearGradient(0, 0, W, H * 0.6);
  g.addColorStop(0, "rgba(255,255,255,0.18)");
  g.addColorStop(0.35, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

export const SCREEN_ASPECT = W / H;
