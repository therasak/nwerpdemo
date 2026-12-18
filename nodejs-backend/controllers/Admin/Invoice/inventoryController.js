const Inventory = require('@models/Inventory');
const Product = require('@models/Product');
const Unit = require('@models/Unit');
const mongoose = require('mongoose');
const inventoryLog = require('../../../models/InventoryLog');
const {populate} = require('../../../models/User');
const Grn = require("../../../models/Grn");
const ExcelJS = require("exceljs");

const listInventory = async (req, res) => {
  try {
    const {search = '', page = 1, limit = 10} = req.query;
    const userId = req.user; // from auth middleware

    const query = {
      isDeleted: false
    };

    // Optional search filter by product name or SKU
    if (search) {
      const productIds = await Product.find({
        $or: [
          {name: {$regex: search, $options: 'i'}},
          {code: {$regex: search, $options: 'i'}}
        ]
      }).distinct('_id');

      query.productId = {$in: productIds};
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Aggregate with multiple lookups to fetch product details and unit information
    const inventoryList = await Inventory.aggregate([
      {$match: query},
      {
        $lookup: {
          from: 'products',
          localField: 'productId',
          foreignField: '_id',
          as: 'productDetails'
        }
      },
      {
        $unwind: {
          path: '$productDetails',
          preserveNullAndEmptyArrays: true
        }
      },
      // Lookup to get unit details from unit model - CORRECTED FIELD NAME
      {
        $lookup: {
          from: 'units',
          localField: 'productDetails.unit', // Changed from unitId to unit
          foreignField: '_id',
          as: 'unitDetails'
        }
      },
      {
        $unwind: {
          path: '$unitDetails',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $project: {
          _id: 1,
          productId: 1,
          quantity: 1,
          wip: {$ifNull: ['$wip', 0]},
          createdAt: 1,
          productDetails: {
            _id: '$productDetails._id',
            item_type: '$productDetails.item_type',
            name: '$productDetails.name',
            code: '$productDetails.code',
            selling_price: '$productDetails.selling_price',
            purchase_price: '$productDetails.purchase_price',
            alert_quantity: '$productDetails.alert_quantity',
            minimumQty: '$productDetails.minimumQty',
            product_image: {
              $cond: {
                if: {$ne: ['$productDetails.product_image', null]},
                then: {
                  $concat: [
                    process.env.BASE_URL || 'http://localhost:3000',
                    '$productDetails.product_image'
                  ]
                },
                else: null
              }
            },
            unit_name: '$unitDetails.short_name', // Get unit_name from unit model
            status: '$productDetails.status'
          }
        }
      },
      {$sort: {createdAt: -1}},
      {$skip: skip},
      {$limit: parseInt(limit)}
    ]);

    // Total count for pagination
    const totalCount = await Inventory.countDocuments(query);

    res.status(200).json({
      success: true,
      message: 'Inventory list fetched successfully',
      data: inventoryList,
      pagination: {
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / limit)
      }
    });
  } catch (err) {
    console.error('Error fetching inventory list:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching inventory list',
      error: err.message
    });
  }
};

const getInventoryHistory = async (req, res) => {
  try {
    const {id} = req.params; // inventory ID from URL parameter

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid inventory ID'
      });
    }

    const inventory = await Inventory.findById(id)
      .populate({
        path: 'inventory_history.createdBy',
        select: 'name email',
        model: 'User'
      })
      .populate({
        path: 'productId',
        select: 'name code unit',
        model: 'Product',
        populate: { // populate unit from product
          path: 'unit',
          select: 'unit_name',
          model: 'Unit'
        }
      })
      .select('inventory_history productId quantity isDeleted');

    if (!inventory) {
      return res.status(404).json({
        success: false,
        message: 'Inventory not found'
      });
    }

    if (inventory.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Inventory has been deleted'
      });
    }

    const defaultUnitName = inventory.productId?.unit?.unit_name || null;

    const historyData = await Promise.all(
      inventory.inventory_history.map(async (history) => {
        let unitName = defaultUnitName;

        if (history.unitId && mongoose.Types.ObjectId.isValid(history.unitId)) {
          const unit = await Unit.findById(history.unitId).select('unit_name');
          if (unit) {
            unitName = unit.unit_name;
          }
        }

        return {
          _id: history._id,
          unitId: history.unitId,
          unitName, // Added unit name here
          quantity: history.quantity,
          notes: history.notes,
          type: history.type,
          adjustment: history.adjustment,
          referenceId: history.referenceId,
          referenceType: history.referenceType,
          createdBy: history.createdBy
            ? {
              _id: history.createdBy._id,
              name: history.createdBy.name,
              email: history.createdBy.email
            }
            : null,
          createdAt: history.createdAt,
          updatedAt: history.updatedAt
        };
      })
    );

    historyData.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.status(200).json({
      success: true,
      message: 'Inventory history fetched successfully',
      data: {
        inventoryId: inventory._id,
        productId: {
          _id: inventory.productId._id,
          name: inventory.productId.name,
          code: inventory.productId.code,
          unitName: defaultUnitName
        },
        currentQuantity: inventory.quantity,
        history: historyData
      }
    });
  } catch (err) {
    console.error('Error fetching inventory history:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching inventory history',
      error: err.message
    });
  }
};

const updateStock = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {productId, quantity, type, notes} = req.body;
    const userId = req.user; // from middleware

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({success: false, message: 'Invalid productId'});
    }

    if (!quantity || quantity <= 0) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({success: false, message: 'Quantity must be greater than 0'});
    }

    if (!['stock_in', 'stock_out', 'adjustment'].includes(type)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({success: false, message: 'Invalid stock update type'});
    }

    const product = await Product.findById(productId).session(session);
    if (!product) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({success: false, message: 'Product not found'});
    }

    let inventory = await Inventory.findOne({productId, isDeleted: false}).session(session);

    if (!inventory) {
      inventory = new Inventory({
        productId,
        quantity: 0,
        userId,
        inventory_history: [],
        notes: ''
      });
    }

    const previousQuantity = inventory.quantity;
    let adjustmentValue = quantity;

    if (type === 'stock_in') {
      inventory.quantity += quantity;
    } else if (type === 'stock_out') {
      if (inventory.quantity < quantity) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: 'Not enough stock to remove',
          currentStock: inventory.quantity,
          requested: quantity
        });
      }
      inventory.quantity -= quantity;
      adjustmentValue = -quantity;
    } else if (type === 'adjustment') {
      inventory.quantity += quantity;
    }

    inventory.inventory_history.push({
      unitId: product.unit || null, // Changed from product.unitId to product.unit
      quantity: previousQuantity, // This is now the previous quantity
      notes: notes || `${type.replace('_', ' ').toUpperCase()} performed`,
      type,
      adjustment: adjustmentValue,
      referenceId: null,
      referenceType: 'adjustment',
      createdBy: userId
    });

    await inventory.save({session});

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: inventory.isNew
        ? 'Inventory created and stock added successfully'
        : 'Stock updated successfully',
      data: {
        _id: inventory._id,
        productId: inventory.productId,
        previousQuantity: previousQuantity,
        newQuantity: inventory.quantity,
        adjustment: adjustmentValue,
        type: type
      }
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Error updating stock:', err);
    return res.status(500).json({
      success: false,
      message: 'Error updating stock',
      error: err.message
    });
  }
};

// get Inventory Log data
const getInventoryLog = async (req, res) => {
  try {
    const {id} = req.params; // productId

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Product ID is required'
      });
    }


    const logs = await inventoryLog.find({productId: id})
      .populate({
        path: 'productId',
        populate: [
          {path: 'productId', select: 'name'},
        ]
      })
      .populate({
        path: 'grnId',
        select: 'grnNumber purchaseId purchaseOrderId qty grnDate',
        populate: {
          path: 'vendorId',
          select: 'name email'
        }
      })
      .populate({
        path: 'userId',
        select: 'name email'
      })
      .sort({createdAt: -1})
      .lean(); // optional but recommended



    return res.status(200).json({
      success: true,
      count: logs.length,
      data: logs
    });

  } catch (error) {
    console.error('getInventoryLog error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch inventory logs',
      error: error.message
    });
  }
};

const getMovingProducts = async (req, res) => {
  try {
    const {range} = req.query;

    const today = new Date();

    let fromDate = null;
    let toDate = null;

    switch (range) {
      case "0-40":
        fromDate = new Date(today);
        fromDate.setDate(today.getDate() - 40);
        toDate = today;
        break;

      case "41-60":
        fromDate = new Date(today);
        fromDate.setDate(today.getDate() - 60);

        toDate = new Date(today);
        toDate.setDate(today.getDate() - 41);
        break;

      case "61-90":
        fromDate = new Date(today);
        fromDate.setDate(today.getDate() - 90);

        toDate = new Date(today);
        toDate.setDate(today.getDate() - 61);
        break;

      case "90+":
        toDate = new Date(today);
        toDate.setDate(today.getDate() - 90);
        break;

      default:
        return res.status(400).json({
          success: false,
          message: "Invalid range"
        });
    }

    const match = {
      isDeleted: false
    };

    if (range === "90+") {
      match.grnDate = {
        $lt: toDate
      };
    } else {
      match.grnDate = {
        $gte: fromDate,
        $lte: toDate
      };
    }

    const report = await Grn.aggregate([
      {
        $match: match
      },
      {
        $unwind: "$items"
      },
      {
        $group: {
          _id: "$items.id",

          productCode: {
            $first: "$items.code"
          },

          productName: {
            $first: "$items.name"
          },

          // unitPrice: {
          //   $first: "$items.rate"
          // },

          totalQty: {
            $sum: "$items.qtyReceived"
          },

          totalAmount: {
            $sum: "$items.amount"
          }
        }
      },
      {
        $project: {
          _id: 0,
          productCode: 1,
          productName: 1,
          // unitPrice: 1,
          totalQty: 1,
          totalAmount: 1
        }
      },
      {
        $sort: {
          productName: 1
        }
      }
    ]);

    const workbook = new ExcelJS.Workbook();

    const worksheet = workbook.addWorksheet("Moving Products");

    worksheet.columns = [
      {header: "Product Code", key: "productCode", width: 20},
      {header: "Product Name", key: "productName", width: 35},
      // {header: "Unit Price", key: "unitPrice", width: 15},
      {header: "Total Qty", key: "totalQty", width: 15},
      {header: "Total Amount", key: "totalAmount", width: 18}
    ];

    report.forEach(item => {
      worksheet.addRow(item);
    });

    worksheet.getRow(1).font = {
      bold: true
    };

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename=Moving_Product_Report_${range}.xlsx`
    );

    await workbook.xlsx.write(res);

    res.end();

  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Something went wrong.",
      error: error.message
    });
  }
};

module.exports =
{
  listInventory,
  getInventoryHistory,
  updateStock,
  getInventoryLog,
  getMovingProducts
};
