const mongoose = require('mongoose');

// Queryable audit trail of every Whitebooks E-Way Bill API call (request +
// response), so a disputed bill or a support ticket can be reconstructed
// after the fact. Credentials are never logged here -- only the
// business-relevant request/response bodies.
const ewayBillApiLogSchema = new mongoose.Schema(
  {
    operation: {
      type: String,
      required: true // authenticate | generate | cancel | extend | updateVehicle | getDetails
    },
    env: {
      type: String,
      enum: ['sandbox', 'production'],
      required: true
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null
    },
    ewayBillId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EwayBill',
      default: null
    },
    requestUrl: {
      type: String,
      default: ''
    },
    requestPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    responseStatus: {
      type: Number,
      default: null
    },
    responseBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    success: {
      type: Boolean,
      default: false
    },
    durationMs: {
      type: Number,
      default: null
    }
  },
  { timestamps: true }
);

ewayBillApiLogSchema.index({ invoiceId: 1, createdAt: -1 });

module.exports = mongoose.model('EwayBillApiLog', ewayBillApiLogSchema);
