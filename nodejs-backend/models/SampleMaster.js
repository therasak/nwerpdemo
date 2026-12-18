const mongoose = require('mongoose');

const sampleMasterSchema = new mongoose.Schema({
  minRange: {
    type: Number,
    required: true,
    min: 0
  },
  maxRange: {
    type: Number,
    required: true,
    min: 0,
    validate: {
      validator: function(value) {
        return value > this.minRange;
      },
      message: 'Max range must be greater than min range'
    }
  },
  variableSample: {
    type: Number,
    required: true,
    min: 1,
    max: 20
  },
  attributeSample: {
    type: Number,
    required: true,
    min: 1
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Ensure no overlapping ranges when active
sampleMasterSchema.index({ minRange: 1, maxRange: 1 });

// Pre-save middleware to check for overlapping ranges
sampleMasterSchema.pre('save', async function(next) {
  if (this.isActive) {
    const overlapping = await this.constructor.findOne({
      _id: { $ne: this._id },
      isActive: true,
      $or: [
        { minRange: { $lt: this.maxRange, $gte: this.minRange } },
        { maxRange: { $gt: this.minRange, $lte: this.maxRange } }
      ]
    });
    
    if (overlapping) {
      next(new Error('Range overlaps with an existing active configuration'));
    }
  }
  next();
});

module.exports = mongoose.model('SampleMaster', sampleMasterSchema);