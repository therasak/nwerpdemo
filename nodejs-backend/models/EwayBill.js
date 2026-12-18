const mongoose = require('mongoose');

const ewayBillSchema = new mongoose.Schema(
  {
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true
    },
    invoiceNumber: {
      type: String,
      required: true
    },

    ewayBillNumber: {
      type: String,
      required: true,
      unique: true
    },
    ewayBillDate: {
      type: Date,
      required: true
    },
    validUpto: {
      type: Date,
      required: true
    },

    status: {
      type: String,
      enum: ['ACT', 'CNL'],
      default: 'ACT'
    },
    alert: {
      type: String,
      default: ''
    },

    transportMode: {
      type: String,
      enum: ['Road', 'Rail', 'Air', 'Ship'],
      required: true
    },
    vehicleNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: ''
    },
    transporterId: {
      type: String,
      trim: true,
      uppercase: true,
      default: ''
    },
    transporterName: {
      type: String,
      trim: true,
      default: ''
    },
    transportDocumentNumber: {
      type: String,
      trim: true,
      default: ''
    },
    transportDocumentDate: {
      type: Date,
      default: null
    },

    approximateDistance: {
      type: Number,
      required: true
    },

    // Snapshot of the supplier/recipient details actually sent to NIC at
    // generation time -- not re-derived from CompanySettings/Customer later,
    // since those can change (or, on sandbox, don't even match what was
    // filed). This is what a printable copy must show to be accurate.
    fromParty: {
      gstin: String,
      tradeName: String,
      addressLine1: String,
      addressLine2: String,
      place: String,
      pincode: String,
      stateCode: String
    },
    toParty: {
      gstin: String,
      tradeName: String,
      addressLine1: String,
      addressLine2: String,
      place: String,
      pincode: String,
      stateCode: String
    },

    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    generatedAt: {
      type: Date,
      default: Date.now
    },

    cancelledAt: {
      type: Date,
      default: null
    },
    cancellationReason: {
      type: String,
      default: ''
    },

    extendedTimes: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Only one ACTIVE bill per invoice at a time -- but a cancelled bill must
// stay in history AND free up the invoice for a fresh one, so this is a
// partial index (scoped to status: 'ACT') rather than a plain unique
// constraint on invoiceId.
ewayBillSchema.index({ invoiceId: 1 }, { unique: true, partialFilterExpression: { status: 'ACT' } });

module.exports = mongoose.model('EwayBill', ewayBillSchema);
