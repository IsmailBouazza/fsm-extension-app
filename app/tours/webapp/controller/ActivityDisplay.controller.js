sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "../model/formatter"
], function (Controller, MessageBox, MessageToast, fmt) {
    "use strict";

    return Controller.extend("fsm.tours.controller.ActivityDisplay", {
        formatter: fmt,

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("ActivityDisplay")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            let args = oEvent.getParameter("arguments");
            this._sActivityId = args.activityId;
            let oModel = this.getOwnerComponent().getModel("activity");
            oModel.setProperty("/editMode", false);
            oModel.setProperty("/createMode", false);
            oModel.setProperty("/busy", false);
            this._loadActivity();
        },

        _loadActivity: function () {
            let comp = this.getOwnerComponent();
            let oBinding = comp.getModel().bindContext("/ActivityTemplates(ID=" + this._sActivityId + ",IsActiveEntity=true)", null, {
                $expand: "business_partner,service_product,equipments($expand=equipment),tags($expand=tag),modified_by"
            });
            oBinding.getBoundContext().requestObject().then((oData) => {
                oBinding.destroy();
                return oData;
            }, (oError) => { oBinding.destroy(); throw oError; }).then((a) => {
                this._sVersionId = a.tour_version_ID;
                this._loadBreadcrumbData();
                comp.getModel("activity").setProperty("/act", {
                    ID: a.ID,
                    tour_version_ID: a.tour_version_ID,
                    name: a.name || "",
                    description: a.description || "",
                    activity_code: a.activity_code || "",
                    tags_text: (a.tags || []).map((t) => t.tag ? t.tag.name : "").filter(Boolean).join(", "),
                    business_partner_ID: a.business_partner_ID,
                    bp_name: a.business_partner ? a.business_partner.name : "",
                    service_product_name: a.service_product ? a.service_product.name : "",
                    equipments_text: (a.equipments || []).map((eq) => eq.equipment ? eq.equipment.name : "").filter(Boolean).join(", "),
                    day_of_week: a.day_of_week,
                    day_of_week_text: fmt.dayOfWeekText(a.day_of_week),
                    start_time: a.start_time || "",
                    start_time_fmt: fmt.timeFormat(a.start_time),
                    end_time: a.end_time || "",
                    end_time_fmt: fmt.timeFormat(a.end_time),
                    created_at_fmt: fmt.timestampFormat(a.created_at),
                    modified_at_fmt: fmt.timestampFormat(a.modified_at),
                    modified_by_name: fmt.personDisplay(a.modified_by)
                });
            });
        },

        _loadBreadcrumbData: function () {
            let comp = this.getOwnerComponent();
            let oBinding = comp.getModel().bindContext("/TourVersions(ID=" + this._sVersionId + ",IsActiveEntity=true)", null, {
                $select: "tour_ID,valid_from,valid_to"
            });
            oBinding.getBoundContext().requestObject().then((oData) => {
                oBinding.destroy();
                return oData;
            }, (oError) => { oBinding.destroy(); throw oError; }).then((v) => {
                this._sTourId = v.tour_ID;
                let sFrom = fmt.dateFormat(v.valid_from);
                let sTo = fmt.dateFormat(v.valid_to);
                comp.getModel("activity").setProperty("/bc_version_name", sFrom + " \u2013 " + sTo);
                let oBinding2 = comp.getModel().bindContext("/Tours(ID=" + v.tour_ID + ",IsActiveEntity=true)", null, {
                    $select: "name"
                });
                oBinding2.getBoundContext().requestObject().then((oData) => {
                    oBinding2.destroy();
                    return oData;
                }, (oError) => { oBinding2.destroy(); throw oError; }).then((t) => {
                    comp.getModel("activity").setProperty("/bc_tour_name", t.name);
                });
            });
        },

        onBreadcrumbTours: function () {
            this.getOwnerComponent().getRouter().navTo("TourList", {}, true);
        },

        onBreadcrumbTour: function () {
            this.getOwnerComponent().getRouter().navTo("TourDisplay", { tourId: this._sTourId }, true);
        },

        onBreadcrumbVersion: function () {
            this.getOwnerComponent().getRouter().navTo("TourVersionDisplay", {
                versionId: this._sVersionId
            }, true);
        }
    });
});
