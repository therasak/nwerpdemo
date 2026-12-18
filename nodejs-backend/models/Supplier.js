const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    supplier_name: {
        type: String,
        required: true,
        trim: true,
    },
    supplier_email: {
        type: String,
        required: true,
        trim: true,
        unique: true
    },
    supplier_phone: {
        type: String,
        required: true,
    },
    supplier_address: {
        type: String,
        trim: true,
    },
    supplier_gst: {
        type: String,
        trim: true,
    },
    fc_id: {
        type: String,
        trim: true,
    },
    category: String,
    commodity: String,
    contact_person: String,
    balance: {
        type: Number,
        default: 0
    },
    balance_type: {
        type: String,
        enum: ['credit', 'debit']
    },
    currencyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Currency"
    },
    status: {
        type: Boolean,
        default: true
    },
    profileImage: {
        type: String,
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    voucherBalance: {
        type: Number,
        default: 0,
        min: 0
    },
    voucherHistory: [{
        amount: {type: Number, required: true},
        type: {type: String, enum: ['credit', 'debit', 'used'], required: true},
        description: {type: String, trim: true},
        grnId: {type: mongoose.Schema.Types.ObjectId, ref: 'Grn'},
        paymentId: {type: mongoose.Schema.Types.ObjectId, ref: 'SupplierPayment'},
        date: {type: Date, default: Date.now}
    }],
}, { timestamps: true });

module.exports = mongoose.model('Supplier', supplierSchema);