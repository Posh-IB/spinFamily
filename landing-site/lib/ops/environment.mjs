// R2-02: prove which kind of database this is before any route serves data.
//
//  production context  -> marker missing: write 'production' (first run). 'production': ok. 'synthetic': refuse.
//  preview contexts    -> marker 'synthetic': ok. 'production' (a fork of production): refuse.
//                         marker missing: ok only if the database holds no records at all, then write 'synthetic'.
//
// A preview database that Netlify forks from production after launch inherits the 'production'
// marker, so previews of the workspace switch themselves off rather than show real people.
const DATA_TABLES = ['members', 'participants', 'pilot_intake_records', 'sessions', 'login_links', 'survey_responses', 'survey_invites', 'documents', 'audit_events', 'approvals', 'research_consents'];

export async function checkEnvironment(sql, facts, nowIso = new Date().toISOString()) {
  if (!facts?.supported) return { ok: false, reason: 'unsupported_context' };
  const want = facts.isProduction ? 'production' : 'synthetic';
  let marker = (await sql`SELECT kind, site_id FROM ops_environment WHERE singleton`)[0];
  if (!marker) {
    if (!facts.isProduction) {
      const counts = await sql.unsafe(`SELECT ${DATA_TABLES.map(t => `(SELECT count(*) FROM ${t})::int AS ${t}`).join(', ')}`);
      const used = Object.entries(counts[0]).filter(([, n]) => n > 0).map(([t]) => t);
      if (used.length) return { ok: false, reason: 'unmarked_database_has_data', tables: used };
    }
    await sql`INSERT INTO ops_environment (singleton, kind, site_id, context, marked_at) VALUES (true, ${want}, ${facts.siteId}, ${facts.deployContext}, ${nowIso}) ON CONFLICT (singleton) DO NOTHING`;
    marker = (await sql`SELECT kind, site_id FROM ops_environment WHERE singleton`)[0];
  }
  if (marker.site_id !== facts.siteId) return { ok: false, reason: 'database_from_another_site' };
  if (marker.kind !== want) return { ok: false, reason: facts.isProduction ? 'production_on_synthetic_database' : 'preview_on_production_data' };
  return { ok: true, kind: marker.kind };
}

// Form-submission event functions run without deploy metadata: Netlify gives them no deploy context
// (observed in production on Nov 26, 2026: deployContext "unknown", right site). For intake only:
//  - a known production context uses the normal check above;
//  - a known non-production context is refused;
//  - an unknown context needs BOTH an independent production-only runtime signal and the database marker:
//      1. OPS_INTAKE_PRODUCTION_ENABLED=true, set in Netlify for the Production context only (Functions scope),
//         so a preview deploy's functions never see it; and
//      2. the database already carries the 'production' marker for this site (written by the production
//         workspace). The marker is never written from here.
//    A preview database forked from production inherits the marker, so the marker alone is not enough (PR #32 review).
export async function checkIntakeEnvironment(sql, facts, { productionEnabled = false } = {}) {
  if (!facts?.rightSite) return { ok: false, reason: 'unknown_site' };
  if (facts.supported) return facts.isProduction ? checkEnvironment(sql, facts) : { ok: false, reason: 'not_production' };
  if (facts.deployContext !== 'unknown') return { ok: false, reason: 'unsupported_context' };
  if (productionEnabled !== true) return { ok: false, reason: 'production_signal_missing' };
  const marker = (await sql`SELECT kind, site_id FROM ops_environment WHERE singleton`)[0];
  if (!marker) return { ok: false, reason: 'database_not_marked' };
  if (marker.site_id !== facts.siteId) return { ok: false, reason: 'database_from_another_site' };
  if (marker.kind !== 'production') return { ok: false, reason: 'not_production_database' };
  return { ok: true, kind: 'production', via: 'production_signal_and_marker' };
}
