// La ruleta comparte los papeles y el visor del feed. No escribe en Supabase.
(() => {
  const dlg = $('#ruleta'), cinta = $('#r-cinta'), girar = $('#r-girar');
  const menu = $('#r-menu'), ajustes = $('#r-ajustes'), estado = $('#r-estado');
  const devolver = $('#r-devolver'), panel = $('#r-recuperar'), lista = $('#r-abiertos');
  const todos = $('#r-todos'), confirmar = $('#r-confirmar');
  const campos = [...menu.querySelectorAll('input')];
  const clave = 'rns_ruleta';
  let opciones = {};
  try { opciones = JSON.parse(leerLS(clave)) || {}; } catch {}
  // La versión anterior guardaba false incluso al cambiar solo los tiempos.
  if (opciones.version !== 2) opciones['r-unicos'] = true;
  function cargar() {
    for (const c of campos) {
      const valor = opciones[c.id];
      if (c.type === 'checkbox') c.checked = typeof valor === 'boolean' ? valor : c.defaultChecked;
      else {
        c.value = valor ?? c.defaultValue;
        if (!c.validity.valid) c.value = c.defaultValue;
      }
    }
  }
  cargar();

  let audio, frame, espera, anterior, cartas, posicion, giro, pantallaPropia;
  const puestos = new Map();
  function activarAudio() {
    if (!$('#r-sonido').checked) return;
    try {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
    } catch { /* El giro funciona sin Web Audio. */ }
  }
  function clic() {
    if (!audio || audio.state !== 'running' || !$('#r-sonido').checked) return;
    const t = audio.currentTime, tono = audio.createOscillator(), nivel = audio.createGain();
    tono.type = 'triangle';
    tono.frequency.setValueAtTime(1750, t);
    tono.frequency.exponentialRampToValueAtTime(470, t + .022);
    nivel.gain.setValueAtTime(.19, t);
    nivel.gain.exponentialRampToValueAtTime(.0001, t + .032);
    tono.connect(nivel).connect(audio.destination);
    tono.start(t);
    tono.stop(t + .033);
  }

  // Solo se mantienen en el DOM las posiciones cercanas al centro.
  function pintar() {
    const centro = Math.round(posicion);
    const radio = Math.min(16, Math.ceil(innerWidth / Math.min(innerWidth * .84, innerHeight * .48, 640)) + 1);
    for (const [i, nodo] of puestos) {
      if (Math.abs(i - centro) > radio) {
        nodo.remove();
        puestos.delete(i);
      }
    }
    for (let i = centro - radio; i <= centro + radio; i++) {
      let nodo = puestos.get(i);
      if (!nodo) {
        const indice = ((i % cartas.length) + cartas.length) % cartas.length;
        const card = cartas[indice];
        const colores = ['rojo', 'verde', 'azul', 'dorado', 'morado', 'vino'];
        nodo = crearPostEnvuelto(card.wrapped ? card : { ...card, wrap_color: colores[indice % colores.length] });
        cinta.append(nodo);
        puestos.set(i, nodo);
      }
      const d = i - posicion;
      const escala = 1 + .16 * Math.max(0, 1 - Math.abs(d));
      nodo.style.transform = 'translate(' + (d * 119 - 50) + '%, -50%) scale(' + escala + ')';
    }
  }
  function animar(ahora) {
    if (!dlg.open) return;
    const dt = Math.max(0, (ahora - anterior) / 1000);
    anterior = ahora;
    const antes = posicion;
    if (giro) {
      const { inicio, desde, rapido, freno, velocidad, fin } = giro;
      const t = Math.max(0, (ahora - inicio) / 1000);
      // Integral de una velocidad que cae de forma cuadrática hasta cero.
      const u = Math.max(0, 1 - (t - rapido) / freno);
      posicion = t < rapido ? desde + velocidad * t : fin - velocidad * freno * u ** 3 / 3;
    } else if (!menu.open && !panel.open && !sinMovimiento()) posicion += Math.min(dt, .1) * .65;
    if (Math.floor(posicion) > Math.floor(antes)) clic();
    pintar();
    if (giro && posicion >= giro.fin) {
      estado.textContent = '¡Regalo elegido!';
      espera = setTimeout(abrir, $('#r-pausa').valueAsNumber * 1000);
      return;
    }
    frame = requestAnimationFrame(animar);
  }

  function seleccionarAbiertos(nuevaRonda = false) {
    if (giro) return;
    const abiertos = state.cards.filter(c => reveladas.has(c.id));
    if (!abiertos.length) { preparar(); return; }
    lista.replaceChildren();
    const entradas = abiertos.map(card => {
      const fila = el('label');
      const check = el('input');
      check.type = 'checkbox';
      check.checked = nuevaRonda;
      fila.append(check, el('span', '', card.recipient + ' · ' + card.title));
      lista.append(fila);
      return { check, id: card.id };
    });
    function actualizar() {
      const cantidad = entradas.filter(e => e.check.checked).length;
      todos.checked = cantidad === entradas.length;
      todos.indeterminate = cantidad > 0 && !todos.checked;
      confirmar.disabled = !cantidad;
      confirmar.textContent = 'Devolver (' + cantidad + ')';
    }
    todos.onchange = () => {
      entradas.forEach(e => { e.check.checked = todos.checked; });
      actualizar();
    };
    lista.onchange = actualizar;
    confirmar.onclick = () => {
      const ids = entradas.filter(e => e.check.checked).map(e => e.id);
      if (!ids.length || giro) return;
      reenvolver(ids);
      panel.close();
    };
    actualizar();
    panel.showModal();
    lista.scrollTop = 0;
  }
  devolver.onclick = () => seleccionarAbiertos();
  $('#r-cancelar-devolucion').onclick = () => panel.close();
  panel.onclose = () => {
    if (dlg.open) { preparar(); girar.focus(); }
  };

  function preparar() {
    cancelAnimationFrame(frame);
    puestos.clear();
    cinta.replaceChildren();
    giro = null;
    posicion = 0;
    ajustes.disabled = girar.disabled = false;
    devolver.disabled = !state.cards.some(c => reveladas.has(c.id));
    cartas = state.cards.filter(c => !$('#r-unicos').checked || !reveladas.has(c.id));
    girar.textContent = cartas.length ? 'Girar ruleta' : 'Nueva ronda';
    estado.textContent = cartas.length ? (cartas.length === 1 ? '1 regalo' : cartas.length + ' regalos') : '¡Ronda completa!';
    if (!cartas.length) return;
    anterior = performance.now();
    animar(anterior);
  }

  girar.onclick = () => {
    if (giro) return;
    if (!cartas.length) { seleccionarAbiertos(true); return; }
    activarAudio();
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(() => {
        pantallaPropia = true;
        if (!dlg.open) salirPantalla();
      }).catch(() => {}); // El diálogo ya cubre toda la ventana.
    }
    const rapido = $('#r-rapido').valueAsNumber, freno = $('#r-freno').valueAsNumber;
    const duracionEquivalente = rapido + freno / 3;
    const fin = Math.ceil(posicion + 13 * duracionEquivalente);
    // Rotar al azar el ciclo entrante mantiene la misma velocidad con cualquier cantidad de regalos.
    // Los puestos ya visibles siguen su curso sin cambiar de envoltura.
    const corte = Math.floor(Math.random() * cartas.length);
    cartas = cartas.slice(corte).concat(cartas.slice(0, corte));
    giro = { inicio: performance.now(), desde: posicion, rapido, freno, fin,
      velocidad: (fin - posicion) / duracionEquivalente };
    devolver.disabled = girar.disabled = ajustes.disabled = true;
    girar.textContent = 'Girando…';
    estado.textContent = '¿Qué regalo saldrá?';
    const premio = cartas[fin % cartas.length];
    if (premio.revealUrl || premio.imageUrl) {
      giro.imagen = new Image();
      giro.imagen.src = premio.revealUrl || premio.imageUrl;
    }
  };

  function abrir() {
    if (!dlg.open || !giro) return;
    const card = cartas[giro.fin % cartas.length];
    if ($('#r-unicos').checked && reveladas.has(card.id)) {
      preparar(); // Se abrió en otra pestaña mientras giraba.
      return;
    }
    const estabaEnvuelta = esEnvuelta(card);
    registrarApertura(card);
    if (estabaEnvuelta) renderFeed();
    abrirVisor(card, true);
    $('#dlg-ver').addEventListener('close', () => {
      if (dlg.open) { preparar(); girar.focus(); }
    }, { once: true });
  }
  function salirPantalla() {
    if (pantallaPropia && document.fullscreenElement === document.documentElement)
      document.exitFullscreen().catch(() => {});
    pantallaPropia = false;
  }
  $('#btn-ruleta').onclick = () => {
    dlg.showModal();
    activarAudio();
    preparar();
    girar.focus();
  };
  $('#r-salir').onclick = () => dlg.close();
  dlg.onclose = () => {
    cancelAnimationFrame(frame);
    clearTimeout(espera);
    giro = null;
    puestos.clear();
    cinta.replaceChildren();
    salirPantalla();
  };
  window.addEventListener('storage', (evento) => {
    if (dlg.open && !giro && !menu.open && (evento.key === LS_REVELADAS || evento.key === null)) preparar();
  });
  ajustes.onclick = () => menu.showModal();
  $('#r-cancelar').onclick = () => menu.close();
  menu.onclose = cargar;
  menu.querySelector('form').onsubmit = () => {
    opciones = Object.fromEntries(campos.map(c => [c.id, c.type === 'checkbox' ? c.checked : c.valueAsNumber]));
    opciones.version = 2;
    escribirLS(clave, JSON.stringify(opciones));
    activarAudio();
    preparar();
  };
})();
