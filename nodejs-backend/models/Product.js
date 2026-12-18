const mongoose = require('mongoose');
const {BOM_STATUS, BOM_STATUSES} = require('../utils/bomStatus');

const productSchema = new mongoose.Schema({
    item_type: {
        type: String,
        enum: ['Product', 'Service'],
        // required: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        unique: true
    },
    code: {
        type: String,
        required: true,
        unique: true
    },
    category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category',
        required: true
    },
    supplier: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Supplier',
        required: false,
    }],
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
        required: false
    },
    supplier_part_number: {
        type: String,
        required: false
    },
    color: {
        type: String,
        required: false
    },
    brand: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Brand',
        required: false,
        // default: null   
    },
    unit: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Unit',
        required: true
    },
    selling_price: {
        type: Number,
        // required: true,
        default: 0
    },
    purchase_price: {
        type: Number,
        // required: true,
        default: 0
    },
    discount_type: {
        type: String,
        required: true
    },
    discount_value: {
        type: Number,
        required: true
    },
    tax: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TaxGroup',
        // required: true
    },
    barcode: {
        type: String,
        required: true,
        unique: true
    },
    alert_quantity: {
        type: Number,
        required: true
    },
    description: {
        type: String,
        required: true
    },
    product_image: {
        type: String,
        // required: true
    },
    gallery_images: [
        {type: String}
    ],
    enable_inventory: {
        type: Boolean,
        default: false
    },
    stock: {
        type: Number,
        default: 0
    },
    status: {
        type: Boolean,
        default: true
    },
    hsn_number: {
        type: String,
        required: true
    },
    model: {
        type: String,
        required: false
    },
    bomApproved: {
        type: Boolean,
        default: false,
        required: false
    },
    bomReviewd: {
        type: Boolean,
        default: false,
        required: false
    },
    bomCreated: {
        type: Boolean,
        default: false,
        required: false
    },
    // Source of truth for the BOM workflow; the three booleans above are kept in sync from it
    bomStatus: {
        type: String,
        enum: BOM_STATUSES,
        default: BOM_STATUS.NOT_CREATED
    },
    manufacturing_code: {
        type: String,
        required: false
    },
    minimumQty: {
        type: Number,
        default: 0
    },
    maximumQty: {
        type: Number,
        default: 0
    },
    dimentional_data: [
        {
            inspection_parameter: {
                type: String
            },
            specific_value: {
                type: String
            },
            value_type: {
                type: String,
                enum: ["+", "-", "+-", "nominal"],
                default: "+-"
            },
            tolerence_level: {
                type: String
            },
            unit: {
                type: String
            }

        }
    ],
    visual_inspection_paramters: [
        {
            parameter_check: {
                type: String
            },
            specification: {
                type: String
            },
            observation: {
                type: String
            },
            measurement_technique: {
                type: String
            },
            remark: {
                type: String
            }
        }
    ],
    inventoryLogs: [{
        date: {
            type: Date,
            default: Date.now
        },
        referenceNo: {
            type: String,
        },
        openingStock: {
            type: Number,
            required: true,
            default: 0
        },
        balanceStock: {
            type: Number,
            default: 0
        },
        wipStock: {
            type: Number,
            default: 0
        },
        signType: {
            type: String,
            enum: ['decrease', 'increase']
        }
    }]
},
    {
        timestamps: true,
        toJSON: {virtuals: true},
        toObject: {virtuals: true}
    });

productSchema.virtual('productImageUrl').get(function () {
    if (this.product_image) {
        return `${process.env.BASE_URL}${this.product_image}`;
    }
});

module.exports = mongoose.model('Product', productSchema);
