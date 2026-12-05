// Efectos mágicos (T9): nieve, destellos y estrellas titilantes. Sin dependencias.
// Respeta prefers-reduced-motion y se pausa cuando la pestaña no está visible.
const Efectos = (() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const COLORES = ['#f5e9d4', '#e8c883', '#ffffff'];
  const copos = [];
  const chispas = [];
  let canvas = null, ctx = null, w = 0, h = 0, raf = 0, last = 0, timerResize = 0;

  const azar = (a, b) => a + Math.random() * (b - a);
  const numCopos = () => Math.round(Math.min(90, Math.max(24, (w * h) / 20000)));

  function nuevoCopo(enPantalla) {
    return {
      x: azar(0, w), y: enPantalla ? azar(0, h) : -8,
      r: azar(0.8, 2.6), v: azar(18, 50), fase: azar(0, 6.28), amp: azar(6, 20),
      a: azar(0.35, 0.85), color: COLORES[(Math.random() * COLORES.length) | 0]
    };
  }

  function ajustar() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = numCopos();
    while (copos.length < n) copos.push(nuevoCopo(true));
    copos.length = Math.min(copos.length, n);
  }

  function crearCanvas() {
    canvas = document.createElement('canvas');
    canvas.className = 'efecto-nieve';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    ctx = canvas.getContext('2d');
    ajustar();
  }

  // Estrella de 4 puntas
  function estrella(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }

  function cuadro(t) {
    raf = requestAnimationFrame(cuadro);
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    ctx.clearRect(0, 0, w, h);

    for (const c of copos) {
      c.y += c.v * dt; c.fase += dt * 0.8;
      if (c.y > h + 8) { c.y = -8; c.x = azar(0, w); }
      ctx.globalAlpha = c.a; ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x + Math.sin(c.fase) * c.amp, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = chispas.length - 1; i >= 0; i--) {
      const s = chispas[i];
      s.vida -= dt;
      if (s.vida <= 0) { chispas.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vy += 70 * dt; s.vx *= 1 - 1.5 * dt;
      const k = s.vida / s.max;
      ctx.globalAlpha = Math.min(1, k * 1.5); ctx.fillStyle = s.color;
      estrella(s.x, s.y, s.r * (0.4 + 0.6 * k));
    }
    ctx.globalAlpha = 1;
  }

  function arrancar() {
    if (raf || reduce.matches || document.hidden) return;
    if (!canvas) crearCanvas();
    last = performance.now();
    raf = requestAnimationFrame(cuadro);
  }

  function parar() {
    cancelAnimationFrame(raf); raf = 0;
    chispas.length = 0;
    if (ctx) ctx.clearRect(0, 0, w, h);
  }

  // Capa de estrellas fijas que titilan (la animación es CSS; aquí solo se reparten).
  function crearEstrellas() {
    const sombras = (n, col) => Array.from({ length: n }, () =>
      `${azar(0, 100).toFixed(1)}vw ${azar(0, 100).toFixed(1)}vh 0 ${Math.random() < 0.15 ? 1 : 0}px ${col}`
    ).join(',');
    const cont = document.createElement('div');
    cont.className = 'estrellas';
    cont.setAttribute('aria-hidden', 'true');
    for (const col of ['#f5e9d4', '#e8c883']) {
      const capa = document.createElement('i');
      capa.style.boxShadow = sombras(26, col);
      cont.append(capa);
    }
    document.body.prepend(cont);
  }

  // Ráfaga de destellos desde un punto de la pantalla (coordenadas de viewport).
  function destellos(x, y, n = 20) {
    if (reduce.matches) return;
    arrancar();
    if (!raf) return;
    for (let i = 0; i < n && chispas.length < 220; i++) {
      const ang = azar(0, Math.PI * 2), vel = azar(60, 230), vida = azar(0.7, 1.4);
      chispas.push({
        x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel - 40,
        vida, max: vida, r: azar(3, 8), color: COLORES[(Math.random() * COLORES.length) | 0]
      });
    }
  }

  function iniciar() {
    crearEstrellas();
    arrancar();
    document.addEventListener('visibilitychange', () => (document.hidden ? parar() : arrancar()));
    reduce.addEventListener('change', () => (reduce.matches ? parar() : arrancar()));
    window.addEventListener('resize', () => {
      clearTimeout(timerResize);
      timerResize = setTimeout(() => { if (canvas) ajustar(); }, 150);
    });
  }

  return { iniciar, destellos };
})();

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', Efectos.iniciar);
else Efectos.iniciar();
