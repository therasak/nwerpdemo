const Counter = require("@models/Counter");
const Currency = require('@models/Currency');

const Invoice = require('../models/Invoice');
const MRIN = require('../models/MRIN');
const EIN = require('../models/EIN');
const PGRN = require('../models/PGRN');
const Purchase = require('../models/Purchase');
const PurchaseOrder = require('../models/PurchaseOrder');

const Grn = require("@models/Grn");
const Iir = require("@models/Iir");

const Tools = require('../models/Tools');
const Assets = require('../models/Asset');
const Machines = require('../models/Machines');
const Instrument = require('../models/Instruments');

// Get financial year (April to March)
const getFinancialYear = () => {
    const now = new Date();

    let startYear = now.getFullYear();
    let endYear = now.getFullYear() + 1;

    if (now.getMonth() < 3) {
        startYear -= 1;
        endYear -= 1;
    }

    // const fyStart = String(startYear).slice(-2) + "04";
    // const fyEnd = String(endYear).slice(-2) + "03";

    const fyStart = String(startYear).slice(-2);
    const fyEnd = String(endYear).slice(-2);

    // return `${fyStart}/${fyEnd}`;
    return `${fyStart}-${fyEnd}`;
};

// Get next id
const getNextDocumentId = async (req, res) => {
    try {
        const { module } = req.params;

        // Validate module
        if (!module) {
            return res.status(400).json({
                success: false,
                message: "Module is required (PO, GRN, INV, etc.)"
            });
        }

        const modulePrefix = module.toUpperCase();

        const fy = getFinancialYear();

        const counterName = `${modulePrefix}_${fy}`;

        const counter = await Counter.findOne({ name: counterName });

        const nextSeq = counter ? counter.seq + 1 : 1;

        const paddedSeq = String(nextSeq).padStart(3, '0');

        // const nextId = `${fy}/${modulePrefix}-${nextSeq}`;
        const nextId = modulePrefix === "INV" ? `NWHT/${fy}/${paddedSeq}` : `NWHT/${modulePrefix}/${fy}/${paddedSeq}`;

        return res.status(200).json({
            success: true,
            data: {
                id: nextId,
                sequence: nextSeq,
                financialYear: fy,
                module: modulePrefix
            }
        });

    } catch (error) {
        console.error("Next ID Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to generate next document ID",
            error: error.message
        });
    }
};

const getPendingCounts = async (req, res) => {
    try {
        const [
            mrinApprovalCount,
            mrinProductionCount,
            einCount,
            pgrnCount,
            grnCount,
            orderConvertCount,
            purchaseOrderCount,
            customerPaymentCount,
            supplierPaymentCount,
            iirApprovalPendingCount,
            routeCardCount,
            toolsCount,
            assetsCount,
            machinesCount,
            instrumentsCount
        ] = await Promise.all([
            // MRIN Approval
            MRIN.countDocuments({ isApproved: false }),

            // MRIN Production
            MRIN.countDocuments({ isApproved: true, isElligibleRouteCard: false }),

            // Store (EIN pending items)
            EIN.countDocuments({
                isDeleted: false,
                "items.status": "pending"
            }),
            PGRN.countDocuments({ status: "pending" }),

            // GRN Pending
            Purchase.countDocuments({
                statusFlag: 'pending',
                isDeleted: false
            }),

            // Purchase order convert pending
            PurchaseOrder.countDocuments({
                isDeleted: false,
                status: "new"
            }),

            // Purchase order pending
            PurchaseOrder.countDocuments({
                isDeleted: false,
                TotalAmount: { $gte: 100000 },
                status: { $nin: ['completed', 'cancelled'] }
            }),

            // Customer payment pending
            Invoice.countDocuments({
                isDeleted: false,
                parentInvoice: null,
                status: { $in: ['PARTIALLY_PAID', 'UNPAID'] }
            }),

            // Supplier payment pending
            Purchase.countDocuments({
                isDeleted: false,
                status: { $in: ['partially_paid', 'new'] }
            }),

            // IIR Approval pending
            Iir.countDocuments({
                isDeleted: false,
                approvalStatus: "pending"
            }),

            // Route card pending
            MRIN.countDocuments({ testingFlow: 'pending' }),

            // Accept Tools (combined)
            Tools.countDocuments({ status: "pending" }),
            Assets.countDocuments({ status: "pending" }),
            Machines.countDocuments({ status: "pending" }),
            Instrument.countDocuments({ status: "pending" }),
        ]);

        const totalToolsPending =
            toolsCount + assetsCount + machinesCount + instrumentsCount;

        // -------------- IIR Pending -----------------
        // Get all GRNs
        const grns = await Grn.find({
            isDeleted: false,
            grnNumber: { $exists: true }
        }).select('_id items');

        // Get all IIRs
        const grnIds = grns.map(g => g._id);

        const iirs = await Iir.find({
            grnId: { $in: grnIds },
            isDeleted: false
        }).select('grnId');

        // Map IIR count per GRN
        const iirMap = {};

        iirs.forEach(iir => {
            const key = iir.grnId.toString();
            iirMap[key] = (iirMap[key] || 0) + 1;
        });

        let iirPendingCount = 0;

        // Count pending GRNs
        grns.forEach(grn => {
            const totalProducts = grn.items?.length || 0;
            const createdIirs = iirMap[grn._id.toString()] || 0;

            if (totalProducts > 0 && createdIirs < totalProducts) {
                iirPendingCount++;
            }
        });

        res.status(200).json({
            success: true,
            data: {
                mrinApprovalPending: mrinApprovalCount,
                mrinProductionPending: mrinProductionCount,
                storePending: einCount,
                pgrnPending: pgrnCount,
                grnPending: grnCount,
                orderConvertPending: orderConvertCount,
                purchaseOrderPending: purchaseOrderCount,
                customerPaymentPending: customerPaymentCount,
                supplierPaymentPending: supplierPaymentCount,
                iirApprovalPending: iirApprovalPendingCount,
                routeCardPending: routeCardCount,
                acceptToolsPending: totalToolsPending,
                iirPending: iirPendingCount,
            },
        });
    } catch (error) {
        console.error("Pending count error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch pending counts",
        });
    }
};

const getCurrencyUpdateStatus = async (req, res) => {
    try {
        // First day of the current month
        const startOfCurrentMonth = new Date();
        startOfCurrentMonth.setDate(1);
        startOfCurrentMonth.setHours(0, 0, 0, 0);

        // Check if any currency is older than this month
        const outdatedCurrency = await Currency.findOne({
            isDeleted: false,
            code: { $ne: "INR" },
            updatedAt: { $lt: startOfCurrentMonth }
        });

        const isCurrencyUpToDate = !outdatedCurrency;

        return res.status(200).json({
            success: true,
            message: "Currency update status fetched successfully",
            data: {
                isCurrencyUpToDate
            }
        });

    } catch (error) {
        console.error("Fetch currency status error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch currency status",
            error: error.message
        });
    }
};

module.exports = {
    getNextDocumentId,
    getPendingCounts,
    getCurrencyUpdateStatus
};