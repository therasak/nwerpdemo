const mongoose = require('mongoose');

const pgrnSchema = new mongoose.Schema({
    pgrnNumber: {
        type: String,
        required: true
    },
    pgrnDate: Date,
    product: [{
        woDate: {
            type: Date
        },
        productId: {
            type: mongoose.Schema.Types.ObjectId,
        },
        productName: {
            type: String,
            required: true
        },
        shopOrderNo: {
            type: String,
            required: true
        },
        returnQty: {
            type: Number,
            required: true
        },
        uom: {
            type: String
        },
        packingCondition: {
            type: String
        },
        remark: String,

    }],
    status: {
        type: String,
        enum: ["pending", "completed"]
    },

    createdById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    updatedById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    reviewdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    reviewdDate: {type: Date},
    approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    approvedDate: {type: Date},

    isReviewd: {type: Boolean, default: false},
    isApproved: {type: Boolean, default: false}

},
    {
        timestamps: true
    })

module.exports = mongoose.model('PGRN', pgrnSchema);