sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "../model/formatter"
], function (Controller, fmt) {
    "use strict";

    return Controller.extend("fsm.tours.controller.TourList", {
        formatter: fmt,

        /** MDC Table rowPress — navigate to tour detail */
        onRowPress: function (oEvent) {
            let oContext = oEvent.getParameter("bindingContext");
            if (oContext) {
                this.getOwnerComponent().getRouter().navTo("TourDisplay", { tourId: oContext.getProperty("ID") });
            }
        },

        onCreateTour: function () {
            this.getOwnerComponent().getRouter().navTo("TourCreate");
        }
    });
});
