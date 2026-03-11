sap.ui.define([
    "sap/ui/core/Element",
    "sap/ui/mdc/TableDelegate",
    "sap/ui/mdc/DefaultTypeMap",
    "sap/ui/mdc/table/Column",
    "sap/m/Text",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/Sorter",
    "fsm/tours/model/formatter"
], function (Element, TableDelegate, DefaultTypeMap, Column, Text, Filter, FilterOperator, Sorter, formatter) {
    "use strict";

    const TourTableDelegate = { ...TableDelegate};

    // Base property definitions with i18n keys for label resolution
    const PROPERTY_DEFS = [
        { key: "name", i18nKey: "labelName", path: "name", visible: true, dataType: "sap.ui.model.type.String" },
        { key: "responsible_person_ID", i18nKey: "labelResponsiblePerson", path: "responsible_person_ID", visible: true, dataType: "sap.ui.model.type.String" },
        { key: "region_ID", i18nKey: "labelRegion", path: "region_ID", visible: true, dataType: "sap.ui.model.type.String" },
        { key: "active_stop_count", i18nKey: "labelStopCount", path: "active_stop_count", visible: true, dataType: "sap.ui.model.odata.type.Int32" },
        { key: "last_sync_status", i18nKey: "labelLastSyncStatus", path: "last_sync_status", visible: true, dataType: "sap.ui.model.type.String" },
        { key: "active_valid_from", i18nKey: "labelActiveValidFrom", path: "active_valid_from", visible: true, dataType: "sap.ui.model.odata.type.Date" },
        { key: "active_valid_to", i18nKey: "labelActiveValidTo", path: "active_valid_to", visible: true, dataType: "sap.ui.model.odata.type.Date" },
        { key: "active_remarks", i18nKey: "labelActiveRemarks", path: "active_remarks", visible: true, dataType: "sap.ui.model.type.String" },
        { key: "active_interval", i18nKey: "labelActiveInterval", path: "active_interval", visible: true, dataType: "sap.ui.model.odata.type.Int32" },
        { key: "active_inspector", i18nKey: "labelActiveInspector", path: "active_inspector", visible: true, dataType: "sap.ui.model.type.String" }
    ];

    /**
     * Resolve PROPERTY_DEFS labels from the i18n model of the given control.
     */
    function resolveProperties(oControl) {
        let oI18n = oControl?.getModel("i18n");
        let oBundle = oI18n?.getResourceBundle();
        return PROPERTY_DEFS.map(function (p) {
            let sLabel = p.key;
            if (oBundle && p.i18nKey) {
                sLabel = oBundle.getText(p.i18nKey);
            }
            let oResult = { ...p, label: sLabel};
            delete oResult.i18nKey;
            return oResult;
        });
    }

    TourTableDelegate.getTypeMap = function () { return DefaultTypeMap; };
    TourTableDelegate.fetchProperties = function (oTable) { return Promise.resolve(resolveProperties(oTable)); };

    /**
     * Called by MDC when a column is added via personalization.
     * Creates a Column with the correct header and a Text template.
     */
    TourTableDelegate.addItem = function (oTable, sPropertyKey) {
        let aProps = resolveProperties(oTable);
        let oProperty = aProps.find(function (p) { return p.key === sPropertyKey; });
        if (!oProperty) { return Promise.resolve(null); }

        let sId = oTable.getId() + "--col-" + sPropertyKey;
        let oExisting = Element.getElementById(sId);
        if (oExisting) { return Promise.resolve(oExisting); }

        // Build the template with the appropriate formatter
        let oTemplate;
        if (sPropertyKey === "active_valid_from" || sPropertyKey === "active_valid_to") {
            oTemplate = new Text({ text: { path: oProperty.path, formatter: formatter.dateFormat } });
        } else if (sPropertyKey === "active_interval") {
            oTemplate = new Text({ text: { path: oProperty.path, formatter: formatter.recurrenceText } });
        } else if (sPropertyKey === "active_remarks") {
            oTemplate = new Text({ text: "{" + oProperty.path + "}", maxLines: 1 });
        } else {
            oTemplate = new Text({ text: "{" + oProperty.path + "}" });
        }

        return Promise.resolve(new Column(sId, {
            propertyKey: sPropertyKey,
            header: oProperty.label,
            template: oTemplate
        }));
    };

    // Map MDC condition operator: sap.ui.model.FilterOperator
    const OPERATOR_MAP = {
        EQ: FilterOperator.EQ, NE: FilterOperator.NE,
        Contains: FilterOperator.Contains,
        StartsWith: FilterOperator.StartsWith, EndsWith: FilterOperator.EndsWith,
        BT: FilterOperator.BT,
        GT: FilterOperator.GT, GE: FilterOperator.GE,
        LT: FilterOperator.LT, LE: FilterOperator.LE
    };

    /**
     * Build the binding info. Base sets filters via getFilters, we add path/params/sort.
     */
    TourTableDelegate.updateBindingInfo = function (oTable, oBindingInfo) {
        TableDelegate.updateBindingInfo.call(TourTableDelegate, oTable, oBindingInfo);
        oBindingInfo.path = "/Tours";
        oBindingInfo.parameters = oBindingInfo.parameters || {};
        oBindingInfo.parameters.$count = true;

        // Default sort
        if (!oBindingInfo.sorter || oBindingInfo.sorter.length === 0) {
            oBindingInfo.sorter = [new Sorter("name", false)];
        }
    };

    /**
     * Build all filters. We read conditions directly from the FilterBar
     * and convert them ourselves (the base getFilters relies on a
     * PropertyHelper that may not be ready yet).
     */
    TourTableDelegate.getFilters = function (oTable) {
        let aFilters = [];

        // Always filter for active (non-draft) entities
        aFilters.push(new Filter("IsActiveEntity", FilterOperator.EQ, true));

        let sFilterBarId = oTable.getFilter();
        let oFilterBar = sFilterBarId && Element.getElementById(sFilterBarId);
        if (!oFilterBar) { return aFilters; }

        // $search: name Contains
        let sSearch = oFilterBar.getSearch();
        if (sSearch) {
            aFilters.push(new Filter("name", FilterOperator.Contains, sSearch));
        }

        // Convert every condition group from the FilterBar's internal model
        let oConditionModel = oFilterBar.getModel("$filters");
        let mConditions = {};
        if (oConditionModel) {
            let oData = oConditionModel.getData();
            mConditions = (oData?.conditions) ? oData.conditions : {};
        }
        Object.keys(mConditions).forEach(function (sKey) {
            if (sKey === "$search") { return; }
            let aConds = mConditions[sKey];
            if (!aConds || aConds.length === 0) { return; }

            let aFieldFilters = [];
            aConds.forEach(function (oC) {
                let sFO = OPERATOR_MAP[oC.operator];
                if (!sFO) { return; }
                if (oC.operator === "BT") {
                    aFieldFilters.push(new Filter(sKey, sFO, oC.values[0], oC.values[1]));
                } else {
                    aFieldFilters.push(new Filter(sKey, sFO, oC.values[0]));
                }
            });

            if (aFieldFilters.length === 1) {
                aFilters.push(aFieldFilters[0]);
            } else if (aFieldFilters.length > 1) {
                aFilters.push(new Filter({ filters: aFieldFilters, and: false }));
            }
        });

        return aFilters;
    };

    return TourTableDelegate;
}, /* bExport= */ false);
