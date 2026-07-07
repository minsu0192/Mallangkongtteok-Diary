import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Vec = { x: number; y: number };
type Mode = "idle" | "settling" | "held" | "flying" | "stuck" | "returning";
type ImpactAxis = "x" | "y";
type Dent = { id: number; x: number; y: number; strength: number };
type StretchState = { active: boolean; scaleX: number; scaleY: number; tension: number; angle: number; distance: number };

type PointerState = {
  active: boolean;
  x: number;
  y: number;
  dx: number;
  dy: number;
  pull: number;
  press: number;
};

const idlePointer: PointerState = {
  active: false,
  x: 50,
  y: 42,
  dx: 0,
  dy: 0,
  pull: 0,
  press: 0
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function distance(a: Vec, b: Vec) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: Vec, b: Vec) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function angleDelta(next: number, prev: number) {
  let delta = next - prev;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);
  const grabOffsetRef = useRef<Vec>({ x: 0, y: 0 });
  const lastPointerRef = useRef({ x: 0, y: 0, time: 0, angle: 0 });
  const activePointersRef = useRef(new Map<number, Vec>());
  const pinchRef = useRef({ distance: 1, angle: 0, angleOffset: 0, center: { x: 0, y: 0 }, position: { x: 0, y: 0 } });
  const velocityRef = useRef<Vec>({ x: 0, y: 0 });
  const spinVelocityRef = useRef(0);
  const dentIdRef = useRef(0);
  const lastDentAtRef = useRef(0);
  const [mode, setMode] = useState<Mode>("idle");
  const [position, setPosition] = useState<Vec>({ x: 0, y: 0 });
  const [velocity, setVelocity] = useState<Vec>({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [spinVelocity, setSpinVelocity] = useState(0);
  const [pointer, setPointer] = useState<PointerState>(idlePointer);
  const [stretch, setStretch] = useState<StretchState>({ active: false, scaleX: 1, scaleY: 1, tension: 0, angle: 0, distance: 0 });
  const [pressDepth, setPressDepth] = useState(0);
  const [jelly, setJelly] = useState({ x: 1, y: 1, wobble: 0 });
  const [splat, setSplat] = useState<Vec>({ x: 0, y: 0 });
  const [impactAxis, setImpactAxis] = useState<ImpactAxis>("x");
  const [dents, setDents] = useState<Dent[]>([]);
  const [isJumbo, setIsJumbo] = useState(false);

  const measure = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { width: 360, height: 720, size: 300 };
    const size = Math.min(rect.width * (isJumbo ? 1.22 : 0.88), isJumbo ? 880 : 430);
    return { width: rect.width, height: rect.height, size };
  }, [isJumbo]);

  const addDent = useCallback((x: number, y: number, strength: number) => {
    const now = performance.now();
    if (now - lastDentAtRef.current < 38) return;
    lastDentAtRef.current = now;
    const dent = { id: dentIdRef.current++, x, y, strength };
    setDents((items) => [...items.slice(-10), dent]);
    window.setTimeout(() => {
      setDents((items) => items.filter((item) => item.id !== dent.id));
    }, 920);
  }, []);

  const startPinch = useCallback(() => {
    const touches = [...activePointersRef.current.values()];
    if (touches.length < 2) return false;
    const [first, second] = touches;
    const center = midpoint(first, second);
    pinchRef.current = {
      distance: Math.max(1, distance(first, second)),
      angle: Math.atan2(second.y - first.y, second.x - first.x),
      angleOffset: rotation - Math.atan2(second.y - first.y, second.x - first.x),
      center,
      position
    };
    velocityRef.current = { x: 0, y: 0 };
    spinVelocityRef.current = 0;
    setVelocity({ x: 0, y: 0 });
    setSpinVelocity(0);
    setMode("held");
    setStretch({ active: true, scaleX: 1, scaleY: 1, tension: 0, angle: pinchRef.current.angle, distance: pinchRef.current.distance });
    setPressDepth(0);
    return true;
  }, [position, rotation]);

  const updatePointerShape = useCallback((clientX: number, clientY: number, pressed: boolean, start: Vec) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    const dx = clientX - start.x;
    const dy = clientY - start.y;
    const pull = clamp(Math.hypot(dx, dy) / Math.min(rect.width, rect.height), 0, 0.96);
    const press = pressed ? clamp(1 - pull * 0.72, 0.24, 1) : 0;
    setPointer({ active: pressed, x, y, dx, dy, pull, press });
    if (pressed) addDent(x, y, press);
  }, [addDent]);

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointersRef.current.size >= 2 && startPinch()) return;
    const { width, height } = measure();
    const center = { x: width / 2 + position.x, y: height / 2 + position.y };
    const angle = Math.atan2(event.clientY - center.y, event.clientX - center.x);
    grabOffsetRef.current = { x: 0, y: 0 };
    lastPointerRef.current = { x: event.clientX, y: event.clientY, time: performance.now(), angle };
    velocityRef.current = { x: 0, y: 0 };
    spinVelocityRef.current = 0;
    setVelocity({ x: 0, y: 0 });
    setSpinVelocity(0);
    setMode("held");
    updatePointerShape(event.clientX, event.clientY, true, center);
  }, [measure, position, startPinch, updatePointerShape]);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(event.pointerId)) return;
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (stretch.active && activePointersRef.current.size >= 2) {
      const touches = [...activePointersRef.current.values()];
      const [first, second] = touches;
      const { width, height, size } = measure();
      const center = midpoint(first, second);
      const nextDistance = Math.max(1, distance(first, second));
      const nextAngle = Math.atan2(second.y - first.y, second.x - first.x);
      const absolutePull = nextDistance / Math.max(1, size * 0.62);
      const stretchRatio = clamp(absolutePull, 0.42, 8.6);
      const tension = clamp(Math.max(0, absolutePull - 0.78), 0, 7.4);
      const nextPosition = {
        x: clamp(pinchRef.current.position.x + center.x - pinchRef.current.center.x, -width * 0.42, width * 0.42),
        y: clamp(pinchRef.current.position.y + center.y - pinchRef.current.center.y, -height * 0.42, height * 0.42)
      };
      setPosition(nextPosition);
      setRotation(nextAngle + pinchRef.current.angleOffset);
      setStretch({
        active: true,
        scaleX: stretchRatio >= 1 ? 1 + (stretchRatio - 1) * 1.42 : Math.max(0.42, stretchRatio),
        scaleY: stretchRatio >= 1 ? Math.max(0.13, 1 - (stretchRatio - 1) * 0.33) : 1 + (1 - stretchRatio) * 0.5,
        tension,
        angle: nextAngle,
        distance: nextDistance
      });
      updatePointerShape(center.x, center.y, true, { x: width / 2 + nextPosition.x, y: height / 2 + nextPosition.y });
      addDent((first.x / width) * 100, (first.y / height) * 100, 0.52 + tension * 0.18);
      addDent((second.x / width) * 100, (second.y / height) * 100, 0.52 + tension * 0.18);
      addDent((center.x / width) * 100, (center.y / height) * 100, 0.25 + tension * 0.08);
      return;
    }

    if (mode !== "held") return;
    const { width, height, size } = measure();
    const now = performance.now();
    const last = lastPointerRef.current;
    const dt = Math.max(16, now - last.time) / 1000;
    const next = {
      x: clamp(event.clientX - grabOffsetRef.current.x - width / 2, -width / 2 + size * 0.34, width / 2 - size * 0.34),
      y: clamp(event.clientY - grabOffsetRef.current.y - height / 2, -height / 2 + size * 0.34, height / 2 - size * 0.34)
    };
    const center = { x: width / 2 + next.x, y: height / 2 + next.y };
    const nextAngle = Math.atan2(event.clientY - center.y, event.clientX - center.x);
    const angularVelocity = clamp(angleDelta(nextAngle, last.angle) / dt, -22, 22);
    const nextVelocity = {
      x: clamp((event.clientX - last.x) / dt, -2800, 2800),
      y: clamp((event.clientY - last.y) / dt, -2800, 2800)
    };

    velocityRef.current = nextVelocity;
    spinVelocityRef.current = angularVelocity;
    lastPointerRef.current = { x: event.clientX, y: event.clientY, time: now, angle: nextAngle };
    setPosition(next);
    setRotation((value) => value + angularVelocity * dt * 1.8);
    setSpinVelocity(angularVelocity);
    updatePointerShape(event.clientX, event.clientY, true, center);
  }, [addDent, measure, mode, stretch.active, updatePointerShape]);

  const releasePointer = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(event.pointerId);

    if (stretch.active) {
      if (activePointersRef.current.size >= 2) {
        startPinch();
        return;
      }
      setPointer((current) => ({ ...current, active: false, dx: 0, dy: 0, pull: 0, press: 0 }));
      setVelocity({ x: -position.x * (2.8 + stretch.tension * 0.7), y: -position.y * (2.8 + stretch.tension * 0.7) });
      setSpinVelocity(spinVelocityRef.current * 0.8);
      setStretch({ active: false, scaleX: 1, scaleY: 1, tension: 0, angle: 0, distance: 0 });
      setJelly({ x: 1 + stretch.tension * 0.34, y: Math.max(0.58, 1 - stretch.tension * 0.16), wobble: stretch.tension });
      setMode("returning");
      return;
    }

    if (mode !== "held") return;
    const thrown = velocityRef.current;
    const spin = spinVelocityRef.current;
    const speed = Math.hypot(thrown.x, thrown.y);
    setPointer((current) => ({ ...current, active: false, dx: 0, dy: 0, pull: 0, press: 0 }));
    if (speed > 520 || Math.abs(spin) > 5) {
      setVelocity(thrown);
      setSpinVelocity(spin || Math.sign(thrown.x || 1) * 6);
      setMode("flying");
      return;
    }
    setVelocity({ x: -position.x * 2.1, y: -position.y * 2.1 });
    setMode("returning");
  }, [mode, position, startPinch, stretch.active, stretch.tension]);

  useEffect(() => {
    const tick = (time: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (time - lastTimeRef.current) / 1000 || 0.016));
      lastTimeRef.current = time;

      const steps = 80;
      const stepDt = dt / steps;
      for (let step = 0; step < steps; step += 1) {
      if (mode === "flying") {
        const { width, height, size } = measure();
        const radius = size * 0.43;
        setRotation((value) => value + spinVelocity * stepDt);
        setPosition((current) => {
          let nextVelocity = { x: velocity.x * 0.992, y: velocity.y + 880 * stepDt };
          let next = { x: current.x + nextVelocity.x * stepDt, y: current.y + nextVelocity.y * stepDt };
          const hitX = Math.abs(next.x) > width / 2 - radius;
          const hitY = next.y < -height / 2 + radius || next.y > height / 2 - radius;

          if (hitX || hitY) {
            next = {
              x: clamp(next.x, -width / 2 + radius, width / 2 - radius),
              y: clamp(next.y, -height / 2 + radius, height / 2 - radius)
            };
            setSplat({ x: hitX ? Math.sign(nextVelocity.x || next.x || 1) : 0, y: hitY ? Math.sign(nextVelocity.y || next.y || 1) : 0 });
            setImpactAxis(hitX ? "x" : "y");
            setMode("stuck");
            setVelocity({ x: 0, y: 70 });
            setSpinVelocity(spinVelocity * 0.34);
            return next;
          }

          setVelocity(nextVelocity);
          setSpinVelocity((value) => value * 0.994);
          return next;
        });
      }

      if (mode === "stuck") {
        const { height, size } = measure();
        const floor = height / 2 - size * 0.43;
        setRotation((value) => value + spinVelocity * stepDt * 0.32);
        setPosition((current) => {
          const nextY = Math.min(floor, current.y + velocity.y * stepDt);
          if (nextY >= floor) {
            setMode("returning");
            setSplat({ x: 0, y: 0 });
            setVelocity({ x: -current.x * 1.7, y: -nextY * 1.7 });
          } else {
            setVelocity((currentVelocity) => ({ x: 0, y: Math.min(260, currentVelocity.y + 220 * stepDt) }));
          }
          return { x: current.x, y: nextY };
        });
      }

      if (mode === "returning") {
        setRotation((value) => value + spinVelocity * stepDt);
        setSpinVelocity((value) => value * 0.968);
        setPosition((current) => {
          const spring = { x: -current.x * 30, y: -current.y * 30 };
          const nextVelocity = {
            x: (velocity.x + spring.x * stepDt) * 0.89,
            y: (velocity.y + spring.y * stepDt) * 0.89
          };
          const next = { x: current.x + nextVelocity.x * stepDt, y: current.y + nextVelocity.y * stepDt };
          setVelocity(nextVelocity);
          if (Math.hypot(next.x, next.y) < 1.4 && Math.hypot(nextVelocity.x, nextVelocity.y) < 14) {
            setMode("settling");
            setVelocity({ x: 0, y: 0 });
            setSpinVelocity(0);
            window.setTimeout(() => setMode("idle"), 780);
            return { x: 0, y: 0 };
          }
          return next;
        });
      }

      if (mode === "settling") {
        setRotation((value) => value * 0.88);
      }

      if (mode === "idle" && Math.abs(spinVelocity) > 0.02) {
        setRotation((value) => value + spinVelocity * stepDt);
        setSpinVelocity((value) => value * 0.94);
      }
      }

      const speed = Math.hypot(velocityRef.current.x, velocityRef.current.y);
      setPressDepth((current) => {
        const target = mode === "held" && !stretch.active && speed < 520 ? pointer.press : 0;
        return current + (target - current) * 0.24;
      });

      setJelly((current) => {
        const targetX = stretch.active ? stretch.scaleX : 1;
        const targetY = stretch.active ? stretch.scaleY : 1;
        return {
          x: current.x + (targetX - current.x) * 0.64,
          y: current.y + (targetY - current.y) * 0.64,
          wobble: current.wobble * 0.76 + (stretch.active ? stretch.tension : 0) * 0.24
        };
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [measure, mode, spinVelocity, stretch, velocity]);

  const mallowStyle = useMemo(() => {
    const flightSpeed = Math.hypot(velocity.x, velocity.y);
    const stretchFromSpeed = clamp(flightSpeed / 1700, 0, 0.68);
    const returnStretch = mode === "returning" ? clamp(Math.hypot(position.x, position.y) / 360, 0, 0.34) : 0;
    const pullX = pointer.active ? clamp(pointer.dx / 15, -44, 44) : 0;
    const pullY = pointer.active ? clamp(pointer.dy / 15, -44, 44) : 0;
    const impactScaleX = impactAxis === "x" ? 0.58 : 1.62;
    const impactScaleY = impactAxis === "x" ? 1.48 : 0.48;
    const touchStretchX = jelly.x;
    const touchStretchY = jelly.y;
    const localPress = Math.max(pressDepth, pointer.active && stretch.active ? pointer.press * 0.18 : 0);
    const pressSquash = !stretch.active ? localPress * 0.34 : localPress * 0.12;
    const pressSpread = !stretch.active ? localPress * 0.1 : 0;
    const scaleX = (mode === "stuck" ? impactScaleX : 1 + pressSpread + Math.abs(pointer.dx) / 380 + pointer.pull * 0.42 + stretchFromSpeed + returnStretch) * touchStretchX;
    const scaleY = (mode === "stuck" ? impactScaleY : (pointer.active ? 1 + Math.abs(pointer.dy) / 460 + pointer.pull * 0.18 - pressSquash : 1 - stretchFromSpeed * 0.38 - returnStretch * 0.24)) * touchStretchY;
    const splatX = mode === "stuck" ? splat.x * 24 : 0;
    const splatY = mode === "stuck" ? splat.y * 24 : 0;

    return {
      "--poke-x": `${pointer.x}%`,
      "--poke-y": `${pointer.y}%`,
      "--press": Math.max(pointer.press * 0.45, pressDepth).toFixed(3),
      "--pull": pointer.pull.toFixed(3),
      "--stretch": Math.max(stretch.tension, jelly.wobble).toFixed(3),
      "--stretch-distance": stretch.distance.toFixed(1),
      "--jelly-x": jelly.x.toFixed(3),
      "--jelly-y": jelly.y.toFixed(3),
      transform: `translate(${position.x + pullX + splatX}px, ${position.y + pullY + splatY}px) rotate(${rotation}rad) scale(${scaleX}, ${scaleY})`
    } as React.CSSProperties;
  }, [impactAxis, jelly, mode, pointer, position, pressDepth, rotation, splat, stretch, velocity]);

  return (
    <main className={isJumbo ? "mallow-app jumbo" : "mallow-app"}>
      <button className="expand-button" type="button" onClick={() => setIsJumbo((value) => !value)} aria-label={isJumbo ? "작게 보기" : "화면 가득 보기"}>
        {isJumbo ? "↙" : "↗"}
      </button>
      <section
        ref={stageRef}
        className="mallow-stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onPointerLeave={releasePointer}
        aria-label="계속 누르고 돌리고 던질 수 있는 감자 말랑이"
      >
        <div className="wall-mark" data-show={mode === "stuck"} style={{ transform: `translate(${position.x + splat.x * 54}px, ${position.y + splat.y * 54}px)` }} />
        <div className="shadow" style={{ transform: `translate(${position.x * 0.78}px, ${Math.max(0, position.y * 0.08)}px)` }} />
        <div className={`mallow ${pointer.active ? "squished" : ""} ${stretch.active ? "stretching" : ""} ${mode} impact-${impactAxis}`} style={mallowStyle}>
          <div className="potato-speck one" />
          <div className="potato-speck two" />
          <div className="potato-speck three" />
          <div className="potato-speck four" />
          <div className="highlight" />
          {dents.map((dent) => (
            <span
              key={dent.id}
              className="dent"
              style={{
                left: `${dent.x}%`,
                top: `${dent.y}%`,
                opacity: dent.strength,
                scale: `${0.74 + dent.strength * 0.72}`
              }}
            />
          ))}
          <div className="face">
            <span className="eye left" />
            <span className="eye right" />
            <span className="mouth" />
          </div>
          <div className="cheek left" />
          <div className="cheek right" />
        </div>
      </section>
    </main>
  );
}
