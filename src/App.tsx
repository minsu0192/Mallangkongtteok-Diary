import { useEffect, useRef } from "react";

type Vec = { x: number; y: number };
type Point = Vec & { vx: number; vy: number; restX: number; restY: number };
type Grab = { pointerId: number; pointIndex: number; x: number; y: number; lastX: number; lastY: number; pressure: number };
type Dent = { x: number; y: number; age: number; life: number; power: number };

const POINT_COUNT = 44;
const SUBSTEPS = 18;
const EDGE_STIFFNESS = 0.34;
const SHAPE_STIFFNESS = 0.018;
const GRAB_STIFFNESS = 0.54;
const CENTER_PULL = 0.018;
const DAMPING = 0.982;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function distance(a: Vec, b: Vec) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function makePotatoPoints(cx: number, cy: number, rx: number, ry: number): Point[] {
  return Array.from({ length: POINT_COUNT }, (_, index) => {
    const t = (index / POINT_COUNT) * Math.PI * 2;
    const wobble = 1 + Math.sin(t * 3.1) * 0.055 + Math.cos(t * 5.3) * 0.035;
    const restX = Math.cos(t) * rx * wobble;
    const restY = Math.sin(t) * ry * (1 + Math.cos(t * 2.2) * 0.035);
    return { x: cx + restX, y: cy + restY, vx: 0, vy: 0, restX, restY };
  });
}

function smoothClosedPath(ctx: CanvasRenderingContext2D, points: Point[]) {
  const len = points.length;
  ctx.beginPath();
  for (let i = 0; i < len; i += 1) {
    const prev = points[(i - 1 + len) % len];
    const current = points[i];
    const next = points[(i + 1) % len];
    const cx = current.x;
    const cy = current.y;
    const mx = (current.x + next.x) / 2;
    const my = (current.y + next.y) / 2;
    if (i === 0) ctx.moveTo((prev.x + current.x) / 2, (prev.y + current.y) / 2);
    ctx.quadraticCurveTo(cx, cy, mx, my);
  }
  ctx.closePath();
}

function nearestPoint(points: Point[], target: Vec) {
  let best = 0;
  let bestDist = Infinity;
  points.forEach((point, index) => {
    const d = distance(point, target);
    if (d < bestDist) {
      bestDist = d;
      best = index;
    }
  });
  return best;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef<Point[]>([]);
  const centerRef = useRef({ x: 0, y: 0, vx: 0, vy: 0 });
  const grabsRef = useRef(new Map<number, Grab>());
  const dentsRef = useRef<Dent[]>([]);
  const sizeRef = useRef({ width: 0, height: 0, rx: 0, ry: 0 });
  const frameRef = useRef<number | null>(null);
  const lastRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const width = rect.width;
      const height = rect.height;
      const rx = Math.min(width * 0.38, 245);
      const ry = rx * 0.82;
      sizeRef.current = { width, height, rx, ry };
      if (pointsRef.current.length === 0) {
        centerRef.current = { x: width / 2, y: height / 2, vx: 0, vy: 0 };
        pointsRef.current = makePotatoPoints(width / 2, height / 2, rx, ry);
      }
    };

    const addDent = (x: number, y: number, power = 1) => {
      dentsRef.current = [...dentsRef.current.slice(-18), { x, y, age: 0, life: 0.95, power }];
    };

    const solveEdge = (a: Point, b: Point, rest: number, strength: number) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const diff = (len - rest) / len;
      const ox = dx * diff * strength;
      const oy = dy * diff * strength;
      a.x += ox;
      a.y += oy;
      b.x -= ox;
      b.y -= oy;
    };

    const step = (dt: number) => {
      const points = pointsRef.current;
      const center = centerRef.current;
      const { width, height, rx, ry } = sizeRef.current;
      if (!points.length) return;

      const grabs = [...grabsRef.current.values()];
      const activeStretch = grabs.length >= 2;
      const shapeStrength = activeStretch ? SHAPE_STIFFNESS * 0.16 : SHAPE_STIFFNESS;
      const edgeStrength = activeStretch ? EDGE_STIFFNESS * 0.74 : EDGE_STIFFNESS;

      const avg = points.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }), { x: 0, y: 0 });
      const blobCenter = { x: avg.x / points.length, y: avg.y / points.length };
      center.vx += (blobCenter.x - center.x) * 0.03;
      center.vy += (blobCenter.y - center.y) * 0.03;
      center.x += center.vx * dt;
      center.y += center.vy * dt;
      center.vx *= 0.92;
      center.vy *= 0.92;

      for (const point of points) {
        const targetX = center.x + point.restX;
        const targetY = center.y + point.restY;
        point.vx += (targetX - point.x) * shapeStrength;
        point.vy += (targetY - point.y) * shapeStrength;
        point.vy += 18 * dt;
        point.x += point.vx * dt * 60;
        point.y += point.vy * dt * 60;
        point.vx *= DAMPING;
        point.vy *= DAMPING;
      }

      for (let pass = 0; pass < 3; pass += 1) {
        for (let i = 0; i < points.length; i += 1) {
          const a = points[i];
          const b = points[(i + 1) % points.length];
          const rest = distance({ x: center.x + a.restX, y: center.y + a.restY }, { x: center.x + b.restX, y: center.y + b.restY });
          solveEdge(a, b, rest, edgeStrength);
        }
        for (let i = 0; i < points.length; i += 1) {
          const a = points[i];
          const b = points[(i + 3) % points.length];
          const rest = distance({ x: center.x + a.restX, y: center.y + a.restY }, { x: center.x + b.restX, y: center.y + b.restY });
          solveEdge(a, b, rest, edgeStrength * 0.33);
        }
      }

      if (grabs.length > 0) {
        const grabCenter = grabs.reduce((sum, grab) => ({ x: sum.x + grab.x, y: sum.y + grab.y }), { x: 0, y: 0 });
        grabCenter.x /= grabs.length;
        grabCenter.y /= grabs.length;
        center.vx += (grabCenter.x - center.x) * CENTER_PULL * (activeStretch ? 0.28 : 1);
        center.vy += (grabCenter.y - center.y) * CENTER_PULL * (activeStretch ? 0.28 : 1);
      }

      for (const grab of grabs) {
        const point = points[grab.pointIndex];
        const dx = grab.x - point.x;
        const dy = grab.y - point.y;
        point.vx += dx * GRAB_STIFFNESS;
        point.vy += dy * GRAB_STIFFNESS;
        point.x += dx * (activeStretch ? 0.34 : 0.22);
        point.y += dy * (activeStretch ? 0.34 : 0.22);

        const inwardX = center.x - point.x;
        const inwardY = center.y - point.y;
        const inwardLen = Math.hypot(inwardX, inwardY) || 1;
        const press = grab.pressure * (activeStretch ? 0.12 : 1);
        point.x += (inwardX / inwardLen) * press * 9;
        point.y += (inwardY / inwardLen) * press * 9;
      }

      if (activeStretch) {
        const [first, second] = grabs;
        const pullDistance = distance(first, second);
        const targetLength = Math.max(rx * 1.25, pullDistance * 0.96);
        const axis = { x: second.x - first.x, y: second.y - first.y };
        const len = Math.hypot(axis.x, axis.y) || 1;
        axis.x /= len;
        axis.y /= len;
        const normal = { x: -axis.y, y: axis.x };
        const mid = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        center.x += (mid.x - center.x) * 0.018;
        center.y += (mid.y - center.y) * 0.018;

        for (const point of points) {
          const relX = point.x - mid.x;
          const relY = point.y - mid.y;
          const along = relX * axis.x + relY * axis.y;
          const across = relX * normal.x + relY * normal.y;
          const restAlong = clamp(along, -targetLength / 2, targetLength / 2);
          const stretchedX = mid.x + axis.x * restAlong + normal.x * across * 0.42;
          const stretchedY = mid.y + axis.y * restAlong + normal.y * across * 0.42;
          point.vx += (stretchedX - point.x) * 0.016;
          point.vy += (stretchedY - point.y) * 0.016;
        }
      }

      for (const point of points) {
        const pad = 6;
        if (point.x < pad) {
          point.x = pad;
          point.vx = Math.abs(point.vx) * 0.34;
        }
        if (point.x > width - pad) {
          point.x = width - pad;
          point.vx = -Math.abs(point.vx) * 0.34;
        }
        if (point.y < pad) {
          point.y = pad;
          point.vy = Math.abs(point.vy) * 0.34;
        }
        if (point.y > height - pad) {
          point.y = height - pad;
          point.vy = -Math.abs(point.vy) * 0.18;
          point.vx *= 0.96;
        }
      }

      dentsRef.current = dentsRef.current
        .map((dent) => ({ ...dent, age: dent.age + dt }))
        .filter((dent) => dent.age < dent.life);
    };

    const draw = () => {
      const points = pointsRef.current;
      const center = centerRef.current;
      const { width, height, rx } = sizeRef.current;
      ctx.clearRect(0, 0, width, height);

      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, "#fff8f0");
      bg.addColorStop(0.52, "#f4d6bf");
      bg.addColorStop(1, "#ddeee4");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(center.x, Math.min(height - 42, center.y + rx * 0.86));
      ctx.scale(1, 0.18);
      const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 0.95);
      shadow.addColorStop(0, "rgba(93,64,56,.22)");
      shadow.addColorStop(1, "rgba(93,64,56,0)");
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      smoothClosedPath(ctx, points);
      const bodyGradient = ctx.createRadialGradient(center.x - rx * 0.35, center.y - rx * 0.32, 12, center.x, center.y, rx * 1.34);
      bodyGradient.addColorStop(0, "#f0c98d");
      bodyGradient.addColorStop(0.42, "#c8884b");
      bodyGradient.addColorStop(1, "#865030");
      ctx.fillStyle = bodyGradient;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,249,226,.4)";
      ctx.stroke();

      ctx.save();
      smoothClosedPath(ctx, points);
      ctx.clip();

      for (const dent of dentsRef.current) {
        const t = dent.age / dent.life;
        const r = rx * (0.18 + dent.power * 0.1) * (1 + t * 0.75);
        const g = ctx.createRadialGradient(dent.x, dent.y, 0, dent.x, dent.y, r);
        g.addColorStop(0, `rgba(25,15,10,${(0.42 * dent.power * (1 - t)).toFixed(3)})`);
        g.addColorStop(0.42, `rgba(72,42,28,${(0.22 * dent.power * (1 - t)).toFixed(3)})`);
        g.addColorStop(1, "rgba(72,42,28,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(dent.x, dent.y, r * 1.12, r * 0.64, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const specks = [
        [-0.34, -0.08, 0.04], [0.24, -0.22, 0.032], [0.36, 0.18, 0.038], [-0.16, 0.32, 0.034], [0.02, -0.02, 0.028]
      ];
      ctx.fillStyle = "rgba(75,45,29,.28)";
      for (const [sx, sy, sr] of specks) {
        ctx.beginPath();
        ctx.ellipse(center.x + sx * rx, center.y + sy * rx, sr * rx * 1.3, sr * rx, sx * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "rgba(255,238,184,.45)";
      ctx.beginPath();
      ctx.ellipse(center.x - rx * 0.24, center.y - rx * 0.28, rx * 0.18, rx * 0.075, -0.42, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#3d2924";
      ctx.beginPath();
      ctx.arc(center.x - rx * 0.18, center.y - rx * 0.02, rx * 0.045, 0, Math.PI * 2);
      ctx.arc(center.x + rx * 0.18, center.y - rx * 0.02, rx * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#4d312a";
      ctx.lineWidth = Math.max(3, rx * 0.018);
      ctx.beginPath();
      ctx.arc(center.x, center.y + rx * 0.06, rx * 0.075, 0.25, Math.PI - 0.25);
      ctx.stroke();
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.026, Math.max(0.001, (now - lastRef.current) / 1000 || 0.016));
      lastRef.current = now;
      const subDt = dt / SUBSTEPS;
      for (let i = 0; i < SUBSTEPS; i += 1) step(subDt);
      draw();
      frameRef.current = requestAnimationFrame(tick);
    };

    const toCanvasPoint = (event: PointerEvent): Vec => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const pointerDown = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId);
      const target = toCanvasPoint(event);
      const pointIndex = nearestPoint(pointsRef.current, target);
      grabsRef.current.set(event.pointerId, {
        pointerId: event.pointerId,
        pointIndex,
        x: target.x,
        y: target.y,
        lastX: target.x,
        lastY: target.y,
        pressure: event.pressure || 0.65
      });
      addDent(target.x, target.y, 1.1);
    };

    const pointerMove = (event: PointerEvent) => {
      const grab = grabsRef.current.get(event.pointerId);
      if (!grab) return;
      const target = toCanvasPoint(event);
      const speed = Math.hypot(target.x - grab.lastX, target.y - grab.lastY);
      grab.lastX = grab.x;
      grab.lastY = grab.y;
      grab.x = target.x;
      grab.y = target.y;
      grab.pressure = clamp((event.pressure || 0.65) + Math.max(0, 1 - speed / 18) * 0.45, 0.15, 1.35);
      if (speed < 22 || grabsRef.current.size > 1) addDent(target.x, target.y, grabsRef.current.size > 1 ? 0.75 : grab.pressure);
    };

    const pointerUp = (event: PointerEvent) => {
      const grab = grabsRef.current.get(event.pointerId);
      if (grab) {
        const point = pointsRef.current[grab.pointIndex];
        point.vx += (grab.x - grab.lastX) * 0.22;
        point.vy += (grab.y - grab.lastY) * 0.22;
      }
      grabsRef.current.delete(event.pointerId);
    };

    resize();
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointermove", pointerMove);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("pointercancel", pointerUp);
    frameRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  return (
    <main className="softbody-app">
      <canvas ref={canvasRef} className="softbody-canvas" aria-label="두 손가락으로 잡아당기고 꾹 누를 수 있는 말랑콩떡이" />
    </main>
  );
}
