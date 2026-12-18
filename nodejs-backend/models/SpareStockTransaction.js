const mongoose = require('mongoose');

const spareStockTransactionSchema = new mongoose.Schema(
  {
    spare: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Spare',
      required: true,
    },

    spareStock: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SpareStock',
      required: true,
    },

    transactionType: {
      type: String,
      enum: [
        'IN',
        'OUT',
        'ADJUSTMENT',
      ],
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0,
    },

    previousQuantity: {
      type: Number,
      required: true,
      min: 0,
    },

    newQuantity: {
      type: Number,
      required: true,
      min: 0,
    },

    referenceType: {
      type: String,
      enum: [
        'GRN',
        'SPARE_ISSUE',
        'ADJUSTMENT',
      ],
      required: true,
    },

    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    transactionDate: {
      type: Date,
      default: Date.now,
    },

    remarks: {
      type: String,
      default: '',
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  'SpareStockTransaction',
  spareStockTransactionSchema
);