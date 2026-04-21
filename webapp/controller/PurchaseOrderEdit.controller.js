sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageBox",
  "sap/m/MessageToast"
], function (Controller, JSONModel, MessageBox, MessageToast) {
  "use strict";

  return Controller.extend("managepr.managepr.controller.PurchaseOrderEdit", {

    onInit: function () {
      this.getView().setModel(new JSONModel({
        busy: false,
        PurchaseOrder: "",
        PurchaseOrderType: "",
        Supplier: "",
        CompanyCode: "",
        DocumentCurrency: "",
        PurchasingOrganization: "",
        PurchasingGroup: "",
        Items: []
      }), "editModel");

      const oRouter = this.getOwnerComponent().getRouter();
      oRouter.getRoute("RoutePurchaseOrderEdit").attachPatternMatched(this._onObjectMatched, this);
    },

    _onObjectMatched: function (oEvent) {
      const sPoId = oEvent.getParameter("arguments").poId;
      if (sPoId) {
        this._loadPODetails(sPoId);
      }
    },

    _loadPODetails: async function (sPoId) {
      const oModel = this.getView().getModel("editModel");
      oModel.setProperty("/busy", true);
      try {
        const sUrl = `/sap/opu/odata/sap/ZSB_PO/ZI_PURORDERHEADER('${sPoId}')?$expand=to_Items&$format=json`;
        
        const resp = await fetch(sUrl, {
          method: "GET",
          headers: { "Accept": "application/json" },
          credentials: "include"
        });

        if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
        
        const data = await resp.json();
        const oPO = data?.d || {};
        
        // Header Mapping
        oModel.setProperty("/PurchaseOrder", oPO.PurchaseOrder);
        oModel.setProperty("/PurchaseOrderType", oPO.PurchaseOrderType);
        oModel.setProperty("/Supplier", oPO.Supplier);
        oModel.setProperty("/CompanyCode", oPO.CompanyCode);
        oModel.setProperty("/DocumentCurrency", oPO.DocumentCurrency);
        oModel.setProperty("/PurchasingOrganization", oPO.PurchasingOrganization);
        oModel.setProperty("/PurchasingGroup", oPO.PurchasingGroup);
        
        // Items Mapping
        oModel.setProperty("/Items", oPO.to_Items?.results || []);

      } catch (e) {
        console.error("Fetch Error:", e);
        MessageBox.error("Could not fetch PO data: " + e.message);
      } finally {
        oModel.setProperty("/busy", false);
      }
    },

    _fetchCsrfToken: async function () {
      const sUrl = "/sap/opu/odata/sap/ZSB_PO/?sap-language=EN";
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
      oModel.setProperty("/busy", true);

      try {
        const sToken = await this._fetchCsrfToken();

        // 1. HEADER PAYLOAD
        const oHeaderPayload = {
          PurchaseOrder: oData.PurchaseOrder,
          PurchaseOrderType: oData.PurchaseOrderType,
          Supplier: oData.Supplier,
          CompanyCode: oData.CompanyCode,
          DocumentCurrency: oData.DocumentCurrency,
          PurchasingOrganization: oData.PurchasingOrganization,
          PurchasingGroup: oData.PurchasingGroup
        };

        const sHeaderUrl = `/sap/opu/odata/sap/ZSB_PO/ZI_PURORDERHEADER('${oData.PurchaseOrder}')`;
        const oHdrResp = await fetch(sHeaderUrl, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": sToken
          },
          credentials: "include",
          body: JSON.stringify(oHeaderPayload)
        });

        if (!oHdrResp.ok) throw new Error("Header Update Failed");

        // 2. ITEMS PAYLOAD
        const aItemPromises = oData.Items.map(async (it) => {
          const oItemPayload = {
            PurchaseOrder: it.PurchaseOrder,
            PurchaseOrderItem: it.PurchaseOrderItem,
            Material: it.Material,
            PurchaseOrderItemText: it.PurchaseOrderItemText,
            Plant: it.Plant,
            OrderQuantity: String(it.OrderQuantity),
            PurchaseOrderQuantityUnit: it.PurchaseOrderQuantityUnit,
            NetPriceAmount: String(it.NetPriceAmount),
            NetPriceQuantity: String(it.NetPriceQuantity),
            OrderPriceUnit: it.OrderPriceUnit,
            DocumentCurrency: it.DocumentCurrency,
            MaterialGroup: it.MaterialGroup
          };

          const sItemUrl = `/sap/opu/odata/sap/ZSB_PO/ZI_PURORDERITEM(PurchaseOrder='${it.PurchaseOrder}',PurchaseOrderItem='${it.PurchaseOrderItem}')`;
          return fetch(sItemUrl, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "X-CSRF-Token": sToken
            },
            credentials: "include",
            body: JSON.stringify(oItemPayload)
          });
        });

        await Promise.all(aItemPromises);
        
        MessageToast.show("Purchase Order updated successfully.");
        this.onNavBack();

      } catch (err) {
        MessageBox.error("Update failed: " + err.message);
      } finally {
        oModel.setProperty("/busy", false);
      }
    },

    onNavBack: function () {
      this.getOwnerComponent().getRouter().navTo("RoutePurchaseOrderList", {}, true);
    }
  });
});