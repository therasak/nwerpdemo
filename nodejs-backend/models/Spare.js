const mongoose = require('mongoose')


const spareSchema = new mongoose.Schema({
    spareName: {type: String, required: true},
    spareCode: {type: String, required: true},
    category: {type: String},
    spareImage: {type: String, required: false},
    price: {type: Number, required: true},
    color: {type: String, required: false},
    unit: {type: mongoose.Schema.Types.ObjectId, ref: 'Unit', required: false, default: null},
    description: {type: String, required: false},
    minimumQty: {type: Number, required: false, default: 0},
    leadTime: {type: Number, required: false, default: 0},
}, {timestamps: true})

module.exports = mongoose.model('Spare', spareSchema);
