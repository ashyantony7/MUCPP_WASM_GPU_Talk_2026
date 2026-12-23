// Canvas figures. Each one only runs while its slide is on screen.
// Step numbers are reveal.js fragment indices: -1 is the slide before the first click.
const Figures = (() => {
  const INK = {
    ink: '#26231F', soft: '#57514A', mute: '#8E867A',
    clay: '#B5654A', slate: '#56708A', sage: '#7D8F6E', ochre: '#C69A4C', rose: '#C9918F',
  };

  // HiDPI canvas sized in slide coordinates, accounting for reveal's scale.
  function fit(canvas, reveal) {
    const w = parseFloat(canvas.style.width), h = parseFloat(canvas.style.height);
    const s = Math.min(3, (window.devicePixelRatio || 1) * Math.max(1, reveal.getScale()));
    canvas.width = Math.round(w * s);
    canvas.height = Math.round(h * s);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(s, 0, 0, s, 0, 0);
    return { ctx, w, h };
  }

  // GPU basics: shared rectangle
  // Both "how a GPU draws" slides use the same screen frame and the same (tilted) rectangle, so the story carries over.
  const MONO = '"JetBrains Mono", monospace';
  const RECT = (() => {
    const F = { x0: 56, y0: 24, x1: 736, y1: 556 };
    const C = { x: (F.x0 + F.x1) / 2, y: (F.y0 + F.y1) / 2, hx: (F.x1 - F.x0) / 2, hy: (F.y1 - F.y0) / 2 };
    return { F, C, H: { x: 185, y: 115 }, TILT: 0.2 };
  })();
  // gl_VertexID → corner (y-down: +1 is the bottom edge)
  const CORNER = [0, 1, 2, 3].map((i) => [(i & 1) ? 1 : -1, (i & 2) ? -1 : 1]);
  function rectCorners(tiltAmount) {
    const ang = -RECT.TILT * tiltAmount, ca = Math.cos(ang), sa = Math.sin(ang);
    return CORNER.map(([cx, cy]) => {
      const lx = cx * RECT.H.x, ly = cy * RECT.H.y;
      return [RECT.C.x + ca * lx - sa * ly, RECT.C.y + sa * lx + ca * ly];
    });
  }
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  function poly(ctx, pts) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  function frameAxes(ctx, alpha) {
    const { F, C } = RECT;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = INK.mute; ctx.lineWidth = 1.2;
    ctx.strokeRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0);
    ctx.fillStyle = INK.mute; ctx.font = `400 14px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('\u22121', F.x0, F.y1 + 22); ctx.fillText('0', C.x, F.y1 + 22); ctx.fillText('+1', F.x1, F.y1 + 22);
    ctx.textAlign = 'right';
    ctx.fillText('+1', F.x0 - 10, F.y0 + 5); ctx.fillText('\u22121', F.x0 - 10, F.y1 + 5);
    ctx.restore();
  }
  function vertexDots(ctx, P, alpha, extra) {
    ctx.save();
    ctx.globalAlpha = alpha;
    P.forEach(([x, y], i) => {
      ctx.fillStyle = '#FBFAF8';
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK.ink;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      const dx = x - RECT.C.x, dy = y - RECT.C.y, len = Math.hypot(dx, dy) || 1;
      const lx = Math.max(64, Math.min(696, x + (dx / len) * 34)), ly = y + (dy / len) * 30;
      ctx.textAlign = 'center';
      ctx.font = `500 20px ${MONO}`; ctx.fillStyle = INK.ink;
      ctx.fillText(String(i), lx, ly + 7);
      if (extra && extra.alpha > 0.01) {
        ctx.globalAlpha = alpha * extra.alpha;
        ctx.font = `400 13.5px ${MONO}`; ctx.fillStyle = INK.soft;
        ctx.fillText(extra.text(i, x, y), lx, ly + (dy < 0 ? -16 : 28));
        ctx.globalAlpha = alpha;
      }
    });
    ctx.restore();
  }

  // GPU basics 1: vertices
  // step -1: a filled rectangle · 0: four vertices · 1: vertex shader in clip space · 2: triangle strip
  function vertsFigure(canvas, reveal) {
    let g = fit(canvas, reveal);
    const { F, C, H } = RECT;
    let step = -1, last = 0;
    const v = { fill: 1, dots: 0, frame: 0, coords: 0, tri: 0 };
    let tilt = 0;
    const TILT = RECT.TILT, TILT_SECS = 1.3;
    const targets = () => ({
      fill: step < 0 ? 1 : 0,
      dots: step >= 0 ? 1 : 0,
      frame: step >= 1 ? 1 : 0,
      coords: step === 1 ? 1 : 0,
      tri: step >= 2 ? 1 : 0,
    });
    const fmt = (n) => (n < -0.005 ? '\u2212' : '') + Math.abs(n).toFixed(2);

    return {
      setStep(n) { step = n; },
      snap() { Object.assign(v, targets()); tilt = step >= 1 ? 1 : 0; last = 0; },
      resize() { g = fit(canvas, reveal); },
      frame(t) {
        const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
        const tg = targets();
        for (const k in v) v[k] += (tg[k] - v[k]) * (1 - Math.exp(-dt * 9));
        const tiltTo = step >= 1 ? 1 : 0;
        tilt = tiltTo > tilt ? Math.min(tiltTo, tilt + dt / TILT_SECS) : Math.max(tiltTo, tilt - dt / TILT_SECS);

        const { ctx, w, h } = g;
        ctx.clearRect(0, 0, w, h);

        const P = rectCorners(smooth(0, 1, tilt));
        const ox = C.x, oy = C.y;
        const quad = [P[0], P[1], P[3], P[2]];

        if (v.frame > 0.01) {
          ctx.save();
          ctx.globalAlpha = v.frame * (1 - 0.45 * v.tri);
          ctx.strokeStyle = INK.mute; ctx.lineWidth = 1.2;
          ctx.strokeRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0);
          ctx.setLineDash([4, 6]); ctx.strokeStyle = '#C9C3B8'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(F.x0, C.y); ctx.lineTo(F.x1, C.y); ctx.moveTo(C.x, F.y0); ctx.lineTo(C.x, F.y1); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = INK.mute; ctx.font = `400 14px ${MONO}`;
          ctx.textAlign = 'center';
          ctx.fillText('\u22121', F.x0, F.y1 + 22); ctx.fillText('0', C.x, F.y1 + 22); ctx.fillText('+1', F.x1, F.y1 + 22);
          ctx.textAlign = 'right';
          ctx.fillText('+1', F.x0 - 10, F.y0 + 5); ctx.fillText('\u22121', F.x0 - 10, F.y1 + 5);
          ctx.textAlign = 'left';
          ctx.fillText('screen \u00b7 clip space', F.x0 + 14, F.y0 + 26);
          ctx.restore();
        }

        if (v.fill > 0.01) {
          poly(ctx, quad);
          ctx.fillStyle = `rgba(181,101,74,${0.2 * v.fill})`; ctx.fill();
          ctx.globalAlpha = v.fill; ctx.strokeStyle = INK.clay; ctx.lineWidth = 2.4; ctx.stroke();
          ctx.globalAlpha = 1;
        }
        const ghost = (1 - v.fill) * (1 - v.tri) * 0.55;
        if (ghost > 0.01) {
          ctx.save(); poly(ctx, quad); ctx.setLineDash([6, 7]);
          ctx.globalAlpha = ghost; ctx.strokeStyle = INK.mute; ctx.lineWidth = 1.4; ctx.stroke();
          ctx.restore();
        }

        const ph = (t % 4.4) / 4.4;
        const toB = smooth(0.42, 0.52, ph) - smooth(0.92, 1.0, ph);
        if (v.tri > 0.01) {
          const fillA = smooth(0.35, 1, v.tri);
          const triA = [P[0], P[1], P[2]], triB = [P[1], P[3], P[2]];
          poly(ctx, triA); ctx.fillStyle = `rgba(181,101,74,${fillA * (0.12 + 0.16 * (1 - toB))})`; ctx.fill();
          poly(ctx, triB); ctx.fillStyle = `rgba(86,112,138,${fillA * (0.12 + 0.16 * toB)})`; ctx.fill();
          ctx.lineWidth = 2; ctx.lineJoin = 'round';
          ctx.globalAlpha = fillA;
          poly(ctx, quad); ctx.strokeStyle = INK.soft; ctx.stroke();
          ctx.globalAlpha = 1;
          const d = clamp(v.tri / 0.6);
          ctx.beginPath(); ctx.moveTo(P[1][0], P[1][1]);
          ctx.lineTo(P[1][0] + (P[2][0] - P[1][0]) * d, P[1][1] + (P[2][1] - P[1][1]) * d);
          ctx.strokeStyle = INK.ink; ctx.lineWidth = 2; ctx.stroke();
          const cen = (q) => [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3];
          ctx.font = `italic 400 30px Fraunces, Georgia, serif`; ctx.textAlign = 'center';
          let c = cen(triA); ctx.fillStyle = INK.clay; ctx.globalAlpha = fillA; ctx.fillText('A', c[0], c[1] + 10);
          c = cen(triB); ctx.fillStyle = INK.slate; ctx.fillText('B', c[0], c[1] + 10);
          const y = 612, x0 = C.x - 60, sp = 40;
          const bx = x0 - 18 + toB * sp;
          ctx.fillStyle = toB < 0.5 ? 'rgba(181,101,74,.16)' : 'rgba(86,112,138,.16)';
          ctx.strokeStyle = toB < 0.5 ? INK.clay : INK.slate; ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.roundRect(bx, y - 26, sp * 2 + 36, 38, 7); ctx.fill(); ctx.stroke();
          ctx.font = `500 22px ${MONO}`; ctx.fillStyle = INK.ink;
          for (let i = 0; i < 4; i++) ctx.fillText(String(i), x0 + i * sp, y);
          ctx.font = `400 15px ${MONO}`; ctx.fillStyle = INK.soft;
          ctx.textAlign = 'right'; ctx.fillText('triangle strip', x0 - 40, y - 2);
          ctx.textAlign = 'left';  ctx.fillText(`\u2192 triangle ${toB < 0.5 ? 'A' : 'B'}`, x0 + 3 * sp + 40, y - 2);
          ctx.globalAlpha = 1; ctx.textAlign = 'left';
        }

        if (v.dots > 0.01) {
          ctx.save();
          ctx.globalAlpha = v.dots;
          P.forEach(([x, y], i) => {
            ctx.fillStyle = '#FBFAF8';
            ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = INK.ink;
            ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
            const dx = x - ox, dy = y - oy, len = Math.hypot(dx, dy) || 1;
            const lx = Math.max(64, Math.min(w - 64, x + (dx / len) * 34)), ly = y + (dy / len) * 30;
            ctx.textAlign = 'center';
            ctx.font = `500 20px ${MONO}`; ctx.fillStyle = INK.ink;
            ctx.fillText(String(i), lx, ly + 7);
            if (v.coords > 0.01) {
              const cx = (x - C.x) / C.hx, cy = -(y - C.y) / C.hy;
              ctx.globalAlpha = v.dots * v.coords;
              ctx.font = `400 13.5px ${MONO}`; ctx.fillStyle = INK.soft;
              ctx.fillText(`(${fmt(cx)}, ${fmt(cy)})`, lx, ly + (dy < 0 ? -16 : 28));
              ctx.globalAlpha = v.dots;
            }
          });
          ctx.restore();
        }
      },
    };
  }

  // GPU basics 2: pixels
  // step -1: the two triangles from the last slide · 0: rasterizer · 1: fragment shader · 2: interpolation
  // No animation: each click switches state instantly.
  function pixelsFigure(canvas, reveal) {
    let g = fit(canvas, reveal);
    const { F } = RECT;
    const CELL = 28;
    const P = rectCorners(1);
    const triA = [P[0], P[1], P[2]], triB = [P[1], P[3], P[2]];
    const edge = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const inside = (t, p) => {
      const e0 = edge(t[0], t[1], p), e1 = edge(t[1], t[2], p), e2 = edge(t[2], t[0], p);
      return (e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0);
    };
    const ca = Math.cos(RECT.TILT), sa = Math.sin(RECT.TILT);
    const uvOf = (x, y) => {
      const dx = x - RECT.C.x, dy = y - RECT.C.y;
      return [(ca * dx - sa * dy) / (2 * RECT.H.x) + 0.5, 0.5 - (sa * dx + ca * dy) / (2 * RECT.H.y)];
    };

    const cells = [];
    const GX = F.x0 + ((F.x1 - F.x0) % CELL) / 2, GY = F.y0 + ((F.y1 - F.y0) % CELL) / 2;
    for (let y = GY; y + CELL <= F.y1 + 0.5; y += CELL) {
      for (let x = GX; x + CELL <= F.x1 + 0.5; x += CELL) {
        const c = [x + CELL / 2, y + CELL / 2];
        const tri = inside(triA, c) ? 1 : inside(triB, c) ? 2 : 0;
        cells.push({ x, y, cx: c[0], cy: c[1], tri, uv: uvOf(c[0], c[1]) });
      }
    }
    const gx1 = GX + Math.floor((F.x1 - F.x0) / CELL) * CELL, gy1 = GY + Math.floor((F.y1 - F.y0) / CELL) * CELL;

    const CLAY = [181, 101, 74], SLATE = [86, 112, 138], GREY = [142, 134, 122];
    const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

    let step = -1;
    let v = { tri: 1, grid: 0, dots: 0, uvl: 0 };
    const targets = () => ({ tri: step < 0 ? 1 : 0, grid: step >= 0 ? 1 : 0, dots: step === 0 ? 1 : 0, uvl: step >= 2 ? 1 : 0 });
    const UV = ['(0, 0)', '(1, 0)', '(0, 1)', '(1, 1)'];

    return {
      setStep(n) { step = n; },
      snap() {},
      resize() { g = fit(canvas, reveal); },
      frame(t) {
        v = targets();
        const { ctx, w, h } = g;
        ctx.clearRect(0, 0, w, h);

        frameAxes(ctx, 0.55);

        if (v.grid > 0.01) {
          ctx.save(); ctx.globalAlpha = v.grid; ctx.strokeStyle = '#DDD8CF'; ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = GX; x <= gx1 + 0.5; x += CELL) { ctx.moveTo(x + 0.5, GY); ctx.lineTo(x + 0.5, gy1); }
          for (let y = GY; y <= gy1 + 0.5; y += CELL) { ctx.moveTo(GX, y + 0.5); ctx.lineTo(gx1, y + 0.5); }
          ctx.stroke(); ctx.restore();
        }

        if (step >= 0) {
          for (const c of cells) {
            if (!c.tri) continue;
            ctx.fillStyle = step === 0 ? rgba(GREY, 0.3)
              : rgba(step === 1 ? CLAY : mix(CLAY, SLATE, clamp(c.uv[0])), 0.86);
            ctx.fillRect(c.x + 1, c.y + 1, CELL - 1, CELL - 1);
          }
        }

        if (v.dots > 0.01) {
          ctx.save(); ctx.globalAlpha = v.dots;
          for (const c of cells) {
            const hit = c.tri && step >= 0;
            ctx.fillStyle = hit ? INK.soft : '#D3CDC3';
            ctx.beginPath(); ctx.arc(c.cx, c.cy, hit ? 2.2 : 1.4, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }

        poly(ctx, triA); ctx.fillStyle = `rgba(181,101,74,${0.28 * v.tri})`; ctx.fill();
        poly(ctx, triB); ctx.fillStyle = `rgba(86,112,138,${0.12 * v.tri})`; ctx.fill();
        ctx.save();
        ctx.lineWidth = 2 - 0.8 * (1 - v.tri); ctx.lineJoin = 'round';
        ctx.globalAlpha = 0.45 + 0.55 * v.tri;
        poly(ctx, [P[0], P[1], P[3], P[2]]); ctx.strokeStyle = INK.soft; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(P[1][0], P[1][1]); ctx.lineTo(P[2][0], P[2][1]); ctx.strokeStyle = INK.ink; ctx.stroke();
        ctx.restore();
        if (v.tri > 0.01) {
          const cen = (q) => [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3];
          ctx.save(); ctx.globalAlpha = v.tri;
          ctx.font = `italic 400 30px Fraunces, Georgia, serif`; ctx.textAlign = 'center';
          let c = cen(triA); ctx.fillStyle = INK.clay; ctx.fillText('A', c[0], c[1] + 10);
          c = cen(triB); ctx.fillStyle = INK.slate; ctx.fillText('B', c[0], c[1] + 10);
          ctx.restore();
        }

        vertexDots(ctx, P, 1, { alpha: v.uvl, text: (i) => `uv ${UV[i]}` });
      },
    };
  }

  // GPU basics 3: the whole pipeline, small
  // Four thumbnails of the same tilted rectangle, one per stage. Static: the slide's clicks are plain HTML fragments.
  function pipeFigure(canvas, reveal) {
    let g = fit(canvas, reveal);
    const PW = 214, PH = 170, GAP = 46, S = 0.42;
    const P0 = rectCorners(1).map(([x, y]) => [(x - RECT.C.x) * S, (y - RECT.C.y) * S]);
    const CELL = 12;
    const edge = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const inTri = (t, p) => {
      const e0 = edge(t[0], t[1], p), e1 = edge(t[1], t[2], p), e2 = edge(t[2], t[0], p);
      return (e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0);
    };
    const triA = [P0[0], P0[1], P0[2]], triB = [P0[1], P0[3], P0[2]], quad = [P0[0], P0[1], P0[3], P0[2]];
    const cells = [];
    for (let y = -PH / 2 + 1; y + CELL <= PH / 2; y += CELL)
      for (let x = -PW / 2 + 5; x + CELL <= PW / 2; x += CELL) {
        const c = [x + CELL / 2, y + CELL / 2];
        if (inTri(triA, c) || inTri(triB, c)) cells.push([x, y]);
      }
    const LABELS = ['Vertex shader', 'Triangles', 'Rasterizer', 'Fragment shader'];

    function panel(ctx, k) {
      ctx.fillStyle = '#F2F0EB';
      ctx.beginPath(); ctx.roundRect(-PW / 2, -PH / 2, PW, PH, 6); ctx.fill();
      if (k >= 2) {
        ctx.strokeStyle = '#E2DDD4'; ctx.lineWidth = 1; ctx.beginPath();
        for (let x = -PW / 2 + 5; x <= PW / 2; x += CELL) { ctx.moveTo(x + 0.5, -PH / 2 + 1); ctx.lineTo(x + 0.5, PH / 2 - 1); }
        for (let y = -PH / 2 + 1; y <= PH / 2; y += CELL) { ctx.moveTo(-PW / 2, y + 0.5); ctx.lineTo(PW / 2, y + 0.5); }
        ctx.stroke();
        ctx.fillStyle = k === 2 ? 'rgba(142,134,122,.32)' : 'rgba(181,101,74,.86)';
        for (const [x, y] of cells) ctx.fillRect(x + 1, y + 1, CELL - 1, CELL - 1);
      }
      if (k === 1) {
        poly(ctx, triA); ctx.fillStyle = 'rgba(181,101,74,.28)'; ctx.fill();
        poly(ctx, triB); ctx.fillStyle = 'rgba(86,112,138,.14)'; ctx.fill();
      }
      ctx.save();
      poly(ctx, quad);
      if (k === 0) { ctx.setLineDash([4, 5]); ctx.strokeStyle = INK.mute; ctx.lineWidth = 1.2; }
      else { ctx.strokeStyle = k === 1 ? INK.soft : 'rgba(87,81,74,.5)'; ctx.lineWidth = k === 1 ? 1.6 : 1; }
      ctx.stroke(); ctx.setLineDash([]);
      if (k === 1) { ctx.beginPath(); ctx.moveTo(...P0[1]); ctx.lineTo(...P0[2]); ctx.strokeStyle = INK.ink; ctx.lineWidth = 1.4; ctx.stroke(); }
      ctx.restore();
      if (k <= 1) {
        ctx.fillStyle = INK.ink;
        for (const [x, y] of P0) { ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); }
      }
    }

    function draw() {
      const { ctx, w, h } = g;
      ctx.clearRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) {
        const cx = PW / 2 + k * (PW + GAP), cy = PH / 2;
        ctx.save(); ctx.translate(cx, cy); panel(ctx, k); ctx.restore();
        ctx.fillStyle = INK.ink; ctx.font = '400 19px "IBM Plex Sans", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(LABELS[k], cx, PH + 34);
        if (k < 3) {
          const ax = cx + PW / 2 + GAP / 2;
          ctx.strokeStyle = INK.mute; ctx.lineWidth = 1.5; ctx.beginPath();
          ctx.moveTo(ax - 10, cy); ctx.lineTo(ax + 9, cy); ctx.moveTo(ax + 3, cy - 6); ctx.lineTo(ax + 10, cy); ctx.lineTo(ax + 3, cy + 6);
          ctx.stroke();
        }
      }
    }
    draw();
    return {
      resize() { g = fit(canvas, reveal); draw(); },
      frame() {},
    };
  }

  // Instancing
  // step -1: one rectangle · 0: a loop of draw calls · 1: four instances · 2: a dense field ("a million")
  function instFigure(canvas, reveal) {
    let g = fit(canvas, reveal);
    const { F, C } = RECT;
    const COLS = [[181, 101, 74], [86, 112, 138], [125, 143, 110], [198, 154, 76]];
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
    const FOUR = [
      { x: 250, y: 168, hx: 110, hy: 68, a: -RECT.TILT, c: 0 },
      { x: 560, y: 160, hx: 118, hy: 52, a: 0.16, c: 1 },
      { x: 236, y: 410, hx: 82, hy: 82, a: 0.38, c: 2 },
      { x: 548, y: 404, hx: 136, hy: 58, a: -0.06, c: 3 },
    ];
    const FIELD = [];
    let z = 11; const rnd = () => ((z = (z * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1400; i++) {
      const hx = 4 + rnd() * 11, hy = 3 + rnd() * 8;
      FIELD.push({ x: F.x0 + 14 + rnd() * (F.x1 - F.x0 - 28), y: F.y0 + 14 + rnd() * (F.y1 - F.y0 - 28),
                   hx, hy, a: (rnd() - 0.5) * 1.2, c: (rnd() * 4) | 0 });
    }
    const corners = (r) => {
      const ca = Math.cos(r.a), sa = Math.sin(r.a);
      return CORNER.map(([cx, cy]) => [r.x + ca * cx * r.hx - sa * cy * r.hy, r.y + sa * cx * r.hx + ca * cy * r.hy]);
    };
    const quadOf = (P) => [P[0], P[1], P[3], P[2]];
    let step = -1;
    const READOUT = [
      '1 draw call \u00b7 4 vertices \u00d7 1 instance',
      '1,000,000 draw calls',
      '1 draw call \u00b7 4 vertices \u00d7 4 instances',
      '1 draw call \u00b7 4 vertices \u00d7 1,000,000 instances',
    ];

    function shape(ctx, r, alpha, dots) {
      const P = corners(r);
      poly(ctx, quadOf(P)); ctx.fillStyle = rgba(COLS[r.c], alpha); ctx.fill();
      if (dots) {
        ctx.fillStyle = INK.ink;
        for (const [x, y] of P) { ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill(); }
      }
    }

    return {
      setStep(n) { step = n; },
      snap() {},
      resize() { g = fit(canvas, reveal); },
      frame() {
        const { ctx, w, h } = g;
        ctx.clearRect(0, 0, w, h);
        frameAxes(ctx, 0.55);

        if (step <= 0) {
          const P = rectCorners(1);
          poly(ctx, quadOf(P)); ctx.fillStyle = 'rgba(181,101,74,.86)'; ctx.fill();
          vertexDots(ctx, P, 1);
        } else if (step === 1) {
          FOUR.forEach((r, i) => {
            shape(ctx, r, 0.86, true);
            ctx.fillStyle = '#FBFAF8'; ctx.font = `500 17px ${MONO}`; ctx.textAlign = 'center';
            ctx.fillText(`#${i}`, r.x, r.y + 6);
          });
        } else {
          for (const r of FIELD) shape(ctx, r, 0.8, false);
        }

        ctx.font = `400 15px ${MONO}`; ctx.textAlign = 'center';
        ctx.fillStyle = step === 0 ? INK.clay : INK.soft;
        ctx.fillText(READOUT[step + 1], C.x, 614);
        ctx.textAlign = 'left';
      },
    };
  }

  // SDF 1: how far from the edge?
  // Same tilted quad as before, seen in its own local space (v_local).
  // step -1: the rectangle · 0: its distance rings + a wandering dot with its shortest line to the edge (the one live animation) ·
  // 1: circle in the same quad, rings clipped to the quad (where the fragment shader runs) · 2: three shapes, one shader
  function sdRoundedRect(px, py, hx, hy, r) {
    r = Math.max(0, Math.min(r, hx, hy));
    const qx = Math.abs(px) - (hx - r), qy = Math.abs(py) - (hy - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  }
  function roundRectPath(ctx, hx, hy, r) {
    ctx.beginPath();
    ctx.roundRect(-hx, -hy, hx * 2, hy * 2, Math.max(0, Math.min(r, hx, hy)));
  }

  function distFigure(canvas, reveal) {
    let g = fit(canvas, reveal);
    const { C, H, TILT } = RECT;
    const RING = 16;
    let step = -1;
    const ca = Math.cos(-TILT), sa = Math.sin(-TILT);
    const toScreen = (lx, ly) => [C.x + ca * lx - sa * ly, C.y + sa * lx + ca * ly];
    const toLocal = (x, y) => { const dx = x - C.x, dy = y - C.y; return [ca * dx + sa * dy, -sa * dx + ca * dy]; };

    function shapePath(ctx, k, hx, hy, r) {
      if (k === 1) { ctx.beginPath(); ctx.arc(0, 0, Math.min(hx, hy), 0, Math.PI * 2); }
      else roundRectPath(ctx, hx, hy, k === 2 ? r : 0);
    }
    function isoPath(ctx, k, c) {
      if (k === 1) { const rr = Math.min(H.x, H.y) + c; if (rr <= 0) return false; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); return true; }
      const hx = H.x + c, hy = H.y + c; if (hx <= 0 || hy <= 0) return false;
      roundRectPath(ctx, hx, hy, Math.max(0, c)); return true;
    }
    function quadOutline(ctx, hx, hy, alpha) {
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.setLineDash([7, 7]); ctx.strokeStyle = INK.soft; ctx.lineWidth = 1.4;
      ctx.strokeRect(-hx, -hy, hx * 2, hy * 2);
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(-hx, -hy); ctx.stroke();
      ctx.restore();
    }
    function field(ctx, k, clip) {
      ctx.save();
      if (clip) {
        ctx.beginPath(); ctx.rect(-H.x, -H.y, H.x * 2, H.y * 2); ctx.clip();
        ctx.fillStyle = 'rgba(86,112,138,.07)'; ctx.fillRect(-H.x, -H.y, H.x * 2, H.y * 2);
      }
      shapePath(ctx, k, H.x, H.y, 0); ctx.fillStyle = 'rgba(181,101,74,.16)'; ctx.fill();
      for (let c = -RING * 7; c <= RING * 7; c += RING) {
        if (c === 0 || !isoPath(ctx, k, c)) continue;
        ctx.lineWidth = 1.2;
        if (c < 0) { ctx.strokeStyle = INK.clay; ctx.globalAlpha = 0.45; }
        else { ctx.strokeStyle = INK.slate; ctx.globalAlpha = Math.max(0.1, 0.5 - c / 220); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      shapePath(ctx, k, H.x, H.y, 0); ctx.strokeStyle = INK.ink; ctx.lineWidth = 2.6; ctx.stroke();
    }

    function probe(ctx, t) {
      const x = C.x + Math.cos(t * 0.37) * 250, y = C.y + Math.sin(t * 0.61) * 190;
      const [lx, ly] = toLocal(x, y);
      const d = sdRoundedRect(lx, ly, H.x, H.y, 0);
      let nx, ny;
      if (d > 0) { nx = Math.max(-H.x, Math.min(H.x, lx)); ny = Math.max(-H.y, Math.min(H.y, ly)); }
      else if (H.x - Math.abs(lx) < H.y - Math.abs(ly)) { nx = Math.sign(lx || 1) * H.x; ny = ly; }
      else { nx = lx; ny = Math.sign(ly || 1) * H.y; }
      const [ex, ey] = toScreen(nx, ny);
      const col = d < 0 ? INK.clay : INK.slate;

      ctx.strokeStyle = col; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ex, ey, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FBFAF8'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();

      const v = Math.round(d);
      const label = `d = ${v < 0 ? '\u2212' : v > 0 ? '+' : '\u2009'}${Math.abs(v)}`;
      ctx.font = `500 18px ${MONO}`;
      const tw = ctx.measureText('d = +000').width;
      const bx = Math.min(g.w - tw - 18, x + 16), by = y - 36;
      ctx.fillStyle = 'rgba(251,250,248,.94)'; ctx.fillRect(bx - 6, by - 4, tw + 12, 28);
      ctx.fillStyle = col; ctx.fillText(label, bx, by + 16);
    }

    const MINI = [
      { k: 0, x: 140, name: 'rectangle', rec: 'type 1 \u00b7 rad 0' },
      { k: 2, x: 396, name: 'rounded', rec: 'type 1 \u00b7 rad 24' },
      { k: 1, x: 652, name: 'circle', rec: 'type 2' },
    ];

    return {
      setStep(n) { step = n; },
      snap() {},
      resize() { g = fit(canvas, reveal); },
      frame(t) {
        const { ctx, w, h } = g;
        ctx.clearRect(0, 0, w, h);
        if (step <= 1) {
          ctx.save(); ctx.translate(C.x, C.y); ctx.rotate(-TILT);
          if (step < 0) {
            roundRectPath(ctx, H.x, H.y, 0); ctx.fillStyle = 'rgba(181,101,74,.86)'; ctx.fill();
            quadOutline(ctx, H.x, H.y, 0.55);
          } else if (step === 0) {
            field(ctx, 0, false);
          } else {
            field(ctx, 1, true);
            quadOutline(ctx, H.x, H.y, 0.7);
          }
          ctx.restore();
          if (step === 0) probe(ctx, t);
        } else {
          const S = 0.5;
          MINI.forEach(({ k, x, name, rec }) => {
            ctx.save(); ctx.translate(x, C.y - 10); ctx.rotate(-TILT);
            shapePath(ctx, k, H.x * S, H.y * S, 24); ctx.fillStyle = 'rgba(181,101,74,.86)'; ctx.fill();
            quadOutline(ctx, H.x * S, H.y * S, 0.55);
            ctx.restore();
            ctx.textAlign = 'center';
            ctx.font = 'italic 400 26px Fraunces, Georgia, serif'; ctx.fillStyle = INK.ink;
            ctx.fillText(name, x, C.y + 120);
            ctx.font = `400 15px ${MONO}`; ctx.fillStyle = INK.soft;
            ctx.fillText(rec, x, C.y + 148);
            ctx.textAlign = 'left';
          });
        }
      },
    };
  }

  // SDF 2: crisp at any zoom
  // Zoomed in on one corner of the same tilted rounded rectangle: each cell is one screen pixel.
  // step -1: hard edge (d < 0) · 0: coverage = clamp(0.5 − d / fwidth(d)) · 1: quad without padding cuts the outer half ·
  // 2: quad padded by 1.5 px
  function edgeFigure(canvas, reveal) {
    let g = fit(canvas, reveal);
    const CELL = 40, COLS = 19, ROWS = 16;
    const HX = 14, HY = 9, RAD = 4, PAD = 1.5, CX = 0.4, CY = 15.5;
    const ang = -RECT.TILT, ca = Math.cos(ang), sa = Math.sin(ang);
    const local = (x, y) => { const dx = x - CX, dy = y - CY; return [ca * dx + sa * dy, -sa * dx + ca * dy]; };
    const dist = (x, y) => { const [lx, ly] = local(x, y); return sdRoundedRect(lx, ly, HX, HY, RAD); };
    const inQuad = (x, y, pad) => { const [lx, ly] = local(x, y); return Math.abs(lx) <= HX + pad && Math.abs(ly) <= HY + pad; };
    const cells = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const x = i + 0.5, y = j + 0.5, d = dist(x, y);
      const fw = Math.max(Math.abs(dist(x + 1, y) - d) + Math.abs(dist(x, y + 1) - d), 1e-6);
      cells.push({ i, j, d, cov: clamp(0.5 - d / fw), q0: inQuad(x, y, 0), q1: inQuad(x, y, PAD) });
    }
    const LABEL_ROW = 12;
    const part = cells.filter((c) => c.j === LABEL_ROW && c.cov > 0 && c.cov < 1).map((c) => c.i);
    const LBL = part.length ? [Math.min(...part) - 1, Math.max(...part) + 1] : [0, -1];
    let step = -1;

    function outline(ctx, hx, hy, r) {
      ctx.save(); ctx.translate(CX * CELL, CY * CELL); ctx.rotate(ang); ctx.scale(CELL, CELL);
      roundRectPath(ctx, hx, hy, r); ctx.restore();
    }

    return {
      setStep(n) { step = n; },
      snap() {},
      resize() { g = fit(canvas, reveal); },
      frame() {
        const { ctx, w, h } = g;
        ctx.clearRect(0, 0, w, h);
        for (const c of cells) {
          let a = step < 0 ? (c.d < 0 ? 1 : 0) : c.cov;
          if (step === 1 && !c.q0) a = 0;
          if (a > 0.004) { ctx.fillStyle = `rgba(181,101,74,${0.86 * a})`; ctx.fillRect(c.i * CELL, c.j * CELL, CELL, CELL); }
        }
        ctx.strokeStyle = '#DDD8CF'; ctx.lineWidth = 1; ctx.beginPath();
        for (let i = 0; i <= COLS; i++) { ctx.moveTo(i * CELL + 0.5, 0); ctx.lineTo(i * CELL + 0.5, ROWS * CELL); }
        for (let j = 0; j <= ROWS; j++) { ctx.moveTo(0, j * CELL + 0.5); ctx.lineTo(COLS * CELL, j * CELL + 0.5); }
        ctx.stroke();
        outline(ctx, HX, HY, RAD); ctx.strokeStyle = INK.ink; ctx.lineWidth = 2; ctx.stroke();
        if (step >= 1) {
          const p = step === 1 ? 0 : PAD;
          outline(ctx, HX + p, HY + p, 0);
          ctx.save(); ctx.setLineDash([8, 7]); ctx.strokeStyle = INK.slate; ctx.lineWidth = 2.2; ctx.stroke(); ctx.restore();
        }
        if (step === 0) {
          ctx.font = `500 13px ${MONO}`; ctx.textAlign = 'center';
          for (const c of cells) {
            if (c.j !== LABEL_ROW || c.i < LBL[0] || c.i > LBL[1]) continue;
            const x = c.i * CELL + CELL / 2, y = c.j * CELL + CELL / 2 + 5;
            ctx.fillStyle = 'rgba(251,250,248,.9)'; ctx.fillRect(x - 19, y - 14, 38, 19);
            ctx.fillStyle = INK.ink; ctx.fillText(`${Math.round(c.cov * 100)}%`, x, y);
          }
          ctx.textAlign = 'left';
        }
      },
    };
  }

  // Not a mesh: two ways to draw a circle
  // Left: what people picture (a triangle fan, colours set per vertex and blended). Right: what we draw
  // (one quad from gl_VertexID, the circle decided per pixel by the SDF, one colour per shape).
  // step -1: left only · 0+: both
  function meshFigure(canvas, reveal) {
    let g = fit(canvas, reveal);
    const R = 150, N = 24, CY = 178, LX = 348, RX = 1044;
    const RIM = [[181, 101, 74], [198, 154, 76], [125, 143, 110], [86, 112, 138]];
    const CENTER = [243, 233, 225];
    const rimCol = (i) => {
      const u = (i / N) * RIM.length, k = Math.floor(u) % RIM.length, f = u - Math.floor(u);
      const a = RIM[k], b = RIM[(k + 1) % RIM.length];
      return a.map((v, j) => v + (b[j] - v) * f);
    };
    const rim = Array.from({ length: N }, (_, i) => {
      const a = -Math.PI / 2 + (i / N) * Math.PI * 2;
      return [R * Math.cos(a), R * Math.sin(a), rimCol(i)];
    });
    let fan = null;

    function bakeFan(scale) {
      const size = Math.ceil((2 * R + 4) * scale);
      const off = document.createElement('canvas'); off.width = off.height = size;
      const octx = off.getContext('2d'), img = octx.createImageData(size, size), d = img.data;
      const step = (Math.PI * 2) / N;
      for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
        const x = (px + 0.5) / scale - R - 2, y = (py + 0.5) / scale - R - 2;
        let a = Math.atan2(y, x) + Math.PI / 2; if (a < 0) a += Math.PI * 2;
        const i = Math.floor(a / step) % N, j = (i + 1) % N;
        const [x1, y1, c1] = rim[i], [x2, y2, c2] = rim[j];
        const det = x1 * y2 - x2 * y1;
        const l1 = (x * y2 - x2 * y) / det, l2 = (x1 * y - x * y1) / det, l0 = 1 - l1 - l2;
        if (l0 < 0) continue;
        const o = (py * size + px) * 4;
        for (let k = 0; k < 3; k++) d[o + k] = CENTER[k] * l0 + c1[k] * l1 + c2[k] * l2;
        d[o + 3] = 235;
      }
      octx.putImageData(img, 0, 0);
      return { off, size, scale };
    }
    const scaleOf = () => canvas.width / g.w;

    let step = -1;
    function caption(x, title, lines) {
      const { ctx } = g;
      ctx.textAlign = 'center';
      ctx.font = 'italic 400 30px Fraunces, Georgia, serif'; ctx.fillStyle = INK.ink;
      ctx.fillText(title, x, CY + R + 66);
      ctx.font = `400 16px ${MONO}`; ctx.fillStyle = INK.soft;
      lines.forEach((t, k) => ctx.fillText(t, x, CY + R + 98 + k * 25));
      ctx.textAlign = 'left';
    }

    return {
      setStep(n) { step = n; },
      snap() {},
      resize() { g = fit(canvas, reveal); fan = null; },
      frame() {
        const { ctx, w, h } = g;
        ctx.clearRect(0, 0, w, h);
        if (!fan || fan.scale !== scaleOf()) fan = bakeFan(scaleOf());

        ctx.drawImage(fan.off, LX - R - 2, CY - R - 2, fan.size / fan.scale, fan.size / fan.scale);
        ctx.save(); ctx.translate(LX, CY);
        ctx.strokeStyle = 'rgba(251,250,248,.75)'; ctx.lineWidth = 1;
        ctx.beginPath();
        rim.forEach(([x, y]) => { ctx.moveTo(0, 0); ctx.lineTo(x, y); });
        rim.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = INK.ink;
        [[0, 0], ...rim].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill(); });
        ctx.restore();
        caption(LX, 'What you might picture', ['shape from triangles · colour from vertices', `${N} triangles · ${N + 1} vertices`]);

        if (step < 0) return;
        ctx.save(); ctx.translate(RX, CY);
        ctx.fillStyle = 'rgba(86,112,138,.07)'; ctx.fillRect(-R, -R, 2 * R, 2 * R);
        ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(181,101,74,.9)'; ctx.fill();
        ctx.setLineDash([7, 7]); ctx.strokeStyle = INK.soft; ctx.lineWidth = 1.4;
        ctx.strokeRect(-R, -R, 2 * R, 2 * R);
        ctx.beginPath(); ctx.moveTo(R, R); ctx.lineTo(-R, -R); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
                CORNER.forEach(([cx, cy], i) => {
          const x = RX + cx * R, y = CY + cy * R;
          ctx.fillStyle = '#FBFAF8'; ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fill();
          ctx.font = `500 18px ${MONO}`; ctx.textAlign = 'center';
          ctx.fillText(String(i), x + cx * 26, y + 6);
          ctx.textAlign = 'left';
        });
        caption(RX, 'What we draw', ['shape per pixel (SDF) · colour per shape', '2 triangles · 4 generated vertices']);

        ctx.font = 'italic 400 34px Fraunces, Georgia, serif'; ctx.fillStyle = INK.mute; ctx.textAlign = 'center';
        ctx.fillText('vs', (LX + RX) / 2, CY + 10); ctx.textAlign = 'left';
      },
    };
  }

  // Runs the figure on the current slide and keeps it in step with the clicks
  function init(reveal) {
    const figures = [];
    let running = null, raf = 0, t0 = 0;

    const builders = {
      verts: vertsFigure, pixels: pixelsFigure, pipe: pipeFigure, inst: instFigure,
      dist: distFigure, mesh: meshFigure, edge: edgeFigure,
    };
    for (const [id, build] of Object.entries(builders)) {
      const canvas = document.getElementById(id);
      if (canvas) figures.push({ section: canvas.closest('section'), fig: build(canvas, reveal) });
    }

    function loop(now) {
      if (!running) return;
      running.frame((now - t0) / 1000);
      raf = requestAnimationFrame(loop);
    }

    function onSlide() {
      const slide = reveal.getCurrentSlide();

      const total = reveal.getHorizontalSlides().length;
      const idx = reveal.getIndices().h + 1;
      const pad = (n) => String(n).padStart(2, '0');
      const folio = document.getElementById('folio-num');
      if (folio) folio.textContent = `${pad(idx)} / ${pad(total)}`;

      if (slide.dataset.sync) {
        const f = reveal.getIndices().f;
        slide.dataset.step = typeof f === 'number' ? f : -1;
      }

      const entry = figures.find((e) => e.section === slide) || null;
      if (entry?.fig.setStep) {
        const f = reveal.getIndices().f;
        entry.fig.setStep(typeof f === 'number' ? f : -1);
      }
      if (entry?.fig !== running) {
        cancelAnimationFrame(raf);
        running = entry ? entry.fig : null;
        if (running) { running.snap?.(); t0 = performance.now(); raf = requestAnimationFrame(loop); }
      }
    }

    reveal.on('slidechanged', onSlide);
    reveal.on('slidechanged', (e) => {
      const s = e.currentSlide;
      if (!s.hasAttribute('data-glide')) return;
      s.classList.remove('glide');
      if (e.previousSlide !== s.previousElementSibling) { s.classList.remove('glide-from'); return; }
      s.classList.add('glide-from');
      void s.getBoundingClientRect();
      requestAnimationFrame(() => requestAnimationFrame(() => { s.classList.add('glide'); s.classList.remove('glide-from'); }));
    });
    reveal.on('fragmentshown', onSlide);
    reveal.on('fragmenthidden', onSlide);
    reveal.on('resize', () => figures.forEach((e) => e.fig.resize()));
    onSlide();
  }

  return { init };
})();
