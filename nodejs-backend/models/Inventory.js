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
      'grn',
      'debit_note',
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

const inventorySchema = new mongoose.Schema({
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
  lastGrn: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Grn'
  },
  lastGrnHistory: [
    {
      grnId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Grn"
      },
      changedAt: {
        type: Date,
        default: Date.now
      },
      changedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    }
  ],
  lastMRIN: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MRIN'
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
  inventory_history: [inventoryHistorySchema],
  notes: String
}, {
  timestamps: true
});

// Stock is kept per product, shared by all users: one active record per product.
// Clean up existing duplicates first with scripts/dedupeInventory.js
inventorySchema.index(
  {productId: 1},
  {unique: true, partialFilterExpression: {isDeleted: false}}
);

module.exports = mongoose.model('Inventory', inventorySchema);