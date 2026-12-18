const BankDetail = require('@models/BankDetail');
const BankTransaction = require('@models/BankTransaction');
const PettyCash = require('@models/PettyCash');
const PettyCashTransaction = require('@models/PettyCashTransaction');

const round4 = (num) => Math.round(num * 10000) / 10000;
const toNumber = (value) => round4(parseFloat(value?.toString() || '0'));

// The running-balance ledgers. Every entry stores balanceBefore / balanceAfter, so editing or
// removing one in place has to move every later entry of the same account by the same amount.
const LEDGERS = {
  BANK: {
    Transaction: BankTransaction,
    Account: BankDetail,
    accountField: 'bankAccountId',
    isCredit: (entry) => ['DEPOSIT', 'TRANSFER_IN', 'RECEIPT'].includes(entry.type),
    // Keeps the entry's own kind of type (DEPOSIT / WITHDRAWAL or TRANSFER_IN / TRANSFER_OUT)
    setDirection: (entry, isCredit) => {
      const isDeposit = ['DEPOSIT', 'WITHDRAWAL'].includes(entry.type);
      entry.type = isDeposit
        ? (isCredit ? 'DEPOSIT' : 'WITHDRAWAL')
        : (isCredit ? 'TRANSFER_IN' : 'TRANSFER_OUT');
    }
  },
  PETTY_CASH: {
    Transaction: PettyCashTransaction,
    Account: PettyCash,
    accountField: 'pettyCashId',
    isCredit: (entry) => entry.transactionType === 'ADD',
    setDirection: (entry, isCredit) => {
      entry.transactionType = isCredit ? 'ADD' : 'SPEND';
    }
  }
};

// What an entry did to its account's balance: positive = money in, negative = money out
const entryEffect = (ledger, entry) => (ledger.isCredit(entry) ? 1 : -1) * toNumber(entry.amount);

// Moves the balances of every entry recorded after `entry` in its account, and the
// account's current balance, by `delta`. Entries are ordered by when they were recorded,
// which is the order their running balances were computed in.
const shiftLaterEntries = async (ledger, entry, delta, session) => {
  delta = round4(delta);
  if (!delta) return;

  await ledger.Transaction.updateMany({
    [ledger.accountField]: entry[ledger.accountField],
    isDeleted: false,
    $or: [
      { createdAt: { $gt: entry.createdAt } },
      { createdAt: entry.createdAt, _id: { $gt: entry._id } }
    ]
  }, { $inc: { balanceBefore: delta, balanceAfter: delta } }, { session });

  await ledger.Account.updateOne(
    { _id: entry[ledger.accountField] },
    { $inc: { currentBalance: delta } },
    { session }
  );
};

// Changes an entry in place to a new effect (positive = money in, negative = money out) and
// any other fields, carrying the difference into the later entries and the account balance.
// Returns how much the account balance moved.
const updateEntry = async (ledger, entry, effect, fields, session) => {
  effect = round4(effect);
  const delta = round4(effect - entryEffect(ledger, entry));

  ledger.setDirection(entry, effect > 0);
  entry.amount = Math.abs(effect);
  entry.balanceAfter = round4(toNumber(entry.balanceBefore) + effect);
  Object.assign(entry, fields);
  await entry.save({ session });

  await shiftLaterEntries(ledger, entry, delta, session);
  return delta;
};

// Deletes an entry and takes what it did out of the later entries and the account balance.
// Returns how much the account balance moved.
const removeEntry = async (ledger, entry, session) => {
  entry.isDeleted = true;
  await entry.save({ session });

  const delta = round4(-entryEffect(ledger, entry));
  await shiftLaterEntries(ledger, entry, delta, session);
  return delta;
};

module.exports = { LEDGERS, updateEntry, removeEntry };
