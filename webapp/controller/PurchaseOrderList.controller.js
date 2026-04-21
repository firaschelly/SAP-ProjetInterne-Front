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

  return Controller.extend("managepr.managepr.controller.PurchaseOrderList", {

    onInit: function () {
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
        busy: false,
        poId: "",
        items: []
      }), "itemsModel");

      // --- CHATBOT INTEGRATION ---
      this._initChatbot();

      // --- AUTO-REFRESH ATTACHMENT ---
      const oRouter = this.getOwnerComponent().getRouter();
      oRouter.getRoute("RoutePurchaseOrderList").attachPatternMatched(this._onObjectMatched, this);
    },

    /**
     * Injects the SAP Conversational AI script and Meta tags
     */
    _initChatbot: function () {
      // Add Meta tag for mobile responsiveness
      if (!document.querySelector('meta[name="viewport"]')) {
        var oMeta = document.createElement("meta");
        oMeta.name = "viewport";
        oMeta.content = "width=device-width, initial-scale=1.0";
        document.getElementsByTagName("head")[0].appendChild(oMeta);
      }

      // Inject CAI Script
      if (!document.getElementById("cai-webchat")) {
        var oScript = document.createElement("script");
        oScript.src = "https://cdn.cai.tools.sap/webchat/webchat.js";
        oScript.id = "cai-webchat";
        oScript.setAttribute("channelId", "657acadc-91ca-4cda-9b24-99e2a29da3b8");
        oScript.setAttribute("token", "31e51d19fa8fe5461baa7852d9f1b1ba");
        document.body.appendChild(oScript);
      }
    },

    _onObjectMatched: function () {
      this._loadPage(1);
    },

    onExit: function () {
      const oDialog = this.byId("poItemsDialog");
      if (oDialog) {
        oDialog.destroy();
      }
    },

    _buildUrl: function () {
      const oVM = this.getView().getModel("listModel");
      const iPageSize = oVM.getProperty("/pageSize") || 10;
      const iPage = oVM.getProperty("/page") || 1;
      const sQuery = (oVM.getProperty("/query") || "").trim();
      const iSkip = (iPage - 1) * iPageSize;

      let sUrl = "/sap/opu/odata/sap/ZSB_PO/ZI_PURORDERHEADER" +
        "?$format=json&sap-language=EN" +
        "&$top=" + iPageSize +
        "&$skip=" + iSkip +
        "&$orderby=" + encodeURIComponent("PurchaseOrder desc") +
        "&$inlinecount=allpages";

      const aFilters = ["not startswith(PurchaseOrder,'5')"];

      if (sQuery) {
        const esc = sQuery.replace(/'/g, "''").toLowerCase();
        aFilters.push(
          "(substringof('" + esc + "', tolower(PurchaseOrder)) or " +
          "substringof('" + esc + "', tolower(Supplier)) or " +
          "substringof('" + esc + "', tolower(PurchaseOrderType)))"
        );
      }

      if (aFilters.length) {
        sUrl += "&$filter=" + encodeURIComponent(aFilters.join(" and "));
      }

      return sUrl;
    },

    _loadPage: async function (iPage) {
      const oVM = this.getView().getModel("listModel");
      if (oVM.getProperty("/busy")) return; 

      oVM.setProperty("/busy", true);

      try {
        oVM.setProperty("/page", iPage);
        const sUrl = this._buildUrl();

        const resp = await fetch(sUrl, {
          method: "GET",
          headers: { "Accept": "application/json" },
          credentials: "include"
        });

        if (!resp.ok) {
          throw new Error(`Server returned ${resp.status}`);
        }

        const data = await resp.json();
        const aResults = data?.d?.results || [];
        const sCount = data?.d?.__count;
        const iTotal = sCount ? parseInt(sCount, 10) : aResults.length;
        const iPageSize = oVM.getProperty("/pageSize") || 10;
        const iTotalPages = Math.max(1, Math.ceil(iTotal / iPageSize));

        oVM.setProperty("/items", aResults);
        oVM.setProperty("/total", iTotal);
        oVM.setProperty("/totalPages", iTotalPages);

      } catch (e) {
        console.error("Fetch Error:", e);
        MessageBox.error("Could not load Purchase Orders.");
      } finally {
        oVM.setProperty("/busy", false);
      }
    },

    onRefresh: function () {
      this._loadPage(1);
    },

    onSearch: function (oEvent) {
      const sQuery = (oEvent.getParameter("query") || "").trim();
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

    onLogout: function () {
      const oSession = this.getOwnerComponent().getModel("session");
      if (oSession) oSession.setProperty("/user", null);
      MessageToast.show("Logged out successfully");
      this.getOwnerComponent().getRouter().navTo("RouteAuth", {}, true);
    },

    onCreatePO: function () {
      this.getOwnerComponent().getRouter().navTo("RoutePurchaseOrder");
    },

    onEditPO: function (oEvent) {
      const oCtx = oEvent.getSource().getBindingContext("listModel");
      const sPoId = oCtx ? oCtx.getProperty("PurchaseOrder") : null;
      if (!sPoId) return;

      this.getOwnerComponent().getRouter().navTo("RoutePurchaseOrderEdit", {
        poId: sPoId
      });
    },

    onOpenItems: async function (oEvent) {
      const oCtx = oEvent.getSource().getBindingContext("listModel");
      const sPoId = oCtx ? oCtx.getProperty("PurchaseOrder") : null;

      if (!sPoId) return;

      const oItemsVM = this.getView().getModel("itemsModel");
      oItemsVM.setProperty("/busy", true);
      oItemsVM.setProperty("/poId", sPoId);
      oItemsVM.setProperty("/items", []);

      try {
        const sUrl = "/sap/opu/odata/sap/ZSB_PO/ZI_PURORDERITEM" +
          "?$format=json&sap-language=EN&$filter=" +
          encodeURIComponent("PurchaseOrder eq '" + String(sPoId) + "'");

        const resp = await fetch(sUrl, {
          method: "GET",
          headers: { "Accept": "application/json" },
          credentials: "include"
        });

        const data = await resp.json();
        const aItems = data?.d?.results || [];
        oItemsVM.setProperty("/items", aItems);

        const oDialog = this.byId("poItemsDialog");
        if (oDialog) {
          oDialog.open();
          this._renderItemsCards();
        }

      } catch (e) {
        MessageBox.error("Error loading items.");
      } finally {
        oItemsVM.setProperty("/busy", false);
      }
    },

    onCloseItemsDialog: function () {
      this.byId("poItemsDialog").close();
    },

    _renderItemsCards: function () {
      const oItemsVM = this.getView().getModel("itemsModel");
      const aItems = oItemsVM.getProperty("/items") || [];
      const oScroll = this.byId("poItemsScroll");
      if (!oScroll) return;

      oScroll.destroyContent();
      const oWrapper = new VBox({ width: "100%" }).addStyleClass("itemsCardsWrapper");

      if (aItems.length === 0) {
        oWrapper.addItem(new Text({ text: "No items found." }));
      } else {
        const aExclude = ["Delete_mc", "Update_mc", "to_PurchaseOrder", "__metadata"];

        aItems.forEach((it, idx) => {
          const sItemNo = it.PurchaseOrderItem || String(idx + 1)
          const oCard = new VBox().addStyleClass("itemsCard");
          const oHeader = new HBox({ justifyContent: "SpaceBetween", alignItems: "Center" }).addStyleClass("itemsCardHeader");

          const oLeft = new HBox({ alignItems: "Center" }).addStyleClass("itemsCardHeaderLeft");
          oLeft.addItem(new Icon({ src: "sap-icon://cart" }).addStyleClass("itemsCardIcon"));
          oLeft.addItem(new Title({
            level: "H5",
            text: "Item " + sItemNo
          }).addStyleClass("itemsCardTitle"));

          const oBadge = new ObjectStatus({
            text: it.Material || "—",
            state: "Information",
            icon: "sap-icon://product"
          }).addStyleClass("itemsCardBadge");

          oHeader.addItem(oLeft);
          oHeader.addItem(oBadge);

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

          Object.keys(it).forEach((k) => {
            if (aExclude.includes(k) || typeof it[k] === "object") return;
            oForm.addContent(new Label({ text: k }));
            oForm.addContent(new Text({ text: String(it[k]), wrapping: true }));
          });

          oCard.addItem(oHeader);
          oCard.addItem(oForm);
          oWrapper.addItem(oCard);
        });
      }
      oScroll.addContent(oWrapper);
    }
  });
});