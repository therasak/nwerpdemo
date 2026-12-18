const mongoose = require('mongoose')

const machinesSchema = new mongoose.Schema({
    machineId: {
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
    ],

    machineNumber: String,
    installationDate: {
        type: Date,
        default: new Date()
    },
    make: String,
    modelNumber: String,
    powerSource: String,
    capacity: String,
    leastCount: String,
    criticalParts: String,
    kw: String,
    hp: String,

},{
    timestamps: true
})

module.exports = mongoose.model('Machines', machinesSchema);
