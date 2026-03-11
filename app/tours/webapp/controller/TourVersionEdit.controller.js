sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/m/Text",
    "sap/m/Column",
    "sap/m/ColumnListItem",
    "sap/m/TableSelectDialog",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "../model/formatter"
], function (Controller, MessageBox, MessageToast, // NOSONAR
    MText, MColumn, ColumnListItem, TableSelectDialog,
    JSONModel, Filter, FilterOperator, fmt) {
    "use strict";

    /* ---- Shared helper: map OData activity to local model ---- */
    let _mapActivity = (a) => { // NOSONAR
        let aEquip = (a.equipments || []).map((e) => ({ ID: e.equipment_ID, name: e.equipment ? e.equipment.name : "" }));
        let aTags = (a.tags || []).map((t) => ({ ID: t.tag_ID, name: t.tag ? t.tag.name : "" }));
        return {
            ID: a.ID || null,
            name: a.name || "",
            description: a.description || "",
            activity_code: a.activity_code || "",
            business_partner_ID: a.business_partner_ID,
            bp_name: a.business_partner ? a.business_partner.name : "",
            service_product_ID: a.service_product_ID || null,
            service_product_name: a.service_product ? a.service_product.name : "",
            day_of_week: a.day_of_week || 1,
            start_time: a.start_time || "",
            end_time: a.end_time || "",
            equipments: aEquip,
            equipment_names: aEquip.map((e) => e.name).join(", "),
            tags: aTags,
            tag_names: aTags.map((t) => t.name).join(", ")
        };
    };

    return Controller.extend("fsm.tours.controller.TourVersionEdit", {
        formatter: fmt,

        onInit: function () {
            let oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("TourVersionEdit").attachPatternMatched(this._onRouteMatched, this);
            oRouter.getRoute("TourVersionCreate").attachPatternMatched(this._onCreateMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            this._sVersionId = oEvent.getParameter("arguments").versionId;
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();
            oModel.setProperty("/editMode", true);
            oModel.setProperty("/createMode", false);
            oModel.setProperty("/busy", true);
            oModel.setProperty("/activities", []);
            oModel.setProperty("/deletedActivityIds", []);

            let oBinding = comp.getModel().bindContext("/TourVersions(ID=" + this._sVersionId + ",IsActiveEntity=true)", null, {
                $select: "valid_from,valid_to,tour_ID"
            });
            oBinding.getBoundContext().requestObject().then((oData) => {
                oBinding.destroy();
                return oData;
            }, (oError) => { oBinding.destroy(); throw oError; }).then((v) => {
                this._sTourId = v.tour_ID;
                this._loadTourName();
                let sToday = new Date().toISOString().split("T")[0];
                let isActive = (!v.valid_from || v.valid_from <= sToday) && (!v.valid_to || v.valid_to >= sToday);
                let isPast = v.valid_to && v.valid_to < sToday;

                if (isPast || isActive) {
                    oModel.setProperty("/busy", false);
                    MessageBox.error(oBundle.getText(isPast ? "errorEditPastVersion" : "errorEditActiveVersion"));
                    comp.getRouter().navTo("TourVersionDisplay", { versionId: this._sVersionId }, true);
                    return;
                }
                oModel.setProperty("/busy", false);
                this._loadVersion();
            }).catch(() => {
                oModel.setProperty("/busy", false);
                this._loadVersion();
            });
        },

        _onCreateMatched: function (oEvent) {
            this._sTourId = oEvent.getParameter("arguments").tourId;
            this._sVersionId = null;
            this._loadTourName();
            let oModel = this.getOwnerComponent().getModel("version");
            oModel.setProperty("/editMode", true);
            oModel.setProperty("/createMode", true);
            oModel.setProperty("/busy", true);
            oModel.setProperty("/changes", []);
            oModel.setProperty("/deletedActivityIds", []);
            oModel.setProperty("/ver", {
                assigned_person_ID: null, substitute_person_ID: null,
                recurrence_week_interval: 1, valid_from: null, valid_to: null, remarks: "",
                person_name: "", substitute_name: "",
                valid_from_fmt: "", valid_to_fmt: "", created_at_fmt: "", modified_at_fmt: "", activityCount: 0
            });
            oModel.setProperty("/activities", []);
            this._loadLatestVersionAsTemplate();
        },

        _loadLatestVersionAsTemplate: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");

            let mP = {
                $filter: "tour_ID eq " + this._sTourId + " and IsActiveEntity eq true",
                $orderby: "created_at desc",
                $top: 1,
                $select: "ID,valid_from,valid_to"
            };
            let iTop = mP.$top; delete mP.$top;
            let oListBinding = comp.getModel().bindList("/TourVersions", null, null, null, mP);
            oListBinding.requestContexts(0, iTop || 10000).then((aCtx) => {
                let aData = aCtx.map((c) => c.getObject());
                oListBinding.destroy();
                return aData;
            }, (oError) => { oListBinding.destroy(); throw oError; }).then((aResults) => {
                if (!aResults.length) { oModel.setProperty("/busy", false); return; }

                let oBinding2 = comp.getModel().bindContext("/TourVersions(ID=" + aResults[0].ID + ",IsActiveEntity=true)", null, {
                    $expand: "assigned_person,substitute_person,activities($expand=business_partner,service_product,equipments($expand=equipment),tags($expand=tag))"
                });
                oBinding2.getBoundContext().requestObject().then((oData) => {
                    oBinding2.destroy();
                    return oData;
                }, (oError) => { oBinding2.destroy(); throw oError; }).then((v) => {
                    let sNewFrom = null;
                    if (v.valid_to) {
                        let d = new Date(v.valid_to);
                        d.setDate(d.getDate() + 1);
                        sNewFrom = d.toISOString().split("T")[0];
                    }
                    oModel.setProperty("/ver", {
                        assigned_person_ID: v.assigned_person_ID,
                        substitute_person_ID: v.substitute_person_ID,
                        person_name: fmt.personDisplay(v.assigned_person),
                        substitute_name: fmt.personDisplay(v.substitute_person),
                        recurrence_week_interval: v.recurrence_week_interval || 1,
                        valid_from: sNewFrom, valid_from_fmt: sNewFrom ? fmt.dateFormat(sNewFrom) : "",
                        valid_to: null, valid_to_fmt: "",
                        remarks: v.remarks || "",
                        created_at_fmt: "", modified_at_fmt: "",
                        activityCount: v.activities ? v.activities.length : 0
                    });
                    oModel.setProperty("/activities", (v.activities || []).map((a) => { // NOSONAR
                        let mapped = _mapActivity(a);
                        mapped.ID = null;
                        return mapped;
                    }));
                    oModel.setProperty("/busy", false);
                }).catch(() => { oModel.setProperty("/busy", false); });
            }).catch(() => { oModel.setProperty("/busy", false); });
        },

        _loadVersion: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBinding = comp.getModel().bindContext("/TourVersions(ID=" + this._sVersionId + ",IsActiveEntity=true)", null, {
                $expand: "assigned_person,substitute_person,activities($expand=business_partner,service_product,equipments($expand=equipment),tags($expand=tag))"
            });
            oBinding.getBoundContext().requestObject().then((oData) => {
                oBinding.destroy();
                return oData;
            }, (oError) => { oBinding.destroy(); throw oError; }).then((v) => {
                oModel.setProperty("/ver", {
                    ID: v.ID, tour_ID: v.tour_ID,
                    assigned_person_ID: v.assigned_person_ID,
                    substitute_person_ID: v.substitute_person_ID,
                    person_name: fmt.personDisplay(v.assigned_person),
                    substitute_name: fmt.personDisplay(v.substitute_person),
                    valid_from: v.valid_from, valid_from_fmt: fmt.dateFormat(v.valid_from),
                    valid_to: v.valid_to, valid_to_fmt: fmt.dateFormat(v.valid_to),
                    recurrence_week_interval: v.recurrence_week_interval || 1,
                    remarks: v.remarks || "",
                    created_at_fmt: fmt.timestampFormat(v.created_at),
                    modified_at_fmt: fmt.timestampFormat(v.modified_at),
                    activityCount: v.activities ? v.activities.length : 0
                });
                oModel.setProperty("/activities", (v.activities || []).map(_mapActivity));
            });
        },

        /* ---- Activity inline editing ---- */

        onAddActivity: function () {
            let oModel = this.getOwnerComponent().getModel("version");
            let a = oModel.getProperty("/activities") || [];
            if (a.length >= 40) {
                MessageBox.error(this.getOwnerComponent().getModel("i18n").getResourceBundle().getText("validationMaxActivities"));
                return;
            }
            a.push({
                ID: null, name: "", description: "", activity_code: "",
                business_partner_ID: null, bp_name: "",
                service_product_ID: null, service_product_name: "",
                day_of_week: 1, start_time: "08:00:00", end_time: "09:00:00",
                equipments: [], equipment_names: "",
                tags: [], tag_names: ""
            });
            oModel.setProperty("/activities", a);
        },

        onDeleteActivity: function (oEvent) {
            let oModel = this.getOwnerComponent().getModel("version");
            let iIndex = Number.parseInt(oEvent.getSource().getBindingContext("version").getPath().split("/").pop());
            let a = oModel.getProperty("/activities");
            let oRemoved = a.splice(iIndex, 1)[0];
            if (oRemoved?.ID) {
                let d = oModel.getProperty("/deletedActivityIds") || [];
                d.push(oRemoved.ID);
                oModel.setProperty("/deletedActivityIds", d);
            }
            oModel.setProperty("/activities", a);
        },

        /* ---- Validation ---- */

        _validateActivities: function (aActivities) {
            let aErrors = [];
            let oBundle = this.getOwnerComponent().getModel("i18n").getResourceBundle();
            aActivities.forEach((a, i) => {
                let p = oBundle.getText("activityRowPrefix", [i + 1]);
                if (!a.name?.trim()) aErrors.push(p + oBundle.getText("validationNameRequired"));
                if (!a.business_partner_ID) aErrors.push(p + oBundle.getText("validationBPRequired"));
                if (!a.day_of_week) aErrors.push(p + oBundle.getText("validationWeekdayRequired"));
                if (a.start_time && a.end_time && a.end_time <= a.start_time) {
                    aErrors.push(p + oBundle.getText("validationEndAfterStart"));
                }
            });
            for (let i = 0; i < aActivities.length; i++) {
                for (let j = i + 1; j < aActivities.length; j++) {
                    let a1 = aActivities[i], a2 = aActivities[j];
                    if (a1.day_of_week && a2.day_of_week &&
                        Number.parseInt(a1.day_of_week) === Number.parseInt(a2.day_of_week) &&
                        a1.start_time && a1.end_time && a2.start_time && a2.end_time &&
                        a1.start_time < a2.end_time && a1.end_time > a2.start_time) {
                        aErrors.push(oBundle.getText("validationTimeConflict",
                            [a1.name || oBundle.getText("activityRowPrefix", [i + 1]),
                            a2.name || oBundle.getText("activityRowPrefix", [j + 1])]));
                    }
                }
            }
            return aErrors;
        },

        /* ---- Save ---- */

        _buildPayload: function () {
            let oModel = this.getOwnerComponent().getModel("version");
            let v = oModel.getProperty("/ver");
            return {
                tourID: this._sTourId,
                sourceVersionID: oModel.getProperty("/createMode") ? null : this._sVersionId,
                version: {
                    assigned_person_ID: v.assigned_person_ID || null,
                    substitute_person_ID: v.substitute_person_ID || null,
                    valid_from: v.valid_from || null, valid_to: v.valid_to || null,
                    recurrence_week_interval: Number.parseInt(v.recurrence_week_interval) || 1,
                    remarks: v.remarks || null
                },
                activities: (oModel.getProperty("/activities") || []).map((a) => ({
                    ID: a.ID || null, name: a.name || null, description: a.description || null,
                    activity_code: a.activity_code || null,
                    business_partner_ID: a.business_partner_ID || null,
                    day_of_week: Number.parseInt(a.day_of_week) || 1,
                    start_time: a.start_time || null, end_time: a.end_time || null,
                    service_product_ID: a.service_product_ID || null,
                    equipment_IDs: (a.equipments || []).map((e) => e.ID),
                    tag_IDs: (a.tags || []).map((t) => t.ID)
                })),
                deletedActivityIds: oModel.getProperty("/deletedActivityIds") || []
            };
        },

        onSave: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();
            let sFrom = oModel.getProperty("/ver/valid_from");
            let sTo = oModel.getProperty("/ver/valid_to");
            let sToday = new Date().toISOString().split("T")[0];

            if (oModel.getProperty("/createMode")) {
                if (!sFrom) { MessageBox.error(oBundle.getText("validationValidFromRequired")); return; }
                if (sFrom <= sToday) { MessageBox.error(oBundle.getText("validationValidFromFuture")); return; }
                if (!sTo) { MessageBox.error(oBundle.getText("validationValidToRequired")); return; }
            }
            if (sFrom && sTo && sTo < sFrom) { MessageBox.error(oBundle.getText("validationValidToBeforeFrom")); return; }

            let aErrors = this._validateActivities(oModel.getProperty("/activities") || []);
            if (aErrors.length) { MessageBox.error(aErrors.join("\n")); return; }

            let sCurrentId = oModel.getProperty("/createMode") ? null : this._sVersionId;
            let mP = {
                $filter: "tour_ID eq " + this._sTourId + " and IsActiveEntity eq true",
                $select: "ID,valid_from,valid_to"
            };
            let iTop = mP.$top; delete mP.$top;
            let oListBinding = comp.getModel().bindList("/TourVersions", null, null, null, mP);
            oListBinding.requestContexts(0, iTop || 10000).then((aCtx) => {
                let aData = aCtx.map((c) => c.getObject());
                oListBinding.destroy();
                return aData;
            }, (oError) => { oListBinding.destroy(); throw oError; }).then((aVersions) => {
                for (const element of aVersions) {
                    let ev = element;
                    if (sCurrentId && ev.ID === sCurrentId) continue;
                    if ((!sFrom || !ev.valid_to || sFrom <= ev.valid_to) &&
                        (!sTo || !ev.valid_from || sTo >= ev.valid_from)) {
                        MessageBox.error(oBundle.getText("validationVersionOverlap", [ev.valid_from || "\u2013", ev.valid_to || "\u2013"]));
                        return;
                    }
                }
                this._doSave();
            }).catch(() => { this._doSave(); });
        },

        _doSave: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();

            oModel.setProperty("/busy", true);
            let oActionBinding = comp.getModel().bindContext("/saveVersionWithActivities(...)");
            oActionBinding.setParameter("payload", JSON.stringify(this._buildPayload()));
            oActionBinding.execute().then(() => {
                let oCtx = oActionBinding.getBoundContext();
                let oResult = oCtx ? oCtx.getObject() : {};
                oActionBinding.destroy();
                return oResult;
            }, (oError) => { oActionBinding.destroy(); throw oError; }).then((result) => {
                oModel.setProperty("/busy", false);
                MessageToast.show(oBundle.getText("saveVersionSuccess"));
                comp.getModel().refresh();
                comp.getRouter().navTo("TourVersionDisplay", {
                    versionId: (result?.ID) ? result.ID : this._sVersionId
                }, true);
            }).catch((err) => {
                oModel.setProperty("/busy", false);
                MessageBox.error(oBundle.getText("errorGeneric", [err.message]));
            });
        },

        /* ==== Generic ValueHelp — all VH dialogs use this ==== */

        _createColumns: function (mConfig) {
            return (mConfig.columns || []).map((col) => new MColumn({ header: new MText({ text: col.label }) }));
        },

        _createSearchFilters: function (sVal, mConfig) {
            let aFilters = [];
            if (sVal && mConfig.searchFields?.length) {
                aFilters.push(new Filter({
                    filters: mConfig.searchFields.map((f) => new Filter(f, FilterOperator.Contains, sVal)),
                    and: false
                }));
            }
            return aFilters;
        },

        _createCells: function (mConfig) {
            return (mConfig.columns || []).map((col) => new MText({ text: "{vh>" + col.template + "}" }));
        },

        _openValueHelp: function (mConfig) {
            let comp = this.getOwnerComponent();

            let mP = {
                $filter: mConfig.filter || "IsActiveEntity eq true",
                $orderby: mConfig.orderby || "name asc",
                $select: mConfig.select
            };
            let iTop = mP.$top; delete mP.$top;
            let oListBinding = comp.getModel().bindList(mConfig.entityPath, null, null, null, mP);
            oListBinding.requestContexts(0, iTop || 10000).then((aCtx) => {
                let aData = aCtx.map((c) => c.getObject());
                oListBinding.destroy();
                return aData;
            }, (oError) => { oListBinding.destroy(); throw oError; }).then((aItems) => {
                let oVHModel = new JSONModel(aItems);
                let aColumns = this._createColumns(mConfig);

                let oDialog = new TableSelectDialog({
                    title: mConfig.title,
                    multiSelect: !!mConfig.multiSelect,
                    columns: aColumns,
                    confirm: (oEvt) => {
                        let aSelectedItems = oEvt.getParameter("selectedItems") || [];
                        if (!aSelectedItems.length) {
                            let oItem = oEvt.getParameter("selectedItem");
                            if (oItem) aSelectedItems = [oItem];
                        }
                        let aSelected = aSelectedItems.map((item) => item.getBindingContext("vh").getObject());
                        if (mConfig.onOk) mConfig.onOk(aSelected);
                        oDialog.destroy();
                    },
                    cancel: () => { oDialog.destroy(); },
                    search: (oEvt) => {
                        let sVal = oEvt.getParameter("value");
                        let aFilters = this._createSearchFilters(sVal, mConfig);
                        oEvt.getSource().getBinding("items").filter(aFilters);
                    }
                });

                oDialog.setModel(oVHModel, "vh");
                let aCells = this._createCells(mConfig);

                oDialog.bindAggregation("items", {
                    path: "vh>/",
                    template: new ColumnListItem({ cells: aCells })
                });

                oDialog.open();
            });
        },

        /* ---- ValueHelp: Person / Substitute ---- */

        onPersonValueHelp: function () { this._openPersonVH("assigned_person_ID", "person_name"); },
        onSubstituteValueHelp: function () { this._openPersonVH("substitute_person_ID", "substitute_name"); },

        _openPersonVH: function (sIdProp, sNameProp) {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();
            this._openValueHelp({
                entityPath: "/Persons",
                filter: "IsActiveEntity eq true",
                orderby: "last_name asc",
                select: "ID,first_name,last_name,group,email",
                title: oBundle.getText("valueHelpPersonTitle"),
                descriptionKey: "last_name",
                searchFields: ["last_name", "first_name"],
                searchLabel: oBundle.getText("labelLastName"),
                columns: [
                    { label: oBundle.getText("labelFirstName"), template: "first_name" },
                    { label: oBundle.getText("labelLastName"), template: "last_name" },
                    { label: oBundle.getText("labelGroup"), template: "group" },
                    { label: oBundle.getText("labelEmail"), template: "email" }
                ],
                onOk: (aSelected) => {
                    if (aSelected.length) {
                        oModel.setProperty("/ver/" + sIdProp, aSelected[0].ID);
                        oModel.setProperty("/ver/" + sNameProp, fmt.personDisplay(aSelected[0]));
                    }
                }
            });
        },

        /* ---- ValueHelp: Business Partner ---- */

        onBPValueHelp: function (oEvent) {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();
            let iIndex = Number.parseInt(oEvent.getSource().getBindingContext("version").getPath().split("/").pop());
            this._openValueHelp({
                entityPath: "/BusinessPartners",
                select: "ID,name,city,postal_code,address",
                title: oBundle.getText("valueHelpBPTitle"),
                searchFields: ["name", "city"],
                searchLabel: oBundle.getText("labelBusinessPartner"),
                columns: [
                    { label: oBundle.getText("labelBusinessPartner"), template: "name" },
                    { label: oBundle.getText("labelCity"), template: "city" },
                    { label: oBundle.getText("labelPostalCode"), template: "postal_code" },
                    { label: oBundle.getText("labelAddress"), template: "address" }
                ],
                onOk: (aSelected) => {
                    if (aSelected.length) {
                        oModel.setProperty("/activities/" + iIndex + "/business_partner_ID", aSelected[0].ID);
                        oModel.setProperty("/activities/" + iIndex + "/bp_name", aSelected[0].name);
                    }
                }
            });
        },

        /* ---- ValueHelp: Equipment ---- */

        onEquipmentValueHelp: function (oEvent) {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();
            let iIndex = Number.parseInt(oEvent.getSource().getBindingContext("version").getPath().split("/").pop());
            this._openValueHelp({
                entityPath: "/Equipments",
                filter: "IsActiveEntity eq true and status eq 'active'",
                select: "ID,name,description",
                title: oBundle.getText("labelEquipment"),
                multiSelect: true,
                columns: [
                    { label: oBundle.getText("labelName"), template: "name" },
                    { label: oBundle.getText("labelDescription"), template: "description" }
                ],
                onOk: (aSelected) => {
                    let aMapped = aSelected.map((e) => ({ ID: e.ID, name: e.name }));
                    oModel.setProperty("/activities/" + iIndex + "/equipments", aMapped);
                    oModel.setProperty("/activities/" + iIndex + "/equipment_names",
                        aMapped.map((e) => e.name).join(", "));
                }
            });
        },

        /* ---- ValueHelp: Service Product ---- */

        onServiceProductValueHelp: function (oEvent) {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();
            let iIndex = Number.parseInt(oEvent.getSource().getBindingContext("version").getPath().split("/").pop());
            this._openValueHelp({
                entityPath: "/ServiceProducts",
                filter: "IsActiveEntity eq true and status eq 'active'",
                select: "ID,name,description",
                title: oBundle.getText("labelServiceProduct"),
                columns: [
                    { label: oBundle.getText("labelName"), template: "name" },
                    { label: oBundle.getText("labelDescription"), template: "description" }
                ],
                onOk: (aSelected) => {
                    if (aSelected.length) {
                        oModel.setProperty("/activities/" + iIndex + "/service_product_ID", aSelected[0].ID);
                        oModel.setProperty("/activities/" + iIndex + "/service_product_name", aSelected[0].name);
                    } else {
                        oModel.setProperty("/activities/" + iIndex + "/service_product_ID", null);
                        oModel.setProperty("/activities/" + iIndex + "/service_product_name", "");
                    }
                }
            });
        },

        /* ---- ValueHelp: Tag / Skill ---- */

        onTagValueHelp: function (oEvent) {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();
            let iIndex = Number.parseInt(oEvent.getSource().getBindingContext("version").getPath().split("/").pop());
            this._openValueHelp({
                entityPath: "/Tags",
                filter: "IsActiveEntity eq true",
                select: "ID,name,description",
                title: oBundle.getText("labelTag"),
                multiSelect: true,
                columns: [
                    { label: oBundle.getText("labelTag"), template: "name" },
                    { label: oBundle.getText("labelDescription"), template: "description" }
                ],
                searchFields: ["name"],
                searchLabel: oBundle.getText("labelTag"),
                onOk: (aSelected) => {
                    let aMapped = aSelected.map((t) => ({ ID: t.ID, name: t.name }));
                    oModel.setProperty("/activities/" + iIndex + "/tags", aMapped);
                    oModel.setProperty("/activities/" + iIndex + "/tag_names",
                        aMapped.map((t) => t.name).join(", "));
                }
            });
        },

        onBreadcrumbTours: function () {
            this.getOwnerComponent().getRouter().navTo("TourList", {}, true);
        },

        onBreadcrumbTour: function () {
            this.getOwnerComponent().getRouter().navTo("TourDisplay", { tourId: this._sTourId }, true);
        },

        _loadTourName: function () {
            let comp = this.getOwnerComponent();
            let oBinding = comp.getModel().bindContext("/Tours(ID=" + this._sTourId + ",IsActiveEntity=true)", null, {
                $select: "name"
            });
            oBinding.getBoundContext().requestObject().then((oData) => {
                oBinding.destroy();
                return oData;
            }, (oError) => { oBinding.destroy(); throw oError; }).then((t) => {
                comp.getModel("version").setProperty("/bc_tour_name", t.name);
            });
        },

        onCancel: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            if (oModel.getProperty("/createMode")) {
                comp.getRouter().navTo("TourDisplay", { tourId: this._sTourId }, true);
            } else {
                comp.getRouter().navTo("TourVersionDisplay", { versionId: this._sVersionId }, true);
            }
        }
    });
});
