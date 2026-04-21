sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageToast",
  "sap/m/MessageBox"
], function (Controller, JSONModel, MessageToast, MessageBox) {
  "use strict";

  return Controller.extend("managepr.managepr.controller.PurchaseOrder", {

    onInit: function () {
      this._initDefaultModel();

      const oRouter = this.getOwnerComponent().getRouter();
      oRouter.getRoute("RoutePurchaseOrder").attachPatternMatched(this._onRouteMatchedNormal, this);
      oRouter.getRoute("RouteCreatePOFromPR").attachPatternMatched(this._onRouteMatchedFromPR, this);
    },

    _initDefaultModel: function () {
      const oData = {
        isFromPR: false,
        refPrId: "",
        CompanyCode: "1210",
        PurchaseOrderType: "NB",
        Supplier: "1000070",
        DocumentCurrency: "EUR",
        PurchasingOrganization: "1210",
        PurchasingGroup: "001",
        Items: []
      };
      this.getView().setModel(new JSONModel(oData), "poModel");
    },

    _onRouteMatchedNormal: function () {
      this._initDefaultModel();
      this.onAddItem(); 
    },

    _onRouteMatchedFromPR: async function (oEvent) {
      const sPrId = oEvent.getParameter("arguments").prId;
      this._initDefaultModel(); 

      const oModel = this.getView().getModel("poModel");
      oModel.setProperty("/isFromPR", true);
      oModel.setProperty("/refPrId", sPrId);

      this.getView().setBusy(true);
      try {
        const sUrl = `/sap/opu/odata/sap/ZSB_PR/ZI_PR_ITEM?$format=json&sap-language=EN&$filter=${encodeURIComponent("PurchaseRequisition eq '" + sPrId + "'")}`;
        const resp = await fetch(sUrl, { method: "GET", headers: { "Accept": "application/json" }, credentials: "include" });
        if (!resp.ok) throw new Error("Failed to fetch PR Items");
        
        const data = await resp.json();
        const aPrItems = data?.d?.results || [];

        const mappedPoItems = aPrItems.map((prItem, index) => {
            // SAP REQUIRES 5-digit item numbers (e.g., "00010")
            let sItemNum = prItem.PurchaseRequisitionItem ? prItem.PurchaseRequisitionItem.toString() : String((index + 1) * 10);
            sItemNum = sItemNum.padStart(5, '0');

            return {
                Material: prItem.Material || "",
                PurchaseOrderItemText: prItem.PurchaseRequisitionItemText || prItem.PurchaseOrderItemText || "Imported from PR",
                Plant: prItem.Plant || "1210",
                OrderQuantity: prItem.RequestedQuantity || "1",
                PurchaseOrderQuantityUnit: prItem.BaseUnit || "PC",
                NetPriceAmount: prItem.PurchaseRequisitionPrice || "0.0",
                NetPriceQuantity: "1",
                OrderPriceUnit: prItem.BaseUnit || "PC",
                DocumentCurrency: prItem.PurReqnItemCurrency || "EUR",
                MaterialGroup: prItem.MaterialGroup || "L002",
                
                // Keep the exact SAP formatted references
                PurchaseRequisition: prItem.PurchaseRequisition || sPrId,
                PurchaseRequisitionItem: sItemNum
            };
        });

        if (mappedPoItems.length > 0) {
          oModel.setProperty("/Items", mappedPoItems);
        } else {
          MessageBox.information("No items found for this Purchase Requisition.");
        }

      } catch (err) {
        MessageBox.error("Could not load PR Data: " + err.message);
      } finally {
        this.getView().setBusy(false);
      }
    },

    onAddItem: function () {
      const oModel = this.getView().getModel("poModel");
      const aItems = oModel.getProperty("/Items") || [];
      aItems.push({
        Material: "", PurchaseOrderItemText: "", Plant: "1210", OrderQuantity: "1",
        PurchaseOrderQuantityUnit: "PC", NetPriceAmount: "0.0", NetPriceQuantity: "1",
        OrderPriceUnit: "PC", DocumentCurrency: "EUR", MaterialGroup: "",
        PurchaseRequisition: "", PurchaseRequisitionItem: ""
      });
      oModel.setProperty("/Items", aItems);
    },

    onDeleteItem: function (oEvent) {
      const oCtx = oEvent.getSource().getBindingContext("poModel");
      const iIndex = parseInt(oCtx.getPath().split("/").pop(), 10);
      const oModel = this.getView().getModel("poModel");
      const aItems = oModel.getProperty("/Items");
      aItems.splice(iIndex, 1);
      oModel.setProperty("/Items", aItems);
    },

    _fetchCsrfToken: async function (sServiceUrl) {
      const resp = await fetch(sServiceUrl, { 
          method: "GET", 
          headers: { "X-CSRF-Token": "Fetch", "Accept": "application/json" }, 
          credentials: "include" 
      });
      if (!resp.ok) throw new Error("CSRF fetch failed for " + sServiceUrl);
      return resp.headers.get("x-csrf-token") || resp.headers.get("X-CSRF-Token");
    },

    onCreatePO: async function () {
      const oView = this.getView();
      const oData = oView.getModel("poModel").getData();

      if (!oData.Supplier || !oData.PurchasingOrganization || !oData.PurchasingGroup) {
        MessageBox.warning("Please fill in Supplier, Purchasing Org and Group.");
        return;
      }

      if (!oData.Items || oData.Items.length === 0) {
        MessageBox.warning("Please add at least one item.");
        return;
      }

      oView.setBusy(true);

      // 1. Prepare PO Payload
      const oPayload = {
        CompanyCode: oData.CompanyCode,
        PurchaseOrderType: oData.PurchaseOrderType,
        Supplier: oData.Supplier,
        DocumentCurrency: oData.DocumentCurrency,
        PurchasingOrganization: oData.PurchasingOrganization,
        PurchasingGroup: oData.PurchasingGroup,
        to_Items: { 
          results: oData.Items.map(it => {
            let itemData = {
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

            // THE FIX: Provide the PR ID and the 5-digit formatted PR Item
            // We removed the 'Reference...' fields that caused the 400 Bad Request error.
            if (it.PurchaseRequisition && it.PurchaseRequisition.trim() !== "") {
              let formattedItem = it.PurchaseRequisitionItem ? it.PurchaseRequisitionItem.toString().padStart(5, '0') : "00010";
              
              itemData.PurchaseRequisition = it.PurchaseRequisition;
              itemData.PurchaseRequisitionItem = formattedItem;
            }
            
            return itemData;
          })
        }
      };

      try {
        // 2. Post Purchase Order
        const sToken = await this._fetchCsrfToken("/sap/opu/odata/sap/ZSB_PO/?sap-language=EN");
        const sUrl = "/sap/opu/odata/sap/ZSB_PO/ZI_PURORDERHEADER?sap-language=EN";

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
        const createdPoId = result?.d?.PurchaseOrder;

        if (!createdPoId) {
             throw new Error("PO created but backend did not return the PurchaseOrder ID.");
        }

        // 3. Update Original PR Items with the new PO Number
        if (oData.isFromPR && oData.refPrId) {
          await this._updatePRItemsWithPO(oData.refPrId, oData.Items, createdPoId);
        }

        MessageBox.success(`Purchase Order ${createdPoId} created and linked successfully.`, {
          title: "Success",
          onClose: function () {
            this.onBackToList();
          }.bind(this)
        });

      } catch (err) {
        console.error("Payload sent:", JSON.stringify(oPayload, null, 2));
        MessageBox.error("Error creating PO: " + err.message);
      } finally {
        oView.setBusy(false);
      }
    },

    // Manually force the PR Item to update its PurchasingDocument field
    _updatePRItemsWithPO: async function(sPrId, aItems, sPoId) {
        const sPrToken = await this._fetchCsrfToken("/sap/opu/odata/sap/ZSB_PR/?sap-language=EN");

        const updatePromises = aItems.filter(it => it.PurchaseRequisitionItem).map(async (it) => {
          let formattedItem = it.PurchaseRequisitionItem.toString().padStart(5, '0');
          const sUpdateUrl = `/sap/opu/odata/sap/ZSB_PR/ZI_PR_ITEM(PurchaseRequisition='${sPrId}',PurchaseRequisitionItem='${formattedItem}')`;
          
          const resp = await fetch(sUpdateUrl, {
            method: "PATCH", 
            headers: {
              "Content-Type": "application/json",
              "Accept": "application/json",
              "X-CSRF-Token": sPrToken,
              "X-HTTP-Method": "MERGE" 
            },
            credentials: "include",
            body: JSON.stringify({
              PurchasingDocument: sPoId 
            })
          });

          if (!resp.ok) {
              const errText = await resp.text();
              console.error(`Failed to update PR Item ${formattedItem}`, errText);
          }
        });

        await Promise.all(updatePromises);
    },

    onBackToList: function () {
      this.getOwnerComponent().getRouter().navTo("RoutePurchaseOrderList", {}, true);
    },

    onNavBack: function () {
       history.go(-1);
    }
  });
});