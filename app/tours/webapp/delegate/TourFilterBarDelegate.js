sap.ui.define([
    "sap/ui/core/Element",
    "sap/ui/mdc/FilterBarDelegate",
    "sap/ui/mdc/DefaultTypeMap",
    "sap/ui/mdc/FilterField"
], function (Element, FilterBarDelegate, DefaultTypeMap, FilterField) {
    "use strict";

    let TourFilterBarDelegate = { ...FilterBarDelegate};

    // Base property definitions with i18n keys for label resolution
    const PROPERTY_DEFS = [
        { key: "name",                  i18nKey: "labelName",              path: "name",                  visible: true,  dataType: "sap.ui.model.type.String" },
        { key: "responsible_person_ID", i18nKey: "labelResponsiblePerson", path: "responsible_person_ID", visible: true,  dataType: "sap.ui.model.type.String" },
        { key: "region_ID",             i18nKey: "labelRegion",            path: "region_ID",             visible: true,  dataType: "sap.ui.model.type.String" },
        { key: "last_sync_status",      i18nKey: "labelLastSyncStatus",    path: "last_sync_status",      visible: true,  dataType: "sap.ui.model.type.String" },
        { key: "active_valid_from",     i18nKey: "labelActiveValidFrom",   path: "active_valid_from",     visible: true,  dataType: "sap.ui.model.odata.type.Date" },
        { key: "active_valid_to",       i18nKey: "labelActiveValidTo",     path: "active_valid_to",       visible: true,  dataType: "sap.ui.model.odata.type.Date" },
        { key: "active_remarks",        i18nKey: "labelActiveRemarks",     path: "active_remarks",        visible: true,  dataType: "sap.ui.model.type.String" },
        { key: "active_interval",       i18nKey: "labelActiveInterval",    path: "active_interval",       visible: true,  dataType: "sap.ui.model.odata.type.Int32" },
        { key: "active_inspector_ID",   i18nKey: "labelActiveInspector",   path: "active_inspector_ID",   visible: true,  dataType: "sap.ui.model.type.String" },
        { key: "$search",               i18nKey: null,                     label: "Search",               visible: true,  maxConditions: 1, dataType: "sap.ui.model.type.String" }
    ];

    TourFilterBarDelegate.getTypeMap = function () { return DefaultTypeMap; };

    /**
     * Resolve PROPERTY_DEFS labels from the i18n model of the given control.
     */
    function resolveProperties(oControl) {
        let oI18n = oControl?.getModel("i18n");
        let oBundle = oI18n?.getResourceBundle();
        return PROPERTY_DEFS.map(function (p) {
            let sLabel = p.label || p.key;
            if (oBundle && p.i18nKey) {
                sLabel = oBundle.getText(p.i18nKey);
            }
            let oResult = { ...p, label: sLabel};
            delete oResult.i18nKey;
            return oResult;
        });
    }

    // Mapping from propertyKey to the ValueHelp control ID declared in the view
    const VALUE_HELP_MAP = {
        "responsible_person_ID": "person-vh",
        "region_ID":             "region-vh",
        "last_sync_status":      "syncstatus-vh",
        "active_inspector_ID":   "person-vh"
    };

    // Additional field configuration per filter (applied on dynamically created FilterFields)
    const FIELD_CONFIG = {
        "responsible_person_ID": { display: "Description", operators: ["EQ", "NE"] },
        "region_ID":             { display: "Description", operators: ["EQ", "NE"] },
        "last_sync_status":      { display: "Description", operators: ["EQ", "NE"] },
        "active_inspector_ID":   { display: "Description", operators: ["EQ", "NE"] }
    };

    TourFilterBarDelegate.fetchProperties = function (oFilterBar) {
        return Promise.resolve(resolveProperties(oFilterBar));
    };

    TourFilterBarDelegate.addItem = function (oFilterBar, sPropertyKey) {
        let aProps = resolveProperties(oFilterBar);
        let oProperty = aProps.find(function (p) { return p.key === sPropertyKey; });
        if (!oProperty) { return Promise.resolve(null); }

        let sId = oFilterBar.getId() + "--filter--" + sPropertyKey;
        let oExisting = Element.getElementById(sId);
        if (oExisting) { return Promise.resolve(oExisting); }

        let oFilterField = new FilterField(sId, {
            dataType: oProperty.dataType,
            conditions: "{$filters>/conditions/" + sPropertyKey + "}",
            propertyKey: sPropertyKey,
            label: oProperty.label,
            maxConditions: oProperty.maxConditions || -1,
            delegate: { name: "sap/ui/mdc/field/FieldBaseDelegate", payload: {} }
        });

        // Apply field-specific configuration (display, operators)
        let oConfig = FIELD_CONFIG[sPropertyKey];
        if (oConfig) {
            if (oConfig.display)   { oFilterField.setDisplay(oConfig.display); }
            if (oConfig.operators) { oFilterField.setOperators(oConfig.operators); }
        }

        // Link ValueHelp from the FilterBar dependents
        let sVhId = VALUE_HELP_MAP[sPropertyKey];
        if (sVhId) {
            let aDeps = oFilterBar.getDependents();
            let oVH = aDeps.find(function (d) {
                return d.getId?.().includes(sVhId);
            });
            if (oVH) {
                oFilterField.setValueHelp(oVH);
            }
        }

        return Promise.resolve(oFilterField);
    };

    return TourFilterBarDelegate;
}, /* bExport= */ false);
