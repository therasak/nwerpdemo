const mongoose = require('mongoose');

const grnSchema = new mongoose.Schema({
  purchaseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Purchase',
    required: true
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

    },
    unit: {
      type: String,
      required: false
    },
    qty: {
      type: Number,
      required: false
    },
    qtyReceived: {
      type: Number,
      required: false
    },
    rate: {
      type: Number,
      required: false
    },
    amount: {
      type: Number,
      required: false
    },
    taxPercent: {
      type: Number
    }

  }],
  breakdown: [{
    productId: {
      type: String,
      required: true
    },
    note: {
      type: String,
      default: ''
    },
    quantity: {
      type: Number,
      required: true,
      min: 0
    },
    traceability: {
      type: String,
      default: ''
    }
  }],
  status: {
    type: String,
    enum: ['new', 'pending', 'completed', 'cancelled', 'partially_paid', 'paid'],
    default: 'pending'
  },
  grnNumber: {
    type: String,
    unique: true,
  },
  grnDate: {
    type: Date,
    default: Date.now,
  },
  totalAmount: {
    type: Number,
    default: 0
  },
  vat: {
    type: Number,
    default: 0
  },
  packingForwardingCharge: {
    type: Number,
    default: 0
  },
  taxAmount: {
    type: Number,
    default: 0
  },
  roundOffType: {
    type: String,
    enum: ['plus', 'minus'],
    default: 'plus'
  },
  roundOffValue: {
    type: Number,
    default: 0
  },
  statusFlag: {
    type: String,
    enum: ['new', 'pending', 'completed', 'cancelled'],
    default: 'pending'
  },
  paymentStatus: {
    type: String,
    enum: ['unpaid', 'partially_paid', 'paid'],
    default: 'unpaid'
  },
  billOfEntry: String,
  invoiceNumber: String,
  invoiceDate: {
    type: Date,
    default: Date.now,
  },
  grnRemarks: String,
  isDeleted: {
    type: Boolean,
    default: false
  },
  grnApproval: {
    type: Boolean,
    default: false
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  createdById: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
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
  paymentMode: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PaymentMode',
    required: false
  },
  paidAmount: {
    type: Number,
    default: 0
  },
  balanceAmount: {
    type: Number,
    default: 0
  },
  bank: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'BankDetail'
  },
  currencyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Currency'
  },
  referenceNo: {
    type: String,
    default: ''
  },
  termsOfPayment: String,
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
  }
}, {
  timestamps: true
});

// Pre-save hook to generate purchase ID
grnSchema.pre('save', async function (next) {
  if (!this.purchaseId) {
    try {
      const count = await this.constructor.countDocuments();
      this.purchaseId = `PUR-${String(count + 1).padStart(6, '0')}`;
      next();
    } catch (err) {
      next(err);
    }
  } else {
    next();
  }
});

module.exports = mongoose.model('Grn', grnSchema);