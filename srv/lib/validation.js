const cds = require('@sap/cds');

// ============================================================================
// Validation Handler: Field validation (only for direct OData calls)
// Note: The main validation (person conflict, time conflicts, recurrence)
//       runs in the saveVersionWithActivities action (actions.js).
// ============================================================================

module.exports = function (srv) {

    const { TourVersions } = cds.entities('FieldServiceManagementService');

    // ------------------------------------------------------------------
    // Tour Version – DELETE only for future versions
    // ------------------------------------------------------------------
    srv.before('DELETE', 'TourVersions', async (req) => {
        const ID = req.data.ID;
        if (!ID) return;

        const version = await SELECT.one.from(TourVersions).where({ ID });
        if (!version) return;

        const today = new Date().toISOString().split('T')[0];
        if (!version.valid_from || version.valid_from <= today) {
            req.reject(400, 'MSG_VERSION_ALREADY_STARTED');
        }
    });

};
