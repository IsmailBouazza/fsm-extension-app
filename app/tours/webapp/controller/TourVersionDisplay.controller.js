sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/m/Dialog",
    "sap/m/Button",
    "sap/m/Label",
    "sap/m/DatePicker",
    "sap/ui/layout/form/SimpleForm",
    "../model/formatter"
], function (Controller, MessageBox, MessageToast, // NOSONAR
    Dialog, MButton, Label, DatePicker, SimpleForm, fmt) {
    "use strict";

    return Controller.extend("fsm.tours.controller.TourVersionDisplay", {
        formatter: fmt,

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("TourVersionDisplay")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            this._sVersionId = oEvent.getParameter("arguments").versionId;
            let oModel = this.getOwnerComponent().getModel("version");
            oModel.setProperty("/editMode", false);
            oModel.setProperty("/createMode", false);
            oModel.setProperty("/busy", false);
            this._loadVersion();
            this._loadActivities();
        },

        _isVersionActive: function (sFrom, sTo) {
            let sToday = new Date().toISOString().split("T")[0];
            return (!sFrom || sFrom <= sToday) && (!sTo || sTo >= sToday);
        },

        _isVersionFuture: function (sFrom) {
            return sFrom ? sFrom > new Date().toISOString().split("T")[0] : false;
        },

        _isVersionPast: function (sTo) {
            return sTo ? sTo < new Date().toISOString().split("T")[0] : false;
        },

        _loadVersion: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel();
            let oBinding = oModel.bindContext("/TourVersions(ID=" + this._sVersionId + ",IsActiveEntity=true)", null, {
                $expand: "assigned_person,substitute_person,activities,modified_by"
            });
            oBinding.getBoundContext().requestObject().then((oData) => {
                oBinding.destroy();
                return oData;
            }, (oError) => { oBinding.destroy(); throw oError; }).then((v) => {
                this._sTourId = v.tour_ID;
                this._loadTourName();
                comp.getModel("version").setProperty("/ver", {
                    ID: v.ID, tour_ID: v.tour_ID,
                    assigned_person_ID: v.assigned_person_ID,
                    substitute_person_ID: v.substitute_person_ID,
                    person_name: fmt.personDisplay(v.assigned_person),
                    substitute_name: fmt.personDisplay(v.substitute_person),
                    valid_from: v.valid_from, valid_from_fmt: fmt.dateFormat(v.valid_from),
                    valid_to: v.valid_to, valid_to_fmt: fmt.dateFormat(v.valid_to),
                    recurrence_week_interval: v.recurrence_week_interval || 1,
                    recurrence_text: fmt.recurrenceText(v.recurrence_week_interval),
                    remarks: v.remarks || "",
                    created_at_fmt: fmt.timestampFormat(v.created_at),
                    modified_at_fmt: fmt.timestampFormat(v.modified_at),
                    modified_by_name: fmt.personDisplay(v.modified_by),
                    activityCount: v.activities ? v.activities.length : 0,
                    isActive: this._isVersionActive(v.valid_from, v.valid_to),
                    isFuture: this._isVersionFuture(v.valid_from),
                    isPast: this._isVersionPast(v.valid_to)
                });
            });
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

        /* ---- Activity table setup ---- */

        _loadActivities: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel();
            let mP = {
                $filter: "IsActiveEntity eq true and tour_version_ID eq " + this._sVersionId,
                $expand: "business_partner",
                $orderby: "day_of_week asc,start_time asc"
            };
            let iTop = mP.$top; delete mP.$top;
            let oListBinding = oModel.bindList("/ActivityTemplates", null, null, null, mP);
            oListBinding.requestContexts(0, iTop || 10000).then((aCtx) => {
                let aData = aCtx.map((c) => c.getObject());
                oListBinding.destroy();
                return aData;
            }, (oError) => { oListBinding.destroy(); throw oError; }).then((aRaw) => {
                let aActivities = aRaw.map((a) => {
                    return {
                        ID: a.ID,
                        name: a.name || "",
                        bp_name: a.business_partner ? a.business_partner.name : "",
                        day_of_week_text: fmt.dayOfWeekText(a.day_of_week),
                        start_time_fmt: a.start_time ? a.start_time.substring(0, 5) : "",
                        end_time_fmt: a.end_time ? a.end_time.substring(0, 5) : ""
                    };
                });
                comp.getModel("version").setProperty("/activities", aActivities);
            });
        },

        onActivityItemPress: function (oEvent) {
            let oItem = oEvent.getParameter("listItem");
            let oCtx = oItem.getBindingContext("version");
            this.getOwnerComponent().getRouter().navTo("ActivityDisplay", {
                activityId: oCtx.getProperty("ID")
            }, true);
        },

        /* ---- Actions ---- */

        onEdit: function () {
            this.getOwnerComponent().getRouter().navTo("TourVersionEdit", { versionId: this._sVersionId }, true);
        },

        onDelete: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("version");
            let oBundle = comp.getModel("i18n").getResourceBundle();

            // Only future versions may be deleted
            if (!oModel.getProperty("/ver/isFuture")) {
                MessageBox.error(oBundle.getText("errorDeleteNotFuture"));
                return;
            }

            MessageBox.confirm(oBundle.getText("confirmDeleteVersion"), {
                title: oBundle.getText("confirmDeleteTitle"),
                actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                onClose: (a) => {
                    if (a === MessageBox.Action.YES) {
                        let sUrl = comp.getModel().getServiceUrl() + "TourVersions(ID=" + this._sVersionId + ",IsActiveEntity=true)";
                        fetch(sUrl, { method: "DELETE" }).then((resp) => {
                            if (!resp.ok) throw new Error("HTTP " + resp.status);
                        })
                            .then(() => {
                                MessageToast.show(oBundle.getText("deleteVersionSuccess"));
                                comp.getModel().refresh();
                                this.onBreadcrumbTour();
                            })
                            .catch((err) => {
                                MessageBox.error(oBundle.getText("errorGeneric", [err.message]));
                            });
                    }
                }
            });
        },

        onEndVersion: function () {
            let comp = this.getOwnerComponent();
            let oBundle = comp.getModel("i18n").getResourceBundle();
            let oDatePicker = new DatePicker({
                displayFormat: "dd.MM.yyyy",
                valueFormat: "yyyy-MM-dd",
                width: "100%"
            });

            let oDialog = new Dialog({
                title: oBundle.getText("endVersionDialogTitle"),
                content: new SimpleForm({
                    editable: true, layout: "ResponsiveGridLayout",
                    content: [
                        new Label({ text: oBundle.getText("labelValidTo") }), oDatePicker
                    ]
                }),
                beginButton: new MButton({
                    text: oBundle.getText("endVersionConfirm"), type: "Emphasized",
                    press: () => {
                        let sValidTo = oDatePicker.getValue();
                        if (!sValidTo) {
                            MessageBox.error(oBundle.getText("validationValidToRequired"));
                            return;
                        }
                        let sToday = new Date().toISOString().split("T")[0];
                        if (sValidTo < sToday) {
                            MessageBox.error(oBundle.getText("validationValidToInPast"));
                            return;
                        }
                        oDialog.close();
                        let oActionBinding = comp.getModel().bindContext("/TourVersions(ID=" + this._sVersionId + ",IsActiveEntity=true)/FieldServiceManagementService.endVersion(...)");
                        oActionBinding.setParameter("validTo", sValidTo);
                        oActionBinding.execute().then(() => {
                            let oCtx = oActionBinding.getBoundContext();
                            let oResult = oCtx ? oCtx.getObject() : {};
                            oActionBinding.destroy();
                            return oResult;
                        }, (oError) => { oActionBinding.destroy(); throw oError; }).then(() => {
                            MessageToast.show(oBundle.getText("endVersionSuccess"));
                            comp.getModel().refresh();
                            this._loadVersion();
                        }).catch((err) => {
                            MessageBox.error(oBundle.getText("errorGeneric", [err.message]));
                        });
                    }
                }),
                endButton: new MButton({
                    text: oBundle.getText("cancelEdit"),
                    press: () => { oDialog.close(); }
                }),
                afterClose: () => { oDialog.destroy(); }
            });
            oDialog.open();
        },

        onCopy: function () {
            let comp = this.getOwnerComponent();
            let oBundle = comp.getModel("i18n").getResourceBundle();
            let oTo = new DatePicker({ displayFormat: "dd.MM.yyyy", valueFormat: "yyyy-MM-dd", width: "100%" });

            let oDialog = new Dialog({
                title: oBundle.getText("copyVersionDialogTitle"),
                content: new SimpleForm({
                    editable: true, layout: "ResponsiveGridLayout",
                    content: [
                        new Label({ text: oBundle.getText("copyVersionValidFrom") }), oTo
                    ]
                }),
                beginButton: new MButton({
                    text: oBundle.getText("copyButton"), type: "Emphasized",
                    press: () => {
                        let oActionBinding = comp.getModel().bindContext("/TourVersions(ID=" + this._sVersionId + ",IsActiveEntity=true)/FieldServiceManagementService.copyVersion(...)");
                        if (oTo.getValue()) oActionBinding.setParameter("validFrom", oTo.getValue());
                        oActionBinding.execute().then(() => {
                            let oCtx = oActionBinding.getBoundContext();
                            let oResult = oCtx ? oCtx.getObject() : {};
                            oActionBinding.destroy();
                            return oResult;
                        }, (oError) => { oActionBinding.destroy(); throw oError; }).then((result) => {
                            MessageToast.show(oBundle.getText("copyVersionCopied"));
                            comp.getModel().refresh();
                            if (result?.ID) {
                                comp.getRouter().navTo("TourVersionDisplay", { versionId: result.ID }, true);
                            }
                        }).catch((err) => {
                            MessageBox.error(oBundle.getText("errorGeneric", [err.message]));
                        });
                        oDialog.close();
                    }
                }),
                endButton: new MButton({ text: oBundle.getText("cancelEdit"), press: () => { oDialog.close(); } }),
                afterClose: () => { oDialog.destroy(); }
            });
            oDialog.open();
        },

        onBreadcrumbTours: function () {
            this.getOwnerComponent().getRouter().navTo("TourList", {}, true);
        },

        onBreadcrumbTour: function () {
            this.getOwnerComponent().getRouter().navTo("TourDisplay", { tourId: this._sTourId }, true);
        }
    });
});
