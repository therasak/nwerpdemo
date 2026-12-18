const path = require('path');
const {validationResult} = require('express-validator');
const SupplierPayment = require('@models/SupplierPayment');
const PettyCash = require('@models/PettyCash');
const PettyCashTransaction = require('@models/PettyCashTransaction');
const BankDetail = require('@models/BankDetail');
const BankTransaction = require('@models/BankTransaction');
const Supplier = require('@models/Supplier');
const User = require('@models/User');
const mongoose = require('mongoose');
const getImageUrl = require('@utils/getImageUrl');
const generateDocId = require('@utils/generateDocId');
const Grn = require('@models/Grn')
const {LEDGERS, updateEntry, removeEntry} = require('@utils/ledgerEntries');

// Auto calculate totals
const round4 = (num) => Math.round(num * 10000) / 10000;

// Thrown inside a transaction to abort it and answer with this status instead of a 500
const requestError = (status, message, errors) => Object.assign(new Error(message), {status, errors});
const validationError = (errors) => requestError(400, 'Validation failed.', errors);

const abortWithError = async (session, res, err, logMessage) => {
  await session.abortTransaction();
  session.endSession();

  if (err.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      ...(err.errors && {errors: err.errors})
    });
  }

  console.error(`${logMessage}:`, err);
  return res.status(500).json({
    success: false,
    message: logMessage,
    error: err.message
  });
};

// What a payment took from its source. A voucher is drawn in the GRN's currency;
// bank / petty cash are charged the purchase value (system currency).
const sourceValue = (payment) => payment.sourceType === 'VOUCHER'
  ? round4(payment.voucherAmount || payment.paidAmount || 0)
  : round4(payment.purchaseValue || 0);

// Moves a supplier payment's money out of (value > 0) or back into (value < 0)
// its bank / petty cash account or the supplier's voucher balance, recording the
// movement as a new entry in that ledger. Bank / petty cash edits and deletes correct
// the payment's existing entries instead (rewriteLedgerEntries); this posts only what they can't.
const postSourceTransaction = async ({payment, sourceType, bankId, paymentMode, value, remarks, session}) => {
  value = round4(value);
  if (!value) return;

  const amount = Math.abs(value);

  if (sourceType === 'BANK') {
    const bank = await BankDetail.findById(bankId).session(session);
    if (!bank) throw validationError({bankId: 'Bank not found.'});

    const balanceBefore = round4(parseFloat(bank.currentBalance.toString()));
    if (value > balanceBefore) {
      throw validationError({bankId: `Insufficient balance, current balance is ${balanceBefore}`});
    }
    const balanceAfter = round4(balanceBefore - value);

    bank.currentBalance = balanceAfter;
    await bank.save({session});

    await BankTransaction.create([{
      bankAccountId: bankId,
      transactionDate: new Date(),
      type: value > 0 ? 'TRANSFER_OUT' : 'TRANSFER_IN',
      amount,
      balanceBefore,
      balanceAfter,
      paymentModeId: paymentMode,
      referenceNo: payment.referenceNumber || null,
      remarks,
      relatedType: 'SUPPLIER_PAYMENT',
      relatedId: payment._id
    }], {session});

  } else if (sourceType === 'PETTY_CASH') {
    const pettyCash = await PettyCash.findOne().session(session);
    if (!pettyCash) throw validationError({sourceType: 'Petty cash not found.'});

    const balanceBefore = round4(parseFloat(pettyCash.currentBalance.toString()));
    if (value > balanceBefore) {
      throw validationError({sourceType: `Insufficient balance, current balance is ${balanceBefore}`});
    }
    const balanceAfter = round4(balanceBefore - value);

    pettyCash.currentBalance = balanceAfter;
    await pettyCash.save({session});

    await PettyCashTransaction.create([{
      pettyCashId: pettyCash._id,
      transactionDate: new Date(),
      transactionType: value > 0 ? 'SPEND' : 'ADD',
      amount,
      purchaseValue: amount,
      balanceBefore,
      balanceAfter,
      remarks,
      relatedType: 'SUPPLIER_PAYMENT',
      relatedId: payment._id
    }], {session});

  } else if (sourceType === 'VOUCHER') {
    const supplier = await Supplier.findById(payment.supplierId).session(session);
    if (!supplier) throw requestError(404, 'Supplier not found, so its voucher balance cannot be updated');

    const balanceBefore = round4(supplier.voucherBalance || 0);
    if (value > balanceBefore) {
      throw validationError({paidAmount: `Insufficient voucher balance, current balance is ${balanceBefore}`});
    }

    supplier.voucherBalance = round4(balanceBefore - value);
    supplier.voucherHistory.push({
      amount,
      type: value > 0 ? 'used' : 'credit',
      description: remarks,
      grnId: payment.grnId,
      paymentId: payment._id,
      date: new Date()
    });
    await supplier.save({session});
  }
};

// Corrects a bank / petty cash payment's own ledger entries in place, so its history shows one
// entry for what the payment takes now (none once deleted), and the later running balances and the
// account balance follow. Entries in accounts the payment no longer uses are removed.
// Returns false when the payment has no entries to correct (e.g. made before they were recorded).
const rewriteLedgerEntries = async ({payment, session, deleted = false}) => {
  const entries = [];
  for (const [sourceType, ledger] of Object.entries(LEDGERS)) {
    const found = await ledger.Transaction.find({relatedType: 'SUPPLIER_PAYMENT', relatedId: payment._id, isDeleted: false})
      .sort({createdAt: 1, _id: 1})
      .session(session);
    found.forEach(entry => entries.push({sourceType, ledger, entry}));
  }
  if (entries.length === 0) return false;

  // The entry to keep: the oldest one in the account the payment uses now
  const keeper = deleted ? null : entries.find(({sourceType, entry}) =>
    sourceType === payment.sourceType &&
    (sourceType !== 'BANK' || String(entry.bankAccountId) === String(payment.bankId)));

  // How much each touched account's balance moved, to check none was overdrawn
  const balanceMoves = new Map();
  const track = ({sourceType, ledger, entry}, delta) => {
    const accountId = entry[ledger.accountField];
    const key = `${sourceType}:${accountId}`;
    const move = balanceMoves.get(key) || {sourceType, ledger, accountId, delta: 0};
    move.delta = round4(move.delta + delta);
    balanceMoves.set(key, move);
  };

  for (const item of entries) {
    if (item !== keeper) track(item, await removeEntry(item.ledger, item.entry, session));
  }

  const value = sourceValue(payment);
  const remarks = payment.notes || `Supplier payment to ${payment.supplierId}`;

  if (keeper) {
    const fields = keeper.sourceType === 'BANK'
      ? {paymentModeId: payment.paymentMode, referenceNo: payment.referenceNumber || null, remarks}
      : {purchaseValue: value, remarks};
    track(keeper, await updateEntry(keeper.ledger, keeper.entry, -value, fields, session));
  } else if (!deleted) {
    // Moved to an account it had no entry in yet: that ledger gets one
    await postSourceTransaction({
      payment,
      sourceType: payment.sourceType,
      bankId: payment.bankId,
      paymentMode: payment.paymentMode,
      value,
      remarks,
      session
    });
  }

  // Money taken out of an account must have been there
  for (const {sourceType, ledger, accountId, delta} of balanceMoves.values()) {
    if (delta >= 0) continue;
    const account = await ledger.Account.findById(accountId).session(session);
    const balance = round4(parseFloat(account?.currentBalance?.toString() || '0'));
    if (balance < 0) {
      const field = sourceType === 'BANK' ? 'bankId' : 'sourceType';
      throw validationError({[field]: `Insufficient balance, current balance is ${round4(balance - delta)}`});
    }
  }

  return true;
};

// Recomputes a GRN's payment status (and the payment mode shown for it) from its live payments
const syncGrnPaymentStatus = async (grn, session) => {
  const payments = await SupplierPayment.find({grnId: grn._id, isDeleted: false})
    .sort({createdAt: -1})
    .session(session);

  const totalPaid = round4(payments.reduce((sum, p) => sum + (p.paidAmount || 0), 0));
  const dueAmount = round4(Number(grn.totalAmount || 0) - totalPaid);
  const status = payments.length === 0 ? 'pending' : dueAmount <= 0 ? 'paid' : 'partially_paid';

  // Like createSupplierPayment: the latest bank / petty cash payment sets the mode
  // (null = petty cash); with none left the GRN shows as not paid
  const latest = payments.find(p => p.sourceType !== 'VOUCHER');
  const update = latest
    ? {$set: {status, paymentMode: latest.sourceType === 'BANK' ? latest.paymentMode : null}}
    : {$set: {status}, $unset: {paymentMode: 1}};

  await Grn.updateOne({_id: grn._id}, update, {session});
  return status;
};

const createSupplierPayment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      await session.abortTransaction();
      session.endSession();
      return res.status(422).json({
        success: false,
        message: 'Validation failed.',
        errors: errors.array()
      });
    }

    const userId = req.user;
    const {
      grnId,
      supplierId,
      referenceNumber,
      paymentDate,
      paymentMode,
      amount,
      paidAmount,
      dueAmount,
      purchaseValue,
      notes,
      sourceType,
      bankId
    } = req.body;

    let attachment = req.file ? `uploads/${req.file.filename}` : null;

    if (!['BANK', 'PETTY_CASH'].includes(sourceType)) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: {sourceType: 'Invalid source type. Must be BANK or PETTY_CASH.'}
      });
    }

    // BANK requires bankId and paymentMode
    if (sourceType === 'BANK') {
      if (!bankId) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed.',
          errors: {bankId: 'Bank ID is required for BANK payments.'}
        });
      }
      if (!paymentMode) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed.',
          errors: {paymentMode: 'Payment mode is required for BANK payments.'}
        });
      }

      const bank = await BankDetail.findById(bankId).session(session);
      if (!bank) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed.',
          errors: {bankId: 'Bank not found.'}
        });
      }

      const currentBalance = round4(parseFloat(bank.currentBalance.toString()));
      const roundedPaidAmount = round4(parseFloat(paidAmount));
      if (roundedPaidAmount > currentBalance) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed.',
          errors: {bankId: `Insufficient balance, current balance is ${currentBalance}`}
        });
      }
    }

    // PETTY_CASH balance check
    if (sourceType === 'PETTY_CASH') {
      const pettyCash = await PettyCash.findOne().session(session);
      if (!pettyCash) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed.',
          errors: {sourceType: 'Petty cash not found.'}
        });
      }

      const currentBalance = round4(parseFloat(pettyCash.currentBalance.toString()));
      const roundedPaidAmount = round4(parseFloat(paidAmount));
      if (roundedPaidAmount > currentBalance) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed.',
          errors: {sourceType: `Insufficient balance, current balance is ${currentBalance}`}
        });
      }
    };

    // Generate paymentId
    const paymentId = await generateDocId("SPAY", session);

    const newPayment = new SupplierPayment({
      paymentId,
      grnId,
      supplierId,
      referenceNumber,
      paymentDate,
      paymentMode: sourceType === 'BANK' ? paymentMode : null,
      amount: round4(parseFloat(amount)),
      paidAmount: round4(parseFloat(paidAmount)),
      dueAmount: round4(parseFloat(dueAmount)),
      purchaseValue: round4(parseFloat(purchaseValue)),
      notes,
      attachment,
      createdBy: userId,
      sourceType,
      bankId: sourceType === 'BANK' ? bankId : null
    });

    const savedPayment = await newPayment.save({session});

    if (sourceType === 'BANK') {
      const bank = await BankDetail.findById(bankId).session(session);
      const balanceBefore = round4(parseFloat(bank.currentBalance.toString()));
      const balanceAfter = round4(balanceBefore - parseFloat(purchaseValue));

      bank.currentBalance = balanceAfter;
      await bank.save({session});

      await BankTransaction.create([{
        bankAccountId: bankId,
        transactionDate: new Date(),
        type: 'TRANSFER_OUT',
        amount: round4(parseFloat(purchaseValue)),
        balanceBefore,
        balanceAfter,
        paymentModeId: paymentMode,
        referenceNo: referenceNumber || null,
        remarks: notes || `Supplier payment to ${supplierId}`,
        relatedType: 'SUPPLIER_PAYMENT',
        relatedId: savedPayment._id
      }], {session});

    } else if (sourceType === 'PETTY_CASH') {
      const pettyCash = await PettyCash.findOne().session(session);
      const balanceBefore = round4(parseFloat(pettyCash.currentBalance.toString()));
      const balanceAfter = round4(balanceBefore - parseFloat(purchaseValue));

      pettyCash.currentBalance = balanceAfter;
      await pettyCash.save({session});

      await PettyCashTransaction.create([{
        pettyCashId: pettyCash._id,
        transactionDate: new Date(),
        transactionType: 'SPEND',
        amount: round4(parseFloat(purchaseValue)),
        purchaseValue: round4(parseFloat(purchaseValue)),
        balanceBefore,
        balanceAfter,
        remarks: notes || `Supplier payment to ${supplierId}`,
        relatedType: 'SUPPLIER_PAYMENT',
        relatedId: savedPayment._id
      }], {session});
    }

    // No inventory change here: GRN stock is added when its IIR is approved
    // (iirController), so adding it again on payment would count it twice

    const roundedDueAmount = round4(parseFloat(dueAmount));
    const purchaseStatus = roundedDueAmount === 0 ? 'paid' : 'partially_paid';
    const purchasePaymentMode = sourceType === 'BANK' ? paymentMode : null;
    await Grn.findByIdAndUpdate(
      grnId,
      {
        $set:
        {
          status: purchaseStatus,
          paymentMode: purchasePaymentMode
        }
      },
      {session}
    );

    await session.commitTransaction();
    session.endSession();

    return res.status(201).json({
      success: true,
      message: 'Supplier payment created successfully',
      data: {
        payment: savedPayment,
        updatedPurchaseStatus: purchaseStatus
      }
    });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Error creating supplier payment:', err);
    return res.status(500).json({
      success: false,
      message: 'Error creating supplier payment',
      error: err.message
    });
  }
};

const getAllGrnsForPayment = async (req, res) => {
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
      isDeleted: false,
      grnApproval: true,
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
    if (paymentMode && mongoose.Types.ObjectId.isValid(paymentMode)) {
      query.paymentMode = mongoose.Types.ObjectId(paymentMode);
    }

    // Add date range filter (GRN uses grnDate, not purchaseDate)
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

    // Search filter - include supplier name search
    if (search) {
      const matchingSuppliers = await Supplier.find({
        $or: [
          {supplier_name: {$regex: search, $options: 'i'}},
          {supplier_email: {$regex: search, $options: 'i'}},
          {supplier_phone: {$regex: search, $options: 'i'}}
        ]
      }).select('_id');

      const supplierIds = matchingSuppliers.map(supplier => supplier._id);

      query.$or = [
        {grnNumber: {$regex: search, $options: 'i'}},
        {purchaseOrderId: {$regex: search, $options: 'i'}},
        {referenceNo: {$regex: search, $options: 'i'}},
        {invoiceNumber: {$regex: search, $options: 'i'}},
        ...(supplierIds.length > 0 ? [{billTo: {$in: supplierIds}}] : [])
      ];
    }

    // Get total count
    const total = await Grn.countDocuments(query);

    // Build base query
    let grnQuery = Grn.find(query)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst profileImage')
      .populate({
        path: 'bank',
        model: 'BankDetail',
        select: 'bankName accountNumber accountHoldername IFSCCode'
      })
      .populate('currencyId', 'name symbol amount')
      // .populate('createdById', 'firstName lastName')
      // .populate('updatedById', 'firstName lastName')
      .populate('purchaseId', 'purchaseId purchaseOrderId') // link back to originating Purchase
      .sort({createdAt: 1})
      .skip(skip)
      .limit(Number(limit));

    grnQuery = grnQuery.populate({
      path: 'paymentMode',
      select: 'name slug status'
    });

    const grns = await grnQuery;

    const grnIds = grns.map(grn => grn._id);

    const paymentSummary = await SupplierPayment.aggregate([
      {
        $match: {
          grnId: {$in: grnIds},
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

    const paymentMap = paymentSummary.reduce((acc, item) => {
      acc[item._id.toString()] = item;
      return acc;
    }, {});

    const formattedGrns = await Promise.all(grns.map(async (grn) => {
      const baseUrl = `${req.protocol}://${req.get('host')}/`;
      const signatureImage = grn.signatureImage
        ? `${baseUrl}${grn.signatureImage.replace(/\\/g, '/')}`
        : null;

      const formatDate = (date) => {
        if (!date) return null;
        const d = new Date(date);
        const day = d.getDate().toString().padStart(2, '0');
        const month = d.toLocaleString('default', {month: 'short'});
        const year = d.getFullYear();
        return `${day}, ${month} ${year}`;
      };

      // console.log(grn.currencyId)
      const currencyDetails = grn.currencyId ? {
        id: grn.currencyId._id,
        name: grn.currencyId.name,
        symbol: grn.currencyId.symbol,
        amount: grn.currencyId.amount
      } : null;

      const vendorDetails = grn.vendorId ? {
        id: grn.vendorId._id,
        name: `${grn.vendorId.firstName || ''} ${grn.vendorId.lastName || ''}`.trim(),
        email: grn.vendorId.email || null,
        phone: grn.vendorId.phone || null
      } : null;

      const userDetails = grn.userId ? {
        id: grn.userId._id,
        name: `${grn.userId.firstName || ''} ${grn.userId.lastName || ''}`.trim(),
        email: grn.userId.email || null
      } : null;

      const billFromDetails = grn.billFrom ? {
        id: grn.billFrom._id,
        name: `${grn.billFrom.firstName || ''} ${grn.billFrom.lastName || ''}`.trim(),
        email: grn.billFrom.email || null,
        phone: grn.billFrom.phone || null,
        profileImage: grn.billFrom.profileImage
          ? `${baseUrl}${grn.billFrom.profileImage.replace(/\\/g, '/')}`
          : ''
      } : null;

      const billToDetails = grn.billTo ? {
        id: grn.billTo._id,
        supplier_name: grn.billTo.supplier_name || null,
        supplier_email: grn.billTo.supplier_email || null,
        supplier_phone: grn.billTo.supplier_phone || null,
        profileImage: getImageUrl(grn.billTo.profileImage) || ""
      } : null;

      const bankDetails = grn.bank ? {
        id: grn.bank._id,
        name: grn.bank.bankName || null,
        accountNumber: grn.bank.accountNumber || null,
        accountHolderName: grn.bank.accountHoldername || null,
        ifscCode: grn.bank.IFSCCode || null
      } : null;

      const paymentModeDetails =
        grn.paymentMode === null
          ? {name: 'PETTY CASH'}
          : grn.paymentMode
            ? {
              id: grn.paymentMode._id,
              name: grn.paymentMode.name,
              slug: grn.paymentMode.slug,
              status: grn.paymentMode.status
            }
            : undefined; // NOT PAID

      const signatureDetails = grn.sign_type === 'eSignature' ? {
        name: grn.signatureName || null,
        image: signatureImage
      } : grn.signatureId ? {
        id: grn.signatureId,
        name: grn.signatureName || null
      } : null;

      const payment = paymentMap[grn._id.toString()] || {
        totalPaid: 0,
        paymentCount: 0
      };

      const paidAmount = round4(payment.totalPaid);

      const dueAmount = round4(
        Number(grn.totalAmount || 0) - paidAmount
      );

      return {
        id: grn._id,
        grnNumber: grn.grnNumber,
        purchaseId: grn.purchaseId?._id || grn.purchaseId,
        purchaseOrderId: grn.purchaseOrderId,
        vendor: vendorDetails,
        user: userDetails,
        grnDate: formatDate(grn.grnDate),
        dueDate: grn.dueDate ? formatDate(grn.dueDate) : null,
        invoiceNumber: grn.invoiceNumber,
        invoiceDate: formatDate(grn.invoiceDate),
        referenceNo: grn.referenceNo,
        status: grn.status,
        paymentMode: paymentModeDetails,
        totalAmount: grn.totalAmount,
        payment: {
          amount: round4(Number(grn.totalAmount || 0)),
          paidAmount,
          dueAmount,
          paymentCount: payment.paymentCount
        },
        paidAmount,
        balanceAmount: dueAmount,
        itemsCount: grn.items.length,
        billFrom: billFromDetails,
        billTo: billToDetails,
        billOfEntry: grn.billOfEntry,
        grnRemarks: grn.grnRemarks,
        sign_type: grn.sign_type,
        signature: signatureDetails,
        bank: bankDetails,
        currency: currencyDetails,
        checkNumber: grn.checkNumber,
        createdBy: grn.createdById ? {
          id: grn.createdById._id,
          name: `${grn.createdById.firstName || ''} ${grn.createdById.lastName || ''}`.trim()
        } : null,
        updatedBy: grn.updatedById ? {
          id: grn.updatedById._id,
          name: `${grn.updatedById.firstName || ''} ${grn.updatedById.lastName || ''}`.trim()
        } : null,
        createdAt: formatDate(grn.createdAt),
        updatedAt: formatDate(grn.updatedAt)
      };
    }));

    res.status(200).json({
      success: true,
      message: 'GRNs retrieved successfully',
      data: {
        grns: formattedGrns,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (err) {
    console.error('Get all GRNs for payment error:', err);
    res.status(500).json({
      message: 'Error fetching GRNs',
      error: err.message
    });
  }
};


const listSupplierPayments = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      supplierId,
      sourceType,
      startDate,
      endDate,
      search = ''
    } = req.query;

    const skip = (page - 1) * limit;
    const query = {isDeleted: false};

    // Filter by supplierId
    if (supplierId && mongoose.Types.ObjectId.isValid(supplierId)) {
      query.supplierId = supplierId;
    }

    // Filter by sourceType
    if (sourceType && ['BANK', 'PETTY_CASH'].includes(sourceType)) {
      query.sourceType = sourceType;
    }

    // Filter by date range
    if (startDate || endDate) {
      query.paymentDate = {};
      if (startDate) query.paymentDate.$gte = new Date(startDate);
      if (endDate) query.paymentDate.$lte = new Date(endDate);
    }

    // Search in specific fields
    if (search) {
      query.$or = [
        {referenceNumber: {$regex: search, $options: 'i'}},
        {notes: {$regex: search, $options: 'i'}},
        {paymentId: {$regex: search, $options: 'i'}}
      ];
    }

    const total = await SupplierPayment.countDocuments(query);

    const payments = await SupplierPayment.find(query)
      .populate({
        path: 'supplierId',
        select: 'supplier_name supplier_email supplier_phone supplier_gst fc_id profileImage',
        model: 'Supplier'
      })
      .populate('purchaseId', 'purchaseId totalAmount purchaseDate')
      .populate('paymentMode', 'name')
      .populate('bankId', 'bankName accountNumber accountHoldername')
      .sort({createdAt: -1})
      .skip(skip)
      .limit(Number(limit));

    // Format date function
    const formatDate = (date) => {
      if (!date) return null;
      const d = new Date(date);
      const day = d.getDate().toString().padStart(2, '0');
      const month = d.toLocaleString('default', {month: 'short'});
      const year = d.getFullYear();
      return `${day}, ${month} ${year}`;
    };

    const baseUrl = `${req.protocol}://${req.get('host')}/`;

    const formattedPayments = payments.map((p) => {
      const supplier = p.supplierId ? {
        id: p.supplierId._id,
        supplier_name: p.supplierId.supplier_name || null,
        supplier_email: p.supplierId.supplier_email || null,
        supplier_phone: p.supplierId.supplier_phone || null,
        profileImage: getImageUrl(p.supplierId.profileImage) || ""
      } : null;

      const purchase = p.purchaseId ? {
        id: p.purchaseId._id,
        purchaseId: p.purchaseId.purchaseId,
        totalAmount: p.purchaseId.totalAmount,
        purchaseDate: formatDate(p.purchaseId.purchaseDate)
      } : null;

      let attachmentUrl = null;
      if (p.attachment) {
        const cleanPath = p.attachment.replace(/\\/g, '/');
        attachmentUrl = cleanPath.startsWith('http') ? cleanPath : `${baseUrl}${cleanPath}`;
      }

      // Include bank details if sourceType is BANK
      const bank = p.sourceType === 'BANK' && p.bankId ? {
        id: p.bankId._id,
        bankName: p.bankId.bankName,
        accountNumber: p.bankId.accountNumber,
        accountHolder: p.bankId.accountHoldername
      } : null;

      return {
        id: p._id,
        paymentId: p.paymentId,
        referenceNumber: p.referenceNumber,
        paymentDate: formatDate(p.paymentDate),
        sourceType: p.sourceType,
        amount: p.amount,
        paidAmount: p.paidAmount,
        dueAmount: p.dueAmount,
        notes: p.notes,
        attachment: attachmentUrl,
        supplier,
        purchase,
        bank,
        paymentMode: p.paymentMode ? p.paymentMode.name : null,
        createdAt: formatDate(p.createdAt),
        updatedAt: formatDate(p.updatedAt)
      };
    });

    res.status(200).json({
      success: true,
      message: 'Supplier payments retrieved successfully',
      data: {
        payments: formattedPayments,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (err) {
    console.error('Error fetching supplier payments:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching supplier payments',
      error: err.message
    });
  }
};

const updateSupplierPayment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {id} = req.params;
    const userId = req.user;
    const {
      referenceNumber,
      paymentDate,
      paymentMode,
      paidAmount,
      notes,
      sourceType,
      bankId
    } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw requestError(400, 'Invalid supplier payment ID');
    }

    const payment = await SupplierPayment.findOne({_id: id, isDeleted: false}).session(session);
    if (!payment) {
      throw requestError(404, 'Supplier payment not found');
    }

    // A voucher payment stays one: only how much it draws from the voucher balance can change
    const isVoucher = payment.sourceType === 'VOUCHER';
    const newSourceType = isVoucher ? 'VOUCHER' : sourceType;

    // Same rules as createSupplierPayment
    if (!isVoucher) {
      if (!['BANK', 'PETTY_CASH'].includes(sourceType)) {
        throw validationError({sourceType: 'Invalid source type. Must be BANK or PETTY_CASH.'});
      }
      if (sourceType === 'BANK' && !bankId) {
        throw validationError({bankId: 'Bank ID is required for BANK payments.'});
      }
      if (sourceType === 'BANK' && !paymentMode) {
        throw validationError({paymentMode: 'Payment mode is required for BANK payments.'});
      }
    }
    if (!paymentDate || isNaN(new Date(paymentDate).getTime())) {
      throw validationError({paymentDate: 'Payment date is required.'});
    }

    const newPaidAmount = round4(parseFloat(paidAmount));
    if (!(newPaidAmount > 0)) {
      throw validationError({paidAmount: 'Paid amount must be greater than 0.'});
    }

    const grn = await Grn.findById(payment.grnId).session(session);
    if (!grn) {
      throw requestError(404, 'GRN not found for this payment');
    }

    // What is still due on the GRN if this payment did not exist
    const otherPayments = await SupplierPayment.aggregate([
      {$match: {grnId: grn._id, isDeleted: false, _id: {$ne: payment._id}}},
      {$group: {_id: null, totalPaid: {$sum: '$paidAmount'}}}
    ]).session(session);
    const pendingAmount = round4(Number(grn.totalAmount || 0) - (otherPayments[0]?.totalPaid || 0));

    if (newPaidAmount > pendingAmount) {
      throw validationError({paidAmount: `Paid amount cannot exceed due amount (${pendingAmount}).`});
    }

    // Keep the exchange rate the payment was originally made at. Voucher payments
    // stay at 0: that money left the bank when the voucher was added.
    const rate = payment.paidAmount ? (payment.purchaseValue || 0) / payment.paidAmount : 1;
    const newPurchaseValue = round4(newPaidAmount * rate);

    const old = {
      sourceType: payment.sourceType,
      bankId: payment.bankId,
      paymentMode: payment.paymentMode,
      value: sourceValue(payment)
    };

    payment.referenceNumber = referenceNumber;
    payment.paymentDate = paymentDate;
    payment.sourceType = newSourceType;
    payment.bankId = newSourceType === 'BANK' ? bankId : null;
    payment.paymentMode = newSourceType === 'BANK' ? paymentMode : null;
    payment.amount = pendingAmount;
    payment.paidAmount = newPaidAmount;
    payment.dueAmount = round4(pendingAmount - newPaidAmount);
    payment.purchaseValue = newPurchaseValue;
    if (isVoucher) {
      payment.voucherAmount = newPaidAmount;
    }
    payment.notes = notes;
    if (req.file) {
      payment.attachment = `uploads/${req.file.filename}`;
    }
    payment.updatedBy = userId;

    // Bank / petty cash: correct the payment's own ledger entries in place
    const rewritten = !isVoucher && await rewriteLedgerEntries({payment, session});

    if (!rewritten) {
      // Voucher balance, or a payment without ledger entries: post the change as new entries
      const remarks = `Supplier payment ${payment.paymentId} (GRN ${grn.grnNumber}) edited`;
      const newValue = sourceValue(payment);
      const sameAccount = old.sourceType === newSourceType &&
        (newSourceType !== 'BANK' || String(old.bankId) === String(bankId));

      if (sameAccount) {
        // Post only the difference, like expense edits do
        await postSourceTransaction({
          payment, sourceType: newSourceType, bankId, paymentMode,
          value: newValue - old.value,
          remarks, session
        });
      } else {
        // Account changed: refund the old one in full, then pay from the new one
        await postSourceTransaction({
          payment, ...old,
          value: -old.value,
          remarks, session
        });
        await postSourceTransaction({
          payment, sourceType: newSourceType, bankId, paymentMode,
          value: newValue,
          remarks, session
        });
      }
    }

    await payment.save({session});
    const grnStatus = await syncGrnPaymentStatus(grn, session);

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: 'Supplier payment updated successfully',
      data: {
        payment,
        updatedPurchaseStatus: grnStatus
      }
    });

  } catch (err) {
    return abortWithError(session, res, err, 'Error updating supplier payment');
  }
};

const deleteSupplierPayment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {id} = req.params;
    const userId = req.user;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw requestError(400, 'Invalid supplier payment ID');
    }

    const payment = await SupplierPayment.findOne({_id: id, isDeleted: false}).session(session);
    if (!payment) {
      throw requestError(404, 'Supplier payment not found');
    }

    const grn = await Grn.findById(payment.grnId).session(session);

    // Bank / petty cash: delete the payment's ledger entries, which gives the money back
    const rewritten = payment.sourceType !== 'VOUCHER' &&
      await rewriteLedgerEntries({payment, session, deleted: true});

    if (!rewritten) {
      // Voucher balance, or a payment without ledger entries: refund it with a new entry
      await postSourceTransaction({
        payment,
        sourceType: payment.sourceType,
        bankId: payment.bankId,
        paymentMode: payment.paymentMode,
        value: -sourceValue(payment),
        remarks: `Supplier payment ${payment.paymentId}${grn ? ` (GRN ${grn.grnNumber})` : ''} deleted`,
        session
      });
    }

    // Soft delete, like its ledger entries.
    // The GRN's stock stays: it was received, and createSupplierPayment won't add it again.
    payment.isDeleted = true;
    payment.updatedBy = userId;
    await payment.save({session});

    const grnStatus = grn ? await syncGrnPaymentStatus(grn, session) : null;

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: 'Supplier payment deleted successfully',
      data: {
        updatedPurchaseStatus: grnStatus
      }
    });

  } catch (err) {
    return abortWithError(session, res, err, 'Error deleting supplier payment');
  }
};

const getPaymentHistoryByPurchaseId = async (req, res) => {
  try {
    const {purchaseId} = req.params;

    // Find all payments for this purchase
    const payments = await SupplierPayment.find({
      grnId: purchaseId,
      isDeleted: false
    })
      .populate("paymentMode", "name slug status")
      .sort({paymentDate: -1}); // Most recent first

    const paymentCurrency = await Grn.findOne({
      _id: purchaseId,
      isDeleted: false
    })
      .populate('currencyId', 'name symbol amount')
      .lean()

    // Current Details
    const currencyDetails = paymentCurrency?.currencyId ? {
      id: paymentCurrency.currencyId._id,
      name: paymentCurrency.currencyId.name,
      symbol: paymentCurrency.currencyId.symbol,
      amount: paymentCurrency.currencyId.amount,
    } : null;

    // Calculate payment summary
    const totalPaid = payments.reduce((sum, payment) => sum + (payment.paidAmount || 0), 0);
    const totalPurchaseValue = payments.reduce((sum, payment) => sum + (payment.purchaseValue || 0), 0);
    const lastPaymentDate = payments.length > 0 ? payments[0].paymentDate : null;
    const grnTotalAmount = round4(Number(paymentCurrency?.totalAmount || 0));

    return res.status(200).json({
      success: true,
      data: {
        payments: payments,
        summary: {
          totalPayments: payments.length,
          totalAmount: totalPaid,
          totalPurchaseValue,
          currency: currencyDetails,
          lastPaymentDate: lastPaymentDate,
          // For editing a payment from the history
          grnTotalAmount,
          dueAmount: round4(grnTotalAmount - totalPaid),
          supplierId: paymentCurrency?.billTo || null
        }
      }
    });
  } catch (error) {
    console.error("Error fetching payment history:", error);
    return res.status(500).json({
      message: "Failed to fetch payment history",
      error: error.message
    });
  }
};

module.exports = {
  createSupplierPayment,
  getAllGrnsForPayment,
  listSupplierPayments,
  updateSupplierPayment,
  deleteSupplierPayment,
  getPaymentHistoryByPurchaseId
};
