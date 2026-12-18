const mongoose = require('mongoose');

const finalGoodLogSchema = new mongoose.Schema({

    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    mrin: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MRIN',
        required: true
    },
    routeCard: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'RouteCard',
        required: true
    },
    invoice: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invoice',
        // required: true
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
    
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
}
)

module.exports = mongoose.model('FinalGoodLog', finalGoodLogSchema);
