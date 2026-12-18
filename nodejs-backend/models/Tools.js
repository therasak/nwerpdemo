const mongoose = require('mongoose')

const toolSchema = new mongoose.Schema({
    toolId: {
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
    reason: String,
    qty: Number,
    pendingQty: Number,
    maxQty: Number,
    minQty: Number,
    image: String,
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    status: {
        type: String
    },
    issueHistory: [
        {
            issueDate: Date,
            issueDepartment: String,
            issueQty: Number,
        }
    ],
    purchaseHistory: [
        {
            purchaseDate: Date,
            WarrantyDate: Date,
            placed: String,
            purchaseQty: Number,
        }
    ]
},
    {
        timestamps: true
    })

module.exports = mongoose.model('Tools', toolSchema);
