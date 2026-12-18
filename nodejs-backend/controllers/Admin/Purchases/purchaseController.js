const mongoose = require('mongoose');
const Purchase = require('@models/Purchase');
const PurchaseOrder = require('@models/PurchaseOrder');
const SupplierPayment = require('@models/SupplierPayment');
const Supplier = require('@models/Supplier');
const Inventory = require('@models/Inventory');
const Product = require('@models/Product');
const User = require('@models/User');
const {body, validationResult} = require('express-validator');
const {sendMail} = require("@utils/mailer");
const CompanySettings = require('@models/CompanySettings');
const ExcelJS = require('exceljs');
const getImageUrl = require('@utils/getImageUrl');
const generateDocId = require('@utils/generateDocId');
const Grn = require('@models/Grn')

// Auto calculate totals
const round4 = (num) => Math.round(num * 10000) / 10000;

const createPurchase = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log("Error here")
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({errors: errors.array()});
    }

    const {
      purchaseOrderId,
      userId,
      billFrom,
      billTo,
      referenceNo,
      purchaseDate,
      dueDate,
      shippingTo,
      receiverName,
      receiverPhone,
      items,
      termsOfDelivery,
      termsAndCondition,
      termsOfPayment,
      dispatchedThrough,
      destination,
      paymentMode,
      subTotal,
      totalTax,
      totalDiscount,
      grandTotal,
      sign_type,
      signatureId,
      signatureName,
      checkNumber,
      bank,
      sp_amount,
      sp_paid_amount,
      currencyId,
    } = req.body;

    const billFromUser = await User.findById(billFrom).session(session);
    const billToUser = await Supplier.findById(billTo).session(session);
    if (!billFromUser || !billToUser) {
      await session.abortTransaction();
      session.endSession();
      return res.status(422).json({message: 'Invalid bill from or bill to user ID'});
    }



    const validSignatureTypes = ['none', 'digitalSignature', 'eSignature'];
    if (sign_type && !validSignatureTypes.includes(sign_type)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({message: 'Invalid signature type'});
    }

    // Signature Required
    // if (sign_type === 'eSignature') {
    //   if (!req.file) {
    //     await session.abortTransaction();
    //     session.endSession();
    //     return res.status(400).json({ message: 'Signature image is required for eSignature' });
    //   }
    //   if (!signatureName) {
    //     await session.abortTransaction();
    //     session.endSession();
    //     return res.status(400).json({ message: 'Signature name is required for eSignature' });
    //   }
    // }

    const calculatedSubTotal = subTotal || items.reduce((sum, item) => sum + (item.amount || (item.quantity * (item.rate || 0))), 0);
    const calculatedTotalDiscount = totalDiscount || items.reduce((sum, item) => sum + (item.discount || 0), 0);
    const calculatedTotalTax = totalTax || items.reduce((sum, item) => sum + (item.tax || 0), 0);

    const calculatedGrandTotal = grandTotal || (
      calculatedSubTotal
      + calculatedTotalTax
      - calculatedTotalDiscount
      + amortizationAmount
      + freightAmount
    );

    let status = req.body.status || 'pending';
    let paidAmount = 0;
    let balanceAmount = calculatedGrandTotal;
    if (sp_amount && sp_paid_amount && status === 'paid') {
      if (sp_paid_amount === sp_amount) {
        status = 'paid';
        paidAmount = sp_paid_amount;
        balanceAmount = 0;
      } else {
        status = 'partially_paid';
        paidAmount = sp_paid_amount;
        balanceAmount = sp_amount - sp_paid_amount;
      }
    }

    let purchaseId = req.body.purchaseId;
    if (!purchaseId) {
      const count = await PurchaseOrder.countDocuments().session(session);
      purchaseId = `PO-${String(count + 1).padStart(6, '0')}`;
    }

    const purchase = new Purchase({
      purchaseOrderId,
      vendorId: billTo,
      purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
      dueDate: dueDate ? new Date(dueDate) : null,
      referenceNo: referenceNo || '',
      items: items.map(item => ({
        id: item.id,
        name: item.name,
        code: item.code,
        hsn_number: item.hsn_number,
        unit: item.unit,
        qty: item.qty,
        rate: item.rate,
        discount: item.discount,
        tax: item.tax,
        tax_group_id: item.tax_group_id,
        discount_type: item.discount_type,
        discount_value: item.discount_value,
        amount: item.amount
      })),
      status,
      shippingTo,
      receiverName,
      receiverPhone,
      paymentMode,
      taxableAmount: subTotal || calculatedSubTotal,
      totalDiscount: totalDiscount || calculatedTotalDiscount,
      totalTax: totalTax || calculatedTotalTax,
      roundOff: req.body.roundOff || false,
      totalAmount: grandTotal || calculatedGrandTotal,
      amortization: amortizationAmount,
      freight: freightAmount,
      paidAmount,
      balanceAmount,
      bank: bank || null,
      termsOfDelivery: termsOfDelivery || '',
      termsAndCondition: termsAndCondition || '',
      termsOfPayment: termsOfPayment || '',
      dispatchedThrough: dispatchedThrough || '',
      destination: destination || '',
      // For required
      // sign_type: sign_type || 'none',
      // signatureId: signatureId || null,
      // signatureImage: sign_type === 'eSignature' ? req.file.path : null,
      // signatureName: sign_type === 'eSignature' ? signatureName : null,
      sign_type: sign_type || 'none',
      signatureId: signatureId || null,
      signatureImage: req.file?.path || null,
      signatureName: signatureName || null,
      checkNumber: checkNumber || null,
      currencyId,
      userId,
      billFrom,
      billTo
    });

    await purchase.save({session});

    if (purchaseOrderId) {
      await PurchaseOrder.findOneAndUpdate(
        {purchaseOrderId},
        {status: status === 'paid' ? 'completed' : status === 'cancelled' ? 'cancelled' : 'pending'},
        {session}
      );
    }

    if (status === 'paid' || status === 'partially_paid') {
      const supplierPayment = new SupplierPayment({
        purchaseId: purchase._id,
        supplierId: billTo,
        referenceNumber: req.body.sp_referenceNumber || '',
        paymentDate: req.body.sp_paymentDate || '',
        paymentMode: req.body.sp_paymentMode || '',
        amount: req.body.sp_amount || '',
        paidAmount: req.body.sp_amount || '',
        dueAmount: req.body.sp_due_amount || '',
        termsOfDelivery: req.body.sp_termsOfDelivery || '',
        createdBy: userId
      });
      await supplierPayment.save({session});
    }

    if (status === 'paid' || status === 'partially_paid') {
      for (const item of items) {
        let inventory = await Inventory.findOne({productId: item.id}).session(session);
        if (!inventory) {
          inventory = new Inventory({productId: item.id, userId, quantity: 0});
        }
        const previousQuantity = inventory.quantity;
        inventory.quantity += item.qty || 0;
        inventory.inventory_history.push({
          unitId: item.unit,
          quantity: previousQuantity,
          termsOfDelivery: `Stock in from purchase ${purchase.purchaseId}`,
          type: 'stock_in',
          adjustment: item.qty || 0,
          referenceId: purchase._id,
          referenceType: 'purchase',
          createdBy: userId
        });
        await inventory.save({session});
      }
    }

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      message: 'Purchase created successfully',
      data: {purchase}
    });

    if (billToUser?.email && process.env.SMTP_EMAIL && process.env.SMTP_PASSWORD) {
      try {
        await sendMail({
          from: `"Your Company" <${process.env.SMTP_EMAIL}>`,
          to: billToUser.email,
          subject: "New Purchase Created",
          html: `
            <h3>Hello ${billToUser.name},</h3>
            <p>A new purchase has been created for you.</p>
            <p><strong>Reference No:</strong> ${purchase.referenceNo}</p>
            <p><strong>Total Amount:</strong> ${purchase.totalAmount}</p>
            <p>Purchase Date: ${new Date(purchase.purchaseDate).toLocaleDateString()}</p>
            <br>
            <p>Best Regards,<br>Your Company</p>
          `
        });
      } catch (emailErr) {
        console.error("Failed to send purchase email:", emailErr.message);
      }
    }

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error(err);
    res.status(500).json({message: 'Error creating purchase', error: err.message});
  }
};

const createPurchaseFromPO = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {purchaseOrderId} = req.body;
    const userId = req.user; // Assuming you have auth middleware setting req.user

    // 1. Get the Purchase Order
    if (!mongoose.Types.ObjectId.isValid(purchaseOrderId)) {
      throw new Error('Invalid Purchase Order ID');
    }

    const purchaseOrder = await PurchaseOrder.findById(purchaseOrderId).session(session);
    if (!purchaseOrder) {
      throw new Error('Purchase Order not found');
    }

    // 2. Check if already converted
    const existingPurchase = await Purchase.findOne({purchaseOrderId}).session(session);
    if (existingPurchase) {
      throw new Error('Purchase Order already converted to Purchase');
    }

    // Generate purchase Id
    const purchaseId = await generateDocId("PUR", session);

    // 3. Create Purchase from Purchase Order
    const purchase = new Purchase({
      purchaseId,
      purchaseOrderId: purchaseOrder._id,
      vendorId: purchaseOrder.vendorId,
      purchaseDate: purchaseOrder.purchaseOrderDate,
      dueDate: purchaseOrder.dueDate,
      referenceNo: purchaseOrder.referenceNo,
      items: purchaseOrder.items.map(item => ({
        id: item.id,
        name: item.name,
        code: item.code,
        hsn_number: item.hsn_number,
        unit: item.unit,
        qty: item.qty,
        rate: item.rate,
        discount: item.discount,
        tax: item.tax,
        tax_group_id: item.tax_group_id,
        discount_type: item.discount_type,
        discount_value: item.discount_value,
        amount: item.amount,
        taxBreakdown: item.taxBreakdown || {}
      })),
      status: purchaseOrder.status === 'completed' ? 'pending' : purchaseOrder.status,
      shippingTo: purchaseOrder.shippingTo,
      receiverName: purchaseOrder.receiverName,
      receiverPhone: purchaseOrder.receiverPhone,
      paymentMode: purchaseOrder.paymentMode,
      taxableAmount: purchaseOrder.taxableAmount,
      totalDiscount: purchaseOrder.totalDiscount,
      totalTax: purchaseOrder.vat,
      roundOff: purchaseOrder.roundOff,
      totalAmount: purchaseOrder.TotalAmount,
      amortization: purchaseOrder.amortization || 0,
      freight: purchaseOrder.freight || 0,
      taxBreakdown: purchaseOrder.taxBreakdown || {},
      bank: purchaseOrder.bank,
      termsOfDelivery: purchaseOrder.termsOfDelivery,
      termsAndCondition: purchaseOrder.termsAndCondition,
      termsOfPayment: purchaseOrder.termsOfPayment,
      dispatchedThrough: purchaseOrder.dispatchedThrough,
      currencyId: purchaseOrder.currencyId,
      purchaseValue: purchaseOrder.purchaseValue,
      statusFlag: purchaseOrder.status === 'completed' ? 'pending' : purchaseOrder.status,
      destination: purchaseOrder.destination,
      sign_type: purchaseOrder.sign_type,
      signatureId: purchaseOrder.signatureId,
      signatureImage: purchaseOrder.signatureImage,
      signatureName: purchaseOrder.signatureName,
      userId: purchaseOrder.userId,
      createdById: purchaseOrder.createdById,
      updatedById: purchaseOrder.updatedById,
      billFrom: purchaseOrder.billFrom,
      billTo: purchaseOrder.billTo
    });

    await purchase.save({session});

    // 4. Update Purchase Order status
    purchaseOrder.status = 'completed';
    await purchaseOrder.save({session});

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      message: 'Purchase Order converted to Purchase successfully',
      data: purchase
    });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error(err);
    res.status(500).json({
      message: 'Error converting Purchase Order to Purchase',
      error: err.message
    });
  }
};

const updatePurchase = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({errors: errors.array()});
    }

    const {
      _id,
      purchaseId,
      userId,
      billFrom,
      billTo,
      referenceNo,
      purchaseDate,
      dueDate,
      shippingTo,
      receiverName,
      receiverPhone,
      items,
      termsOfDelivery,
      termsAndCondition,
      termsOfPayment,
      dispatchedThrough,
      destination,
      paymentMode,
      subTotal,
      totalTax,
      totalDiscount,
      grandTotal,
      sign_type,
      signatureId,
      signatureName,
      checkNumber,
      bank,
      currencyId,
      sp_amount,
      sp_paid_amount,
      status: reqStatus,
      taxBreakdown,
      amortization,
      freight
    } = req.body;

    if (!_id) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({message: 'Purchase ID is required'});
    }

    const purchase = await Purchase.findById(_id).session(session);
    if (!purchase) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({message: 'Purchase not found'});
    }

    const billFromUser = await User.findById(billFrom).session(session);
    const billToUser = await Supplier.findById(billTo).session(session);
    if (!billFromUser || !billToUser) {
      await session.abortTransaction();
      session.endSession();
      return res.status(422).json({message: 'Invalid bill from or bill to user ID'});
    }

    // Signature validation
    const validSignatureTypes = ['none', 'digitalSignature', 'eSignature'];
    let normalizedSignType = sign_type || purchase.sign_type;

    if (normalizedSignType && !validSignatureTypes.includes(normalizedSignType)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({message: 'Invalid signature type'});
    }

    // Handle signature normalization
    let normalizedSignatureId = purchase.signatureId;
    let normalizedSignatureImage = purchase.signatureImage;
    let normalizedSignatureName = purchase.signatureName;

    if (normalizedSignType === 'eSignature') {
      normalizedSignatureImage = req.file ? req.file.path : purchase.signatureImage;
      normalizedSignatureName = signatureName || purchase.signatureName;
      normalizedSignatureId = null;
    } else if (normalizedSignType === 'digitalSignature') {
      normalizedSignatureId = signatureId || purchase.signatureId;
      normalizedSignatureImage = null;
      normalizedSignatureName = null;
    } else if (normalizedSignType === 'none') {
      normalizedSignatureId = null;
      normalizedSignatureImage = null;
      normalizedSignatureName = null;
    }

    // Process items with tax breakdown - FIXED VERSION
    let processedItems = [];
    if (items && Array.isArray(items)) {
      processedItems = items.map(item => {
        // Handle tax_group_id - could be object or string
        let taxGroupId = null;
        if (item.tax_group_id && typeof item.tax_group_id === 'string' && item.tax_group_id.trim() !== '') {
          taxGroupId = item.tax_group_id;
        }

        // Parse taxBreakdown if it's a string
        let itemTaxBreakdown = item.taxBreakdown || [];
        if (typeof itemTaxBreakdown === 'string') {
          try {
            itemTaxBreakdown = JSON.parse(itemTaxBreakdown);
          } catch (e) {
            itemTaxBreakdown = [];
          }
        }

        return {
          id: item.id,
          name: item.name,
          code: item.code,
          hsn_number: item.hsn_number,
          unit: item.unit,
          qty: Number(item.qty) || 0,
          rate: Number(item.rate) || 0,
          discount: Number(item.discount) || 0,
          tax: Number(item.tax) || 0,
          tax_group_id: taxGroupId,
          discount_type: item.discount_type || 'Fixed',
          discount_value: Number(item.discount_value) || 0,
          amount: Number(item.amount) || 0,
          taxBreakdown: itemTaxBreakdown
        };
      });
    } else {
      processedItems = purchase.items;
    }

    // Handle amortization and freight values
    const amortizationAmount = amortization !== undefined ? Number(amortization) : (purchase.amortization || 0);
    const freightAmount = freight !== undefined ? Number(freight) : (purchase.freight || 0);

    // Validate non-negative values
    if (amortizationAmount < 0 || freightAmount < 0) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        message: 'Amortization and freight cannot be negative'
      });
    }

    // Calculations
    const calculatedSubTotal = subTotal !== undefined ? Number(subTotal) :
      processedItems.reduce((sum, item) => sum + (item.qty * item.rate), 0);

    const calculatedTotalDiscount = totalDiscount !== undefined ? Number(totalDiscount) :
      processedItems.reduce((sum, item) => sum + (item.discount || 0), 0);

    const calculatedTotalTax = totalTax !== undefined ? Number(totalTax) :
      processedItems.reduce((sum, item) => sum + (item.tax || 0), 0);

    // Calculate grand total
    let calculatedGrandTotal;
    if (grandTotal !== undefined) {
      calculatedGrandTotal = Number(grandTotal);
    } else {
      calculatedGrandTotal = calculatedSubTotal
        - calculatedTotalDiscount
        + calculatedTotalTax
        + amortizationAmount
        + freightAmount;
    }

    // Parse overall taxBreakdown
    let overallTaxBreakdown = purchase.taxBreakdown || {};
    if (taxBreakdown) {
      if (typeof taxBreakdown === 'string') {
        try {
          overallTaxBreakdown = JSON.parse(taxBreakdown);
        } catch (e) {
          overallTaxBreakdown = {};
        }
      } else {
        overallTaxBreakdown = taxBreakdown;
      }
    }

    let status = reqStatus || purchase.status || 'pending';
    let paidAmount = 0;
    let balanceAmount = calculatedGrandTotal;

    if (sp_amount && sp_paid_amount) {
      if (Number(sp_paid_amount) >= Number(sp_amount)) {
        status = 'paid';
        paidAmount = Number(sp_amount);
        balanceAmount = 0;
      } else {
        status = 'partially_paid';
        paidAmount = Number(sp_paid_amount);
        balanceAmount = Number(sp_amount) - Number(sp_paid_amount);
      }
    }

    // Revert previous inventory changes before updating
    if (purchase.status === 'paid' || purchase.status === 'partially_paid') {
      for (const item of purchase.items) {
        const inventory = await Inventory.findOne({productId: item.id}).session(session);
        if (inventory) {
          inventory.quantity -= item.qty || 0;
          inventory.inventory_history.push({
            unitId: item.unit,
            quantity: inventory.quantity + (item.qty || 0),
            termsOfDelivery: `Stock reverted from purchase update ${purchase.purchaseId}`,
            type: 'stock_out',
            adjustment: -(item.qty || 0),
            referenceId: purchase._id,
            referenceType: 'purchase',
            createdBy: userId
          });
          await inventory.save({session});
        }
      }
    }

    // Update purchase
    purchase.vendorId = billTo;
    purchase.purchaseDate = purchaseDate ? new Date(purchaseDate) : purchase.purchaseDate;
    purchase.dueDate = dueDate ? new Date(dueDate) : purchase.dueDate;
    purchase.referenceNo = referenceNo || purchase.referenceNo;
    purchase.items = processedItems;
    purchase.status = status;
    purchase.shippingTo = shippingTo !== undefined ? shippingTo : purchase.shippingTo;
    purchase.receiverName = receiverName !== undefined ? receiverName : purchase.receiverName;
    purchase.receiverPhone = receiverPhone !== undefined ? receiverPhone : purchase.receiverPhone;
    purchase.paymentMode = paymentMode || purchase.paymentMode;
    purchase.taxableAmount = calculatedSubTotal;
    purchase.totalDiscount = calculatedTotalDiscount;
    purchase.totalTax = calculatedTotalTax;
    purchase.totalAmount = calculatedGrandTotal;
    purchase.paidAmount = paidAmount;
    purchase.balanceAmount = balanceAmount;
    purchase.termsOfDelivery = termsOfDelivery !== undefined ? termsOfDelivery : purchase.termsOfDelivery;
    purchase.termsAndCondition = termsAndCondition !== undefined ? termsAndCondition : purchase.termsAndCondition;
    purchase.termsOfPayment = termsOfPayment !== undefined ? termsOfPayment : purchase.termsOfPayment;
    purchase.dispatchedThrough = dispatchedThrough !== undefined ? dispatchedThrough : purchase.dispatchedThrough;
    purchase.destination = destination !== undefined ? destination : purchase.destination;
    purchase.currencyId = currencyId || purchase.currencyId;
    purchase.sign_type = normalizedSignType;
    purchase.signatureId = normalizedSignatureId;
    purchase.signatureImage = normalizedSignatureImage;
    purchase.signatureName = normalizedSignatureName;
    purchase.checkNumber = checkNumber || purchase.checkNumber;
    purchase.bank = bank || purchase.bank;
    purchase.userId = userId;
    purchase.billFrom = billFrom;
    purchase.billTo = billTo;
    purchase.taxBreakdown = overallTaxBreakdown;
    purchase.amortization = amortizationAmount;
    purchase.freight = freightAmount;

    await purchase.save({session});

    // Update inventory for new items
    if (status === 'paid' || status === 'partially_paid') {
      for (const item of processedItems) {
        let inventory = await Inventory.findOne({productId: item.id}).session(session);
        if (!inventory) {
          inventory = new Inventory({productId: item.id, userId, quantity: 0});
        }
        const previousQuantity = inventory.quantity;
        inventory.quantity += item.qty || 0;
        inventory.inventory_history.push({
          unitId: item.unit,
          quantity: previousQuantity,
          termsOfDelivery: `Stock in from updated purchase ${purchase.purchaseId}`,
          type: 'stock_in',
          adjustment: item.qty || 0,
          referenceId: purchase._id,
          referenceType: 'purchase',
          createdBy: userId
        });
        await inventory.save({session});
      }
    }

    // Update supplier payment
    await SupplierPayment.deleteMany({purchaseId: purchase._id}).session(session);
    if (status === 'paid' || status === 'partially_paid') {
      const supplierPayment = new SupplierPayment({
        purchaseId: purchase._id,
        supplierId: billTo,
        referenceNumber: req.body.sp_referenceNumber || '',
        paymentDate: req.body.sp_paymentDate || '',
        paymentMode: req.body.sp_paymentMode || '',
        amount: req.body.sp_amount || '',
        paidAmount: req.body.sp_amount || '',
        dueAmount: req.body.sp_due_amount || '',
        termsOfDelivery: req.body.sp_termsOfDelivery || '',
        createdBy: userId
      });
      await supplierPayment.save({session});
    }

    await session.commitTransaction();
    session.endSession();

    // Fetch updated purchase with populated fields
    const updatedPurchase = await Purchase.findById(purchase._id)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone address')
      .populate('billTo', 'firstName lastName email profileImage phone supplier_address fc_id')
      .populate({
        path: 'items.tax_group_id',
        model: 'TaxGroup',
        select: 'name tax_name tax_rates total_tax_rate'
      })
      .populate('currencyId');

    res.status(200).json({
      message: 'Purchase updated successfully',
      data: updatedPurchase
    });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Error updating purchase:', err);
    res.status(500).json({
      message: 'Error updating purchase',
      error: err.message
    });
  }
};

// Get all purchases
const getAllPurchases = async (req, res) => {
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
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst profileImage')
      .populate({
        path: 'bank',
        model: 'BankDetail',
        select: 'bankName accountNumber accountHoldername IFSCCode'
      })
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .populate('updatedById', 'firstName lastName')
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
        dueDate: purchase.dueDate ? formatDate(purchase.dueDate) : null,
        referenceNo: purchase.referenceNo,
        statusFlag: purchase.statusFlag,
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
        updatedBy: purchase.updatedById ? {
          id: purchase.updatedById._id,
          name: `${purchase.updatedById.firstName || ''} ${purchase.updatedById.lastName || ''}`.trim()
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

const listPurchasesMinimal = async (req, res) => {
  try {
    const {search = ''} = req.query;

    // Build query
    const query = {
      isDeleted: false
    };

    // Add search filter if search term exists
    if (search) {
      query.$or = [
        {purchaseId: {$regex: search, $options: 'i'}},
        {purchaseOrderId: {$regex: search, $options: 'i'}},
        {referenceNo: {$regex: search, $options: 'i'}},
        {'vendorId.name': {$regex: search, $options: 'i'}}
      ];
    }

    // Get purchases with different limits based on search
    const purchases = await Purchase.find(query)
      .select('_id purchaseId referenceNo purchaseDate status totalAmount vendorId')
      .populate('vendorId', 'name') // Minimal vendor info
      .sort({createdAt: -1})
      .limit(search ? 0 : 20); // No limit when searching, limit 20 otherwise

    // Get payment details for these purchases
    const paymentDetails = await SupplierPayment.find({
      purchaseId: {$in: purchases.map(p => p._id)}
    }).select('purchaseId amount paidAmount dueAmount paymentDate');

    // Create a map of purchaseId to payment details for quick lookup
    const paymentMap = paymentDetails.reduce((map, payment) => {
      map[payment.purchaseId.toString()] = {
        amount: payment.amount,
        paidAmount: payment.paidAmount,
        dueAmount: payment.dueAmount,
        paymentDate: payment.paymentDate
      };
      return map;
    }, {});

    // Format response
    const formattedPurchases = purchases.map(purchase => {
      const paymentInfo = paymentMap[purchase._id.toString()] || null;

      return {
        id: purchase._id,
        purchaseId: purchase.purchaseId,
        referenceNo: purchase.referenceNo,
        purchaseDate: purchase.purchaseDate,
        status: purchase.status,
        totalAmount: purchase.totalAmount,
        vendor: purchase.vendorId ? {
          id: purchase.vendorId._id,
          name: purchase.vendorId.name
        } : null,
        // Add payment details if available
        payment: paymentInfo ? {
          amount: paymentInfo.amount,
          paidAmount: paymentInfo.paidAmount,
          dueAmount: paymentInfo.dueAmount,
          paymentDate: paymentInfo.paymentDate
        } : null
      };
    });

    res.status(200).json({
      success: true,
      message: search
        ? 'Search results for paid purchases retrieved successfully'
        : 'Last 20 paid purchases retrieved successfully',
      data: formattedPurchases,
      meta: {
        count: purchases.length,
        isSearchResult: !!search
      }
    });

  } catch (err) {
    console.error('List minimal purchases error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching purchases',
      error: err.message
    });
  }
};

const listGRNsPending = async (req, res) => {
  try {
    const {search = ''} = req.query;
    const userId = req.user;

    const query = {
      userId,
      isDeleted: false,
      // balanceAmount: {$gt: 0}
    };

    // Search GRN number / invoice / reference / purchase order
    if (search.trim()) {
      query.$or = [
        {
          grnNumber: {
            $regex: search.trim(),
            $options: 'i'
          }
        },
        {
          referenceNo: {
            $regex: search.trim(),
            $options: 'i'
          }
        },
        {
          invoiceNumber: {
            $regex: search.trim(),
            $options: 'i'
          }
        },
        {
          purchaseOrderId: {
            $regex: search.trim(),
            $options: 'i'
          }
        }
      ];
    }

    const grns = await Grn.find(query)
      .select(`
        _id
        grnNumber
        purchaseId
        purchaseOrderId
        referenceNo
        grnDate
        dueDate
        status
        totalAmount
        paidAmount
        balanceAmount
        billTo
        currencyId
      `)
      .populate('billTo', 'name supplier_name')
      .populate('currencyId', 'name symbol amount')
      .populate('purchaseId', 'purchaseId purchaseOrderId')
      .sort({createdAt: -1})
      .limit(search.trim() ? 0 : 20)
      .lean();

    if (!grns.length) {
      return res.status(200).json({
        success: true,
        message: 'No pending GRNs found',
        data: [],
        meta: {
          count: 0,
          isSearchResult: !!search.trim()
        }
      });
    }

    const paymentDetails = await SupplierPayment.aggregate([
      {
        $match: {
          grnId: {
            $in: grns.map(grn => new mongoose.Types.ObjectId(grn._id))
          },
          isDeleted: false
        }
      },
      {
        $group: {
          _id: "$grnId",
          totalPaid: {$sum: "$paidAmount"},
          paymentCount: {$sum: 1}
        }
      }
    ]);

    const paymentMap = paymentDetails.reduce((acc, payment) => {
      acc[payment._id.toString()] = {
        totalPaid: payment.totalPaid,
        paymentCount: payment.paymentCount
      };
      return acc;
    }, {});

    const formattedGRNs = grns
      .map(grn => {
        const totalAmount = round4(Number(grn.totalAmount || 0));

        const payment = paymentMap[grn._id.toString()] || {
          totalPaid: 0,
          paymentCount: 0
        };

        const paidAmount = round4(payment.totalPaid);
        const dueAmount = round4(totalAmount - paidAmount);

        return {
          id: grn._id,
          grnNumber: grn.grnNumber,
          purchaseId: grn.purchaseId
            ? grn.purchaseId.purchaseId
            : null,
          purchaseObjectId: grn.purchaseId
            ? grn.purchaseId._id
            : null,
          purchaseOrderId: grn.purchaseOrderId,
          referenceNo: grn.referenceNo,
          grnDate: grn.grnDate,
          dueDate: grn.dueDate,
          status: grn.status,
          totalAmount,
          vendor: grn.billTo
            ? {
              id: grn.billTo._id,
              name: grn.billTo.name || grn.billTo.supplier_name || ""
            }
            : null,
          currency: grn.currencyId
            ? {
              id: grn.currencyId._id,
              name: grn.currencyId.name,
              symbol: grn.currencyId.symbol,
              amount: round4(grn.currencyId.amount || 1)
            }
            : null,
          payment: {
            amount: totalAmount,
            paidAmount,
            dueAmount,
            paymentDate: null
          }
        };
      })
      .filter(grn => grn.payment.dueAmount > 0);

    return res.status(200).json({
      success: true,
      message: search.trim()
        ? 'Search results for pending GRNs retrieved successfully'
        : 'Pending GRNs retrieved successfully',

      data: formattedGRNs,

      meta: {
        count: formattedGRNs.length,
        isSearchResult: !!search.trim()
      }
    });

  } catch (err) {
    console.error('List pending GRNs error:', err);

    return res.status(500).json({
      success: false,
      message: 'Error fetching pending GRNs',
      error: err.message
    });
  }
};

// Get purchase by ID
const getPurchaseById = async (req, res) => {
  try {
    const purchase = await Purchase.findById(req.params.id)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone address')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id profileImage')
      .populate({
        path: 'items.tax_group_id',
        model: 'TaxGroup',
        select: 'name tax_name tax_rates'
      })
      .populate({
        path: 'bank',
        model: 'BankDetail',
        select: 'bankName accountNumber accountHoldername IFSCCode branchName'
      })
      .populate({
        path: 'paymentMode',
        model: 'PaymentMode',
        select: 'name slug status'
      })
      .populate({
        path: 'signatureId',
        model: 'Signature',
        select: 'signatureName signatureImage createdAt'
      })
      .populate('currencyId');

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: 'Purchase not found'
      });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}/`;

    // Vendor details
    const vendorDetails = purchase.vendorId ? {
      id: purchase.vendorId._id,
      name: `${purchase.vendorId.firstName || ''} ${purchase.vendorId.lastName || ''}`.trim(),
      email: purchase.vendorId.email || null,
      phone: purchase.vendorId.phone || null
    } : null;

    // User details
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
      address: purchase.billFrom.address || null,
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
      supplier_address: purchase.billTo.supplier_address || null,
      supplier_gst: purchase.billTo.supplier_gst || null,
      fc_id: purchase.billTo.fc_id || null,
      profileImage: getImageUrl(purchase.billTo.profileImage) || ""
    } : null;

    // Format currency details
    const currencyDetails = purchase.currencyId ? {
      id: purchase.currencyId._id,
      name: purchase.currencyId.name || '',
      code: purchase.currencyId.code || '',
      symbol: purchase.currencyId.symbol || '',
      isDefault: purchase.currencyId.isDefault || false
    } : null;

    const bankDetails = purchase.bank ? {
      id: purchase.bank._id,
      name: purchase.bank.bankName || null,
      accountNumber: purchase.bank.accountNumber || null,
      accountHolderName: purchase.bank.accountHoldername || null,
      ifscCode: purchase.bank.IFSCCode || null,
      branchName: purchase.bank.branchName || null
    } : null;

    const paymentModeDetails = purchase.paymentMode ? {
      id: purchase.paymentMode._id,
      name: purchase.paymentMode.name || null,
      slug: purchase.paymentMode.slug || null,
      status: purchase.paymentMode.status ?? null
    } : null;

    // Signature details
    let signatureDetails = null;
    if (purchase.sign_type === 'eSignature') {
      const signatureImage = purchase.signatureImage
        ? `${baseUrl}${purchase.signatureImage.replace(/\\/g, '/')}`
        : null;
      signatureDetails = {
        name: purchase.signatureName || null,
        image: signatureImage,
        type: 'eSignature'
      };
    } else if (purchase.signatureId) {
      const signatureImage = purchase.signatureId.signatureImage
        ? `${baseUrl}${purchase.signatureId.signatureImage.replace(/\\/g, '/')}`
        : null;
      signatureDetails = {
        id: purchase.signatureId._id,
        name: purchase.signatureId.signatureName || null,
        image: signatureImage,
        createdAt: purchase.signatureId.createdAt,
        type: 'digitalSignature'
      };
    }

    // Items with tax breakdown
    const formattedItems = purchase.items.map(item => {
      // Extract tax group ID properly
      let taxGroupId = null;
      let taxGroupDetails = null;

      const totalTaxRate = item.taxBreakdown?.reduce(
        (sum, tax) => sum + (tax.rate || 0),
        0
      ) || 0;

      if (item.tax_group_id) {
        taxGroupId = item.tax_group_id._id;
        taxGroupDetails = {
          id: item.tax_group_id._id,
          name: item.tax_group_id.tax_name || item.tax_group_id.name,
          total_tax_rate: totalTaxRate,
          tax_rates: item.tax_group_id.tax_rates || []
        };
      }

      return {
        id: item.id,
        name: item.name,
        code: item.code,
        hsn_number: item.hsn_number,
        unit: item.unit,
        qty: item.qty,
        rate: item.rate,
        discount: item.discount,
        tax: item.tax,
        tax_group_id: taxGroupId,
        tax_group: taxGroupDetails,
        discount_type: item.discount_type,
        discount_value: item.discount_value,
        amount: item.amount,
        taxBreakdown: item.taxBreakdown || []
      };
    });

    // Calculate overall tax breakdown
    const overallTaxBreakdown = {};
    purchase.items.forEach(item => {
      if (item.taxBreakdown && Array.isArray(item.taxBreakdown)) {
        item.taxBreakdown.forEach(tax => {
          const key = tax.taxName;
          overallTaxBreakdown[key] = (overallTaxBreakdown[key] || 0) + tax.amount;
        });
      }
    });

    // Final response
    const responseData = {
      id: purchase._id,
      purchaseId: purchase.purchaseId,
      purchaseOrderId: purchase.purchaseOrderId,
      vendor: vendorDetails,
      user: userDetails,
      purchaseDate: purchase.purchaseDate,
      dueDate: purchase.dueDate,
      referenceNo: purchase.referenceNo,
      status: purchase.status,
      shippingTo: purchase.shippingTo,
      receiverName: purchase.receiverName,
      receiverPhone: purchase.receiverPhone,
      paymentMode: paymentModeDetails,
      taxableAmount: purchase.taxableAmount,
      totalDiscount: purchase.totalDiscount,
      totalTax: purchase.totalTax,
      totalAmount: purchase.totalAmount,
      paidAmount: purchase.paidAmount,
      balanceAmount: purchase.balanceAmount,
      amortization: purchase.amortization || 0,
      freight: purchase.freight || 0,
      items: formattedItems,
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
      currencyId: purchase.currencyId?._id || '',
      checkNumber: purchase.checkNumber,
      roundOff: purchase.roundOff,
      taxBreakdown: overallTaxBreakdown,
      createdAt: purchase.createdAt,
      updatedAt: purchase.updatedAt
    };

    res.status(200).json({
      success: true,
      message: 'Purchase retrieved successfully',
      data: responseData
    });
  } catch (err) {
    console.error('Get purchase by ID error:', err);
    res.status(500).json({
      success: false,
      message: 'Error retrieving purchase',
      error: err.message
    });
  }
};

// Update purchase status
const updatePurchaseStatus = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      status,
      sp_amount,
      sp_paid_amount,
      sp_referenceNumber,
      sp_paymentDate,
      sp_paymentMode,
      sp_termsOfDelivery
    } = req.body;

    const {id} = req.params;
    const userId = req.user._id; // Assuming user is authenticated

    const validStatuses = ['pending', 'completed', 'cancelled', 'partially_paid', 'paid'];
    if (!validStatuses.includes(status)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: 'Invalid status value'
      });
    }

    let purchase = await Purchase.findById(id)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'firstName lastName email profileImage phone')
      .populate({path: 'items.id', model: 'Product', select: 'name sku description'})
      .populate({path: 'bank', model: 'BankDetail', select: 'bankName accountNumber accountHoldername IFSCCode'})
      .session(session);

    if (!purchase) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({success: false, message: 'Purchase not found'});
    }

    let paidAmount = purchase.paidAmount;
    let balanceAmount = purchase.balanceAmount;

    if (status === 'paid' || status === 'partially_paid') {
      if (sp_amount && sp_paid_amount) {
        if (sp_paid_amount === sp_amount) {
          paidAmount = sp_paid_amount;
          balanceAmount = 0;
        } else {
          paidAmount = sp_paid_amount;
          balanceAmount = sp_amount - sp_paid_amount;
        }
      } else if (status === 'paid') {
        paidAmount = purchase.totalAmount;
        balanceAmount = 0;
      }
    }

    purchase.status = status;
    purchase.paidAmount = paidAmount;
    purchase.balanceAmount = balanceAmount;
    await purchase.save({session});

    if (purchase.purchaseOrderId) {
      await PurchaseOrder.findOneAndUpdate(
        {purchaseOrderId: purchase.purchaseOrderId},
        {
          status: status === 'paid' ? 'completed' :
            status === 'cancelled' ? 'cancelled' : 'pending'
        },
        {session}
      );
    }

    if (status === 'paid' || status === 'partially_paid') {
      let supplierPayment = await SupplierPayment.findOne({purchaseId: purchase._id}).session(session);

      if (supplierPayment) {
        supplierPayment.referenceNumber = sp_referenceNumber || supplierPayment.referenceNumber;
        supplierPayment.paymentDate = sp_paymentDate || supplierPayment.paymentDate;
        supplierPayment.paymentMode = sp_paymentMode || supplierPayment.paymentMode;
        supplierPayment.amount = sp_amount || purchase.totalAmount;
        supplierPayment.paidAmount = sp_paid_amount || paidAmount;
        supplierPayment.dueAmount = balanceAmount;
        supplierPayment.termsOfDelivery = sp_termsOfDelivery || supplierPayment.termsOfDelivery;
        supplierPayment.termsOfPayment = purchase.termsOfPayment || supplierPayment.termsOfPayment;
        supplierPayment.dispatchedThrough = purchase.dispatchedThrough || supplierPayment.dispatchedThrough;
        supplierPayment.destination = purchase.destination || supplierPayment.destination;

        await supplierPayment.save({session});
      } else {
        supplierPayment = new SupplierPayment({
          purchaseId: purchase._id,
          supplierId: purchase.billTo,
          referenceNumber: sp_referenceNumber || '',
          paymentDate: sp_paymentDate || new Date(),
          paymentMode: sp_paymentMode || purchase.paymentMode,
          amount: sp_amount || purchase.totalAmount,
          paidAmount: sp_paid_amount || paidAmount,
          dueAmount: balanceAmount,
          termsOfDelivery: sp_termsOfDelivery || '',
          createdBy: userId
        });
        await supplierPayment.save({session});
      }
    }

    if (status === 'paid') {
      for (const item of purchase.items) {
        let inventory = await Inventory.findOne({
          productId: item.id
        }).session(session);

        if (!inventory) {
          inventory = new Inventory({
            productId: item.id,
            userId: purchase.userId,
            quantity: 0
          });
        }

        inventory.quantity += item.qty || 0;

        inventory.inventory_history.push({
          unitId: item.unit,
          quantity: inventory.quantity,
          termsOfDelivery: `Stock in from purchase ${purchase.purchaseId}`,
          type: 'stock_in',
          adjustment: item.qty || 0,
          referenceId: purchase._id,
          referenceType: 'purchase',
          createdBy: userId
        });

        await inventory.save({session});
      }
    }

    await session.commitTransaction();
    session.endSession();

    const formatDate = (date) => {
      if (!date) return null;
      const d = new Date(date);
      const day = d.getDate().toString().padStart(2, '0');
      const month = d.toLocaleString('default', {month: 'short'});
      const year = d.getFullYear();
      return `${day}, ${month} ${year}`;
    };

    const responseData = {
      id: purchase._id,
      purchaseId: purchase.purchaseId,
      purchaseOrderId: purchase.purchaseOrderId,
      purchaseDate: formatDate(purchase.purchaseDate),
      dueDate: purchase.dueDate ? formatDate(purchase.dueDate) : null,
      referenceNo: purchase.referenceNo,
      status: purchase.status,
      paymentMode: purchase.paymentMode,
      taxableAmount: purchase.taxableAmount,
      totalDiscount: purchase.totalDiscount,
      totalTax: purchase.totalTax,
      totalAmount: purchase.totalAmount,
      paidAmount: purchase.paidAmount,
      balanceAmount: purchase.balanceAmount,
      items: purchase.items.map(item => ({
        id: item.id?._id || null,
        product: item.id ? {
          id: item.id._id,
          name: item.id.name,
          sku: item.id.sku,
          description: item.id.description
        } : null,
        name: item.name,
        code: item.code,
        hsn_number: item.hsn_number,
        unit: item.unit,
        qty: item.qty,
        rate: item.rate,
        discount: item.discount,
        tax: item.tax,
        discount_type: item.discount_type,
        discount_value: item.discount_value,
        amount: item.amount
      })),
      termsOfDelivery: purchase.termsOfDelivery,
      termsOfPayment: purchase.termsOfPayment,
      dispatchedThrough: purchase.dispatchedThrough,
      destination: purchase.destination,
      sign_type: purchase.sign_type,
      checkNumber: purchase.checkNumber,
      createdAt: formatDate(purchase.createdAt),
      updatedAt: formatDate(purchase.updatedAt)
    };

    res.status(200).json({
      success: true,
      message: 'Purchase status updated successfully',
      data: responseData
    });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Update purchase status error:', err);
    res.status(500).json({
      success: false,
      message: 'Error updating purchase status',
      error: err.message
    });
  }
};

// Delete purchase (soft delete)
const deletePurchase = async (req, res) => {
  try {
    const purchase = await Purchase.findByIdAndUpdate(
      req.params.id,
      {isDeleted: true},
      {new: true}
    );

    if (!purchase) {
      return res.status(404).json({message: 'Purchase not found'});
    }

    res.status(200).json({
      message: 'Purchase deleted successfully',
      data: purchase
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      message: 'Error deleting purchase',
      error: err.message
    });
  }
};

// Create supplier payment for a purchase
const createSupplierPayment = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({errors: errors.array()});
    }

    const {
      purchaseId,
      amount,
      paymentDate,
      paymentMode,
      referenceNumber,
      termsOfDelivery,
      userId
    } = req.body;

    // Validate purchase exists
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) {
      return res.status(404).json({message: 'Purchase not found'});
    }

    // Validate user exists
    const user = await User.findById(userId);
    if (!user) {
      return res.status(422).json({message: 'Invalid user ID'});
    }

    // Create supplier payment
    const supplierPayment = new SupplierPayment({
      purchaseId,
      purchaseOrderId: purchase.purchaseOrderId,
      supplierId: purchase.vendorId,
      paymentDate: new Date(paymentDate),
      paymentMode,
      amount,
      referenceNumber,
      termsOfDelivery,
      status: 'completed',
      createdBy: userId
    });

    await supplierPayment.save();

    // Update purchase payment status
    const newPaidAmount = purchase.paidAmount + amount;
    const balanceAmount = purchase.totalAmount - newPaidAmount;

    let status = purchase.status;
    if (balanceAmount <= 0) {
      status = 'paid';
    } else if (newPaidAmount > 0) {
      status = 'partially_paid';
    }

    await Purchase.findByIdAndUpdate(
      purchaseId,
      {
        paidAmount: newPaidAmount,
        balanceAmount,
        status
      }
    );

    res.status(201).json({
      message: 'Supplier payment created successfully',
      data: supplierPayment
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      message: 'Error creating supplier payment',
      error: err.message
    });
  }
};

// Get all supplier payments for a purchase
const getSupplierPayments = async (req, res) => {
  try {
    const payments = await SupplierPayment.find({
      purchaseId: req.params.purchaseId,
      isDeleted: false
    })
      .populate('supplierId', 'name email')
      .populate('createdBy', 'name email')
      .sort({paymentDate: -1});

    res.status(200).json({
      message: 'Supplier payments retrieved successfully',
      data: payments
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      message: 'Error retrieving supplier payments',
      error: err.message
    });
  }
};

// Function for get Insufficient Data details
const getInsufficientData = async (req, res) => {
  try {
    const materials = req.body.materialIds || [];
    if (!materials.length) {
      return res.status(400).json({
        success: false,
        message: 'No materials provided'
      });
    }

    const materialIds = materials.map(m => m.materialId);

    const materialMap = {};
    materials.forEach(m => {
      materialMap[m.materialId] = {
        requiredQty: m.requiredQty || 0,
        availableQty: m.availableQty || 0,
        shortage: m.shortage || 0,
        status: m.status || 'OK'
      };
    });

    // 4. Fetch ONLY required products
    const products = await Product.find({
      _id: {$in: materialIds}
    })
      .populate('category', 'category_name')
      .populate('brand', 'brand_name')
      .populate('unit', 'unit_name short_name')
      .populate({
        path: 'tax',
        populate: {
          path: 'tax_rate_ids',
          select: 'tax_name tax_rate status'
        }
      })
      .sort({createdAt: -1});

    // 5. Format response
    const data = products.map(product => {
      const materialInfo = materialMap[product._id.toString()] || {};

      //  Tax calculation
      let totalTaxRate = 0;
      let taxDetails = null;

      if (product.tax?.tax_rate_ids?.length) {
        totalTaxRate = product.tax.tax_rate_ids.reduce(
          (sum, rate) => sum + (rate.tax_rate || 0),
          0
        );

        taxDetails = {
          group_id: product.tax._id,
          group_name: product.tax.tax_name,
          total_rate: totalTaxRate,
          components: product.tax.tax_rate_ids.map(rate => ({
            rate_id: rate._id,
            name: rate.tax_name,
            rate: rate.tax_rate,
            status: rate.status
          }))
        };
      }

      return {
        id: product._id,
        item_type: product.item_type,
        name: product.name,
        code: product.code,
        hsn_number: product.hsn_number,

        // REQUIRED EXTRA FIELDS
        requiredQty: materialInfo.requiredQty,
        availableQuantity:
          materialInfo.availableQty ?? product.stock ?? 0,
        shortage: materialInfo.shortage,
        shortageStatus: materialInfo.status,

        category: {
          id: product.category?._id,
          name: product.category?.category_name
        },
        brand: {
          id: product.brand?._id,
          name: product.brand?.brand_name
        },
        unit: {
          id: product.unit?._id,
          name: product.unit?.short_name
        },

        prices: {
          selling: product.selling_price,
          purchase: product.purchase_price,
          selling_with_tax:
            product.selling_price * (1 + totalTaxRate / 100),
          purchase_with_tax:
            product.purchase_price * (1 + totalTaxRate / 100)
        },

        discount: {
          type: product.discount_type,
          value: product.discount_value
        },

        tax: taxDetails,

        barcode: product.barcode,

        stock: {
          quantity: product.stock,
          alert_quantity: product.alert_quantity
        },

        description: product.description,

        images: {
          main: product.product_image,
          gallery: product.gallery_images || []
        },

        status: product.status,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt
      };
    });

    //  6. Send response
    res.status(200).json({
      success: true,
      count: data.length,
      data
    });

  } catch (error) {
    console.error('getInsufficientData error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching materials'
    });
  }
};

// Send Email Funtionality
const sendPurchaseEmailAndUpdateStatus = async (req, res) => {
  try {
    const {
      purchaseId,
      to,
      cc,
      subject,
      htmlContent,
      status,
      sendAttachment = false
    } = req.body;

    // Validate required fields
    if (!purchaseId || !to || !subject || !htmlContent || !status) {
      return res.status(400).json({message: "Required fields missing"});
    }

    if (!["sent"].includes(status)) {
      return res.status(400).json({
        message: "Invalid status. Allowed values: 'sent'.",
      });
    };

    // Convert comma separated string into array
    const toEmails = to
      .split(",")
      .map(email => email.trim())
      .filter(email => email);

    const ccEmails = cc
      .split(",")
      .map(email => email.trim())
      .filter(email => email);


    // Fetch purchase
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) {
      return res.status(404).json({message: "Purchase not found"});
    }

    // Update status
    // purchase.status = status;
    // await purchase.save();
    const companySettings = await CompanySettings.findOne().sort({createdAt: -1}); // get latest entry
    const companyName = companySettings?.companyName || "Dreams Technogoies";
    // Prepare mail options
    const mailOptions = {
      from: `"${companyName}" <${process.env.SMTP_EMAIL}>`,
      to: toEmails,
      cc: ccEmails || undefined,
      subject,
      html: htmlContent,
    };

    // Add attachment if requested
    if (sendAttachment) {
      mailOptions.attachments = [
        {
          filename: `Purchase-${purchaseId}.pdf`,
          path: `${process.env.PURCHASE_UPLOAD_PATH || "./uploads/purchases"}/${purchaseId}.pdf`,
        },
      ];
    }

    // Send email
    await sendMail(mailOptions);

    res.status(200).json({
      success: true,
      message: `Purchase ${status} and email sent successfully`,
      data: purchase,
    });
  } catch (err) {
    console.error("Failed to send purchase email:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to send purchase email or update status",
      error: err.message,
    });
  }
};

// Download report
const downloadPurchasesReport = async (req, res) => {
  try {
    const {
      status,
      search = '',
      vendorId,
      startDate,
      endDate,
      paymentMode
    } = req.query;

    // Build query
    const query = {
      isDeleted: false
    };

    // Add status filter
    if (status && ['new', 'pending', 'completed', 'cancelled', 'partially_paid', 'paid'].includes(status)) {
      query.status = status;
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
    // if (search) {
    //   query.$or = [
    //     { purchaseId: { $regex: search, $options: 'i' } },
    //     { purchaseOrderId: { $regex: search, $options: 'i' } },
    //     { referenceNo: { $regex: search, $options: 'i' } },
    //     { termsOfDelivery: { $regex: search, $options: 'i' } }
    //   ];
    // }

    // Get ALL purchases without pagination
    const purchases = await Purchase.find(query)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst profileImage')
      .populate({
        path: 'bank',
        model: 'BankDetail',
        select: 'bankName accountNumber accountHoldername IFSCCode'
      })
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .populate('updatedById', 'firstName lastName')
      .sort({createdAt: -1});

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Purchases Report');

    // Add headers
    worksheet.columns = [
      {header: 'Purchase ID', key: 'purchaseId', width: 20},
      {header: 'Purchase Date', key: 'purchaseDate', width: 15},
      {header: 'Total Amount', key: 'totalAmount', width: 15},
      {header: 'Purchase Value', key: 'purchaseValue', width: 15},
      {header: 'Status', key: 'status', width: 15},
      {header: 'Created By', key: 'createdBy', width: 20},
      {header: 'Items Count', key: 'itemsCount', width: 10},
      {header: 'Item Names', key: 'itemNames', width: 30},
      {header: 'Item Codes', key: 'itemCodes', width: 20},
      {header: 'Item Quantities', key: 'itemQuantities', width: 15},
    ];

    // Format and add data
    const formatDate = (date) => {
      if (!date) return '';
      const d = new Date(date);
      return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
    };

    purchases.forEach(purchase => {

      // Extract item information directly from the embedded items array
      const itemNames = purchase.items?.map(item => item.name || 'Unknown') || [];
      const itemCodes = purchase.items?.map(item => item.code || 'N/A') || [];
      const itemQuantities = purchase.items?.map(item => `${item.qty || 0} ${item.unit || ''}`) || [];

      worksheet.addRow({
        purchaseId: purchase.purchaseId,
        purchaseDate: formatDate(purchase.purchaseDate),
        totalAmount: `${purchase.currencyId?.symbol || '₹'}${purchase.totalAmount || 0}`,
        purchaseValue: `₹${purchase.purchaseValue || ''}`,
        status: purchase.status
          ? purchase.status.charAt(0).toUpperCase() + purchase.status.slice(1)
          : '',
        createdBy: purchase.createdById ?
          `${purchase.createdById.firstName || ''} ${purchase.createdById.lastName || ''}`.trim() : '',
        itemsCount: purchase.items?.length || 0,
        itemNames: itemNames.join('\n'),
        itemCodes: itemCodes.join('\n'),
        itemQuantities: itemQuantities.join('\n'),
      });
    });

    // Style the header row
    worksheet.getRow(1).font = {bold: true};
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFE0E0E0'}
    };

    // Apply text wrapping to all cells that might contain multiple lines
    // This ensures the newlines are displayed properly
    for (let i = 2; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);

      // Apply wrapping to specific columns (G through L in this case)
      for (let j = 8; j <= 10; j++) { // Columns G to L (item-related columns)
        const cell = row.getCell(j);
        cell.alignment = {
          wrapText: true,
          vertical: 'top'
        };
      }

      // Also apply to other columns if needed
      row.getCell(2).alignment = {vertical: 'top'}; // Purchase Date
      row.getCell(3).alignment = {vertical: 'top'}; // Total Amount
      row.getCell(4).alignment = {vertical: 'top'}; // Purchase Value
      row.getCell(5).alignment = {vertical: 'top'}; // Status
      row.getCell(6).alignment = {vertical: 'top'}; // Created By
      row.getCell(7).alignment = {vertical: 'top'}; // Items Count

      // Auto-adjust row height to fit wrapped text
      row.height = undefined; // Let Excel auto-calculate height
    }

    // Style the header row separately
    worksheet.getRow(1).eachCell(cell => {
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true
      };
    });

    // Auto-filter for better data viewing
    worksheet.autoFilter = {
      from: 'A1',
      to: `L${worksheet.rowCount}`
    };

    // Set column widths for better readability
    worksheet.getColumn(1).width = 18; // Purchase ID
    worksheet.getColumn(2).width = 15; // Purchase Date
    worksheet.getColumn(3).width = 15; // Total Amount
    worksheet.getColumn(4).width = 15; // Purchase Value
    worksheet.getColumn(5).width = 12; // Status
    worksheet.getColumn(6).width = 20; // Created By
    worksheet.getColumn(7).width = 10; // Items Count
    worksheet.getColumn(8).width = 30; // Item Names
    worksheet.getColumn(9).width = 20; // Item Codes
    worksheet.getColumn(10).width = 20; // Item Quantities

    // Set response headers for Excel download
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=purchases-report-${formatDate(new Date())}.xlsx`
    );

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Download purchases report error:', err);
    res.status(500).json({
      message: 'Error generating report',
      error: err.message
    });
  }
};

module.exports = {
  createPurchase,
  createPurchaseFromPO,
  updatePurchase,
  getAllPurchases,
  listPurchasesMinimal,
  // listPurchasesPending,
  listGRNsPending,
  getPurchaseById,
  updatePurchaseStatus,
  deletePurchase,
  createSupplierPayment,
  getSupplierPayments,
  getInsufficientData,
  sendPurchaseEmailAndUpdateStatus,
  downloadPurchasesReport
};