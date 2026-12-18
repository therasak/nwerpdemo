const mongoose = require('mongoose');

const routeCardRowSchema = new mongoose.Schema({
    processId: {
        type: String,
        required: false
    },
    processName: {
        type: String,
        required: false
    },
    operationType: {
        type: Number,
        required: true
    },
    operation_no: {
        type: Number,
        required: true
    },
    productionQty: {
        type: Number,
        // default: 0
    },
    acceptedQty: {
        type: Number,
        // default: 0
    },
    rejectedQty: {
        type: Number,
        // default: 0
    },
    reworkQtyAccepted: {
        type: Number,
        // default: 0
    },
    reworkQtyRejected: {
        type: Number,
        // default: 0
    },
    totalOkQty: {
        type: Number,
        // default: 0
    },
    employeeName: {
        type: String,
        default: ""
    },
    employeeId: {
        type: String,
        default: ""
    },
    date: {
        type: String,
        default: ""
    },
    inspectorName: {
        type: String,
        default: ""
    },
    inspectorId: {
        type: String,
        default: ""
    },
    inspectorDate: {
        type: String,
        default: ""
    },
    reasonForRejection: {
        type: String,
        default: ""
    },
    remark: {
        type: String,
        default: ""
    }
}, {_id: false});

const routeCardSchema = new mongoose.Schema({
    routeCardNumber: {
        type: String,
        required: false
    },
    mrin: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MRIN',
        required: true
    },
    routeCardData: {
        rows: [routeCardRowSchema]
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    isEligibleStock: {
        type: Boolean,
        default: false
    },
    updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    testingFlow: {
        type: String,
        default: 'pending'
    },
    productionFlow: {
        type: String,
        default: 'pending'
    },
}, {
    timestamps: true
});

// Index for better query performance
// routeCardSchema.index({ mrin: 1 });
// routeCardSchema.index({ createdAt: -1 });

const RouteCard = mongoose.model('RouteCard', routeCardSchema);

module.exports = RouteCard;