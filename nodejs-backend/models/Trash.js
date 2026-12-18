const mongoose = require('mongoose');

const trashSchema = new mongoose.Schema({
    mrin: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MRIN'
    },
    invoice: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invoice'
    },
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product'
    },
    ein: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'EIN'
    },
    delivery_challan: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'DeliveryChallan'
    },
    qty: {
        type: Number,
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
})


module.exports = mongoose.model('Trash', trashSchema);