const mongoose = require('mongoose');

const MRINSchema = new mongoose.Schema({
    mrinNumber: {
        type: String,
        required: true,
    },
    saleOrderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'SaleOrder'
    },
    finalGood: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product'
    },
    shopOrderQty: {
        type: Number
    },
    bomId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'BOM'
    },
    rawMaterials: [
        {
            productId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Product'
            },
            grnNumbers: String,
            // Fix: Move grnDetails to the correct level
            grnId: [{
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Grn'
            }],
            grnDetails: [
                {
                    grnId: {
                        type: mongoose.Schema.Types.ObjectId,
                        ref: 'Grn'
                    },
                    issuedQty: {
                        type: Number
                    },
                    // traceability: {
                    //     type: String,
                    //     default: ''
                    // },
                    breakdownId: {
                        type: mongoose.Schema.Types.ObjectId,
                    }
                }
            ],
            traceability: String,
            excessQty: Number,
            issuedQty: Number,
            issuedDate: {
                type: Date,
                default: Date.now
            },
            requiredQty: Number,
            wip: Number
        }
    ],
    isEdit: {
        type: Boolean,
        default: true
    },
    isApproved: {
        type: Boolean,
        default: false
    },
    isReceived: {type: Boolean, default: false},
    fromInsufficient: {
        type: Boolean,
        default: false
    },
    // Marks that this MRIN went through the TDO-approval flow (see
    // approveMRIN) — kept separate from isApproved so approved MRINs can
    // stay listed/traceable on the TDO approval screen instead of
    // disappearing once isApproved flips to true.
    isTdo: {
        type: Boolean,
        default: false
    },
    isElligibleRouteCard: {
        type: Boolean,
        default: false
    },
    isEligibleStock: {
        type: Boolean,
        default: false
    },
    pendingMRIN: {
        type: String,
        default: "pending"
    },
    productionFlow: {
        type: String,
        default: 'pending'
    },
    testingFlow: {
        type: String,
        default: 'draft'
    },
    isSold: {
        type: Boolean,
        default: false
    },
    soldQty: {
        type: Number,
        default: 0
    },
    updatedUsers: {
        raisedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },
        raisedDate: {
            type: Date,
            default: null
        },

        issuedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },
        issuedDate: {
            type: Date,
            default: null
        },

        tdoBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },
        tdoDate: {
            type: Date,
            default: null
        },

        approvedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },
        approvedDate: {
            type: Date,
            default: null
        },

        receivedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },
        receivedDate: {
            type: Date,
            default: null
        }
    }

}, {
    timestamps: true
});

module.exports = mongoose.model('MRIN', MRINSchema);