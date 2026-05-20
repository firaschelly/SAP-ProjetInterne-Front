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
  "sap/m/Text",
  "sap/ui/model/Filter",
  "sap/ui/model/FilterOperator"
], function (
  Controller, JSONModel, MessageBox, MessageToast,
  VBox, HBox, Title, ObjectStatus, Icon,
  SimpleForm, Label, Text, Filter, FilterOperator
) {
  "use strict";
 
  return Controller.extend("managepr.managepr.controller.PurchaseRequisitionList", {
 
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
      
      this.getView().setModel(new JSONModel({
        prId: "",
        type: "",
        status: "",
        prHelpItems: [],
        typeItems: [
          { key: "", text: "All Types" },
          { key: "NB", text: "NB - Standard PR" }
        ],
        statusItems: [
          { key: "", text: "All Status" },
          { key: "05", text: "Released / Approved" },
          { key: "PENDING", text: "Pending / In Progress" },
          { key: "CONVERTED", text: "PO Created" }
        ]
      }), "filterModel");
 
      // 2. Initialize Items Model (for Dialog)
      this.getView().setModel(new JSONModel({
        busy: false,
        prId: "",
        items: []
      }), "itemsModel");
 
      // 3. Router logic
      const oRouter = this.getOwnerComponent().getRouter();
      
      // Refresh data when navigating specifically to this page
      oRouter.getRoute("RoutePurchaseRequisitionList")
             .attachPatternMatched(this.onRefresh, this);
             
      // Listen globally to all route changes to hide/show the chatbot
      oRouter.attachRouteMatched(this._onGlobalRouteMatched, this);
 
      this._loadPage(1);
    },
    
    // ===================== CHATBOT LOGIC =====================
    _onGlobalRouteMatched: function (oEvent) {
      const sRouteName = oEvent.getParameter("name");
      
      // If we are on the PR List page, initialize and show the bot
      if (sRouteName === "RoutePurchaseRequisitionList") {
        this._initChatbot();
        this._setChatbotVisible(true);
      } else {
        // If navigating away to any other page, hide it
        this._setChatbotVisible(false);
      }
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
    
    _setChatbotVisible: function (bVisible) {
      // We dynamically inject CSS to hide the CAI container regardless of load speed
      let oStyle = document.getElementById("cai-visibility-style");
      if (!oStyle) {
        oStyle = document.createElement("style");
        oStyle.id = "cai-visibility-style";
        document.head.appendChild(oStyle);
      }
      
      if (bVisible) {
        oStyle.innerHTML = ""; // Remove CSS restrictions to show it
      } else {
        // Hide standard SAP CAI container classes/IDs
        oStyle.innerHTML = `
          #cai-webchat-div, 
          #cai-webchat-root, 
          .WebchatContainer, 
          .cai-webchat-container 
          { display: none !important; }
        `;
      }
    },
 
    // ===================== URL BUILDER =====================
    _buildUrl: function () {
      const oVM = this.getView().getModel("listModel");
      const oFilterModel = this.getView().getModel("filterModel");
 
      const iPageSize = oVM.getProperty("/pageSize");
      const iPage = oVM.getProperty("/page");
      const sQuery = (oVM.getProperty("/query") || "").trim();
      const iSkip = (iPage - 1) * iPageSize;
 
      const sPrId = (oFilterModel.getProperty("/prId") || "").trim();
      const sType = (oFilterModel.getProperty("/type") || "").trim();
      const sStatus = (oFilterModel.getProperty("/status") || "").trim();
 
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
 
      // Global search
      if (sQuery) {
        const sEsc = sQuery.replace(/'/g, "''").toLowerCase();
        aFilters.push(
          "(substringof('" + sEsc + "',tolower(PurchaseRequisition)) or " +
          "substringof('" + sEsc + "',tolower(PurReqnDescription)) or " +
          "substringof('" + sEsc + "',tolower(PurchaseRequisitionType)))"
        );
      }
 
      // Search Help PR ID
      if (sPrId) {
        const sEscPr = sPrId.replace(/'/g, "''");
        aFilters.push("PurchaseRequisition eq '" + sEscPr + "'");
      }
 
      // Type filter
      if (sType) {
        const sEscType = sType.replace(/'/g, "''");
        aFilters.push("PurchaseRequisitionType eq '" + sEscType + "'");
      }
 
      // Status filter
      if (sStatus === "05") {
        aFilters.push("PurReqnReleaseStatus eq '05'");
      } else if (sStatus === "PENDING") {
        aFilters.push("PurReqnReleaseStatus ne '05' and PurchasingDocument eq ''");
      } else if (sStatus === "CONVERTED") {
        aFilters.push("PurchasingDocument ne ''");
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
 
    onApplyFilters: function () {
      this._loadPage(1);
    },
 
    onClearFilters: function () {
      const oFilterModel = this.getView().getModel("filterModel");
 
      oFilterModel.setProperty("/prId", "");
      oFilterModel.setProperty("/type", "");
      oFilterModel.setProperty("/status", "");
 
      this.getView().getModel("listModel").setProperty("/query", "");
 
      const oSearch = this.byId("search");
      if (oSearch) {
        oSearch.setValue("");
      }
 
      this._loadPage(1);
    },
 
    onPRValueHelp: async function () {
      const oFilterModel = this.getView().getModel("filterModel");
 
      try {
        const sUrl =
          "/sap/opu/odata/sap/ZSB_PR/ZI_PR" +
          "?$format=json" +
          "&sap-language=EN" +
          "&$top=100" +
          "&$orderby=PurchaseRequisition desc" +
          "&$select=PurchaseRequisition,PurReqnDescription,PurchaseRequisitionType,PurReqnReleaseStatus,PurchasingDocument" +
          "&$filter=" + encodeURIComponent("not startswith(PurchaseRequisition,'3')");
 
        const oResp = await fetch(sUrl, {
          method: "GET",
          headers: { "Accept": "application/json" },
          credentials: "include"
        });
 
        if (!oResp.ok) {
          throw new Error("PR value help fetch failed");
        }
 
        const oData = await oResp.json();
        oFilterModel.setProperty("/prHelpItems", oData?.d?.results || []);
 
        this.byId("prValueHelpDialog").open();
 
      } catch (oError) {
        console.error("PR Value Help Error:", oError);
        MessageBox.error("Could not load Purchase Requisition search help.");
      }
    },
 
    onPRValueHelpSearch: function (oEvent) {
      const sValue = (oEvent.getParameter("value") || "").toLowerCase();
      const oBinding = oEvent.getSource().getBinding("items");
 
      if (!oBinding) {
        return;
      }
 
      const aFilters = [];
 
      if (sValue) {
        aFilters.push(new Filter({
          filters: [
            new Filter("PurchaseRequisition", FilterOperator.Contains, sValue),
            new Filter("PurReqnDescription", FilterOperator.Contains, sValue)
          ],
          and: false
        }));
      }
 
      oBinding.filter(aFilters);
    },
 
    onPRValueHelpConfirm: function (oEvent) {
      const oSelectedItem = oEvent.getParameter("selectedItem");
 
      if (!oSelectedItem) {
        return;
      }
 
      const sPrId = oSelectedItem.getTitle();
 
      this.getView().getModel("filterModel").setProperty("/prId", sPrId);
      this._loadPage(1);
    },
 
    onPRValueHelpClose: function () {
      const oDialog = this.byId("prValueHelpDialog");
 
      if (oDialog) {
        const oBinding = oDialog.getBinding("items");
        if (oBinding) {
          oBinding.filter([]);
        }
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

    onNavBack: function () {
      this.getOwnerComponent().getRouter().navTo("RouteAdminDashboard", {}, true);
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
            labelSpanL: 5,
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