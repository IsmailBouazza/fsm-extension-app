sap.ui.define([
    "sap/ui/mdc/ValueHelpDelegate",
    "sap/ui/mdc/DefaultTypeMap",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (ValueHelpDelegate, DefaultTypeMap, Filter, FilterOperator) {
    "use strict";

    let TourValueHelpDelegate = { ...ValueHelpDelegate};

    TourValueHelpDelegate.getTypeMap = function () {
        return DefaultTypeMap;
    };

    /**
     * Creates search filters for the value-help typeahead.
     * The payload.searchKeys array defines which properties are searched via Contains.
     */
    TourValueHelpDelegate.getFilters = function (oValueHelp, oContent) {
        let oPayload = oValueHelp.getPayload();
        let sSearch  = oContent.getSearch();
        if (!sSearch || !oPayload?.searchKeys) {
            return [];
        }
        let aFilters = oPayload.searchKeys.map(function (sPath) {
            return new Filter({ path: sPath, operator: FilterOperator.Contains, value1: sSearch });
        });
        let oSearchFilter = aFilters.length > 0 ? new Filter(aFilters, false) : null;
        return oSearchFilter ? [oSearchFilter] : [];
    };

    /**
     * Enable typeahead whenever payload contains searchKeys.
     */
    TourValueHelpDelegate.isSearchSupported = function (oValueHelp, oContent, oListBinding) {
        return !!(oValueHelp.getPayload()?.searchKeys);
    };

    return TourValueHelpDelegate;
});
