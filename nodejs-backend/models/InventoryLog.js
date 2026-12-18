const mongoose = require('mongoose');

const inventoryLogSchema = new mongoose.Schema({
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Inventory',
        required: true
    },
    grnId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Grn',
        required: true
    },
    breakdownId: {
        type: String,
        required: false
    },
    openingQty: {
        type: Number,
        required: true
    },
    availableQty: {
        type: Number,
        required: true
    },
    note: {
        type: String,
        default: ''
    },
    traceability: {
        type: String,
        default: ''
    },
    referenceNo: {
        type: String,
    },
    quantityLogs: [{
        previousQty: {
            type: Number,
            required: true
        },
        newQty: {
            type: Number,
            required: true
        },
        changedQty: {
            type: Number,
            required: true
        },
        mrinId: {
            type: String,
        },
        einId: {
            type: String,
        },
        note: {
            type: String,
            default: ''
        },
        timestamp: {
            type: Date,
            default: Date.now
        }
    }],
    initialQty: {
        type: Number,
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
})
module.exports =
    mongoose.models.InventoryLog ||
    mongoose.model('InventoryLog', inventoryLogSchema);

