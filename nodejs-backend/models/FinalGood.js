const mongoose = require('mongoose');

const inventoryHistorySchema = new mongoose.Schema({
  unitId: {
    type: String,
    required: false,
  },
  quantity: {
    type: Number,
    required: true
  },
  notes: {
    type: String
  },
  type: {
    type: String,
    enum: ['stock_in', 'stock_out', 'adjustment'],
    required: true
  },
  adjustment: {
    type: Number,
    required: true
  },
  referenceId: {
    type: mongoose.Schema.Types.ObjectId
  },
  referenceType: {
    type: String,
    enum: [
      'purchase',
      'invoice',
      'return',
      'adjustment',
      'invoice_update',
      'invoice_update_reverse'
    ]
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

const finalGoodSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  quantity: {
    type: Number,
    default: 0,
    required: true
  },
  wip: {
    type: Number,
    default: 0
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isDeleted: {
    type: Boolean,
    default: false
  },
  stock_history: [inventoryHistorySchema],
  notes: String
}, {
  timestamps: true
});

module.exports = mongoose.model('FinalGood', finalGoodSchema);