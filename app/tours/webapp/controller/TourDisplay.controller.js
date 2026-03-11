sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/m/BusyDialog",
    "sap/m/Dialog",
    "sap/m/Button",
    "sap/m/List",
    "sap/m/StandardListItem",
    "sap/ui/unified/CalendarAppointment",
    "sap/ui/unified/CalendarLegendItem",
    "../model/formatter"
], function (Controller, MessageBox, MessageToast, // NOSONAR
    BusyDialog, Dialog, Button, List, StandardListItem,
    CalendarAppointment, CalendarLegendItem, fmt) {
    "use strict";

    return Controller.extend("fsm.tours.controller.TourDisplay", {
        formatter: fmt,

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("TourDisplay")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            this._sTourId = oEvent.getParameter("arguments").tourId;
            let oModel = this.getOwnerComponent().getModel("detail");
            oModel.setProperty("/editMode", false);
            oModel.setProperty("/createMode", false);
            oModel.setProperty("/busy", false);
            this._loadTour();
            this._loadVersions();
            this._loadSyncLogs();
        },

        _loadTour: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel();
            let oBinding = oModel.bindContext("/Tours(ID=" + this._sTourId + ",IsActiveEntity=true)", null, {
                $expand: "creator,modified_by,responsible_person,region"
            });
            oBinding.getBoundContext().requestObject().then((oData) => {
                oBinding.destroy();
                return oData;
            }, (oError) => { oBinding.destroy(); throw oError; }).then((t) => {
                comp.getModel("detail").setProperty("/tour", {
                    ID: t.ID, name: t.name,
                    responsible_person_name: fmt.personDisplay(t.responsible_person),
                    region_name: t.region ? t.region.name : "",
                    remarks: t.remarks || "",
                    sync_period_days: t.sync_period_days || 90,
                    sync_period_text: t.sync_period_text || "",
                    last_sync_status: t.last_sync_status || "",
                    last_sync_status_text: t.last_sync_status_text || "",
                    last_sync_state: fmt.syncStatusState(t.last_sync_status),
                    last_sync_at: t.last_sync_at || "",
                    last_sync_at_fmt: t.last_sync_at ? fmt.timestampFormat(t.last_sync_at) : "",
                    created_at_fmt: fmt.timestampFormat(t.created_at),
                    modified_at_fmt: fmt.timestampFormat(t.modified_at),
                    modified_by_name: fmt.personDisplay(t.modified_by)
                });
                this._loadCalendarPreview();
            });
            this._loadChanges();
        },

        _loadChanges: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel();
            let sTourId = this._sTourId;

            // All changes (tour + versions + activities) are stored with the
            // root Tour ID as entityKey by @cap-js/change-tracking.
            let mP = { $filter: "entityKey eq '" + sTourId + "'", $orderby: "createdAt desc" };
            let iTop = mP.$top; delete mP.$top;
            let oListBinding = oModel.bindList("/ChangeView", null, null, null, mP);
            oListBinding.requestContexts(0, iTop || 10000).then((aCtx) => {
                let aData = aCtx.map((c) => c.getObject());
                oListBinding.destroy();
                return aData;
            }, (oError) => { oListBinding.destroy(); throw oError; }).then((aRaw) => {
                let aChanges = aRaw.map((c) => {
                    c.createdAt_fmt = fmt.timestampFormat(c.createdAt);
                    return c;
                });
                comp.getModel("detail").setProperty("/changes", aChanges);
            }).catch(() => {
                comp.getModel("detail").setProperty("/changes", []);
            });
        },

        _loadCalendarPreview: function () {
            let oCalendar = this.byId("tourCalendar");
            if (!oCalendar) return;

            // Monthly view as default
            let oMonthView = oCalendar.getViewByKey("month");
            if (oMonthView) oCalendar.setSelectedView(oMonthView);

            // Bind events programmatically (association getter returns ID, not object)
            if (!this._bCalendarEventsAttached) {
                oCalendar.attachStartDateChange(this._fetchCalendarRange, this);
                oCalendar.attachViewChange(this._fetchCalendarRange, this);
                this._bCalendarEventsAttached = true;
            }

            // Load initial data
            this._fetchCalendarRange();
        },

        _getVisibleRange: function () {
            let oCalendar = this.byId("tourCalendar");
            let dStart = oCalendar.getStartDate() || new Date();

            // getSelectedView() is an association getter and returns an ID (String)
            let sViewId = oCalendar.getSelectedView();
            let oView = sViewId ? sap.ui.getCore().byId(sViewId) : null;
            let sViewKey = oView ? oView.getKey() : "month";

            let dFrom, dTo;
            if (sViewKey === "month") {
                // Full month + buffer for displayed weeks
                dFrom = new Date(dStart.getFullYear(), dStart.getMonth(), 1);
                dFrom.setDate(dFrom.getDate() - 7); // Previous week
                dTo = new Date(dStart.getFullYear(), dStart.getMonth() + 1, 0);
                dTo.setDate(dTo.getDate() + 7); // Next week
            } else {
                // Week view
                dFrom = new Date(dStart);
                let dow = dFrom.getDay();
                let off = dow === 0 ? -6 : 1 - dow;
                dFrom.setDate(dFrom.getDate() + off);
                dTo = new Date(dFrom);
                dTo.setDate(dTo.getDate() + 6);
            }

            let toISO = (d) => { // NOSONAR
                return d.getFullYear() + "-" +
                    ("0" + (d.getMonth() + 1)).slice(-2) + "-" +
                    ("0" + d.getDate()).slice(-2);
            };
            return { from: toISO(dFrom), to: toISO(dTo) };
        },

        _fetchCalendarRange: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel();
            let oCalendar = this.byId("tourCalendar");
            let oLegend = this.byId("calendarLegend");
            if (!oCalendar || !this._sTourId) { return; }

            let oRange = this._getVisibleRange();

            oCalendar.removeAllAppointments();

            let oActionBinding = oModel.bindContext("/getCalendarEntries(...)");
            oActionBinding.setParameter("tourID", this._sTourId);
            oActionBinding.setParameter("rangeFrom", oRange.from);
            oActionBinding.setParameter("rangeTo", oRange.to);
            oActionBinding.execute().then(() => {
                let oCtx = oActionBinding.getBoundContext();
                let oResult = oCtx ? oCtx.getObject() : {};
                oActionBinding.destroy();
                return oResult;
            }, (oError) => { oActionBinding.destroy(); throw oError; })
                .then((result) => {
                    if (!result) { return; }

                    // Only set legend the first time
                    if (oLegend && result.legend && oLegend.getAppointmentItems().length === 0) {
                        oLegend.removeAllAppointmentItems();
                        oCalendar.setLegend(oLegend);
                        result.legend.forEach((l) => {
                            oLegend.addAppointmentItem(new CalendarLegendItem({
                                text: l.name,
                                type: l.type
                            }));
                        });
                    }

                    // Appointments
                    if (result.appointments) {
                        result.appointments.forEach((a) => {
                            oCalendar.addAppointment(new CalendarAppointment({
                                startDate: new Date(a.startDate),
                                endDate: new Date(a.endDate),
                                title: a.title,
                                text: a.text,
                                description: a.description,
                                type: a.type
                            }));
                        });
                    }
                });
        },

        /* ---- Version table setup ---- */

        _loadVersions: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel();
            let sToday = new Date().toISOString().split("T")[0];
            let oCheckBox = this.byId("showExpiredVersions");
            let bShowExpired = oCheckBox?.getSelected();
            let sFilter = "IsActiveEntity eq true and tour_ID eq " + this._sTourId;
            if (!bShowExpired) {
                sFilter += " and (valid_to ge " + sToday + " or valid_to eq null)";
            }
            let mP = { $filter: sFilter, $expand: "assigned_person", $orderby: "valid_from desc" };
            let iTop = mP.$top; delete mP.$top;
            let oListBinding = oModel.bindList("/TourVersions", null, null, null, mP);
            oListBinding.requestContexts(0, iTop || 10000).then((aCtx) => {
                let aData = aCtx.map((c) => c.getObject());
                oListBinding.destroy();
                return aData;
            }, (oError) => { oListBinding.destroy(); throw oError; }).then((aRaw) => {
                let aVersions = aRaw.map((v) => {
                    return {
                        ID: v.ID,
                        person_name: fmt.personDisplay(v.assigned_person),
                        recurrence_text: fmt.recurrenceText(v.recurrence_week_interval),
                        valid_from_fmt: fmt.dateFormat(v.valid_from),
                        valid_to_fmt: fmt.dateFormat(v.valid_to),
                        remarks: v.remarks || ""
                    };
                });
                comp.getModel("detail").setProperty("/versions", aVersions);
            });
        },

        onShowExpiredToggle: function () {
            this._loadVersions();
        },

        onVersionItemPress: function (oEvent) {
            let oItem = oEvent.getParameter("listItem");
            let oCtx = oItem.getBindingContext("detail");
            let versionId = oCtx.getProperty("ID");
            this.getOwnerComponent().getRouter().navTo("TourVersionDisplay", { versionId: versionId }, true);
        },

        /* ---- Sync Log table setup ---- */

        _loadSyncLogs: function () {
            let comp = this.getOwnerComponent();
            let oModel = comp.getModel();
            let mP = { $filter: "tour_ID eq " + this._sTourId, $orderby: "created_at desc" };
            let iTop = mP.$top; delete mP.$top;
            let oListBinding = oModel.bindList("/SyncLogs", null, null, null, mP);
            oListBinding.requestContexts(0, iTop || 10000).then((aCtx) => {
                let aData = aCtx.map((c) => c.getObject());
                oListBinding.destroy();
                return aData;
            }, (oError) => { oListBinding.destroy(); throw oError; }).then((aRaw) => {
                let aLogs = aRaw.map((l) => {
                    return {
                        status: l.status || "",
                        message: l.message || "",
                        started_at_fmt: fmt.timestampFormat(l.started_at),
                        finished_at_fmt: fmt.timestampFormat(l.finished_at)
                    };
                });
                comp.getModel("detail").setProperty("/syncLogs", aLogs);
            }).catch(() => {
                comp.getModel("detail").setProperty("/syncLogs", []);
            });
        },

        /* ---- Actions ---- */

        onCopyTour: function () {
            let comp = this.getOwnerComponent();
            let oBundle = comp.getModel("i18n").getResourceBundle();

            MessageBox.confirm(oBundle.getText("copyTourConfirmMsg"), {
                title: oBundle.getText("copyTourDialogTitle"),
                actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                onClose: (sAction) => {
                    if (sAction !== MessageBox.Action.YES) return;
                    let oActionBinding = comp.getModel().bindContext("/copyTour(...)");
                    oActionBinding.setParameter("sourceTourID", this._sTourId);
                    oActionBinding.execute().then(() => {
                        let oCtx = oActionBinding.getBoundContext();
                        let oResult = oCtx ? oCtx.getObject() : {};
                        oActionBinding.destroy();
                        return oResult;
                    }, (oError) => { oActionBinding.destroy(); throw oError; }).then((result) => {
                        MessageToast.show(oBundle.getText("copyTourSuccess"));
                        comp.getModel().refresh();
                        if (result?.ID) {
                            comp.getRouter().navTo("TourDisplay", { tourId: result.ID }, true);
                        }
                    }).catch((err) => {
                        MessageBox.error(oBundle.getText("errorGeneric", [err.message]));
                    });
                }
            });
        },

        onEdit: function () {
            this.getOwnerComponent().getRouter().navTo("TourEdit", { tourId: this._sTourId }, true);
        },

        onCreateVersion: function () {
            this.getOwnerComponent().getRouter().navTo("TourVersionCreate", { tourId: this._sTourId }, true);
        },

        onDelete: function () {
            let comp = this.getOwnerComponent();
            let oBundle = comp.getModel("i18n").getResourceBundle();

            MessageBox.confirm(oBundle.getText("confirmDelete"), {
                title: oBundle.getText("confirmDeleteTitle"),
                actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                onClose: (a) => {
                    if (a === MessageBox.Action.YES) {
                        let sUrl = comp.getModel().getServiceUrl() + "Tours(ID=" + this._sTourId + ",IsActiveEntity=true)";
                        fetch(sUrl, { method: "DELETE" }).then((resp) => {
                            if (!resp.ok) throw new Error("HTTP " + resp.status);
                        })
                            .then(() => {
                                MessageToast.show(oBundle.getText("deleteSuccess"));
                                comp.getModel().refresh();
                                this.onBreadcrumbTours();
                            })
                            .catch((err) => {
                                MessageBox.error(oBundle.getText("errorGeneric", [err.message]));
                            });
                    }
                }
            });
        },

        onSync: function () {
            let oBundle = this.getOwnerComponent().getModel("i18n").getResourceBundle();

            let oPeriodList = new List({ mode: "SingleSelectMaster" });
            oPeriodList.addItem(new StandardListItem({ title: oBundle.getText("syncPeriod3Months"), info: "90", type: "Active" }));
            oPeriodList.addItem(new StandardListItem({ title: oBundle.getText("syncPeriod6Months"), info: "180", type: "Active" }));
            oPeriodList.addItem(new StandardListItem({ title: oBundle.getText("syncPeriod12Months"), info: "360", type: "Active" }));

            let oDialog = new Dialog({
                title: oBundle.getText("syncDialogTitle"),
                content: oPeriodList,
                beginButton: new Button({
                    text: oBundle.getText("syncButton"),
                    type: "Emphasized",
                    press: () => {
                        let oSelected = oPeriodList.getSelectedItem();
                        if (!oSelected) {
                            MessageBox.error(oBundle.getText("syncSelectPeriod"));
                            return;
                        }
                        let iDays = Number.parseInt(oSelected.getInfo(), 10);
                        oDialog.close();
                        this._executeSyncWithBusy(iDays);
                    }
                }),
                endButton: new Button({
                    text: oBundle.getText("cancelEdit"),
                    press: () => { oDialog.close(); }
                }),
                afterClose: () => { oDialog.destroy(); }
            });
            oDialog.open();
        },

        _executeSyncWithBusy: function (iDays) {
            let comp = this.getOwnerComponent();
            let oBundle = comp.getModel("i18n").getResourceBundle();
            let oBusyDialog = new BusyDialog({
                title: oBundle.getText("syncBusyTitle"),
                text: oBundle.getText("syncBusyText")
            });
            oBusyDialog.open();

            let oActionBinding = comp.getModel().bindContext("/syncTours(...)");
            oActionBinding.setParameter("tourID", this._sTourId);
            oActionBinding.setParameter("periodDays", iDays);
            oActionBinding.execute().then(() => {
                let oCtx = oActionBinding.getBoundContext();
                let oResult = oCtx ? oCtx.getObject() : {};
                oActionBinding.destroy();
                return oResult;
            }, (oError) => { oActionBinding.destroy(); throw oError; })
                .then(() => {
                    // Show BusyDialog for at least 3 seconds
                    setTimeout(() => {
                        oBusyDialog.close();
                        oBusyDialog.destroy();
                        MessageToast.show(oBundle.getText("syncSuccess"));
                        comp.getModel().refresh();
                        this._loadTour();
                        this._loadVersions();
                        this._loadSyncLogs();
                    }, 3000);
                })
                .catch((err) => {
                    oBusyDialog.close();
                    oBusyDialog.destroy();
                    MessageBox.error(oBundle.getText("errorGeneric", [err.message]));
                });
        },

        onBreadcrumbTours: function () {
            this.getOwnerComponent().getRouter().navTo("TourList", {}, true);
        }
    });
});
