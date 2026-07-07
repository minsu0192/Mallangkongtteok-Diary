import { useEffect, useRef, useState } from "react";

type Vec = { x: number; y: number };
type Point = Vec & { vx: number; vy: number; restX: number; restY: number };
type Grab = { pointerId: number; pointIndex: number; x: number; y: number; lastX: number; lastY: number; pressure: number };
type Dent = { pointerId: number | null; x: number; y: number; age: number; life: number; power: number };

const POINT_COUNT = 72;
const SUBSTEPS = 34;
const EDGE_STIFFNESS = 0.46;
const SHAPE_STIFFNESS = 0.026;
const GRAB_STIFFNESS = 0.64;
const CENTER_PULL = 0.09;
const DAMPING = 0.95;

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

function polygonArea(points: Point[]) {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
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

const shopItems = [
  { name: "소금빵 말랑이", price: "컬렉션", status: "준비중" },
  { name: "찐빵 말랑이", price: "컬렉션", status: "준비중" },
  { name: "고구마 말랑이", price: "컬렉션", status: "준비중" },
  { name: "고양이 말랑이", price: "컬렉션", status: "준비중" }
];

export default function App() {
  const [shopOpen, setShopOpen] = useState(false);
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
      const rx = Math.min(width * 0.43, 285);
      const ry = rx * 0.8;
      sizeRef.current = { width, height, rx, ry };
      if (pointsRef.current.length === 0) {
        centerRef.current = { x: width / 2, y: height / 2, vx: 0, vy: 0 };
        pointsRef.current = makePotatoPoints(width / 2, height / 2, rx, ry);
      }
    };

    // 누르고 있는 동안(pointerId!==null)은 새 자국을 계속 쌓지 않고 같은 자국 하나를 갱신만 한다.
    // (전에는 hold 중 매 pointermove마다 새 자국을 추가해서 반투명 자국이 겹겹이 쌓여 거의
    // 검은색으로 보였다.) 손을 떼면 releaseDent로 짧게 페이드아웃되는 잔상으로 전환한다.
    const addDent = (pointerId: number | null, x: number, y: number, power = 1) => {
      if (pointerId !== null) {
        const existing = dentsRef.current.find((d) => d.pointerId === pointerId);
        if (existing) {
          existing.x = x;
          existing.y = y;
          existing.age = 0;
          existing.power = power;
          return;
        }
      }
      dentsRef.current = [...dentsRef.current.slice(-8), { pointerId, x, y, age: 0, life: 0.95, power }];
    };

    const releaseDent = (pointerId: number) => {
      const existing = dentsRef.current.find((d) => d.pointerId === pointerId);
      if (existing) {
        existing.pointerId = null;
        existing.age = 0;
        existing.life = 0.4;
      }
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
      const shapeStrength = activeStretch ? SHAPE_STIFFNESS * 0.12 : SHAPE_STIFFNESS;
      const edgeStrength = activeStretch ? EDGE_STIFFNESS * 0.62 : EDGE_STIFFNESS;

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

      for (let pass = 0; pass < 5; pass += 1) {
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
          solveEdge(a, b, rest, edgeStrength * 0.31);
        }
        for (let i = 0; i < points.length; i += 1) {
          const a = points[i];
          const b = points[(i + 8) % points.length];
          const rest = distance({ x: center.x + a.restX, y: center.y + a.restY }, { x: center.x + b.restX, y: center.y + b.restY });
          solveEdge(a, b, rest, edgeStrength * 0.08);
        }
      }

      const currentArea = polygonArea(points);
      const baseArea = Math.PI * rx * ry;
      const desiredArea = baseArea * (activeStretch ? 0.88 : 1.03);
      const pressure = clamp((desiredArea - currentArea) / desiredArea, -0.55, 0.55);
      for (let i = 0; i < points.length; i += 1) {
        const prev = points[(i - 1 + points.length) % points.length];
        const next = points[(i + 1) % points.length];
        const tangent = { x: next.x - prev.x, y: next.y - prev.y };
        const normal = { x: tangent.y, y: -tangent.x };
        const nlen = Math.hypot(normal.x, normal.y) || 1;
        const point = points[i];
        const outward = Math.sign((point.x - center.x) * normal.x + (point.y - center.y) * normal.y) || 1;
        const force = pressure * (activeStretch ? 0.036 : 0.072) * outward;
        point.vx += (normal.x / nlen) * force;
        point.vy += (normal.y / nlen) * force;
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
        // 이전엔 0.22~0.34였는데, 34번의 substep에 걸쳐 매번 "남은 거리의 22~34%"씩 따라잡다 보니
        // 사실상 한 프레임 안에 손가락 위치로 완전히 순간이동해서(관성 없이) 너무 가볍게 느껴졌다.
        // 값을 낮춰 여러 프레임에 걸쳐 서서히 따라잡게 해서 무게감/관성을 준다.
        point.x += dx * (activeStretch ? 0.018 : 0.011);
        point.y += dy * (activeStretch ? 0.018 : 0.011);

        const inwardX = center.x - point.x;
        const inwardY = center.y - point.y;
        const inwardLen = Math.hypot(inwardX, inwardY) || 1;
        const press = grab.pressure * (activeStretch ? 0.08 : 1);
        // 이 위치 이동은 step()이 프레임당 SUBSTEPS번 도는 것과 무관하게 "프레임당" 세기여야 한다.
        // dt로 스케일되지 않는 고정 픽셀 이동이라 SUBSTEPS로 나누지 않으면 34배 세게 눌려서
        // 손가락 반대편까지 뚫고 나가거나 안으로 뭉개져 사라지는 것처럼 보인다.
        point.x += (inwardX / inwardLen) * press * (6 / SUBSTEPS);
        point.y += (inwardY / inwardLen) * press * (6 / SUBSTEPS);

        if (!activeStretch) {
          const dentRadius = Math.max(rx * 0.34, 74);
          for (const nearby of points) {
            const ndx = nearby.x - grab.x;
            const ndy = nearby.y - grab.y;
            const d = Math.hypot(ndx, ndy);
            if (d > dentRadius) continue;
            const weight = (1 - d / dentRadius) ** 2;
            const ix = center.x - nearby.x;
            const iy = center.y - nearby.y;
            const ilen = Math.hypot(ix, iy) || 1;
            nearby.vx += (ix / ilen) * weight * press * 0.34;
            nearby.vy += (iy / ilen) * weight * press * 0.34;
            // 위와 같은 이유로 SUBSTEPS로 나눠서 프레임당 세기를 유지한다.
            nearby.x += (ix / ilen) * weight * press * (2.2 / SUBSTEPS);
            nearby.y += (iy / ilen) * weight * press * (2.2 / SUBSTEPS);
          }
        }
      }

      // 손가락으로 누른 지점이 몸통 안쪽 어디든, 그 점과 가장 가까운 테두리 점은 결국 손가락 위치로
      // "끝까지" 끌려간다(스프링 상수는 도달 속도만 늦출 뿐 도달 자체는 못 막는다). 손가락이 몸통
      // 안쪽 깊숙이 있으면 테두리가 거기까지 다 끌려와 마치 접히다 못해 사라지는 것처럼 보인다.
      // 그래서 원래 위치(center+restX,restY) 기준으로 얼마나 눌릴 수 있는지 상한을 둬서, 오래
      // 눌러도 "정해진 깊이까지만 접히고" 더는 안 들어가게 막는다.
      if (!activeStretch) {
        const maxDent = Math.min(rx, ry) * 0.4;
        for (const point of points) {
          const homeX = center.x + point.restX;
          const homeY = center.y + point.restY;
          const ddx = point.x - homeX;
          const ddy = point.y - homeY;
          const ddist = Math.hypot(ddx, ddy);
          if (ddist > maxDent) {
            const k = maxDent / ddist;
            point.x = homeX + ddx * k;
            point.y = homeY + ddy * k;
            const vAlong = (point.vx * ddx + point.vy * ddy) / ddist;
            if (vAlong > 0) {
              point.vx -= (vAlong * ddx) / ddist;
              point.vy -= (vAlong * ddy) / ddist;
            }
          }
        }
      }

      if (activeStretch) {
        const [first, second] = grabs;
        const pullDistance = distance(first, second);
        const axis = { x: second.x - first.x, y: second.y - first.y };
        const len = Math.hypot(axis.x, axis.y) || 1;
        axis.x /= len;
        axis.y /= len;
        const normal = { x: -axis.y, y: axis.x };
        const mid = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        const stretchAmount = clamp(pullDistance / Math.max(1, rx * 1.18), 1, 6.2);
        const targetLength = Math.max(rx * 1.55, pullDistance * 1.08);
        const targetThickness = clamp(ry * (1.03 - (stretchAmount - 1) * 0.24), Math.max(34, ry * 0.22), ry * 0.84);
        center.x += (mid.x - center.x) * 0.032;
        center.y += (mid.y - center.y) * 0.032;

        for (const point of points) {
          for (const grab of grabs) {
            const d = Math.hypot(point.x - grab.x, point.y - grab.y);
            const influence = clamp(1 - d / Math.max(64, rx * 0.32), 0, 1) ** 2;
            if (influence > 0) {
              point.vx += (grab.x - point.x) * influence * 0.026;
              point.vy += (grab.y - point.y) * influence * 0.026;
            }
          }
          const theta = Math.atan2(point.restY / ry, point.restX / rx);
          const endBias = Math.sign(Math.cos(theta)) * Math.abs(Math.cos(theta)) ** 0.68;
          const side = Math.sin(theta);
          const waist = 0.64 + 0.36 * Math.abs(endBias);
          const targetX = mid.x + axis.x * endBias * targetLength * 0.5 + normal.x * side * targetThickness * waist;
          const targetY = mid.y + axis.y * endBias * targetLength * 0.5 + normal.y * side * targetThickness * waist;
          const pull = 0.052 + (stretchAmount - 1) * 0.012;
          point.vx += (targetX - point.x) * pull;
          point.vy += (targetY - point.y) * pull;
          point.x += (targetX - point.x) * 0.018;
          point.y += (targetY - point.y) * 0.018;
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
        // 몸통 자체의 가장 어두운 그라디언트 톤(#865030)과 같은 계열의 갈색 그림자로 표현한다.
        // 예전엔 rgba(25,15,10,...)로 사실상 검정에 가까워서 눌린 자리가 "까맣게" 보였다.
        const g = ctx.createRadialGradient(dent.x, dent.y, 0, dent.x, dent.y, r);
        g.addColorStop(0, `rgba(107,58,32,${(0.34 * dent.power * (1 - t)).toFixed(3)})`);
        g.addColorStop(0.42, `rgba(96,54,32,${(0.16 * dent.power * (1 - t)).toFixed(3)})`);
        g.addColorStop(1, "rgba(96,54,32,0)");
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

      const activeGrabs = [...grabsRef.current.values()];
      const activeStretch = activeGrabs.length >= 2;
      const maxPress = activeGrabs.reduce((max, grab) => Math.max(max, grab.pressure), 0);
      const stretchPull = activeStretch ? distance(activeGrabs[0], activeGrabs[1]) / Math.max(1, rx * 1.45) : 0;
      const strain = clamp(stretchPull - 0.72, 0, 1.6);
      const pressMood = clamp(maxPress - 0.55, 0, 1);
      const eyeY = center.y - rx * 0.02;
      ctx.fillStyle = "#3d2924";
      ctx.beginPath();
      if (activeStretch) {
        ctx.ellipse(center.x - rx * 0.18, eyeY, rx * 0.058, rx * 0.018, -0.08, 0, Math.PI * 2);
        ctx.ellipse(center.x + rx * 0.18, eyeY, rx * 0.058, rx * 0.018, 0.08, 0, Math.PI * 2);
      } else if (pressMood > 0.18) {
        ctx.ellipse(center.x - rx * 0.18, eyeY + rx * 0.012, rx * 0.052, rx * 0.015, 0, 0, Math.PI * 2);
        ctx.ellipse(center.x + rx * 0.18, eyeY + rx * 0.012, rx * 0.052, rx * 0.015, 0, 0, Math.PI * 2);
      } else {
        ctx.arc(center.x - rx * 0.18, eyeY, rx * 0.045, 0, Math.PI * 2);
        ctx.arc(center.x + rx * 0.18, eyeY, rx * 0.045, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.strokeStyle = "#4d312a";
      ctx.fillStyle = "#4d312a";
      ctx.lineWidth = Math.max(3, rx * 0.018);
      ctx.beginPath();
      if (activeStretch) {
        ctx.ellipse(center.x, center.y + rx * 0.075, rx * (0.045 + strain * 0.018), rx * (0.078 + strain * 0.038), 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (pressMood > 0.18) {
        ctx.moveTo(center.x - rx * 0.07, center.y + rx * 0.09);
        ctx.quadraticCurveTo(center.x, center.y + rx * (0.035 - pressMood * 0.015), center.x + rx * 0.07, center.y + rx * 0.09);
        ctx.stroke();
      } else {
        ctx.arc(center.x, center.y + rx * 0.06, rx * 0.075, 0.25, Math.PI - 0.25);
        ctx.stroke();
      }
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
      addDent(event.pointerId, target.x, target.y, 1.1);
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
      // 이제 같은 pointerId의 자국은 새로 쌓이지 않고 갱신만 되므로 매번 호출해도 안전하다.
      addDent(event.pointerId, target.x, target.y, grabsRef.current.size > 1 ? 0.75 : grab.pressure);
    };

    const pointerUp = (event: PointerEvent) => {
      const grab = grabsRef.current.get(event.pointerId);
      if (grab) {
        const point = pointsRef.current[grab.pointIndex];
        point.vx += (grab.x - grab.lastX) * 0.22;
        point.vy += (grab.y - grab.lastY) * 0.22;
      }
      grabsRef.current.delete(event.pointerId);
      releaseDent(event.pointerId);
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
      <button className="shop-button" type="button" onClick={() => setShopOpen(true)} aria-label="상점 열기">
        상점
      </button>
      {shopOpen && (
        <section className="shop-sheet" aria-label="말랑이 상점">
          <div className="shop-header">
            <div>
              <strong>말랑이 상점</strong>
              <span>새 말랑이는 차차 업데이트됩니다</span>
            </div>
            <button type="button" onClick={() => setShopOpen(false)} aria-label="상점 닫기">×</button>
          </div>
          <div className="shop-list">
            {shopItems.map((item) => (
              <article className="shop-card" key={item.name}>
                <div className="shop-thumb" />
                <div>
                  <strong>{item.name}</strong>
                  <span>{item.price}</span>
                </div>
                <em>{item.status}</em>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
