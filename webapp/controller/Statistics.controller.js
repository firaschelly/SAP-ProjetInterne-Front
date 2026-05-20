sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, JSONModel, MessageBox, MessageToast) {
    "use strict";

    return Controller.extend("managepr.managepr.controller.Statistics", {

        onInit: function () {
            this.getView().setModel(new JSONModel({
                busy: false,

                totalPR: 0,
                totalPO: 0,

                approvedPR: 0,
                pendingPR: 0,
                convertedPR: 0,
                notConvertedPR: 0,

                approvedRate: 0,
                approvedRateText: "0%",
                conversionRate: 0,
                conversionRateText: "0%",

                healthScore: 0,
                healthScoreText: "0%",
                healthStatusText: "No Data",
                healthState: "None",

                executiveSummary: "Loading procurement performance indicators...",
                gapText: "0 PRs not converted",
                backlogComment: "No data available yet.",

                statusData: [],
                prTypeData: [],
                topSuppliers: [],
                insights: []
            }), "stats");

            this._loadStatistics();
        },

        onRefresh: function () {
            this._loadStatistics();
        },

        onBackToDashboard: function () {
            this.getOwnerComponent().getRouter().navTo("RouteAdminDashboard");
        },

        onLogout: function () {
            const oSession = this.getOwnerComponent().getModel("session");

            if (oSession) {
                oSession.setProperty("/user", null);
            }

            MessageToast.show("Disconnected");
            this.getOwnerComponent().getRouter().navTo("RouteAuth", {}, true);
        },

        _loadStatistics: async function () {
            const oStatsModel = this.getView().getModel("stats");
            oStatsModel.setProperty("/busy", true);

            try {
                const aResults = await Promise.all([
                    this._fetchAllPR(),
                    this._fetchAllPO()
                ]);

                const aPR = aResults[0];
                const aPO = aResults[1];

                const oCalculatedStats = this._calculateStats(aPR, aPO);

                Object.keys(oCalculatedStats).forEach(function (sKey) {
                    oStatsModel.setProperty("/" + sKey, oCalculatedStats[sKey]);
                });

            } catch (oError) {
                console.error("Statistics loading error:", oError);
                MessageBox.error("Could not load dashboard statistics. Please check the browser console.");
            } finally {
                oStatsModel.setProperty("/busy", false);
            }
        },

        _fetchAllPR: async function () {
            const sUrl =
                "/sap/opu/odata/sap/ZSB_PR/ZI_PR" +
                "?$format=json" +
                "&sap-language=EN" +
                "&$top=5000" +
                "&$select=PurchaseRequisition,PurReqnDescription,PurchaseRequisitionType,PurReqnReleaseStatus,PurchasingDocument" +
                "&$filter=" + encodeURIComponent("not startswith(PurchaseRequisition,'3')");

            const oResponse = await fetch(sUrl, {
                method: "GET",
                headers: {
                    "Accept": "application/json"
                },
                credentials: "include"
            });

            if (!oResponse.ok) {
                throw new Error("PR service returned HTTP " + oResponse.status);
            }

            const oData = await oResponse.json();
            return oData && oData.d && oData.d.results ? oData.d.results : [];
        },

        _fetchAllPO: async function () {
            const sUrl =
                "/sap/opu/odata/sap/ZSB_PO/ZI_PURORDERHEADER" +
                "?$format=json" +
                "&sap-language=EN" +
                "&$top=5000" +
                "&$select=PurchaseOrder,Supplier,PurchaseOrderType" +
                "&$filter=" + encodeURIComponent("not startswith(PurchaseOrder,'5')");

            const oResponse = await fetch(sUrl, {
                method: "GET",
                headers: {
                    "Accept": "application/json"
                },
                credentials: "include"
            });

            if (!oResponse.ok) {
                throw new Error("PO service returned HTTP " + oResponse.status);
            }

            const oData = await oResponse.json();
            return oData && oData.d && oData.d.results ? oData.d.results : [];
        },

        _calculateStats: function (aPR, aPO) {
            const iTotalPR = aPR.length;
            const iTotalPO = aPO.length;

            const iConvertedPR = aPR.filter(function (oPR) {
                return !!String(oPR.PurchasingDocument || "").trim();
            }).length;

            const iApprovedPR = aPR.filter(function (oPR) {
                const sStatus = String(oPR.PurReqnReleaseStatus || "").trim();
                const sPurchasingDocument = String(oPR.PurchasingDocument || "").trim();

                return sStatus === "05" || !!sPurchasingDocument;
            }).length;

            const iPendingPR = Math.max(0, iTotalPR - iApprovedPR);
            const iNotConvertedPR = Math.max(0, iTotalPR - iConvertedPR);

            const iApprovedRate = this._percentage(iApprovedPR, iTotalPR);
            const iConversionRate = this._percentage(iConvertedPR, iTotalPR);

            const aStatusData = this._buildStatusData(
                iConvertedPR,
                iApprovedPR,
                iPendingPR,
                iTotalPR
            );

            const aPrTypeData = this._buildDistributionData(
                aPR,
                "PurchaseRequisitionType",
                iTotalPR
            );

            const aTopSuppliers = this._buildTopSuppliers(aPO, iTotalPO);

            const iHealthScore = this._calculateHealthScore({
                conversionRate: iConversionRate,
                approvedRate: iApprovedRate,
                pendingPR: iPendingPR,
                totalPR: iTotalPR,
                totalPO: iTotalPO
            });

            const oHealth = this._getHealthStatus(iHealthScore);

            const sExecutiveSummary = this._buildExecutiveSummary(
                iTotalPR,
                iTotalPO,
                iConversionRate,
                iPendingPR,
                iHealthScore
            );

            const sBacklogComment = this._buildBacklogComment(
                iNotConvertedPR,
                iTotalPR,
                iConversionRate
            );

            const aInsights = this._buildInsights({
                totalPR: iTotalPR,
                totalPO: iTotalPO,
                convertedPR: iConvertedPR,
                approvedPR: iApprovedPR,
                pendingPR: iPendingPR,
                notConvertedPR: iNotConvertedPR,
                conversionRate: iConversionRate,
                approvedRate: iApprovedRate,
                topSuppliers: aTopSuppliers,
                healthScore: iHealthScore
            });

            return {
                totalPR: iTotalPR,
                totalPO: iTotalPO,

                approvedPR: iApprovedPR,
                pendingPR: iPendingPR,
                convertedPR: iConvertedPR,
                notConvertedPR: iNotConvertedPR,

                approvedRate: iApprovedRate,
                approvedRateText: iApprovedRate + "%",
                conversionRate: iConversionRate,
                conversionRateText: iConversionRate + "%",

                healthScore: iHealthScore,
                healthScoreText: iHealthScore + "%",
                healthStatusText: oHealth.text,
                healthState: oHealth.state,

                executiveSummary: sExecutiveSummary,
                gapText: iNotConvertedPR + " PRs not converted",
                backlogComment: sBacklogComment,

                statusData: aStatusData,
                prTypeData: aPrTypeData,
                topSuppliers: aTopSuppliers,
                insights: aInsights
            };
        },

        _percentage: function (iValue, iTotal) {
            if (!iTotal || iTotal === 0) {
                return 0;
            }

            return Math.round((iValue / iTotal) * 100);
        },

        _buildStatusData: function (iConvertedPR, iApprovedPR, iPendingPR, iTotalPR) {
            const iBase = iTotalPR || 1;

            const iApprovedNotConverted = Math.max(0, iApprovedPR - iConvertedPR);

            return [
                {
                    label: "Converted to PO",
                    value: iConvertedPR,
                    percent: this._percentage(iConvertedPR, iBase),
                    percentText: this._percentage(iConvertedPR, iBase) + "%",
                    state: "Success"
                },
                {
                    label: "Approved but not converted",
                    value: iApprovedNotConverted,
                    percent: this._percentage(iApprovedNotConverted, iBase),
                    percentText: this._percentage(iApprovedNotConverted, iBase) + "%",
                    state: "Information"
                },
                {
                    label: "Pending / In progress",
                    value: iPendingPR,
                    percent: this._percentage(iPendingPR, iBase),
                    percentText: this._percentage(iPendingPR, iBase) + "%",
                    state: "Warning"
                }
            ];
        },

        _buildDistributionData: function (aData, sField, iTotal) {
            const oCounts = {};
            const iBase = iTotal || 1;

            aData.forEach(function (oItem) {
                const sValue = String(oItem[sField] || "Not specified").trim();
                oCounts[sValue] = (oCounts[sValue] || 0) + 1;
            });

            return Object.keys(oCounts)
                .map(function (sKey) {
                    const iValue = oCounts[sKey];
                    const iPercent = Math.round((iValue / iBase) * 100);

                    return {
                        label: sKey,
                        value: iValue,
                        percent: iPercent,
                        percentText: iPercent + "%"
                    };
                })
                .sort(function (a, b) {
                    return b.value - a.value;
                })
                .slice(0, 5);
        },

        _buildTopSuppliers: function (aPO, iTotalPO) {
            const oCounts = {};
            const iBase = iTotalPO || 1;

            aPO.forEach(function (oPO) {
                const sSupplier = String(oPO.Supplier || "Not specified").trim();
                oCounts[sSupplier] = (oCounts[sSupplier] || 0) + 1;
            });

            return Object.keys(oCounts)
                .map(function (sSupplier) {
                    const iCount = oCounts[sSupplier];
                    const iShare = Math.round((iCount / iBase) * 100);

                    return {
                        supplier: sSupplier,
                        count: iCount,
                        share: iShare,
                        shareText: iShare + "%",
                        state: iShare >= 40 ? "Warning" : "Information"
                    };
                })
                .sort(function (a, b) {
                    return b.count - a.count;
                })
                .slice(0, 5);
        },

        _calculateHealthScore: function (oData) {
            if (!oData.totalPR || oData.totalPR === 0) {
                return 0;
            }

            let iScore = 0;

            iScore += Math.round(oData.conversionRate * 0.55);
            iScore += Math.round(oData.approvedRate * 0.30);

            if (oData.totalPO > 0) {
                iScore += 10;
            }

            const iPendingRate = this._percentage(oData.pendingPR, oData.totalPR);

            if (iPendingRate <= 20) {
                iScore += 5;
            } else if (iPendingRate >= 50) {
                iScore -= 10;
            }

            if (iScore < 0) {
                iScore = 0;
            }

            return Math.min(100, iScore);
        },

        _getHealthStatus: function (iScore) {
            if (iScore >= 80) {
                return {
                    text: "Healthy",
                    state: "Success"
                };
            }

            if (iScore >= 55) {
                return {
                    text: "Stable",
                    state: "Information"
                };
            }

            if (iScore > 0) {
                return {
                    text: "Needs Attention",
                    state: "Warning"
                };
            }

            return {
                text: "No Data",
                state: "None"
            };
        },

        _buildExecutiveSummary: function (iTotalPR, iTotalPO, iConversionRate, iPendingPR, iHealthScore) {
            if (iTotalPR === 0 && iTotalPO === 0) {
                return "No procurement activity detected yet. Once PR and PO data is available, this dashboard will provide actionable insights.";
            }

            return "Current procurement flow shows " +
                iConversionRate +
                "% PR-to-PO conversion, with " +
                iPendingPR +
                " PRs still pending and an overall health score of " +
                iHealthScore +
                "%.";
        },

        _buildBacklogComment: function (iNotConvertedPR, iTotalPR, iConversionRate) {
            if (iTotalPR === 0) {
                return "No purchase requisitions available to calculate backlog.";
            }

            if (iNotConvertedPR === 0) {
                return "Excellent situation: all available PRs are already converted into purchasing documents.";
            }

            if (iConversionRate >= 75) {
                return "Backlog is under control. Only " + iNotConvertedPR + " PRs are not yet converted.";
            }

            if (iConversionRate >= 50) {
                return "Moderate backlog detected. " + iNotConvertedPR + " PRs still need conversion follow-up.";
            }

            return "High backlog detected. " + iNotConvertedPR + " PRs are not yet converted into POs.";
        },

        _buildInsights: function (oData) {
            const aInsights = [];

            if (oData.totalPR === 0 && oData.totalPO === 0) {
                return [{
                    icon: "sap-icon://hint",
                    color: "#0a6ed1",
                    title: "No procurement data yet",
                    description: "Create PRs and POs to activate the control tower insights."
                }];
            }

            if (oData.pendingPR > 0) {
                aInsights.push({
                    icon: "sap-icon://pending",
                    color: "#e9730c",
                    title: "Pending PR follow-up required",
                    description: oData.pendingPR + " PRs are still pending. Follow-up with approvers can improve process cycle time."
                });
            }

            if (oData.conversionRate < 60 && oData.totalPR > 0) {
                aInsights.push({
                    icon: "sap-icon://alert",
                    color: "#bb0000",
                    title: "Low PR-to-PO conversion",
                    description: "Conversion rate is only " + oData.conversionRate + "%. Review the approval and PO creation process."
                });
            } else if (oData.conversionRate >= 80) {
                aInsights.push({
                    icon: "sap-icon://sys-enter-2",
                    color: "#107e3e",
                    title: "Strong conversion performance",
                    description: "PR-to-PO conversion is " + oData.conversionRate + "%, indicating a healthy procurement flow."
                });
            }

            const oTopSupplier = oData.topSuppliers && oData.topSuppliers.length
                ? oData.topSuppliers[0]
                : null;

            if (oTopSupplier && oTopSupplier.share >= 40) {
                aInsights.push({
                    icon: "sap-icon://supplier",
                    color: "#e9730c",
                    title: "Supplier concentration risk",
                    description: "Supplier " + oTopSupplier.supplier + " represents " + oTopSupplier.shareText + " of POs. Monitor dependency risk."
                });
            }

            if (oData.approvedPR > oData.convertedPR) {
                const iGap = oData.approvedPR - oData.convertedPR;

                aInsights.push({
                    icon: "sap-icon://process",
                    color: "#0a6ed1",
                    title: "Approved PRs waiting for PO creation",
                    description: iGap + " approved PRs are not yet converted into POs. This is a key operational follow-up area."
                });
            }

            if (oData.totalPO === 0 && oData.totalPR > 0) {
                aInsights.push({
                    icon: "sap-icon://sales-order",
                    color: "#bb0000",
                    title: "No purchase orders detected",
                    description: "PRs exist, but no PO has been generated yet. Check if PO creation is blocked."
                });
            }

            if (aInsights.length === 0) {
                aInsights.push({
                    icon: "sap-icon://sys-enter-2",
                    color: "#107e3e",
                    title: "No critical issue detected",
                    description: "The procurement process appears stable based on current PR and PO indicators."
                });
            }

            return aInsights.slice(0, 4);
        }

    });
});