// ============================================================================
// Lookup tables (labels) and helper functions
// ============================================================================

const PERSON_STATUS = [
    { code: 'active',   name: 'Active' },
    { code: 'inactive', name: 'Inactive' },
    { code: 'on_leave', name: 'On Leave' },
    { code: 'deleted',  name: 'Deleted' }
];

const GENERIC_STATUS = [
    { code: 'active',   name: 'Active' },
    { code: 'inactive', name: 'Inactive' },
    { code: 'deleted',  name: 'Deleted' }
];

const SYNC_STATUS = [
    { code: 'success', name: 'Success' },
    { code: 'error',   name: 'Error' },
    { code: 'running', name: 'Running' },
    { code: 'pending', name: 'Pending' }
];

const SYNC_PERIOD = [
    { code: 90,  name: '3 Months' },
    { code: 180, name: '6 Months' },
    { code: 360, name: '12 Months' }
];

const PRIORITY = [
    { code: 'LOW',    name: 'Low' },
    { code: 'MEDIUM', name: 'Medium' },
    { code: 'HIGH',   name: 'High' }
];

function statusText(list, code) {
    return list.find(s => s.code === code)?.name || code || '';
}

function recurrenceText(interval) {
    if (!interval || interval === 1) return 'Weekly';
    return `Every ${interval} weeks`;
}

function syncPeriodText(days) {
    return SYNC_PERIOD.find(s => s.code === days)?.name || (days ? days + ' days' : '');
}

module.exports = {
    PERSON_STATUS,
    GENERIC_STATUS,
    SYNC_STATUS,
    SYNC_PERIOD,
    PRIORITY,
    statusText,
    recurrenceText,
    syncPeriodText
};
