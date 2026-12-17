// Capa de datos sobre Supabase. El resto de la app solo usa este objeto.
const Storage = (() => {
  const cfg = window.APP_CONFIG;
  const client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const bucket = () => client.storage.from(cfg.BUCKET);

  const imageUrl = (path) => (path ? bucket().getPublicUrl(path).data.publicUrl : null);
  const withUrl = (row) => ({ ...row, imageUrl: imageUrl(row.image_path), revealUrl: imageUrl(row.reveal_image_path), patternUrl: imageUrl(row.pattern_path) });

  async function uploadImage(blob) {
    const ext = { 'image/webp': 'webp', 'image/png': 'png' }[blob.type] || 'jpg';
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await bucket().upload(path, blob, {
      contentType: blob.type,
      cacheControl: '31536000'
    });
    if (error) throw error;
    return path;
  }

  // Devuelve { ok, motivo }. Con RLS, un borrado sin permiso NO da error: devuelve lista vacía.
  async function removeImage(path) {
    if (!path) return { ok: true };
    const { data, error } = await bucket().remove([path]);
    if (error) return { ok: false, motivo: error.message };
    if (!data || data.length === 0) return { ok: false, motivo: 'sin permiso o el archivo no existe' };
    return { ok: true };
  }

  // ---------- Tarjetas ----------
  async function listCards() {
    const { data, error } = await client
      .from('cards').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data.map(withUrl);
  }

  // Sube imágenes en orden; si algo falla, borra las que ya se habían subido.
  const subidas = () => {
    const lista = [];
    return { lista, subir: async (blob) => { if (!blob) return null; const p = await uploadImage(blob); lista.push(p); return p; } };
  };

  async function createCard({ title, description, recipient, imageBlob, revealBlob, patternBlob, wrapped = false, wrap_color = null, wrap_paper = null, wrap_ribbon = null,
                              pattern_gap = 35, pattern_size = 28, pattern_rot = 0, pattern_op = 100, pattern_mode = 'soft-light' }) {
    const { lista, subir } = subidas();
    try {
      const image_path = await subir(imageBlob);
      const reveal_image_path = await subir(revealBlob);
      const pattern_path = wrapped ? await subir(patternBlob) : null;
      const { data, error } = await client.from('cards')
        .insert({ title, description, recipient, image_path, reveal_image_path, pattern_path, pattern_gap, pattern_size, pattern_rot, pattern_op, pattern_mode, wrapped, wrap_color, wrap_paper, wrap_ribbon })
        .select().single();
      if (error) throw error;
      return withUrl(data);
    } catch (err) {
      await Promise.all(lista.map(removeImage));
      throw err;
    }
  }

  async function updateCard(card, { title, description, recipient, imageBlob, revealBlob, patternBlob, quitarPatron = false, wrapped = false, wrap_color = null, wrap_paper = null, wrap_ribbon = null,
                                    pattern_gap = 35, pattern_size = 28, pattern_rot = 0, pattern_op = 100, pattern_mode = 'soft-light' }) {
    const fields = { title, description, recipient, wrapped, wrap_color, wrap_paper, wrap_ribbon, pattern_gap, pattern_size, pattern_rot, pattern_op, pattern_mode, updated_at: new Date().toISOString() };
    const { lista, subir } = subidas();
    const viejas = []; // imágenes reemplazadas: se borran solo si el guardado sale bien
    let data;
    try {
      if (imageBlob) { fields.image_path = await subir(imageBlob); viejas.push(card.image_path); }
      if (revealBlob) { fields.reveal_image_path = await subir(revealBlob); viejas.push(card.reveal_image_path); }
      if (patternBlob) { fields.pattern_path = await subir(patternBlob); viejas.push(card.pattern_path); }
      else if (quitarPatron && card.pattern_path) { fields.pattern_path = null; viejas.push(card.pattern_path); }
      const r = await client.from('cards').update(fields).eq('id', card.id).select().single();
      if (r.error) throw r.error;
      data = r.data;
    } catch (err) {
      await Promise.all(lista.map(removeImage));
      throw err;
    }
    let avisoImagen = null;
    for (const v of viejas) {
      const r = await removeImage(v); // ok si no había (tarjeta antigua)
      if (!r.ok && !avisoImagen) avisoImagen = r.motivo;
    }
    return { card: withUrl(data), avisoImagen };
  }

  async function deleteCard(card) {
    const { data, error } = await client.from('cards').delete().eq('id', card.id).select('id');
    if (error) throw error;
    // Con RLS, un delete sin permiso no da error: simplemente borra 0 filas.
    if (!data || data.length === 0) throw new Error('No se eliminó (sin permiso o la tarjeta ya no existe).');
    let motivo = null;
    for (const p of [card.image_path, card.reveal_image_path, card.pattern_path]) {
      const r = await removeImage(p);
      if (!r.ok && !motivo) motivo = r.motivo;
    }
    return { avisoImagen: motivo };
  }

  // ---------- Presets de envoltura (solo editores) ----------
  const conUrl = (r) => ({ ...r, patternUrl: imageUrl(r.pattern_path) });

  async function listPresets() {
    const { data, error } = await client.from('wrap_presets').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data.map(conUrl);
  }

  async function createPreset({ patternBlob, ...campos }) {
    const pattern_path = patternBlob ? await uploadImage(patternBlob) : null;
    const { data, error } = await client.from('wrap_presets').insert({ ...campos, pattern_path }).select().single();
    if (error) { await removeImage(pattern_path); throw error; }
    return conUrl(data);
  }

  async function deletePreset(preset) {
    const { error } = await client.from('wrap_presets').delete().eq('id', preset.id);
    if (error) throw error;
    await removeImage(preset.pattern_path);
  }

  // ---------- Sesión de editores ----------
  async function getSession() {
    const { data } = await client.auth.getSession();
    return data.session;
  }

  async function signInWithEmail(email) {
    const { error } = await client.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false, // nadie más puede crearse una cuenta
        emailRedirectTo: location.origin + location.pathname
      }
    });
    if (error) throw error;
  }

  const signOut = () => client.auth.signOut();
  const onAuthChange = (cb) => client.auth.onAuthStateChange((_evt, session) => cb(session));
  // Solo para mostrar/ocultar controles; el servidor (RLS) es quien realmente valida.
  async function isEditor() {
    const { data, error } = await client.rpc('is_editor');
    return !error && data === true;
  }

  return {
    listCards, createCard, updateCard, deleteCard,
    listPresets, createPreset, deletePreset,
    getSession, signInWithEmail, signOut, onAuthChange, isEditor
  };
})();
