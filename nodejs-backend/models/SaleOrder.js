const mongoose = require('mongoose');

const saleOrderItemSchema = new mongoose.Schema({
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    name: String,
    code: String,
    hsn_number: String,
    unit: String,
    qty: Number,
    rate: Number,
    discount: Number,
    discount_type: String,
    discount_value: Number,
    tax: Number,

    tax_group_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TaxGroup'
    },
    taxBreakdown: {
        type: mongoose.Schema.Types.Mixed
    },
    amount: Number,
    remainingQty: {
        type: Number,
    }
});

const saleOrderSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    billFrom: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    billTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
        required: true
    },
    saleOrderNumber: {
        type: String,
        required: true
    },
    saleOrderDate: Date,
    poNumber: String,
    poDate: Date,
    indentNumber: String,
    department: String,
    yourRef: String,
    ourRef: String,
    validity: Date,

    shippingTo: String,
    receiverName: String,
    receiverPhone: String,

    status: {
        type: String,
        default: 'draft'
    },

    items: [saleOrderItemSchema],

    remark: String,
    termsAndCondition: String,
    paymentTerms: String,
    incoterms: String,
    placeOfDelivery: String,

    sign_type: String,
    signatureName: String,

    subTotal: Number,
    totalTax: Number,
    totalDiscount: Number,
    grandTotal: Number,
    taxableAmount: Number,
    vat: Number,
    amortization: {
        type: Number,
        default: 0
    },
    freight: {
        type: Number,
        default: 0
    },
    purchaseValue: {
        type: Number,
        default: 0
    },
    currencyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Currency'
    },
    taxBreakdown: {
        type: mongoose.Schema.Types.Mixed
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    isEligibleMRIN: {
        type: Boolean,
        default: false
    },
    mrinCompleted: {
        type: Boolean,
        default: false
    },
    createdById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    updatedById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },

}, { timestamps: true });

module.exports = mongoose.model('SaleOrder', saleOrderSchema);
