// Capa de datos sobre Supabase. El resto de la app solo usa este objeto.
const Storage = (() => {
  const cfg = window.APP_CONFIG;
  const client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const bucket = () => client.storage.from(cfg.BUCKET);

  const imageUrl = (path) => (path ? bucket().getPublicUrl(path).data.publicUrl : null);
  const withUrl = (row) => ({ ...row, imageUrl: imageUrl(row.image_path), revealUrl: imageUrl(row.reveal_image_path) });

  async function uploadImage(blob) {
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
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

  async function createCard({ title, description, recipient, imageBlob, revealBlob, wrapped = false, wrap_color = null }) {
    const image_path = imageBlob ? await uploadImage(imageBlob) : null;
    let reveal_image_path = null;
    try {
      reveal_image_path = revealBlob ? await uploadImage(revealBlob) : null;
    } catch (err) { await removeImage(image_path); throw err; }
    const { data, error } = await client
      .from('cards').insert({ title, description, recipient, image_path, reveal_image_path, wrapped, wrap_color })
      .select().single();
    if (error) { await removeImage(image_path); await removeImage(reveal_image_path); throw error; }
    return withUrl(data);
  }

  async function updateCard(card, { title, description, recipient, imageBlob, revealBlob, wrapped = false, wrap_color = null }) {
    const fields = { title, description, recipient, wrapped, wrap_color, updated_at: new Date().toISOString() };
    let newPath = null;
    let newRevealPath = null;
    if (imageBlob) { newPath = await uploadImage(imageBlob); fields.image_path = newPath; }
    if (revealBlob) {
      try { newRevealPath = await uploadImage(revealBlob); }
      catch (err) { await removeImage(newPath); throw err; }
      fields.reveal_image_path = newRevealPath;
    }
    const { data, error } = await client
      .from('cards').update(fields).eq('id', card.id).select().single();
    if (error) { await removeImage(newPath); await removeImage(newRevealPath); throw error; }
    let avisoImagen = null;
    if (newPath) {
      const r = await removeImage(card.image_path);
      if (!r.ok) avisoImagen = r.motivo;
    }
    if (newRevealPath) {
      const r = await removeImage(card.reveal_image_path); // ok si no había (tarjeta antigua)
      if (!r.ok) avisoImagen = avisoImagen || r.motivo;
    }
    return { card: withUrl(data), avisoImagen };
  }

  async function deleteCard(card) {
    const { data, error } = await client.from('cards').delete().eq('id', card.id).select('id');
    if (error) throw error;
    // Con RLS, un delete sin permiso no da error: simplemente borra 0 filas.
    if (!data || data.length === 0) throw new Error('No se eliminó (sin permiso o la tarjeta ya no existe).');
    const r1 = await removeImage(card.image_path);
    const r2 = await removeImage(card.reveal_image_path);
    const motivo = (!r1.ok && r1.motivo) || (!r2.ok && r2.motivo) || null;
    return { avisoImagen: motivo };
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
    getSession, signInWithEmail, signOut, onAuthChange, isEditor
  };
})();
