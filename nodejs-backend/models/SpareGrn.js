const mongoose = require('mongoose');

const spareGrnSchema = new mongoose.Schema({
  purchaseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SparePurchase',
    required: true
  },
  purchaseOrderNumber: {
    type: String,
    required: false
  },

  grnNumber: {
    type: String,
    unique: true,
  },
  grnDate: {
    type: Date,
    default: Date.now,
  },
  billOfEntry: String,
  invoiceNumber: String,
  invoiceDate: {
    type: Date,
    default: Date.now,
  },
  spares: [{
    id: {                 // spareId as string, mirrors items[].id in Grn
      type: String,
      required: true
    },
    spareId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Spare'
    },
    spareName: {
      type: String,
      required: true
    },
    spareCode: String,
    unit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit'
    },
    qty: {                // invoice qty received on THIS grn
      type: Number,
      required: true
    },
    qtyReceived: Number,
    rate: Number,
    amount: Number,
    taxPercent: {
      type: Number,
      default: 0
    },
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
  totalAmount: {
    type: Number,
    default: 0
  },
  statusFlag: {
    type: String,
    enum: ['new', 'pending', 'completed', 'cancelled'],
    default: 'pending'
  },
  grnRemarks: String,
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
    required: true
  },
  billFrom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  billTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Supplier',
    required: true
  },
  currencyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Currency'
  },
  hasIIR: {               // keep only if spares also go through inspection; drop otherwise
    type: Boolean,
    default: false
  },
}, {
  timestamps: true
});



module.exports = mongoose.model('SpareGrn', spareGrnSchema);