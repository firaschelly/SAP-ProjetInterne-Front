sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageBox",
  "sap/m/MessageToast",
  "sap/m/VBox",
  "sap/m/HBox",
  "sap/m/Title",
  "sap/m/ObjectStatus",
  "sap/ui/core/Icon",
  "sap/ui/layout/form/SimpleForm",
  "sap/m/Label",
  "sap/m/Text"
], function (
  Controller, JSONModel, MessageBox, MessageToast,
  VBox, HBox, Title, ObjectStatus, Icon,
  SimpleForm, Label, Text
) {
  "use strict";

  return Controller.extend("managepr.managepr.controller.PurchaseRequisitionListC", {

    onInit: function () {
      // 1. Initialize List Model
      this.getView().setModel(new JSONModel({
        busy: false,
        pageSize: 10,
        page: 1,
        total: 0,
        totalPages: 1,
        items: [],
        query: ""
      }), "listModel");

      // 2. Initialize Items Model (for Dialog)
      this.getView().setModel(new JSONModel({
        busy: false,
        prId: "",
        items: []
      }), "itemsModel");

      // 3. Router logic
      this.getOwnerComponent().getRouter()
        .getRoute("RoutePurchaseRequisitionListC")
        .attachPatternMatched(this.onRefresh, this);

      this._initChatbot();
      this._loadPage(1);
    },

    _initChatbot: function () {
      if (!document.getElementById("cai-webchat")) {
        const oScript = document.createElement("script");
        oScript.src = "https://cdn.cai.tools.sap/webchat/webchat.js";
        oScript.id = "cai-webchat";
        oScript.setAttribute("channelId", "686af326-42ea-4ccd-add5-823b8fc22ad1");
        oScript.setAttribute("token", "ec5c598e10aa3fa3f6e3cb0caab2ba86");
        document.body.appendChild(oScript);
      }
    },

    // ===================== URL BUILDER =====================
    _buildUrl: function () {
      const oVM = this.getView().getModel("listModel");
      const iPageSize = oVM.getProperty("/pageSize");
      const iPage = oVM.getProperty("/page");
      const sQuery = (oVM.getProperty("/query") || "").trim();
      const iSkip = (iPage - 1) * iPageSize;

      let sUrl = "/sap/opu/odata/sap/ZSB_PR/ZI_PR?";

      const aParams = [
        "$format=json",
        "sap-language=EN",
        "$top=" + iPageSize,
        "$skip=" + iSkip,
        "$orderby=PurchaseRequisition desc",
        "$inlinecount=allpages",
        "$select=PurchaseRequisition,PurReqnDescription,PurchaseRequisitionType,PurReqnReleaseStatus,PurchasingDocument"
      ];

      const aFilters = ["not startswith(PurchaseRequisition,'3')"];
      if (sQuery) {
        const sEsc = sQuery.replace(/'/g, "''").toLowerCase();
        aFilters.push(`(substringof('${sEsc}',tolower(PurchaseRequisition)) or substringof('${sEsc}',tolower(PurReqnDescription)))`);
      }

      if (aFilters.length > 0) {
        aParams.push("$filter=" + encodeURIComponent(aFilters.join(" and ")));
      }

      return sUrl + aParams.join("&");
    },

    // ===================== DATA LOADING =====================
    _loadPage: async function (iPage) {
      const oVM = this.getView().getModel("listModel");
      oVM.setProperty("/busy", true);

      try {
        oVM.setProperty("/page", iPage);
        const sUrl = this._buildUrl();

        const oResp = await fetch(sUrl, {
          method: "GET",
          headers: { "Accept": "application/json" },
          credentials: "include" // Important for SAP session handling
        });

        if (!oResp.ok) {
          const sErrorText = await oResp.text();
          throw new Error(`HTTP ${oResp.status}: ${sErrorText}`);
        }

        const oData = await oResp.json();
        const aResults = oData?.d?.results || [];
        const sTotalCount = oData?.d?.__count;
        const iTotal = sTotalCount ? parseInt(sTotalCount, 10) : aResults.length;

        oVM.setProperty("/items", aResults);
        oVM.setProperty("/total", iTotal);
        oVM.setProperty("/totalPages", Math.max(1, Math.ceil(iTotal / oVM.getProperty("/pageSize"))));

      } catch (oError) {
        console.error("PR Load Error Details:", oError);
        MessageBox.error("Failed to load Purchase Requisitions. Check console for details.");
      } finally {
        oVM.setProperty("/busy", false);
      }
    },

    // ===================== EVENT HANDLERS =====================
    onRefresh: function () {
      this._loadPage(1);
    },

    onSearch: function (oEvent) {
      const sQuery = oEvent.getParameter("query");
      this.getView().getModel("listModel").setProperty("/query", sQuery);
      this._loadPage(1);
    },

    onPrevPage: function () {
      const p = this.getView().getModel("listModel").getProperty("/page");
      if (p > 1) this._loadPage(p - 1);
    },

    onNextPage: function () {
      const oVM = this.getView().getModel("listModel");
      if (oVM.getProperty("/page") < oVM.getProperty("/totalPages")) {
        this._loadPage(oVM.getProperty("/page") + 1);
      }
    },

    // ===================== NAVIGATION =====================
    onCreatePOFromPR: function (oEvent) {
      const sPrId = oEvent.getSource().getBindingContext("listModel").getProperty("PurchaseRequisition");
      this.getOwnerComponent().getRouter().navTo("RouteCreatePOFromPR", { prId: sPrId });
    },

    onEditPR: function (oEvent) {
      const sPrId = oEvent.getSource().getBindingContext("listModel").getProperty("PurchaseRequisition");
      this.getOwnerComponent().getRouter().navTo("RoutePurchaseRequisitionEdit", { prId: sPrId });
    },

    onCreatePR: function () {
      this.getOwnerComponent().getRouter().navTo("RoutePurchaseRequisition");
    },

    onLogout: function () {
      const oSession = this.getOwnerComponent().getModel("session");
      if (oSession) oSession.setProperty("/user", null);
      MessageToast.show("Disconnected");
      this.getOwnerComponent().getRouter().navTo("RouteAuth", {}, true);
    },

    // ===================== ITEMS DIALOG =====================
    onOpenItems: async function (oEvent) {
      const sPrId = oEvent.getSource().getBindingContext("listModel").getProperty("PurchaseRequisition");
      const oItemsVM = this.getView().getModel("itemsModel");

      oItemsVM.setProperty("/busy", true);
      oItemsVM.setProperty("/prId", sPrId);
      oItemsVM.setProperty("/items", []);

      try {
        const sUrl = `/sap/opu/odata/sap/ZSB_PR/ZI_PR_ITEM?$format=json&$filter=PurchaseRequisition eq '${sPrId}'`;
        const oResp = await fetch(sUrl, { credentials: "include" });

        if (!oResp.ok) throw new Error("Items fetch failed");

        const oData = await oResp.json();
        oItemsVM.setProperty("/items", oData?.d?.results || []);

        this.byId("itemsDialog").open();
        this._renderItemsCards();
      } catch (oError) {
        MessageBox.error("Could not load items for PR " + sPrId);
      } finally {
        oItemsVM.setProperty("/busy", false);
      }
    },

    onCloseItemsDialog: function () {
      this.byId("itemsDialog").close();
    },

    _renderItemsCards: function () {
      const aItems = this.getView().getModel("itemsModel").getProperty("/items") || [];
      const oScroll = this.byId("itemsScroll");
      if (!oScroll) return;

      oScroll.destroyContent();
      const oWrapper = new VBox({ width: "100%" }).addStyleClass("itemsCardsWrapper");

      if (!aItems.length) {
        oWrapper.addItem(new Text({ text: "No items found." }));
      } else {
        const aExclude = ["Delete_mc", "Update_mc", "to_Header", "__metadata"];
        aItems.forEach((it, idx) => {
          const oCard = new VBox().addStyleClass("itemsCard");
          const oForm = new SimpleForm({
            editable: false,
            layout: "ResponsiveGridLayout",
            labelSpanL: 5, // Increased for long PO field names
            labelSpanM: 5,
            emptySpanL: 0,
            emptySpanM: 0,
            columnsL: 1,
            columnsM: 1
          }).addStyleClass("itemsForm");
          
          Object.keys(it).forEach(k => {
            if (aExclude.includes(k)) return;
            oForm.addContent(new Label({ text: k }));
            oForm.addContent(new Text({ text: String(it[k] || "") }));
          });

          oCard.addItem(new Title({ text: "Item " + (it.PurchaseRequisitionItem || (idx + 1)), level: "H5" }));
          oCard.addItem(oForm);
          oWrapper.addItem(oCard);
        });
      }
      oScroll.addContent(oWrapper);
    }
  });
});