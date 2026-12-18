const mongoose = require('mongoose');

// Dimensional Measurement Schema
const dimensionalSampleSchema = new mongoose.Schema({
  productId: {
    type: String,
    required: true
  },
  sampleNumber: {
    type: Number,
    required: true
  },
  cavity: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['pass', 'fail'],
    default: 'fail'
  },
  measuredValues: {
    type: [String],
    default: []
  },

}, {
  timestamps: true
});

// Visual Inspection Schema
const visualInspectionSchema = new mongoose.Schema({
  productId: {
    type: String,
    required: true
  },
  parameterId: {
    type: String,
    required: true
  },
  observation: {
    type: String,
    enum: ['ok', 'no'],
    default: 'ok'
  },
  status: {
    type: String,
    enum: ['pass', 'fail'],
    default: 'fail'
  },
  remark: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

// Main IIR Schema
const iirSchema = new mongoose.Schema({
  purchaseId: {
    type: String,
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
  referenceNo: {
    type: String,
    default: ""
  },
  iirNumber: {
    type: String,
    unique: true,
  },
  iirDate: {
    type: Date,
    default: Date.now,
  },
  grnId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Grn',
    required: true
  },
  itemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  testReportReceived: {
    type: String,
    enum: ['yes', 'no', null],
    default: null
  },
  isRohsApplication: {
    type: String,
    enum: ['yes', 'no', null],
    default: null
  },
  variableSample: {
    type: Number,
    default: 0
  },
  attributeSample: {
    type: Number,
    default: 0
  },
  subAssembliesChecked: {
    type: String,
    enum: ['yes', 'no', null],
    default: null
  },
  subAssembliesAvlb: {
    type: Number,
    default: 0
  },
  lotStatus: {
    type: String,
    enum: ['accepted', 'rejected', 'deviation', null],
    default: null
  },
  acceptedQty: {
    type: Number,
    default: 0
  },
  rejectedQty: {
    type: Number,
    default: 0
  },
  iirRemarks: String,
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
    ref: 'User',
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  billTo: {
    ref: 'User',
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },

  visualInspections: [visualInspectionSchema],
  dimensionalSamples: [dimensionalSampleSchema],
  instruments: [
    {
      instrumentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Instrument',
      },
      instrumentName: {
        type: String,
      },
    }
  ],
  instNo: {
    type: String,
  },
  note: {
    type: String,
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved'],
    default: 'pending'
  },
  approvedById: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedAt: {
    type: Date
  },

}, {
  timestamps: true
});

// Pre-save hook to generate purchase ID
iirSchema.pre('save', async function (next) {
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

// Pre-save hook to generate IIR number
iirSchema.pre('save', async function (next) {
  if (!this.iirNumber) {
    try {
      const lastIIR = await this.constructor.findOne().sort({ iirNumber: -1 });
      this.iirNumber = lastIIR ? lastIIR.iirNumber + 1 : 1;
      next();
    } catch (err) {
      next(err);
    }
  } else {
    next();
  }
});

module.exports = mongoose.model('IIR', iirSchema);