// Lógica principal.
const $ = (sel) => document.querySelector(sel);

// Colores de las envolturas de regalo. Para añadir uno, basta con otra entrada aquí
// (la clave es lo que se guarda en la base de datos, en la columna wrap_color).
const ENVOLTURAS = {
  verde:    { nombre: 'Verde pino',      papel: '#2f5d46', lazo: '#e8c883', lazoOsc: '#b8923f', texto: '#f5e9d4' },
  rojo:     { nombre: 'Rojo cálido',     papel: '#b8323f', lazo: '#f5e9d4', lazoOsc: '#d7c7a8', texto: '#fff1dc' },
  amarillo: { nombre: 'Amarillo pastel', papel: '#f3e3a0', lazo: '#c4505f', lazoOsc: '#8c1c2c', texto: '#4a2230' },
  azul:     { nombre: 'Azul noche',      papel: '#27396b', lazo: '#c9d3e6', lazoOsc: '#8f9fc4', texto: '#eef4ff' },
  rosa:     { nombre: 'Rosa pastel',     papel: '#f2b8c6', lazo: '#2f5d46', lazoOsc: '#1f4033', texto: '#4a2230' },
  crema:    { nombre: 'Crema',           papel: '#f5e9d4', lazo: '#b8323f', lazoOsc: '#8c1c2c', texto: '#4a2230' },
  dorado:   { nombre: 'Dorado',          papel: '#d9b36a', lazo: '#8c1c2c', lazoOsc: '#5e1220', texto: '#2a121b' },
  vino:     { nombre: 'Vino',            papel: '#6e1f33', lazo: '#e8c883', lazoOsc: '#b8923f', texto: '#fff1dc' },
  morado:   { nombre: 'Morado',          papel: '#5b3a8c', lazo: '#e9d9a6', lazoOsc: '#b9a560', texto: '#f3ecff' },
  lila:     { nombre: 'Lila',            papel: '#c9b3e6', lazo: '#4b2a6e', lazoOsc: '#341b50', texto: '#2a1745' },
  celeste:  { nombre: 'Celeste',         papel: '#a9cfee', lazo: '#ffffff', lazoOsc: '#cfd8e6', texto: '#1f3350' },
  turquesa: { nombre: 'Turquesa',        papel: '#1f8a8a', lazo: '#f5e9d4', lazoOsc: '#cdbb96', texto: '#eafffb' },
  menta:    { nombre: 'Menta',           papel: '#a8dcc4', lazo: '#c4505f', lazoOsc: '#8c1c2c', texto: '#1f4033' },
  naranja:  { nombre: 'Naranja',         papel: '#d9722b', lazo: '#2a3a55', lazoOsc: '#1b2740', texto: '#fff1dc' },
  coral:    { nombre: 'Coral',           papel: '#ee7a6b', lazo: '#f5e9d4', lazoOsc: '#d7c7a8', texto: '#4a2230' },
  negro:    { nombre: 'Negro',           papel: '#1c1c22', lazo: '#d9b36a', lazoOsc: '#a07d34', texto: '#f5e9d4' },
  blanco:   { nombre: 'Blanco',          papel: '#f4f4f1', lazo: '#b8323f', lazoOsc: '#8c1c2c', texto: '#2a121b' },
  plata:    { nombre: 'Plata',           papel: '#b9bec9', lazo: '#27396b', lazoOsc: '#1b284d', texto: '#1b2233' }
};
const ENVOLTURA_DEFECTO = 'rojo';
const envoltura = (clave) => ENVOLTURAS[clave] || ENVOLTURAS[ENVOLTURA_DEFECTO];

// Preferencias del navegador (si el almacenamiento está bloqueado, la página sigue funcionando).
const LS_MODO = 'rns_modo_editor';
const LS_REVELADAS = 'rns_reveladas';
const leerLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const escribirLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const cargarReveladas = () => {
  try { return new Set(JSON.parse(leerLS(LS_REVELADAS) || '[]')); } catch { return new Set(); }
};

const state = {
  session: null, editor: false,
  modoEditor: leerLS(LS_MODO) !== '0', // el switch "Modo editor / Solo ver" (solo lo usan los editores)
  cards: [], filtro: null,
  editing: null, imagenBlob: null, previewUrl: null,
  sorpresaBlob: null, sorpresaUrl: null, // segunda imagen (la que se ve al abrir el regalo)
  patronBlob: null, patronUrl: null, quitarPatron: false, // estampado del papel (opcional)
  nuevaId: null // id de la tarjeta recién creada (para su animación)
};

// Ids que ya se animaron: así la entrada no se repite al filtrar ni al volver a pintar el feed.
const animados = new Set();

// Tarjetas envueltas que este navegador ya desenvolvió. Los visitantes la guardan en el
// navegador; a los editores no se les guarda, para que puedan previsualizar las envolturas.
let reveladas = cargarReveladas();
const guardarReveladas = () => { if (!state.editor) escribirLS(LS_REVELADAS, JSON.stringify([...reveladas])); };

// Hay controles de edición solo si la cuenta es de editor Y el switch está en "Modo editor".
const editando = () => state.editor && state.modoEditor;

// Una tarjeta sigue "envuelta" para quien la ve si tiene envoltura, no está en modo editor
// y este navegador aún no la desenvolvió.
const esEnvuelta = (card) => card.wrapped && !editando() && !reveladas.has(card.id);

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
  $('#sw-modo').hidden = !state.editor;
  $('#sw-editor').checked = state.modoEditor;
  $('#sw-texto').textContent = state.modoEditor ? 'Modo editor' : 'Solo ver';
  $('#btn-nueva').hidden = !editando();
  document.body.classList.toggle('es-editor', editando());
}

function initModo() {
  $('#sw-editor').addEventListener('change', (e) => {
    state.modoEditor = e.target.checked;
    escribirLS(LS_MODO, state.modoEditor ? '1' : '0');
    reveladas = cargarReveladas(); // lo que el editor desenvolvió "de prueba" vuelve a envolverse
    renderAuth();
    renderFeed();
  });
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

async function comprimirImagen(file, { maxLado = MAX_LADO, fallback = 'image/jpeg', tipo = 'image/webp' } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('El archivo no es una imagen.');
  if (file.size > MAX_ORIGINAL) throw new Error('La imagen pesa más de 20 MB.');

  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo leer la imagen. Prueba con JPG, PNG o WebP.');
  }

  const escala = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * escala);
  const h = Math.round(bmp.height * escala);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();

  let blob = await aBlob(canvas, tipo);
  if (!blob || blob.type !== tipo) blob = await aBlob(canvas, fallback); // navegadores sin WebP
  if (!blob) throw new Error('No se pudo comprimir la imagen.');
  return { blob, w, h };
}

const kb = (bytes) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

// ---------- Formulario de tarjeta (crear y editar) ----------
// El formulario tiene dos imágenes: la de portada (la que se ve en la tarjeta) y la sorpresa
// (la que aparece al abrir el regalo). Cada "ranura" dice qué campos del estado y del HTML usa.
const SLOTS = {
  portada: {
    input: '#f-imagen', preview: '#f-preview', info: '#f-info',
    blob: 'imagenBlob', url: 'previewUrl',
    actual: (c) => c.imageUrl,
    aviso: 'Imagen actual. Elige otra solo si quieres cambiarla.'
  },
  sorpresa: {
    input: '#f-sorpresa', preview: '#f-preview-sorpresa', info: '#f-info-sorpresa',
    blob: 'sorpresaBlob', url: 'sorpresaUrl',
    actual: (c) => c.revealUrl,
    aviso: 'Imagen ampliada actual. Elige otra solo si quieres cambiarla.',
    avisoVacio: 'Esta tarjeta aún no tiene imagen ampliada: al abrirla se verá la portada.'
  },
  patron: { // sin <img> propio: se ve en la vista previa del papel
    input: '#f-patron', info: '#f-info-patron',
    blob: 'patronBlob', url: 'patronUrl',
    actual: (c) => c.patternUrl,
    opts: { maxLado: 512, tipo: 'image/png' }, // PNG sin pérdida: conserva la transparencia y no emborrona el pixel art
    cambio: () => { state.quitarPatron = false; actualizarPreviewPatron(); }
  }
};

function limpiarImagen(s) {
  if (state[s.url]) URL.revokeObjectURL(state[s.url]);
  state[s.url] = null;
  state[s.blob] = null;
  if (s.preview) {
    $(s.preview).hidden = true;
    $(s.preview).removeAttribute('src');
  }
  $(s.info).textContent = '';
}

// Devuelve true si la tarjeta tenía imagen para esta ranura.
function mostrarImagenActual(s, card) {
  const url = card && s.actual(card);
  if (!url) return false;
  if (s.preview) {
    $(s.preview).src = url;
    $(s.preview).hidden = false;
  }
  return true;
}

function initSlotImagen(s) {
  $(s.input).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    limpiarImagen(s);
    if (!file) {
      if (state.editing) mostrarImagenActual(s, state.editing);
      s.cambio?.();
      return;
    }
    $(s.info).textContent = 'Procesando imagen…';
    try {
      const { blob, w, h } = await comprimirImagen(file, s.opts);
      state[s.blob] = blob;
      state[s.url] = URL.createObjectURL(blob);
      if (s.preview) {
        $(s.preview).src = state[s.url];
        $(s.preview).hidden = false;
      }
      $(s.info).textContent = `Imagen lista: ${w}×${h}, ${kb(blob.size)} (original ${kb(file.size)})`;
    } catch (err) {
      e.target.value = '';
      $(s.info).textContent = err.message;
      if (state.editing) mostrarImagenActual(s, state.editing);
    }
    s.cambio?.();
  });
}

// card = null → crear; card = tarjeta → editar
function abrirFormulario(card = null) {
  if (!editando()) return;
  state.editing = card;
  $('#form-tarjeta').reset();
  limpiarImagen(SLOTS.portada);
  limpiarImagen(SLOTS.sorpresa);
  limpiarImagen(SLOTS.patron);
  state.quitarPatron = false;
  $('#f-pat-gap').value = card?.pattern_gap ?? 35;
  $('#f-pat-size').value = card?.pattern_size ?? 28;
  $('#f-pat-rot').value = card?.pattern_rot ?? 0;
  $('#f-pat-op').value = card?.pattern_op ?? 100;
  $('#f-patron-bloque').open = !!card?.patternUrl; // el estampado va plegado salvo que la tarjeta ya tenga uno
  $('#f-pat-modo').value = card?.pattern_mode ?? 'soft-light';
  $('#f-msg').textContent = '';
  setEnvoltura(card ? !!card.wrapped : false, card?.wrap_color);
  $('#dlg-titulo').textContent = card ? 'Editar tarjeta' : 'Nueva tarjeta';
  $('#f-imagen').required = !card; // al editar, las imágenes son opcionales

  if (card) {
    $('#f-titulo').value = card.title;
    $('#f-descripcion').value = card.description || '';
    $('#f-destinatario').value = card.recipient;
    mostrarImagenActual(SLOTS.portada, card);
    $(SLOTS.portada.info).textContent = SLOTS.portada.aviso;
    $(SLOTS.sorpresa.info).textContent = mostrarImagenActual(SLOTS.sorpresa, card)
      ? SLOTS.sorpresa.aviso
      : SLOTS.sorpresa.avisoVacio;
    $(SLOTS.patron.info).textContent = card.patternUrl ? 'Estampado actual. Elige otra imagen solo si quieres cambiarlo.' : '';
  }
  actualizarPreviewPatron();

  const destinatarios = [...new Set(state.cards.map((c) => c.recipient))].sort();
  $('#lista-destinatarios').replaceChildren(
    ...destinatarios.map((d) => Object.assign(document.createElement('option'), { value: d }))
  );
  $('#dlg-tarjeta').showModal();
}

function setEnvoltura(envuelta, color) {
  $('#f-envuelta').checked = envuelta;
  $('#f-colores').hidden = !envuelta;
  $('#f-patron-bloque').hidden = !envuelta;
  const clave = ENVOLTURAS[color] ? color : ENVOLTURA_DEFECTO;
  const radio = document.querySelector(`input[name="f-color"][value="${clave}"]`);
  if (radio) radio.checked = true;
}

function initColoresEnvoltura() {
  const cont = $('#f-colores');
  cont.replaceChildren(...Object.entries(ENVOLTURAS).map(([clave, e]) => {
    const lab = el('label', 'muestra');
    const radio = document.createElement('input');
    radio.type = 'radio'; radio.name = 'f-color'; radio.value = clave;
    const color = el('span', 'muestra-color');
    color.style.setProperty('--env', e.papel);
    color.style.setProperty('--lazo', e.lazo);
    lab.append(radio, color, el('span', 'muestra-nombre', e.nombre));
    return lab;
  }));
  $('#f-envuelta').addEventListener('change', () => {
    cont.hidden = !$('#f-envuelta').checked;
    $('#f-patron-bloque').hidden = cont.hidden;
    actualizarPreviewPatron();
  });
  cont.addEventListener('change', actualizarPreviewPatron); // otro color de papel
  setEnvoltura(false);
}

// Controles del estampado: sliders, botón de quitar y vista previa en vivo.
function initPatron() {
  construirPapel($('#f-pat-preview'));
  $('#f-pat-modo').replaceChildren(...Object.entries(MODOS_PATRON).map(([k, m]) =>
    Object.assign(document.createElement('option'), { value: k, textContent: m.nombre })));
  $('#f-pat-modo').addEventListener('change', actualizarPreviewPatron);
  const salidas = () => {
    $('#o-gap').textContent = `${$('#f-pat-gap').value}%`;
    $('#o-size').textContent = `${$('#f-pat-size').value}%`;
    $('#o-rot').textContent = `${$('#f-pat-rot').value}°`;
    $('#o-op').textContent = `${$('#f-pat-op').value}%`;
  };
  for (const id of ['#f-pat-gap', '#f-pat-size', '#f-pat-rot', '#f-pat-op']) {
    $(id).addEventListener('input', () => { salidas(); actualizarPreviewPatron(); });
  }
  $('#f-pat-quitar').addEventListener('click', () => {
    limpiarImagen(SLOTS.patron);
    $('#f-patron').value = '';
    state.quitarPatron = true;
    $(SLOTS.patron.info).textContent = 'Se quitará el estampado al guardar.';
    actualizarPreviewPatron();
  });
  $('#form-tarjeta').addEventListener('reset', () => setTimeout(salidas));
  salidas();
}

function initFormulario() {
  const dlg = $('#dlg-tarjeta');

  $('#btn-nueva').addEventListener('click', () => abrirFormulario());
  $('#btn-cancelar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { state.editing = null; });

  initSlotImagen(SLOTS.portada);
  initSlotImagen(SLOTS.sorpresa);
  initSlotImagen(SLOTS.patron);

  $('#form-tarjeta').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#f-msg');
    const btn = $('#btn-guardar');
    const tarjetaEditada = state.editing;

    if (!editando()) { msg.textContent = 'No tienes permiso de editor.'; return; }
    if (!tarjetaEditada && !state.imagenBlob) { msg.textContent = 'Elige una imagen de portada válida.'; return; }

    const title = $('#f-titulo').value.trim();
    const recipient = $('#f-destinatario').value.trim();
    if (!title || !recipient) { msg.textContent = 'El título y el destinatario son obligatorios.'; return; }

    const datos = {
      title,
      description: $('#f-descripcion').value.trim(),
      recipient,
      imageBlob: state.imagenBlob,     // null al editar sin cambiar la imagen
      revealBlob: state.sorpresaBlob,  // idem para la imagen sorpresa
      wrapped: $('#f-envuelta').checked,
      wrap_color: $('#f-envuelta').checked
        ? (document.querySelector('input[name="f-color"]:checked')?.value || ENVOLTURA_DEFECTO)
        : null,
      patternBlob: $('#f-envuelta').checked ? state.patronBlob : null,
      quitarPatron: state.quitarPatron,
      pattern_gap: Number($('#f-pat-gap').value),
      pattern_size: Number($('#f-pat-size').value),
      pattern_rot: Number($('#f-pat-rot').value),
      pattern_op: Number($('#f-pat-op').value),
      pattern_mode: $('#f-pat-modo').value
    };

    btn.disabled = true;
    msg.textContent = 'Guardando…';
    try {
      if (tarjetaEditada) {
        const { card: actualizada, avisoImagen } = await Storage.updateCard(tarjetaEditada, datos);
        const i = state.cards.findIndex((c) => c.id === tarjetaEditada.id);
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
      limpiarImagen(SLOTS.portada);
      limpiarImagen(SLOTS.sorpresa);
      limpiarImagen(SLOTS.patron);
      state.quitarPatron = false;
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
  if (!editando()) return;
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

function etiquetaEnvuelta(card) {
  const e = envoltura(card.wrap_color);
  const tag = el('span', 'post-env', 'Envuelta');
  tag.style.setProperty('--env', e.papel);
  tag.style.setProperty('--env-texto', e.texto);
  tag.title = `Envoltura: ${e.nombre}`;
  return tag;
}

function crearCabecera(card, conAcciones) {
  const head = el('header', 'post-head');
  head.append(el('strong', 'post-para', `Para ${card.recipient}`));
  if (conAcciones) {
    if (card.wrapped) head.append(etiquetaEnvuelta(card));
    // Solo en modo editor (la seguridad real la ponen las reglas del servidor).
    const acciones = el('div', 'post-acciones');
    acciones.append(
      boton('Editar', 'btn-editar', () => abrirFormulario(card)),
      boton('Eliminar', 'btn-eliminar', () => eliminarTarjeta(card))
    );
    head.append(acciones);
  }
  return head;
}

function crearPost(card) {
  if (esEnvuelta(card)) return crearPostEnvuelto(card);

  const post = el('article', 'post');
  post.dataset.id = card.id;
  post.append(crearCabecera(card, editando()));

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
  const fila = el('div', 'post-botones');
  fila.append(boton('Abrir regalo', 'btn-abrir', () => abrirVisor(card)));
  // Tarjeta con envoltura ya desenvuelta (en vista de visitante): se puede volver a envolver.
  if (card.wrapped && !editando()) fila.append(boton('Volver a envolver', 'btn-reenvolver', () => reenvolver([card.id])));
  cuerpo.append(fila);
  post.append(cuerpo);
  return post;
}

// ---------- Papel de regalo: capas y estampado ----------
// Cada mitad del papel lleva, de abajo arriba: color → estampado (.patron, mezcla «luz suave»)
// → textura del papel (rayas, sombra, grano) → lazos. Así el estampado parece impreso en el papel.
function construirPapel(cont) {
  const mono = el('span', 'mono');
  mono.append(el('i'), el('i'), el('b'));
  const mitad = (lado) => {
    const p = el('span', `papel ${lado}`);
    p.append(el('span', 'patron'), el('span', 'textura'));
    return p;
  };
  cont.append(mitad('izq'), mitad('der'), mono);
}

// Estilos de mezcla del estampado (mez = mix-blend-mode, fil = filter CSS).
const MODOS_PATRON = {
  'soft-light': { nombre: 'Luz suave', mez: 'soft-light', fil: 'none' },
  multiply:     { nombre: 'Multiplicar', mez: 'multiply', fil: 'none' },
  overlay:      { nombre: 'Superponer', mez: 'overlay', fil: 'none' },
  tono:         { nombre: 'Tono sobre tono', mez: 'overlay', fil: 'grayscale(1) contrast(1.2)' },
  crema:        { nombre: 'Tinta crema', mez: 'screen', fil: 'grayscale(1) invert(1)' },
  dorado:       { nombre: 'Tinta dorada', mez: 'screen', fil: 'grayscale(1) invert(1) sepia(1) saturate(2.6)' },
  normal:       { nombre: 'Normal', mez: 'normal', fil: 'none' }
};

// Tesela del estampado: una celda cuadrada con 2 imágenes en diagonal (como un tablero de ajedrez).
// «gap» es la separación entre imágenes vecinas, en % del tamaño de la imagen; «rot», grados.
const teselas = new Map();
function cargarImagen(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // necesario para poder dibujarla en un canvas
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('No se pudo cargar la imagen del estampado.'));
    img.src = url;
  });
}
async function dibujarTesela(url, gap, rot) {
  const img = await cargarImagen(url);
  const lado = Math.max(img.width, img.height);
  const pixel = lado <= 256; // imagen pequeña = pixel art: se amplía por números enteros y sin suavizado
  const S = pixel ? lado * Math.max(1, Math.round(256 / lado)) : 256;
  const rad = (rot * Math.PI) / 180;
  const esc = S / Math.max(img.width, img.height);
  const w = img.width * esc, h = img.height * esc;
  const E = S * (Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad))); // lado de la caja que ocupa al girar
  const a = E * (1 + gap / 100);
  const N = Math.round(2 * a);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = !pixel;
  for (const k of [0.5, 1.5]) {
    ctx.save();
    ctx.translate(a * k, a * k);
    ctx.rotate(rad);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('No se pudo generar el estampado.');
  return { url: URL.createObjectURL(blob), celda: (2 * a) / S, pixel }; // celda: en «tamaños de imagen»
}
function crearTesela(url, gap, rot, cache = true) {
  if (!cache) return dibujarTesela(url, gap, rot);
  const clave = `${url}|${gap}|${rot}`;
  if (!teselas.has(clave)) teselas.set(clave, dibujarTesela(url, gap, rot));
  return teselas.get(clave);
}

// size: tamaño de cada imagen en % del ancho de la tarjeta. Devuelve la tesela usada (o null).
async function aplicarPatron(cont, { url, gap = 35, size = 28, rot = 0, op = 100, modo = 'soft-light', cache = true }, vigente = () => true) {
  cont.classList.remove('con-patron');
  if (!url) return null;
  try {
    const t = await crearTesela(url, gap, rot, cache);
    if (!vigente()) return t;
    cont.style.setProperty('--pat', `url(${t.url})`);
    cont.style.setProperty('--cel', `${(t.celda * size).toFixed(2)}cqw`);
    const m = MODOS_PATRON[modo] || MODOS_PATRON['soft-light'];
    cont.style.setProperty('--mez', m.mez);
    cont.style.setProperty('--ren', t.pixel ? 'pixelated' : 'auto');
    cont.style.setProperty('--fil', m.fil);
    cont.style.setProperty('--op', String(op / 100));
    cont.classList.add('con-patron');
    return t;
  } catch { return null; /* sin estampado: el papel se ve liso */ }
}

// Vista previa del formulario: el papel con el color, la imagen y los ajustes actuales.
let seqPrev = 0;
let teselaPrev = null;
async function actualizarPreviewPatron() {
  const cont = $('#f-pat-preview');
  if (!cont) return;
  const e = envoltura(document.querySelector('input[name="f-color"]:checked')?.value);
  cont.style.setProperty('--env', e.papel);
  cont.style.setProperty('--lazo', e.lazo);
  cont.style.setProperty('--lazo-osc', e.lazoOsc);
  const url = state.patronUrl || (state.editing && !state.quitarPatron ? state.editing.patternUrl : null);
  const mi = ++seqPrev;
  const t = await aplicarPatron(cont, {
    url, cache: false,
    gap: Number($('#f-pat-gap').value), size: Number($('#f-pat-size').value), rot: Number($('#f-pat-rot').value),
    op: Number($('#f-pat-op').value), modo: $('#f-pat-modo').value
  }, () => mi === seqPrev);
  if (t && t !== teselaPrev) { // las teselas de la vista previa no se guardan en caché: se liberan
    const vieja = teselaPrev;
    teselaPrev = t;
    if (vieja) setTimeout(() => URL.revokeObjectURL(vieja.url), 500);
  }
  $('#f-pat-quitar').hidden = !(state.editing?.patternUrl && !state.quitarPatron && !state.patronBlob);
}

// Tarjeta envuelta: el papel cubre TODA la tarjeta (cabecera, imagen, título y descripción).
// No se pone en la página ni el destinatario ni nada del contenido hasta que se desenvuelve.
function crearPostEnvuelto(card) {
  const post = el('article', 'post post-envuelto');
  post.dataset.id = card.id;

  const e = envoltura(card.wrap_color);
  const papel = el('button', 'envoltura');
  papel.type = 'button';
  papel.setAttribute('aria-label', 'Desenvolver el regalo');
  papel.style.setProperty('--env', e.papel);
  papel.style.setProperty('--lazo', e.lazo);
  papel.style.setProperty('--lazo-osc', e.lazoOsc);
  construirPapel(papel);
  aplicarPatron(papel, { url: card.patternUrl, gap: card.pattern_gap, size: card.pattern_size, rot: card.pattern_rot, op: card.pattern_op, modo: card.pattern_mode });
  post.append(papel);

  papel.addEventListener('click', () => desenvolver(card, post));
  return post;
}

// Vuelve a envolver las tarjetas indicadas (en este navegador) y repinta el feed.
function reenvolver(ids) {
  ids.forEach((id) => reveladas.delete(id));
  guardarReveladas();
  renderFeed();
}

// Animación: el moño sale volando, el papel se abre por la mitad y debajo aparece la tarjeta entera.
function desenvolver(card, post) {
  if (post.dataset.abriendo) return;
  post.dataset.abriendo = '1';
  const papel = post.querySelector('.envoltura');

  reveladas.add(card.id);
  guardarReveladas();

  const debajo = crearPost(card); // ya revelada: se pinta normal
  let hecho = false;
  const terminar = () => {
    if (hecho) return;
    hecho = true;
    debajo.classList.remove('bajo-papel');
    post.replaceWith(debajo); // si el feed se repintó mientras tanto, esto no hace nada
    renderFiltros();          // el destinatario ya es público: puede aparecer su filtro
    debajo.querySelector('.btn-abrir')?.focus({ preventScroll: true });
  };
  if (sinMovimiento()) { terminar(); return; }

  // La tarjeta real se coloca debajo del papel, que se abre encima.
  debajo.classList.add('bajo-papel');
  post.prepend(debajo);
  const img = debajo.querySelector('.post-img');
  if (img) img.loading = 'eager';
  const cargada = img
    ? Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 900))])
    : Promise.resolve();

  cargada.then(() => {
    post.classList.add('desenvolviendo');
    const r = post.getBoundingClientRect();
    setTimeout(() => window.Efectos?.destellos(r.left + r.width / 2, r.top + r.height / 2, 34), 320);
    papel.querySelector('.papel.der').addEventListener('animationend', terminar, { once: true });
    setTimeout(terminar, 1800); // por si el navegador no llega a emitir animationend
  });
}

// Chips para filtrar por destinatario (solo si hay 2 o más).
function renderFiltros() {
  const cont = $('#filtros');
  // Las tarjetas aún envueltas no aportan chips: así no se delata para quién son.
  const destinatarios = [...new Set(state.cards.filter((c) => !esEnvuelta(c)).map((c) => c.recipient))]
    .sort((a, b) => a.localeCompare(b, 'es'));
  if (state.filtro && !destinatarios.includes(state.filtro)) state.filtro = null;

  const hay = destinatarios.length >= 2;
  const nRev = editando() ? 0 : state.cards.filter((c) => c.wrapped && reveladas.has(c.id)).length;
  $('#btn-filtros').hidden = !hay;
  const todos = $('#btn-reenvolver-todos');
  todos.hidden = nRev === 0;
  todos.textContent = `Volver a envolver todos (${nRev})`;
  $('#barra-filtros').hidden = !hay && nRev === 0;
  cont.hidden = !hay || !state.filtrosAbiertos;
  const btn = $('#btn-filtros');
  btn.textContent = state.filtro ? `Filtrando: ${state.filtro}` : 'Filtrar por nombre';
  btn.setAttribute('aria-expanded', String(!cont.hidden));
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
  // Con un filtro activo las tarjetas envueltas se ocultan (filtrar por destinatario las delataría).
  const visibles = state.filtro
    ? state.cards.filter((c) => !esEnvuelta(c) && c.recipient === state.filtro)
    : state.cards;

  vacio.textContent = editando()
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
  // Si la tarjeta tiene imagen sorpresa se muestra esa; las tarjetas antiguas usan la de portada.
  const srcVisor = card.revealUrl || card.imageUrl;
  if (srcVisor) {
    const img = el('img', 'ver-img');
    img.src = srcVisor;
    img.alt = card.title;
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.title = 'Clic para ver a pantalla completa';
    hijos.push(img);
  }
  const titulo = el('h2', 'ver-titulo', card.title);
  titulo.id = 'ver-titulo';
  const cuerpo = el('div', 'ver-cuerpo ver-carta');
  cuerpo.append(
    el('p', 'ver-para', `Para ${card.recipient}`),
    titulo
  );
  if (card.description) cuerpo.append(el('p', 'ver-desc', card.description));
  hijos.push(cuerpo);
  $('#ver-contenido').classList.toggle('sin-img', !srcVisor);
  $('#ver-contenido').replaceChildren(...hijos);
  dlg.showModal();
  $('#ver-contenido').scrollTop = 0;
}

function initVisor() {
  $('#btn-reenvolver-todos').addEventListener('click', () => reenvolver(state.cards.filter((c) => c.wrapped).map((c) => c.id)));

  // Segundo clic: la imagen ampliada pasa a pantalla completa.
  const full = $('#dlg-full');
  const abrirCompleta = (img) => {
    $('#full-img').src = img.src;
    $('#full-img').alt = img.alt;
    full.showModal();
    full.requestFullscreen?.().catch(() => {}); // si el navegador no lo permite, queda cubriendo toda la ventana
  };
  $('#ver-contenido').addEventListener('click', (e) => { if (e.target.classList.contains('ver-img')) abrirCompleta(e.target); });
  $('#ver-contenido').addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('ver-img')) { e.preventDefault(); abrirCompleta(e.target); }
  });
  full.addEventListener('click', () => full.close());
  full.addEventListener('close', () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
  // Un solo Esc: al salir del modo pantalla completa del navegador, también se cierra el visor
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && full.open) full.close(); });
  $('#btn-filtros').addEventListener('click', () => { state.filtrosAbiertos = !state.filtrosAbiertos; renderFiltros(); });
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
  initModo();
  initColoresEnvoltura();
  initPatron();

  // Importante: no llamar a Supabase directamente dentro del callback; se difiere.
  Storage.onAuthChange((session) => setTimeout(() => applySession(session), 0));

  try {
    await applySession(await Storage.getSession());
    state.cards = await Storage.listCards();
    renderFeed();
  } catch (err) {
    setStatus(`No se pudo conectar con Supabase: ${err.message}`, true);
  }
});
