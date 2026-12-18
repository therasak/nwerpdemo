const BankDetail = require('@models/BankDetail');
const BankTransaction = require('@models/BankTransaction');
const PettyCash = require('@models/PettyCash');
const PettyCashTransaction = require('@models/PettyCashTransaction');
const User = require('@models/User');
const mongoose = require('mongoose');
const InvoicePayment = require('@models/InvoicePayment');
const SupplierPayment = require('@models/SupplierPayment');
const Expense = require('@models/Expense');
const ExcelJS = require('exceljs');
const getBankPaymentMode = require('@utils/getBankPaymentMode');

const round4 = (num) => Math.round(num * 10000) / 10000;

const createBankDetail = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      accountHoldername,
      bankName,
      branchName,
      accountNumber,
      IFSCCode,
      accountType,
      openingBalance = 0,
      currentBalance = openingBalance,
      userId,
      status = true,
    } = req.body;
    const paymentModeId = await getBankPaymentMode(session);
    const user = await User.findById(userId).session(session);
    if (!user) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const bankDetail = new BankDetail({
      accountHoldername,
      bankName,
      branchName,
      accountNumber,
      IFSCCode,
      accountType,
      openingBalance,
      currentBalance,
      asOnDate: new Date(),
      userId,
      status,
      isDeleted: false
    });

    await bankDetail.save({ session });

    // Create initial bank transaction (DEPOSIT)
    if (currentBalance > 0) {
      const transaction = new BankTransaction({
        bankAccountId: bankDetail._id,
        transactionDate: new Date(),
        type: 'DEPOSIT',
        amount: currentBalance,
        balanceBefore: 0,
        balanceAfter: currentBalance,
        paymentModeId: paymentModeId, // payment mode required
        relatedType: 'MANUAL',
        relatedId: null,
        remarks: 'Initial deposit'
      });

      await transaction.save({ session });
    }

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      success: true,
      message: 'Bank detail created successfully',
      data: bankDetail
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Bank detail creation error:', err);
    res.status(500).json({
      success: false,
      message: 'Error creating bank detail',
      error: err.message
    });
  }
};

const updateBankDetail = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { id } = req.params;
    const updates = req.body;
    const { openingBalance } = updates;

    delete updates._id;
    delete updates.userId;
    delete updates.createdAt;
    delete updates.updatedAt;
    delete updates.isDeleted;
    // Balances only change through the opening balance adjustment below
    delete updates.openingBalance;
    delete updates.currentBalance;

    const bankDetail = await BankDetail.findById(id).session(session);
    if (!bankDetail || bankDetail.isDeleted) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: 'Bank detail not found'
      });
    }

    // Admin correction of the opening balance: the difference is posted to the
    // ledger as an adjusting entry and carried into the current balance
    if (openingBalance !== undefined) {
      const oldOpeningBalance = round4(parseFloat(bankDetail.openingBalance?.toString() || '0'));
      const newOpeningBalance = round4(parseFloat(openingBalance));
      const difference = round4(newOpeningBalance - oldOpeningBalance);

      if (difference) {
        const user = await User.findById(req.user).select('user_type').session(session);
        if (user?.user_type !== 1) {
          await session.abortTransaction();
          session.endSession();
          return res.status(403).json({
            success: false,
            message: 'Only admin can change the opening balance',
            errors: { openingBalance: 'Only admin can change the opening balance' }
          });
        }

        const balanceBefore = round4(parseFloat(bankDetail.currentBalance?.toString() || '0'));
        const balanceAfter = round4(balanceBefore + difference);
        if (balanceAfter < 0) {
          await session.abortTransaction();
          session.endSession();
          return res.status(422).json({
            success: false,
            message: 'Validation failed',
            errors: { openingBalance: `Current balance is ${balanceBefore}, the opening balance cannot be reduced by more than that` }
          });
        }

        const paymentMode = await getBankPaymentMode(session);
        await BankTransaction.create([{
          bankAccountId: bankDetail._id,
          transactionDate: new Date(),
          type: difference > 0 ? 'DEPOSIT' : 'WITHDRAWAL',
          amount: Math.abs(difference),
          balanceBefore,
          balanceAfter,
          paymentModeId: paymentMode._id,
          relatedType: 'MANUAL',
          relatedId: null,
          remarks: `Opening balance changed from ${oldOpeningBalance} to ${newOpeningBalance}`
        }], { session });

        updates.openingBalance = newOpeningBalance;
        updates.currentBalance = balanceAfter;
      }
    }

    const updatedBankDetail = await BankDetail.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true, session }
    );

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      message: 'Bank detail updated successfully',
      data: updatedBankDetail
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Bank detail update error:', err);
    res.status(500).json({
      success: false,
      message: 'Error updating bank detail',
      error: err.message
    });
  }
};

const getBankDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const bankDetail = await BankDetail.findOne({
      _id: id,
      isDeleted: false
    });

    if (!bankDetail) {
      return res.status(404).json({
        success: false,
        message: 'Bank detail not found'
      });
    }

    res.status(200).json({
      success: true,
      data: bankDetail
    });
  } catch (err) {
    console.error('Get bank detail error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching bank detail',
      error: err.message
    });
  }
};

const listBankDetails = async (req, res) => {
  try {
    const { page = 1, limit = 10, userId, status, search = '' } = req.query;
    const skip = (page - 1) * limit;

    const baseQuery = { isDeleted: false };

    if (userId) {
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid user ID format'
        });
      }
      baseQuery.userId = userId;
    }

    if (status !== undefined) {
      baseQuery.status = status === 'true';
    }

    const searchQuery = search
      ? {
        $or: [
          { accountHoldername: { $regex: search, $options: 'i' } },
          { bankName: { $regex: search, $options: 'i' } },
          { branchName: { $regex: search, $options: 'i' } },
          { accountNumber: { $regex: search, $options: 'i' } },
          { IFSCCode: { $regex: search, $options: 'i' } }
        ]
      }
      : {};

    const query = { ...baseQuery, ...searchQuery };

    const [bankDetails, total] = await Promise.all([
      BankDetail.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      BankDetail.countDocuments(query)
    ]);

    const transformedDetails = bankDetails.map(detail => ({
      id: detail._id,
      accountHoldername: detail.accountHoldername,
      bankName: detail.bankName,
      branchName: detail.branchName,
      accountNumber: detail.accountNumber,
      IFSCCode: detail.IFSCCode,
      accountType: detail.accountType,
      openingBalance: parseFloat(detail.openingBalance ? detail.openingBalance.toString() : '0'),
      currentBalance: parseFloat(detail.currentBalance ? detail.currentBalance.toString() : '0'),
      asOnDate: detail.asOnDate,
      status: detail.status,
      userId: detail.userId,
      createdAt: detail.createdAt,
      updatedAt: detail.updatedAt
    }));

    res.status(200).json({
      success: true,
      message: 'Bank details fetched successfully',
      data: {
        bankDetails: transformedDetails,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (err) {
    console.error('List bank details error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching bank details',
      error: err.message
    });
  }
};

const listBankTransactions = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      bankAccountId,
      type,
      relatedType,
      search = '',
      startDate,
      endDate
    } = req.query;

    const skip = (page - 1) * limit;

    const baseQuery = { isDeleted: false };

    if (bankAccountId) {
      if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid bankAccountId format'
        });
      }
      baseQuery.bankAccountId = bankAccountId;
    }

    if (type) {
      baseQuery.type = type.toUpperCase();
    }

    if (relatedType) {
      baseQuery.relatedType = relatedType.toUpperCase();
    }

    // Date filter
    if (startDate || endDate) {
      baseQuery.transactionDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        baseQuery.transactionDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        baseQuery.transactionDate.$lte = end;
      }
    }

    const searchQuery = search
      ? {
        $or: [
          { remarks: { $regex: search, $options: 'i' } },
          { referenceNo: { $regex: search, $options: 'i' } }
        ]
      }
      : {};

    const query = { ...baseQuery, ...searchQuery };

    // Aggregation $match does not auto-cast like find(), so cast the id explicitly
    const matchQuery = { ...query };
    if (matchQuery.bankAccountId) {
      matchQuery.bankAccountId = new mongoose.Types.ObjectId(matchQuery.bankAccountId);
    }

    const [transactions, total, typeTotals] = await Promise.all([
      BankTransaction.find(query)
        .populate('bankAccountId', 'accountHoldername bankName accountNumber')
        .populate('paymentModeId', 'name slug')
        .sort({ transactionDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      BankTransaction.countDocuments(query),
      BankTransaction.aggregate([
        { $match: matchQuery },
        { $group: { _id: '$type', total: { $sum: '$amount' } } }
      ])
    ]);

    // Totals across all pages for the current filters
    const CREDIT_TYPES = ['DEPOSIT', 'TRANSFER_IN', 'RECEIPT'];
    const summary = typeTotals.reduce((acc, row) => {
      const amount = parseFloat(row.total ? row.total.toString() : '0');
      acc.totalAmount += amount;
      if (CREDIT_TYPES.includes(row._id)) {
        acc.totalCredit += amount;
      } else {
        acc.totalDebit += amount;
      }
      return acc;
    }, { totalAmount: 0, totalCredit: 0, totalDebit: 0 });
    summary.netAmount = summary.totalCredit - summary.totalDebit;

    const transformedTransactions = transactions.map(tx => ({
      id: tx._id,
      bankAccount: tx.bankAccountId
        ? {
          id: tx.bankAccountId._id,
          accountHoldername: tx.bankAccountId.accountHoldername,
          bankName: tx.bankAccountId.bankName,
          accountNumber: tx.bankAccountId.accountNumber
        }
        : null,
      transactionDate: tx.transactionDate,
      type: tx.type,
      amount: parseFloat(tx.amount ? tx.amount.toString() : '0'),
      balanceBefore: parseFloat(tx.balanceBefore ? tx.balanceBefore.toString() : '0'),
      balanceAfter: parseFloat(tx.balanceAfter ? tx.balanceAfter.toString() : '0'),
      paymentMode: tx.paymentModeId
        ? { id: tx.paymentModeId._id, name: tx.paymentModeId.name, slug: tx.paymentModeId.slug }
        : null,
      referenceNo: tx.referenceNo,
      remarks: tx.remarks,
      relatedType: tx.relatedType,
      relatedId: tx.relatedId,
      createdAt: tx.createdAt,
      updatedAt: tx.updatedAt
    }));

    res.status(200).json({
      success: true,
      message: 'Bank transactions fetched successfully',
      data: {
        transactions: transformedTransactions,
        summary,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (err) {
    console.error('List bank transactions error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching bank transactions',
      error: err.message
    });
  }
};

const updateBankDetailStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (typeof status !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'Status must be a boolean value'
      });
    }

    const bankDetail = await BankDetail.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true }
    );

    if (!bankDetail || bankDetail.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Bank detail not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Bank detail status updated successfully',
      data: {
        id: bankDetail._id,
        status: bankDetail.status
      }
    });
  } catch (err) {
    console.error('Bank detail status update error:', err);
    res.status(500).json({
      success: false,
      message: 'Error updating bank detail status',
      error: err.message
    });
  }
};

const deleteBankDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const bankDetail = await BankDetail.findByIdAndUpdate(
      id,
      { $set: { isDeleted: true } },
      { new: true }
    );

    if (!bankDetail) {
      return res.status(404).json({
        success: false,
        message: 'Bank detail not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Bank detail deleted successfully'
    });
  } catch (err) {
    console.error('Delete bank detail error:', err);
    res.status(500).json({
      success: false,
      message: 'Error deleting bank detail',
      error: err.message
    });
  }
};

const reconcileTransaction = async (req, res) => {
  try {
    const { id } = req.params;
    const { isReconciled, reconciliationNote } = req.body;
    const userId = req.user?._id || null;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }

    const transaction = await BankTransaction.findById(id);
    if (!transaction || transaction.isDeleted) {
      return res.status(404).json({ success: false, message: 'Transaction not found.' });
    }

    transaction.isReconciled = isReconciled;
    transaction.reconciledBy = isReconciled ? userId : null;
    transaction.reconciliationDate = isReconciled ? new Date() : null;
    transaction.reconciliationNote = isReconciled ? reconciliationNote || null : null;

    await transaction.save();

    return res.status(200).json({
      success: true,
      message: `Transaction ${isReconciled ? 'reconciled' : 'unreconciled'} successfully.`,
      data: transaction
    });

  } catch (error) {
    console.error('Error in reconcileTransaction:', error);
    return res.status(500).json({
      success: false,
      message: 'Something went wrong.',
      error: error.message
    });
  }
};

const listFinancialDetails = async (req, res) => {
  try {
    const { userId, status, search = '' } = req.query;

    // Base query
    const baseQuery = { isDeleted: false };
    if (userId) {
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid user ID format'
        });
      }
      baseQuery.userId = mongoose.Types.ObjectId(userId);
    }
    if (status !== undefined) {
      baseQuery.status = status === 'true';
    }

    const searchQuery = search
      ? {
        $or: [
          { accountHoldername: { $regex: search, $options: 'i' } },
          { bankName: { $regex: search, $options: 'i' } },
          { branchName: { $regex: search, $options: 'i' } },
          { accountNumber: { $regex: search, $options: 'i' } },
          { IFSCCode: { $regex: search, $options: 'i' } }
        ]
      }
      : {};

    const query = { ...baseQuery, ...searchQuery };

    // Fetch all bank details
    const bankDetails = await BankDetail.find(query).sort({ createdAt: -1 }).lean();

    // Helper to get totals per day
    const getDailyTotals = async (Model) => {
      const totals = await Model.aggregate([
        { $match: { isDeleted: false } },
        {
          $group: {
            _id: {
              year: { $year: "$updatedAt" },
              month: { $month: "$updatedAt" },
              day: { $dayOfMonth: "$updatedAt" }
            },
            total: { $sum: { $toDouble: "$currentBalance" } }
          }
        },
        { $sort: { "_id.year": -1, "_id.month": -1, "_id.day": -1 } }
      ]);

      const todayTotal = totals.length > 0 ? totals[0].total : 0;
      const lastTotal = totals.length > 1 ? totals[1].total : 0;

      return { todayTotal, lastTotal };
    };

    // Get bank totals
    const { todayTotal: bankCurrentTotal, lastTotal: bankLastTotal } = await getDailyTotals(BankDetail);

    // Get petty cash totals
    const { todayTotal: pettyCurrentTotal, lastTotal: pettyLastTotal } = await getDailyTotals(PettyCash);

    // Determine flags
    const bankFlag = bankCurrentTotal > bankLastTotal ? 'up' : bankCurrentTotal < bankLastTotal ? 'down' : 'equal';
    const pettyFlag = pettyCurrentTotal > pettyLastTotal ? 'up' : pettyCurrentTotal < pettyLastTotal ? 'down' : 'equal';

    // Transform bank details for response
    const transformedDetails = bankDetails.map(detail => ({
      id: detail._id,
      accountHoldername: detail.accountHoldername,
      bankName: detail.bankName,
      branchName: detail.branchName,
      accountNumber: detail.accountNumber,
      IFSCCode: detail.IFSCCode,
      accountType: detail.accountType,
      openingBalance: parseFloat(detail.openingBalance?.toString() || '0'),
      currentBalance: parseFloat(detail.currentBalance?.toString() || '0'),
      asOnDate: detail.asOnDate,
      status: detail.status,
      userId: detail.userId,
      createdAt: detail.createdAt,
      updatedAt: detail.updatedAt
    }));

    res.status(200).json({
      success: true,
      message: 'Financial details fetched successfully',
      data: {
        totals: {
          bankCurrentTotal,
          bankLastTotal,
          bankFlag,
          pettyCurrentTotal,
          pettyLastTotal,
          pettyFlag
        },
        bankDetails: transformedDetails
      }
    });

  } catch (err) {
    console.error('List financial details error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching financial details',
      error: err.message
    });
  }
};

const listBankTransactionsReconciled = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      bankAccountId,
      isReconciled, // true or false
      type,
      relatedType,
      search = '',
      startDate, // new: start of date range
      endDate    // new: end of date range
    } = req.query;

    const skip = (page - 1) * limit;
    const baseQuery = { isDeleted: false };

    // Filter by bank account
    if (bankAccountId) {
      if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid bankAccountId format'
        });
      }
      baseQuery.bankAccountId = bankAccountId;
    }

    // Filter by reconciled status
    if (isReconciled !== undefined) {
      baseQuery.isReconciled = isReconciled === 'true';
    }

    // Filter by transaction type
    if (type) {
      baseQuery.type = type.toUpperCase();
    }

    // Filter by related type
    if (relatedType) {
      baseQuery.relatedType = relatedType.toUpperCase();
    }

    // Date filter
    if (startDate || endDate) {
      baseQuery.transactionDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        baseQuery.transactionDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        baseQuery.transactionDate.$lte = end;
      }
    }

    // Search by remarks or referenceNo
    const searchQuery = search
      ? {
        $or: [
          { remarks: { $regex: search, $options: 'i' } },
          { referenceNo: { $regex: search, $options: 'i' } }
        ]
      }
      : {};

    const query = { ...baseQuery, ...searchQuery };

    // Fetch transactions with pagination
    const [transactions, total] = await Promise.all([
      BankTransaction.find(query)
        .populate('bankAccountId', 'accountHoldername bankName accountNumber')
        .populate('paymentModeId', 'name slug')
        .populate('reconciledBy', 'firstName lastName email')
        .sort({ transactionDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      BankTransaction.countDocuments(query)
    ]);

    // Transform the response
    const transformedTransactions = transactions.map(tx => ({
      id: tx._id,
      bankAccount: tx.bankAccountId
        ? {
          id: tx.bankAccountId._id,
          accountHoldername: tx.bankAccountId.accountHoldername,
          bankName: tx.bankAccountId.bankName,
          accountNumber: tx.bankAccountId.accountNumber
        }
        : null,
      transactionDate: tx.transactionDate,
      type: tx.type,
      amount: parseFloat(tx.amount ? tx.amount.toString() : '0'),
      balanceBefore: parseFloat(tx.balanceBefore ? tx.balanceBefore.toString() : '0'),
      balanceAfter: parseFloat(tx.balanceAfter ? tx.balanceAfter.toString() : '0'),
      paymentMode: tx.paymentModeId
        ? { id: tx.paymentModeId._id, name: tx.paymentModeId.name, slug: tx.paymentModeId.slug }
        : null,
      referenceNo: tx.referenceNo,
      remarks: tx.remarks,
      relatedType: tx.relatedType,
      relatedId: tx.relatedId,
      isReconciled: tx.isReconciled ?? false,
      reconciledBy: tx.reconciledBy
        ? {
          id: tx.reconciledBy._id,
          name: `${tx.reconciledBy.firstName || ''} ${tx.reconciledBy.lastName || ''}`.trim(),
          email: tx.reconciledBy.email
        }
        : null,
      reconciliationDate: tx.reconciliationDate ?? null,
      reconciliationNote: tx.reconciliationNote ?? null,
      createdAt: tx.createdAt,
      updatedAt: tx.updatedAt
    }));

    res.status(200).json({
      success: true,
      message: 'Bank transactions fetched successfully',
      data: {
        transactions: transformedTransactions,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (err) {
    console.error('List bank transactions with reconciled filter error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching bank transactions',
      error: err.message
    });
  }
};

const getBankTransactionDetails = async (req, res) => {
  try {
    const { id } = req.params;

    const transaction = await BankTransaction.findById(id)
      .populate("bankAccountId", "bankName accountNumber")
      .populate("paymentModeId", "modeName")
      .populate("reconciledBy", "name email")
      .lean();

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: "Bank transaction not found",
      });
    }

    let relatedData = null;

    switch (transaction.relatedType) {
      case "EXPENSE":
        if (transaction.relatedId) {
          const expense = await Expense.findById(transaction.relatedId)
            .populate("expenseCategoryId", "title")
            .populate("paymentMode", "name")
            .populate("bankId", "bankName accountNumber")
            .populate("userId", "firstName lastName email phone profileImage")
            .lean();

          if (expense) {
            const user = expense.userId
              ? {
                firstName: expense.userId.firstName || "",
                lastName: expense.userId.lastName || "",
                email: expense.userId.email || "",
                phone: expense.userId.phone || "",
                profileImage: expense.userId.profileImage
                  ? `${process.env.BASE_URL}/${expense.userId.profileImage}`
                  : "",
              }
              : null;

            const category = expense.expenseCategoryId
              ? expense.expenseCategoryId.title
              : "";

            const paymentMode = expense.paymentMode
              ? expense.paymentMode.name
              : "";

            relatedData = {
              id: expense._id,
              expenseId: expense.expenseId,
              referenceNo: expense.referenceNo || "",
              amount: parseFloat(expense.amount || 0),
              expenseDate: expense.expenseDate
                ? expense.expenseDate.toISOString().split("T")[0]
                : null,
              paymentMode,
              category,
              description: expense.description || "",
              attachment: expense.attachment
                ? `${process.env.BASE_URL}/${expense.attachment}`
                : "",
              sourceType: expense.sourceType,
              bank: expense.bankId
                ? {
                  name: expense.bankId.bankName,
                  accountNumber: expense.bankId.accountNumber,
                }
                : null,
              createdBy: user,
            };
          }
        }
        break;

      case "SUPPLIER_PAYMENT":
        if (transaction.relatedId) {
          relatedData = await SupplierPayment.findById(transaction.relatedId)
            .populate("purchaseId", "purchaseId totalAmount")
            .populate("supplierId", "name email phone profileImage")
            .populate("paymentMode", "name")
            .populate("bankId", "bankName accountNumber")
            .populate("createdBy", "name email")
            .lean();

          //formatting supplier profile image
          if (relatedData.supplierId) {
            relatedData.supplierId.profileImage = relatedData.supplierId.profileImage
              ? `${process.env.BASE_URL}/${relatedData.supplierId.profileImage}`
              : "";
          }
        }
        break;

      case "INVOICE_PAYMENT":
        if (transaction.relatedId) {
          relatedData = await InvoicePayment.findById(transaction.relatedId)
            .populate("invoiceId", "invoiceNumber totalAmount")
            .populate("payment_method", "name")
            .populate("bankId", "bankName accountNumber")
            .populate("received_by", "name email")
            .lean();
        }
        break;

      default:
        relatedData = null;
        break;
    }

    return res.status(200).json({
      success: true,
      data: relatedData
    });
  } catch (error) {
    console.error("Error fetching transaction details:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const downloadReconciliationReport = async (req, res) => {
  try {
    const {
      bankAccountId,
      isReconciled, // true or false
      type,
      relatedType,
      search = '',
      startDate,
      endDate
    } = req.query;

    // Build query (same as listBankTransactionsReconciled but without pagination)
    const baseQuery = { isDeleted: false };

    // Filter by bank account
    if (bankAccountId) {
      if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid bankAccountId format'
        });
      }
      baseQuery.bankAccountId = bankAccountId;
    }

    // Filter by reconciled status
    if (isReconciled !== undefined) {
      baseQuery.isReconciled = isReconciled === 'true';
    }

    // Filter by transaction type
    if (type) {
      baseQuery.type = type.toUpperCase();
    }

    // Filter by related type
    if (relatedType) {
      baseQuery.relatedType = relatedType.toUpperCase();
    }

    // Filter by date range
    if (startDate || endDate) {
      baseQuery.transactionDate = {};
      if (startDate) {
        const startDateTime = new Date(startDate);
        if (!isNaN(startDateTime.getTime())) {
          baseQuery.transactionDate.$gte = startDateTime;
        }
      }
      if (endDate) {
        const endDateTime = new Date(endDate);
        if (!isNaN(endDateTime.getTime())) {
          baseQuery.transactionDate.$lte = endDateTime;
        }
      }
    }

    // Search by remarks or referenceNo
    const searchQuery = search
      ? {
        $or: [
          { remarks: { $regex: search, $options: 'i' } },
          { referenceNo: { $regex: search, $options: 'i' } }
        ]
      }
      : {};

    const query = { ...baseQuery, ...searchQuery };

    // Fetch all transactions without pagination
    const transactions = await BankTransaction.find(query)
      .populate('bankAccountId', 'accountHoldername bankName accountNumber')
      .populate('paymentModeId', 'name slug')
      .populate('reconciledBy', 'firstName lastName email')
      .sort({ transactionDate: -1, createdAt: -1 })
      .lean();

    // Get bank account details if bankAccountId is provided
    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankDetail.findById(bankAccountId).lean();
    }

    // Create workbook and worksheet
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Finance Management System';
    workbook.lastModifiedBy = 'System';
    workbook.created = new Date();
    workbook.modified = new Date();

    // Add worksheet
    const worksheet = workbook.addWorksheet('Reconciliation Report');

    // This creates the columns and sets widths in one go
    worksheet.columns = [
      { header: 'S.No', key: 'sno', width: 20 },
      { header: 'Transaction Date', key: 'transactionDate', width: 18 },
      { header: 'Type', key: 'type', width: 22 },
      { header: 'Amount', key: 'amount', width: 20 },
      { header: 'Balance Before', key: 'balanceBefore', width: 18 },
      { header: 'Balance After', key: 'balanceAfter', width: 18 },
      { header: 'Payment Mode', key: 'paymentMode', width: 18 },
      { header: 'Remarks', key: 'remarks', width: 35 },
      { header: 'Is Reconciled', key: 'isReconciled', width: 15 },
      { header: 'Reconciliation Date', key: 'reconciliationDate', width: 18 },
      { header: 'Reconciliation Note', key: 'reconciliationNote', width: 35 },
      { header: 'Related Type', key: 'relatedType', width: 20 }
    ];

    // Add title section with proper styling
    worksheet.mergeCells('A1:L1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'Bank Transaction Reconciliation Report';
    titleCell.font = { bold: true, size: 16, color: { argb: 'FF000000' } };
    titleCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
    titleCell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' }
    };

    // Add report info section in a table format
    let currentRow = 2;

    // Create info section with borders
    const infoStartRow = currentRow;

    if (bankAccount) {
      worksheet.getCell(`A${currentRow}`).value = 'Bank Account:';
      worksheet.getCell(`A${currentRow}`).font = { bold: true };
      worksheet.getCell(`A${currentRow}`).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF3F4F6' }
      };
      worksheet.getCell(`B${currentRow}`).value = `${bankAccount.accountHoldername} - ${bankAccount.bankName} (${bankAccount.accountNumber || 'N/A'})`;
      worksheet.mergeCells(`B${currentRow}:E${currentRow}`);
      currentRow++;
    }

    // Date Range
    worksheet.getCell(`A${currentRow}`).value = 'Date Range:';
    worksheet.getCell(`A${currentRow}`).font = { bold: true };
    worksheet.getCell(`A${currentRow}`).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF3F4F6' }
    };

    let dateRangeText = 'All Time';
    if (startDate && endDate) {
      const start = new Date(startDate).toLocaleDateString();
      const end = new Date(endDate).toLocaleDateString();
      dateRangeText = `${start} to ${end}`;
    } else if (startDate) {
      dateRangeText = `From ${new Date(startDate).toLocaleDateString()}`;
    } else if (endDate) {
      dateRangeText = `Until ${new Date(endDate).toLocaleDateString()}`;
    }
    worksheet.getCell(`B${currentRow}`).value = dateRangeText;
    worksheet.mergeCells(`B${currentRow}:E${currentRow}`);
    currentRow++;

    // Transaction Type Filter
    if (type) {
      worksheet.getCell(`A${currentRow}`).value = 'Transaction Type:';
      worksheet.getCell(`A${currentRow}`).font = { bold: true };
      worksheet.getCell(`A${currentRow}`).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF3F4F6' }
      };
      worksheet.getCell(`B${currentRow}`).value = type.toUpperCase();
      worksheet.mergeCells(`B${currentRow}:E${currentRow}`);
      currentRow++;
    }

    // Reconciliation Status Filter
    if (isReconciled !== undefined) {
      worksheet.getCell(`A${currentRow}`).value = 'Reconciliation Status:';
      worksheet.getCell(`A${currentRow}`).font = { bold: true };
      worksheet.getCell(`A${currentRow}`).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF3F4F6' }
      };
      worksheet.getCell(`B${currentRow}`).value = isReconciled === 'true' ? 'Matched' : 'Not Matched';
      worksheet.mergeCells(`B${currentRow}:E${currentRow}`);
      currentRow++;
    }

    // Related Type Filter
    if (relatedType) {
      worksheet.getCell(`A${currentRow}`).value = 'Related Type:';
      worksheet.getCell(`A${currentRow}`).font = { bold: true };
      worksheet.getCell(`A${currentRow}`).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF3F4F6' }
      };
      worksheet.getCell(`B${currentRow}`).value = relatedType.toUpperCase();
      worksheet.mergeCells(`B${currentRow}:E${currentRow}`);
      currentRow++;
    }

    // Search Query
    if (search) {
      worksheet.getCell(`A${currentRow}`).value = 'Search Term:';
      worksheet.getCell(`A${currentRow}`).font = { bold: true };
      worksheet.getCell(`A${currentRow}`).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF3F4F6' }
      };
      worksheet.getCell(`B${currentRow}`).value = search;
      worksheet.mergeCells(`B${currentRow}:E${currentRow}`);
      currentRow++;
    }

    // Apply borders to info section
    for (let i = infoStartRow; i < currentRow; i++) {
      for (let j = 1; j <= 12; j++) {
        const cell = worksheet.getCell(i, j);
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      }
    }

    // Add empty row for spacing
    currentRow++;

    // Add headers row (the column headers are already set from worksheet.columns)
    // But we need to style them properly
    const headerRow = worksheet.getRow(currentRow);
    worksheet.columns.forEach((column, colNumber) => {
      const cell = headerRow.getCell(colNumber + 1);
      cell.value = column.header;
      cell.font = { bold: true, color: { argb: 'FF000000' }, size: 11 };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });
    headerRow.height = 28;

    currentRow++;

    // Add data rows
    let sno = 1;
    transactions.forEach((tx) => {
      const row = worksheet.addRow({
        sno: sno++,
        transactionDate: tx.transactionDate ? new Date(tx.transactionDate).toLocaleDateString() : '',
        type: tx.type,
        amount: parseFloat(tx.amount ? tx.amount.toString() : '0'),
        balanceBefore: parseFloat(tx.balanceBefore ? tx.balanceBefore.toString() : '0'),
        balanceAfter: parseFloat(tx.balanceAfter ? tx.balanceAfter.toString() : '0'),
        paymentMode: tx.paymentModeId?.name || '',
        remarks: tx.remarks || '',
        isReconciled: tx.isReconciled ? 'Yes' : 'No',
        reconciliationDate: tx.reconciliationDate ? new Date(tx.reconciliationDate).toLocaleDateString() : '',
        reconciliationNote: tx.reconciliationNote || '',
        relatedType: tx.relatedType || ''
      });

      // Style amount columns
      const amountCell = row.getCell('amount');
      amountCell.numFmt = '#,##0.00';
      amountCell.alignment = { horizontal: 'right' };
      amountCell.font = { size: 11 };

      const balanceBeforeCell = row.getCell('balanceBefore');
      balanceBeforeCell.numFmt = '#,##0.00';
      balanceBeforeCell.alignment = { horizontal: 'right' };
      balanceBeforeCell.font = { size: 11 };

      const balanceAfterCell = row.getCell('balanceAfter');
      balanceAfterCell.numFmt = '#,##0.00';
      balanceAfterCell.alignment = { horizontal: 'right' };
      balanceAfterCell.font = { size: 11 };

      // Color code based on transaction type
      const typeUpper = (tx.type || '').toUpperCase();
      if (typeUpper === 'DEPOSIT' || typeUpper === 'TRANSFER_IN') {
        amountCell.font = { color: { argb: 'FF00A86B' }, bold: true, size: 11 };
      } else if (typeUpper === 'WITHDRAWAL' || typeUpper === 'TRANSFER_OUT') {
        amountCell.font = { color: { argb: 'FFFF3B3F' }, bold: true, size: 11 };
      }

      // Style reconciliation status
      const reconciledCell = row.getCell('isReconciled');
      if (tx.isReconciled) {
        reconciledCell.font = { color: { argb: 'FF00A86B' }, bold: true, size: 11 };
      } else {
        reconciledCell.font = { color: { argb: 'FFFF3B3F' }, bold: true, size: 11 };
      }

      // Center align specific columns
      row.getCell('type').alignment = { horizontal: 'center' };
      row.getCell('paymentMode').alignment = { horizontal: 'center' };
      row.getCell('isReconciled').alignment = { horizontal: 'center' };
      row.getCell('relatedType').alignment = { horizontal: 'center' };

      // Apply borders to all cells in the row
      for (let i = 1; i <= 12; i++) {
        const cell = row.getCell(i);
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
        cell.alignment = { ...cell.alignment, vertical: 'middle' };
      }
    });

    // Add summary section if there are transactions
    if (transactions.length > 0) {
      currentRow = worksheet.rowCount + 2;

      // Summary Title
      worksheet.getCell(`A${currentRow}`).value = 'SUMMARY';
      worksheet.mergeCells(`A${currentRow}:E${currentRow}`);
      const summaryTitle = worksheet.getCell(`A${currentRow}`);

      summaryTitle.font = { bold: true, size: 14, color: { argb: 'FF000000' } };
      summaryTitle.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };
      summaryTitle.alignment = { horizontal: 'center', vertical: 'middle' };

      // Border only A–E
      for (let i = 1; i <= 5; i++) {
        worksheet.getCell(currentRow, i).border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      }

      currentRow++;

      // Calculations
      const totalTransactions = transactions.length;

      const totalDeposits = transactions
        .filter(tx => tx.type === 'DEPOSIT' || tx.type === 'TRANSFER_IN')
        .reduce((sum, tx) => sum + parseFloat(tx.amount || 0), 0);

      const totalWithdrawals = transactions
        .filter(tx => tx.type === 'WITHDRAWAL' || tx.type === 'TRANSFER_OUT')
        .reduce((sum, tx) => sum + parseFloat(tx.amount || 0), 0);

      const reconciledCount = transactions.filter(tx => tx.isReconciled).length;
      const unreconciledCount = totalTransactions - reconciledCount;
      const netBalance = totalDeposits - totalWithdrawals;

      const summaryData = [
        ['Total Transactions', totalTransactions, 'Reconciled Transactions', reconciledCount],
        ['Total Deposits', totalDeposits, 'Unreconciled Transactions', unreconciledCount],
        ['Total Withdrawals', totalWithdrawals, 'Reconciliation Rate', `${((reconciledCount / totalTransactions) * 100).toFixed(2)}%`],
        ['Net Balance', netBalance, '', '']
      ];

      // Add rows
      summaryData.forEach(([label1, value1, label2, value2]) => {
        // Left side
        worksheet.getCell(`A${currentRow}`).value = label1;
        worksheet.getCell(`A${currentRow}`).font = { bold: true };

        worksheet.getCell(`B${currentRow}`).value = value1;

        // Right side
        if (label2) {
          worksheet.getCell(`D${currentRow}`).value = label2;
          worksheet.getCell(`D${currentRow}`).font = { bold: true };

          worksheet.getCell(`E${currentRow}`).value = value2;
        }

        // Format numbers
        if (typeof value1 === 'number') {
          const cell = worksheet.getCell(`B${currentRow}`);

          if (
            label1 === 'Total Deposits' ||
            label1 === 'Total Withdrawals' ||
            label1 === 'Net Balance'
          ) {
            cell.numFmt = '#,##0.00';
          } else {
            cell.numFmt = '0';
          }
        }

        if (typeof value2 === 'number') {
          const cell = worksheet.getCell(`E${currentRow}`);

          if (
            label2 === 'Reconciled Transactions' ||
            label2 === 'Unreconciled Transactions'
          ) {
            cell.numFmt = '0';
          } else {
            cell.numFmt = '#,##0.00';
          }
        }

        // Borders only A–E
        for (let i = 1; i <= 5; i++) {
          worksheet.getCell(currentRow, i).border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
          worksheet.getCell(currentRow, i).alignment = { vertical: 'middle' };
        }

        currentRow++;
      });
    }

    // Auto-filter for better usability (only if there are transactions)
    if (transactions.length > 0) {
      const lastDataRow = worksheet.rowCount;
      worksheet.autoFilter = {
        from: `A${headerRow.number}`,
        to: `L${lastDataRow}`
      };
    }

    // Set response headers
    const filename = `reconciliation_report_${bankAccount ? bankAccount.accountHoldername.replace(/\s/g, '_') : 'all_banks'}_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=${encodeURIComponent(filename)}`);

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Download reconciliation report error:', err);
    res.status(500).json({
      success: false,
      message: 'Error generating reconciliation report',
      error: err.message
    });
  }
};

const downloadTransactionsReport = async (req, res) => {
  try {
    const {
      bankAccountId,
      type,
      relatedType,
      search = '',
      startDate,
      endDate
    } = req.query;

    const baseQuery = { isDeleted: false };

    if (bankAccountId) {
      if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid bankAccountId format'
        });
      }
      baseQuery.bankAccountId = bankAccountId;
    }

    if (type) {
      baseQuery.type = type.toUpperCase();
    }

    if (relatedType) {
      baseQuery.relatedType = relatedType.toUpperCase();
    }

    // Date filter
    if (startDate || endDate) {
      baseQuery.transactionDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        baseQuery.transactionDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        baseQuery.transactionDate.$lte = end;
      }
    }

    const searchQuery = search
      ? {
        $or: [
          { remarks: { $regex: search, $options: 'i' } },
          // { referenceNo: { $regex: search, $options: 'i' } }
        ]
      }
      : {};

    const query = { ...baseQuery, ...searchQuery };

    // Fetch all transactions without pagination
    const transactions = await BankTransaction.find(query)
      .populate('bankAccountId', 'accountHoldername bankName accountNumber')
      .populate('paymentModeId', 'name slug')
      .sort({ transactionDate: -1, createdAt: -1 })
      .lean();

    // Helper function to format date
    const formatDate = (date) => {
      if (!date) return '-';
      const d = new Date(date);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const formatDateTime = (date) => {
      if (!date) return '-';
      const d = new Date(date);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const seconds = String(d.getSeconds()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    };

    const getTimestamp = () => {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      return `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
    };

    // Create workbook and worksheet
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Bank Transactions');

    // Add title
    worksheet.mergeCells('A1:I1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'Bank Transactions Report';
    titleCell.font = { bold: true, size: 16 };
    titleCell.alignment = { horizontal: 'center' };

    // Define headers
    const headers = [
      'S.No',
      'Bank Account',
      'Transaction Date',
      'Transaction Type',
      'Amount',
      'Payment Mode',
      // 'Reference No',
      'Balance Before',
      'Balance After',
      'Related Type',
      'Remarks',
      'Created At'
    ];

    // Add headers row
    const headerRow = worksheet.addRow(headers);

    // Style the header row
    headerRow.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2E7D32' }
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 25;

    // Set column widths
    worksheet.getColumn(1).width = 8;   // S.No
    worksheet.getColumn(2).width = 35;  // Bank Account
    worksheet.getColumn(3).width = 18;  // Transaction Date
    worksheet.getColumn(4).width = 18;  // Transaction Type
    worksheet.getColumn(5).width = 15;  // Amount
    worksheet.getColumn(6).width = 15;  // Payment Mode
    // worksheet.getColumn(7).width = 15;  // Reference No
    worksheet.getColumn(7).width = 15;  // Balance Before
    worksheet.getColumn(8).width = 15;  // Balance After
    worksheet.getColumn(9).width = 20; // Related Type
    worksheet.getColumn(10).width = 30; // Remarks
    worksheet.getColumn(11).width = 20; // Created At

    // Apply borders to header row
    headerRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    transactions.forEach((transaction, index) => {
      // Format bank account info
      const bankInfo = transaction.bankAccountId
        ? `[${transaction.bankAccountId.accountNumber || ''}] ${transaction.bankAccountId.accountHoldername || ''} - ${transaction.bankAccountId.bankName || ''}`
        : '-';

      // Format transaction type for display
      let transactionType = transaction.type || '';
      let formattedType = transactionType.replace(/_/g, ' ');

      const row = worksheet.addRow([
        index + 1,
        bankInfo,
        formatDate(transaction.transactionDate),
        formattedType,
        parseFloat(transaction.amount || 0),
        transaction.paymentModeId?.name || '-',
        // transaction.referenceNo || '-',
        parseFloat(transaction.balanceBefore || 0),
        parseFloat(transaction.balanceAfter || 0),
        transaction.relatedType || '-',
        transaction.remarks || '-',
        formatDateTime(transaction.createdAt)
      ]);

      // Color code transaction type
      const typeCell = row.getCell(4);
      if (transaction.type === 'DEPOSIT') {
        typeCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFC8E6C9' }
        };
        typeCell.font = { color: { argb: 'FF2E7D32' }, bold: true };
      } else if (transaction.type === 'WITHDRAWAL') {
        typeCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFCDD2' }
        };
        typeCell.font = { color: { argb: 'FFC62828' }, bold: true };
      }

      // Color code amount based on transaction type
      const amountCell = row.getCell(5);
      if (transaction.type === 'DEPOSIT') {
        amountCell.font = { color: { argb: 'FF2E7D32' }, bold: true };
      } else if (transaction.type === 'WITHDRAWAL') {
        amountCell.font = { color: { argb: 'FFC62828' }, bold: true };
      }

      // Apply borders to all cells in the row
      row.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
        cell.alignment = { vertical: 'middle' };
      });

      // Center align specific columns
      row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
      // row.getCell(7).alignment = { horizontal: 'left', vertical: 'middle' };
      row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell(9).alignment = { horizontal: 'center', vertical: 'middle' };
    });

    // Apply number formatting to amount columns
    worksheet.getColumn(5).numFmt = '"₹"#,##0.00';
    worksheet.getColumn(7).numFmt = '"₹"#,##0.00';
    worksheet.getColumn(8).numFmt = '"₹"#,##0.00';

    // Set response headers
    const filename = `bank_transactions_report_${getTimestamp()}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Download bank transactions report error:', err);
    res.status(500).json({
      success: false,
      message: 'Error generating bank transactions report',
      error: err.message
    });
  }
};

module.exports = {
  createBankDetail,
  updateBankDetail,
  getBankDetail,
  listBankDetails,
  updateBankDetailStatus,
  listBankTransactions,
  deleteBankDetail,
  reconcileTransaction,
  listFinancialDetails,
  listBankTransactionsReconciled,
  getBankTransactionDetails,
  downloadReconciliationReport,
  downloadTransactionsReport
};