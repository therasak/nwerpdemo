const mongoose = require('mongoose');

const purchaseSchema = new mongoose.Schema({
  purchaseId: {
    type: String,
    unique: true
  },
  purchaseOrderId: {
    type: String,
    required: false
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  purchaseDate: {
    type: Date,
    default: Date.now,
    required: true
  },
  dueDate: {
    type: Date,
  },
  referenceNo: {
    type: String,
    default: ""
  },
  items: [{
    id: {
      type: String,
      required: true
    },
    name: {
      type: String,
      required: true
    },
    code: {
      type: String,
      required: false
    },
    hsn_number: {
      type: String,
      required: false
    },
    unit: {
      type: String,
      required: false
    },
    qty: {
      type: Number,
      required: false
    },
    rate: {
      type: Number,
      required: true
    },
    discount: {
      type: Number,
      default: 0
    },
    tax: Number,
    tax_group_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TaxGroup'
    },
    taxBreakdown: {
      type: mongoose.Schema.Types.Mixed
    },
    discount_type: {
      type: String,
      enum: ['Fixed', 'Percentage'],
      default: 'Fixed'
    },
    discount_value: {
      type: Number,
      default: 0
    },
    amount: {
      type: Number,
      required: true
    }
  }],
  status: {
    type: String,
    enum: ['new', 'pending', 'completed', 'cancelled', 'partially_paid', 'paid'],
    default: 'pending'
  },
  shippingTo: String,
  receiverName: String,
  receiverPhone: String,
  paymentMode: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PaymentMode',
    required: false
  },
  taxableAmount: {
    type: Number,
    required: true
  },
  totalDiscount: {
    type: Number,
    default: 0
  },
  totalTax: {
    type: Number,
    default: 0
  },
  roundOff: {
    type: Boolean,
    default: false
  },
  totalAmount: {
    type: Number,
    required: true
  },
  paidAmount: {
    type: Number,
    default: 0
  },
  balanceAmount: {
    type: Number,
    default: 0
  },
  amortization: {
    type: Number,
    default: 0
  },
  freight: {
    type: Number,
    default: 0
  },
  bank: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'BankDetail',
  },
  termsOfDelivery: String,
  termsAndCondition: String,
  termsOfPayment: String,
  dispatchedThrough: String,
  destination: String,
  remainingQtys: {
    type: Map,
    of: Number,
    default: {}
  },
  totalReceivedQty: {
    type: Number,
    default: 0
  },
  grnHistory: [{
    grnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Grn'
    },
    grnNumber: String,
    date: Date,
    items: [{
      id: String,
      name: String,
      qty: Number,
    }],
    totalQty: Number
  }],

  sign_type: {
    type: String,
    enum: ['none', 'digitalSignature', 'eSignature'],
    default: 'none'
  },
  signatureId: {
    type: String,
    default: null
  },
  signatureImage: {
    type: String,
    default: null
  },
  signatureName: {
    type: String,
    default: null
  },
  checkNumber: {
    type: String,
    default: null
  },
  statusFlag: {
    type: String,
    enum: ['new', 'pending', 'completed', 'cancelled'],
    default: 'pending'
  },
  isDeleted: {
    type: Boolean,
    default: false
  },
  currencyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Currency'
  },
  taxBreakdown: {
    type: mongoose.Schema.Types.Mixed
  },
  purchaseValue: {
    type: Number,
    default: 0
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  createdById: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  updatedById: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  billFrom: {
    ref: 'User',
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  billTo: {
    ref: 'Supplier',
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
}, {
  timestamps: true
});

// Pre-save hook to generate purchase ID
// purchaseSchema.pre('save', async function (next) {
//   if (!this.purchaseId) {
//     try {
//       const count = await this.constructor.countDocuments();
//       this.purchaseId = `PUR-${String(count + 1).padStart(6, '0')}`;
//       next();
//     } catch (err) {
//       next(err);
//     }
//   } else {
//     next();
//   }
// });

module.exports = mongoose.model('Purchase', purchaseSchema);