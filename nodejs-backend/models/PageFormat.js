const mongoose = require("mongoose");

const pageFormatSchema = new mongoose.Schema({
    moduleName: {
        type: String,
        required: true
    },

    formatNo: {
        type: String,
        required: true
    },

    formatDate: {
        type: Date,
        default: new Date()
    },

    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

module.exports = mongoose.model('PageFormat', pageFormatSchema);