const cds = require('@sap/cds');

// ============================================================================
// Lifecycle Handler: Timestamps, Soft Delete, Logging
// ============================================================================

module.exports = function (srv) {

    const DEFAULT_USER = '00010000-0000-4000-8000-000000000001';

    srv.before('CREATE', '*', async (req) => {
        const now = new Date().toISOString();
        if (!req.data.created_at)     req.data.created_at     = now;
        if (!req.data.modified_at)    req.data.modified_at    = now;
        if (!req.data.modified_by_ID) req.data.modified_by_ID = DEFAULT_USER;
        if (!req.data.creator_ID)     req.data.creator_ID     = DEFAULT_USER;
    });

    srv.before('UPDATE', '*', async (req) => {
        req.data.modified_at    = new Date().toISOString();
        req.data.modified_by_ID = DEFAULT_USER;
    });

    // ------------------------------------------------------------------
    // Soft Delete Filter: hide deleted entries by default
    // ------------------------------------------------------------------
    srv.before('READ', '*', async (req) => {
        const entity = req.target;
        if (entity?.elements?.deleted_at && !req.target.name.endsWith('.drafts')) {
            if (!req.query.SELECT?.where) {
                req.query.where({ deleted_at: null });
            } else {
                req.query.and({ deleted_at: null });
            }
        }
    });

    // ------------------------------------------------------------------
    // Soft Delete: set deleted_at instead of actual DELETE
    // ------------------------------------------------------------------
    srv.on('DELETE', '*', async (req) => {
        const entity = req.target;
        const ID     = req.data.ID;

        if (ID && !req.target.name.endsWith('.drafts')) {
            const updateData = { deleted_at: new Date().toISOString() };
            if (entity.elements?.status) updateData.status = 'deleted';

            await UPDATE(entity).set(updateData).where({ ID });
            return {};  // Return success, no actual DELETE
        }
    });

    // ------------------------------------------------------------------
    // Logging
    // ------------------------------------------------------------------
    srv.after('CREATE', '*', (data, req) => {
        console.log(`[CREATE] ${req.target.name}: ID=${data.ID}`);
    });

    srv.after('UPDATE', '*', (data, req) => {
        console.log(`[UPDATE] ${req.target.name}: ID=${data.ID}`);
    });
};
