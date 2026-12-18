const Invoice = require("@models/Invoice");
const SaleOrder = require('@models/SaleOrder');
const MRIN = require('@models/MRIN');
const EIN = require('@models/EIN');
const Product = require("@models/Product");
const User = require("@models/User");
const Customer = require("@models/Customer");
const Supplier = require("@models/Supplier");
const Purchase = require("@models/Purchase");
const PurchaseOrder = require("@models/PurchaseOrder");
const InvoicePayment = require("@models/InvoicePayment");
const Quotation = require("@models/Quotation");
const SupplierPayment = require("@models/SupplierPayment");
const DebitNote = require("@models/DebitNote");
const getImageUrl = require('@utils/getImageUrl');

const round4 = (num) => Math.round(num * 10000) / 10000;

exports.getDashboard = async (req, res) => {
  try {
    // ---------- COUNTS ----------
    const totalInvoiceCount = await Invoice.countDocuments({isDeleted: false});
    const totalSaleOrderCount = await SaleOrder.countDocuments({isDeleted: false});
    const totalMRINProductionCount = await MRIN.countDocuments({isApproved: true, isElligibleRouteCard: false});
    const totalMRINApprovalCount = await MRIN.countDocuments({isApproved: false});
    const totalTestingFlowCount = await MRIN.countDocuments({testingFlow: 'pending'});
    const totalProductCount = await Product.countDocuments();
    const totalCustomerCount = await Customer.countDocuments({isDeleted: false});
    const totalSupplierCount = await Supplier.countDocuments();

    const baseUrl = process.env.BASE_URL || "http://127.0.0.1:5000";

    // ---------- Stats ----------
    const totalSaleOrder = await SaleOrder.countDocuments({isDeleted: false});
    const totalSaleOrderPendings = await SaleOrder.countDocuments({isDeleted: false, isEligibleMRIN: false});
    const totalSaleOrderCompleted = await SaleOrder.countDocuments({isDeleted: false, isEligibleMRIN: true});

    const totalMRIN = await MRIN.countDocuments({isApproved: true});
    const totalMRINPendings = await MRIN.countDocuments({isApproved: true, isElligibleRouteCard: false});
    const totalMRINCompleted = await MRIN.countDocuments({isApproved: true, isElligibleRouteCard: true});

    const totalRouteCard = await MRIN.countDocuments({isApproved: true, isElligibleRouteCard: true});
    const totalRouteCardPendings = await MRIN.countDocuments({isApproved: true, isElligibleRouteCard: true, testingFlow: 'pending'});
    const totalRouteCardCompleted = await MRIN.countDocuments({isApproved: true, isElligibleRouteCard: true, testingFlow: 'completed'});

    const totalEIN = await EIN.countDocuments({isDeleted: false});
    const totalEINPendings = await EIN.countDocuments({["items.status"]: 'pending'});
    const totalEINCompleted = await EIN.countDocuments({["items.status"]: 'completed'});

    const totalPurchase = await Purchase.countDocuments({isDeleted: false});
    const totalPurchasePendings = await Purchase.countDocuments({isDeleted: false, statusFlag: {$in: ['pending', 'new']}});
    const totalPurchaseCompleted = await Purchase.countDocuments({isDeleted: false, statusFlag: 'completed'});

    const totalPurchaseOrder = await PurchaseOrder.countDocuments({isDeleted: false});
    const totalPurchaseOrderPendings = await PurchaseOrder.countDocuments({isDeleted: false, status: {$in: ['pending', 'new']}});
    const totalPurchaseOrderCompleted = await PurchaseOrder.countDocuments({isDeleted: false, status: 'completed'});

    // ---------- LAST 5 CUSTOMERS ----------
    const lastFiveCustomers = await Customer.find({isDeleted: false})
      .sort({createdAt: -1})
      .limit(5)
      .select("name email phone code status image createdAt")
      .lean();

    const formattedCustomers = lastFiveCustomers.map((c) => ({
      _id: c._id,
      name: c.name,
      code: c.code,
      email: c.email,
      phone: c.phone,
      status: c.status,
      // imageUrl: c.image ? `${baseUrl}/${c.image.replace(/\\/g, "/")}` : "",
      imageUrl: c.image ? getImageUrl(c.image) : "",
      createdAt: c.createdAt,
    }));

    // ---------- LAST 5 SUPPLIERS ----------
    const lastFiveSuppliers = await Supplier.find()
      .sort({createdAt: -1})
      .limit(5)
      .select("supplier_name supplier_email supplier_phone profileImage createdAt")
      .lean();

    const formattedSuppliers = lastFiveSuppliers.map((s) => ({
      _id: s._id,
      name: s.supplier_name.trim(),
      email: s.supplier_email,
      phone: s.supplier_phone || "",
      // profileImageUrl: s.profileImage ? `${baseUrl}/${s.profileImage.replace(/\\/g, "/")}` : "",
      profileImageUrl: s.profileImage ? getImageUrl(s.profileImage) : "",
      createdAt: s.createdAt,
    }));

    // ---------- LAST 5 INVOICES ----------
    const lastFiveInvoices = await Invoice.find({isDeleted: false})
      .sort({createdAt: -1})
      .limit(5)
      .populate("customerId", "name email phone code  image")
      .populate("billTo", "name email code phone image")
      .populate('currencyId', 'symbol')
      .select("invoiceNumber TotalAmount status customerId billTo createdAt")
      .lean();

    console.log(lastFiveInvoices)
    const formattedInvoices = lastFiveInvoices.map((inv) => {
      const party = inv.customerId || inv.billTo;
      return {
        _id: inv._id,
        invoiceNumber: inv.invoiceNumber,
        totalAmount: inv.TotalAmount,
        status: inv.status,
        customer: party
          ? {
            id: party._id,
            name: party.name,
            email: party.email,
            phone: party.phone,
            code: party.code,
            // imageUrl: party.image ? `${baseUrl}/${party.image.replace(/\\/g, "/")}` : "",
            imageUrl: party.image ? getImageUrl(party.image) : "",
          }
          : null,
        currencySymbol: inv.currencyId.symbol,
        createdAt: inv.createdAt,
      };
    });

    // ---------- LAST 5 PURCHASES ----------
    const lastFivePurchases = await Purchase.find({isDeleted: false})
      .sort({createdAt: -1})
      .limit(5)
      .populate({
        path: "billTo",
        select: "supplier_name supplier_email supplier_phone supplier_gst profileImage isDeleted",
        match: {},
        options: {lean: true}
      })
      .populate('currencyId', 'symbol')
      .select("purchaseId totalAmount status billTo createdAt")
      .lean();

    const formattedPurchases = lastFivePurchases.map((p) => ({
      _id: p._id,
      purchaseId: p.purchaseId,
      totalAmount: p.totalAmount,
      status: p.status,
      vendor: p.billTo
        ? {
          id: p.billTo._id,
          name: p.billTo.supplier_name.trim(),
          email: p.billTo.supplier_email,
          phone: p.billTo.supplier_phone,
          // profileImage: p.billTo.profileImage
          //   ? `${baseUrl}/${p.billTo.profileImage.replace(/\\/g, "/")}`
          //   : "",
          profileImage: p.billTo.profileImage
            ? getImageUrl(p.billTo.profileImage)
            : "",
          isDeleted: p.billTo.isDeleted || false, // optional: return deleted status
        }
        : null,
      currencySymbol: p.currencyId.symbol,
      createdAt: p.createdAt,
    }));

    // ---------- LAST 5 PAYMENTS ----------
    const lastFivePayments = await InvoicePayment.find({})
      .sort({createdAt: -1})
      .limit(5)
      .populate({
        path: "invoiceId",
        select: "invoiceNumber TotalAmount currencyId",
        populate: {
          path: "currencyId",
          select: "symbol"
        }
      })
      // .populate("invoiceId", "invoiceNumber TotalAmount")
      .populate("received_by", "firstName lastName email profileImage")
      .populate("payment_method", "name slug")
      .lean();

    const formattedPayments = lastFivePayments.map((pay) => ({
      _id: pay._id,
      amount: pay.amount,
      payment_method: pay.payment_method
        ? {
          id: pay.payment_method._id,
          name: pay.payment_method.name,
          slug: pay.payment_method.slug,
        }
        : null,
      received_on: pay.received_on,
      notes: pay.notes || "",
      invoice: pay.invoiceId
        ? {
          id: pay.invoiceId._id,
          invoiceNumber: pay.invoiceId.invoiceNumber,
          totalAmount: pay.invoiceId.TotalAmount,
          currencySymbol: pay.invoiceId.currencyId?.symbol || "",
        }
        : null,
      received_by: pay.received_by
        ? {
          id: pay.received_by._id,
          name: `${pay.received_by.firstName} ${pay.received_by.lastName || ""}`.trim(),
          email: pay.received_by.email,
          // profileImage: pay.received_by.profileImage
          //   ? `${baseUrl}/${pay.received_by.profileImage.replace(/\\/g, "/")}`
          //   : "",
          profileImage: pay.received_by.profileImage
            ? getImageUrl(pay.received_by.profileImage)
            : "",
        }
        : null,
      createdAt: pay.createdAt,
    }));

    // ---------- SALES KPIs ----------
    const totalSalesAgg = await Invoice.aggregate([
      {$match: {isDeleted: false}},
      {$group: {_id: null, total: {$sum: "$purchaseValue"}}},
    ]);
    const totalSalesAmount = totalSalesAgg.length ? totalSalesAgg[0].total : 0;

    const totalDueAgg = await Invoice.aggregate([
      {$match: {isDeleted: false, status: {$in: ["UNPAID", "OVERDUE", "PARTIALLY_PAID"]}}},
      {$group: {_id: null, total: {$sum: "$purchaseValue"}}},
    ]);
    const totalDueAmount = totalDueAgg.length ? totalDueAgg[0].total : 0;

    const receivedAgg = await InvoicePayment.aggregate([
      {$group: {_id: null, total: {$sum: "$payValue"}}},
    ]);
    const receivedAmount = receivedAgg.length ? receivedAgg[0].total : 0;

    const quotationCount = await Quotation.countDocuments({isDeleted: false});

    // ---------- PURCHASE KPIs ----------
    const totalPurchasesAgg = await Purchase.aggregate([
      {$match: {isDeleted: false}},
      {$group: {_id: null, total: {$sum: "$purchaseValue"}}},
    ]);
    const totalPurchasesAmount = totalPurchasesAgg.length ? totalPurchasesAgg[0].total : 0;

    const totalPaidPurchasesAgg = await SupplierPayment.aggregate([
      {$match: {isDeleted: false}},
      {$group: {_id: null, total: {$sum: "$purchaseValue"}}},
    ]);
    const totalPaidPurchases = totalPaidPurchasesAgg.length ? totalPaidPurchasesAgg[0].total : 0;

    const totalDuePurchasesAgg = await Purchase.aggregate([
      {$match: {isDeleted: false}},
      {$group: {_id: null, total: {$sum: "$balanceAmount"}}},
    ]);
    const totalDuePurchases = totalDuePurchasesAgg.length ? totalDuePurchasesAgg[0].total : 0;

    const debitNoteCount = await DebitNote.countDocuments({isDeleted: false});

    // ---------- GRAPH 1: Top 3 Products by Sales ----------
    const topProducts = await Invoice.aggregate([
      {$match: {isDeleted: false}},

      {$unwind: "$items"},

      {
        $group: {
          _id: "$items.productId",
          totalQty: {$sum: "$items.qty"},
          totalSales: {$sum: "$items.amount"},
        },
      },

      {$sort: {totalQty: -1}},
      {$limit: 5},

      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "product",
        },
      },

      {$unwind: "$product"},

      {
        $project: {
          _id: 0,
          productId: "$product._id",
          name: "$product.name",
          totalQty: 1,
          totalSales: 1,
        },
      },
    ]);

    // ---------- GRAPH 2: Sales & Purchases by Month ----------
    const salesByMonthAgg = await Invoice.aggregate([
      {$match: {isDeleted: false}},
      {
        $group: {
          _id: {$month: "$createdAt"},
          amount: {$sum: "$purchaseValue"},
        },
      },
      {$sort: {"_id": 1}},
    ]);

    const purchasesByMonthAgg = await Purchase.aggregate([
      {$match: {isDeleted: false}},
      {
        $group: {
          _id: {$month: "$createdAt"},
          amount: {$sum: "$purchaseValue"},
        },
      },
      {$sort: {"_id": 1}},
    ]);

    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    const graph2 = monthNames.map((m) => ({
      month: m,
      sales: 0,
      purchases: 0,
    }));

    salesByMonthAgg.forEach((s) => {
      graph2[s._id - 1].sales = round4(s.amount);
    });

    purchasesByMonthAgg.forEach((p) => {
      graph2[p._id - 1].purchases = round4(p.amount);
    });

    // ---------- GRAPH 3: Sales Comparison (Today vs Yesterday) ----------
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);

    const endOfYesterday = new Date(startOfToday.getTime() - 1);

    const todayAgg = await Invoice.aggregate([
      {$match: {isDeleted: false, createdAt: {$gte: startOfToday}}},
      {$group: {_id: null, total: {$sum: "$purchaseValue"}}},
    ]);
    const todaySales = todayAgg.length ? todayAgg[0].total : 0;

    const yesterdayAgg = await Invoice.aggregate([
      {$match: {isDeleted: false, createdAt: {$gte: startOfYesterday, $lte: endOfYesterday}}},
      {$group: {_id: null, total: {$sum: "$purchaseValue"}}},
    ]);
    const yesterdaySales = yesterdayAgg.length ? yesterdayAgg[0].total : 0;

    let trend = "equal";
    let percentChange = 0;
    if (yesterdaySales === 0 && todaySales > 0) {
      trend = "up";
      percentChange = 100;
    } else if (yesterdaySales > 0) {
      const diff = todaySales - yesterdaySales;
      percentChange = Math.round((diff / yesterdaySales) * 100);
      trend = diff > 0 ? "up" : diff < 0 ? "down" : "equal";
    }

    const salesComparison = {
      today: todaySales,
      yesterday: yesterdaySales,
      trend, // "up", "down", "equal"
      percentChange,
    };

    // ---------- RESPONSE ----------
    res.status(200).json({
      success: true,
      message: "Dashboard data retrieved successfully",
      data: {
        totalInvoiceCount,
        totalSaleOrderCount,
        totalMRINProductionCount,
        totalMRINApprovalCount,
        totalTestingFlowCount,
        totalProductCount,
        totalCustomerCount,
        totalSupplierCount,
        lastFiveCustomers: formattedCustomers,
        lastFiveSuppliers: formattedSuppliers,
        lastFiveInvoices: formattedInvoices,
        lastFivePurchases: formattedPurchases,
        lastFivePayments: formattedPayments,
        sales: {
          totalSalesAmount,
          totalDueAmount,
          receivedAmount,
          quotationCount,
        },
        purchases: {
          totalPurchasesAmount,
          totalPaidPurchases,
          totalDuePurchases,
          debitNoteCount,
        },
        graph1: topProducts,
        graph2,
        salesComparison,
        stats: {
          totalSaleOrder,
          totalSaleOrderPendings,
          totalSaleOrderCompleted,
          totalMRIN,
          totalMRINPendings,
          totalMRINCompleted,
          totalRouteCard,
          totalRouteCardPendings,
          totalRouteCardCompleted,
          totalEIN,
          totalEINPendings,
          totalEINCompleted,
          totalPurchase,
          totalPurchasePendings,
          totalPurchaseCompleted,
          totalPurchaseOrder,
          totalPurchaseOrderPendings,
          totalPurchaseOrderCompleted,
        }
      },
    });
  } catch (error) {
    console.error("Error fetching dashboard data:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching dashboard data",
      error: error.message,
    });
  }
};
