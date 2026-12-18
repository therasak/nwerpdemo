const mongoose = require('mongoose')
const Customer = require('@models/Customer');
const User = require('@models/User');
const { error } = require('console');
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

// Create Customer
const createCustomer = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const {
      name,
      code,
      email,
      phone,
      website,
      gstin,
      notes,
      status,
      billingAddress,
      shippingAddress,
      bankDetails,
      profile_image_removed
    } = req.body;

    const userId = req.user;

    // Check if user exists
    const user = await User.findById(userId);
    if (!user) {
      await session.abortTransaction();
      session.endSession();
      if (req.file?.path) fs.unlinkSync(req.file.path);
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    // console.log("code",code)

    const customerCodeExists = await Customer.findOne({ code: code });
    if (customerCodeExists) {
      await session.abortTransaction();
      session.endSession();
      if (req.file?.path) fs.unlinkSync(req.file.path);
      return res.status(409).json({
        success: false,
        message: 'Customer code already exists'
      });
    }


    // Check for existing customer with same email
    const existingCustomer = await Customer.findOne({ email, userId });
    if (existingCustomer) {
      await session.abortTransaction();
      session.endSession();
      if (req.file?.path) fs.unlinkSync(req.file.path);
      return res.status(409).json({
        success: false,
        message: 'Customer with this email already exists'
      });
    }

    // Handle image removal
    let imagePath = '';
    if (profile_image_removed === 'true') {
      imagePath = '';
    } else if (req.file) {
      imagePath = req.file.path;
    }

    // Create new customer
    const customer = new Customer({
      name,
      code,
      email,
      phone: phone || '',
      website: website || '',
      gstin: gstin || '',
      notes: notes || '',
      image: imagePath,
      status: status || 'Active',
      billingAddress: billingAddress || {},
      shippingAddress: shippingAddress || {},
      bankDetails: bankDetails || {},
      userId
    });

    await customer.save();

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data: formatCustomerResponse(customer)
    });
  } catch (err) {
    if (req.file?.path) {
      try { fs.unlinkSync(req.file.path); } catch (fileErr) {
        await session.abortTransaction();
        session.endSession();
        console.error('Error cleaning up customer image:', fileErr);
      }
    }
    await session.abortTransaction();
    session.endSession();
    console.error('Customer creation error:', err);
    res.status(500).json({
      success: false,
      message: 'Error creating customer',
      error: err.message
    });
  }
};

const createMinimalCustomer = async (req, res) => {
  try {
    const { name, email, phone } = req.body;
    const userId = req.user; // assuming this is set by authentication middleware

    // Validation (basic)
    if (!name || !email) {
      return res.status(400).json({
        success: false,
        message: 'Name and Email are required'
      });
    }

    // Check if user exists
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check for duplicate email for this user
    const existingCustomer = await Customer.findOne({ email, userId });
    if (existingCustomer) {
      return res.status(409).json({
        success: false,
        message: 'Customer with this email already exists',
        errors: { email: 'Customer with this email already exists' }
      });
    }

    const customer = new Customer({
      name,
      email,
      phone: phone || '',
      userId
    });

    await customer.save();

    res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data: {
        id: customer._id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone
      }
    });
  } catch (err) {
    console.error('Minimal Customer creation error:', err);
    res.status(500).json({
      success: false,
      message: 'Error creating customer',
      error: err.message
    });
  }
};

// Get All Customers with Pagination
const getCustomers = async (req, res) => {
  try {
    const userId = req.user;
    const {
      page = 1,
      limit = 10,
      search = "",
      status,
      startDate,
      endDate
    } = req.query;

    const query = { isDeleted: false };

    if (status) query.status = status;

    // Add date range filter
    if (startDate || endDate) {
      query.createdAt = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.createdAt.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { "billingAddress.city": { $regex: search, $options: "i" } },
        { "shippingAddress.city": { $regex: search, $options: "i" } }
      ];
    }

    const total = await Customer.countDocuments(query);

    const customers = await Customer.aggregate([
      { $match: query },
      {
        $addFields: {
          lowerName: { $toLower: "$name" }
        }
      },
      { $sort: { lowerName: 1 } },
      { $skip: (page - 1) * Number(limit) },
      { $limit: Number(limit) },

      // Lookup invoices
      {
        $lookup: {
          from: "invoices",
          localField: "_id",
          foreignField: "billTo",
          as: "invoices"
        }
      },

      // Lookup payments
      {
        $lookup: {
          from: "invoicepayments",
          let: { invoiceIds: "$invoices._id" },
          pipeline: [
            { $match: { $expr: { $in: ["$invoiceId", "$$invoiceIds"] } } }
          ],
          as: "payments"
        }
      },

      // Compute totals
      {
        $addFields: {
          totalInvoiceCount: {
            $size: {
              $filter: {
                input: "$invoices",
                as: "inv",
                cond: { $eq: ["$$inv.isDeleted", false] }
              }
            }
          },
          invoiceTotal: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: "$invoices",
                    as: "inv",
                    cond: { $eq: ["$$inv.isDeleted", false] }
                  }
                },
                as: "inv",
                in: "$$inv.TotalAmount"
              }
            }
          },
          paymentTotal: { $sum: "$payments.amount" },
          balanceAmount: {
            $subtract: [
              {
                $sum: {
                  $map: {
                    input: {
                      $filter: {
                        input: "$invoices",
                        as: "inv",
                        cond: { $eq: ["$$inv.isDeleted", false] }
                      }
                    },
                    as: "inv",
                    in: "$$inv.TotalAmount"
                  }
                }
              },
              { $sum: "$payments.amount" }
            ]
          },
          voucherBalance: {
            $ifNull: ["$voucherBalance", 0]
          }
        }
      },

      // Clean response (remove raw invoices/payments)
      {
        $project: {
          invoices: 0,
          payments: 0
        }
      }
    ]);

    const formattedCustomers = customers.map(c => {
      let imageUrl = null;

      if (c.image) {
        const normalizedPath = c.image.replace(/\\/g, "/");
        const relativePath = normalizedPath.substring(normalizedPath.indexOf("uploads"));

        imageUrl = `${process.env.BASE_URL}/${relativePath}`;
      }

      return {
        id: c._id,
        ...c,
        imageUrl,
        voucherBalance: Number((c.voucherBalance || 0).toFixed(2))
      };
    });

    // const formattedCustomers = customers.map(c => ({
    //   id: c._id,
    //   ...c,
    //   imageUrl: c.image
    //     ? `${process.env.BASE_URL}/${c.image.replace(/\\/g, "/")}`
    //     : null
    // }));

    res.status(200).json({
      success: true,
      message: "Customers fetched successfully",
      data: {
        customers: formattedCustomers,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (err) {
    console.error("Error fetching customers:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching customers",
      error: err.message
    });
  }
};

// Get Single Customer
const getCustomerById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user;

    const customer = await Customer.findOne({
      _id: id,
      // userId,
      isDeleted: false
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Customer retrieved successfully',
      data: formatCustomerResponse(customer)
    });
  } catch (err) {
    console.error('Error fetching customer:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching customer',
      error: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
    });
  }
};

// Update Customer
const updateCustomer = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {

    const { id } = req.params;
    const userId = req.user;
    const {
      name,
      code,
      email,
      phone,
      website,
      gstin,
      notes,
      status,
      billingAddress,
      shippingAddress,
      bankDetails,
      profile_image_removed
    } = req.body;

    // Find customer
    const customer = await Customer.findOne({
      _id: id,
      // userId,
      isDeleted: false
    });


    if (!customer) {
      if (req.file?.path) fs.unlinkSync(req.file.path);
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }


    // const customerCodeExists = await Customer.findOne({ code: code });
    // if (customerCodeExists) {
    //   await session.abortTransaction();
    //   session.endSession();
    //   if (req.file?.path) fs.unlinkSync(req.file.path);
    //   return res.status(409).json({
    //     success: false,
    //     message: 'Customer code already exists'
    //   });
    // }

    // Check for email conflict if email is being updated
    if (email && email !== customer.email) {
      const existingCustomer = await Customer.findOne({
        email: email,
        userId
      });
      if (existingCustomer) {
        if (req.file?.path) fs.unlinkSync(req.file.path);
        return res.status(409).json({
          success: false,
          message: 'Another customer with this email already exists'
        });
      }
    }

    // Handle image update/removal
    let oldImagePath = '';
    if (profile_image_removed === 'true') {
      oldImagePath = customer.image;
      customer.image = '';
    } else if (req.file) {
      oldImagePath = customer.image;
      customer.image = req.file.path;
    }

    // Update fields with proper validation
    const updateFields = {
      name: name !== undefined ? name : customer.name,
      code: code !== undefined ? code : customer.code,
      email: email !== undefined ? email : customer.email,
      phone: phone !== undefined ? phone || '' : customer.phone,
      website: website !== undefined ? website || '' : customer.website,
      gstin: gstin !== undefined ? gstin || '' : customer.gstin,
      notes: notes !== undefined ? notes || '' : customer.notes,
      status: status !== undefined ? status || 'Active' : customer.status,
      billingAddress: billingAddress !== undefined ?
        (typeof billingAddress === 'string' ? JSON.parse(billingAddress) : billingAddress) || {}
        : customer.billingAddress,
      shippingAddress: shippingAddress !== undefined ?
        (typeof shippingAddress === 'string' ? JSON.parse(shippingAddress) : shippingAddress) || {}
        : customer.shippingAddress,
      bankDetails: bankDetails !== undefined ?
        (typeof bankDetails === 'string' ? JSON.parse(bankDetails) : bankDetails) || {}
        : customer.bankDetails
    };

    // Apply updates
    Object.assign(customer, updateFields);
    await customer.save();

    // Delete old image if it was replaced or removed
    if ((req.file || profile_image_removed === 'true') && oldImagePath) {
      try {
        fs.unlinkSync(oldImagePath);
      } catch (err) {
        console.error('Error deleting old image:', err);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Customer updated successfully',
      data: formatCustomerResponse(customer)
    });
  } catch (err) {
    if (req.file?.path) fs.unlinkSync(req.file.path);
    console.error('Error updating customer:', err);
    res.status(500).json({
      success: false,
      message: 'Error updating customer',
      error: err.message
    });
  }
};

// Delete Customer (Soft Delete)
const deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user;

    const customer = await Customer.findOneAndUpdate(
      {
        _id: id,
        userId,
        isDeleted: false
      },
      {
        isDeleted: true,
        deletedAt: new Date()
      },
      { new: true }
    );

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Customer deleted successfully',
      data: { id: customer._id }
    });
  } catch (err) {
    console.error('Error deleting customer:', err);
    res.status(500).json({
      success: false,
      message: 'Error deleting customer',
      error: err.message
    });
  }
};

// Helper function to format customer response
const formatCustomerResponse = (customer) => {
  return {
    id: customer._id,
    name: customer.name,
    code: customer.code,

    email: customer.email,
    phone: customer.phone,
    website: customer.website,
    gstin: customer.gstin,
    notes: customer.notes,
    status: customer.status,
    imageUrl: customer.imageUrl,
    totalInvoiceCount: customer.totalInvoiceCount || 0,
    billingAddress: customer.billingAddress,
    shippingAddress: customer.shippingAddress,
    bankDetails: customer.bankDetails,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt
  };
};

const downloadCustomerSaleOrdersReport = async (req, res) => {
  try {
    const {
      customerId
    } = req.query;

    if (!customerId) {
      return res.status(400).json({
        message: 'Customer ID is required'
      });
    }

    // Convert to appropriate type (number or ObjectId based on your schema)
    let customerQueryId;
    if (mongoose.Types.ObjectId.isValid(customerId)) {
      customerQueryId = new mongoose.Types.ObjectId(customerId);
    } else {
      customerQueryId = parseInt(customerId); // If using numeric IDs
    }

    // Get customer info (adjust based on your customer model)
    const Customer = mongoose.model('Customer'); // or import your Customer model
    const customer = await Customer.findById(customerQueryId).select('name email phone');

    if (!customer) {
      return res.status(404).json({
        message: 'Customer not found'
      });
    }

    // Build query with multiple possible field names
    const query = {
      isDeleted: false,
      $or: [
        { 'customer.id': customerQueryId },
        { billTo: customerQueryId } // Based on your sale order schema
      ]
    };

    // Get sale orders for this customer
    const SaleOrder = mongoose.model('SaleOrder'); // or import your SaleOrder model
    const saleOrders = await SaleOrder.find(query)
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'firstName lastName email profileImage phone')
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .populate('updatedById', 'firstName lastName')
      .sort({ saleOrderDate: -1 });

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();

    // Add summary sheet
    const summarySheet = workbook.addWorksheet('Summary');

    summarySheet.addRow(['Customer Sale Orders Report']);
    summarySheet.addRow([]);
    summarySheet.addRow(['Customer Name:', customer.name]);
    summarySheet.addRow(['Email:', customer.email || 'N/A']);
    summarySheet.addRow(['Phone:', customer.phone || 'N/A']);
    summarySheet.addRow([]);
    // summarySheet.addRow(['Report Period:', `${startDate || 'All'} to ${endDate || 'All'}`]);
    summarySheet.addRow(['Total Sale Orders:', saleOrders.length]);

    if (saleOrders.length > 0) {
      const totalAmount = saleOrders.reduce((sum, so) => sum + (so.grandTotal || 0), 0);
      const totalPaid = saleOrders.reduce((sum, so) => sum + (so.paidAmount || 0), 0);
      const totalDue = saleOrders.reduce((sum, so) => sum + ((so.grandTotal || 0) - (so.paidAmount || 0)), 0);

      summarySheet.addRow(['Total Amount:', `${saleOrders[0]?.currencyId?.symbol || '₹'}${totalAmount.toFixed(2)}`]);
      summarySheet.addRow(['Total Paid:', `${saleOrders[0]?.currencyId?.symbol || '₹'}${totalPaid.toFixed(2)}`]);
      summarySheet.addRow(['Total Due:', `${saleOrders[0]?.currencyId?.symbol || '₹'}${totalDue.toFixed(2)}`]);
    } else {
      summarySheet.addRow(['Status:', 'No sale orders found for this period']);
    }

    // Style summary sheet
    summarySheet.getColumn(1).width = 20;
    summarySheet.getColumn(2).width = 30;
    summarySheet.getRow(1).font = { bold: true, size: 14 };

    // If no sale orders, just send summary sheet
    if (saleOrders.length === 0) {
      const filename = `customer-${customer.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}-no-orders-${formatDate(new Date())}.xlsx`;

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      return await workbook.xlsx.write(res);
    }

    // Main sale orders sheet
    const worksheet = workbook.addWorksheet('Sale Orders');

    // Add headers
    worksheet.columns = [
      { header: 'Order ID', key: 'orderId', width: 20 },
      { header: 'Order Date', key: 'orderDate', width: 15 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Total Amount', key: 'totalAmount', width: 15 },
      { header: 'Purchase Value', key: 'purchaseValue', width: 15 },
      // { header: 'Paid Amount', key: 'paidAmount', width: 15 },
      // { header: 'Due Amount', key: 'dueAmount', width: 15 },
      { header: 'Created By', key: 'createdBy', width: 20 },
      { header: 'Items Count', key: 'itemsCount', width: 10 },
      { header: 'Item Names', key: 'itemNames', width: 30 },
      { header: 'Item Codes', key: 'itemCodes', width: 20 },
      { header: 'Item Quantities', key: 'itemQuantities', width: 20 },
    ];

    // Format date function
    const formatDate = (date) => {
      if (!date) return '';
      const d = new Date(date);
      return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
    };

    // Add data
    saleOrders.forEach(order => {
      // const dueAmount = (order.grandTotal || 0) - (order.paidAmount || 0);

      // Extract item information
      const itemNames = order.items?.map(item => item.name || 'Unknown') || [];
      const itemCodes = order.items?.map(item => item.code || 'N/A') || [];
      const itemQuantities = order.items?.map(item => `${item.qty || 0} ${item.unit || ''}`) || [];

      worksheet.addRow({
        orderId: order.saleOrderNumber || order.orderId,
        orderDate: formatDate(order.saleOrderDate),
        status: order.isEligibleMRIN ? 'Completed' : 'Pending',
        totalAmount: `${order.currencyId?.symbol || '₹'}${(order.grandTotal || 0).toFixed(2)}`,
        purchaseValue: `₹${order.purchaseValue || ''}`,
        createdBy: order.createdById ?
          `${order.createdById.firstName || ''} ${order.createdById.lastName || ''}`.trim() : '',
        // paidAmount: `${order.currencyId?.symbol || '₹'}${(order.paidAmount || 0).toFixed(2)}`,
        // dueAmount: `${order.currencyId?.symbol || '₹'}${dueAmount.toFixed(2)}`,
        itemsCount: order.items?.length || 0,
        itemNames: itemNames.join('\n'),
        itemCodes: itemCodes.join('\n'),
        itemQuantities: itemQuantities.join('\n'),

      });
    });

    // Style the header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    };

    // Apply text wrapping to all cells that might contain multiple lines
    for (let i = 2; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);

      // Apply wrapping to item-related columns
      for (let j = 8; j <= 10; j++) { // Columns for item details
        const cell = row.getCell(j);
        cell.alignment = {
          wrapText: true,
          vertical: 'top'
        };
      }

      // Apply to other columns
      row.eachCell({ includeEmpty: true }, (cell) => {
        if (!cell.alignment) {
          cell.alignment = { vertical: 'top' };
        }
      });

      // Auto-adjust row height
      row.height = undefined;
    }

    // Style header row separately
    worksheet.getRow(1).eachCell(cell => {
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true
      };
    });

    // Auto-filter for better data viewing
    worksheet.autoFilter = {
      from: 'A1',
      to: `K${worksheet.rowCount}`
    };

    // Set filename
    const filename = `customer-sale-orders-${customer.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}-${formatDate(new Date())}.xlsx`;

    // Set response headers for Excel download
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`
    );

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Download customer sale orders report error:', err);
    res.status(500).json({
      message: 'Error generating customer sale orders report',
      error: err.message
    });
  }
};

module.exports = {
  createCustomer,
  createMinimalCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
  downloadCustomerSaleOrdersReport
};