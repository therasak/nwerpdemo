const mongoose = require('mongoose');
const Counter = require("@models/Counter");

const supplierPaymentSchema = new mongoose.Schema({
  paymentId: {
    type: String,
    unique: true
  },
  grnId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Grn',
    required: true
  },
  supplierId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Supplier',
    required: true
  },
  referenceNumber: {
    type: String,
    trim: true
  },
  paymentDate: {
    type: Date,
    default: Date.now,
    required: true
  },
  paymentMode: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PaymentMode',
    required: function () {
      return this.sourceType === 'BANK';
    }
  },
  sourceType: {
    type: String,
    enum: ['BANK', 'PETTY_CASH', 'VOUCHER'],
    required: true
  },
  bankId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'BankDetail',
    required: function () {
      return this.sourceType === 'BANK';
    }
  },
  amount: {
    type: Number,
    required: true
  },
  paidAmount: {
    type: Number,
    required: true
  },
  dueAmount: {
    type: Number,
    required: true
  },
  purchaseValue: {
    type: Number,
    default: 0
  },
  voucherAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  notes: String,
  attachment: String,
  isDeleted: {
    type: Boolean,
    default: false
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, {
  timestamps: true
});

// Auto-generate paymentId
// supplierPaymentSchema.pre('save', async function (next) {
//   if (!this.paymentId) {
//     try {
//       const counter = await Counter.findOneAndUpdate(
//         { name: 'SupplierPaymentId' },
//         { $inc: { seq: 1 } },
//         { new: true, upsert: true }
//       );

//       this.paymentId = `PAY-${String(counter.seq).padStart(6, '0')}`;
//       next();
//     } catch (err) {
//       next(err);
//     }
//   } else {
//     next();
//   }
// });

module.exports = mongoose.model('SupplierPayment', supplierPaymentSchema);
