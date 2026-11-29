import { getDatabase } from '@netlify/database';
import { ingestPilotSubmission } from '../../lib/ops/records.mjs';
import { makeDb } from '../../lib/ops/db.mjs';
import { checkIntakeEnvironment } from '../../lib/ops/environment.mjs';
import { runtimeFacts, OPS_ORG } from '../../lib/ops/runtime.mjs';

// Copies each new pilot-form registration into the operations workspace.
// Runs alongside pilot-welcome; it never sends email and never touches the welcome ledger.
// Fails closed (IR-02, R2-02): it must be the SpinFamily site, and either Netlify confirms production
// or (event functions get no deploy context) BOTH the production-only OPS_INTAKE_PRODUCTION_ENABLED
// signal and the database's production marker are present.
// See checkIntakeEnvironment. Nothing is written otherwise.
export default {
  async formSubmitted(event, context) {
    const facts = runtimeFacts(context);
    if (!facts.rightSite || (facts.supported && !facts.isProduction) || (!facts.supported && facts.deployContext !== 'unknown')) {
      console.warn(JSON.stringify({ component: 'ops-intake', state: 'skipped_not_production', deployContext: facts.deployContext, rightSite: facts.rightSite }));
      return;
    }
    const db = makeDb(getDatabase().pool);
    // Production-only signal: set in Netlify for the Production context only, so preview functions never have it.
    const productionEnabled = (globalThis.Netlify?.env?.get('OPS_INTAKE_PRODUCTION_ENABLED') ?? process.env.OPS_INTAKE_PRODUCTION_ENABLED) === 'true';
    const env = await checkIntakeEnvironment(db.sql, facts, { productionEnabled });
    if (!env.ok) { console.warn(JSON.stringify({ component: 'ops-intake', state: 'skipped_database_environment', reason: env.reason, deployContext: facts.deployContext })); return; }
    // Netlify's submission id and timestamp are kept only if the event actually carries them; none are invented.
    const meta = {
      submissionId: event?.submission?.id ?? event?.id ?? null,
      submittedAt: event?.submission?.created_at ?? event?.created_at ?? null,
    };
    // One transaction; a failure leaves nothing behind and the same event can be delivered again safely.
    const state = await ingestPilotSubmission({ sql: db.sql, tx: db.tx, orgId: OPS_ORG, now: () => Date.now() }, event?.data, new Date().toISOString(), meta);
    // Field names only (never values), so the event's shape can be confirmed from the logs.
    console.info(JSON.stringify({ component: 'ops-intake', state, provenance: meta.submissionId ? 'event_with_id' : 'event_without_id', via: env.via || 'deploy_context', eventKeys: Object.keys(event || {}).slice(0, 20) }));
  },
};
