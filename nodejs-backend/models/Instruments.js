const mongoose = require("mongoose");

const InstrumentSchema = new mongoose.Schema(
    {
        instrumentId: {
            type: String,
        },
        name: {
            type: String
        },
        toolType: String,
        spec: String,
        purchaseDate: {
            type: Date
        },
        warrantyDate: Date,
        placed: String,
        documentAttach: {
            type: String
        },
        image: String,
        reason: String,
        qty: Number,
        pendingQty: Number,
        maxQty: Number,
        minQty: Number,
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
        status: String,
        issueHistory: [
            {
                issueDate: Date,
                issueDepartment: String,
                issueQty: Number,
            }
        ],
        purchaseHistory: [
            {
                purchaseDate: String,
                warrantyDate: String,
                placed: String,
                purchaseQty: Number,
            }
        ],
        
        instrumentNumber: String,
        instrumentRange: String,
        make: String,
        slNoInstrument: String,
        leastCount: String,
        frequency: String,
        errorAcceptance: String,
        refStandard: String,
        calibratedDate: {
            type: Date,
            default: new Date()
        },
        calibratedDueDate: {
            type: Date,
            default: new Date()
        },
    }, { timestamps: true }
);

// InstrumentSchema.virtual("instrumentImageUrl").get(function () {
//     if (this.instrumentImage) {
//         return `${process.env.BASE_URL}/uploads/${this.instrumentImage}`;
//     }
//     return "";
// });

module.exports = mongoose.model("Instrument", InstrumentSchema);
