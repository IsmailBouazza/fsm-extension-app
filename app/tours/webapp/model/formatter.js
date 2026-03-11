sap.ui.define([
    "sap/ui/core/Configuration"
], function (Configuration) {
    "use strict";

    /* ── Lookup tables ── */
    const STATUS_FALLBACK = { active: "Active", inactive: "Inactive", deleted: "Deleted", on_leave: "On Leave", expired: "Expired" };
    const STATE_MAP       = { active: "Success", inactive: "Warning", deleted: "Error", on_leave: "Information", expired: "Warning" };
    const DAYS_EN         = { 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday", 6: "Saturday", 7: "Sunday" };
    const SYNC_STATE      = { success: "Success", error: "Error", running: "Information", pending: "Warning" };
    const SYNC_ICON       = { success: "sap-icon://sys-enter-2", error: "sap-icon://error", running: "sap-icon://synchronize", pending: "sap-icon://pending" };

    /* ── Helpers ── */

    /* ── Public API ── */
    return {
        statusText:  function (v) { return STATUS_FALLBACK[v] || v || ""; },
        statusState: function (v) { return STATE_MAP[v] || "None"; },

        /** Format an ISO date string according to the user's locale */
        dateFormat: function (v) {
            if (!v) return "";
            let d = new Date(v);
            if (Number.isNaN(d.getTime())) return "";
            return d.toLocaleDateString(Configuration.getLanguageTag().toString(), { day: "2-digit", month: "2-digit", year: "numeric" });
        },

        timeFormat: function (v) { return v ? v.substring(0, 5) : ""; },

        /** Format an ISO timestamp according to the user's locale */
        timestampFormat: function (v) {
            if (!v) return "";
            let d = new Date(v);
            let sLocale = Configuration.getLanguageTag().toString();
            return d.toLocaleDateString(sLocale, { day: "2-digit", month: "2-digit", year: "numeric" })
                 + " " + d.toLocaleTimeString(sLocale, { hour: "2-digit", minute: "2-digit" });
        },

        recurrenceText: function (v) {
            let n = Number.parseInt(v, 10);
            return (!n || n === 1) ? "Weekly" : "Every " + n + " weeks";
        },

        personDisplay: function (o) { return o ? ((o.first_name || "") + " " + (o.last_name || "")).trim() : ""; },

        dayOfWeekText: function (v) { return DAYS_EN[v] || ""; },

        syncStatusState: function (v) { return SYNC_STATE[v] || "None"; },
        syncStatusIcon:  function (v) { return SYNC_ICON[v] || ""; }
    };
});
