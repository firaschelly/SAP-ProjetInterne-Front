sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageBox",
  "sap/m/MessageToast"
], function (Controller, JSONModel, MessageBox, MessageToast) {
  "use strict";

  return Controller.extend("managepr.managepr.controller.PurchaseRequisitionEdit", {

    onInit: function () {
      this.getView().setModel(new JSONModel({
        busy: false,
        PurchaseRequisition: "",
        PurchaseRequisitionType: "",
        PurReqnDescription: "",
        Items: []
      }), "editModel");

      const oRouter = this.getOwnerComponent().getRouter();
      oRouter.getRoute("RoutePurchaseRequisitionEdit").attachPatternMatched(this._onObjectMatched, this);
    },

    _onObjectMatched: function (oEvent) {
      const sPrId = oEvent.getParameter("arguments").prId;
      if (sPrId) {
        this._loadPRDetails(sPrId);
      }
    },

    _loadPRDetails: async function (sPrId) {
      const oModel = this.getView().getModel("editModel");
      oModel.setProperty("/busy", true);
      try {
        const sUrl = `/sap/opu/odata/sap/ZSB_PR/ZI_PR('${sPrId}')?$expand=to_Items&$format=json&sap-language=EN`;
        const resp = await fetch(sUrl, {
          method: "GET",
          headers: { "Accept": "application/json" },
          credentials: "include"
        });
        if (!resp.ok) throw new Error("Failed to load PR details.");
        const data = await resp.json();
        const oPR = data?.d || {};
        oModel.setProperty("/PurchaseRequisition", oPR.PurchaseRequisition);
        oModel.setProperty("/PurchaseRequisitionType", oPR.PurchaseRequisitionType);
        oModel.setProperty("/PurReqnDescription", oPR.PurReqnDescription);
        oModel.setProperty("/Items", oPR.to_Items?.results || []);
      } catch (e) {
        MessageBox.error("Could not fetch PR data: " + e.message);
      } finally {
        oModel.setProperty("/busy", false);
      }
    },

    _fetchCsrfToken: async function () {
      const sUrl = "/sap/opu/odata/sap/ZSB_PR/?sap-language=EN";
      const resp = await fetch(sUrl, {
        method: "GET",
        headers: { "X-CSRF-Token": "Fetch", "Accept": "application/json" },
        credentials: "include"
      });
      if (!resp.ok) throw new Error("CSRF token fetch failed.");
      return resp.headers.get("x-csrf-token");
    },

    onSave: async function () {
      const oModel = this.getView().getModel("editModel");
      const oData = oModel.getData();
      const sToken = await this._fetchCsrfToken();
      
      oModel.setProperty("/busy", true);

      try {
        // 1. UPDATE HEADER (Excluding to_Items to avoid "Inline component" error)
        const oHeaderPayload = {
          PurchaseRequisition: oData.PurchaseRequisition,
          PurchaseRequisitionType: oData.PurchaseRequisitionType,
          PurReqnDescription: oData.PurReqnDescription
        };

        const sHeaderUrl = `/sap/opu/odata/sap/ZSB_PR/ZI_PR('${oData.PurchaseRequisition}')`;
        const oHdrResp = await fetch(sHeaderUrl, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "X-CSRF-Token": sToken
          },
          credentials: "include",
          body: JSON.stringify(oHeaderPayload)
        });

        if (!oHdrResp.ok) {
          const txt = await oHdrResp.text();
          throw new Error("Header Update Failed: " + txt);
        }

        // 2. UPDATE ITEMS (Looping through each item to trigger the Item Update method)
        const aItemPromises = oData.Items.map(async (it) => {
          const oItemPayload = {
            PurchaseRequisition: it.PurchaseRequisition,
            PurchaseRequisitionItem: it.PurchaseRequisitionItem,
            Material: it.Material,
            Plant: it.Plant,
            RequestedQuantity: String(it.RequestedQuantity),
            PurchaseRequisitionPrice: String(it.PurchaseRequisitionPrice)
            // Add other fields as per your backend Item update method
          };

          const sItemUrl = `/sap/opu/odata/sap/ZSB_PR/ZI_PR_ITEM(PurchaseRequisition='${it.PurchaseRequisition}',PurchaseRequisitionItem='${it.PurchaseRequisitionItem}')`;
          return fetch(sItemUrl, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "Accept": "application/json",
              "X-CSRF-Token": sToken
            },
            credentials: "include",
            body: JSON.stringify(oItemPayload)
          });
        });

        const aItemResponses = await Promise.all(aItemPromises);
        const oFailedItem = aItemResponses.find(r => !r.ok);
        
        if (oFailedItem) {
          const txt = await oFailedItem.text();
          throw new Error("One or more items failed to update: " + txt);
        }

        MessageBox.success(`Purchase Requisition ${oData.PurchaseRequisition} updated successfully.`, {
          onClose: () => this.onNavBack()
        });

      } catch (err) {
        console.error(err);
        MessageBox.error("Update failed: " + err.message);
      } finally {
        oModel.setProperty("/busy", false);
      }
    },

    onNavBack: function () {
      this.getOwnerComponent().getRouter().navTo("RoutePurchaseRequisitionList", {}, true);
    }
  });
});