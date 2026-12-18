const mongoose = require('mongoose');

const spareRequestItemSchema = new mongoose.Schema(
    {
        spare: {type: mongoose.Schema.Types.ObjectId, ref: 'Spare', required: true},
        quantity: {type: Number, required: true, default: 1},
        issuedQty: {type: Number, required: true, default: 0},
    },
    {_id: false}
);

const spareRequestSchema = new mongoose.Schema(
    {
        req_number: {type: String, required: true, unique: true},
        request_date: {type: Date, required: true},
        department: {type: String, required: true},
        reason: {type: String, required: true},
        spares: {type: [spareRequestItemSchema], required: true},
        requestedById: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false},
        status: {
            type: String,
            enum: ['PENDING', 'APPROVED', 'REJECTED','ISSUED','PARTIALLY-ISSUED'],
            default: 'PENDING',
        },
    },
    {timestamps: true}
);

module.exports = mongoose.model('SpareRequest', spareRequestSchema);