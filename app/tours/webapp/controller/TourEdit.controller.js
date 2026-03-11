sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "../model/formatter"
], function (Controller, MessageBox, MessageToast, fmt) {
    "use strict";

    return Controller.extend("fsm.tours.controller.TourEdit", {
        formatter: fmt,

        onInit: function () {
            let oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("TourEdit").attachPatternMatched(this._onRouteMatched, this);
            oRouter.getRoute("TourCreate").attachPatternMatched(this._onCreateMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            let sId = oEvent.getParameter("arguments").tourId;
            this._sTourId = sId;
            let oModel = this.getOwnerComponent().getModel("detail");
            oModel.setProperty("/editMode", true);
            oModel.setProperty("/createMode", false);
            oModel.setProperty("/busy", false);
            this._loadTour();
        },

        _onCreateMatched: function () {
            let oModel = this.getOwnerComponent().getModel("detail");
            oModel.setProperty("/editMode", true);
            oModel.setProperty("/createMode", true);
            oModel.setProperty("/busy", false);
            oModel.setProperty("/changes", []);
            oModel.setProperty("/tour", {
                name: "",
                responsible_person_ID: null,
                responsible_person_name: "",
                region_ID: null,
                region_name: "",
                remarks: "",
                sync_period_days: 90,
                versionCount: 0,
                created_at_fmt: "", modified_at_fmt: ""
            });
        },

        _loadTour: function () {
            let comp = this.getOwnerComponent();
            let oBinding = comp.getModel().bindContext("/Tours(ID=" + this._sTourId + ",IsActiveEntity=true)", null, {
                $expand: "creator,responsible_person,region"
            });
            oBinding.getBoundContext().requestObject().then((oData) => {
                oBinding.destroy();
                return oData;
            }, (oError) => { oBinding.destroy(); throw oError; }).then((t) => {
                comp.getModel("detail").setProperty("/tour", {
                    ID: t.ID, name: t.name,
                    responsible_person_ID: t.responsible_person_ID || null,
                    responsible_person_name: fmt.personDisplay(t.responsible_person),
                    region_ID: t.region_ID || null,
                    region_name: t.region ? t.region.name : "",
                    remarks: t.remarks || "",
                    sync_period_days: t.sync_period_days || 90,
                    created_at_fmt: fmt.timestampFormat(t.created_at),
                    modified_at_fmt: fmt.timestampFormat(t.modified_at),
                    versionCount: t.versions ? t.versions.length : ""
                });
            });
        },

        onSave: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel("detail");
            let t = oModel.getProperty("/tour");
            let oBundle = comp.getModel("i18n").getResourceBundle();

            if (!t.name?.trim()) { MessageBox.error(oBundle.getText("validationNameRequired")); return; }

            oModel.setProperty("/busy", true);
            let oPayload = {
                name: t.name,
                responsible_person_ID: t.responsible_person_ID || null,
                region_ID: t.region_ID || null,
                sync_period_days: Number.parseInt(t.sync_period_days) || 90,
                remarks: t.remarks || null
            };
            let pSave;
            if (oModel.getProperty("/createMode")) {
                // Draft-enabled: create empty draft, patch data, then activate
                let oODataModel = comp.getModel();
                let oListBinding = oODataModel.bindList("/Tours");
                let oContext = oListBinding.create({});
                pSave = oContext.created()
                    .then(() => {
                        let aPatches = Object.keys(oPayload).map((sKey) => oContext.setProperty(sKey, oPayload[sKey]));
                        return Promise.all(aPatches);
                    })
                    .then(() => {
                        let oActionBinding = oODataModel.bindContext(
                            "FieldServiceManagementService.draftActivate(...)", oContext
                        );
                        return oActionBinding.execute().then(() => {
                            let oResult = oActionBinding.getBoundContext().getObject();
                            oActionBinding.destroy();
                            oListBinding.destroy();
                            return oResult;
                        });
                    })
                    .catch((oError) => {
                        oListBinding.destroy();
                        throw oError;
                    });
            } else {
                let oPatchBinding = comp.getModel().bindContext("/Tours(ID=" + this._sTourId + ",IsActiveEntity=true)");
                let oPatchContext = oPatchBinding.getBoundContext();
                let aPatchPromises = Object.keys(oPayload).map((sKey) => oPatchContext.setProperty(sKey, oPayload[sKey]));
                pSave = Promise.all(aPatchPromises).then(() => {
                    let oResult = oPatchContext.getObject();
                    oPatchBinding.destroy();
                    return oResult;
                }, (oError) => { oPatchBinding.destroy(); throw oError; });
            }

            pSave.then((result) => {
                oModel.setProperty("/busy", false);
                MessageToast.show(oBundle.getText("saveSuccess"));
                comp.getModel().refresh();
                comp.getRouter().navTo("TourDisplay", { tourId: (result?.ID) || this._sTourId }, true);
            }).catch((err) => {
                oModel.setProperty("/busy", false);
                MessageBox.error(oBundle.getText("errorGeneric", [err.message]));
            });
        },

        onBreadcrumbTours: function () {
            this.getOwnerComponent().getRouter().navTo("TourList", {}, true);
        },

        onCancel: function () {
            let oModel = this.getOwnerComponent().getModel("detail");
            if (oModel.getProperty("/createMode")) {
                this.getOwnerComponent().getRouter().navTo("TourList", {}, true);
            } else {
                this.getOwnerComponent().getRouter().navTo("TourDisplay", { tourId: this._sTourId }, true);
            }
        }
    });
});
