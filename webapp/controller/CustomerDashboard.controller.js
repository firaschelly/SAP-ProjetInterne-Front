sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("managepr.managepr.controller.CustomerDashboard", {

        onInit: function () {
            // Fetch the controls
            const oCardPR = this.byId("cardPRc");
            const oCardPO = this.byId("cardPOc");

            // 1 & 2. Safely attach events and classes ONLY if the card exists in the XML
            if (oCardPR) {
                oCardPR.attachBrowserEvent("click", this.onGoToPRList.bind(this));
                oCardPR.addStyleClass("clickableDashboardCard");
            }

            if (oCardPO) {
                oCardPO.attachBrowserEvent("click", this.onGoToPOList.bind(this));
                oCardPO.addStyleClass("clickableDashboardCard");
            }
        },

        // Navigation Methods
        onGoToPRList: function () {
            this.getOwnerComponent().getRouter().navTo("RoutePurchaseRequisitionListC");
        },

        onGoToPOList: function () {
            this.getOwnerComponent().getRouter().navTo("RoutePurchaseOrderList");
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