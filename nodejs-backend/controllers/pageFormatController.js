const SampleMaster = require('@models/SampleMaster');
const PageFormat = require('@models/PageFormat');

// Get all Page Format
const getAllPageFormats = async (req, res) => {
  try {
    const pageFormats = await PageFormat.find().sort({ createdAt: -1 });
    res.json({
      success: true,
      data: pageFormats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get active sample master by quantity
const getFormatByModule = async (req, res) => {
  try {
    const { moduleName } = req.params;
    
    if (!moduleName) {
      return res.status(400).json({
        success: false,
        message: 'Module Name is required'
      });
    }

    const pageFormat = await PageFormat.findOne({
      isActive: true,
      moduleName: moduleName
    });

    res.json({
      success: true,
      data: pageFormat
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Create new page format
const createPageFormat = async (req, res) => {
  try {
    const { moduleName, formatNo, formatDate, isActive } = req.body;

    const pageFormat = await PageFormat.create({
      moduleName,
      formatNo,
      formatDate,
      isActive
    });

    res.status(201).json({
      success: true,
      data: pageFormat
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Update page format
const updatePageFormat = async (req, res) => {
  try {
    const { moduleName, formatNo, formatDate, isActive } = req.body;
    
    const pageFormat = await PageFormat.findById(req.params.id);
    
    if (!pageFormat) {
      return res.status(404).json({
        success: false,
        message: 'Page Format not found'
      });
    }

    pageFormat.moduleName = moduleName;
    pageFormat.formatNo = formatNo;
    pageFormat.formatDate = formatDate;
    pageFormat.isActive = isActive;

    await pageFormat.save();

    res.json({
      success: true,
      data: pageFormat
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Delete page format
const deletePageFormat = async (req, res) => {
  try {
    const pageFormat = await PageFormat.findById(req.params.id);
    
    if (!pageFormat) {
      return res.status(404).json({
        success: false,
        message: 'Page format not found'
      });
    }

    await pageFormat.deleteOne();

    res.json({
      success: true,
      message: 'Page format deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
    getAllPageFormats,
    getFormatByModule,
    createPageFormat,
    updatePageFormat,
    deletePageFormat
};