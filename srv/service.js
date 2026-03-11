const cds = require('@sap/cds');

// ============================================================================
// Service Orchestrator – delegates to thematic handler modules
// ============================================================================

const registerCodeLists  = require('./lib/code-lists');
const registerLifecycle  = require('./lib/lifecycle');
const registerValidation = require('./lib/validation');
const registerActions    = require('./lib/actions');
const registerFunctions  = require('./lib/functions');

module.exports = cds.service.impl(async function () {
    registerCodeLists(this);
    registerLifecycle(this);
    registerValidation(this);
    registerActions(this);
    registerFunctions(this);
});

