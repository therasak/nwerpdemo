const mongoose = require("mongoose");

const assetSchema = new mongoose.Schema(
    {
        // serialNo: {
        //     type: String,
        //     trim: true,
        // },

        category: {
            type: String,
            required: true,
            trim: true,
        },

        name: {
            type: String,
            required: true,
            trim: true,
        },

        date: {
            type: Date,
            required: true,
        },

        description: {
            type: String,
            default: "",
            trim: true,
        },

        quantity: {
            type: Number,
            required: true,
            min: 0,
        },

        uom: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Unit',
            required: true
        },

        unitPrice: {
            type: Number,
            required: true,
            min: 0,
        },

        purchaseValue: {
            type: Number,
            required: true,
            min: 0,
        },

        supplierName: {
            type: String,
            trim: true,
        },

        gst: {
            type: Number,
            default: 0
        },
        gstAmount: {
            type: Number,
            default: 0
        },

        total: {
            type: Number,
            required: true,
            min: 0,
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("Asset", assetSchema);