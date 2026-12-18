const mongoose = require("mongoose");

const sparePurchaseSchema = new mongoose.Schema(
    {
        orderNumber: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        orderDate: {
            type: Date,
            default: Date.now,
        },
        spareRequest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'SpareRequest'
        },
        orderType: {
            type: String,
            enum: ["Request", "New"]
        },
        status: {
            type: String,
            enum: ["Pending", "Confirmed", "Received", "Cancelled"],
            default: "Pending",
        },
        deliveryDate: {
            type: Date,
        },
        currencyId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Currency",
        },
        billFrom: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        billTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Supplier",
            required: true,
        },
        shippingTo: {
            type: String,
            trim: true,
        },
        receiverName: {
            type: String,
            trim: true,
        },
        receiverPhone: {
            type: String,
            trim: true,
        },
        spares: [
            {
                spareId: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Spare",
                    required: true,
                },
                spareName: {
                    type: String,
                    trim: true,
                },
                spareCode: {
                    type: String,
                    trim: true,
                },
                price: {
                    type: Number,
                    required: true,
                    min: 0,
                },
                unit: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Unit",
                    default: null,
                },
                description: {
                    type: String,
                    trim: true,
                },
                qty: {
                    type: Number,
                    required: true,
                    min: 1,
                },
                amount: {
                    type: Number,
                    required: true,
                    min: 0,
                },
                tax: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Tax",
                    default: null,
                },
                taxValue: {
                    type: Number,
                    default: 0,
                    min: 0,
                },
                receivedQty: {type: Number, default: 0, min: 0},
            },
        ],
        totalAmount: {
            type: Number,
            required: true,
            min: 0,
        },

        amortization: {
            type: Number,
            default: 0,
            min: 0,
        },
        grnStatus: {
            type: String,
            enum: ["pending", "partially_received", "completed"],
            default: "pending",
        },
        freight: {
            type: Number,
            default: 0,
            min: 0,
        },

        bank: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "BankDetail",
            default: null,
        },

        isDeleted: {
            type: Boolean,
            default: false,
        },

        createdUser: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("SparePurchase", sparePurchaseSchema);