const mongoose = require('mongoose');

const companySettingsSchema = new mongoose.Schema({
    companyName: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true
    },
    phone: {
        type: String,
        required: true,
        trim: true
    },
    address: {
        type: String,
        required: true,
        trim: true
    },
    city: {
        type: String,
        required: true
    },
    state: {
        type: String,
        required: true
    },
    // 2-digit GST state code (e.g. "33" for Tamil Nadu), needed for E-Way
    // Bill generation. Kept separate from `state` above, which is a
    // dropdown-selected State document id, not a GST code.
    gstStateCode: {
        type: String,
        trim: true,
        default: ''
    },
    country: {
        type: String,
        required: true
    },
    pincode: {
        type: String,
        required: true,
        trim: true
    },
    siteLogo: {
        type: String,
        default: ""
    },
    favicon: {
        type: String,
        default: ""
    },
    companyLogo: {
        type: String,
        default: ""
    },
    companyBanner: {
        type: String,
        default: ""
    },
    fax: {
        type: String,
        trim: true
    },
    gstin: {
        type: String,
        trim: true,
        uppercase: true,
        default: '',
        validate: {
            validator: function (v) {
                if (!v) return true;
                return /^[0-9]{2}[A-Z0-9]{10}[0-9][A-Z][0-9A-Z]$/.test(v);
            },
            message: props => `${props.value} is not a valid GSTIN`
        }
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    }
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: function(doc, ret) {
            delete ret.__v;
            return ret;
        }
    }
});

companySettingsSchema.index({ userId: 1 }, { unique: true });

module.exports = mongoose.model('CompanySettings', companySettingsSchema);