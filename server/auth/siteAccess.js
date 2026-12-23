const { getSupabaseClient } = require('../supabase');
const { getSiteById } = require('../sites');

const isSuperAdmin = (user) => Boolean(user && (user.role === 'developer' || user.role === 'super_admin'));

/**
 * Fetch assigned site IDs for a Supabase user from public.user_site_access.
 * Gracefully returns [] if Supabase isn't configured or table doesn't exist yet.
 */
async function getAssignedSiteIds(userId) {
  if (!userId || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return [];
  }
  try {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('user_site_access')
      .select('site_id')
      .eq('user_id', userId);
    if (error || !Array.isArray(data)) return [];
    return data.map((row) => row.site_id).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Check whether a user can access a specific siteId.
 * - Super-admins ('developer' | 'super_admin') can access all sites.
 * - Clients can only access sites listed in req.user.siteIds, and are blocked
 *   from mutating sites with blockMainCommits: true (e.g. Modern Parking prod).
 */
function canAccessSite(user, siteId, { write = false } = {}) {
  if (!user || !siteId) return false;
  if (isSuperAdmin(user)) return true;

  const allowed = Array.isArray(user.siteIds) ? user.siteIds : [];
  if (!allowed.includes(siteId)) return false;

  if (write) {
    const site = getSiteById(siteId);
    if (site?.blockMainCommits) return false;
  }
  return true;
}

/**
 * Filter a list of sites to only those visible to the given user.
 */
function filterSitesForUser(user, sites = []) {
  if (isSuperAdmin(user)) return sites;
  const allowed = new Set(Array.isArray(user?.siteIds) ? user.siteIds : []);
  return sites.filter((s) => allowed.has(s.id));
}

/**
 * Express middleware enforcing per-site access for :id or :siteId params.
 */
const requireSiteAccess = (paramName = 'id', { write = false } = {}) => (req, res, next) => {
  const siteId = req.params?.[paramName];
  if (!canAccessSite(req.user, siteId, { write })) {
    return res.status(403).json({
      error: write
        ? 'Forbidden — you do not have write access to this site.'
        : 'Forbidden — you do not have access to this site.',
    });
  }
  next();
};

module.exports = {
  isSuperAdmin,
  getAssignedSiteIds,
  canAccessSite,
  filterSitesForUser,
  requireSiteAccess,
};
