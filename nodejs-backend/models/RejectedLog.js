const mongoose = require('mongoose');

const rejectedLogSchema = new mongoose.Schema({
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
    rejectedQty: {
        type: Number,
        required: true
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
})

module.exports = mongoose.model('rejectedLog', rejectedLogSchema);
