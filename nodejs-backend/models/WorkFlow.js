const mongoose = require('mongoose');

const workFlowSchema = new mongoose.Schema({
    final_good: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    product_code: {
        type: String,
        required: true
    },
    process_steps: [{
        operation_no: {
            type: Number,
            required: true
        },
        step: {
            type: String
        },
        operation_img: {
            type: String,
            required: false
        },
        operationType: {
            type: Number,
            required: true
        }
    }],
    createdById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    updatedById: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    }
},
    {
        timestamps: true
    }
);

module.exports = mongoose.model('WorkFlow', workFlowSchema);