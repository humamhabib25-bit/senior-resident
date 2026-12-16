import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

export const db = {
  list: (t, q = (x) => x) => q(sb.from(t).select('*')).then(must),
  get: (t, id) => sb.from(t).select('*').eq('id', id).single().then(must),
  insert: (t, row) => sb.from(t).insert(row).select().single().then(must),
  update: (t, id, row) => sb.from(t).update(row).eq('id', id).select().single().then(must),
  remove: (t, id) => sb.from(t).delete().eq('id', id).then(must),
  rpc: (f, a) => sb.rpc(f, a).then(must),
};

export async function uploadFile(file, uid, patientId) {
  const safe = file.name.replace(/[^\w.\-]+/g, '_');
  const path = `${uid}/${patientId}/${Date.now()}_${safe}`;
  const { error } = await sb.storage.from('reports').upload(path, file, { upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
export async function fileUrl(path) {
  const { data, error } = await sb.storage.from('reports').createSignedUrl(path, 600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
export async function adminCall(body) {
  const { data, error } = await sb.functions.invoke('admin-users', { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); msg = j.error || msg; } catch { }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
