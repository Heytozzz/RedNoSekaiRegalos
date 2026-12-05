// Lógica principal.
const $ = (sel) => document.querySelector(sel);
const state = {
  session: null, editor: false,
  cards: [], filtro: null,
  editing: null, imagenBlob: null, previewUrl: null,
  nuevaId: null // id de la tarjeta recién creada (para su animación)
};

// Ids que ya se animaron: así la entrada no se repite al filtrar ni al volver a pintar el feed.
const animados = new Set();

function setStatus(msg, isError = false) {
  const el = $('#estado');
  el.textContent = msg;
  el.dataset.error = String(isError);
}

// ---------- Modo editor ----------
function renderAuth() {
  const logged = !!state.session;
  $('#btn-entrar').hidden = logged;
  $('#btn-salir').hidden = !logged;
  $('#usuario').hidden = !logged;
  $('#usuario').textContent = logged
    ? `${state.session.user.email} (${state.editor ? 'editor' : 'solo lectura'})`
    : '';
  $('#btn-nueva').hidden = !state.editor;
  document.body.classList.toggle('es-editor', state.editor);
}

async function applySession(session) {
  state.session = session;
  state.editor = session ? await Storage.isEditor() : false;
  renderAuth();
  renderFeed(); // muestra u oculta los botones de editar/eliminar
  if (session && !state.editor) {
    setStatus('Tu cuenta no tiene permiso de editor: solo puedes ver.', true);
  }
}

// ---------- Login por enlace mágico ----------
function initLogin() {
  const dlg = $('#dlg-login');
  const msg = $('#login-msg');

  $('#btn-entrar').addEventListener('click', () => { msg.textContent = ''; dlg.showModal(); });
  $('#login-cancelar').addEventListener('click', () => dlg.close());
  $('#btn-salir').addEventListener('click', async () => { await Storage.signOut(); });

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#login-email').value.trim();
    const btn = $('#login-enviar');
    btn.disabled = true;
    msg.textContent = 'Enviando…';
    try {
      await Storage.signInWithEmail(email);
      msg.textContent = `Listo. Revisa ${email} y abre el enlace en este mismo navegador.`;
    } catch (err) {
      msg.textContent = `No se pudo enviar el enlace: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });
}

// ---------- Imagen: lectura y compresión ----------
const MAX_LADO = 1080;   // px del lado más largo (como las publicaciones de Instagram)
const CALIDAD = 0.82;
const MAX_ORIGINAL = 20 * 1024 * 1024; // 20 MB

const aBlob = (canvas, tipo) => new Promise((res) => canvas.toBlob(res, tipo, CALIDAD));

async function comprimirImagen(file) {
  if (!file.type.startsWith('image/')) throw new Error('El archivo no es una imagen.');
  if (file.size > MAX_ORIGINAL) throw new Error('La imagen pesa más de 20 MB.');

  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo leer la imagen. Prueba con JPG, PNG o WebP.');
  }

  const escala = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * escala);
  const h = Math.round(bmp.height * escala);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();

  let blob = await aBlob(canvas, 'image/webp');
  if (!blob || blob.type !== 'image/webp') blob = await aBlob(canvas, 'image/jpeg'); // navegadores sin WebP
  if (!blob) throw new Error('No se pudo comprimir la imagen.');
  return { blob, w, h };
}

const kb = (bytes) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

// ---------- Formulario de tarjeta (crear y editar) ----------
function limpiarImagen() {
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
  state.previewUrl = null;
  state.imagenBlob = null;
  $('#f-preview').hidden = true;
  $('#f-preview').removeAttribute('src');
  $('#f-info').textContent = '';
}

function mostrarImagenActual(card) {
  if (!card.imageUrl) return;
  $('#f-preview').src = card.imageUrl;
  $('#f-preview').hidden = false;
}

// card = null → crear; card = tarjeta → editar
function abrirFormulario(card = null) {
  if (!state.editor) return;
  state.editing = card;
  $('#form-tarjeta').reset();
  limpiarImagen();
  $('#f-msg').textContent = '';
  $('#dlg-titulo').textContent = card ? 'Editar tarjeta' : 'Nueva tarjeta';
  $('#f-imagen').required = !card; // al editar, la imagen es opcional

  if (card) {
    $('#f-titulo').value = card.title;
    $('#f-descripcion').value = card.description || '';
    $('#f-destinatario').value = card.recipient;
    mostrarImagenActual(card);
    $('#f-info').textContent = 'Imagen actual. Elige otra solo si quieres cambiarla.';
  }

  const destinatarios = [...new Set(state.cards.map((c) => c.recipient))].sort();
  $('#lista-destinatarios').replaceChildren(
    ...destinatarios.map((d) => Object.assign(document.createElement('option'), { value: d }))
  );
  $('#dlg-tarjeta').showModal();
}

function initFormulario() {
  const dlg = $('#dlg-tarjeta');

  $('#btn-nueva').addEventListener('click', () => abrirFormulario());
  $('#btn-cancelar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { state.editing = null; });

  $('#f-imagen').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    limpiarImagen();
    if (!file) {
      if (state.editing) mostrarImagenActual(state.editing);
      return;
    }
    $('#f-info').textContent = 'Procesando imagen…';
    try {
      const { blob, w, h } = await comprimirImagen(file);
      state.imagenBlob = blob;
      state.previewUrl = URL.createObjectURL(blob);
      $('#f-preview').src = state.previewUrl;
      $('#f-preview').hidden = false;
      $('#f-info').textContent = `Imagen lista: ${w}×${h}, ${kb(blob.size)} (original ${kb(file.size)})`;
    } catch (err) {
      e.target.value = '';
      $('#f-info').textContent = err.message;
      if (state.editing) mostrarImagenActual(state.editing);
    }
  });

  $('#form-tarjeta').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#f-msg');
    const btn = $('#btn-guardar');
    const editando = state.editing;

    if (!state.editor) { msg.textContent = 'No tienes permiso de editor.'; return; }
    if (!editando && !state.imagenBlob) { msg.textContent = 'Elige una imagen válida.'; return; }

    const title = $('#f-titulo').value.trim();
    const recipient = $('#f-destinatario').value.trim();
    if (!title || !recipient) { msg.textContent = 'El título y el destinatario son obligatorios.'; return; }

    const datos = {
      title,
      description: $('#f-descripcion').value.trim(),
      recipient,
      imageBlob: state.imagenBlob // null al editar sin cambiar la imagen
    };

    btn.disabled = true;
    msg.textContent = 'Guardando…';
    try {
      if (editando) {
        const { card: actualizada, avisoImagen } = await Storage.updateCard(editando, datos);
        const i = state.cards.findIndex((c) => c.id === editando.id);
        if (i >= 0) state.cards[i] = actualizada;
        if (avisoImagen) setStatus(`Tarjeta actualizada, pero la imagen anterior no se pudo borrar del almacenamiento (${avisoImagen}).`, true);
        else setStatus(`Tarjeta actualizada · ${state.cards.length} tarjeta(s)`);
      } else {
        const nueva = await Storage.createCard(datos);
        state.cards.unshift(nueva);
        state.filtro = null; // así la tarjeta nueva se ve aunque hubiera un filtro activo
        state.nuevaId = nueva.id;
        setStatus(`Tarjeta guardada · ${state.cards.length} tarjeta(s)`);
      }
      limpiarImagen();
      dlg.close();
      renderFeed();
      if (state.nuevaId) { celebrarNueva(state.nuevaId); state.nuevaId = null; }
    } catch (err) {
      msg.textContent = `No se pudo guardar: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });
}

async function eliminarTarjeta(card) {
  if (!state.editor) return;
  if (!confirm(`¿Eliminar "${card.title}"? Esta acción no se puede deshacer.`)) return;
  try {
    const { avisoImagen } = await Storage.deleteCard(card);
    state.cards = state.cards.filter((c) => c.id !== card.id);
    renderFeed();
    if (avisoImagen) setStatus(`Tarjeta eliminada, pero su imagen no se pudo borrar del almacenamiento (${avisoImagen}).`, true);
    else setStatus(`Tarjeta eliminada · ${state.cards.length} tarjeta(s)`);
  } catch (err) {
    setStatus(`No se pudo eliminar: ${err.message}`, true);
  }
}

// ---------- Feed (publicaciones estilo Instagram) ----------
const fechaFmt = new Intl.DateTimeFormat('es', { dateStyle: 'medium' });

// Todo el texto se inserta con textContent (nunca innerHTML) para evitar inyección de HTML.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function boton(texto, className, onClick) {
  const b = el('button', className, texto);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function crearPost(card) {
  const post = el('article', 'post');
  post.dataset.id = card.id;

  const head = el('header', 'post-head');
  const inicial = (Array.from(card.recipient.trim())[0] || '?').toUpperCase();
  const quien = el('div', 'post-quien');
  quien.append(
    el('strong', 'post-para', `Para ${card.recipient}`),
    el('small', 'post-fecha', fechaFmt.format(new Date(card.created_at)))
  );
  head.append(el('span', 'post-avatar', inicial), quien);

  // Solo editores ven estos botones (la seguridad real la ponen las reglas del servidor).
  if (state.editor) {
    const acciones = el('div', 'post-acciones');
    acciones.append(
      boton('Editar', 'btn-editar', () => abrirFormulario(card)),
      boton('Eliminar', 'btn-eliminar', () => eliminarTarjeta(card))
    );
    head.append(acciones);
  }
  post.append(head);

  if (card.imageUrl) {
    const img = el('img', 'post-img');
    img.src = card.imageUrl;
    img.alt = card.title;
    img.loading = 'lazy';
    img.addEventListener('click', () => abrirVisor(card)); // comodidad con ratón; el botón cubre teclado
    post.append(img);
  }

  const cuerpo = el('div', 'post-cuerpo');
  cuerpo.append(el('strong', 'post-titulo', card.title));
  if (card.description) cuerpo.append(el('p', 'post-desc', card.description));
  cuerpo.append(boton('Abrir regalo', 'btn-abrir', () => abrirVisor(card)));
  post.append(cuerpo);
  return post;
}

// Chips para filtrar por destinatario (solo si hay 2 o más).
function renderFiltros() {
  const cont = $('#filtros');
  const destinatarios = [...new Set(state.cards.map((c) => c.recipient))]
    .sort((a, b) => a.localeCompare(b, 'es'));
  if (state.filtro && !destinatarios.includes(state.filtro)) state.filtro = null;

  cont.hidden = destinatarios.length < 2;
  const chip = (texto, valor) => {
    const b = boton(texto, 'chip', () => { state.filtro = valor; renderFeed(); });
    b.setAttribute('aria-pressed', String(state.filtro === valor));
    return b;
  };
  cont.replaceChildren(chip('Todos', null), ...destinatarios.map((d) => chip(d, d)));
}

function renderFeed() {
  renderFiltros();
  const feed = $('#feed');
  const vacio = $('#feed-vacio');
  const visibles = state.filtro
    ? state.cards.filter((c) => c.recipient === state.filtro)
    : state.cards;

  vacio.textContent = state.editor
    ? 'Aún no hay regalos. ¡Crea la primera tarjeta!'
    : 'Aún no hay regalos por aquí.';
  vacio.hidden = visibles.length > 0;
  // Solo las tarjetas que nunca se han animado reciben animación de entrada.
  let orden = 0;
  const posts = visibles.map((c) => {
    const post = crearPost(c);
    if (!animados.has(c.id)) {
      post.classList.add(c.id === state.nuevaId ? 'nuevo' : 'entra');
      post.style.setProperty('--i', String(Math.min(orden++, 8)));
      post.addEventListener('animationend', () => post.classList.remove('entra', 'nuevo'), { once: true });
    }
    return post;
  });
  state.cards.forEach((c) => animados.add(c.id));
  feed.replaceChildren(vacio, ...posts);
}

// Tarjeta recién creada: se lleva a la vista y estalla en destellos.
const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function celebrarNueva(id) {
  const post = document.querySelector(`.post[data-id="${CSS.escape(id)}"]`);
  if (!post) return;
  post.scrollIntoView({ block: 'nearest', behavior: sinMovimiento() ? 'auto' : 'smooth' });
  setTimeout(() => {
    const r = post.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    window.Efectos?.destellos(r.left + r.width / 2, r.top + Math.min(r.height, window.innerHeight) / 3, 30);
    window.Efectos?.destellos(r.left + 12, r.top + 12, 10);
    window.Efectos?.destellos(r.right - 12, r.top + 12, 10);
  }, 350);
}

// ---------- Visor: abrir una tarjeta ----------
function abrirVisor(card) {
  const dlg = $('#dlg-ver');
  const hijos = [];
  if (card.imageUrl) {
    const img = el('img', 'ver-img');
    img.src = card.imageUrl;
    img.alt = card.title;
    hijos.push(img);
  }
  const titulo = el('h2', 'ver-titulo', card.title);
  titulo.id = 'ver-titulo';
  const cuerpo = el('div', 'ver-cuerpo');
  cuerpo.append(
    el('p', 'ver-para', `Para ${card.recipient} · ${fechaFmt.format(new Date(card.created_at))}`),
    titulo
  );
  if (card.description) cuerpo.append(el('p', 'ver-desc', card.description));
  hijos.push(cuerpo);
  $('#ver-contenido').replaceChildren(...hijos);
  dlg.showModal();
  $('#ver-contenido').scrollTop = 0;
}

function initVisor() {
  const dlg = $('#dlg-ver');
  $('#ver-cerrar').addEventListener('click', () => dlg.close());
  // Clic en el fondo oscuro (el diálogo no tiene padding, así que el objetivo es el propio diálogo)
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
}

// ---------- Arranque ----------
document.addEventListener('DOMContentLoaded', async () => {
  const cfg = window.APP_CONFIG || {};
  if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes('TU-PROYECTO')) {
    setStatus('Falta configurar js/config.js (URL y clave de Supabase).', true);
    return;
  }
  if (location.protocol === 'file:') {
    setStatus('Abre la página desde un servidor (por ejemplo http://localhost:8000), no con doble clic: el login por correo no funciona con file://.', true);
  }

  initLogin();
  initFormulario();
  initVisor();

  // Importante: no llamar a Supabase directamente dentro del callback; se difiere.
  Storage.onAuthChange((session) => setTimeout(() => applySession(session), 0));

  try {
    await applySession(await Storage.getSession());
    state.cards = await Storage.listCards();
    renderFeed();
    if (!state.session || state.editor) {
      setStatus(`Conectado a Supabase · ${state.cards.length} tarjeta(s)`);
    }
  } catch (err) {
    setStatus(`No se pudo conectar con Supabase: ${err.message}`, true);
  }
});
