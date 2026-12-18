// models/Customer.js
const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: [2, 'Customer name must be at least 2 characters'],
      maxlength: [100, 'Customer name cannot exceed 100 characters']
    },
    code: {
      type: String,
      required: [true, 'Customer code is required'],
      trim: true,
      unique: true,
      // minlength: [2, 'Customer code must be at least 2 characters'],
      // maxlength: [100, 'Customer code cannot exceed 100 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      // unique: true,
      trim: true,
      lowercase: true,
      validate: {
        validator: function (v) {
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        },
        message: props => `${props.value} is not a valid email address`
      }
    },
    phone: {
      type: String,
      required: true
    },
    website: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: function (v) {
          if (!v) return true;
          return /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/.test(v);
        },
        message: props => `${props.value} is not a valid website URL`
      }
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
    image: {
      type: String,
      default: ''
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    },
    status: {
      type: String,
      enum: {
        values: ['Active', 'Inactive'],
        message: 'Status must be either Active or Inactive'
      },
      default: 'Active'
    },
    billingAddress: {
      name: {
        type: String,
        trim: true
      },
      addressLine1: {
        type: String,
        trim: true
      },
      addressLine2: {
        type: String,
        trim: true
      },
      city: {
        type: String,
        trim: true
      },
      state: {
        type: String,
        trim: true
      },
      // 2-digit GST state code (e.g. "33" for Tamil Nadu), needed for E-Way
      // Bill generation -- distinct from `state` (free-text name) above.
      stateCode: {
        type: String,
        trim: true
      },
      pincode: {
        type: String,
        trim: true
      },
      country: {
        type: String,
        trim: true
      }
    },
    shippingAddress: {
      name: {
        type: String,
        trim: true
      },
      addressLine1: {
        type: String,
        trim: true
      },
      addressLine2: {
        type: String,
        trim: true
      },
      city: {
        type: String,
        trim: true
      },
      state: {
        type: String,
        trim: true
      },
      stateCode: {
        type: String,
        trim: true
      },
      pincode: {
        type: String,
        trim: true
      },
      country: {
        type: String,
        trim: true
      }
    },
    bankDetails: {
      bankName: {
        type: String,
        trim: true
      },
      branch: {
        type: String,
        trim: true
      },
      accountHolderName: {
        type: String,
        trim: true
      },
      accountNumber: {
        type: String,
        trim: true
      },
      IFSC: {
        type: String,
        trim: true,
        uppercase: true
      }
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    isDeleted: {
      type: Boolean,
      default: false
    },

    voucherBalance: {
      type: Number,
      default: 0,
      min: 0
    },
    voucherHistory: [{
      amount: {
        type: Number,
        required: true
      },
      type: {
        type: String,
        enum: ['credit', 'debit', 'used'],
        required: true
      },
      description: {
        type: String,
        trim: true
      },
      invoiceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invoice'
      },
      date: {
        type: Date,
        default: Date.now
      }
    }]
    
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Virtual for profile image URL
customerSchema.virtual('imageUrl').get(function () {
  if (this.image) {
    return `${process.env.BASE_URL || 'http://127.0.0.1:5000'}/${this.image.replace(/\\/g, '/')}`;
  }
});

module.exports = mongoose.model('Customer', customerSchema);