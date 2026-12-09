"use client";
import { useEffect, useRef, useState } from "react";
import type * as T3 from "three";
import { drawScreen } from "./screen";
import { loopTime } from "./clock";

/**
 * 3D phone mockup. three.js is loaded lazily after first paint; the canvas fades in once the first
 * frame renders. Lighter on phones (lower DPR/texture, 30 fps), paused when hidden/offscreen,
 * and a single static frame for prefers-reduced-motion.
 */
export function PhoneScene() {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};

    const start = async () => {
      const THREE = await import("three");
      const { RoundedBoxGeometry } = await import("three/examples/jsm/geometries/RoundedBoxGeometry.js");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (disposed) return;

      const mobile = window.matchMedia("(max-width: 768px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;

      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
      camera.position.set(0, 0, 11.5);

      // ── Phone ──
      const phone = new THREE.Group();
      phone.position.x = mobile ? 0 : 0.55;
      scene.add(phone);
      const PW = 2.05, PH = 4.25, PD = 0.24, R = 0.32;

      const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xf5f5f4, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15 });
      const body = new THREE.Mesh(new RoundedBoxGeometry(PW, PH, PD, mobile ? 4 : 8, R), bodyMat);
      phone.add(body);

      // Rounded-rect shape helper with normalized UVs
      const roundedRect = (w: number, h: number, r: number) => {
        const s = new THREE.Shape();
        const x = -w / 2, y = -h / 2;
        s.moveTo(x + r, y);
        s.lineTo(x + w - r, y);
        s.quadraticCurveTo(x + w, y, x + w, y + r);
        s.lineTo(x + w, y + h - r);
        s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        s.lineTo(x + r, y + h);
        s.quadraticCurveTo(x, y + h, x, y + h - r);
        s.lineTo(x, y + r);
        s.quadraticCurveTo(x, y, x + r, y);
        const g = new THREE.ShapeGeometry(s, 24);
        const pos = g.attributes.position;
        const uv = g.attributes.uv;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
        uv.needsUpdate = true;
        return g;
      };

      const bezel = new THREE.Mesh(roundedRect(PW - 0.06, PH - 0.06, R - 0.03), new THREE.MeshStandardMaterial({ color: 0x0b0b0f, roughness: 0.35, metalness: 0.2 }));
      bezel.position.z = PD / 2 + 0.002;
      phone.add(bezel);

      // Screen canvas texture
      const SW = PW - 0.2, SH = PH - 0.2;
      const canvas = document.createElement("canvas");
      canvas.width = mobile ? 360 : 540;
      canvas.height = Math.round(canvas.width * (SH / SW));
      const ctx = canvas.getContext("2d")!;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const screen = new THREE.Mesh(roundedRect(SW, SH, R - 0.11), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      screen.position.z = PD / 2 + 0.004;
      phone.add(screen);

      // Dynamic island
      const island = new THREE.Mesh(roundedRect(0.62, 0.17, 0.085), new THREE.MeshBasicMaterial({ color: 0x050507 }));
      island.position.set(0, SH / 2 - 0.16, PD / 2 + 0.006);
      phone.add(island);

      // Side buttons (orange accent)
      const btnMat = new THREE.MeshPhysicalMaterial({ color: 0xea580c, metalness: 0.4, roughness: 0.3, clearcoat: 1 });
      const mkBtn = (h: number, y: number, side: 1 | -1) => {
        const b = new THREE.Mesh(new RoundedBoxGeometry(0.05, h, 0.09, 2, 0.02), btnMat);
        b.position.set(side * (PW / 2 + 0.012), y, 0);
        phone.add(b);
      };
      mkBtn(0.55, 0.9, 1);
      mkBtn(0.32, 1.15, -1);
      mkBtn(0.32, 0.7, -1);

      // GPS pulse rings behind the phone
      const rings: { mesh: T3.Mesh; offset: number }[] = [];
      const ringX = phone.position.x;
      const ringGeo = new THREE.RingGeometry(0.98, 1, mobile ? 64 : 128);
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0, depthWrite: false }));
        m.position.set(ringX, 0, -1.2);
        scene.add(m);
        rings.push({ mesh: m, offset: i / 3 });
      }

      // Floating particles
      const N = mobile ? 40 : 90;
      const pGeo = new THREE.BufferGeometry();
      const pPos = new Float32Array(N * 3);
      const seeds = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 7;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 6;
        pPos[i * 3 + 2] = -2 + Math.random() * 2.5;
        seeds[i] = Math.random() * Math.PI * 2;
      }
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      const dot = document.createElement("canvas");
      dot.width = dot.height = 64;
      const dctx = dot.getContext("2d")!;
      const grad = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, "rgba(249,115,22,1)");
      grad.addColorStop(1, "rgba(249,115,22,0)");
      dctx.fillStyle = grad;
      dctx.fillRect(0, 0, 64, 64);
      const dotTex = new THREE.CanvasTexture(dot);
      const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.12, map: dotTex, transparent: true, depthWrite: false, opacity: 0.7 }));
      scene.add(particles);

      // Contact shadow
      const sh = document.createElement("canvas");
      sh.width = sh.height = 128;
      const sctx = sh.getContext("2d")!;
      const sg = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      sg.addColorStop(0, "rgba(15,23,42,0.35)");
      sg.addColorStop(1, "rgba(15,23,42,0)");
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 128, 128);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
      shadow.position.set(phone.position.x, -PH / 2 - 0.55, -0.4);
      scene.add(shadow);

      // Lights (env does most of the work)
      const key = new THREE.DirectionalLight(0xffffff, 1.4);
      key.position.set(3, 4, 6);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xfdba74, 1.2);
      rim.position.set(-5, 2, -3);
      scene.add(rim);

      // ── Sizing ──
      const resize = () => {
        const w = el.clientWidth, h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // keep the phone fully in view for tall/narrow containers
        const fitH = PH + 1.6;
        const fitW = (PW + 2.2 + (mobile ? 0 : 1.1)) / camera.aspect;
        const fov = (2 * Math.atan(Math.max(fitH, fitW) / 2 / camera.position.z) * 180) / Math.PI;
        camera.fov = fov;
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      // ── Interaction ──
      const target = { x: 0, y: 0 };
      const cur = { x: 0, y: 0 };
      const onMove = (e: PointerEvent) => {
        target.x = (e.clientX / window.innerWidth) * 2 - 1;
        target.y = (e.clientY / window.innerHeight) * 2 - 1;
      };
      window.addEventListener("pointermove", onMove, { passive: true });

      let visible = true;
      const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
      io.observe(el);

      // ── Loop ──
      let raf = 0;
      let lastFrame = 0;
      let lastTex = 0;
      const frameMs = mobile ? 1000 / 30 : 0;
      const texMs = mobile ? 1000 / 20 : 1000 / 30;
      const t0 = performance.now();
      let first = true;

      const render = (now: number) => {
        raf = requestAnimationFrame(render);
        if (!visible || document.hidden) return;
        if (frameMs && now - lastFrame < frameMs) return;
        lastFrame = now;
        const t = (now - t0) / 1000;

        if (now - lastTex > texMs || first) {
          drawScreen(ctx, loopTime());
          tex.needsUpdate = true;
          lastTex = now;
        }
        cur.x += (target.x - cur.x) * 0.05;
        cur.y += (target.y - cur.y) * 0.05;
        phone.position.y = Math.sin(t * 0.8) * 0.08;
        phone.rotation.y = -0.42 + Math.sin(t * 0.35) * 0.1 + cur.x * 0.28;
        phone.rotation.x = 0.06 + cur.y * 0.12;
        phone.rotation.z = 0.04 + Math.sin(t * 0.5) * 0.015;
        shadow.scale.setScalar(1 - phone.position.y * 0.6);

        for (const r of rings) {
          const p = (t * 0.22 + r.offset) % 1;
          r.mesh.scale.setScalar(1.4 + p * 2.6);
          (r.mesh.material as T3.MeshBasicMaterial).opacity = 0.35 * (1 - p) * Math.min(1, p * 6);
        }
        const arr = pGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < N; i++) arr[i * 3 + 1] += Math.sin(t * 0.6 + seeds[i]) * 0.0015;
        pGeo.attributes.position.needsUpdate = true;
        particles.rotation.y = cur.x * 0.15;

        renderer.render(scene, camera);
        if (first) {
          first = false;
          setReady(true);
        }
      };

      if (reduced) {
        drawScreen(ctx, 7.5);
        tex.needsUpdate = true;
        phone.rotation.set(0.06, -0.42, 0.04);
        renderer.render(scene, camera);
        setReady(true);
      } else {
        raf = requestAnimationFrame(render);
      }

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onMove);
        scene.traverse((o) => {
          const m = o as T3.Mesh;
          m.geometry?.dispose();
          const mat = m.material as T3.Material | T3.Material[] | undefined;
          (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
        });
        tex.dispose();
        dotTex.dispose();
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    };

    // Start after first paint / when the browser is idle.
    const idle = (cb: () => void) =>
      "requestIdleCallback" in window ? (window as Window & { requestIdleCallback: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback(cb, { timeout: 600 }) : setTimeout(cb, 120);
    idle(() => { start().catch((e) => console.warn("3D scene failed", e)); });

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div className="relative h-full w-full">
      {/* glow placeholder visible until the first 3D frame */}
      <div className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-700 ${ready ? "opacity-0" : "opacity-100"}`}>
        <div className="h-[70%] max-h-[520px] aspect-[1/2] rounded-[2.5rem] bg-gradient-to-b from-white to-orange-50 shadow-2xl shadow-orange-200/60 ring-1 ring-slate-200" />
      </div>
      <div ref={host} className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} aria-hidden />
    </div>
  );
}
