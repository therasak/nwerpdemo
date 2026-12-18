const mongoose = require("mongoose");
const Purchase = require("@models/Purchase");
const Grn = require("@models/Grn");
const QualityTestLog = require("@models/QualityTestLog");

// Get all purchases
const getAllPurchases = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search = "",
      vendorId,
      startDate,
      endDate,
      paymentMode,
    } = req.query;

    const skip = (page - 1) * limit;

    // Build query
    const query = {
      isDeleted: false,
      grnNumber: { $exists: true, $ne: null },
    };

    // Add status filter
    if (
      status &&
      ["pending", "completed", "cancelled", "partially_paid", "paid"].includes(
        status,
      )
    ) {
      query.status = status;
    }

    // Add vendor filter
    if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
      query.vendorId = vendorId;
    }

    // Add payment mode filter
    if (paymentMode) {
      query.paymentMode = { $exists: true, $ne: null };
    }

    // Add date range filter
    if (startDate || endDate) {
      query.purchaseDate = {};
      if (startDate) {
        query.purchaseDate.$gte = new Date(startDate);
      }
      if (endDate) {
        query.purchaseDate.$lte = new Date(endDate);
      }
    }

    // Add search filter
    if (search) {
      query.$or = [
        { purchaseId: { $regex: search, $options: "i" } },
        { purchaseOrderId: { $regex: search, $options: "i" } },
        { referenceNo: { $regex: search, $options: "i" } },
        { notes: { $regex: search, $options: "i" } },
      ];
    }

    // Get total count
    const total = await Grn.countDocuments(query);

    // Build base query
    let purchaseQuery = Grn.find(query)
      .populate("vendorId", "firstName lastName email phone")
      .populate("userId", "firstName lastName email")
      .populate("billFrom", "firstName lastName email profileImage phone")
      .populate("billTo", "firstName lastName email profileImage phone")
      .populate({
        path: "bank",
        model: "BankDetail",
        select: "bankName accountNumber accountHoldername IFSCCode",
      })
      .sort({ createdAt: -1 }) // Changed from purchaseDate to createdAt for descending order
      .skip(skip)
      .limit(Number(limit));

    // Conditionally populate paymentMode only when paymentMode filter is applied
    if (paymentMode) {
      purchaseQuery = purchaseQuery.populate({
        path: "paymentMode",
        model: "PaymentMode",
        select: "name slug status",
        match: {
          _id: mongoose.Types.ObjectId.isValid(paymentMode)
            ? mongoose.Types.ObjectId(paymentMode)
            : null,
        },
      });
    }

    // Execute query
    const purchases = await purchaseQuery;

    const formattedPurchases = await Promise.all(
      purchases.map(async (purchase) => {
        const baseUrl = `${req.protocol}://${req.get("host")}/`;
        const signatureImage = purchase.signatureImage
          ? `${baseUrl}${purchase.signatureImage.replace(/\\/g, "/")}`
          : null;

        // Format dates as "dd, MMM yyyy"
        const formatDate = (date) => {
          if (!date) return null;
          const d = new Date(date);
          const day = d.getDate().toString().padStart(2, "0");
          const month = d.toLocaleString("default", { month: "short" });
          const year = d.getFullYear();
          return `${day}, ${month} ${year}`;
        };

        // Vendor details
        const vendorDetails = purchase.vendorId
          ? {
              id: purchase.vendorId._id,
              name: `${purchase.vendorId.firstName || ""} ${purchase.vendorId.lastName || ""}`.trim(),
              email: purchase.vendorId.email || null,
              phone: purchase.vendorId.phone || null,
            }
          : null;

        // User details (who created the purchase)
        const userDetails = purchase.userId
          ? {
              id: purchase.userId._id,
              name: `${purchase.userId.firstName || ""} ${purchase.userId.lastName || ""}`.trim(),
              email: purchase.userId.email || null,
            }
          : null;

        // BillFrom details
        const billFromDetails = purchase.billFrom
          ? {
              id: purchase.billFrom._id,
              name: `${purchase.billFrom.firstName || ""} ${purchase.billFrom.lastName || ""}`.trim(),
              email: purchase.billFrom.email || null,
              phone: purchase.billFrom.phone || null,
              profileImage: purchase.billFrom.profileImage
                ? `${baseUrl}${purchase.billFrom.profileImage.replace(/\\/g, "/")}`
                : "",
            }
          : null;

        // BillTo details
        const billToDetails = purchase.billTo
          ? {
              id: purchase.billTo._id,
              name: `${purchase.billTo.firstName || ""} ${purchase.billTo.lastName || ""}`.trim(),
              email: purchase.billTo.email || null,
              phone: purchase.billTo.phone || null,
              profileImage: purchase.billTo.profileImage
                ? `${baseUrl}${purchase.billTo.profileImage.replace(/\\/g, "/")}`
                : "",
            }
          : null;

        // Bank details
        const bankDetails = purchase.bank
          ? {
              id: purchase.bank._id,
              name: purchase.bank.bankName || null,
              accountNumber: purchase.bank.accountNumber || null,
              accountHolderName: purchase.bank.accountHoldername || null,
              ifscCode: purchase.bank.IFSCCode || null,
            }
          : null;

        // Payment mode details (only if paymentMode was populated)
        const paymentModeDetails = purchase.paymentMode
          ? {
              id: purchase.paymentMode._id,
              name: purchase.paymentMode.name,
              slug: purchase.paymentMode.slug,
              status: purchase.paymentMode.status,
            }
          : null;

        // Signature details
        const signatureDetails =
          purchase.sign_type === "eSignature"
            ? {
                name: purchase.signatureName || null,
                image: signatureImage,
              }
            : purchase.signatureId
              ? {
                  id: purchase.signatureId._id,
                  name: purchase.signatureId.signatureName || null,
                }
              : null;

        return {
          id: purchase._id,
          purchaseId: purchase.purchaseId,
          purchaseOrderId: purchase.purchaseOrderId,
          vendor: vendorDetails,
          user: userDetails,
          purchaseDate: formatDate(purchase.purchaseDate),
          dueDate: formatDate(purchase.dueDate),
          referenceNo: purchase.referenceNo,
          status: purchase.status,
          grnNumber: purchase.grnNumber,
          grnDate: purchase.grnDate,
          paymentMode: paymentModeDetails,
          taxableAmount: purchase.taxableAmount,
          totalDiscount: purchase.totalDiscount,
          totalTax: purchase.totalTax,
          totalAmount: purchase.totalAmount,
          paidAmount: purchase.paidAmount,
          balanceAmount: purchase.balanceAmount,
          itemsCount: purchase.items.length,
          billFrom: billFromDetails,
          billTo: billToDetails,
          notes: purchase.notes,
          termsAndCondition: purchase.termsAndCondition,
          sign_type: purchase.sign_type,
          signature: signatureDetails,
          bank: bankDetails,
          checkNumber: purchase.checkNumber,
          createdAt: formatDate(purchase.createdAt),
          updatedAt: formatDate(purchase.updatedAt),
        };
      }),
    );

    res.status(200).json({
      success: true,
      message: "Purchases retrieved successfully",
      data: {
        purchases: formattedPurchases,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (err) {
    console.error("Get all purchases error:", err);
    res.status(500).json({
      message: "Error fetching purchases",
      error: err.message,
    });
  }
};

// Get purchase by ID
const getPurchaseById = async (req, res) => {
  try {

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase ID",
      });
    }

    const purchaseObjectId = mongoose.Types.ObjectId.createFromHexString(req.params.id);

    const purchase = await Grn.findById(req.params.id)
      .populate("vendorId", "firstName lastName email phone")
      .populate("userId", "firstName lastName email")
      .populate("billFrom", "firstName lastName email profileImage phone address")
      .populate("billTo", "firstName lastName email profileImage phone address");

    if (!purchase) {
      return res.status(404).json({ success: false, message: "Purchase not found" });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}/`;

    // BillFrom details
    const billFromDetails = purchase.billFrom ? {
      id: purchase.billFrom._id,
      name: `${purchase.billFrom.firstName || ''} ${purchase.billFrom.lastName || ''}`.trim(),
      email: purchase.billFrom.email || null,
      phone: purchase.billFrom.phone || null,
      address: purchase.billFrom.address || null,
      profileImage: purchase.billFrom.profileImage
        ? `${baseUrl}${purchase.billFrom.profileImage.replace(/\\/g, '/')}`
        : ''
    } : null;

    // BillTo details
    const billToDetails = purchase.billTo ? {
      id: purchase.billTo._id,
      name: `${purchase.billTo.firstName || ''} ${purchase.billTo.lastName || ''}`.trim(),
      email: purchase.billTo.email || null,
      phone: purchase.billTo.phone || null,
      address: purchase.billTo.address || null,
      profileImage: purchase.billTo.profileImage
        ? `${baseUrl}${purchase.billTo.profileImage.replace(/\\/g, '/')}`
        : ''
    } : null;

    // Fetch latest quality test per item
    const latestTests = await QualityTestLog.aggregate([
      {
        $match: {
          purchaseId:  purchaseObjectId,
        },
      },
      { $sort: { testDate: -1, createdAt: -1 } },
      {
        $group: {
          _id: "$itemId",
          lastTest: { $first: "$$ROOT" },
        },
      },
      { $replaceRoot: { newRoot: "$lastTest" } },
    ]);

    const testMap = {};
    latestTests.forEach((t) => {
      testMap[t.itemId] = t;
    });

    const formattedItems = purchase.items.map((item) => {
      const test = testMap[item.id];

      return {
        id: item.id,
        name: item.name,
        qty: item.qty,

        // AUTO-FILL VALUES
        pass: test?.pass ?? 0,
        fail: test?.fail ?? 0,
        pending: test?.pending ?? item.qty,
        lastTestDate: test?.testDate ?? null,
      };
    });

    res.json({
      success: true,
      data: {
        id: purchase._id,
        purchaseId: purchase.purchaseId,
        purchaseOrderId: purchase.purchaseOrderId,
        purchaseDate: purchase.purchaseDate,
        status: purchase.status,
        grnNumber: purchase.grnNumber,
        grnDate: purchase.grnDate,
        shippingTo: purchase.shippingTo,
        receiverName: purchase.receiverName,
        receiverPhone: purchase.receiverPhone,
        billFrom: billFromDetails,
        billTo: billToDetails,
        items: formattedItems,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// Save Quality test
const saveQualityTest = async (req, res) => {
  try {
    const { purchaseId, testDate, items } = req.body;
    const userId = req.user.id;

    const logs = items.map((item) => ({
      purchaseId,
      itemId: item.id,
      testDate,
      qty: item.qty,
      pass: item.pass,
      fail: item.fail,
      pending: item.pending,
      createdBy: userId,
    }));

    await QualityTestLog.insertMany(logs);

    res.json({
      success: true,
      message: "Quality test saved successfully",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Fetch Quality History
const getQualityTestHistory = async (req, res) => {
  try {
    const { purchaseId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase ID",
      });
    }

    // Fetch purchase with items
    const purchase = await Grn.findById(purchaseId).select("purchaseId purchaseOrderId items");
    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: "Purchase not found",
      });
    }

    // Fetch quality test logs
    const historyLogs = await QualityTestLog.find({
      purchaseId: purchase._id,
    }).sort({ testDate: -1, createdAt: -1 });

    // Create item map from purchase
    const itemMap = {};
    purchase.items.forEach((item) => {
      itemMap[item.id.toString()] = item.name;
    });

    // Attach item name manually
    const formattedHistory = historyLogs.map((log) => ({
      _id: log._id,
      itemId: log.itemId,
      itemName: itemMap[log.itemId?.toString()] || "Unknown Item",
      pass: log.pass,
      fail: log.fail,
      pending: log.pending,
      quantity: log.qty,
      testDate: log.testDate,
      testedBy: log.testedBy,
    }));

    res.status(200).json({
      success: true,
      data: {
        purchaseId: purchase.purchaseId,
        purchaseOrderId: purchase.purchaseOrderId,
        history: formattedHistory,
      },
    });
  } catch (err) {
    console.error("Quality history error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to fetch quality test history",
    });
  }
};


module.exports = {
  getAllPurchases,
  getPurchaseById,
  saveQualityTest,
  getQualityTestHistory
};
