type LatticeId = 'sc' | 'bcc' | 'fcc';
type SiteKind = 'corner' | 'body' | 'face';
type RGB = [number, number, number];

interface LatticeSite {
  position: [number, number, number];
  kind: SiteKind;
}

interface LatticeInfo {
  name: string;
  abbr: string;
  summary: string;
  neighbors: string;
  packingNumber: string;
  equivalent: number;
  equivalentFormula: string;
  sites: LatticeSite[];
}

interface ProjectedSite {
  x: number;
  y: number;
  depth: number;
  radius: number;
  kind: SiteKind;
}

interface DrawSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  depth: number;
  lineWidth: number;
}

interface Palette {
  corner: RGB;
  cornerShadow: RGB;
  body: RGB;
  bodyShadow: RGB;
  edge: RGB;
  edgeFar: string;
  halo: string;
}

const CUBE_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

const DEFAULT_CAMERA = { yaw: (-32 * Math.PI) / 180, pitch: (25 * Math.PI) / 180, roll: (-4 * Math.PI) / 180 };
const MAX_PITCH = (82 * Math.PI) / 180;
const MAX_ROLL = (38 * Math.PI) / 180;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function setText(target: Element | null, value: string) {
  if (target) target.textContent = value;
}

function createPalette(dark: boolean): Palette {
  return dark
    ? {
        corner: [158, 192, 226],
        cornerShadow: [48, 72, 102],
        body: [232, 171, 127],
        bodyShadow: [135, 79, 52],
        edge: [174, 204, 234],
        edgeFar: 'rgba(141, 175, 209, 0.46)',
        halo: 'rgba(6, 12, 20, 0.34)',
      }
    : {
        corner: [133, 168, 203],
        cornerShadow: [66, 94, 126],
        body: [222, 155, 108],
        bodyShadow: [158, 91, 57],
        edge: [83, 114, 148],
        edgeFar: 'rgba(105, 134, 166, 0.45)',
        halo: 'rgba(41, 67, 96, 0.12)',
      };
}

function rgbMix(a: RGB, b: RGB, t: number): string {
  const k = clamp(t, 0, 1);
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return `rgb(${r}, ${g}, ${bl})`;
}

function rgba(rgb: RGB, alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function initCrystal(root: HTMLElement) {
  if (root.dataset.bound === 'true') return;
  root.dataset.bound = 'true';

  const canvasEl = root.querySelector<HTMLCanvasElement>('[data-canvas]');
  const stageEl = root.querySelector<HTMLElement>('[data-stage]');
  if (!canvasEl || !stageEl) return;
  const canvas: HTMLCanvasElement = canvasEl;
  const stage: HTMLElement = stageEl;
  const ctx: CanvasRenderingContext2D | null = canvas.getContext('2d');
  const errorNote = root.querySelector<HTMLElement>('[data-canvas-error]');
  if (!ctx) {
    if (errorNote) errorNote.hidden = false;
    return;
  }
  const context: CanvasRenderingContext2D = ctx;

  const resetButton = root.querySelector<HTMLButtonElement>('[data-reset]');
  const liveRegion = root.querySelector<HTMLElement>('[data-live]');
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-lattice]'));

  const dataScript = root.querySelector<HTMLScriptElement>('[data-lattice-data]');
  let lattices: Record<LatticeId, LatticeInfo>;
  try {
    lattices = JSON.parse(dataScript?.textContent || '{}') as Record<LatticeId, LatticeInfo>;
    if (!lattices.sc || !lattices.bcc || !lattices.fcc) throw new Error('Missing lattice data');
  } catch {
    if (errorNote) errorNote.hidden = false;
    return;
  }

  const zh = root.dataset.zh === '1';
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;
  let dark = document.documentElement.dataset.theme === 'dark';
  let palette = createPalette(dark);
  let mode: LatticeId = 'sc';
  let sites: LatticeSite[] = lattices.sc.sites;
  const camera = { ...DEFAULT_CAMERA };
  const targetCamera = { ...DEFAULT_CAMERA };
  let width = 0;
  let height = 0;
  let dpr = 1;
  let frameHandle = 0;
  let animatingSwitch = false;
  let switchProgress = 1;
  let lastFrameTime = 0;
  let destroyed = false;

  const activePointers = new Map<number, { x: number; y: number }>();
  let dragPointer: number | null = null;
  let lastPointer = { x: 0, y: 0 };
  let pinchAngle = 0;
  let pinchDistance = 0;

  const field = (name: string) => root.querySelector(`[data-field="${name}"]`);

  function updateInfo(announce = false) {
    const info = lattices[mode];
    root.dataset.mode = mode;
    setText(field('summary'), info.summary);
    setText(field('equivalent'), String(info.equivalent));
    setText(field('equivalentFormula'), info.equivalentFormula);
    setText(field('neighbors'), info.neighbors);
    setText(field('packingNumber'), info.packingNumber);

    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.lattice === mode));
    }

    if (announce && liveRegion) {
      liveRegion.textContent = zh
        ? `已切换到${info.name}（${info.abbr}），每个晶胞等效原子数 ${info.equivalent}，配位数 ${info.neighbors}。`
        : `${info.name} (${info.abbr}) selected: ${info.equivalent} equivalent atoms per cell, coordination number ${info.neighbors}.`;
    }
  }

  function rotatePoint(x: number, y: number, z: number) {
    const cy = Math.cos(camera.yaw);
    const sy = Math.sin(camera.yaw);
    const cp = Math.cos(camera.pitch);
    const sp = Math.sin(camera.pitch);
    const cr = Math.cos(camera.roll);
    const sr = Math.sin(camera.roll);

    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    return {
      x: x1 * cr - y2 * sr,
      y: x1 * sr + y2 * cr,
      z: z2,
    };
  }

  function project(x: number, y: number, z: number, scale: number, centerX: number, centerY: number) {
    const p = rotatePoint(x, y, z);
    return {
      x: centerX + p.x * scale,
      y: centerY - p.y * scale,
      depth: p.z,
    };
  }

  // Split projected edges where a sphere overlaps. Omit spans behind its front surface.
  function getVisibleEdgeSegments(a: ProjectedSite, b: ProjectedSite, spheres: ProjectedSite[], lineWidth: number, scale: number) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.depth - a.depth;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return [];
    const steps = Math.ceil(distance);
    const segments: DrawSegment[] = [];
    let start = -1;
    for (let i=0; i<=steps; i++) {
      const t = (i + .5) / steps;
      const x = a.x + dx*t, y = a.y + dy*t, depth = a.depth + dz*t;
      const occluded = i === steps || spheres.some(s => {
        const d2 = (s.x-x)**2 + (s.y-y)**2;
        return d2 < s.radius**2 && (depth - s.depth)*scale < Math.sqrt(s.radius**2-d2);
      });
      if (occluded && start >= 0) {
        const end = i / steps;
        segments.push({ ax:a.x+start*dx, ay:a.y+start*dy, bx:a.x+end*dx, by:a.y+end*dy,
          depth:a.depth+dz*(start+end)/2, lineWidth });
        start = -1;
      } else if (!occluded && start < 0) start = i / steps;
    }
    return segments;
  }

  function drawEdgeSegment(segment: DrawSegment, maxDepth: number) {
    const nearFactor = clamp(0.5 + segment.depth / (2 * maxDepth || 1), 0.2, 1);
    context.strokeStyle = rgbMix(palette.edge, [255, 255, 255], dark ? nearFactor * 0.06 : nearFactor * 0.03);
    context.globalAlpha = 0.5 + nearFactor * 0.45;
    context.lineWidth = segment.lineWidth * (0.88 + nearFactor * 0.2);
    context.lineCap = 'butt';
    context.beginPath();
    context.moveTo(segment.ax, segment.ay);
    context.lineTo(segment.bx, segment.by);
    context.stroke();
    context.globalAlpha = 1;
  }

  function drawSphere(sphere: ProjectedSite, alpha: number) {
    const r = sphere.radius;
    if (r < 0.5 || alpha <= 0.01) return;
    const isCorner = sphere.kind === 'corner';
    const base = isCorner ? palette.corner : palette.body;
    const shadow = isCorner ? palette.cornerShadow : palette.bodyShadow;

    context.save();
    context.globalAlpha = alpha;
    context.shadowColor = palette.halo;
    context.shadowBlur = r * .24;
    context.shadowOffsetY = r * .16;

    const gradient = context.createRadialGradient(
      sphere.x - r * 0.34,
      sphere.y - r * 0.38,
      r * 0.05,
      sphere.x + r * 0.06,
      sphere.y + r * 0.08,
      r * 1.18,
    );
    gradient.addColorStop(0, rgbMix([255, 255, 255], base, 0.14));
    gradient.addColorStop(0.22, rgbMix(base, [255, 255, 255], 0.38));
    gradient.addColorStop(0.58, rgbMix(base, shadow, 0.18));
    gradient.addColorStop(0.88, rgbMix(base, shadow, 0.94));
    gradient.addColorStop(1, rgbMix(shadow, [22, 34, 48], dark ? 0.18 : 0.14));
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(sphere.x, sphere.y, r, 0, Math.PI * 2);
    context.fill();
    context.shadowColor = 'transparent';

    const rim = context.createRadialGradient(
      sphere.x + r * 0.32,
      sphere.y + r * 0.34,
      r * 0.35,
      sphere.x + r * 0.16,
      sphere.y + r * 0.22,
      r * 1.02,
    );
    const rimTint: RGB = isCorner ? [197, 222, 246] : [255, 218, 185];
    rim.addColorStop(0, rgba([255, 255, 255], 0));
    rim.addColorStop(0.82, rgba(rimTint, 0.02));
    rim.addColorStop(1, rgba(rimTint, dark ? 0.22 : 0.16));
    context.fillStyle = rim;
    context.beginPath();
    context.arc(sphere.x, sphere.y, r * 0.985, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = rgba(shadow, 0.42);
    context.lineWidth = Math.max(0.7, r * 0.032);
    context.beginPath();
    context.arc(sphere.x, sphere.y, r - context.lineWidth * 0.5, 0, Math.PI * 2);
    context.stroke();

    const specular = context.createRadialGradient(
      sphere.x - r * 0.34,
      sphere.y - r * 0.38,
      0,
      sphere.x - r * 0.34,
      sphere.y - r * 0.38,
      r * 0.34,
    );
    specular.addColorStop(0, dark ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.95)');
    specular.addColorStop(0.42, 'rgba(255,255,255,0.42)');
    specular.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = specular;
    context.beginPath();
    context.ellipse(sphere.x - r * 0.33, sphere.y - r * 0.37, r * 0.32, r * 0.24, -0.58, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawGroundShadow(centerX: number, centerY: number, cellSpan: number) {
    const y = centerY + cellSpan * 0.64;
    const rx = cellSpan * 0.46;
    const ry = cellSpan * 0.062;
    const gradient = context.createRadialGradient(centerX, y, rx * 0.05, centerX, y, rx);
    gradient.addColorStop(0, dark ? 'rgba(2, 8, 18, 0.26)' : 'rgba(51, 79, 112, 0.13)');
    gradient.addColorStop(0.5, dark ? 'rgba(2, 8, 18, 0.11)' : 'rgba(51, 79, 112, 0.055)');
    gradient.addColorStop(1, 'rgba(51, 79, 112, 0)');
    context.save();
    context.translate(centerX, y);
    context.scale(1, ry / rx);
    context.translate(-centerX, -y);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(centerX, y, rx, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawAxisTriad(scale: number) {
    const margin = Math.max(26, Math.min(44, width * 0.055));
    const originX = margin + scale * 0.11;
    const originY = height - margin - scale * 0.1;
    const length = clamp(scale * 0.23, 20, 31);
    const axes = [
      { end: rotatePoint(1, 0, 0), label: 'a' },
      { end: rotatePoint(0, 1, 0), label: 'b' },
      { end: rotatePoint(0, 0, 1), label: 'c' },
    ].sort((a, b) => a.end.z - b.end.z);

    context.save();
    context.font = `500 10.5px ${getComputedStyle(root).getPropertyValue('--sans') || 'sans-serif'}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (const axis of axes) {
      const ex = originX + axis.end.x * length;
      const ey = originY - axis.end.y * length;
      context.strokeStyle = palette.edgeFar;
      context.lineWidth = 1.2;
      context.beginPath();
      context.moveTo(originX, originY);
      context.lineTo(ex, ey);
      context.stroke();
      context.fillStyle = dark ? 'rgba(169, 197, 224, 0.78)' : 'rgba(82, 111, 142, 0.78)';
      context.beginPath();
      context.arc(ex, ey, 1.9, 0, Math.PI * 2);
      context.fill();
      const planarLength = Math.hypot(axis.end.x, axis.end.y) || 1;
      const labelOffset = 11;
      context.fillStyle = dark ? 'rgba(183, 207, 231, 0.78)' : 'rgba(75, 103, 134, 0.78)';
      context.fillText(axis.label, ex + (axis.end.x / planarLength) * labelOffset, ey - (axis.end.y / planarLength) * labelOffset);
    }
    context.restore();
  }

  function renderScene() {
    if (width <= 0 || height <= 0) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);

    const compact = width < 460;
    const paddingX = compact ? Math.max(44, width * 0.13) : Math.max(52, width * 0.11);
    const scale = Math.min((width - paddingX) / 2.02, (height - 24) / 2.02);
    const centerX = width * 0.5;
    const centerY = height * 0.485;

    drawGroundShadow(centerX, centerY, scale * 1.45);

    const easeOut = 1 - Math.pow(1 - switchProgress, 3);
    const projected: ProjectedSite[] = sites.map((site) => {
      const isCorner = site.kind === 'corner';
      const factor = isCorner ? 1 : 0.72 + 0.28 * easeOut;
      const p = project(
        (site.position[0] - 0.5) * factor,
        (site.position[1] - 0.5) * factor,
        (site.position[2] - 0.5) * factor,
        scale,
        centerX,
        centerY,
      );
      const baseRadius = isCorner ? scale * 0.126 : scale * 0.104;
      return {
        ...p,
        radius: baseRadius * (1 + p.depth * 0.045) * (isCorner ? 1 : Math.max(0.05, easeOut)),
        kind: site.kind,
      };
    });

    type DrawItem =
      | { type: 'edge'; depth: number; segment: DrawSegment }
      | { type: 'sphere'; depth: number; sphere: ProjectedSite; alpha: number };
    const items: DrawItem[] = [];
    const lineWidth = Math.max(1.15, scale * 0.0085);
    for (const [i, j] of CUBE_EDGES) {
      for (const segment of getVisibleEdgeSegments(projected[i], projected[j], projected, lineWidth, scale)) {
        items.push({ type: 'edge', depth: segment.depth, segment });
      }
    }
    for (const sphere of projected) {
      items.push({
        type: 'sphere',
        depth: sphere.depth,
        sphere,
        alpha: sphere.kind === 'corner' ? 1 : clamp(easeOut * 1.2, 0, 1),
      });
    }
    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) {
      if (item.type === 'edge') drawEdgeSegment(item.segment, 0.87);
      else drawSphere(item.sphere, item.alpha);
    }

    if (width >= 360) drawAxisTriad(scale);
  }

  function cameraIsSettling(): boolean {
    return (
      Math.abs(targetCamera.yaw - camera.yaw) > 0.0004 ||
      Math.abs(targetCamera.pitch - camera.pitch) > 0.0004 ||
      Math.abs(targetCamera.roll - camera.roll) > 0.0004
    );
  }

  function requestFrame() {
    if (destroyed || frameHandle) return;
    frameHandle = window.requestAnimationFrame(tick);
  }

  function tick(now: number) {
    frameHandle = 0;
    const dt = Math.min(48, lastFrameTime ? now - lastFrameTime : 16.7);
    lastFrameTime = now;

    if (!reducedMotion && cameraIsSettling()) {
      const t = 1 - Math.exp(-dt * 0.021);
      camera.yaw += (targetCamera.yaw - camera.yaw) * t;
      camera.pitch += (targetCamera.pitch - camera.pitch) * t;
      camera.roll += (targetCamera.roll - camera.roll) * t;
    } else {
      camera.yaw = targetCamera.yaw;
      camera.pitch = targetCamera.pitch;
      camera.roll = targetCamera.roll;
    }

    if (animatingSwitch) {
      switchProgress = reducedMotion ? 1 : Math.min(1, switchProgress + dt / 260);
      if (switchProgress >= 1) animatingSwitch = false;
    }

    renderScene();

    if ((!reducedMotion && cameraIsSettling()) || animatingSwitch) requestFrame();
  }

  function renderImmediate() {
    camera.yaw = targetCamera.yaw;
    camera.pitch = targetCamera.pitch;
    camera.roll = targetCamera.roll;
    switchProgress = 1;
    animatingSwitch = false;
    renderScene();
  }

  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    renderScene();
  }

  function selectLattice(next: LatticeId) {
    if (next !== 'sc' && next !== 'bcc' && next !== 'fcc') return;
    mode = next;
    sites = lattices[next].sites;
    updateInfo(true);
    switchProgress = reducedMotion ? 1 : 0;
    animatingSwitch = !reducedMotion;
    if (reducedMotion) renderImmediate();
    else requestFrame();
  }

  function resetView(announce = true) {
    const twoPi = Math.PI * 2;
    targetCamera.yaw = DEFAULT_CAMERA.yaw + Math.round((targetCamera.yaw - DEFAULT_CAMERA.yaw) / twoPi) * twoPi;
    targetCamera.pitch = DEFAULT_CAMERA.pitch;
    targetCamera.roll = DEFAULT_CAMERA.roll;
    if (announce && liveRegion) {
      liveRegion.textContent = zh ? '视角已复位。' : 'View reset to default orientation.';
    }
    if (reducedMotion) renderImmediate();
    else requestFrame();
  }

  function rotateBy(dYaw: number, dPitch: number, dRoll = 0, immediate = false) {
    targetCamera.yaw += dYaw;
    targetCamera.pitch = clamp(targetCamera.pitch + dPitch, -MAX_PITCH, MAX_PITCH);
    targetCamera.roll = clamp(targetCamera.roll + dRoll, -MAX_ROLL, MAX_ROLL);
    if (reducedMotion || immediate) renderImmediate();
    else requestFrame();
  }

  for (const button of buttons) {
    button.addEventListener('click', () => selectLattice(button.dataset.lattice as LatticeId));
  }
  resetButton?.addEventListener('click', () => {
    resetView();
    canvas.focus({ preventScroll: true });
  });

  canvas.addEventListener('keydown', (event: KeyboardEvent) => {
    const step = (event.shiftKey ? 18 : 9) * (Math.PI / 180);
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        rotateBy(-step, 0);
        break;
      case 'ArrowRight':
        event.preventDefault();
        rotateBy(step, 0);
        break;
      case 'ArrowUp':
        event.preventDefault();
        rotateBy(0, -step);
        break;
      case 'ArrowDown':
        event.preventDefault();
        rotateBy(0, step);
        break;
      case 'Home':
      case 'r':
      case 'R':
        event.preventDefault();
        resetView();
        break;
    }
  });

  canvas.addEventListener('pointerdown', (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    root.dataset.dragging = 'true';
    if (activePointers.size === 1) {
      dragPointer = event.pointerId;
      lastPointer = { x: event.clientX, y: event.clientY };
    } else if (activePointers.size === 2) {
      const [p1, p2] = Array.from(activePointers.values());
      pinchAngle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      pinchDistance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    }
  });

  canvas.addEventListener('pointermove', (event: PointerEvent) => {
    if (!activePointers.has(event.pointerId)) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size >= 2) {
      const [p1, p2] = Array.from(activePointers.values());
      const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const distance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const deltaAngle = angle - pinchAngle;
      const deltaPinch = (distance - pinchDistance) * 0.006;
      pinchAngle = angle;
      pinchDistance = distance;
      rotateBy(0, 0, deltaAngle + deltaPinch, true);
      return;
    }
    if (dragPointer !== event.pointerId) return;
    const dx = event.clientX - lastPointer.x;
    const dy = event.clientY - lastPointer.y;
    lastPointer = { x: event.clientX, y: event.clientY };
    rotateBy(dx * 0.0085, dy * 0.0085, 0, true);
  });

  const releasePointer = (event: PointerEvent) => {
    if (!activePointers.has(event.pointerId)) return;
    activePointers.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (activePointers.size === 1) {
      const [id, point] = Array.from(activePointers.entries())[0];
      dragPointer = id;
      lastPointer = { ...point };
    } else {
      dragPointer = null;
      if (activePointers.size === 0) delete root.dataset.dragging;
    }
  };
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('lostpointercapture', releasePointer);
  canvas.addEventListener('dblclick', () => resetView());

  const themeObserver = new MutationObserver(() => {
    const nextDark = document.documentElement.dataset.theme === 'dark';
    if (nextDark !== dark) {
      dark = nextDark;
      palette = createPalette(dark);
      renderScene();
    }
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const onMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion = event.matches;
    if (reducedMotion) renderImmediate();
  };
  motionQuery.addEventListener('change', onMotionChange);

  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(stage);

  function cleanup() {
    if (destroyed) return;
    destroyed = true;
    if (frameHandle) window.cancelAnimationFrame(frameHandle);
    resizeObserver.disconnect();
    themeObserver.disconnect();
    motionQuery.removeEventListener('change', onMotionChange);
    delete root.dataset.bound;
    document.removeEventListener('astro:after-swap', onAfterSwap);
  }

  function onAfterSwap() {
    if (!root.isConnected) cleanup();
  }

  document.addEventListener('astro:after-swap', onAfterSwap);
  window.addEventListener('pagehide', e => { if (!e.persisted) cleanup(); });

  updateInfo(false);
  resizeCanvas();
  root.dataset.ready = 'true';
}

function bootCrystals() {
  document.querySelectorAll<HTMLElement>('[data-crystal-root]').forEach(initCrystal);
}

bootCrystals();
document.addEventListener('astro:page-load', bootCrystals);

export {};
