// models/SpareIssueTransaction.js
const mongoose = require('mongoose');

const issueTransactionItemSchema = new mongoose.Schema(
    {
        spare: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Spare',
            required: true,
        },
        issuedQty: {
            type: Number,
            required: true,
            min: 0,
        },
    },
    {_id: false}
);

const spareIssueTransactionSchema = new mongoose.Schema(
    {
        spareRequest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'SpareRequest',
            required: true,
        },

        items: {
            type: [issueTransactionItemSchema],
            required: true,
        },

        issuedById: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },

        remarks: {
            type: String,
            default: '',
        },
    },
    {timestamps: true}
);

module.exports = mongoose.model(
    'SpareIssueTransaction',
    spareIssueTransactionSchema
);