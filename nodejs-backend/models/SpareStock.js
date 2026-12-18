const mongoose = require('mongoose');

const spareStockSchema = new mongoose.Schema(
  {
    spare: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Spare',
      required: true,
      unique: true,
      index: true,
    },

    quantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },

    unit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('SpareStock', spareStockSchema);