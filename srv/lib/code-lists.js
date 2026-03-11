const cds = require('@sap/cds');
const {
    PERSON_STATUS, GENERIC_STATUS, SYNC_STATUS, SYNC_PERIOD, PRIORITY,
    statusText, recurrenceText, syncPeriodText
} = require('./constants');

// ============================================================================
// Code-List READ Handler + computed text fields (after READ)
// ============================================================================

module.exports = function registerCodeLists(srv) {

    // Fixed value lists for dropdowns
    srv.on('READ', 'PersonStatusValues', () => PERSON_STATUS);
    srv.on('READ', 'GenericStatusValues', () => GENERIC_STATUS);
    srv.on('READ', 'SyncStatusValues', () => SYNC_STATUS);
    srv.on('READ', 'SyncPeriodValues', () => SYNC_PERIOD);
    srv.on('READ', 'PriorityValues', () => PRIORITY);

    // Populate computed text fields after reading Tours
    srv.after('READ', 'Tours', (data) => {
        const aItems = Array.isArray(data) ? data : [data];
        for (const each of aItems) {
            if (!each) continue;
            each.sync_period_text = syncPeriodText(each.sync_period_days);
            each.last_sync_status_text = statusText(SYNC_STATUS, each.last_sync_status);
        }
    });

    // Virtual text fields for ActivityTemplates
    srv.after('READ', 'ActivityTemplates', (data) => {
        for (const each of Array.isArray(data) ? data : [data]) {
            if (!each) continue;
            each.priority_text = statusText(PRIORITY, each.priority);
        }
    });

};
