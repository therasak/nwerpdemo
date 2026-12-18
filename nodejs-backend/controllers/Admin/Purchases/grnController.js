const mongoose = require("mongoose");
const Purchase = require("@models/Purchase");
const Product = require("@models/Product");
const SupplierPayment = require("@models/SupplierPayment");
const Inventory = require("@models/Inventory");
const User = require("@models/User");
const Grn = require("@models/Grn");
const Iir = require("@models/Iir");
const Supplier = require("@models/Supplier");
const {validationResult} = require("express-validator");
const ExcelJS = require('exceljs');
const getImageUrl = require('@utils/getImageUrl');
const generateDocId = require('@utils/generateDocId');

const createGrn = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    let {
      userId,
      purchaseId,
      purchaseOrderId,
      grnDate,
      TotalAmount,
      items,
      breakdown,
      grnRemarks,
      billFrom,
      billTo,
      traceability,
      currencyId,
      billOfEntry,
      invoiceNumber,
      invoiceDate,
      createdById,
      packingForwardingCharge,
      taxAmount,
      roundOffType,
      roundOffValue
    } = req.body;
    console.log(items)
    // Parse items if it's a string
    if (typeof items === 'string') {
      try {
        items = JSON.parse(items);
      } catch (e) {
        await session.abortTransaction();
        return res.status(400).json({
          message: 'Invalid items format',
          error: 'Items must be a valid JSON array'
        });
      }
    }

    // Parse breakdown if it's a string
    if (typeof breakdown === 'string') {
      try {
        breakdown = JSON.parse(breakdown);
      } catch (e) {
        breakdown = []; // If parsing fails, set to empty array
      }
    }

    // Validate items is an array
    if (!Array.isArray(items)) {
      await session.abortTransaction();
      return res.status(400).json({
        message: 'Items must be an array',
        receivedType: typeof items
      });
    }

    // Validate breakdown is an array if provided
    if (breakdown && !Array.isArray(breakdown)) {
      await session.abortTransaction();
      return res.status(400).json({
        message: 'Breakdown must be an array'
      });
    }

    // Validate purchase exists
    const purchase = await Purchase.findById(purchaseId).session(session);
    if (!purchase) {
      await session.abortTransaction();
      return res.status(404).json({message: 'Purchase not found'});
    }

    let totalQtyThisGrn = 0;
    const processedItems = items.map(item => {

      totalQtyThisGrn += item.qty;

      return {
        id: item.id,
        name: item.name,
        code: item.code,
        unit: item.unit,
        amount: item.amount,
        rate: item.rate,
        taxPercent: item.taxPercent,
        qty: item.qty, // This is the invoice qty for this GRN
        qtyReceived: item.qty, // Same as invoice qty
      };
    });

    // Validate breakdown quantities match total item quantities
    if (breakdown && breakdown.length > 0) {
      // Group breakdown by productId and sum quantities
      const breakdownTotals = {};
      breakdown.forEach(b => {
        if (!breakdownTotals[b.productId]) {
          breakdownTotals[b.productId] = 0;
        }
        breakdownTotals[b.productId] += b.quantity;
      });

      // Check each item's total against breakdown total
      for (const item of processedItems) {
        const breakdownTotal = breakdownTotals[item.id] || 0;
        if (Math.abs(breakdownTotal - item.qty) > 0.01) { // Allow small floating point difference
          await session.abortTransaction();
          return res.status(400).json({
            message: `Breakdown quantity total (${breakdownTotal}) does not match item quantity (${item.qty}) for product ${item.name}`
          });
        }
      }
    }

    // Generate GRN Number
    const grnNumber = await generateDocId("GRN", session);

    // Create GRN
    const grn = new Grn({
      userId,
      purchaseId: purchase._id,
      purchaseOrderId: purchaseOrderId,
      vendorId: purchase.vendorId,
      grnNumber,
      grnDate: grnDate || new Date(),
      balanceAmount: TotalAmount,
      totalAmount: TotalAmount,
      items: processedItems,
      breakdown: breakdown || [],
      grnRemarks,
      billOfEntry,
      invoiceNumber,
      invoiceDate: invoiceDate || new Date(),
      traceability,
      billFrom,
      currencyId,
      billTo,
      createdById,
      statusFlag: 'pending',
      grnApproval: false,
      packingForwardingCharge: Number(packingForwardingCharge) || 0,
      taxAmount: Number(taxAmount) || 0,
      roundOffType: ['plus', 'minus'].includes(roundOffType) ? roundOffType : 'plus',
      roundOffValue: Number(roundOffValue) || 0
    });

    await grn.save({session});

    // Update purchase with GRN history and remaining quantities
    if (!purchase.grnHistory) {
      purchase.grnHistory = [];
    }

    purchase.grnHistory.push({
      grnId: grn._id,
      grnNumber: grnNumber,
      date: new Date(),
      items: processedItems.map(item => ({
        id: item.id,
        name: item.name,
        qty: item.qty,
      })),
      totalQty: totalQtyThisGrn
    });

    // Calculate total received quantities
    const allGrns = await Grn.find({purchaseId: purchase._id}).session(session);
    const receivedQtys = {};

    allGrns.forEach(grn => {
      grn.items.forEach(item => {
        if (!receivedQtys[item.id]) {
          receivedQtys[item.id] = 0;
        }
        receivedQtys[item.id] += item.qty;
      });
    });

    // Update purchase items with remaining quantities
    let allFullyCovered = true;
    purchase.items = purchase.items.map(purchaseItem => {
      const received = receivedQtys[purchaseItem.id] || 0;
      const remaining = purchaseItem.qty - received;

      if (remaining > 0) {
        allFullyCovered = false;
      }

      // Store remaining quantity in a separate field
      if (!purchase.remainingQtys) {
        purchase.remainingQtys = new Map();
      }
      purchase.remainingQtys.set(purchaseItem.id, remaining);

      return purchaseItem;
    });

    // Update purchase totals
    purchase.totalReceivedQty = Object.values(receivedQtys).reduce((a, b) => a + b, 0);

    // Update purchase status
    if (allFullyCovered) {
      purchase.statusFlag = 'completed';
    } else {
      purchase.statusFlag = 'pending';
    }

    purchase.updatedAt = Date.now();
    await purchase.save({session});

    await session.commitTransaction();

    res.status(201).json({
      success: true,
      message: 'GRN created successfully',
      data: grn
    });

  } catch (error) {
    await session.abortTransaction();
    console.error('Error creating GRN:', error);
    res.status(500).json({
      message: 'Error creating GRN',
      error: error.message
    });
  } finally {
    session.endSession();
  }
};

const getGrnById = async (req, res) => {
  try {
    const {id} = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid GRN ID",
      });
    }

    const grn = await Grn.findById(id)
      .populate("vendorId", "firstName lastName email phone")
      .populate("userId", "firstName lastName email")
      .populate("billFrom", "firstName lastName email profileImage phone address")
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id profileImage')
      .populate('purchaseId');

    if (!grn) {
      return res.status(404).json({
        success: false,
        message: "GRN not found",
      });
    }

    // Check if IIR exists for this GRN
    const iirExists = await Iir.exists({
      grnId: grn._id,
      isDeleted: false
    });

    // Get the associated purchase with remaining quantities
    const purchase = await Purchase.findById(grn.purchaseId)
      .populate('items')
      .populate('currencyId');

    // Calculate received quantities from all GRNs except current one
    const allGrns = await Grn.find({
      purchaseId: grn.purchaseId,
      _id: {$ne: grn._id}
    });

    const receivedQtys = {};
    allGrns.forEach(grnItem => {
      grnItem.items.forEach(item => {
        if (!receivedQtys[item.id]) {
          receivedQtys[item.id] = 0;
        }
        receivedQtys[item.id] += item.qty;
      });
    });

    // Prepare items with remaining quantities
    const itemsWithRemaining = purchase?.items.map(item => ({
      ...item.toObject(),
      originalQty: item.qty,
      rate: item.rate,
      amount: item.amount,
      taxPercent: item.taxPercent,
      receivedQty: receivedQtys[item.id] || 0,
      remainingQty: item.qty - (receivedQtys[item.id] || 0),
      currentGrnQty: grn.items.find(i => i.id === item.id)?.qty || 0
    }));

    const baseUrl = `${req.protocol}://${req.get("host")}/`;

    const responseData = {
      id: grn._id,
      purchaseId: grn.purchaseId?._id || grn.purchaseId, // Return as ID string
      purchaseOrderId: grn.purchaseOrderId,
      grnNumber: grn.grnNumber,
      grnDate: grn.grnDate,
      TotalAmount: grn.totalAmount,
      packingForwardingCharge: grn.packingForwardingCharge || 0,
      taxAmount: grn.taxAmount || 0,
      roundOffType: grn.roundOffType || 'plus',
      roundOffValue: grn.roundOffValue || 0,
      billOfEntry: grn.billOfEntry,
      invoiceNumber: grn.invoiceNumber,
      invoiceDate: grn.invoiceDate,
      traceability: grn.traceability,
      grnRemarks: grn.grnRemarks,
      items: grn.items,
      breakdown: grn.breakdown || [],
      purchaseItems: itemsWithRemaining,
      billFrom: grn.billFrom ? {
        id: grn.billFrom._id,
        name: `${grn.billFrom.firstName || ''} ${grn.billFrom.lastName || ''}`.trim(),
        address: grn.billFrom.address
      } : null,
      billTo: grn.billTo ? {
        id: grn.billTo._id,
        supplier_name: grn.billTo.supplier_name,
        supplier_email: grn.billTo.supplier_email,
        supplier_phone: grn.billTo.supplier_phone,
        profileImage: getImageUrl(grn.billTo.profileImage) || ""
      } : null,
      userId: grn.userId?._id || grn.userId,
      createdById: grn.createdById?._id || grn.createdById,
      statusFlag: grn.statusFlag,
      hasIIR: !!iirExists
    };

    res.status(200).json({
      success: true,
      message: "GRN retrieved successfully for editing",
      data: responseData,
    });
  } catch (err) {
    console.error("Get GRN by ID error:", err);
    res.status(500).json({
      success: false,
      message: "Error retrieving data",
      error: err.message,
    });
  }
};

const updateGrn = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {id} = req.params;

    // Validate ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      await session.abortTransaction();
      return res.status(400).json({message: 'Invalid GRN ID format'});
    }

    let {
      userId,
      purchaseId,
      purchaseOrderId,
      grnDate,
      TotalAmount,
      items,
      breakdown,
      grnRemarks,
      billFrom,
      billTo,
      traceability,
      billOfEntry,
      invoiceNumber,
      invoiceDate,
      updatedById,
      packingForwardingCharge,
      taxAmount,
      roundOffType,
      roundOffValue
    } = req.body;

    // Validate purchaseId is provided and valid
    if (!purchaseId) {
      await session.abortTransaction();
      return res.status(400).json({message: 'Purchase ID is required'});
    }

    // Ensure purchaseId is a valid ObjectId string
    let purchaseIdString = purchaseId;
    if (typeof purchaseId === 'object' && purchaseId !== null) {
      purchaseIdString = purchaseId._id || purchaseId.id || purchaseId.toString();
    }

    if (!mongoose.Types.ObjectId.isValid(purchaseIdString)) {
      await session.abortTransaction();
      return res.status(400).json({
        message: 'Invalid Purchase ID format',
        received: purchaseId
      });
    }

    // Validate GRN exists
    const existingGrn = await Grn.findById(id).session(session);
    if (!existingGrn) {
      await session.abortTransaction();
      return res.status(404).json({message: 'GRN not found'});
    }

    // Parse items if it's a string
    if (typeof items === 'string') {
      try {
        items = JSON.parse(items);
      } catch (e) {
        await session.abortTransaction();
        return res.status(400).json({
          message: 'Invalid items format',
          error: 'Items must be a valid JSON array'
        });
      }
    }

    // Parse breakdown if it's a string
    if (typeof breakdown === 'string') {
      try {
        breakdown = JSON.parse(breakdown);
      } catch (e) {
        breakdown = existingGrn.breakdown || [];
      }
    }

    // Validate items is an array
    if (!Array.isArray(items)) {
      await session.abortTransaction();
      return res.status(400).json({
        message: 'Items must be an array',
        receivedType: typeof items
      });
    }

    // Validate breakdown is an array if provided
    if (breakdown && !Array.isArray(breakdown)) {
      await session.abortTransaction();
      return res.status(400).json({
        message: 'Breakdown must be an array'
      });
    }

    // Validate purchase exists using the string ID
    const purchase = await Purchase.findById(purchaseIdString).session(session);
    if (!purchase) {
      await session.abortTransaction();
      return res.status(404).json({message: 'Purchase not found'});
    }

    let totalQtyThisGrn = 0;
    const processedItems = items.map(item => {
      totalQtyThisGrn += item.qty;
      return {
        id: item.id,
        name: item.name,
        unit: item.unit,
        qty: item.qty,
        amount: item.amount,
        rate: item.rate,
        taxPercent: item.taxPercent,
        qtyReceived: item.qty,
      };
    });

    // Validate breakdown quantities match total item quantities
    if (breakdown && breakdown.length > 0) {
      const breakdownTotals = {};
      breakdown.forEach(b => {
        if (!breakdownTotals[b.productId]) {
          breakdownTotals[b.productId] = 0;
        }
        breakdownTotals[b.productId] += b.quantity;
      });

      for (const item of processedItems) {
        const breakdownTotal = breakdownTotals[item.id] || 0;
        if (Math.abs(breakdownTotal - item.qty) > 0.01) {
          await session.abortTransaction();
          return res.status(400).json({
            message: `Breakdown quantity total (${breakdownTotal}) does not match item quantity (${item.qty}) for product ${item.name}`
          });
        }
      }
    }

    // Update GRN
    existingGrn.userId = userId || existingGrn.userId;
    existingGrn.purchaseId = purchaseIdString; // Use the validated string ID
    existingGrn.purchaseOrderId = purchaseOrderId || existingGrn.purchaseOrderId;
    existingGrn.grnDate = grnDate ? new Date(grnDate) : existingGrn.grnDate;
    existingGrn.items = processedItems;
    existingGrn.breakdown = breakdown || [];
    existingGrn.grnRemarks = grnRemarks;
    existingGrn.billOfEntry = billOfEntry;
    existingGrn.invoiceNumber = invoiceNumber;
    existingGrn.invoiceDate = invoiceDate ? new Date(invoiceDate) : existingGrn.invoiceDate;
    existingGrn.traceability = traceability;
    existingGrn.billFrom = billFrom;
    existingGrn.billTo = billTo;
    existingGrn.updatedById = updatedById;
    existingGrn.updatedAt = Date.now();
    if (packingForwardingCharge !== undefined) existingGrn.packingForwardingCharge = Number(packingForwardingCharge) || 0;
    if (taxAmount !== undefined) existingGrn.taxAmount = Number(taxAmount) || 0;
    if (roundOffType !== undefined) existingGrn.roundOffType = ['plus', 'minus'].includes(roundOffType) ? roundOffType : 'plus';
    if (roundOffValue !== undefined) existingGrn.roundOffValue = Number(roundOffValue) || 0;
    if (TotalAmount !== undefined) {
      existingGrn.totalAmount = Number(TotalAmount) || 0;
      existingGrn.balanceAmount = Number(TotalAmount) || 0;
    }

    await existingGrn.save({session});

    // Update purchase GRN history
    const grnHistoryIndex = purchase.grnHistory.findIndex(
      history => history.grnId && history.grnId.toString() === existingGrn._id.toString()
    );

    if (grnHistoryIndex !== -1) {
      purchase.grnHistory[grnHistoryIndex] = {
        grnId: existingGrn._id,
        grnNumber: existingGrn.grnNumber,
        date: new Date(),
        items: processedItems.map(item => ({
          id: item.id,
          name: item.name,
          qty: item.qty,
        })),
        totalQty: totalQtyThisGrn
      };
    } else {
      purchase.grnHistory.push({
        grnId: existingGrn._id,
        grnNumber: existingGrn.grnNumber,
        date: new Date(),
        items: processedItems.map(item => ({
          id: item.id,
          name: item.name,
          qty: item.qty,
        })),
        totalQty: totalQtyThisGrn
      });
    }

    // Recalculate total received quantities across all GRNs
    const allGrns = await Grn.find({purchaseId: purchaseIdString}).session(session);
    const receivedQtys = {};

    allGrns.forEach(grn => {
      grn.items.forEach(item => {
        if (!receivedQtys[item.id]) {
          receivedQtys[item.id] = 0;
        }
        receivedQtys[item.id] += item.qty;
      });
    });

    // Update purchase items with remaining quantities
    let allFullyCovered = true;
    purchase.items = purchase.items.map(purchaseItem => {
      const received = receivedQtys[purchaseItem.id] || 0;
      const remaining = purchaseItem.qty - received;

      if (remaining > 0) {
        allFullyCovered = false;
      }

      if (!purchase.remainingQtys) {
        purchase.remainingQtys = new Map();
      }
      purchase.remainingQtys.set(purchaseItem.id, remaining);

      return purchaseItem;
    });

    purchase.totalReceivedQty = Object.values(receivedQtys).reduce((a, b) => a + b, 0);
    purchase.statusFlag = allFullyCovered ? 'completed' : 'pending';
    purchase.updatedAt = Date.now();
    await purchase.save({session});

    await session.commitTransaction();

    res.status(200).json({
      success: true,
      message: 'GRN updated successfully',
      data: existingGrn
    });

  } catch (error) {
    await session.abortTransaction();
    console.error('Error updating GRN:', error);
    res.status(500).json({
      message: 'Error updating GRN',
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  } finally {
    session.endSession();
  }
};

const deleteGrn = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {id} = req.params;

    // Find the GRN
    const grn = await Grn.findById(id).session(session);
    if (!grn) {
      await session.abortTransaction();
      return res.status(404).json({message: 'GRN not found'});
    }

    // Check if GRN has associated IIR (hasIIR is not a stored field, so look it up)
    const hasIIR = await Iir.exists({grnId: grn._id, isDeleted: false}).session(session);
    if (hasIIR) {
      await session.abortTransaction();
      return res.status(400).json({
        message: 'Cannot delete GRN with associated inspection report'
      });
    }

    // Remove GRN from purchase's grnHistory
    const purchase = await Purchase.findById(grn.purchaseId).session(session);
    if (purchase) {
      purchase.grnHistory = purchase.grnHistory.filter(
        history => history.grnId.toString() !== id
      );

      // Recalculate received quantities
      const allGrns = await Grn.find({purchaseId: grn.purchaseId, _id: {$ne: id}}).session(session);
      const receivedQtys = {};

      allGrns.forEach(grnItem => {
        grnItem.items.forEach(item => {
          if (!receivedQtys[item.id]) {
            receivedQtys[item.id] = 0;
          }
          receivedQtys[item.id] += item.qty;
        });
      });

      // Update purchase items with remaining quantities
      let allFullyCovered = true;
      purchase.items = purchase.items.map(purchaseItem => {
        const received = receivedQtys[purchaseItem.id] || 0;
        const remaining = purchaseItem.qty - received;

        if (remaining > 0) {
          allFullyCovered = false;
        }

        if (!purchase.remainingQtys) {
          purchase.remainingQtys = new Map();
        }
        purchase.remainingQtys.set(purchaseItem.id, remaining);

        return purchaseItem;
      });

      purchase.totalReceivedQty = Object.values(receivedQtys).reduce((a, b) => a + b, 0);
      purchase.statusFlag = allFullyCovered ? 'completed' : 'pending';
      purchase.updatedAt = Date.now();

      await purchase.save({session});
    }

    // Delete the GRN
    await Grn.findByIdAndDelete(id).session(session);

    await session.commitTransaction();

    res.status(200).json({
      success: true,
      message: 'GRN deleted successfully'
    });

  } catch (error) {
    await session.abortTransaction();
    console.error('Error deleting GRN:', error);
    res.status(500).json({
      message: 'Error deleting GRN',
      error: error.message
    });
  } finally {
    session.endSession();
  }
};

const getPurchaseForGrn = async (req, res) => {
  try {
    const purchase = await Purchase.findById(req.params.id)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone address')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id profileImage')
      .populate({
        path: 'items.tax_group_id',
        model: 'TaxGroup',
        select: 'name rate'
      })
      .populate('currencyId');

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: 'Purchase not found'
      });
    }

    // Get all GRNs for this purchase
    const grns = await Grn.find({purchaseId: purchase._id})
      .select('items grnNumber grnDate');

    // Calculate received quantities
    const receivedQtys = {};
    grns.forEach(grn => {
      grn.items.forEach(item => {
        if (!receivedQtys[item.id]) {
          receivedQtys[item.id] = 0;
        }
        receivedQtys[item.id] += item.qty;
      });
    });

    console.log(purchase.items)
    // Prepare items with remaining quantities
    const itemsWithRemaining = purchase.items.map(item => ({
      ...item.toObject(),
      originalQty: item.qty,
      rate: item.rate,
      taxBreakdown: item.taxBreakdown,
      receivedQty: receivedQtys[item.id] || 0,
      remainingQty: item.qty - (receivedQtys[item.id] || 0),
      // For new GRN, default invoice qty = remaining qty
      suggestedQty: item.qty - (receivedQtys[item.id] || 0)

    }));

    const responseData = {
      id: purchase._id,
      purchaseId: purchase.purchaseOrderId,
      purchaseOrderId: purchase.purchaseId,
      purchaseDate: purchase.purchaseDate,
      vendor: purchase.vendorId ? {
        id: purchase.vendorId._id,
        name: `${purchase.vendorId.firstName || ''} ${purchase.vendorId.lastName || ''}`.trim(),
        email: purchase.vendorId.email,
        phone: purchase.vendorId.phone
      } : null,
      billFrom: purchase.billFrom ? {
        id: purchase.billFrom._id,
        name: `${purchase.billFrom.firstName || ''} ${purchase.billFrom.lastName || ''}`.trim(),
        address: purchase.billFrom.address
      } : null,
      billTo: purchase.billTo ? {
        id: purchase.billTo._id,
        supplier_name: purchase.billTo.supplier_name || null,
        supplier_email: purchase.billTo.supplier_email || null,
        supplier_phone: purchase.billTo.supplier_phone || null,
        supplier_address: purchase.billTo.supplier_address || null,
        supplier_gst: purchase.billTo.supplier_gst || null,
        fc_id: purchase.billTo.fc_id || null,
        profileImage: getImageUrl(purchase.billTo.profileImage) || ""
      } : null,
      items: itemsWithRemaining,
      currency: purchase.currencyId ? {
        symbol: purchase.currencyId.symbol,
        code: purchase.currencyId.code
      } : null,
      currencyId: purchase.currencyId,
      totalQty: purchase.items.reduce((sum, item) => sum + item.qty, 0),
      totalReceivedQty: Object.values(receivedQtys).reduce((sum, qty) => sum + qty, 0),
      status: purchase.status,
      grnHistory: grns.map(grn => ({
        id: grn._id,
        grnNumber: grn.grnNumber,
        grnDate: grn.grnDate,
        items: grn.items,
        totalQty: grn.items.reduce((sum, item) => sum + item.qty, 0)
      }))
    };

    res.status(200).json({
      success: true,
      data: responseData
    });

  } catch (error) {
    console.error('Error fetching purchase for GRN:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching purchase',
      error: error.message
    });
  }
};

const getAllPurchasesForGRN = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search = '',
      vendorId,
      startDate,
      endDate,
      paymentMode
    } = req.query;

    const skip = (page - 1) * limit;

    // Build query
    const query = {
      isDeleted: false
    };

    // Add status filter
    if (status && ['new', 'pending', 'completed', 'cancelled'].includes(status)) {
      query.statusFlag = status;
    }

    // Add vendor filter
    if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
      query.vendorId = vendorId;
    }

    // Add payment mode filter
    if (paymentMode) {
      query.paymentMode = {$exists: true, $ne: null};
    }

    // Add date range filter
    if (startDate || endDate) {
      query.purchaseDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.purchaseDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.purchaseDate.$lte = end;
      }
    }

    // Add search filter
    if (search) {
      query.$or = [
        {purchaseId: {$regex: search, $options: 'i'}},
        {purchaseOrderId: {$regex: search, $options: 'i'}},
        {referenceNo: {$regex: search, $options: 'i'}},
        {termsOfDelivery: {$regex: search, $options: 'i'}}
      ];
    }

    // Get total count
    const total = await Purchase.countDocuments(query);

    // Build base query
    let purchaseQuery = Purchase.find(query)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst fc_id profileImage')
      .populate({
        path: 'bank',
        model: 'BankDetail',
        select: 'bankName accountNumber accountHoldername IFSCCode'
      })
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .sort({createdAt: -1})  // Changed from purchaseDate to createdAt for descending order
      .skip(skip)
      .limit(Number(limit));

    // Conditionally populate paymentMode only when paymentMode filter is applied
    if (paymentMode) {
      purchaseQuery = purchaseQuery.populate({
        path: 'paymentMode',
        model: 'PaymentMode',
        select: 'name slug status',
        match: {_id: mongoose.Types.ObjectId.isValid(paymentMode) ? mongoose.Types.ObjectId(paymentMode) : null}
      });
    }

    // Execute query
    const purchases = await purchaseQuery;

    const formattedPurchases = await Promise.all(purchases.map(async (purchase) => {
      const baseUrl = `${req.protocol}://${req.get('host')}/`;
      const signatureImage = purchase.signatureImage
        ? `${baseUrl}${purchase.signatureImage.replace(/\\/g, '/')}`
        : null;

      // Format dates as "dd, MMM yyyy"
      const formatDate = (date) => {
        if (!date) return null;
        const d = new Date(date);
        const day = d.getDate().toString().padStart(2, '0');
        const month = d.toLocaleString('default', {month: 'short'});
        const year = d.getFullYear();
        return `${day}, ${month} ${year}`;
      };

      // Current Details
      const currencyDetails = purchase.currencyId ? {
        id: purchase.currencyId._id,
        name: purchase.currencyId.name,
        symbol: purchase.currencyId.symbol
      } : null;

      // Vendor details
      const vendorDetails = purchase.vendorId ? {
        id: purchase.vendorId._id,
        name: `${purchase.vendorId.firstName || ''} ${purchase.vendorId.lastName || ''}`.trim(),
        email: purchase.vendorId.email || null,
        phone: purchase.vendorId.phone || null
      } : null;

      // User details (who created the purchase)
      const userDetails = purchase.userId ? {
        id: purchase.userId._id,
        name: `${purchase.userId.firstName || ''} ${purchase.userId.lastName || ''}`.trim(),
        email: purchase.userId.email || null
      } : null;

      // BillFrom details
      const billFromDetails = purchase.billFrom ? {
        id: purchase.billFrom._id,
        name: `${purchase.billFrom.firstName || ''} ${purchase.billFrom.lastName || ''}`.trim(),
        email: purchase.billFrom.email || null,
        phone: purchase.billFrom.phone || null,
        profileImage: purchase.billFrom.profileImage
          ? `${baseUrl}${purchase.billFrom.profileImage.replace(/\\/g, '/')}`
          : ''
      } : null;

      // BillTo details
      const billToDetails = purchase.billTo ? {
        id: purchase.billTo._id,
        supplier_name: purchase.billTo.supplier_name || null,
        supplier_email: purchase.billTo.supplier_email || null,
        supplier_phone: purchase.billTo.supplier_phone || null,
        profileImage: getImageUrl(purchase.billTo.profileImage) || ""
      } : null;

      // Bank details
      const bankDetails = purchase.bank ? {
        id: purchase.bank._id,
        name: purchase.bank.bankName || null,
        accountNumber: purchase.bank.accountNumber || null,
        accountHolderName: purchase.bank.accountHoldername || null,
        ifscCode: purchase.bank.IFSCCode || null
      } : null;

      // Payment mode details (only if paymentMode was populated)
      const paymentModeDetails = purchase.paymentMode ? {
        id: purchase.paymentMode._id,
        name: purchase.paymentMode.name,
        slug: purchase.paymentMode.slug,
        status: purchase.paymentMode.status
      } : null;

      // Signature details
      const signatureDetails = purchase.sign_type === 'eSignature' ? {
        name: purchase.signatureName || null,
        image: signatureImage
      } : purchase.signatureId ? {
        id: purchase.signatureId._id,
        name: purchase.signatureId.signatureName || null
      } : null;

      return {
        id: purchase._id,
        purchaseId: purchase.purchaseId,
        purchaseOrderId: purchase.purchaseOrderId,
        vendor: vendorDetails,
        user: userDetails,
        purchaseDate: formatDate(purchase.purchaseDate),
        dueDate: formatDate(purchase.dueDate),
        referenceNo: purchase.referenceNo,
        statusFlag: purchase.statusFlag,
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
        termsOfDelivery: purchase.termsOfDelivery,
        termsAndCondition: purchase.termsAndCondition,
        termsOfPayment: purchase.termsOfPayment,
        dispatchedThrough: purchase.dispatchedThrough,
        destination: purchase.destination,
        sign_type: purchase.sign_type,
        signature: signatureDetails,
        bank: bankDetails,
        currency: currencyDetails,
        checkNumber: purchase.checkNumber,
        createdBy: purchase.createdById ? {
          id: purchase.createdById._id,
          name: `${purchase.createdById.firstName || ''} ${purchase.createdById.lastName || ''}`.trim()
        } : null,
        createdAt: formatDate(purchase.createdAt),
        updatedAt: formatDate(purchase.updatedAt)
      };
    }));

    res.status(200).json({
      success: true,
      message: 'Purchases retrieved successfully',
      data: {
        purchases: formattedPurchases,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (err) {
    console.error('Get all purchases error:', err);
    res.status(500).json({
      message: 'Error fetching purchases',
      error: err.message
    });
  }
};

const getAllGrns = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = ''
    } = req.query;

    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    const skip = (pageNumber - 1) * limitNumber;

    const query = {
      isDeleted: false,
      grnApproval: false
    };

    if (search.trim()) {
      query.$or = [
        {grnNumber: {$regex: search.trim(), $options: 'i'}},
        {purchaseOrderId: {$regex: search.trim(), $options: 'i'}}
      ];
    }

    const total = await Grn.countDocuments(query);

    const grns = await Grn.find(query)
      .populate('billTo', 'supplier_name supplier_email supplier_phone profileImage')
      .sort({createdAt: -1})
      .skip(skip)
      .limit(limitNumber);

    const formattedGrns = grns.map((grn) => ({
      id: grn._id,
      purchaseOrderId: grn.purchaseOrderId,
      grnNumber: grn.grnNumber,
      grnDate: grn.grnDate,
      grnApproval: grn.grnApproval || false,
      billTo: grn.billTo ? {
        id: grn.billTo._id,
        supplier_name: grn.billTo.supplier_name || null,
        supplier_email: grn.billTo.supplier_email || null,
        supplier_phone: grn.billTo.supplier_phone || null,
        profileImage: getImageUrl(grn.billTo.profileImage) || ""
      } : null,
      createdAt: grn.createdAt
    }));

    res.status(200).json({
      success: true,
      message: 'GRNs retrieved successfully',
      data: {
        grns: formattedGrns,
        pagination: {
          total,
          page: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(total / limitNumber)
        }
      }
    });

  } catch (err) {
    console.error('Get all GRNs error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching GRNs',
      error: err.message
    });
  }
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Shared filter for the GRN list page and its Excel report
const buildGrnListQuery = async ({search = '', startDate, endDate, approval}) => {
  const query = {isDeleted: false, grnNumber: {$exists: true}};

  if (approval === 'approved') query.grnApproval = true;
  if (approval === 'pending') query.grnApproval = {$ne: true};

  if (startDate || endDate) {
    query.grnDate = {};
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      query.grnDate.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.grnDate.$lte = end;
    }
  }

  const searchText = String(search).trim();
  if (searchText) {
    const regex = {$regex: escapeRegex(searchText), $options: 'i'};
    const [suppliers, purchases] = await Promise.all([
      Supplier.find({supplier_name: regex}).select('_id'),
      Purchase.find({purchaseId: regex}).select('_id'),
    ]);
    query.$or = [
      {grnNumber: regex},
      {purchaseOrderId: regex},
      {invoiceNumber: regex},
      ...(suppliers.length ? [{billTo: {$in: suppliers.map((s) => s._id)}}] : []),
      ...(purchases.length ? [{purchaseId: {$in: purchases.map((p) => p._id)}}] : []),
    ];
  }

  return query;
};

// Every GRN created (one row per GRN), for the GRN page
const getAllGrnList = async (req, res) => {
  try {
    const pageNumber = Math.max(Number(req.query.page) || 1, 1);
    const limitNumber = Math.max(Number(req.query.limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    const query = await buildGrnListQuery(req.query);

    const [total, grns] = await Promise.all([
      Grn.countDocuments(query),
      Grn.find(query)
        .populate('billTo', 'supplier_name supplier_email supplier_phone profileImage')
        .populate('purchaseId', 'purchaseId purchaseOrderId')
        .populate('currencyId', 'name symbol')
        .sort({createdAt: -1, _id: -1})
        .skip(skip)
        .limit(limitNumber),
    ]);

    const iirs = await Iir.find({grnId: {$in: grns.map((g) => g._id)}, isDeleted: false}).select('grnId');
    const grnIdsWithIIR = new Set(iirs.map((iir) => iir.grnId.toString()));

    const formattedGrns = grns.map((grn) => ({
      id: grn._id,
      grnNumber: grn.grnNumber,
      grnDate: grn.grnDate,
      purchaseId: grn.purchaseId?._id || grn.purchaseId,
      purchaseNumber: grn.purchaseId?.purchaseId || null,
      purchaseOrderId: grn.purchaseOrderId || grn.purchaseId?.purchaseOrderId || null,
      invoiceNumber: grn.invoiceNumber || null,
      invoiceDate: grn.invoiceDate,
      totalAmount: grn.totalAmount || 0,
      itemsCount: grn.items?.length || 0,
      grnApproval: grn.grnApproval || false,
      hasIIR: grnIdsWithIIR.has(grn._id.toString()),
      status: grn.status,
      billTo: grn.billTo ? {
        id: grn.billTo._id,
        supplier_name: grn.billTo.supplier_name || null,
        supplier_email: grn.billTo.supplier_email || null,
        supplier_phone: grn.billTo.supplier_phone || null,
        profileImage: getImageUrl(grn.billTo.profileImage) || ""
      } : null,
      currency: grn.currencyId ? {
        id: grn.currencyId._id,
        name: grn.currencyId.name,
        symbol: grn.currencyId.symbol
      } : null,
      createdAt: grn.createdAt
    }));

    res.status(200).json({
      success: true,
      message: 'GRNs retrieved successfully',
      data: {
        grns: formattedGrns,
        pagination: {
          total,
          page: pageNumber,
          limit: limitNumber,
          totalPages: Math.max(Math.ceil(total / limitNumber), 1)
        }
      }
    });
  } catch (err) {
    console.error('Get GRN list error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching GRNs',
      error: err.message
    });
  }
};

const getAllGRNPendings = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search = '',
      vendorId,
      startDate,
      endDate,
      paymentMode
    } = req.query;

    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    const skip = (pageNumber - 1) * limitNumber;

    // Purchases that still need a GRN created against them
    const query = {
      isDeleted: false,
      statusFlag: {$ne: 'completed'}
    };

    // Allow explicit status override (e.g. 'new', 'pending')
    if (status && ['new', 'pending', 'completed', 'cancelled'].includes(status)) {
      query.statusFlag = status;
    }

    // Vendor
    if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
      query.vendorId = vendorId;
    }

    // Payment mode
    if (paymentMode) {
      query.paymentMode = {$exists: true, $ne: null};
    }

    // Date
    if (startDate || endDate) {
      query.purchaseDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.purchaseDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.purchaseDate.$lte = end;
      }
    }

    // Search
    if (search.trim()) {
      query.$or = [
        {purchaseId: {$regex: search.trim(), $options: 'i'}},
        {purchaseOrderId: {$regex: search.trim(), $options: 'i'}},
        {referenceNo: {$regex: search.trim(), $options: 'i'}},
        {termsOfDelivery: {$regex: search.trim(), $options: 'i'}}
      ];
    }

    const total = await Purchase.countDocuments(query);

    const purchases = await Purchase.find(query)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst fc_id profileImage')
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .sort({createdAt: -1})
      .skip(skip)
      .limit(limitNumber);

    const formattedPurchases = purchases.map((purchase) => {
      const vendorDetails = purchase.vendorId ? {
        id: purchase.vendorId._id,
        name: `${purchase.vendorId.firstName || ''} ${purchase.vendorId.lastName || ''}`.trim(),
        email: purchase.vendorId.email || null,
        phone: purchase.vendorId.phone || null
      } : null;

      const billToDetails = purchase.billTo ? {
        id: purchase.billTo._id,
        supplier_name: purchase.billTo.supplier_name || null,
        supplier_email: purchase.billTo.supplier_email || null,
        supplier_phone: purchase.billTo.supplier_phone || null,
        profileImage: getImageUrl(purchase.billTo.profileImage) || ""
      } : null;

      const currencyDetails = purchase.currencyId ? {
        id: purchase.currencyId._id,
        name: purchase.currencyId.name,
        symbol: purchase.currencyId.symbol
      } : null;

      return {
        id: purchase._id,
        purchaseId: purchase.purchaseId,
        purchaseOrderId: purchase.purchaseOrderId,
        vendor: vendorDetails,
        purchaseDate: purchase.purchaseDate,
        referenceNo: purchase.referenceNo,
        statusFlag: purchase.statusFlag,
        grnNumber: purchase.grnNumber,
        grnDate: purchase.grnDate,
        totalAmount: purchase.totalAmount,
        paidAmount: purchase.paidAmount,
        balanceAmount: purchase.balanceAmount,
        itemsCount: purchase.items.length,
        items: purchase.items,
        billTo: billToDetails,
        currency: currencyDetails,
        createdBy: purchase.createdById ? {
          id: purchase.createdById._id,
          name: `${purchase.createdById.firstName || ''} ${purchase.createdById.lastName || ''}`.trim()
        } : null,
        createdAt: purchase.createdAt,
        updatedAt: purchase.updatedAt
      };
    });

    res.status(200).json({
      success: true,
      message: 'Pending purchases retrieved successfully',
      data: {
        purchases: formattedPurchases,
        pagination: {
          total,
          page: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(total / limitNumber)
        }
      }
    });

  } catch (err) {
    console.error('Get pending GRNs error:', err);

    res.status(500).json({
      success: false,
      message: 'Error fetching pending GRNs',
      error: err.message
    });
  }
};


const viewGrnById = async (req, res) => {
  try {
    const {id} = req.params;

    // Validate ObjectId first
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid GRN ID",
      });
    }

    const grn = await Grn.findById(id)
      .populate("vendorId", "firstName lastName email phone")
      .populate("userId", "firstName lastName email")
      .populate("billFrom", "firstName lastName email profileImage phone address")
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id profileImage')
      .populate("createdById", "firstName lastName")

    if (!grn) {
      return res.status(404).json({
        success: false,
        message: "GRN not found",
      });
    }

    const baseUrl = `${req.protocol}://${req.get("host")}/`;

    // Vendor details
    const vendorDetails = grn.vendorId
      ? {
        id: grn.vendorId._id,
        name: `${grn.vendorId.firstName || ""} ${grn.vendorId.lastName || ""}`.trim(),
        email: grn.vendorId.email || null,
        phone: grn.vendorId.phone || null,
      }
      : null;

    // User details
    const userDetails = grn.userId
      ? {
        id: grn.userId._id,
        name: `${grn.userId.firstName || ""} ${grn.userId.lastName || ""}`.trim(),
        email: grn.userId.email || null,
      }
      : null;

    // BillFrom details
    const billFromDetails = grn.billFrom
      ? {
        id: grn.billFrom._id,
        name: `${grn.billFrom.firstName || ""} ${grn.billFrom.lastName || ""}`.trim(),
        email: grn.billFrom.email || null,
        phone: grn.billFrom.phone || null,
        address: grn.billFrom.address || null,
        profileImage: grn.billFrom.profileImage
          ? `${baseUrl}${grn.billFrom.profileImage.replace(/\\/g, "/")}`
          : "",
      }
      : null;

    // BillTo details
    const billToDetails = grn.billTo
      ? {
        id: grn.billTo._id,
        supplier_name: grn.billTo.supplier_name || null,
        supplier_email: grn.billTo.supplier_email || null,
        supplier_phone: grn.billTo.supplier_phone || null,
        supplier_address: grn.billTo.supplier_address || null,
        supplier_gst: grn.billTo.supplier_gst || null,
        fc_id: grn.billTo.fc_id || null,
        profileImage: getImageUrl(grn.billTo.profileImage) || ""
      }
      : null;

    const createdByDetails = grn.createdById
      ? {
        id: grn.createdById._id,
        name: `${grn.createdById.firstName || ""} ${grn.createdById.lastName || ""}`.trim(),
      }
      : null;

    // Fetch IIR details
    let iirData = [];
    iirData = await Iir.find({
      grnId: grn._id
    })

    // Lookup for iir
    const iirMap = {};

    iirData.forEach(iir => {
      iirMap[iir.itemId.toString()] = {
        id: iir._id,
        iirNumber: iir.iirNumber,
        iirDate: iir.iirDate,
        acceptedQty: iir.acceptedQty,
        rejectedQty: iir.rejectedQty,
        iirRemarks: iir.iirRemarks
      };
    });


    // Convert string ids → ObjectId
    const itemObjectIds = grn.items
      .filter(i => mongoose.Types.ObjectId.isValid(i.id))
      .map(i => mongoose.Types.ObjectId.createFromHexString(i.id));

    // Fetch master item data (ONLY required fields)
    const products = await Product.find(
      {_id: {$in: itemObjectIds}},
      "code description manufacturing_code"
    );

    // Create lookup map
    const productMap = {};
    products.forEach(p => {
      productMap[p._id.toString()] = p;
    });

    // Items
    const formattedItems = grn.items.map(item => {
      const product = productMap[item.id];
      const itemIir = iirMap[item.id] || null;

      return {
        id: item.id,
        name: item.name,
        unit: item.unit,
        qty: item.qty,
        qtyReceived: item.qtyReceived,
        code: product?.code || null,
        description: product?.description || null,
        manufacturer: product?.manufacturing_code || null,
        // IIR for each item
        iir: itemIir,
      };
    });

    const traceabilityArray = (grn.breakdown || []).map(item => item.traceability);

    // Breakdown rows for the traceability table: product name + traceability + qty
    const breakdownDetails = (grn.breakdown || []).map(b => {
      const matchedItem = grn.items.find(i => i.id === b.productId);
      return {
        productId: b.productId,
        productName: matchedItem ? matchedItem.name : null,
        quantity: b.quantity,
        traceability: b.traceability,
        note: b.note || ''
      };
    });

    // Prepare response data
    const responseData = {
      id: grn._id,
      purchaseId: grn.purchaseId,
      purchaseOrderId: grn.purchaseOrderId,
      vendor: vendorDetails,
      user: userDetails,
      purchaseDate: grn.purchaseDate,
      referenceNo: grn.referenceNo,
      status: grn.status,
      grnNumber: grn.grnNumber,
      grnDate: grn.grnDate,
      grnApproval: grn.grnApproval || false,
      totalAmount: grn.totalAmount || 0,
      packingForwardingCharge: grn.packingForwardingCharge || 0,
      taxAmount: grn.taxAmount || 0,
      roundOffType: grn.roundOffType || 'plus',
      roundOffValue: grn.roundOffValue || 0,
      billOfEntry: grn.billOfEntry,
      invoiceNumber: grn.invoiceNumber,
      invoiceDate: grn.invoiceDate,
      traceability: grn.traceability,
      grnRemarks: grn.grnRemarks,
      items: formattedItems,
      traceability: traceabilityArray,
      breakdownDetails: breakdownDetails,
      billFrom: billFromDetails,
      billTo: billToDetails,
      createdAt: grn.createdAt,
      createdBy: createdByDetails,
      updatedAt: grn.updatedAt,
    };

    res.status(200).json({
      success: true,
      message: "GRN retrieved successfully",
      data: responseData,
    });
  } catch (err) {
    console.error("Get GRN by ID error:", err);
    res.status(500).json({
      success: false,
      message: "Error retrieving data",
      error: err.message,
    });
  }
};

const approveGrn = async (req, res) => {
  try {
    const {id} = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid GRN ID",
      });
    }

    const grn = await Grn.findById(id);

    if (!grn) {
      return res.status(404).json({
        success: false,
        message: "GRN not found",
      });
    }

    grn.grnApproval = true;
    await grn.save();

    res.status(200).json({
      success: true,
      message: "GRN approved successfully",
      data: {
        id: grn._id,
        grnApproval: grn.grnApproval
      }
    });
  } catch (err) {
    console.error("Approve GRN error:", err);
    res.status(500).json({
      success: false,
      message: "Error approving GRN",
      error: err.message,
    });
  }
};

const getGrnsByPurchase = async (req, res) => {
  try {
    // Get all GRNs for this purchase
    const grns = await Grn.find({
      purchaseId: req.params.purchaseId,
      isDeleted: false
    }).sort({createdAt: -1});

    // Get all IIRs for these GRNs to check which GRNs have inspections
    const grnIds = grns.map(grn => grn._id);
    const iirs = await Iir.find({
      grnId: {$in: grnIds},
      isDeleted: false
    }).select('grnId');

    // Create a Set of GRN IDs that have IIRs
    const grnIdsWithIIR = new Set(iirs.map(iir => iir.grnId.toString()));

    // Transform GRNs to include hasIIR flag
    const grnsWithIIRStatus = grns.map(grn => {
      const grnObj = grn.toObject();
      const hasIIR = grnIdsWithIIR.has(grn._id.toString());

      return {
        ...grnObj,
        hasIIR: hasIIR  // true if ANY IIR exists for this GRN
      };
    });

    res.status(200).json({
      success: true,
      data: grnsWithIIRStatus
    });
  } catch (error) {
    console.error('Error fetching GRNs:', error);
    res.status(500).json({
      message: 'Error fetching GRNs',
      error: error.message
    });
  }
};

// Download report
const downloadGRNReport = async (req, res) => {
  try {
    const {
      status,
      vendorId,
    } = req.query;

    // Same search / date / approval filter as the GRN list page
    const query = await buildGrnListQuery(req.query);

    // Add status filter
    if (status && ['pending', 'completed', 'cancelled', 'partially_paid', 'paid'].includes(status)) {
      query.status = status;
    }

    // Add vendor filter
    if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
      query.vendorId = vendorId;
    }

    // Get ALL grns without pagination
    const grns = await Grn.find(query)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst profileImage')
      .populate('createdById', 'firstName lastName')
      .sort({createdAt: -1});

    // Get all GRN IDs
    const grnIds = grns.map(g => g._id);

    // Fetch all IIRs for these GRNs
    const iirs = await Iir.find({
      grnId: {$in: grnIds},
      isDeleted: false
    }).select('grnId itemId');

    // Group IIRs by GRN
    const iirMap = {};
    iirs.forEach(iir => {
      const key = iir.grnId.toString();
      if (!iirMap[key]) {
        iirMap[key] = [];
      }
      iirMap[key].push(iir);
    });

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('GRNs Report');

    // Add headers - with specified columns removed
    worksheet.columns = [
      {header: 'GRN Number', key: 'grnNumber', width: 20},
      {header: 'GRN Date', key: 'grnDate', width: 15},
      {header: 'Purchase Order ID', key: 'purchaseOrderId', width: 20},
      {header: 'Total Items', key: 'totalItems', width: 12},
      {header: 'Item Names', key: 'itemNames', width: 30},
      {header: 'Item Quantities', key: 'itemQuantities', width: 20},
      {header: 'Item Units', key: 'itemUnits', width: 15},
      {header: 'Created By', key: 'createdBy', width: 20},
    ];

    // Format date function
    const formatDate = (date) => {
      if (!date) return '';
      const d = new Date(date);
      return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
    };

    // Format date for Excel display
    const formatDateForDisplay = (date) => {
      if (!date) return '';
      const d = new Date(date);
      const day = d.getDate().toString().padStart(2, '0');
      const month = d.toLocaleString('default', {month: 'short'});
      const year = d.getFullYear();
      return `${day}, ${month} ${year}`;
    };

    // Process each GRN and add to worksheet
    grns.forEach(grn => {
      const grnKey = grn._id.toString();
      const totalItems = grn.items?.length || 0;
      const createdIirs = iirMap[grnKey]?.length || 0;

      // Extract item information
      const itemNames = grn.items?.map(item => item.name || 'Unknown') || [];
      const itemQuantities = grn.items?.map(item => item.qty || 0) || [];
      const itemUnits = grn.items?.map(item => item.unit || '') || [];

      // Format created by name
      const createdByName = grn.createdById
        ? `${grn.createdById.firstName || ''} ${grn.createdById.lastName || ''}`.trim()
        : 'N/A';

      worksheet.addRow({
        grnNumber: grn.grnNumber || 'N/A',
        grnDate: formatDateForDisplay(grn.grnDate),
        purchaseOrderId: grn.purchaseOrderId || 'N/A',
        totalItems: totalItems,
        itemNames: itemNames.join('\n'),
        itemQuantities: itemQuantities.join('\n'),
        itemUnits: itemUnits.join('\n'),
        createdBy: createdByName,
      });
    });

    // Style the header row
    worksheet.getRow(1).font = {bold: true};
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFE0E0E0'} // Gray header
    };
    // worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; // White text

    // Apply text wrapping and styling to all rows
    for (let i = 2; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);

      // Apply wrapping to item columns (E, F, G)
      for (let j = 5; j <= 7; j++) { // Columns for item details
        const cell = row.getCell(j);
        cell.alignment = {
          wrapText: true,
          vertical: 'top',
          horizontal: 'left'
        };
      }

      // Center align total items column
      const totalItemsCell = row.getCell(4);
      totalItemsCell.alignment = {
        vertical: 'middle',
        horizontal: 'center'
      };

      // Auto-adjust row height
      row.height = undefined;
    }

    // Style the header row alignment
    worksheet.getRow(1).eachCell(cell => {
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true
      };
      cell.border = {
        bottom: {style: 'thin'},
        top: {style: 'thin'},
        left: {style: 'thin'},
        right: {style: 'thin'}
      };
    });

    // Add borders to all cells
    for (let i = 1; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);
      row.eachCell(cell => {
        cell.border = {
          top: {style: 'thin'},
          left: {style: 'thin'},
          bottom: {style: 'thin'},
          right: {style: 'thin'}
        };
      });
    }

    // Auto-filter for better data viewing
    worksheet.autoFilter = {
      from: 'A1',
      to: `H${worksheet.rowCount}`
    };

    // Set column widths for better readability
    worksheet.getColumn(1).width = 20; // GRN Number
    worksheet.getColumn(2).width = 15; // GRN Date
    worksheet.getColumn(3).width = 20; // Purchase Order ID
    worksheet.getColumn(4).width = 12; // Total Items
    worksheet.getColumn(5).width = 30; // Item Names
    worksheet.getColumn(6).width = 20; // Item Quantities
    worksheet.getColumn(7).width = 15; // Item Units
    worksheet.getColumn(8).width = 20; // Created By

    // Set response headers for Excel download
    const dateStr = formatDate(new Date()).replace(/\//g, '-');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=grns-report-${dateStr}.xlsx`
    );

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Download GRN report error:', err);
    res.status(500).json({
      message: 'Error generating GRN report',
      error: err.message
    });
  }
};

module.exports = {
  updateGrn,
  createGrn,
  deleteGrn,
  getPurchaseForGrn,
  getAllPurchasesForGRN,
  getAllGRNPendings,
  getAllGrnList,
  getAllGrns,
  getGrnById,
  viewGrnById,
  approveGrn,
  getGrnsByPurchase,
  downloadGRNReport
};
