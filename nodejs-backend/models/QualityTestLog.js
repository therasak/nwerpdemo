const mongoose = require("mongoose");

const qualityTestLogSchema = new mongoose.Schema(
  {
    purchaseId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Purchase",
        required: true,
        index: true,
    },
    itemId: {
        type: String, // purchase.items[].id
        required: true,
        index: true,
    },
    testDate: {
        type: Date,
        required: true,
    },
    qty: {
        type: Number,
        required: true,
    },
    pass: {
        type: Number,
        required: true,
        default: 0,
    },
    fail: {
        type: Number,
        required: true,
        default: 0,
    },
    pending: {
        type: Number,
        required: true,
        default: 0,
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("QualityTestLog", qualityTestLogSchema);
