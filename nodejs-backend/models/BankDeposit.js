const mongoose = require('mongoose');

// Money added to a bank account from outside the business flow (loans, borrowings, ...).
// Adding one posts a BankTransaction; edits and deletes correct that entry in place.
const bankDepositSchema = new mongoose.Schema({
  bankAccountId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'BankDetail',
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  // Who the money came from, e.g. the lender
  source: {
    type: String,
    required: true,
    trim: true
  },
  depositDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  notes: {
    type: String,
    trim: true,
    default: null
  },
  isDeleted: {
    type: Boolean,
    default: false
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, {
  timestamps: true
});

bankDepositSchema.index({ bankAccountId: 1, isDeleted: 1 });

module.exports = mongoose.model('BankDeposit', bankDepositSchema);
