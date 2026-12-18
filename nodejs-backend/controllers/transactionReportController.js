const mongoose = require('mongoose');
const Invoice = require('@models/Invoice');
const Product = require('@models/Product');
const InvoicePayment = require('@models/InvoicePayment');
const CreditNote = require('@models/CreditNote');
const Purchase = require('@models/Purchase');
const SupplierPayment = require('@models/SupplierPayment');
const PurchaseOrder = require('@models/PurchaseOrder');
const DebitNote = require('@models/DebitNote');
const Quotation = require('@models/Quotation');

const getInvoiceSalesReport = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate, search } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const now = new Date();

    // --- Build filters dynamically ---
    const filters = { isDeleted: false };

    // Date filter
    if (startDate || endDate) {
      filters.invoiceDate = {};
      if (startDate) filters.invoiceDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filters.invoiceDate.$lte = end;
      }
    }

    // Search filter (invoice number or item name)
    if (search) {
      const regex = new RegExp(search, 'i');
      filters.$or = [{ invoiceNumber: regex }, { 'items.name': regex }];
    }

    // Month ranges
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const startOfPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfPreviousMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    const totalInvoices = await Invoice.countDocuments(filters);

    // Fetch invoices
    const [currentInvoices, previousInvoices, allInvoices] = await Promise.all([
      Invoice.find({
        invoiceDate: { $gte: startOfCurrentMonth, $lte: endOfCurrentMonth },
        isDeleted: false,
      })
        .populate('items.id', 'name code selling_price category product_image')
        .populate('billTo', 'name email phone image'),

      Invoice.find({
        invoiceDate: { $gte: startOfPreviousMonth, $lte: endOfPreviousMonth },
        isDeleted: false,
      })
        .populate('items.id', 'name code selling_price category product_image')
        .populate('billTo', 'name email phone image'),

      Invoice.find(filters)
        .populate('items.id', 'name code selling_price category product_image')
        .populate('billTo', 'name email phone image')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
    ]);

    // Process invoices helper
    const processInvoices = async (invoices) => {
      const report = [];
      const productMap = {};
      let totalRevenue = 0;

      for (const invoice of invoices) {
        let invoiceRevenue = 0;

        invoice.items.forEach(item => {
          const product = item.id;
          const qty = item.qty || 0;
          const revenue = item.amount || (qty * (item.rate || 0));
          invoiceRevenue += revenue;
          totalRevenue += revenue;

          if (product) {
            if (!productMap[product._id]) {
              productMap[product._id] = {
                _id: product._id,
                name: product.name,
                sku: product.code,
                category: product.category?.name || '-',
                sellingPrice: product.selling_price,
                image: product.product_image
                  ? `${process.env.BASE_URL}${product.product_image}`
                  : '',
                soldQuantity: 0,
                revenue: 0
              };
            }
            productMap[product._id].soldQuantity += qty;
            productMap[product._id].revenue += revenue;
          }
        });

        // Payments
        const payments = await InvoicePayment.find({ invoiceId: invoice._id });
        const paidAmount = payments.reduce((sum, p) => sum + p.amount, 0);
        const paymentModes = [...new Set(payments.map(p => p.payment_method))];

        // Status
        let status = 'UNPAID';
        if (paidAmount >= invoice.TotalAmount) status = 'PAID';
        else if (paidAmount > 0) status = 'PARTIALLY_PAID';

        report.push({
          invoiceId: invoice._id,
          invoiceNumber: invoice.invoiceNumber,
          customer: {
            name: invoice.billTo?.name || '-',
            email: invoice.billTo?.email || '',
            phone: invoice.billTo?.phone || '',
            image: invoice.billTo?.image
              ? `${process.env.BASE_URL}/${invoice.billTo.image}`
              : ''
          },
          amount: invoice.TotalAmount || 0,
          paidAmount,
          remainingBalance: (invoice.TotalAmount || 0) - paidAmount,
          paymentModes,
          createdAt: invoice.createdAt,
          status,
          invoiceDate: invoice.invoiceDate,
          revenue: invoiceRevenue,
          products: invoice.items.map(item => ({
            _id: item.id?._id || null,
            name: item.id?.name || '-',
            sku: item.id?.code || '-',
            sellingPrice: item.id?.selling_price || 0,
            categoryName: item.id?.category?.name || '-',
            soldQuantity: item.qty || 0,
            revenue: item.amount || (item.qty * (item.rate || 0)) || 0,
            image: item.id?.product_image
              ? `${process.env.BASE_URL}${item.id.product_image}`
              : '',
          }))
        });
      }

      return { report, totalRevenue, productMap };
    };

    const { report: currentReport, totalRevenue: currentTotal, productMap: currentProducts } =
      await processInvoices(currentInvoices);
    const { report: previousReport, totalRevenue: previousTotal, productMap: previousProducts } =
      await processInvoices(previousInvoices);
    const { report: allReport } = await processInvoices(allInvoices);

    const getBestSelling = (products) => {
      const productArray = Object.values(products);
      if (!productArray.length) return { name: '-', soldQuantity: 0 };
      return productArray.reduce((max, p) => (p.soldQuantity > max.soldQuantity ? p : max));
    };

    const bestCurrent = getBestSelling(currentProducts);
    const bestPrevious = getBestSelling(previousProducts);

    const calculateChange = (previous, current) => {
      if (previous === 0 && current === 0) return { change: '0%', trend: 'equal' };
      if (previous === 0) return { change: '100%', trend: 'up' };
      const change = (((current - previous) / previous) * 100).toFixed(0);
      return {
        change: Number(change),
        trend: current > previous ? 'up' : current < previous ? 'down' : 'equal',
      };
    };

    res.status(200).json({
      success: true,
      message: 'Invoice sales report fetched successfully',
      data: {
        TotalRevenue: {
          currentMonthAmount: currentTotal,
          previousMonthAmount: previousTotal,
          ...calculateChange(previousTotal, currentTotal),
        },
        ActiveInvoices: {
          currentMonthCount: currentInvoices.length,
          previousMonthCount: previousInvoices.length,
          ...calculateChange(previousInvoices.length, currentInvoices.length),
        },
        BestSellingProduct: {
          name: bestCurrent.name,
          currentMonthQty: bestCurrent.soldQuantity || 0,
          previousMonthQty: bestPrevious.soldQuantity || 0,
          ...calculateChange(bestPrevious.soldQuantity || 0, bestCurrent.soldQuantity || 0),
        }
      },
      records: allReport,
      filters: {
        startDate: startDate || null,
        endDate: endDate || null,
        search: search || null
      },
      pagination: {
        total: totalInvoices,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(totalInvoices / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching invoice sales report:', error);
    return res.status(500).json({ message: 'Error generating report', error: error.message });
  }
};

const getCreditNoteSalesReport = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const now = new Date();

    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const startOfPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfPreviousMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    const totalCreditNotes = await CreditNote.countDocuments({ isDeleted: false });

    const [currentNotes, previousNotes, allNotes] = await Promise.all([
      CreditNote.find({
        creditNoteDate: { $gte: startOfCurrentMonth, $lte: endOfCurrentMonth },
        isDeleted: false
      })
        .populate('items.id', 'name code selling_price category product_image')
        .populate('billTo', 'name email phone image')
        .sort({ createdAt: -1 }),

      CreditNote.find({
        creditNoteDate: { $gte: startOfPreviousMonth, $lte: endOfPreviousMonth },
        isDeleted: false
      })
        .populate('items.id', 'name code selling_price category product_image')
        .populate('billTo', 'name email phone image'),

      CreditNote.find({ isDeleted: false })
        .populate('items.id', 'name code selling_price category product_image')
        .populate('billTo', 'name email phone image')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
    ]);

    const processCreditNotes = (notes) => {
      const report = [];
      const productMap = {};
      let totalRefund = 0;

      for (const note of notes) {
        const noteRefund = note.totalAmount || 0;
        totalRefund += noteRefund;

        note.items.forEach(item => {
          const product = item.id;
          const qty = item.qty || 0;
          const amount = item.amount || (qty * (item.rate || 0));

          if (product) {
            if (!productMap[product._id]) {
              productMap[product._id] = {
                _id: product._id,
                name: product.name,
                sku: product.code,
                category: product.category?.name || '-',
                sellingPrice: product.selling_price,
                image: product.product_image ? `${process.env.BASE_URL}${product.product_image}` : '',
                returnedQuantity: 0,
                refundAmount: 0
              };
            }
            productMap[product._id].returnedQuantity += qty;
            productMap[product._id].refundAmount += amount;
          }
        });

        report.push({
          creditNoteId: note._id,
          creditNoteNumber: note.creditNoteNumber,
          customer: {
            name: note.billTo?.name || '-',
            email: note.billTo?.email || '',
            phone: note.billTo?.phone || '',
            image: note.billTo?.image ? `${process.env.BASE_URL}/${note.billTo.image}` : ''
          },
          refundAmount: note.totalAmount || 0,
          reason: note.reason,
          status: note.status,
          creditNoteDate: note.creditNoteDate,
          createdAt: note.createdAt,
          items: note.items.map(item => ({
            _id: item.id?._id || null,
            name: item.id?.name || item.name,
            sku: item.id?.code || '-',
            sellingPrice: item.id?.selling_price || 0,
            categoryName: item.id?.category?.name || '-',
            returnedQuantity: item.qty || 0,
            refundAmount: item.amount || (item.qty * (item.rate || 0)) || 0,
            image: item.id?.product_image ? `${process.env.BASE_URL}${item.id.product_image}` : ''
          }))
        });
      }

      return { report, totalRefund, productMap };
    };

    const { report: currentReport, totalRefund: currentTotalRefund, productMap: currentProducts } = processCreditNotes(currentNotes);
    const { report: previousReport, totalRefund: previousTotalRefund, productMap: previousProducts } = processCreditNotes(previousNotes);
    const { report: allReport } = processCreditNotes(allNotes);

    const getMostReturned = (products) => {
      const productArray = Object.values(products);
      if (!productArray.length) return { name: '-', returnedQuantity: 0 };
      return productArray.reduce((max, p) => (p.returnedQuantity > max.returnedQuantity ? p : max));
    };

    const bestCurrent = getMostReturned(currentProducts);
    const bestPrevious = getMostReturned(previousProducts);

    const calculateChange = (previous, current) => {
      if (previous === 0 && current === 0) return { change: '0%', trend: 'equal' };
      if (previous === 0) return { change: '100%', trend: 'up' };
      const change = (((current - previous) / previous) * 100).toFixed(0);
      return { 
        change: Number(change), 
        trend: current > previous ? 'up' : current < previous ? 'down' : 'equal' 
      };
    };

    return res.status(200).json({
      success: true,
      message: 'Credit note sales return report fetched successfully',
      data: {
        TotalRefund: {
          currentMonthAmount: currentTotalRefund,
          previousMonthAmount: previousTotalRefund,
          ...calculateChange(previousTotalRefund, currentTotalRefund)
        },
        ActiveCreditNotes: {
          currentMonthCount: currentNotes.length,
          previousMonthCount: previousNotes.length,
          ...calculateChange(previousNotes.length, currentNotes.length)
        },
        MostReturnedProduct: {
          name: bestCurrent.name,
          currentMonthQty: bestCurrent.returnedQuantity || 0,
          previousMonthQty: bestPrevious.returnedQuantity || 0,
          ...calculateChange(bestPrevious.returnedQuantity || 0, bestCurrent.returnedQuantity || 0)
        }
      },
      records: allReport,
      pagination: {
        total: totalCreditNotes,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(totalCreditNotes / limit)
      }
    });

  } catch (error) {
    console.error('Error fetching credit note sales return report:', error);
    return res.status(500).json({ message: 'Error generating report', error: error.message });
  }
};


const getPurchaseReport = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate, search } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const now = new Date();

    // Build filters dynamically
    const filters = { isDeleted: false };

    // Date range filter
    if (startDate || endDate) {
      filters.purchaseDate = {};
      if (startDate) filters.purchaseDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filters.purchaseDate.$lte = end;
      }
    }

    // Search filter
    if (search) {
      const regex = new RegExp(search, 'i');
      filters.$or = [{ purchaseId: regex }, { 'items.name': regex }];
    }

    // Count purchases for pagination
    const totalPurchases = await Purchase.countDocuments(filters);

    // Get month ranges
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfCurrentMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0,
      23,
      59,
      59,
      999
    );
    const startOfPreviousMonth = new Date(
      now.getFullYear(),
      now.getMonth() - 1,
      1
    );
    const endOfPreviousMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      0,
      23,
      59,
      59,
      999
    );

    // Fetch data in parallel
    const [currentPurchases, previousPurchases, allPurchases] =
      await Promise.all([
        Purchase.find({
          purchaseDate: { $gte: startOfCurrentMonth, $lte: endOfCurrentMonth },
          isDeleted: false,
        })
          .populate('vendorId', 'firstName lastName email phone profileImage')
          .populate('items.id', 'name code category product_image')
          .sort({ createdAt: -1 }),

        Purchase.find({
          purchaseDate: { $gte: startOfPreviousMonth, $lte: endOfPreviousMonth },
          isDeleted: false,
        })
          .populate('vendorId', 'firstName lastName email phone profileImage')
          .populate('items.id', 'name code category product_image'),

        Purchase.find(filters)
          .populate('vendorId', 'firstName lastName email phone profileImage')
          .populate('items.id', 'name code category product_image')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(Number(limit)),
      ]);

    // Helper to process purchases
    const processPurchases = async (purchases) => {
      const report = [];
      const supplierMap = {};
      const productMap = {};
      let totalAmount = 0;

      for (const purchase of purchases) {
        totalAmount += purchase.totalAmount;

        // Aggregate supplier totals
        if (purchase.vendorId) {
          const supplierId = purchase.vendorId._id.toString();
          if (!supplierMap[supplierId]) {
            supplierMap[supplierId] = {
              _id: supplierId,
              name: `${purchase.vendorId.firstName || ''} ${
                purchase.vendorId.lastName || ''
              }`.trim(),
              email: purchase.vendorId.email || null,
              phone: purchase.vendorId.phone || null,
              totalAmount: 0,
            };
          }
          supplierMap[supplierId].totalAmount += purchase.totalAmount;
        }

        // Aggregate product totals
        purchase.items.forEach((item) => {
          const product = item.id;
          if (product) {
            const productId = product._id.toString();
            if (!productMap[productId]) {
              productMap[productId] = {
                _id: productId,
                name: product.name,
                sku: product.code,
                category: product.category?.name || '-',
                quantity: 0,
                totalAmount: 0,
                image: product.product_image
                  ? `${process.env.BASE_URL}${product.product_image}`
                  : '',
              };
            }
            productMap[productId].quantity += item.qty || 0;
            productMap[productId].totalAmount += item.amount || 0;
          }
        });

        const payments = await SupplierPayment.find({
          purchaseId: purchase._id,
          isDeleted: false,
        });

        const paidAmount = payments.reduce(
          (sum, p) => sum + (p.paidAmount || 0),
          0
        );
        const balance = purchase.totalAmount - paidAmount;

        let status = 'UNPAID';
        if (paidAmount >= purchase.totalAmount) status = 'PAID';
        else if (paidAmount > 0) status = 'PARTIALLY_PAID';

        report.push({
          purchaseId: purchase.purchaseId,
          vendor: purchase.vendorId
            ? {
                name: `${purchase.vendorId.firstName || ''} ${
                  purchase.vendorId.lastName || ''
                }`.trim(),
                email: purchase.vendorId.email,
                phone: purchase.vendorId.phone,
                image: purchase.vendorId.profileImage
                  ? `${process.env.BASE_URL}/${purchase.vendorId.profileImage}`
                  : ``,
              }
            : null,
          totalAmount: purchase.totalAmount,
          paidAmount,
          balance,
          status,
          purchaseDate: purchase.purchaseDate,
          items: purchase.items.map((item) => ({
            name: item.name,
            sku: item.id?.code || '-',
            quantity: item.qty || 0,
            amount: item.amount || 0,
            image: item.id?.product_image
              ? `${process.env.BASE_URL}${item.id.product_image}`
              : '',
          })),
        });
      }

      return { report, totalAmount, supplierMap, productMap };
    };

    // Process data
    const { report: currentReport } = await processPurchases(currentPurchases);
    const { report: allReport } = await processPurchases(allPurchases);

    // Build response
    const responseData = {
      totalPurchases: 
        {
          count: totalPurchases,
          totalAmount: allPurchases.reduce(
            (sum, purchase) => sum + purchase.totalAmount,
            0
          ),
        },
    
      completedOrders:
        {
          count: allPurchases.filter(
            (p) => p.status.toLowerCase() === 'paid'
          ).length,
          totalAmount: allPurchases
            .filter((p) => p.status.toLowerCase() === 'paid')
            .reduce((sum, purchase) => sum + purchase.totalAmount, 0),
        },
      
      cancelledOrders: 
        {
          count: allPurchases.filter(
            (p) => p.status.toLowerCase() === 'cancelled'
          ).length,
          totalAmount: allPurchases
            .filter((p) => p.status.toLowerCase() === 'cancelled')
            .reduce((sum, purchase) => sum + purchase.totalAmount, 0),
        },
      
      pendingOrders:
        {
          count: allPurchases.filter((p) =>
            ['unpaid', 'partially_paid'].includes(p.status.toLowerCase())
          ).length,
          totalAmount: allPurchases
            .filter((p) =>
              ['unpaid', 'partially_paid'].includes(p.status.toLowerCase())
            )
            .reduce((sum, purchase) => sum + purchase.totalAmount, 0),
        },
      
    };

    res.status(200).json({
      success: true,
      message: 'Purchase report fetched successfully',
      data: responseData,
      records: allReport,
      filters: {
        startDate: startDate || null,
        endDate: endDate || null,
        search: search || null,
      },
      pagination: {
        total: totalPurchases,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(totalPurchases / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching purchase report:', error);
    res.status(500).json({
      message: 'Error generating purchase report',
      error: error.message,
    });
  }
};


const getPurchaseOrderReport = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate, search } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const now = new Date();

    // --- Build filters dynamically ---
    const filters = { isDeleted: false };

    // Date range filter
    if (startDate || endDate) {
      filters.purchaseOrderDate = {};
      if (startDate) filters.purchaseOrderDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filters.purchaseOrderDate.$lte = end;
      }
    }

    // Search filter
    if (search) {
      const regex = new RegExp(search, "i");
      filters.$or = [{ purchaseOrderId: regex }, { "items.name": regex }];
    }

    // Count for pagination
    const totalOrders = await PurchaseOrder.countDocuments(filters);

    // Date ranges for current and previous month
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfCurrentMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0,
      23,
      59,
      59,
      999
    );
    const startOfPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfPreviousMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      0,
      23,
      59,
      59,
      999
    );

    // --- Fetch orders in parallel ---
    const [currentOrders, previousOrders, allOrders] = await Promise.all([
      PurchaseOrder.find({
        purchaseOrderDate: { $gte: startOfCurrentMonth, $lte: endOfCurrentMonth },
        isDeleted: false,
      })
        .populate("billTo", "firstName lastName email phone profileImage") // vendor is billTo
        .populate("items.id", "name code category product_image")
        .sort({ createdAt: -1 }),

      PurchaseOrder.find({
        purchaseOrderDate: { $gte: startOfPreviousMonth, $lte: endOfPreviousMonth },
        isDeleted: false,
      })
        .populate("billTo", "firstName lastName email phone profileImage")
        .populate("items.id", "name code category product_image"),

      PurchaseOrder.find(filters)
        .populate("billTo", "firstName lastName email phone profileImage")
        .populate("items.id", "name code category product_image")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
    ]);

    // --- Helper function to process orders ---
    const processOrders = (orders) => {
      const report = [];
      const supplierMap = {};
      const productMap = {};
      let totalAmount = 0;

      orders.forEach((order) => {
        totalAmount += order.TotalAmount;

        // Supplier aggregation (billTo)
        if (order.billTo) {
          const supplierId = order.billTo._id.toString();
          if (!supplierMap[supplierId]) {
            supplierMap[supplierId] = {
              _id: supplierId,
              name: `${order.billTo.firstName || ""} ${order.billTo.lastName || ""}`.trim(),
              email: order.billTo.email || null,
              phone: order.billTo.phone || null,
              totalAmount: 0,
            };
          }
          supplierMap[supplierId].totalAmount += order.TotalAmount;
        }

        // Product aggregation
        order.items.forEach((item) => {
          const product = item.id;
          if (product) {
            const productId = product._id.toString();
            if (!productMap[productId]) {
              productMap[productId] = {
                _id: productId,
                name: product.name,
                sku: product.code,
                category: product.category?.name || "-",
                quantity: 0,
                totalAmount: 0,
                image: product.product_image
                  ? `${process.env.BASE_URL}${product.product_image}`
                  : "",
              };
            }
            productMap[productId].quantity += item.qty || 0;
            productMap[productId].totalAmount += item.amount || 0;
          }
        });

        // Report entry
        report.push({
          purchaseOrderId: order.purchaseOrderId,
          vendor: order.billTo
            ? {
                name: `${order.billTo.firstName || ""} ${order.billTo.lastName || ""}`.trim(),
                email: order.billTo.email,
                phone: order.billTo.phone,
                image: order.billTo.profileImage
                  ? `${process.env.BASE_URL}/${order.billTo.profileImage}`
                  : ``,
              }
            : null,
          totalAmount: order.TotalAmount,
          status: order.status,
          purchaseOrderDate: order.purchaseOrderDate,
          items: order.items.map((item) => ({
            name: item.name,
            sku: item.id?.code || "-",
            quantity: item.qty || 0,
            amount: item.amount || 0,
            image: item.id?.product_image
              ? `${process.env.BASE_URL}${item.id.product_image}`
              : "",
          })),
        });
      });

      return { report, totalAmount, supplierMap, productMap };
    };

    // --- Process results ---
    const { report: currentReport } = processOrders(currentOrders);
    const { report: allReport } = processOrders(allOrders);

    // --- Build response like getPurchaseReport ---
    const responseData = {
      totalOrders: {
        count: totalOrders,
        totalAmount: allOrders.reduce(
          (sum, order) => sum + order.TotalAmount,
          0
        ),
      },

      completedOrders: {
        count: allOrders.filter((o) => o.status.toLowerCase() === "completed")
          .length,
        totalAmount: allOrders
          .filter((o) => o.status.toLowerCase() === "completed")
          .reduce((sum, order) => sum + order.TotalAmount, 0),
      },

      cancelledOrders: {
        count: allOrders.filter((o) => o.status.toLowerCase() === "cancelled")
          .length,
        totalAmount: allOrders
          .filter((o) => o.status.toLowerCase() === "cancelled")
          .reduce((sum, order) => sum + order.TotalAmount, 0),
      },

      pendingOrders: {
        count: allOrders.filter((o) =>
          ["pending", "new"].includes(o.status.toLowerCase())
        ).length,
        totalAmount: allOrders
          .filter((o) =>
            ["pending", "new"].includes(o.status.toLowerCase())
          )
          .reduce((sum, order) => sum + order.TotalAmount, 0),
      },
    };

    res.status(200).json({
      success: true,
      message: "Purchase order report fetched successfully",
      data: responseData,
      records: allReport,
      filters: {
        startDate: startDate || null,
        endDate: endDate || null,
        search: search || null,
      },
      pagination: {
        total: totalOrders,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(totalOrders / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching purchase order report:", error);
    res.status(500).json({
      message: "Error generating purchase order report",
      error: error.message,
    });
  }
};


const getDebitNoteReport = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate, search } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const now = new Date();

    // --- Build filters dynamically ---
    const filters = { isDeleted: false };

    // Date range filter
    if (startDate || endDate) {
      filters.debitNoteDate = {};
      if (startDate) filters.debitNoteDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filters.debitNoteDate.$lte = end;
      }
    }

    // Search filter
    if (search) {
      const regex = new RegExp(search, "i");
      filters.$or = [{ debitNoteId: regex }, { "items.name": regex }];
    }

    // Total count for pagination
    const totalAllNotes = await DebitNote.countDocuments(filters);

    // --- Month ranges (for trend comparisons) ---
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfCurrentMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0,
      23,
      59,
      59,
      999
    );
    const startOfPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfPreviousMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      0,
      23,
      59,
      59,
      999
    );

    // --- Fetch debit notes ---
    const [currentNotes, previousNotes, allNotesPaginated, allNotes] =
      await Promise.all([
        // Current month
        DebitNote.find({
          debitNoteDate: { $gte: startOfCurrentMonth, $lte: endOfCurrentMonth },
          isDeleted: false,
        })
          .populate("vendorId", "firstName lastName email phone profileImage")
          .populate("items.id", "name code category product_image"),

        // Previous month
        DebitNote.find({
          debitNoteDate: { $gte: startOfPreviousMonth, $lte: endOfPreviousMonth },
          isDeleted: false,
        })
          .populate("vendorId", "firstName lastName email phone profileImage")
          .populate("items.id", "name code category product_image"),

        // Paginated with filters
        DebitNote.find(filters)
          .populate("vendorId", "firstName lastName email phone profileImage")
          .populate("items.id", "name code category product_image")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(Number(limit)),

        // All filtered
        DebitNote.find(filters),
      ]);

    // --- Helper to process debit notes ---
    const processNotes = (notes) => {
      const report = [];
      const vendorMap = {};
      const productMap = {};
      let totalAmount = 0;

      notes.forEach((note) => {
        totalAmount += note.totalAmount;

        // Vendor aggregation
        if (note.vendorId) {
          const vendorId = note.vendorId._id.toString();
          if (!vendorMap[vendorId]) {
            vendorMap[vendorId] = {
              _id: vendorId,
              name: `${note.vendorId.firstName || ""} ${
                note.vendorId.lastName || ""
              }`.trim(),
              email: note.vendorId.email || null,
              phone: note.vendorId.phone || null,
              image: note.vendorId.profileImage || null,
              totalAmount: 0,
            };
          }
          vendorMap[vendorId].totalAmount += note.totalAmount;
        }

        // Product aggregation
        note.items.forEach((item) => {
          const product = item.id;
          if (product) {
            const productId = product._id.toString();
            if (!productMap[productId]) {
              productMap[productId] = {
                _id: productId,
                name: product.name,
                sku: product.code,
                category: product.category?.name || "-",
                quantity: 0,
                totalAmount: 0,
                image: product.product_image
                  ? `${process.env.BASE_URL}${product.product_image}`
                  : "",
              };
            }
            productMap[productId].quantity += item.qty || 0;
            productMap[productId].totalAmount += item.amount || 0;
          }
        });

        // Report row
        report.push({
          Id: note._id,
          debitNoteId: note.debitNoteId,
          vendor: note.vendorId
            ? {
                name: `${note.vendorId.firstName || ""} ${
                  note.vendorId.lastName || ""
                }`.trim(),
                email: note.vendorId.email,
                phone: note.vendorId.phone,
                image: note.vendorId.profileImage
                  ? `${process.env.BASE_URL}/${note.vendorId.profileImage}`
                  : ``,
              }
            : null,
          totalAmount: note.totalAmount,
          status: note.status,
          debitNoteDate: note.debitNoteDate,
          items: note.items.map((item) => ({
            name: item.name,
            sku: item.id?.code || "-",
            quantity: item.qty || 0,
            amount: item.amount || 0,
            image: item.id?.product_image
              ? `${process.env.BASE_URL}${item.id.product_image}`
              : "",
          })),
        });
      });

      return { report, totalAmount, vendorMap, productMap };
    };

    // --- Process results ---
    const { totalAmount: currentTotal, vendorMap: currentVendors, productMap: currentProducts } =
      processNotes(currentNotes);
    const { totalAmount: previousTotal } = processNotes(previousNotes);
    const { report: allNotesReport } = processNotes(allNotesPaginated);
    const { totalAmount: allFilteredTotal } = processNotes(allNotes);

    // --- Calculate % change ---
    const calculateChange = (previous, current) => {
      if (previous === 0 && current === 0) return { change: "0%", trend: "equal" };
      if (previous === 0) return { change: "100%", trend: "up" };
      const change = (((current - previous) / previous) * 100).toFixed(0);
      return {
        change: Number(change),
        trend: current > previous ? "up" : current < previous ? "down" : "equal",
      };
    };

    // Best vendor/product for current month
    const bestVendor = Object.values(currentVendors).reduce(
      (max, v) => (v.totalAmount > max.totalAmount ? v : max),
      { totalAmount: 0 }
    );
    const bestProduct = Object.values(currentProducts).reduce(
      (max, p) => (p.quantity > max.quantity ? p : max),
      { quantity: 0 }
    );

    // --- Build response ---
    res.status(200).json({
      success: true,
      message: "Debit note report fetched successfully",
      data: {
        TotalDebit: {
          currentMonthAmount: currentTotal,
          previousMonthAmount: previousTotal,
          allFilteredAmount: allFilteredTotal, // <-- now reflects filters
          ...calculateChange(previousTotal, currentTotal),
        },
        ActiveDebitNotes: {
          currentMonthCount: currentNotes.length,
          previousMonthCount: previousNotes.length,
          ...calculateChange(previousNotes.length, currentNotes.length),
        },
        BestVendor: {
          name: bestVendor.name || "-",
          currentMonthAmount: bestVendor.totalAmount || 0,
        },
        BestProduct: {
          name: bestProduct.name || "-",
          currentMonthQty: bestProduct.quantity || 0,
        },
      },
      records: allNotesReport,
      filters: {
        startDate: startDate || null,
        endDate: endDate || null,
        search: search || null,
      },
      pagination: {
        total: totalAllNotes,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(totalAllNotes / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching debit note report:", error);
    res.status(500).json({
      message: "Error generating debit note report",
      error: error.message,
    });
  }
};


const getQuotationSalesReport = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate, search } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const now = new Date();

    // --- Build filters dynamically ---
    const filters = { isDeleted: false };

    // Date filter
    if (startDate || endDate) {
      filters.quotationDate = {};
      if (startDate) filters.quotationDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filters.quotationDate.$lte = end;
      }
    }

    // Search filter
    if (search) {
      const regex = new RegExp(search, 'i');
      filters.$or = [{ quotationId: regex }, { 'items.name': regex }];
    }

    // --- Month ranges ---
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const startOfPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfPreviousMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    const totalQuotations = await Quotation.countDocuments(filters);

    // --- Fetch quotations ---
    const [currentQuotations, previousQuotations, allQuotations] = await Promise.all([
      Quotation.find({
        quotationDate: { $gte: startOfCurrentMonth, $lte: endOfCurrentMonth },
        isDeleted: false,
      })
        .populate('billTo', 'name email phone image')
        .populate('items.id', 'name code category product_image'),

      Quotation.find({
        quotationDate: { $gte: startOfPreviousMonth, $lte: endOfPreviousMonth },
        isDeleted: false,
      })
        .populate('billTo', 'name email phone image')
        .populate('items.id', 'name code category product_image'),

      Quotation.find(filters)
        .populate('billTo', 'name email phone image')
        .populate('items.id', 'name code category product_image')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
    ]);

    // --- Helper function ---
    const processQuotations = (quotations) => {
      const report = [];
      const customerMap = {};
      const productMap = {};
      let totalAmount = 0;

      quotations.forEach((quotation) => {
        totalAmount += quotation.TotalAmount || 0;

        // Aggregate customers (billTo)
        if (quotation.billTo) {
          const customerId = quotation.billTo._id.toString();
          if (!customerMap[customerId]) {
            customerMap[customerId] = {
              _id: customerId,
              name: quotation.billTo.name || '-',
              email: quotation.billTo.email || '',
              phone: quotation.billTo.phone || '',
              totalAmount: 0,
            };
          }
          customerMap[customerId].totalAmount += quotation.TotalAmount || 0;
        }

        // Aggregate products
        quotation.items.forEach((item) => {
          const product = item.id;
          if (product) {
            const productId = product._id.toString();
            if (!productMap[productId]) {
              productMap[productId] = {
                _id: productId,
                name: product.name,
                sku: product.code,
                category: product.category?.name || '-',
                quantity: 0,
                totalAmount: 0,
                image: product.product_image
                  ? `${process.env.BASE_URL}${product.product_image}`
                  : '',
              };
            }
            productMap[productId].quantity += item.qty || 0;
            productMap[productId].totalAmount += item.amount || 0;
          }
        });

        // Add formatted record
        report.push({
          quotationId: quotation.quotationId,
          customer: quotation.billTo
            ? {
                name: quotation.billTo.name,
                email: quotation.billTo.email,
                phone: quotation.billTo.phone,
                image: quotation.billTo.image
                  ? `${process.env.BASE_URL}/${quotation.billTo.image}`
                  : '',
              }
            : null,
          totalAmount: quotation.TotalAmount,
          status: quotation.status,
          quotationDate: quotation.quotationDate,
          expiryDate: quotation.expiryDate,
          items: quotation.items.map((item) => ({
            name: item.name,
            sku: item.id?.code || '-',
            quantity: item.qty || 0,
            amount: item.amount || 0,
            image: item.id?.product_image
              ? `${process.env.BASE_URL}${item.id.product_image}`
              : '',
          })),
        });
      });

      return { report, totalAmount, customerMap, productMap };
    };

    const calculateChange = (previous, current) => {
      if (previous === 0 && current === 0) return { percentage: 0, ratio: 'equal' };
      if (previous === 0) return { percentage: 100, ratio: 'up' };
      const percentage = (((current - previous) / previous) * 100).toFixed(0);
      return {
        percentage: Number(percentage),
        ratio: current > previous ? 'up' : current < previous ? 'down' : 'equal',
      };
    };

    const { report: currentReport, totalAmount: currentTotal } = processQuotations(currentQuotations);
    const { totalAmount: previousTotal } = processQuotations(previousQuotations);
    const { report: allReport } = processQuotations(allQuotations);

    // Status counts
    const getStatusCount = (quotations, status) =>
      quotations.filter((q) => q.status === status).length;

    const stats = {
      total: {
        current: currentTotal,
        previous: previousTotal,
        ...calculateChange(previousTotal, currentTotal),
      },
      pending: {
        current: getStatusCount(currentQuotations, 'pending'),
        previous: getStatusCount(previousQuotations, 'pending'),
        ...calculateChange(
          getStatusCount(previousQuotations, 'pending'),
          getStatusCount(currentQuotations, 'pending')
        ),
      },
      completed: {
        current: getStatusCount(currentQuotations, 'completed'),
        previous: getStatusCount(previousQuotations, 'completed'),
        ...calculateChange(
          getStatusCount(previousQuotations, 'completed'),
          getStatusCount(currentQuotations, 'completed')
        ),
      },
      cancelled: {
        current: getStatusCount(currentQuotations, 'cancelled'),
        previous: getStatusCount(previousQuotations, 'cancelled'),
        ...calculateChange(
          getStatusCount(previousQuotations, 'cancelled'),
          getStatusCount(currentQuotations, 'cancelled')
        ),
      },
    };

    res.status(200).json({
      success: true,
      message: 'Quotation sales report fetched successfully',
      data: stats,
      records: allReport,
      filters: {
        startDate: startDate || null,
        endDate: endDate || null,
        search: search || null,
      },
      pagination: {
        total: totalQuotations,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(totalQuotations / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching quotation sales report:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating quotation sales report',
      error: error.message,
    });
  }
};


module.exports = { 
    getInvoiceSalesReport,
    getCreditNoteSalesReport,
    getPurchaseReport,
    getPurchaseOrderReport,
    getDebitNoteReport,
    getQuotationSalesReport

 };
