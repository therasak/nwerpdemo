const mongoose = require("mongoose");

const einItemSchema = new mongoose.Schema({
    woDate: {
        type: Date,
        required: true
    },
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true
    },
    partDescription: {
        type: String
    },
    partNumber: {
        type: String
    },
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true
    },
    customerName: {
        type: String
    },
    mrinId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MRIN",
        required: true
    },
    shopOrderNo: {
        type: String
    },
    uom: {
        type: String
    },
    requiredQty: {
        type: Number,
        required: true
    },
    issueQty: {
        type: Number,
        default: 0
    },
    price: {
        type: Number,
        required: true
    },
    totalValue: {
        type: Number,
        required: true
    },
    grnNo: {
        type: String
    },
    issueDate: {
        type: Date
    },
    remarks: {
        type: String
    },
    operatorCode: {
        type: String
    },
    grnDetails: [
        {
            grnId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Grn'
            },
            grnNumber: {
                type: String
            }
        }
    ],
    status: {
        type: String,
        enum: ['pending', 'completed'],
        default: 'pending'
    },
    isScrapped: {
        type: Boolean,
        default: false
    },
    scrappedAt: {
        type: Date
    },
    scrappedBy: {
        type: String
    }

});

const einSchema = new mongoose.Schema({
    einNumber: {
        type: String,
        required: true,
    },
    einDate: {
        type: Date,
        default: Date.now
    },

    items: [einItemSchema],

    // status: {
    //     type: String,
    //     enum: ['pending', 'completed'],
    //     default: 'pending'
    // },

    createdById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    updatedById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    
    isDeleted: {
        type: Boolean,
        default: false
    }

}, { timestamps: true });

module.exports = mongoose.model("EIN", einSchema);