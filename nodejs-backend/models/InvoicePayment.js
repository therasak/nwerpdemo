const mongoose = require('mongoose');
const Counter = require("@models/Counter");

const invoicePaymentSchema = new mongoose.Schema({
  paymentId: {
    type: String,
    unique: true
  },
  invoiceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Invoice',
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  payment_method: {
    type: String,
    ref: 'PaymentMode',
    required: true
  },
  payValue: {
    type: Number,
    default: 0
  },
  bankId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'BankDetail',
  },
  received_on: {
    type: Date,
    required: true
  },
  notes: {
    type: String,
    default: ''
  },
  received_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

// Auto-generate paymentId
// invoicePaymentSchema.pre('save', async function (next) {
//   if (!this.paymentId) {
//     try {
//       const counter = await Counter.findOneAndUpdate(
//         { name: 'CustomerPaymentId' },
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

module.exports = mongoose.model('InvoicePayment', invoicePaymentSchema);
