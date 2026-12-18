const mongoose = require('mongoose');
const BankDeposit = require('@models/BankDeposit');
const BankDetail = require('@models/BankDetail');
const BankTransaction = require('@models/BankTransaction');
const getBankPaymentMode = require('@utils/getBankPaymentMode');
const { LEDGERS, updateEntry, removeEntry } = require('@utils/ledgerEntries');

const round4 = (num) => Math.round(num * 10000) / 10000;

// Thrown inside a transaction to abort it and answer with this status instead of a 500
const requestError = (status, message, errors) => Object.assign(new Error(message), { status, errors });
const validationError = (errors) => requestError(422, 'Validation failed', errors);

const abortWithError = async (session, res, err, logMessage) => {
  await session.abortTransaction();
  session.endSession();

  if (err.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      ...(err.errors && { errors: err.errors })
    });
  }

  console.error(`${logMessage}:`, err);
  return res.status(500).json({
    success: false,
    message: logMessage,
    error: err.message
  });
};

// Validates the form fields shared by create and update and returns them cleaned up
const parseDepositInput = ({ amount, source, depositDate, notes }) => {
  const errors = {};

  const value = round4(parseFloat(amount));
  if (!(value > 0)) {
    errors.amount = 'Amount must be greater than 0.';
  } else if (value > 9999999999) {
    errors.amount = 'Amount cannot exceed 9,999,999,999.';
  }

  const cleanSource = typeof source === 'string' ? source.trim() : '';
  if (!cleanSource) {
    errors.source = 'Source is required.';
  } else if (cleanSource.length > 100) {
    errors.source = 'Source cannot exceed 100 characters.';
  }

  if (!depositDate || isNaN(new Date(depositDate).getTime())) {
    errors.depositDate = 'Date is required.';
  }

  const cleanNotes = typeof notes === 'string' ? notes.trim() : '';
  if (cleanNotes.length > 500) {
    errors.notes = 'Notes cannot exceed 500 characters.';
  }

  if (Object.keys(errors).length > 0) throw validationError(errors);

  return {
    amount: value,
    source: cleanSource,
    depositDate: new Date(depositDate),
    notes: cleanNotes || null
  };
};

const depositRemarks = (deposit) => `Amount added from ${deposit.source}${deposit.notes ? `: ${deposit.notes}` : ''}`;

// Moves money into (value > 0) or back out of (value < 0) the deposit's bank account,
// recording the movement as a new ledger entry
const postDepositTransaction = async ({ deposit, value, remarks, session }) => {
  value = round4(value);
  if (!value) return;

  const bank = await BankDetail.findById(deposit.bankAccountId).session(session);
  if (!bank) throw requestError(404, 'Bank account not found');

  const balanceBefore = round4(parseFloat(bank.currentBalance?.toString() || '0'));
  const balanceAfter = round4(balanceBefore + value);
  if (balanceAfter < 0) {
    throw validationError({ amount: `Insufficient balance, current balance is ${balanceBefore}` });
  }

  bank.currentBalance = balanceAfter;
  await bank.save({ session });

  const paymentMode = await getBankPaymentMode(session);
  await BankTransaction.create([{
    bankAccountId: bank._id,
    transactionDate: new Date(),
    type: value > 0 ? 'DEPOSIT' : 'WITHDRAWAL',
    amount: Math.abs(value),
    balanceBefore,
    balanceAfter,
    paymentModeId: paymentMode._id,
    remarks,
    relatedType: 'BANK_DEPOSIT',
    relatedId: deposit._id
  }], { session });
};

// Corrects the deposit's own ledger entry in place (removes it once deleted), so the later
// running balances and the account balance follow. Returns false when it has no entry.
const rewriteDepositEntries = async ({ deposit, session, deleted = false }) => {
  const ledger = LEDGERS.BANK;
  const entries = await BankTransaction.find({ relatedType: 'BANK_DEPOSIT', relatedId: deposit._id, isDeleted: false })
    .sort({ createdAt: 1, _id: 1 })
    .session(session);
  if (entries.length === 0) return false;

  // Any entries after the first came from earlier edits: fold them into it
  const [first, ...rest] = entries;
  let delta = 0;
  for (const entry of rest) {
    delta += await removeEntry(ledger, entry, session);
  }
  delta += deleted
    ? await removeEntry(ledger, first, session)
    : await updateEntry(ledger, first, deposit.amount, { remarks: depositRemarks(deposit) }, session);

  // Money taken back out must still be in the account
  delta = round4(delta);
  if (delta < 0) {
    const bank = await BankDetail.findById(deposit.bankAccountId).session(session);
    const balance = round4(parseFloat(bank?.currentBalance?.toString() || '0'));
    if (balance < 0) {
      throw validationError({ amount: `Insufficient balance, current balance is ${round4(balance - delta)}` });
    }
  }

  return true;
};

const listBankDeposits = async (req, res) => {
  try {
    const { bankAccountId } = req.query;

    if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid bank account ID'
      });
    }

    const deposits = await BankDeposit.find({ bankAccountId, isDeleted: false })
      .populate('createdBy', 'firstName lastName')
      .sort({ depositDate: -1, createdAt: -1 })
      .lean();

    const transformedDeposits = deposits.map(deposit => ({
      id: deposit._id,
      bankAccountId: deposit.bankAccountId,
      amount: deposit.amount,
      source: deposit.source,
      depositDate: deposit.depositDate,
      notes: deposit.notes,
      createdBy: deposit.createdBy
        ? `${deposit.createdBy.firstName || ''} ${deposit.createdBy.lastName || ''}`.trim()
        : null,
      createdAt: deposit.createdAt,
      updatedAt: deposit.updatedAt
    }));

    res.status(200).json({
      success: true,
      message: 'Added amounts fetched successfully',
      data: {
        deposits: transformedDeposits,
        summary: {
          totalAmount: round4(deposits.reduce((sum, deposit) => sum + (deposit.amount || 0), 0)),
          totalDeposits: deposits.length
        }
      }
    });
  } catch (err) {
    console.error('List bank deposits error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching added amounts',
      error: err.message
    });
  }
};

const createBankDeposit = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { bankAccountId } = req.body;

    if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
      throw validationError({ bankAccountId: 'Bank account is required.' });
    }
    const input = parseDepositInput(req.body);

    const bank = await BankDetail.findOne({ _id: bankAccountId, isDeleted: false }).session(session);
    if (!bank) throw requestError(404, 'Bank account not found');

    const [deposit] = await BankDeposit.create([{
      bankAccountId,
      ...input,
      createdBy: req.user
    }], { session });

    await postDepositTransaction({
      deposit,
      value: deposit.amount,
      remarks: depositRemarks(deposit),
      session
    });

    await session.commitTransaction();
    session.endSession();

    return res.status(201).json({
      success: true,
      message: 'Amount added successfully',
      data: deposit
    });
  } catch (err) {
    return abortWithError(session, res, err, 'Error adding amount');
  }
};

const updateBankDeposit = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw requestError(400, 'Invalid added amount ID');
    }
    const input = parseDepositInput(req.body);

    const deposit = await BankDeposit.findOne({ _id: id, isDeleted: false }).session(session);
    if (!deposit) throw requestError(404, 'Added amount not found');

    const oldAmount = deposit.amount;
    Object.assign(deposit, input, { updatedBy: req.user });

    const rewritten = await rewriteDepositEntries({ deposit, session });
    if (!rewritten) {
      await postDepositTransaction({
        deposit,
        value: deposit.amount - oldAmount,
        remarks: `Amount from ${deposit.source} edited`,
        session
      });
    }

    await deposit.save({ session });

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: 'Amount updated successfully',
      data: deposit
    });
  } catch (err) {
    return abortWithError(session, res, err, 'Error updating amount');
  }
};

const deleteBankDeposit = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw requestError(400, 'Invalid added amount ID');
    }

    const deposit = await BankDeposit.findOne({ _id: id, isDeleted: false }).session(session);
    if (!deposit) throw requestError(404, 'Added amount not found');

    // Deleting its ledger entry takes the money back out of the bank account
    const rewritten = await rewriteDepositEntries({ deposit, session, deleted: true });
    if (!rewritten) {
      await postDepositTransaction({
        deposit,
        value: -deposit.amount,
        remarks: `Amount from ${deposit.source} deleted`,
        session
      });
    }

    // Soft delete, like its ledger entry
    deposit.isDeleted = true;
    deposit.updatedBy = req.user;
    await deposit.save({ session });

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: 'Amount deleted successfully'
    });
  } catch (err) {
    return abortWithError(session, res, err, 'Error deleting amount');
  }
};

module.exports = {
  listBankDeposits,
  createBankDeposit,
  updateBankDeposit,
  deleteBankDeposit
};
