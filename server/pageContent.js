const { getSupabaseClient } = require('./supabase');

const TABLE = 'nodelx_page_content';

function storeError(error) {
  const missing = error?.code === '42P01' || /nodelx_page_content/i.test(error?.message || '');
  if (missing) {
    return new Error('Page content table missing. Run supabase/page-content.sql in the NodeLkx Supabase project.');
  }
  return new Error(error?.message || 'Page content store failed');
}

/** Returns the stored document, or null when this page has not been seeded. */
async function getPageContent(siteId, pageKey) {
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .select('content, updated_at')
    .eq('site_id', siteId)
    .eq('page_key', pageKey)
    .maybeSingle();

  if (error) throw storeError(error);
  return data || null;
}

/**
 * Insert only when the row is absent. A second seed must not overwrite an edit.
 * Returns true when a new row was written.
 */
async function seedPageContent(siteId, pageKey, content) {
  const existing = await getPageContent(siteId, pageKey);
  if (existing) return false;

  const { error } = await getSupabaseClient().from(TABLE).insert({
    site_id: siteId,
    page_key: pageKey,
    content,
    updated_at: new Date().toISOString(),
  });

  if (error && error.code !== '23505') throw storeError(error);
  return !error;
}

async function upsertPageContent(siteId, pageKey, content) {
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .upsert(
      {
        site_id: siteId,
        page_key: pageKey,
        content,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'site_id,page_key' }
    )
    .select('updated_at')
    .single();

  if (error) throw storeError(error);
  return data;
}

async function listPageContents(siteId) {
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .select('page_key, content, updated_at')
    .eq('site_id', siteId)
    .order('updated_at', { ascending: false });

  if (error) throw storeError(error);
  return data || [];
}

async function deletePageContent(siteId, pageKey) {
  const { error } = await getSupabaseClient()
    .from(TABLE)
    .delete()
    .eq('site_id', siteId)
    .eq('page_key', pageKey);

  if (error) throw storeError(error);
}

module.exports = {
  getPageContent,
  seedPageContent,
  upsertPageContent,
  listPageContents,
  deletePageContent,
  TABLE,
};
