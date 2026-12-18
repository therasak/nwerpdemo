const mongoose = require('mongoose');

const purchaseOrderSchema = new mongoose.Schema({
  purchaseOrderId: {
    type: String,
    unique: true
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  purchaseOrderDate: {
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
      required: true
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
    enum: ['draft', 'issued', 'completed', 'cancelled', 'new'],
    default: 'new'
  },
  shippingTo: String,
  receiverName: String,
  receiverPhone: String,
  paymentMode: {
    type: String,
    enum: ['CASH', 'CREDIT', 'CHECK', 'BANK_TRANSFER', 'OTHER'],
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
  vat: {
    type: Number,
    default: 0
  },
  roundOff: {
    type: Boolean,
    default: false
  },
  TotalAmount: {
    type: Number,
    required: true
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
  sign_type: {
    type: String,
    enum: ['digitalSignature', 'eSignature', 'none'],
    default: 'none'
  },
  signatureId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Signature',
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
  isDeleted: {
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
  convert_type: {
    type: String,
    enum: ['purchase', 'estimate', 'invoice'],
    default: 'purchase'
  }
}, {
  timestamps: true
});

// Pre-save hook to generate purchase order ID
// purchaseOrderSchema.pre('save', async function (next) {
//   if (!this.purchaseOrderId) {
//     try {
//       const count = await this.constructor.countDocuments();
//       this.purchaseOrderId = `PO-${String(count + 1).padStart(6, '0')}`;
//       next();
//     } catch (err) {
//       next(err);
//     }
//   } else {
//     next();
//   }
// });

// Add validation based on sign_type
// purchaseOrderSchema.pre('validate', function (next) {
//   if (this.sign_type === 'manualSignature' && !this.signatureImage) {
//     this.invalidate('signatureImage', 'Signature image is required for manual signature');
//   }
//   if (this.sign_type === 'digitalSignature' && !this.signatureId) {
//     this.invalidate('signatureId', 'Signature ID is required for digital signature');
//   }

//   // Clear unused signature fields
//   if (this.sign_type === 'none') {
//     this.signatureId = undefined;
//     this.signatureImage = undefined;
//     this.signatureName = undefined;
//   } else if (this.sign_type === 'manualSignature') {
//     this.signatureId = undefined;
//   } else if (this.sign_type === 'digitalSignature') {
//     this.signatureImage = undefined;
//     this.signatureName = undefined;
//   }

//   next();
// });

// Normalize the signature
purchaseOrderSchema.pre('validate', function (next) {

  // Normalize empty / missing sign_type
  if (!this.sign_type || this.sign_type === '') {
    this.sign_type = 'none';
  }

  // Conditional validation (ONLY when explicitly chosen)
  if (this.sign_type === 'manualSignature') {
    if (!this.signatureImage) {
      this.invalidate(
        'signatureImage',
        'Signature image is required for manual signature'
      );
    }
  }

  if (this.sign_type === 'digitalSignature') {
    if (!this.signatureId) {
      this.invalidate(
        'signatureId',
        'Signature ID is required for digital signature'
      );
    }
  }

  // Clear unused fields
  if (this.sign_type === 'none') {
    this.signatureId = null;
    this.signatureImage = null;
    this.signatureName = null;
  }

  if (this.sign_type === 'manualSignature') {
    this.signatureId = null;
  }

  if (this.sign_type === 'digitalSignature') {
    this.signatureImage = null;
    this.signatureName = null;
  }

  next();
});

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);