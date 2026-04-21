sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageToast",
  "sap/m/MessageBox"
], function (Controller, JSONModel, MessageToast, MessageBox) {
  "use strict";

  return Controller.extend("managepr.managepr.controller.PurchaseRequisition", {

    onInit: function () {
      const oData = {
        PurchaseRequisitionType: "NB",
        PurReqnDescription: "Internal Request",
        Items: [{
          Material: "AC-001",
          PurchaseRequisitionItemText: "Assise de Chaise",
          Plant: "1210",
          BaseUnit: "PC",
          RequestedQuantity: "1",
          Supplier: "1000070",
          PurReqnItemCurrency: "EUR",
          PurchaseRequisitionPrice: "10.00",
          RequisitionerName: "User"
        }]
      };

      this.getView().setModel(new JSONModel(oData), "purchaseModel");
    },

    onAddItem: function () {
      const oModel = this.getView().getModel("purchaseModel");
      const aItems = oModel.getProperty("/Items") || [];

      aItems.push({
        Material: "",
        PurchaseRequisitionItemText: "",
        Plant: "1210",
        BaseUnit: "PC",
        RequestedQuantity: "1",
        Supplier: "",
        PurReqnItemCurrency: "EUR",
        PurchaseRequisitionPrice: "0.00",
        RequisitionerName: ""
      });

      oModel.setProperty("/Items", aItems);
    },

    onDeleteItem: function (oEvent) {
      const oCtx = oEvent.getSource().getBindingContext("purchaseModel");
      const iIndex = parseInt(oCtx.getPath().split("/").pop(), 10);
      const oModel = this.getView().getModel("purchaseModel");
      const aItems = oModel.getProperty("/Items");

      aItems.splice(iIndex, 1);
      oModel.setProperty("/Items", aItems);
    },

    _fetchCsrfToken: async function () {
      // Force language to EN to ensure unit codes like 'PC' are recognized
      const sServiceRoot = "/sap/opu/odata/sap/ZSB_PR/?sap-language=EN";

      const resp = await fetch(sServiceRoot, {
        method: "GET",
        headers: {
          "X-CSRF-Token": "Fetch",
          "Accept": "application/json"
        },
        credentials: "include"
      });

      if (!resp.ok) {
        const txt = await resp.text();
        throw new Error(`CSRF fetch failed (${resp.status}): ${txt}`);
      }

      return resp.headers.get("x-csrf-token");
    },

    onCreatePR: async function () {
      const oView = this.getView();
      const oLocal = oView.getModel("purchaseModel");

      if (!oLocal) return;
      const oData = oLocal.getData();

      // Basic Validation
      if (!oData.PurchaseRequisitionType || !oData.PurReqnDescription) {
        MessageBox.warning("Please provide a Type and Description.");
        return;
      }

      // Payload mapping
      const oPayload = {
        PurReqnDescription: oData.PurReqnDescription,
        PurchaseRequisitionType: oData.PurchaseRequisitionType,
        to_Items: {
          results: oData.Items.map(it => ({
            Material: it.Material,
            PurchaseRequisitionItemText: it.PurchaseRequisitionItemText,
            Plant: it.Plant,
            BaseUnit: it.BaseUnit,
            RequestedQuantity: String(it.RequestedQuantity),
            Supplier: it.Supplier,
            PurReqnItemCurrency: it.PurReqnItemCurrency,
            PurchaseRequisitionPrice: String(it.PurchaseRequisitionPrice),
            RequisitionerName: it.RequisitionerName
          }))
        }
      };

      oView.setBusy(true);

      try {
        const sToken = await this._fetchCsrfToken();
        const sUrl = "/sap/opu/odata/sap/ZSB_PR/ZI_PR?sap-language=EN";

        const resp = await fetch(sUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "X-CSRF-Token": sToken
          },
          credentials: "include",
          body: JSON.stringify(oPayload)
        });

        const text = await resp.text();
        if (!resp.ok) throw new Error(text);

        const result = JSON.parse(text);
        const createdId = result?.d?.PurchaseRequisition ||
          result?.d?.PurchaseRequisitionID ||
          result?.d?.PurchaseRequisitionNumber;

        // SUCCESS MESSAGE BOX
        MessageBox.success("Purchase Requisition " + (createdId || "") + " has been created successfully.", {
          title: "Success",
          onClose: function () {
            this.onBackToList();
          }.bind(this)
        });

      } catch (err) {
        console.error(err);

        // Attempt to parse SAP internal error message
        let sErrorMessage = err.message;
        try {
          const oErr = JSON.parse(err.message);
          sErrorMessage = oErr?.error?.message?.value || sErrorMessage;
        } catch (e) { /* use default message */ }

        MessageBox.error("Creation failed: " + sErrorMessage);
      } finally {
        oView.setBusy(false);
      }
    },

    onBackToList: function () {
      this.getOwnerComponent().getRouter().navTo("RoutePurchaseRequisitionList", {}, true);
    },

    onNavBack: function () {
      this.getOwnerComponent().getRouter().navTo("RoutePurchaseRequisitionList", {}, true);
    }
  });
});