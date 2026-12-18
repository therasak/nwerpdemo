const mongoose = require('mongoose');
const BOM = require('../models/BOM')
const Inventory = require('../models/Inventory')
const User = require('../models/User')
const Customer = require('../models/Customer')
const SaleOrder = require('../models/SaleOrder')
const WorkFlow = require('../models/WorkFlow');
const Counter = require('../models/Counter');
const {sendMail} = require("@utils/mailer");
const CompanySettings = require('@models/CompanySettings');
const Product = require('../models/Product')
const ExcelJS = require('exceljs');
const generateDocId = require('@utils/generateDocId');
const MRIN = require('../models/MRIN')

const getRawMaterialAvailability = async (req, res) => {
  const {productId} = req.body;

  const rawMaterialId = productId.id;
  const requiredQty = productId.qty; // 

  try {
    // Get raw material from Product table
    const pipeline = [];

    const product = await Product.findById(rawMaterialId)
      .select('name stock');

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // console.log(product)

    const availableQty = product.stock || 0;
    const shortage = requiredQty;

    const material = {
      materialId: product._id,
      name: product.name,
      requiredQty,
      availableQty,
      shortage,
      status: availableQty >= requiredQty
        ? 'SUFFICIENT'
        : 'INSUFFICIENT'
    };

    return res.status(200).json({
      success: true,
      finalGood: {
        id: product._id,
        name: product.name,
        requestedQty: requiredQty
      },
      materials: [material], // array kept for frontend safety
      canProduce: availableQty >= requiredQty,
      canProduceQuantity:
        availableQty >= requiredQty ? requiredQty : availableQty
    });

  } catch (error) {
    console.error('Error fetching availability:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to calculate availability',
      error: error.message
    });
  }
};

const createSaleOrder = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      items,
      amortization,
      freight,
      createdById,
      purchaseValue,
      ...rest
    } = req.body;

    const userId = req.user;
    const user = await User.findById(userId).session(session);
    if (!user) throw new Error('Invalid user ID');

    const billFromUser = await User.findById(rest?.billFrom).session(session);
    const billToUser = await Customer.findById(rest?.billTo).session(session);

    if (!billFromUser || !billToUser) {
      throw new Error('Invalid bill from or bill to user ID');
    }

    // Generate saleOrderNumber
    const saleOrderNumber = await generateDocId("SO", session);

    // Convert items properly
    const formattedItems = items.map(item => ({
      productId: item.id,
      name: item.name,
      code: item.code,
      hsn_number: item.hsn_number,
      unit: item.unit,
      qty: Number(item.qty),
      rate: Number(item.rate),
      remainingQty: Number(item.qty),
      discount: Number(item.discount),
      discount_type: item.discount_type,
      discount_value: Number(item.discount_value),
      tax: Number(item.tax),
      tax_group_id: item.tax_group_id,
      taxBreakdown: item.taxBreakdown ? JSON.parse(item.taxBreakdown) : {},
      amount: Number(item.amount),
    }));

    const saleOrder = new SaleOrder({
      ...rest,
      saleOrderNumber,
      saleOrderDate: new Date(rest.saleOrderDate),
      poDate: rest.poDate ? new Date(rest.poDate) : null,
      validity: rest.validity ? new Date(rest.validity) : null,
      subTotal: Number(rest.subTotal),
      totalTax: Number(rest.totalTax),
      totalDiscount: Array.isArray(rest.totalDiscount)
        ? rest.totalDiscount.reduce((a, b) => a + Number(b), 0)
        : Number(rest.totalDiscount),
      grandTotal: Number(rest.grandTotal),
      taxableAmount: Number(rest.taxableAmount),
      vat: Number(rest.vat),
      items: formattedItems,
      taxBreakdown: rest.taxBreakdown
        ? JSON.parse(rest.taxBreakdown)
        : {},
      amortization: Number(amortization) || 0,
      freight: Number(freight) || 0,
      createdById: createdById,
      purchaseValue: Number(purchaseValue) || 0
    });

    await saleOrder.save();

    // Commit DB transaction
    await session.commitTransaction();
    session.endSession();

    // Send email if status is 'sent'
    if (
      saleOrder.status === 'sent' &&
      billToUser?.email &&
      process.env.SMTP_EMAIL &&
      process.env.SMTP_PASSWORD
    ) {
      try {
        await sendMail({
          from: `"${billFromUser.name || 'Your Company'}" <${process.env.SMTP_EMAIL}>`,
          to: billToUser.email,
          subject: "New Sale Order Sent",
          html: `
                <h3>Hello ${billToUser.name},</h3>
                <p>A new sale order has been sent to you.</p>
                <p><strong>Sale Order No:</strong> ${counter.seq}</p>
                <p><strong>Total Amount:</strong> ${saleOrder.grandTotal}</p>
                <p><strong>Status:</strong> ${saleOrder.status}</p>
                <p><strong>Sale Order Date:</strong> ${new Date(saleOrder.saleOrderDate).toLocaleDateString()}</p>
                <br>
                <p>Best Regards,<br>${billFromUser.name || 'Your Company'}</p>
              `
        });
      } catch (emailErr) {
        console.error("Failed to send quotation email:", emailErr.message);
      }
    }

    res.status(201).json({
      success: true,
      message: "Sale Order Created Successfully",
      data: saleOrder
    });

  } catch (error) {
    await session.abortTransaction();
    session.endSession();

    console.error("Create Sale Order Error:", error);

    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message
    });
  }
}

const getAllSaleOrders = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search = '',
      customerId,
      startDate,
      endDate
    } = req.query;

    const skip = (page - 1) * limit;

    const pipeline = [];


    // ---------------------------
    // Base Match
    // ---------------------------
    const matchQuery = {isDeleted: false};

    // if (status && ['draft', 'sent', 'accepted', 'rejected', 'cancelled','pending','completed'].includes(status)) {
    //   matchQuery.status = status == 'pending';
    // }
    if (status === 'pending') {
      matchQuery.isEligibleMRIN = false
    }
    if (status === 'completed') {
      matchQuery.isEligibleMRIN = true
    }


    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
      matchQuery.billTo = new mongoose.Types.ObjectId(customerId);
    }

    if (startDate || endDate) {
      matchQuery.saleOrderDate = {};
      if (startDate) matchQuery.saleOrderDate.$gte = new Date(startDate);
      if (endDate) matchQuery.saleOrderDate.$lte = new Date(endDate);
    }

    pipeline.push({$match: matchQuery});

    // ---------------------------
    // Lookup billTo
    // ---------------------------
    pipeline.push({
      $lookup: {
        from: 'customers', // use actual collection name
        localField: 'billTo',
        foreignField: '_id',
        as: 'billTo'
      }
    });

    pipeline.push({
      $unwind: {
        path: '$billTo',
        preserveNullAndEmptyArrays: true
      }
    });

    // ---------------------------
    // Search
    // ---------------------------
    if (search) {
      const searchRegex = new RegExp(search, 'i');

      pipeline.push({
        $match: {
          $or: [
            {saleOrderNumber: searchRegex},
            {'items.name': searchRegex},
            {'billTo.name': searchRegex},
            {'billTo.billingAddress.name': searchRegex}
          ]
        }
      });
    }

    // ---------------------------
    // Lookup createdBy
    // ---------------------------
    pipeline.push({
      $lookup: {
        from: 'users',
        localField: 'createdById',
        foreignField: '_id',
        as: 'createdBy'
      }
    });

    pipeline.push({
      $unwind: {
        path: '$createdBy',
        preserveNullAndEmptyArrays: true
      }
    });

    // ---------------------------
    // Lookup updatedBy
    // ---------------------------
    pipeline.push({
      $lookup: {
        from: 'users',
        localField: 'updatedById',
        foreignField: '_id',
        as: 'updatedBy'
      }
    });

    pipeline.push({
      $unwind: {
        path: '$updatedBy',
        preserveNullAndEmptyArrays: true
      }
    });

    // ---------------------------
    // Lookup Currrency
    // ---------------------------
    pipeline.push({
      $lookup: {
        from: 'currencies',
        localField: 'currencyId',
        foreignField: '_id',
        as: 'currencyDetails'
      }
    });

    pipeline.push({
      $unwind: {
        path: '$currencyDetails',
        preserveNullAndEmptyArrays: true
      }
    });

    // ---------------------------
    // Total Count
    // ---------------------------
    const countPipeline = [...pipeline, {$count: 'total'}];
    const countResult = await SaleOrder.aggregate(countPipeline);
    const total = countResult[0]?.total || 0;

    // ---------------------------
    // Pagination & Sort
    // ---------------------------
    pipeline.push(
      {$sort: {createdAt: -1}},
      {$skip: skip},
      {$limit: Number(limit)}
    );

    const saleOrders = await SaleOrder.aggregate(pipeline);

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    // const baseUrl = `${req.protocol}://${req.get('host')}/`;

    // ---------------------------
    // Format Response
    // ---------------------------
    const formatDate = (date) => {
      if (!date) return null;
      const d = new Date(date);
      const day = d.getDate().toString().padStart(2, '0');
      const month = d.toLocaleString('default', {month: 'short'});
      const year = d.getFullYear();
      return `${day}, ${month} ${year}`;
    };

    // For image for if it is stored as relative path, convert to absolute URL
    const formatImageUrl = (imagePath) => {
      if (!imagePath) return null;

      const normalized = imagePath.replace(/\\/g, "/");
      const uploadIndex = normalized.indexOf("uploads/");

      const relativePath =
        uploadIndex !== -1 ? normalized.substring(uploadIndex) : normalized;

      return `${baseUrl}/${relativePath}`;
    };

    const formattedSaleOrders = saleOrders.map((saleOrder) => ({
      id: saleOrder._id,
      saleOrderId: saleOrder.saleOrderNumber,
      saleOrderDate: formatDate(saleOrder.saleOrderDate),
      referenceNo: saleOrder.poNumber,
      status: saleOrder.status,
      paymentTerms: saleOrder.paymentTerms,
      taxableAmount: saleOrder.taxableAmount,
      totalDiscount: saleOrder.totalDiscount,
      vat: saleOrder.vat,
      TotalAmount: saleOrder.grandTotal,
      billFrom: saleOrder.billFrom,
      billTo: saleOrder.billTo ? {
        id: saleOrder.billTo._id,
        code: saleOrder.billTo.code || '',
        name: saleOrder.billTo.name || '',
        email: saleOrder.billTo.email || null,
        phone: saleOrder.billTo.phone || null,
        // image: saleOrder.billTo.image
        //   ? `${baseUrl}${saleOrder.billTo.image.replace(/\\/g, '/')}`
        //   : '',
        image: formatImageUrl(saleOrder.billTo.image),
        billingAddress: saleOrder.billTo.billingAddress || null
      } : null,
      notes: saleOrder.remark,
      sign_type: saleOrder.sign_type,
      isEligibleMRIN: saleOrder.isEligibleMRIN,
      invoiceId: saleOrder.invoiceId ?? null,
      createdBy: saleOrder.createdBy ? {
        id: saleOrder.createdBy._id,
        name: `${saleOrder.createdBy.firstName || ''} ${saleOrder.createdBy.lastName || ''}`.trim()
      } : null,
      updatedBy: saleOrder.updatedBy ? {
        id: saleOrder.updatedBy._id,
        name: `${saleOrder.updatedBy.firstName || ''} ${saleOrder.updatedBy.lastName || ''}`.trim()
      } : null,
      currencyDetails: saleOrder.currencyDetails || null,
      createdAt: formatDate(saleOrder.createdAt),
      updatedAt: formatDate(saleOrder.updatedAt),
      itemsCount: saleOrder.items?.length || 0
    }));

    res.status(200).json({
      success: true,
      message: 'Sale Orders retrieved successfully',
      data: {
        saleOrders: formattedSaleOrders,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (err) {
    console.error('List Sale Orders error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching Sale Orders',
      error: err.message
    });
  }
};

const getSaleOrderById = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {id} = req.params;
    const userId = req.user?.id || req.user?._id;
    const baseUrl = `${req.protocol}://${req.get('host')}/`;

    // First get the sale order without populating bom and workflow
    const saleOrder = await SaleOrder.findById(id)
      .populate('userId', 'firstName lastName email phone profileImage address')
      .populate('billFrom', 'firstName lastName email phone profileImage address companyName')
      .populate('billTo', 'name email phone image billingAddress shippingAddress gst taxNumber')
      .populate('items.productId', 'name description price unit code hsn_number item_type category images')
      .populate('items.tax_group_id')
      .populate('currencyId')
      .lean();

    if (!saleOrder) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: "Sale Order not found"
      });
    }

    // Helper function to format dates
    const formatDate = (date) => {
      if (!date) return null;
      return new Date(date);
    };

    // Helper function to format image URL
    const formatImageUrl = (imagePath) => {
      if (!imagePath) return null;
      const cleanPath = imagePath.replace(/\\/g, '/').replace(/^\/+/, '');
      return `${baseUrl}${cleanPath}`;
    };

    // Format user details
    const userDetails = saleOrder.userId ? {
      id: saleOrder.userId._id,
      firstName: saleOrder.userId.firstName || '',
      lastName: saleOrder.userId.lastName || '',
      name: `${saleOrder.userId.firstName || ''} ${saleOrder.userId.lastName || ''}`.trim(),
      email: saleOrder.userId.email || null,
      phone: saleOrder.userId.phone || null,
      profileImage: formatImageUrl(saleOrder.userId.profileImage),
      address: saleOrder.userId.address || null
    } : null;

    // Format bill from (admin/company) details
    const billFromDetails = saleOrder.billFrom ? {
      id: saleOrder.billFrom._id,
      firstName: saleOrder.billFrom.firstName || '',
      lastName: saleOrder.billFrom.lastName || '',
      name: `${saleOrder.billFrom.firstName || ''} ${saleOrder.billFrom.lastName || ''}`.trim(),
      companyName: saleOrder.billFrom.companyName || '',
      email: saleOrder.billFrom.email || null,
      phone: saleOrder.billFrom.phone || null,
      profileImage: formatImageUrl(saleOrder.billFrom.profileImage),
      address: saleOrder.billFrom.address || null
    } : null;

    // Format bill to (customer) details
    const billToDetails = saleOrder.billTo ? {
      id: saleOrder.billTo._id,
      name: saleOrder.billTo.name || '',
      email: saleOrder.billTo.email || null,
      phone: saleOrder.billTo.phone || null,
      image: formatImageUrl(saleOrder.billTo.image),
      gst: saleOrder.billTo.gst || null,
      taxNumber: saleOrder.billTo.taxNumber || null,
      billingAddress: saleOrder.billTo.billingAddress || null,
      shippingAddress: saleOrder.billTo.shippingAddress || null
    } : null;

    // Format currency details
    const currencyDetails = saleOrder.currencyId ? {
      id: saleOrder.currencyId._id,
      name: saleOrder.currencyId.name || '',
      code: saleOrder.currencyId.code || '',
      symbol: saleOrder.currencyId.symbol || '',
      isDefault: saleOrder.currencyId.isDefault || false
    } : null;

    // Parse tax breakdown if it's stored as string
    let taxBreakdown = {};
    if (saleOrder.taxBreakdown) {
      if (typeof saleOrder.taxBreakdown === 'string') {
        try {
          taxBreakdown = JSON.parse(saleOrder.taxBreakdown);
        } catch (e) {
          console.error('Error parsing taxBreakdown:', e);
          taxBreakdown = {};
        }
      } else {
        taxBreakdown = saleOrder.taxBreakdown;
      }
    }

    // Get unique product IDs that need BOM and Workflow data
    const productIds = [
      ...new Set(
        saleOrder.items
          .map(item => item.productId?._id?.toString())
          .filter(Boolean)
      )
    ].map(id => mongoose.Types.ObjectId.createFromHexString(id));

    // Fetch BOM data for all products in a single query
    const boms = await BOM.find({
      final_good: {$in: productIds}
    })
      .select('_id bom_id final_good raw_materials')
      .populate({
        path: 'raw_materials.material_id',
        model: 'Product',
        select: '_id name code unit prices images'
      })
      .lean();

    // Fetch Workflow data for all products in a single query
    const workflows = await WorkFlow.find({
      final_good: {$in: productIds}
    })
      .select('_id final_good product_code process_steps')
      .lean();

    // Create maps for quick lookup
    const bomMap = new Map();
    boms.forEach(bom => {
      if (bom.final_good) {
        bomMap.set(bom.final_good.toString(), bom);
      }
    });

    const workflowMap = new Map();
    workflows.forEach(workflow => {
      if (workflow.final_good) {
        workflowMap.set(workflow.final_good.toString(), workflow);
      }
    });

    // Format items with BOM and Workflow information from the maps
    const formattedItems = await Promise.all(saleOrder.items.map(async (item) => {
      const product = item.productId || {};
      const productId = product._id?.toString();

      // Get BOM data for this product if exists
      const bom = productId ? bomMap.get(productId) : null;

      // Get Workflow data for this product if exists
      const workflow = productId ? workflowMap.get(productId) : null;

      // Parse item tax breakdown
      let itemTaxBreakdown = [];
      if (item.taxBreakdown) {
        if (typeof item.taxBreakdown === 'string') {
          try {
            itemTaxBreakdown = JSON.parse(item.taxBreakdown);
          } catch (e) {
            console.error('Error parsing item taxBreakdown:', e);
            itemTaxBreakdown = [];
          }
        } else {
          itemTaxBreakdown = item.taxBreakdown;
        }
      }

      // Format BOM details for display only
      let bomDetails = null;
      if (bom) {
        bomDetails = {
          id: bom._id,
          bomId: bom.bom_id,
          finalGood: bom.final_good ? {
            id: bom.final_good,
            name: product.name || '',
            code: product.code || ''
          } : null,
          rawMaterialCount: (bom.raw_materials || []).length,
          // Send only summary of raw materials for display
          rawMaterials: (bom.raw_materials || []).map(material => ({
            materialId: material.material_id?._id,
            materialName: material.material_id?.name || '',
            materialCode: material.material_id?.code || '',
            quantity: material.quantity || 0,
            unit: material.material_id?.unit || ''
          }))
        };
      }

      // Format Workflow details for display only
      let workflowDetails = null;
      if (workflow) {
        workflowDetails = {
          id: workflow._id,
          finalGood: workflow.final_good ? {
            id: workflow.final_good,
            name: product.name || '',
            code: product.code || ''
          } : null,
          productCode: workflow.product_code || '',
          stepCount: (workflow.process_steps || []).length,
          // Send only essential step information for display
          processSteps: (workflow.process_steps || []).map(step => ({
            step: step.step || '',
            status: step.status || 'pending'
          }))
        };
      }

      // Format tax group details
      let taxGroupDetails = null;
      if (item.tax_group_id) {
        taxGroupDetails = {
          id: item.tax_group_id._id,
          name: item.tax_group_id.tax_name || '',
          totalRate: item.tax_group_id.total_tax_rate || 0,
          taxRates: (item.tax_group_id.tax_rates || []).map(rate => ({
            name: rate.tax_name || '',
            rate: rate.tax_rate || 0
          }))
        };
      }

      return {
        id: item._id,
        productId: product._id || item.productId,
        name: item.name || product.name || '',
        description: product.description || '',
        code: product.code || '',
        hsn_number: product.hsn_number || item.hsn_number || '',
        unit: item.unit || product.unit || '',
        category: product.category || null,
        itemType: product.item_type || null,
        qty: item.qty || 0,
        rate: item.rate || 0,
        discount: item.discount || 0,
        discountType: item.discount_type || 'Fixed',
        discountValue: item.discount_value || 0,
        tax: item.tax || 0,
        taxGroupId: item.tax_group_id?._id || item.tax_group_id,
        taxGroupDetails: taxGroupDetails,
        taxBreakdown: itemTaxBreakdown,
        amount: item.amount || 0,
        currencyId: item.currencyId || saleOrder.currencyId?._id,
        currencySymbol: item.currencySymbol || currencyDetails?.symbol || '',

        // BOM information - for display only, not editable
        hasBom: !!bom,
        bom_details: bomDetails,
        bom_id: bom?._id || null,

        // Workflow information - for display only, not editable
        hasWorkflow: !!workflow,
        work_flow_details: workflowDetails,
        work_flow_id: workflow?._id || null,

        productImage: product.images && product.images.length > 0 ? formatImageUrl(product.images[0]) : null
      };
    }));

    // Calculate totals
    const calculatedTotals = formattedItems.reduce((acc, item) => {
      acc.subTotal += (item.qty * item.rate);
      acc.totalDiscount += item.discount;
      acc.totalTax += item.tax;
      return acc;
    }, {subTotal: 0, totalTax: 0, totalDiscount: 0});

    // Include amortization and freight in grand total calculation
    const amortization = saleOrder.amortization || 0;
    const freight = saleOrder.freight || 0;
    const purchaseValue = saleOrder.purchaseValue || 0;

    const calculatedGrandTotal = calculatedTotals.subTotal
      - calculatedTotals.totalDiscount
      + calculatedTotals.totalTax
      + amortization
      + freight;

    // Build the complete response
    const responseData = {
      id: saleOrder._id,
      saleOrderNumber: saleOrder.saleOrderNumber || '',
      saleOrderDate: formatDate(saleOrder.saleOrderDate),
      poNumber: saleOrder.poNumber || '',
      poDate: formatDate(saleOrder.poDate),
      indentNumber: saleOrder.indentNumber || '',
      department: saleOrder.department || '',
      yourRef: saleOrder.yourRef || '',
      ourRef: saleOrder.ourRef || '',
      validity: formatDate(saleOrder.validity),
      shippingTo: saleOrder.shippingTo || '',
      receiverName: saleOrder.receiverName || '',
      receiverPhone: saleOrder.receiverPhone || '',
      status: saleOrder.status || 'draft',

      // User information
      userId: userDetails,

      // Billing information
      billFrom: billFromDetails,
      billTo: billToDetails,

      // Financial information
      currency: currencyDetails,
      currencyId: saleOrder.currencyId?._id || '',
      subTotal: saleOrder.subTotal || calculatedTotals.subTotal,
      totalTax: saleOrder.totalTax || calculatedTotals.totalTax,
      totalDiscount: saleOrder.totalDiscount || calculatedTotals.totalDiscount,
      grandTotal: saleOrder.grandTotal || calculatedGrandTotal,
      taxableAmount: saleOrder.taxableAmount || calculatedTotals.subTotal,
      vat: saleOrder.vat || calculatedTotals.totalTax,
      taxBreakdown: taxBreakdown,
      amortization: amortization,
      freight: freight,
      purchaseValue: purchaseValue,

      // Items with display-only BOM and Workflow information
      items: formattedItems,

      // Additional information
      remark: saleOrder.remark || '',
      termsAndCondition: saleOrder.termsAndCondition || '',
      paymentTerms: saleOrder.paymentTerms || '',
      incoterms: saleOrder.incoterms || '',
      placeOfDelivery: saleOrder.placeOfDelivery || '',

      // Metadata
      createdById: saleOrder.createdById || '',
      updatedById: saleOrder.updatedById || '',
      createdAt: formatDate(saleOrder.createdAt),
      updatedAt: formatDate(saleOrder.updatedAt),
      // createdBy: userDetails
    };

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      message: "Sale Order fetched successfully",
      data: responseData
    });

  } catch (error) {
    await session.abortTransaction();
    session.endSession();

    console.error("Get Sale Order By ID Error:", error);
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message
    });
  }
};


const updateSaleOrder = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {id} = req.params;
    const updateData = req.body;

    // ------------------ FIND SALE ORDER ------------------
    const saleOrder = await SaleOrder.findById(id).session(session);
    if (!saleOrder) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: 'Sale Order not found'
      });
    }

    // ------------------ BASIC FIELD UPDATE ------------------
    const updateFields = [
      'salesPerson',
      'billFrom',
      'billTo',
      'saleOrderDate',
      'poNumber',
      'poDate',
      'indentNumber',
      'department',
      'yourRef',
      'ourRef',
      'shippingTo',
      'receiverName',
      'receiverPhone',
      'validity',
      'status',
      'remark',
      'termsAndCondition',
      'paymentTerms',
      'incoterms',
      'placeOfDelivery',
      'currencyId',
      'taxBreakdown',
      'amortization',
      'freight',
      'updatedById',
      'purchaseValue'
    ];

    updateFields.forEach(field => {
      if (updateData[field] !== undefined) {
        if (
          (field === 'saleOrderDate' || field === 'poDate' || field === 'validity') &&
          updateData[field]
        ) {
          saleOrder[field] = new Date(updateData[field]);
        } else if (field === 'amortization' || field === 'freight') {
          saleOrder[field] = Number(updateData[field]) || 0;
        } else {
          saleOrder[field] = updateData[field];
        }
      }
    });

    // ------------------ ITEMS UPDATE ------------------
    if (Array.isArray(updateData.items)) {

      //  Remove items that are not present in the incoming payload (handles deletion)
      const incomingProductIds = updateData.items.map(i => (i.productId || i.id)?.toString());
      saleOrder.items = saleOrder.items.filter(
        item => incomingProductIds.includes(item.productId.toString())
      );

      for (const incomingItem of updateData.items) {
        const productIdKey = (incomingItem.productId || incomingItem.id)?.toString();

        const existingItem = saleOrder.items.find(
          item => item.productId.toString() === productIdKey
        );

        if (existingItem) {
          const updatableFields = [
            'name', 'code', 'hsn_number', 'unit', 'rate',
            'discount', 'discount_type', 'discount_value',
            'tax', 'taxBreakdown', 'amount'
          ];

          updatableFields.forEach(field => {
            if (incomingItem[field] !== undefined) {
              existingItem[field] = incomingItem[field];
            }
          });

          if (incomingItem.tax_group_id !== undefined) {
            existingItem.tax_group_id = incomingItem.tax_group_id || null;
          }

          if (incomingItem.qty !== undefined) {
            const newQty = Number(incomingItem.qty) || 0;
            const oldQty = existingItem.qty || 0;
            const oldRemainingQty = existingItem.remainingQty ?? oldQty;

            const qtyDiff = newQty - oldQty;
            const newRemainingQty = oldRemainingQty + qtyDiff;

            if (newRemainingQty < 0) {
              throw new Error(
                `Cannot reduce qty for "${existingItem.name}" below already delivered quantity`
              );
            }

            existingItem.qty = newQty;
            existingItem.remainingQty = newRemainingQty;
          }

          // Recalculate item amount as subtotal - discount (tax is tracked separately)
          const itemSubtotal = (existingItem.qty || 0) * (existingItem.rate || 0);
          const itemDiscount = existingItem.discount || 0;
          existingItem.amount = itemSubtotal - itemDiscount;

        } else {
          //  New item — push with correct amount calculation
          const qty = Number(incomingItem.qty) || 0;
          const rate = Number(incomingItem.rate) || 0;
          const discount = Number(incomingItem.discount) || 0;
          saleOrder.items.push({
            ...incomingItem,
            productId: incomingItem.productId || incomingItem.id,
            qty,
            remainingQty: incomingItem.remainingQty ?? qty,
            amount: (qty * rate) - discount,
            tax_group_id: incomingItem.tax_group_id || null
          });
        }
      }

      // Handle removedItemIds if frontend sends them (kept for backwards compatibility)
      if (Array.isArray(updateData.removedItemIds) && updateData.removedItemIds.length > 0) {
        saleOrder.items = saleOrder.items.filter(
          item => !updateData.removedItemIds.includes(item.productId.toString())
        );
      }

      //  Recalculate all totals fresh from items after every update
      const subTotal = saleOrder.items.reduce(
        (sum, item) => sum + ((item.qty || 0) * (item.rate || 0)), 0
      );
      const totalDiscount = saleOrder.items.reduce(
        (sum, item) => sum + (item.discount || 0), 0
      );
      const totalTax = saleOrder.items.reduce(
        (sum, item) => sum + (item.tax || 0), 0
      );
      const amortization = saleOrder.amortization || 0;
      const freight = saleOrder.freight || 0;

      //Set all total fields on the sale order
      saleOrder.subTotal = subTotal;
      saleOrder.taxableAmount = subTotal;
      saleOrder.totalDiscount = totalDiscount;
      saleOrder.totalTax = totalTax;
      saleOrder.vat = totalTax;
      saleOrder.grandTotal = subTotal - totalDiscount + totalTax + amortization + freight;

      console.log('[updateSaleOrder] totals recalculated:', {
        subTotal,
        totalDiscount,
        totalTax,
        amortization,
        freight,
        grandTotal: saleOrder.grandTotal
      });

    } else {
      const amortization = Number(updateData.amortization) !== undefined
        ? Number(updateData.amortization)
        : saleOrder.amortization || 0;
      const freight = Number(updateData.freight) !== undefined
        ? Number(updateData.freight)
        : saleOrder.freight || 0;

      let itemsGrandTotal = 0;
      if (saleOrder.items && saleOrder.items.length > 0) {
        itemsGrandTotal = saleOrder.items.reduce((sum, item) => sum + (item.amount || 0), 0);
      }

      saleOrder.grandTotal = itemsGrandTotal + amortization + freight;
    }

    // ------------------ HANDLE TAX BREAKDOWN ------------------
    if (updateData.taxBreakdown) {
      saleOrder.taxBreakdown = typeof updateData.taxBreakdown === 'string'
        ? JSON.parse(updateData.taxBreakdown)
        : updateData.taxBreakdown;
    }

    if (updateData.amortization !== undefined && !updateFields.includes('amortization')) {
      saleOrder.amortization = Number(updateData.amortization) || 0;
    }

    if (updateData.freight !== undefined && !updateFields.includes('freight')) {
      saleOrder.freight = Number(updateData.freight) || 0;
    }

    if (updateData.purchaseValue !== undefined && !updateFields.includes('purchaseValue')) {
      saleOrder.purchaseValue = Number(updateData.purchaseValue) || 0;
    }

    // ------------------ SAVE ------------------
    await saleOrder.validate();
    await saleOrder.save({session});

    await session.commitTransaction();
    session.endSession();

    // ------------------ POPULATE AND RETURN ------------------
    const updatedSaleOrder = await SaleOrder.findById(id)
      .populate('userId', 'firstName lastName email phone profileImage')
      .populate('billFrom', 'firstName lastName email phone profileImage address companyName')
      .populate('billTo', 'name email phone image billingAddress shippingAddress')
      .populate('currencyId', 'name code symbol')
      .populate('items.tax_group_id', 'tax_name total_tax_rate tax_rates')
      .lean();

    res.status(200).json({
      success: true,
      message: 'Sale Order updated successfully',
      data: updatedSaleOrder
    });

  } catch (err) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    session.endSession();

    console.error('Error updating sale order:', err);

    if (err.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Duplicate sale order number or reference'
      });
    }

    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(e => ({
        field: e.path,
        message: e.message
      }));
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors
      });
    }

    res.status(500).json({
      success: false,
      message: 'Error updating sale order',
      error: err.message
    });
  }
};

const viewSaleOrderById = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {id} = req.params;
    const userId = req.user?.id || req.user?._id;
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    // const baseUrl = `${req.protocol}://${req.get('host')}/`;

    // First get the sale order without populating bom and workflow
    const saleOrder = await SaleOrder.findById(id)
      .populate('userId', 'firstName lastName email phone profileImage address')
      .populate('billFrom', 'firstName lastName email phone profileImage address companyName')
      .populate('billTo', 'name email phone image code billingAddress shippingAddress gst taxNumber')
      .populate('items.productId', 'name description price unit code hsn_number item_type category images')
      .populate({
        path: 'items.tax_group_id',
        populate: {
          path: 'tax_rate_ids',
          model: 'TaxRate'
        }
      })
      .populate('currencyId')
      .lean();

    if (!saleOrder) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: "Sale Order not found"
      });
    }

    // Helper function to format dates
    const formatDate = (date) => {
      if (!date) return null;
      return new Date(date);
    };

    // Helper function to format image URL
    const formatImageUrl = (imagePath) => {
      if (!imagePath) return null;

      const normalized = imagePath.replace(/\\/g, "/");
      const uploadIndex = normalized.indexOf("uploads/");

      const relativePath =
        uploadIndex !== -1 ? normalized.substring(uploadIndex) : normalized;

      return `${baseUrl}/${relativePath}`;
    };
    // const formatImageUrl = (imagePath) => {
    //   if (!imagePath) return null;
    //   const cleanPath = imagePath.replace(/\\/g, '/').replace(/^\/+/, '');
    //   return `${baseUrl}${cleanPath}`;
    // };

    // Format user details
    const userDetails = saleOrder.userId ? {
      id: saleOrder.userId._id,
      firstName: saleOrder.userId.firstName || '',
      lastName: saleOrder.userId.lastName || '',
      name: `${saleOrder.userId.firstName || ''} ${saleOrder.userId.lastName || ''}`.trim(),
      email: saleOrder.userId.email || null,
      phone: saleOrder.userId.phone || null,
      profileImage: formatImageUrl(saleOrder.userId.profileImage),
      address: saleOrder.userId.address || null
    } : null;

    // Format bill from (admin/company) details
    const billFromDetails = saleOrder.billFrom ? {
      id: saleOrder.billFrom._id,
      firstName: saleOrder.billFrom.firstName || '',
      lastName: saleOrder.billFrom.lastName || '',
      name: `${saleOrder.billFrom.firstName || ''} ${saleOrder.billFrom.lastName || ''}`.trim(),
      companyName: saleOrder.billFrom.companyName || '',
      email: saleOrder.billFrom.email || null,
      phone: saleOrder.billFrom.phone || null,
      profileImage: formatImageUrl(saleOrder.billFrom.profileImage),
      address: saleOrder.billFrom.address || null
    } : null;

    // Format bill to (customer) details
    const billToDetails = saleOrder.billTo ? {
      id: saleOrder.billTo._id,
      name: saleOrder.billTo.name || '',
      code: saleOrder.billTo.code || '',
      email: saleOrder.billTo.email || null,
      phone: saleOrder.billTo.phone || null,
      image: formatImageUrl(saleOrder.billTo.image),
      gst: saleOrder.billTo.gst || null,
      taxNumber: saleOrder.billTo.taxNumber || null,
      billingAddress: saleOrder.billTo.billingAddress || null,
      shippingAddress: saleOrder.billTo.shippingAddress || null
    } : null;

    // Format currency details
    const currencyDetails = saleOrder.currencyId ? {
      id: saleOrder.currencyId._id,
      name: saleOrder.currencyId.name || '',
      code: saleOrder.currencyId.code || '',
      symbol: saleOrder.currencyId.symbol || '',
      isDefault: saleOrder.currencyId.isDefault || false
    } : null;

    // Parse tax breakdown if it's stored as string
    let taxBreakdown = {};
    if (saleOrder.taxBreakdown) {
      if (typeof saleOrder.taxBreakdown === 'string') {
        try {
          taxBreakdown = JSON.parse(saleOrder.taxBreakdown);
        } catch (e) {
          console.error('Error parsing taxBreakdown:', e);
          taxBreakdown = {};
        }
      } else {
        taxBreakdown = saleOrder.taxBreakdown;
      }
    }

    // Format items with BOM and Workflow information from the maps
    const formattedItems = await Promise.all(saleOrder.items.map(async (item) => {
      const product = item.productId || {};

      // Parse item tax breakdown
      let itemTaxBreakdown = [];
      if (item.taxBreakdown) {
        if (typeof item.taxBreakdown === 'string') {
          try {
            itemTaxBreakdown = JSON.parse(item.taxBreakdown);
          } catch (e) {
            console.error('Error parsing item taxBreakdown:', e);
            itemTaxBreakdown = [];
          }
        } else {
          itemTaxBreakdown = item.taxBreakdown;
        }
      }

      // Format tax group details
      let taxGroupDetails = null;

      if (item.tax_group_id) {

        const taxRates = item.tax_group_id.tax_rate_ids || [];

        const totalRate = taxRates.reduce(
          (sum, rate) => sum + (rate.tax_rate || 0),
          0
        );

        taxGroupDetails = {
          id: item.tax_group_id._id,
          name: item.tax_group_id.tax_name || '',
          totalRate: totalRate,
          taxRates: taxRates.map(rate => ({
            name: rate.tax_name || '',
            rate: rate.tax_rate || 0
          }))
        };
      }

      return {
        id: item._id,
        productId: product._id || item.productId,
        name: item.name || product.name || '',
        description: product.description || '',
        code: product.code || '',
        hsn_number: product.hsn_number || item.hsn_number || '',
        unit: item.unit || product.unit || '',
        category: product.category || null,
        itemType: product.item_type || null,
        qty: item.qty || 0,
        rate: item.rate || 0,
        discount: item.discount || 0,
        discountType: item.discount_type || 'Fixed',
        discountValue: item.discount_value || 0,
        tax: item.tax || 0,
        taxGroupId: item.tax_group_id?._id || item.tax_group_id,
        taxGroupDetails: taxGroupDetails,
        taxBreakdown: itemTaxBreakdown,
        amount: item.amount || 0,
        currencyId: item.currencyId || saleOrder.currencyId?._id,
        currencySymbol: item.currencySymbol || currencyDetails?.symbol || '',

        productImage: product.images && product.images.length > 0 ? formatImageUrl(product.images[0]) : null
      };
    }));

    // Calculate totals
    const calculatedTotals = formattedItems.reduce((acc, item) => {
      acc.subTotal += (item.qty * item.rate);
      acc.totalDiscount += item.discount;
      acc.totalTax += item.tax;
      return acc;
    }, {subTotal: 0, totalTax: 0, totalDiscount: 0});

    // Include amortization and freight in grand total calculation
    const amortization = saleOrder.amortization || 0;
    const freight = saleOrder.freight || 0;

    const calculatedGrandTotal = calculatedTotals.subTotal
      - calculatedTotals.totalDiscount
      + calculatedTotals.totalTax;
    + amortization
      + freight;

    // Build the complete response
    const responseData = {
      id: saleOrder._id,
      saleOrderNumber: saleOrder.saleOrderNumber || '',
      saleOrderDate: formatDate(saleOrder.saleOrderDate),
      poNumber: saleOrder.poNumber || '',
      poDate: formatDate(saleOrder.poDate),
      indentNumber: saleOrder.indentNumber || '',
      department: saleOrder.department || '',
      yourRef: saleOrder.yourRef || '',
      ourRef: saleOrder.ourRef || '',
      validity: formatDate(saleOrder.validity),
      shippingTo: saleOrder.shippingTo || '',
      receiverName: saleOrder.receiverName || '',
      receiverPhone: saleOrder.receiverPhone || '',
      status: saleOrder.status || 'draft',

      // User information
      userId: userDetails,

      // Billing information
      billFrom: billFromDetails,
      billTo: billToDetails,

      // Financial information
      currency: currencyDetails,
      currencyId: saleOrder.currencyId?._id || '',
      subTotal: saleOrder.subTotal || calculatedTotals.subTotal,
      totalTax: saleOrder.totalTax || calculatedTotals.totalTax,
      totalDiscount: saleOrder.totalDiscount || calculatedTotals.totalDiscount,
      grandTotal: saleOrder.grandTotal || calculatedGrandTotal,
      taxableAmount: saleOrder.taxableAmount || calculatedTotals.subTotal,
      vat: saleOrder.vat || calculatedTotals.totalTax,
      taxBreakdown: taxBreakdown,
      amortization: amortization,
      freight: freight,

      // Items with display-only BOM and Workflow information
      items: formattedItems,

      // Additional information
      remark: saleOrder.remark || '',
      termsAndCondition: saleOrder.termsAndCondition || '',
      paymentTerms: saleOrder.paymentTerms || '',
      incoterms: saleOrder.incoterms || '',
      placeOfDelivery: saleOrder.placeOfDelivery || '',

      // Metadata
      createdAt: formatDate(saleOrder.createdAt),
      updatedAt: formatDate(saleOrder.updatedAt),
      createdBy: userDetails
    };

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      message: "Sale Order fetched successfully",
      data: responseData
    });

  } catch (error) {
    await session.abortTransaction();
    session.endSession();

    console.error("Get Sale Order By ID Error:", error);
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message
    });
  }
};

const deleteSaleOrder = async (req, res) => {
  try {
    const {id} = req.params;

    const saleOrder = await SaleOrder.findByIdAndUpdate(
      id,
      {isDeleted: true},
      {new: true}
    );

    if (!saleOrder) {
      return res.status(404).json({
        message: 'SaleOrder not found'
      });
    }

    res.status(200).json({
      message: 'SaleOrder deleted successfully',
      data: saleOrder
    });
  } catch (err) {
    res.status(500).json({
      message: 'Error deleting saleOrder',
      error: err.message
    });
  }
};

const sendSaleOrderEmailAndUpdateStatus = async (req, res) => {
  try {
    const {
      saleOrderId,
      to,
      cc,
      subject,
      htmlContent,
      status, // expected values: 'accepted' or 'declined'
      sendAttachment = false
    } = req.body;

    // Validate required fields
    if (!saleOrderId || !to || !subject || !htmlContent || !status) {
      return res.status(400).json({message: "Required fields missing"});
    }

    if (!["sent"].includes(status)) {
      return res.status(400).json({
        message: "Invalid status. Allowed values: 'sent'.",
      });
    }

    // Convert comma separated string into array
    const toEmails = to
      .split(",")
      .map(email => email.trim())
      .filter(email => email);

    const ccEmails = cc
      .split(",")
      .map(email => email.trim())
      .filter(email => email);

    // Fetch saleOrder
    const saleOrder = await SaleOrder.findById(saleOrderId);
    if (!saleOrder) {
      return res.status(404).json({message: "Sale Order not found"});
    }

    // Update status
    saleOrder.status = status;
    await saleOrder.save();
    const companySettings = await CompanySettings.findOne().sort({createdAt: -1}); // get latest entry
    const companyName = companySettings?.companyName || "Dreams Technogoies";
    // Prepare mail options
    const mailOptions = {
      from: `"${companyName}" <${process.env.SMTP_EMAIL}>`,
      to: toEmails,
      cc: ccEmails || undefined,
      subject,
      html: htmlContent,
    };

    // Add attachment if requested
    if (sendAttachment) {
      mailOptions.attachments = [
        {
          filename: `SaleOrder-${saleOrderId}.pdf`,
          path: `${process.env.SALEORDER_UPLOAD_PATH || "./uploads/saleOrders"}/${saleOrderId}.pdf`,
        },
      ];
    }

    // Send email
    await sendMail(mailOptions);

    res.status(200).json({
      success: true,
      message: `Sale order ${status} and email sent successfully`,
      data: saleOrder,
    });
  } catch (err) {
    console.error("Failed to send sale order email:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to send sale order email or update status",
      error: err.message,
    });
  }
};

// Download report
const downloadSaleOrderReport = async (req, res) => {
  try {
    const {
      status,
      search = '',
      vendorId,
      startDate,
      endDate,
      paymentMode
    } = req.query;

    // Build query
    const query = {
      isDeleted: false
    };

    // Add status filter
    if (status && ['new', 'pending', 'completed', 'cancelled', 'partially_paid', 'paid'].includes(status)) {
      query.status = status;
    }

    // Add vendor filter
    if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
      query.vendorId = vendorId;
    }

    // Add payment mode filter
    if (paymentMode) {
      query.paymentMode = {$exists: true, $ne: null};
    }

    // Add date range filter
    if (startDate || endDate) {
      query.saleOrderDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.saleOrderDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.saleOrderDate.$lte = end;
      }
    }

    // // Add search filter
    // if (search) {
    //   query.$or = [
    //     { saleOrderNumber: { $regex: search, $options: 'i' } },
    //   ];
    // }

    // Get ALL purchases without pagination
    const saleOrders = await SaleOrder.find(query)
      // .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'firstName lastName email profileImage phone')
      // .populate({
      //   path: 'bank',
      //   model: 'BankDetail',
      //   select: 'bankName accountNumber accountHoldername IFSCCode'
      // })
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .populate('updatedById', 'firstName lastName')
      .sort({createdAt: -1});

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('SaleOrder Report');

    // Add headers
    worksheet.columns = [
      {header: 'SaleOrder ID', key: 'saleOrderId', width: 20},
      {header: 'SaleOrder Date', key: 'saleOrderDate', width: 15},
      {header: 'Status', key: 'status', width: 15},
      {header: 'Total Amount', key: 'totalAmount', width: 15},
      {header: 'Purchase Value', key: 'purchaseValue', width: 15},
      {header: 'Created By', key: 'createdBy', width: 20},
      {header: 'Items Count', key: 'itemsCount', width: 10},
      {header: 'Item Names', key: 'itemNames', width: 30},
      {header: 'Item Codes', key: 'itemCodes', width: 20},
      {header: 'Item Quantities', key: 'itemQuantities', width: 15},
    ];

    // Format and add data
    const formatDate = (date) => {
      if (!date) return '';
      const d = new Date(date);
      return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
    };

    saleOrders.forEach(saleorder => {

      // Extract item information directly from the embedded items array
      const itemNames = saleorder.items?.map(item => item.name || 'Unknown') || [];
      const itemCodes = saleorder.items?.map(item => item.code || 'N/A') || [];
      const itemQuantities = saleorder.items?.map(item => `${item.qty || 0} ${item.unit || ''}`) || [];

      worksheet.addRow({
        saleOrderId: saleorder.saleOrderNumber,
        saleOrderDate: formatDate(saleorder.saleOrderDate),
        status: saleorder.isEligibleMRIN ? 'Completed' : 'Pending',
        totalAmount: `${saleorder.currencyId?.symbol || '₹'}${saleorder.grandTotal || 0}`,
        purchaseValue: `₹${saleorder.purchaseValue || ''}`,
        createdBy: saleorder.createdById ?
          `${saleorder.createdById.firstName || ''} ${saleorder.createdById.lastName || ''}`.trim() : '',
        itemsCount: saleorder.items?.length || 0,
        itemNames: itemNames.join('\n'),
        itemCodes: itemCodes.join('\n'),
        itemQuantities: itemQuantities.join('\n'),
      });
    });

    // Style the header row
    worksheet.getRow(1).font = {bold: true};
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFE0E0E0'}
    };

    // Apply text wrapping to all cells that might contain multiple lines
    // This ensures the newlines are displayed properly
    for (let i = 2; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);

      // Apply wrapping to specific columns (G through L in this case)
      for (let j = 8; j <= 10; j++) { // Columns G to L (item-related columns)
        const cell = row.getCell(j);
        cell.alignment = {
          wrapText: true,
          vertical: 'top'
        };
      }

      // Also apply to other columns if needed
      row.getCell(2).alignment = {vertical: 'top'}; // Sale Order Date
      row.getCell(3).alignment = {vertical: 'top'}; // Total Amount
      row.getCell(4).alignment = {vertical: 'top'}; // Purchase Value
      row.getCell(5).alignment = {vertical: 'top'}; // Status
      row.getCell(6).alignment = {vertical: 'top'}; // Created By
      row.getCell(7).alignment = {vertical: 'top'}; // Items Count

      // Auto-adjust row height to fit wrapped text
      row.height = undefined; // Let Excel auto-calculate height
    }

    // Style the header row separately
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
      to: `L${worksheet.rowCount}`
    };

    // Set column widths for better readability
    worksheet.getColumn(1).width = 18; // Purchase ID
    worksheet.getColumn(2).width = 15; // Purchase Date
    worksheet.getColumn(3).width = 15; // Total Amount
    worksheet.getColumn(4).width = 15; // Purchase Value
    worksheet.getColumn(5).width = 12; // Status
    worksheet.getColumn(6).width = 20; // Created By
    worksheet.getColumn(7).width = 10; // Items Count
    worksheet.getColumn(8).width = 30; // Item Names
    worksheet.getColumn(9).width = 20; // Item Codes
    worksheet.getColumn(10).width = 20; // Item Quantities

    // Set response headers for Excel download
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=saleOrder-report-${formatDate(new Date())}.xlsx`
    );

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Download purchases report error:', err);
    res.status(500).json({
      message: 'Error generating report',
      error: err.message
    });
  }
};

// get sale order report 

const getSaleOrderStatus = async (req, res) => {
  console.log('SO', req.params.id)
  try {

    const saleOrderData = await MRIN.find({saleOrderId: req.params.id})
      .populate('finalGood', 'name code')
      .select('mrinNumber finalGood productionFlow testingFlow isApproved isElligibleRouteCard')

    console.log(saleOrderData)
    res.json({
      data: saleOrderData,
      message: "GEt Succesfull"
    })
  } catch (err) {
    console.log(err)
  }
}

module.exports = {
  getRawMaterialAvailability,
  createSaleOrder,
  getAllSaleOrders,
  getSaleOrderById,
  updateSaleOrder,
  viewSaleOrderById,
  deleteSaleOrder,
  sendSaleOrderEmailAndUpdateStatus,
  downloadSaleOrderReport,
  getSaleOrderStatus
};