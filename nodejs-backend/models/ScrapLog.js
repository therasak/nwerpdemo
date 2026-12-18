const mongoose = require('mongoose');

const scrapLogSchema = new mongoose.Schema({
    einId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'EIN',
        required: true
    },
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 0
    },
    // scrappedBy: {
    //     type: mongoose.Schema.Types.ObjectId,
    //     ref: 'User'
    // },
    scrappedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Index for faster queries
scrapLogSchema.index({ scrappedAt: -1 });
scrapLogSchema.index({ einId: 1, scrappedAt: -1 });
scrapLogSchema.index({ productId: 1, scrappedAt: -1 });

module.exports = mongoose.model('ScrapLog', scrapLogSchema);