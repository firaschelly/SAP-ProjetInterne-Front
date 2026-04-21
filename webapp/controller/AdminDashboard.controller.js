sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("managepr.managepr.controller.AdminDashboard", {

        onInit: function () {
            // 1. Attach native browser click events to make the VBox cards clickable
            this.byId("cardPR").attachBrowserEvent("click", this.onGoToPRList.bind(this));
            this.byId("cardPO").attachBrowserEvent("click", this.onGoToPOList.bind(this));
            this.byId("cardStats").attachBrowserEvent("click", this.onGoToStatistics.bind(this));

            // 2. Add a custom style class so we can change the mouse cursor in CSS
            this.byId("cardPR").addStyleClass("clickableDashboardCard");
            this.byId("cardPO").addStyleClass("clickableDashboardCard");
            this.byId("cardStats").addStyleClass("clickableDashboardCard");
        },

        // Navigation Methods
        onGoToPRList: function () {
            this.getOwnerComponent().getRouter().navTo("RoutePurchaseRequisitionList");
        },

        onGoToPOList: function () {
            this.getOwnerComponent().getRouter().navTo("RoutePurchaseOrderList");
        },

        onGoToStatistics: function () {
            MessageToast.show("Statistics module coming soon!");
            // this.getOwnerComponent().getRouter().navTo("RouteStatistics");
        },

        onNavBack: function () {
            this.getOwnerComponent().getRouter().navTo("RouteHome");
        },

        onLogout: function () {
            const oSession = this.getOwnerComponent().getModel("session");
            if (oSession) {
                oSession.setProperty("/user", null);
            }
            MessageToast.show("Disconnected");
            this.getOwnerComponent().getRouter().navTo("RouteAuth", {}, true);
        }

    });
});