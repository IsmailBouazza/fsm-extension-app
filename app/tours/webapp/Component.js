sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, JSONModel) {
    "use strict";

    return UIComponent.extend("fsm.tours.Component", {
        metadata: { manifest: "json" },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);
            this.setModel(new JSONModel({ editMode: false, createMode: false }), "detail");
            this.setModel(new JSONModel({ editMode: false, createMode: false }), "version");
            this.setModel(new JSONModel({ editMode: false, createMode: false }), "activity");
            this.getRouter().initialize();
        }
    });
});
