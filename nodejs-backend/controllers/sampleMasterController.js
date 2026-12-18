const SampleMaster = require('@models/SampleMaster');

// Get all sample masters
const getAllSamples = async (req, res) => {
  try {
    const sampleMasters = await SampleMaster.find().sort({ minRange: 1 });
    res.json({
      success: true,
      data: sampleMasters
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get active sample master by quantity
const getSampleByQuantity = async (req, res) => {
  try {
    const { quantity } = req.query;
    
    if (!quantity) {
      return res.status(400).json({
        success: false,
        message: 'Quantity is required'
      });
    }

    const sampleMaster = await SampleMaster.findOne({
      isActive: true,
      minRange: { $lte: quantity },
      maxRange: { $gte: quantity }
    });

    res.json({
      success: true,
      data: sampleMaster
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Create new sample master
const createSample = async (req, res) => {
  try {
    const { minRange, maxRange, variableSample, attributeSample, isActive } = req.body;

    // Check for overlapping ranges if active
    if (isActive) {
      const overlapping = await SampleMaster.findOne({
        isActive: true,
        $or: [
          { minRange: { $lt: maxRange, $gte: minRange } },
          { maxRange: { $gt: minRange, $lte: maxRange } },
          { minRange: { $lte: minRange }, maxRange: { $gte: maxRange } }
        ]
      });

      if (overlapping) {
        return res.status(400).json({
          success: false,
          message: 'Range overlaps with an existing active configuration'
        });
      }
    }

    const sampleMaster = await SampleMaster.create({
      minRange,
      maxRange,
      variableSample,
      attributeSample,
      isActive
    });

    res.status(201).json({
      success: true,
      data: sampleMaster
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Update sample master
const updateSample = async (req, res) => {
  try {
    const { minRange, maxRange, variableSample, attributeSample, isActive } = req.body;
    
    const sampleMaster = await SampleMaster.findById(req.params.id);
    
    if (!sampleMaster) {
      return res.status(404).json({
        success: false,
        message: 'Sample master not found'
      });
    }

    // Check for overlapping ranges if becoming active
    if (isActive) {
      const overlapping = await SampleMaster.findOne({
        _id: { $ne: req.params.id },
        isActive: true,
        $or: [
          { minRange: { $lt: maxRange, $gte: minRange } },
          { maxRange: { $gt: minRange, $lte: maxRange } },
          { minRange: { $lte: minRange }, maxRange: { $gte: maxRange } }
        ]
      });

      if (overlapping) {
        return res.status(400).json({
          success: false,
          message: 'Range overlaps with an existing active configuration'
        });
      }
    }

    sampleMaster.minRange = minRange;
    sampleMaster.maxRange = maxRange;
    sampleMaster.variableSample = variableSample;
    sampleMaster.attributeSample = attributeSample;
    sampleMaster.isActive = isActive;

    await sampleMaster.save();

    res.json({
      success: true,
      data: sampleMaster
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Delete sample master
const deleteSample = async (req, res) => {
  try {
    const sampleMaster = await SampleMaster.findById(req.params.id);
    
    if (!sampleMaster) {
      return res.status(404).json({
        success: false,
        message: 'Sample master not found'
      });
    }

    await sampleMaster.deleteOne();

    res.json({
      success: true,
      message: 'Sample master deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
    getAllSamples,
    getSampleByQuantity,
    createSample,
    updateSample,
    deleteSample
};