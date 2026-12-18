const mongoose = require("mongoose");

const BOMSchema = new mongoose.Schema({
    bom_id: {
        type: Number,
        unique: true
    },

    final_good: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true
    },
    status: {
        type: Number,
        default: 0
    },
    raw_materials: [
        {
            material_id: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Product",
                required: true
            },
            quantity: {
                type: Number,
                required: true,
                default: 1
            },

        }
    ],
    updatedDates: [
        {
            rev_no: Number,
            rev_date:Date,

            reason_for_revision: String,

            createdBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            },
            createdDate: Date,

            reviewedBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            },
            reviewedDate: Date,

            approvedBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            },
            approvedDate: Date
        }
    ],
    isApproved: {
        type: Boolean,
        default: false
    },
    isReviewed: {
        type: Boolean,
        default: false
    },
    isCreated: {
        type: Boolean,
        default: false
    },
    approveReason: {
        type: String,
        default: ""
    },
    approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    approvedDate: {
        type: Date
    },
    approve_no: {
        type: Number,
        default: 0
    },
    createdById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    updatedById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    document_no: {
        type: String,
        default: new Date()
    },
    revision_no: {
        type: String,
        default: ""
    },
    rohs_reach_compliance: {
        type: Boolean,
        default: false
    },
    document_date: {
        type: Date,
        default: new Date()
    }

},
    {
        timestamps: true,
        toJSON: {virtuals: true},
        toObject: {virtuals: true}
    }
);

module.exports = mongoose.model("BOM", BOMSchema);
