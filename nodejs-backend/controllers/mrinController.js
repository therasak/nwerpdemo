const BOM = require('../models/BOM')
const Inventory = require('../models/Inventory')
const SaleOrder = require('../models/SaleOrder')
const WorkFlow = require('../models/WorkFlow');
const inventoryLog = require('../models/InventoryLog')
const mongoose = require('mongoose');
const MRIN = require('../models/MRIN');
const Product = require('../models/Product');
const {trace} = require('../routes/adminRoutes');
const getImageUrl = require('@utils/getImageUrl');
const generateDocId = require('@utils/generateDocId');

const round4 = (num) => Math.round(num * 10000) / 10000;

// User picked in the MRIN screen's user select; falls back to the logged-in user
const pickUserId = (selectedUserId, req) =>
    mongoose.Types.ObjectId.isValid(selectedUserId) ? selectedUserId : req.user;

// Get all the Sale order data from sale order model
const getAllSaleOrdersForMrin = async (req, res) => {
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
        // Base Match Filters
        // ---------------------------
        const matchQuery = {isDeleted: false};

        if (status && ['draft', 'sent', 'accepted', 'rejected', 'cancelled'].includes(status)) {
            matchQuery.status = status;
        }

        if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
            matchQuery.billTo = new mongoose.Types.ObjectId(customerId);
        }

        if (startDate || endDate) {
            matchQuery.saleOrderDate = {};
            if (startDate) matchQuery.saleOrderDate.$gte = new Date(startDate);
            if (endDate) matchQuery.saleOrderDate.$lte = new Date(endDate);
        }

        if (Object.keys(matchQuery).length) {
            pipeline.push({$match: matchQuery});
        }

        // ---------------------------
        // Lookup billTo
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'customers', //  use your actual collection name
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
        // Search Filter
        // ---------------------------
        if (search) {
            const searchRegex = new RegExp(search, 'i');
            pipeline.push({
                $match: {
                    $or: [
                        {saleOrderNumber: searchRegex},
                        {poNumber: searchRegex},
                        {indentNumber: searchRegex},
                        {'items.name': searchRegex},
                        {'billTo.name': searchRegex}
                    ]
                }
            });
        }

        // ---------------------------
        // Count
        // ---------------------------
        const countPipeline = [...pipeline, {$count: 'total'}];
        const countResult = await SaleOrder.aggregate(countPipeline);
        const total = countResult[0]?.total || 0;

        // ---------------------------
        // Pagination + Sort
        // ---------------------------
        pipeline.push(
            // Newest sale order first (sale order numbers are sequential by creation)
            {$sort: {createdAt: -1, _id: -1}},
            {$skip: skip},
            {$limit: Number(limit)}
        );

        const saleOrders = await SaleOrder.aggregate(pipeline);

        const baseUrl = `${req.protocol}://${req.get('host')}/`;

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

        const formattedSaleOrders = saleOrders.map((saleOrder) => ({
            id: saleOrder._id,
            saleOrderNumber: saleOrder.saleOrderNumber,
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
                name: saleOrder.billTo.name,
                code: saleOrder.billTo.code,
                email: saleOrder.billTo.email || null,
                phone: saleOrder.billTo.phone || null,
                // image: saleOrder.billTo.image
                //     ? `${baseUrl}${saleOrder.billTo.image.replace(/\\/g, '/')}`
                //     : '',
                image: saleOrder.billTo.image
                    ? getImageUrl(saleOrder.billTo.image)
                    : '',
                billingAddress: saleOrder.billTo.billingAddress || null
            } : null,
            notes: saleOrder.remark,
            sign_type: saleOrder.sign_type,
            invoiceId: saleOrder.invoiceId ?? null,
            createdAt: formatDate(saleOrder.createdAt),
            updatedAt: formatDate(saleOrder.updatedAt),
            itemsCount: saleOrder.items?.length || 0,
            mrinCompleted: saleOrder.mrinCompleted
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

// Get data for Product Item popup
const getSaleOrderByIdMrin = async (req, res) => {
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
            .populate('billTo', 'name code email phone image billingAddress shippingAddress gst taxNumber')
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
            code: saleOrder.billTo.code || '',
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
        ].map(id => new mongoose.Types.ObjectId(id));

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
                remainingQty: item.remainingQty || 0,

            };
        }));

        // Calculate totals
        const calculatedTotals = formattedItems.reduce((acc, item) => {
            acc.subTotal += (item.qty * item.rate);
            acc.totalDiscount += item.discount;
            acc.totalTax += item.tax;
            return acc;
        }, {subTotal: 0, totalTax: 0, totalDiscount: 0});

        const calculatedGrandTotal = calculatedTotals.subTotal - calculatedTotals.totalDiscount + calculatedTotals.totalTax;

        // Build the complete response
        const responseData = {
            id: saleOrder._id,
            saleOrderNumber: saleOrder.saleOrderNumber || '',
            saleOrderDate: formatDate(saleOrder.saleOrderDate),
            customer: billToDetails,
            items: formattedItems,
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

/// Data for Creat MRIN Number with product
const getMrinData = async (req, res) => {
    try {
        const {id} = req.params;     // This could be MRIN ID or Product ID
        const {saleOrderId} = req.body; // Sale Order ID from request body

        // First try to find in MRIN collection (if the ID is an MRIN ID)
        let mrin = null;
        let isMrinId = false;

        // Check if the ID is a valid MRIN ID
        try {
            mrin = await MRIN.findById(id)
                .populate('saleOrderId')
                .populate('finalGood', 'name code description ')
                .populate({
                    path: 'bomId',
                    select: '_id bom_id'
                })
                .populate({
                    path: 'rawMaterials.productId',
                    model: 'Product',
                    select: 'name  description code color unit'
                })
                .populate({
                    path: 'rawMaterials.grnDetails.grnId',
                    model: 'Grn',
                    select: '_id grnNumber grnDate traceability'
                })
                .populate({
                    path: 'updatedUsers.raisedBy',
                    select: 'lastName firstName'
                })
                .populate({
                    path: 'updatedUsers.issuedBy',
                    select: 'lastName firstName'
                })
                .populate({
                    path: 'updatedUsers.tdoBy',
                    select: 'lastName firstName'
                })
                .populate({
                    path: 'updatedUsers.approvedBy',
                    select: 'lastName firstName'
                })
                .populate({
                    path: 'updatedUsers.receivedBy',
                    select: 'lastName firstName'
                })
                .lean();

            if (mrin) {
                isMrinId = true;
            }
        } catch (err) {
            console.log("Not an MRIN ID, checking as Product ID");
        }

        // If found in MRIN, return MRIN data for editing
        if (isMrinId && mrin) {
            // Get Sale Order data
            const saleOrder = await SaleOrder.findById(mrin.saleOrderId)
                .populate("billTo", "name code")
                .populate({
                    path: "items.productId",
                    select: "name partNumber unit",
                    populate: {
                        path: "unit",
                        select: "unit_name short_name"
                    }
                })
                .lean();

            if (!saleOrder) {
                return res.status(404).json({
                    success: false,
                    message: "Associated Sale Order not found"
                });
            }

            // Get the specific product from sale order items
            const finalGoodId = mrin.finalGood?._id || mrin.finalGood;
            const saleOrderItem = saleOrder.items.find(
                item => item.productId?._id.toString() === finalGoodId?.toString()
            );

            // Get BOM data (for reference only)
            const bom = await BOM.findOne({final_good: finalGoodId})
                .populate({
                    path: "final_good",
                    select: "name partNumber description code color unit",
                    populate: {
                        path: "unit",
                        select: "unit_name short_name"
                    }
                })
                .populate({
                    path: "raw_materials.material_id",
                    select: "name partNumber description code color unit",
                    populate: {
                        path: "unit",
                        select: "unit_name short_name"
                    }
                })
                .lean();

            if (!bom) {
                return res.status(404).json({
                    success: false,
                    message: "BOM not found for this product"
                });
            }

            // Get material IDs for inventory lookup
            const materialIds = bom.raw_materials.map(
                item => item.material_id._id
            );

            // Fetch inventory records
            const inventories = await Inventory.find({
                productId: {$in: materialIds}
            }).select("productId wip stock quantity").lean();

            // Convert to map for fast lookup
            const inventoryMap = inventories.reduce((acc, inv) => {
                acc[inv.productId.toString()] = inv;
                return acc;
            }, {});

            // Get all MRINs for this sale order and product for history (excluding current)
            const mrinList = await MRIN.find({
                saleOrderId: mrin.saleOrderId,
                finalGood: finalGoodId,
                _id: {$ne: id}
            })
                .populate('saleOrderId', 'saleOrderNumber')
                .populate('finalGood', 'name code')
                .select('_id mrinNumber saleOrderId finalGood shopOrderQty isElligibleRouteCard')
                .sort({createdAt: -1});

            // Calculate total shop order quantity from previous MRINs
            const totalShopOrderQty = mrinList.reduce((sum, item) => {
                return sum + (item.shopOrderQty || 0);
            }, 0);

            // Calculate remaining quantity (ordered qty - previous MRINs)
            const orderedQty = saleOrderItem?.qty || 0;
            const remainingQty = orderedQty - totalShopOrderQty;
            const clampedRemainingQty = Math.max(0, remainingQty);

            // ── Update remainingQty for this specific product in the SaleOrder ──
            // await SaleOrder.updateOne(
            //     {
            //         _id: mrin.saleOrderId,
            //         "items.productId": finalGoodId
            //     },
            //     {
            //         $set: { "items.$.remainingQty": clampedRemainingQty }
            //     }
            // );

            // Create a map of MRIN raw materials by productId for quick lookup
            const mrinMaterialMap = new Map();
            mrin.rawMaterials?.forEach(rm => {
                const productId = rm.productId?._id?.toString() || rm.productId?.toString();
                mrinMaterialMap.set(productId, rm);
            });

            // Build response with MRIN data - using MRIN values, not BOM defaults
            const responseData = {
                _id: bom._id,
                mrinId: mrin._id,
                mrinNumber: mrin.mrinNumber,

                customer: {
                    _id: saleOrder.billTo?._id,
                    name: saleOrder.billTo?.name,
                    code: saleOrder.billTo?.code || ""
                },

                updatedUsers: mrin.updatedUsers,
                isApproved: mrin.isApproved,
                isTdo: mrin.isTdo,
                fromInsufficient: mrin.fromInsufficient,
                saleOrder_details: {
                    poNumber: saleOrder.poNumber,
                    poDate: saleOrder.poDate,
                    saleOrderId: saleOrder._id,
                    saleOrderNumber: saleOrder.saleOrderNumber,
                    saleOrderDate: saleOrder.saleOrderDate,
                    product: {
                        productId: saleOrderItem?.productId?._id,
                        name: saleOrderItem?.productId?.name,
                        unit: saleOrderItem?.productId?.unit,
                        qty: saleOrderItem?.qty,
                        rate: saleOrderItem?.rate,
                        discount: saleOrderItem?.discount,
                        tax: saleOrderItem?.tax,
                        amount: saleOrderItem?.amount
                    },
                    remainingQty: clampedRemainingQty
                },


                bom_id: bom._id,
                final_good: bom.final_good,
                status: bom.status,

                // Raw materials with MRIN issued quantities - using ACTUAL MRIN data
                raw_materials: bom.raw_materials.map(item => {
                    const materialId = item.material_id._id.toString();
                    const inventory = inventoryMap[materialId];

                    // Get the actual MRIN raw material data for this product
                    const mrinRawMaterial = mrinMaterialMap.get(materialId);

                    return {
                        material_id: item.material_id,
                        quantity: item.quantity, // BOM quantity per unit
                        supplier: item.supplier,
                        wip: mrinRawMaterial?.wip ?? inventory?.wip ?? 0,
                        inventoryqty: inventory?.quantity ?? 0,

                        // Use MRIN values if they exist, otherwise fallback to calculated
                        issuedQty: mrinRawMaterial?.issuedQty || 0,
                        excessQty: mrinRawMaterial?.excessQty || 0,
                        requiredQty: mrinRawMaterial?.requiredQty || (item.quantity * mrin.shopOrderQty),
                        grnNumbers: mrinRawMaterial?.grnNumbers || '',
                        grnId: mrinRawMaterial?.grnId || [],
                        grnDetails: mrinRawMaterial?.grnDetails || [],
                        issuedDate: mrinRawMaterial?.issuedDate || null,
                        traceability: mrinRawMaterial?.traceability || '',
                        breakdownId: mrinRawMaterial.breakdownId || ''
                    };
                }),

                // Shop order quantity from MRIN
                shopOrderQty: mrin.shopOrderQty || 0
            };

            return res.status(200).json({
                success: true,
                data: responseData,
                mrinList: mrinList,
                isEdit: true
            });
        }

        // If not found in MRIN, use the original product ID logic (for creating new MRIN)
        else {
            const productId = id; // The ID is treated as product ID

            // Validate required fields
            if (!productId || !saleOrderId) {
                return res.status(400).json({
                    success: false,
                    message: "Product ID and Sale Order ID are required"
                });
            }

            // Get Sale Order + Customer
            const saleOrder = await SaleOrder.findById(saleOrderId)
                .populate("billTo", "name code")
                .populate({
                    path: "items.productId",
                    select: "name partNumber unit",
                    populate: {
                        path: "unit",
                        select: "unit_name short_name"
                    }
                })
                .lean();

            if (!saleOrder) {
                return res.status(404).json({
                    success: false,
                    message: "Sale Order not found"
                });
            }

            // Get only required product from Sale Order items
            const saleOrderItem = saleOrder.items.find(
                item => item.productId?._id.toString() === productId
            );

            if (!saleOrderItem) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found in Sale Order"
                });
            }

            // Get BOM + deep populate
            const bom = await BOM.findOne({final_good: productId})
                .populate({
                    path: "final_good",
                    select: "name partNumber description code color unit",
                    populate: {
                        path: "unit",
                        select: "unit_name short_name"
                    }
                })
                .populate({
                    path: "raw_materials.material_id",
                    select: "name partNumber description code color unit",
                    populate: {
                        path: "unit",
                        select: "unit_name short_name"
                    }
                })
                .lean();

            if (!bom) {
                return res.status(404).json({
                    success: false,
                    message: "BOM not found for this product"
                });
            }

            const materialIds = bom.raw_materials.map(
                item => item.material_id._id
            );

            // Fetch inventory records
            const inventories = await Inventory.find({
                productId: {$in: materialIds}
            }).select("productId wip stock quantity").lean();

            // Convert to map for fast lookup
            const inventoryMap = inventories.reduce((acc, inv) => {
                acc[inv.productId.toString()] = inv;
                return acc;
            }, {});

            // Get existing MRINs for this sale order and product
            const mrinList = await MRIN.find({
                saleOrderId: saleOrderId,
                finalGood: productId
            })
                .populate('saleOrderId', 'saleOrderNumber')
                .populate('finalGood', 'name code')
                .select('_id mrinNumber updatedUsers saleOrderId finalGood shopOrderQty isApproved isElligibleRouteCard')
                .sort({createdAt: -1});

            // Calculate total shop order quantity from existing MRINs
            const totalShopOrderQty = mrinList.reduce((sum, item) => {
                return sum + (item.shopOrderQty || 0);
            }, 0);

            // Calculate remaining quantity
            const remainingQty = saleOrderItem.qty - totalShopOrderQty;
            const clampedRemainingQty = Math.max(0, remainingQty);

            // ── Update remainingQty for this specific product in the SaleOrder ──
            await SaleOrder.updateOne(
                {
                    _id: saleOrderId,
                    "items.productId": productId
                },
                {
                    $set: {"items.$.remainingQty": clampedRemainingQty}
                }
            );

            const MRINPendings = await MRIN.countDocuments({
                saleOrderId: saleOrderId,
                finalGood: productId,
                isElligibleRouteCard: false,
                pendingMRIN: "pending"
            })

            // Final response for new MRIN creation
            const responseData = {
                _id: bom._id,
                customer: {
                    _id: saleOrder.billTo?._id,
                    name: saleOrder.billTo?.name,
                    code: saleOrder.billTo?.code || ""
                },

                saleOrder_details: {
                    poNumber: saleOrder.poNumber,
                    poDate: saleOrder.poDate,
                    saleOrderId: saleOrder._id,
                    saleOrderNumber: saleOrder.saleOrderNumber,
                    saleOrderDate: saleOrder.saleOrderDate,
                    product: {
                        productId: saleOrderItem.productId?._id,
                        name: saleOrderItem.productId?.name,
                        unit: saleOrderItem.productId?.unit,
                        qty: saleOrderItem.qty,
                        rate: saleOrderItem.rate,
                        discount: saleOrderItem.discount,
                        tax: saleOrderItem.tax,
                        amount: saleOrderItem.amount
                    },
                    remainingQty: clampedRemainingQty
                },

                bom_id: bom._id,
                final_good: bom.final_good,
                status: bom.status,

                // Raw materials with inventory data
                raw_materials: bom.raw_materials.map(item => {
                    const inventory = inventoryMap[item.material_id._id.toString()];

                    return {
                        material_id: item.material_id,
                        quantity: item.quantity,
                        supplier: item.supplier,
                        wip: inventory?.wip ?? 0,
                        inventoryqty: inventory?.quantity ?? 0,
                        // Initialize empty values for new MRIN
                        issuedQty: 0,
                        excessQty: 0,
                        requiredQty: item.quantity * clampedRemainingQty,
                        grnNumbers: '',
                        grnId: [],
                        grnDetails: [],
                        issuedDate: null,
                        traceability: ''
                    };
                }),
                // Default shop order quantity from remaining quantity
                shopOrderQty: clampedRemainingQty
            };

            return res.status(200).json({
                success: true,
                data: responseData,
                mrinList: mrinList,
                isEdit: false,
                PendingMRIN: MRINPendings > 0 ? true : false,
                countMRIN: MRINPendings
            })
        }

    } catch (error) {
        console.error("getMrinDataForEdit error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const getInventoryLogGrn = async (req, res) => {
    try {
        const response = await inventoryLog.find({
            productId: req.params.id,
            availableQty: {$gt: 0}
        })
            .populate('grnId', 'grnNumber grnDate traceability')
            .lean();

        // Sort by GRN Number (001, 002, 003, ...)
        response.sort((a, b) => {
            const numA = Number(a.grnId?.grnNumber?.split('/').pop() || 0);
            const numB = Number(b.grnId?.grnNumber?.split('/').pop() || 0);

            return numA - numB; // Ascending order
        });

        res.status(200).json({
            success: true,
            data: response
        });

    } catch (err) {
        console.error('Get Inventory Log GRN Error:', err);

        res.status(500).json({
            success: false,
            message: 'Failed to fetch inventory logs',
            error: err.message
        });
    }
};

// Controller for get GRN with inventory log data
const getInventoryLogGrnHistory = async (req, res) => {
    try {
        const response = await inventoryLog.find({
            productId: req.params.id,
        })
            .populate('grnId', 'grnNumber grnDate traceability')
            .populate('quantityLogs')
            .lean();

        // Transform the data for easier frontend consumption
        const transformedData = response.map(doc => ({
            ...doc,
            // Calculate total decreased from logs
            totalDecreased: doc.quantityLogs
                .filter(log => log.newQty < log.previousQty)
                .reduce((sum, log) => sum + (log.previousQty - log.newQty), 0),
            // Get the most recent logs first
            quantityLogs: [...doc.quantityLogs].sort((a, b) =>
                new Date(b.timestamp) - new Date(a.timestamp)
            )
        }));

        res.json({data: transformedData});
    } catch (err) {
        console.error("Error fetching inventory logs:", err);
        res.status(500).json({
            success: false,
            message: 'Error fetching inventory logs',
            error: err.message
        });
    }
};

const getGrnDecreaseHistory = async (req, res) => {
    try {
        const {grnId} = req.params;

        const inventoryLogDoc = await inventoryLog.findOne({
            grnId: grnId,
        })
            .populate('grnId', 'grnNumber grnDate')
            .populate('quantityLogs')
            .lean();

        if (!inventoryLogDoc) {
            return res.status(404).json({
                success: false,
                message: 'Inventory log not found'
            });
        }

        // Filter only decrease logs and sort by timestamp
        const decreaseLogs = inventoryLogDoc.quantityLogs
            .filter(log => log.newQty < log.previousQty)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        res.json({
            success: true,
            data: {
                grnDetails: inventoryLogDoc.grnId,
                initialQty: inventoryLogDoc.initialQty,
                currentQty: inventoryLogDoc.availableQty,
                totalDecreased: decreaseLogs.reduce(
                    (sum, log) => sum + (log.previousQty - log.newQty),
                    0
                ),
                decreaseHistory: decreaseLogs
            }
        });
    } catch (error) {
        console.error('Error fetching GRN decrease history:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching GRN decrease history',
            error: error.message
        });
    }
};

//MRIN Number Generation
const generateMRIN = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
        const {
            saleOrderId,
            finalGood,
            shopOrderQty,
            bomId,
            updatedUser,
            rawMaterials
        } = req.body;
        const userId = pickUserId(updatedUser, req);
        let isApproved = true;


        /* -------------------- BASIC VALIDATION -------------------- */
        if (!saleOrderId || !finalGood || !shopOrderQty || !bomId) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({message: "Missing required fields"});
        }
        if (!Array.isArray(rawMaterials) || rawMaterials.length === 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({message: "Raw materials required"});
        }
        /* -------------------- MRIN NUMBER -------------------- */
        const mrinNumber = await generateDocId("MRIN", session);
        /* -------------------- CHECK ALL QTY EFFICIENT -------------------- */
        // OLD LOGIC: isApproved was based on issued + wip qty vs required qty
        // rawMaterials.forEach((item) => {
        //     if ((item.wip + item.issuedQty) < item.requiredQty) {
        //         isApproved = false;
        //     }
        // });

        // NEW LOGIC: isApproved is false if any raw material's inventory stock
        // is insufficient to cover the required qty (same rule used for the
        // "insufficient stock" modal on the frontend)
        const rawMaterialProductIds = rawMaterials.map((item) => item.productId);
        const inventoryRecordsForCheck = await Inventory.find({
            productId: {$in: rawMaterialProductIds}
        }).session(session);
        const inventoryQtyMap = new Map(
            inventoryRecordsForCheck.map((inv) => [inv.productId.toString(), inv.quantity || 0])
        );

        rawMaterials.forEach((item) => {
            const inventoryQty = inventoryQtyMap.get(item.productId?.toString()) || 0;
            if ((inventoryQty + (item.wip || 0)) < item.requiredQty) {
                isApproved = false;
            }
        });
        /* -------------------- SAVE MRIN -------------------- */
        const mrin = await MRIN.create([{
            mrinNumber,
            saleOrderId,
            finalGood,
            shopOrderQty,
            bomId,
            isApproved: isApproved,
            rawMaterials: rawMaterials.map(item => ({
                productId: item.productId,
                grnDetails: item.grnDetails,
                issuedQty: item.issuedQty,
                requiredQty: item.requiredQty,
                excessQty: item.excessQty || 0,
                traceability: item.traceability || '',
                wip: item.wip || 0,
                issuedDate: new Date()
            })),
            updatedUsers: {raisedBy: userId, raisedDate: new Date()}
        }], {session}).then(([doc]) => doc);
        /* -------------------- UPDATE INVENTORY -------------------- */
        for (const item of rawMaterials) {
            await Inventory.findOneAndUpdate(
                {productId: item.productId},
                {
                    wip: item.excessQty,
                },
                {session, upsert: false}
            );
        }

        /* -------------------- RECALCULATE & UPDATE remainingQty -------------------- */
        // Fetch sale order items
        const saleOrder = await SaleOrder.findById(saleOrderId).select("items").session(session);

        // For each item: remainingQty = item.qty - sum of all MRINs for that product
        const updatedRemainingQtys = await Promise.all(
            saleOrder.items.map(async (item) => {
                const mrinsForItem = await MRIN.find({
                    saleOrderId,
                    finalGood: item.productId
                }).select("shopOrderQty").session(session);

                const totalShopOrderQty = mrinsForItem.reduce(
                    (sum, m) => sum + (m.shopOrderQty || 0), 0
                );

                const remainingQty = Math.max(0, item.qty - totalShopOrderQty);

                // Update this specific item's remainingQty in the DB
                await SaleOrder.updateOne(
                    {_id: saleOrderId, "items.productId": item.productId},
                    {$set: {"items.$.remainingQty": remainingQty}},
                    {session}
                );

                return remainingQty;
            })
        );

        /* -------------------- UPDATE SALE ORDER FLAGS -------------------- */

        // mrinCompleted = true only if every item's remainingQty is 0
        const mrinCompleted = updatedRemainingQtys.every((remainingQty) => remainingQty === 0);

        await SaleOrder.findByIdAndUpdate(
            saleOrderId,
            {
                $set: {
                    isEligibleMRIN: true,
                    mrinCompleted: mrinCompleted
                }
            },
            {session}
        );

        await session.commitTransaction();
        session.endSession();

        /* -------------------- SUCCESS -------------------- */
        return res.status(201).json({
            message: "MRIN created & inventory updated successfully",
            data: mrin,
            mrinCompleted
        });

    } catch (error) {
        await session.abortTransaction();
        session.endSession();

        console.error("MRIN ERROR:", error);
        return res.status(500).json({
            message: "Failed to generate MRIN",
            error: error.message
        });
    }
};
// Update MRIN
const updateMrin = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
        const {id} = req.params;
        const updateData = req.body;
        // Sent only by the Issue screen; a plain MRIN edit must not mark it issued
        const isIssue = req.body.isIssue === true;
        const userId = req.user;

        const existingMrin = await MRIN.findById(id);

        if (!existingMrin) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "MRIN not found"
            });
        }

        const relatedMrins = await MRIN.find({
            saleOrderId: existingMrin.saleOrderId,
            finalGood: existingMrin.finalGood
        })
            .sort({createdAt: 1})
            .select("_id isElligibleRouteCard createdAt");

        const currentIndex = relatedMrins.findIndex(
            mrin => mrin._id.toString() === id
        );

        const hasCompletedNextMrin = relatedMrins
            .slice(currentIndex + 1)
            .some(mrin => mrin.isElligibleRouteCard);

        // isApproved (the TDO/stock-sufficiency decision) is decided once at
        // Raise time (generateMRIN) and can be overridden by the manual TDO
        // approval (approveMRIN). The Issue step only records what was
        // actually issued from selected GRNs — it must not re-run the stock
        // check and flip a TDO-approved MRIN back into the TDO queue.

        const updatePayload = {
            saleOrderId: updateData.saleOrderId,
            finalGood: updateData.finalGood,
            shopOrderQty: updateData.shopOrderQty,
            bomId: updateData.bomId?._id || updateData.bomId,
            rawMaterials: updateData.rawMaterials.map(material => ({
                productId: material.productId,
                grnNumbers: material.grnNumbers || '',
                grnId: material.grnId || [],
                grnDetails: (material.grnDetails || []).map(detail => ({
                    grnId: detail.grnId,
                    issuedQty: detail.issuedQty,
                    breakdownId: detail.breakdownId
                })),
                traceability: material.traceability || '',
                excessQty: material.excessQty || 0,
                issuedQty: material.issuedQty || 0,
                issuedDate: material.issuedDate || new Date(),
                requiredQty: material.requiredQty || 0,
                wip: material.wip || 0
            })),
            updatedBy: userId,
            updatedAt: new Date()
        };

        if (isIssue) {
            updatePayload['updatedUsers.issuedBy'] = pickUserId(updateData.issuedBy, req);
            updatePayload['updatedUsers.issuedDate'] = new Date();
        } else if (mongoose.Types.ObjectId.isValid(updateData.updatedUser)) {
            // User picked on the MRIN edit screen
            updatePayload['updatedUsers.raisedBy'] = updateData.updatedUser;
        }

        if (updateData.mrinNumber) {
            updatePayload.mrinNumber = updateData.mrinNumber;
        }
        const updatedMrin = await MRIN.findByIdAndUpdate(id, updatePayload, {new: true, session});

        if (!updatedMrin) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "Failed to update MRIN"
            });
        }


        // WIP is one pool per raw material shared by every MRIN. Move it only by what this
        // edit changes: a row takes `wip` from the pool and leaves `excessQty` in it.
        // Overwriting it with this MRIN's excess would wipe out later MRINs' effect.
        const wipDelta = new Map();
        const addContribution = (rows, sign) => (rows || []).forEach(row => {
            const key = String(row.productId?._id || row.productId);
            const contribution = (Number(row.excessQty) || 0) - (Number(row.wip) || 0);
            wipDelta.set(key, (wipDelta.get(key) || 0) + sign * contribution);
        });
        addContribution(existingMrin.rawMaterials, -1);
        addContribution(updatePayload.rawMaterials, 1);

        const shiftedWip = (inventory) =>
            Math.max(0, round4((inventory.wip || 0) + (wipDelta.get(String(inventory.productId)) || 0)));

        // Update inventory
        for (const item of updateData.rawMaterials) {
            const lastGrn = item.grnDetails?.at(-1);

            const inventory = await Inventory.findOne({productId: item.productId}).session(session);
            if (!inventory) continue;

            const update = {
                $set: {
                    wip: shiftedWip(inventory)
                }
            };

            // Only update lastGrn if no next MRIN has reached Route Card
            if (!hasCompletedNextMrin) {

                update.$set.lastGrn = lastGrn?.grnId || inventory.lastGrn;

                if (inventory.lastGrn) {
                    update.$push = {
                        lastGrnHistory: {
                            grnId: inventory.lastGrn,
                            changedAt: new Date(),
                            changedBy: userId
                        }
                    };
                }
            }

            await Inventory.findByIdAndUpdate(inventory._id, update, {session});
        }

        // Raw materials dropped from this MRIN by the edit give back what they took
        const editedProductIds = new Set(updateData.rawMaterials.map(item => String(item.productId?._id || item.productId)));
        for (const [productId, delta] of wipDelta) {
            if (editedProductIds.has(productId) || !delta) continue;
            const inventory = await Inventory.findOne({productId}).session(session);
            if (inventory) {
                await Inventory.findByIdAndUpdate(inventory._id, {$set: {wip: shiftedWip(inventory)}}, {session});
            }
        }


        /* -------------------- RECALCULATE remainingQty & mrinCompleted -------------------- */
        const saleOrderId = updateData.saleOrderId;
        const saleOrder = await SaleOrder.findById(saleOrderId).select("items").lean();

        const updatedRemainingQtys = await Promise.all(
            saleOrder.items.map(async (item) => {
                const mrinsForItem = await MRIN.find({
                    saleOrderId,
                    finalGood: item.productId
                }).select("shopOrderQty").lean();

                const totalShopOrderQty = mrinsForItem.reduce(
                    (sum, m) => sum + (m.shopOrderQty || 0), 0
                );

                const remainingQty = Math.max(0, item.qty - totalShopOrderQty);

                await SaleOrder.updateOne(
                    {_id: saleOrderId, "items.productId": item.productId},
                    {$set: {"items.$.remainingQty": remainingQty}},
                    {session}
                );

                return remainingQty;
            })
        );

        const mrinCompleted = updatedRemainingQtys.every((qty) => qty === 0);

        await SaleOrder.findByIdAndUpdate(saleOrderId, {
            $set: {
                isEligibleMRIN: true,
                mrinCompleted
            }
        },
            {session}
        );
        /* ----------------------------------------------------------------- */

        const populatedMrin = await MRIN.findById(updatedMrin._id).session(session)
            .populate('saleOrderId')
            .populate('finalGood', 'name code description')
            .populate({path: 'bomId', select: '_id bom_id'})
            .populate({
                path: 'rawMaterials.productId',
                model: 'Product',
                select: 'name description code color unit'
            })
            .populate({
                path: 'rawMaterials.grnDetails.grnId',
                model: 'Grn',
                select: '_id grnNumber grnDate traceability'
            })
            .lean();

        await session.commitTransaction();
        session.endSession();

        res.status(200).json({
            success: true,
            message: "MRIN updated successfully",
            data: populatedMrin,
            mrinCompleted              // ← expose it in the response too
        });

    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.error("Update MRIN Error:", error);
        res.status(500).json({
            success: false,
            message: "Server Error",
            error: error.message
        });
    }
};

const getAllProductionMRIN = async (req, res) => {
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
        const matchQuery = {isReceived: true};

        if (status) {
            matchQuery.status = status;
        }

        if (startDate || endDate) {
            matchQuery.createdAt = {};
            if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
            if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
        }

        pipeline.push({$match: matchQuery});

        // ---------------------------
        // Lookup SaleOrder
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'saleorders',
                localField: 'saleOrderId',
                foreignField: '_id',
                as: 'saleOrder'
            }
        });

        pipeline.push({
            $unwind: {
                path: '$saleOrder',
                preserveNullAndEmptyArrays: true
            }
        });

        // ---------------------------
        // Lookup Final Good (Product)
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: "products", // change if your collection name is different
                localField: "finalGood",
                foreignField: "_id",
                as: "finalGood"
            }
        });

        pipeline.push({
            $unwind: {
                path: "$finalGood",
                preserveNullAndEmptyArrays: true
            }
        });

        // ---------------------------
        // Lookup Customer (billTo)
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'customers',
                localField: 'saleOrder.billTo',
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
        // Search Logic (SAFE)
        // ---------------------------
        if (search) {
            const searchRegex = new RegExp(search, 'i');
            const orConditions = [
                {poNumber: searchRegex},
                {indentNumber: searchRegex},
                {'items.name': searchRegex},
                {'billTo.name': searchRegex},
                {'saleOrder.saleOrderNumber': searchRegex},
            ];

            //  numeric search ONLY if search is a number
            if (!isNaN(search)) {
                orConditions.push({mrinNumber: Number(search)});
            }

            pipeline.push({
                $match: {$or: orConditions}
            });
        }

        // ---------------------------
        // Count
        // ---------------------------
        const countPipeline = [...pipeline, {$count: 'total'}];
        const countResult = await MRIN.aggregate(countPipeline);
        const total = countResult[0]?.total || 0;

        // ---------------------------
        // Pagination & Sort
        // ---------------------------
        pipeline.push(
            // MRIN number descending (e.g. NWHT/MRIN/26-27/012 before .../011)
            {$sort: {mrinNumber: -1, _id: -1}},
            {$skip: skip},
            {$limit: Number(limit)}
        );

        // numericOrdering compares digit runs as numbers, so ".../1000" sorts above ".../999"
        // and FY "26-27" above "25-26", even though mrinNumber is stored as a string
        const mrins = await MRIN.aggregate(pipeline).collation({locale: "en", numericOrdering: true});

        // ---------------------------
        // Format Response
        // ---------------------------
        const formatDate = (date) => {
            if (!date) return null;
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}, ${d.toLocaleString('default', {month: 'short'})
                } ${d.getFullYear()}`;
        };

        const formattedMrins = mrins.map((mrin) => ({
            id: mrin._id,
            mrinNumber: mrin.mrinNumber,
            finalGood: mrin.finalGood
                ? {
                    id: mrin.finalGood._id,
                    code: mrin.finalGood.code || null,
                    name: mrin.finalGood.name || null,
                }
                : null,
            saleOrderNumber: mrin.saleOrder?.saleOrderNumber || null,
            billTo: mrin.billTo ? {
                id: mrin.billTo._id,
                code: mrin.billTo.code || null,
                name: mrin.billTo.name,
                email: mrin.billTo.email || null,
                phone: mrin.billTo.phone || null,
                // image: mrin.billTo.image
                //     ? `${baseUrl}${mrin.billTo.image.replace(/\\/g, '/')}`
                //     : '',
                image: mrin.billTo.image
                    ? getImageUrl(mrin.billTo.image)
                    : '',
                billingAddress: mrin.billTo.billingAddress || null
            } : null,
            isApproved: mrin.isApproved,
            isEdit: mrin.isEdit,
            fromInsufficient: mrin.fromInsufficient,
            createdAt: formatDate(mrin.createdAt),
            updatedAt: formatDate(mrin.updatedAt),
            itemsCount: mrin.items?.length || 0,
            isElligibleRouteCard: mrin.isElligibleRouteCard
        }));

        res.status(200).json({
            success: true,
            message: 'MRIN retrieved successfully',
            data: {
                mrins: formattedMrins,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (err) {
        console.error('List MRIN error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching MRIN',
            error: err.message
        });
    }
};

const getAllApprovalMRIN = async (req, res) => {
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
        // Show MRINs still awaiting TDO approval, plus ones already
        // TDO-approved (isTdo: true) so they stay visible here as
        // "completed" instead of disappearing once isApproved flips true.
        const matchQuery = {$or: [{isApproved: false}, {isTdo: true}]};

        if (status) {
            matchQuery.status = status;
        }

        if (startDate || endDate) {
            matchQuery.createdAt = {};
            if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
            if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
        }

        pipeline.push({$match: matchQuery});

        // ---------------------------
        // Lookup SaleOrder
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'saleorders',
                localField: 'saleOrderId',
                foreignField: '_id',
                as: 'saleOrder'
            }
        });

        pipeline.push({
            $unwind: {
                path: '$saleOrder',
                preserveNullAndEmptyArrays: true
            }
        });

        // ---------------------------
        // Lookup Customer (billTo)
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'customers',
                localField: 'saleOrder.billTo',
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
        // Lookup Final Good (Product)
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: "products", // Change if your collection name is different
                localField: "finalGood",
                foreignField: "_id",
                as: "finalGood"
            }
        });

        pipeline.push({
            $unwind: {
                path: "$finalGood",
                preserveNullAndEmptyArrays: true
            }
        });

        // ---------------------------
        // Search (SAFE)
        // ---------------------------
        if (search) {
            const searchRegex = new RegExp(search, 'i');

            const orConditions = [
                {'saleOrder.saleOrderNumber': searchRegex}, //  sale order
                {poNumber: searchRegex},
                {indentNumber: searchRegex},
                {'items.name': searchRegex},
                {'billTo.name': searchRegex}
            ];

            // numeric MRIN search
            if (!isNaN(search)) {
                orConditions.push({mrinNumber: Number(search)});
            }

            pipeline.push({
                $match: {$or: orConditions}
            });
        }

        // ---------------------------
        // Count
        // ---------------------------
        const countPipeline = [...pipeline, {$count: 'total'}];
        const countResult = await MRIN.aggregate(countPipeline);
        const total = countResult[0]?.total || 0;

        // ---------------------------
        // Pagination & Sort
        // ---------------------------
        pipeline.push(
            // Sale order number descending (newest sale order first), then newest MRIN first
            {$sort: {'saleOrder.createdAt': -1, createdAt: -1, _id: -1}},
            {$skip: skip},
            {$limit: Number(limit)}
        );

        const mrins = await MRIN.aggregate(pipeline);

        // ---------------------------
        // Format Response
        // ---------------------------
        const formatDate = (date) => {
            if (!date) return null;
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}, ${d.toLocaleString('default', {month: 'short'})
                } ${d.getFullYear()}`;
        };

        const formattedMrins = mrins.map((mrin) => ({
            id: mrin._id,
            mrinNumber: mrin.mrinNumber,
            saleOrderNumber: mrin.saleOrder?.saleOrderNumber || null,
            finalGood: mrin.finalGood
                ? {
                    id: mrin.finalGood._id,
                    code: mrin.finalGood.code || null,
                    name: mrin.finalGood.name || null,

                }
                : null,
            billTo: mrin.billTo ? {
                id: mrin.billTo._id,
                name: mrin.billTo.name,
                code: mrin.billTo.code || null,
                email: mrin.billTo.email || null,
                phone: mrin.billTo.phone || null,
                // image: mrin.billTo.image
                //     ? `${baseUrl}${mrin.billTo.image.replace(/\\/g, '/')}`
                //     : '',
                image: mrin.billTo.image
                    ? getImageUrl(mrin.billTo.image)
                    : '',
                billingAddress: mrin.billTo.billingAddress || null
            } : null,
            isApproved: mrin.isApproved,
            isTdo: mrin.isTdo || false,
            status: mrin.isApproved ? 'Completed' : 'Pending',
            isEdit: mrin.isEdit,
            createdAt: formatDate(mrin.createdAt),
            updatedAt: formatDate(mrin.updatedAt),
            itemsCount: mrin.items?.length || 0
        }));

        res.status(200).json({
            success: true,
            message: 'MRIN retrieved successfully',
            data: {
                mrins: formattedMrins,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (err) {
        console.error('List MRIN error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching MRIN',
            error: err.message
        });
    }
};

// MRINs that have cleared approval (raised with sufficient stock, or TDO-approved)
// but have not been issued yet — this is the queue for the "MRIN Issue" screen.
const getAllIssueMRIN = async (req, res) => {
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
        const matchQuery = {isApproved: true, 'updatedUsers.issuedBy': null};

        if (status) {
            matchQuery.status = status;
        }

        if (startDate || endDate) {
            matchQuery.createdAt = {};
            if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
            if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
        }

        pipeline.push({$match: matchQuery});

        // ---------------------------
        // Lookup SaleOrder
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'saleorders',
                localField: 'saleOrderId',
                foreignField: '_id',
                as: 'saleOrder'
            }
        });

        pipeline.push({
            $unwind: {
                path: '$saleOrder',
                preserveNullAndEmptyArrays: true
            }
        });

        // ---------------------------
        // Lookup Customer (billTo)
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'customers',
                localField: 'saleOrder.billTo',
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
        // Lookup Final Good (Product)
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: "products", // Change if your collection name is different
                localField: "finalGood",
                foreignField: "_id",
                as: "finalGood"
            }
        });

        pipeline.push({
            $unwind: {
                path: "$finalGood",
                preserveNullAndEmptyArrays: true
            }
        });

        // ---------------------------
        // Search (SAFE)
        // ---------------------------
        if (search) {
            const searchRegex = new RegExp(search, 'i');

            const orConditions = [
                {'saleOrder.saleOrderNumber': searchRegex}, //  sale order
                {poNumber: searchRegex},
                {indentNumber: searchRegex},
                {'items.name': searchRegex},
                {'billTo.name': searchRegex}
            ];

            // numeric MRIN search
            if (!isNaN(search)) {
                orConditions.push({mrinNumber: Number(search)});
            }

            pipeline.push({
                $match: {$or: orConditions}
            });
        }

        // ---------------------------
        // Count
        // ---------------------------
        const countPipeline = [...pipeline, {$count: 'total'}];
        const countResult = await MRIN.aggregate(countPipeline);
        const total = countResult[0]?.total || 0;

        // ---------------------------
        // Pagination & Sort
        // ---------------------------
        pipeline.push(
            // Sale order number descending (newest sale order first), then newest MRIN first
            {$sort: {'saleOrder.createdAt': -1, createdAt: -1, _id: -1}},
            {$skip: skip},
            {$limit: Number(limit)}
        );

        const mrins = await MRIN.aggregate(pipeline);
        console.log("MINR",mrins)

        // ---------------------------
        // Format Response
        // ---------------------------
        const formatDate = (date) => {
            if (!date) return null;
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}, ${d.toLocaleString('default', {month: 'short'})
                } ${d.getFullYear()}`;
        };

        const formattedMrins = mrins.map((mrin) => ({
            id: mrin._id,
            mrinNumber: mrin.mrinNumber,
            saleOrderNumber: mrin.saleOrder?.saleOrderNumber || null,
            finalGood: mrin.finalGood
                ? {
                    id: mrin.finalGood._id,
                    code: mrin.finalGood.code || null,
                    name: mrin.finalGood.name || null,

                }
                : null,
            billTo: mrin.billTo ? {
                id: mrin.billTo._id,
                name: mrin.billTo.name,
                code: mrin.billTo.code || null,
                email: mrin.billTo.email || null,
                phone: mrin.billTo.phone || null,
                image: mrin.billTo.image
                    ? getImageUrl(mrin.billTo.image)
                    : '',
                billingAddress: mrin.billTo.billingAddress || null
            } : null,
            isApproved: mrin.isApproved,
            isEdit: mrin.isEdit,
            createdAt: formatDate(mrin.createdAt),
            updatedAt: formatDate(mrin.updatedAt),
            itemsCount: mrin.items?.length || 0
        }));

        res.status(200).json({
            success: true,
            message: 'MRIN retrieved successfully',
            data: {
                mrins: formattedMrins,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (err) {
        console.error('List Issue MRIN error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching MRIN',
            error: err.message
        });
    }
};

const getMrinDataById = async (req, res) => {
    try {
        const {id} = req.params;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "MRIN ID is required"
            });
        }

        // Find MRIN by ID with all necessary populations
        const mrin = await MRIN.findById(id)
            .populate({
                path: 'saleOrderId',
                populate: {
                    path: 'billTo',
                    select: 'name code email phone'
                }
            })
            .populate({
                path: 'finalGood',
                select: 'name partNumber description code color unit',
                populate: {
                    path: 'unit',
                    select: 'unit_name short_name'
                }
            })
            .populate({
                path: 'bomId',
                select: '_id bom_id'
            })
            .populate({
                path: 'rawMaterials.productId',
                model: 'Product',
                select: 'name partNumber description code color unit',
                populate: {
                    path: 'unit',
                    select: 'unit_name short_name'
                }
            })
            .populate({
                path: 'rawMaterials.grnDetails.grnId',
                model: 'Grn',
                select: '_id grnNumber grnDate traceability'
            })
            .populate('updatedUsers.raisedBy', 'firstName lastName')
            .populate('updatedUsers.issuedBy', 'firstName lastName')
            .populate('updatedUsers.tdoBy', 'firstName lastName')
            .populate('updatedUsers.approvedBy', 'firstName lastName')
            .populate('updatedUsers.receivedBy', 'firstName lastName')
            .lean();

        if (!mrin) {
            return res.status(404).json({
                success: false,
                message: "MRIN not found"
            });
        }

        // Get sale order details for additional information
        let saleOrderDetails = null;
        let customerInfo = null;

        if (mrin.saleOrderId) {
            const saleOrder = await SaleOrder.findById(mrin.saleOrderId)
                .populate('billTo', 'name code email phone')
                .lean();

            if (saleOrder) {
                customerInfo = saleOrder.billTo || null;

                // Find the specific product in sale order items
                const saleOrderItem = saleOrder.items?.find(
                    item => item.productId?.toString() === mrin.finalGood?._id?.toString()
                );

                saleOrderDetails = {
                    poNumber: saleOrder.poNumber || '',
                    poDate: saleOrder.poDate,
                    saleOrderNumber: saleOrder.saleOrderNumber,
                    saleOrderDate: saleOrder.saleOrderDate,
                    product: saleOrderItem ? {
                        productId: saleOrderItem.productId,
                        name: saleOrderItem.productId?.name,
                        qty: saleOrderItem.qty,
                        rate: saleOrderItem.rate,
                        amount: saleOrderItem.amount
                    } : null,
                    remainingQty: saleOrderItem?.qty || 0 // You might want to calculate this properly
                };
            }
        }

        // Get BOM details if available
        let bomDetails = null;
        let rawMaterialsWithBomData = [];

        if (mrin.bomId) {
            const bom = await BOM.findById(mrin.bomId)
                .populate({
                    path: "raw_materials.material_id",
                    select: "name partNumber description code color unit",
                    populate: {
                        path: "unit",
                        select: "unit_name short_name"
                    }
                })
                // .populate({
                //     path: "raw_materials.supplier",
                //     select: "firstName lastName companyName email phone"
                // })
                .lean();

            if (bom) {
                bomDetails = {
                    _id: bom._id,
                    bom_id: bom.bom_id
                };

                // Create a map of BOM materials with supplier info
                const bomMaterialMap = new Map();
                bom.raw_materials?.forEach(bomItem => {
                    if (bomItem.material_id?._id) {
                        bomMaterialMap.set(bomItem.material_id._id.toString(), {
                            supplier: bomItem.supplier,
                            quantity: bomItem.quantity
                        });
                    }
                });

                // Format raw materials by combining MRIN data with BOM supplier info
                rawMaterialsWithBomData = mrin.rawMaterials.map(material => {
                    const productId = material.productId?._id?.toString() ||
                        material.productId?.toString();

                    // Get supplier from BOM data if available
                    const bomData = bomMaterialMap.get(productId) || {};

                    // Format supplier - either from BOM or create default
                    let supplier = null;
                    if (bomData.supplier) {
                        supplier = {
                            _id: bomData.supplier._id,
                            name: bomData.supplier.companyName ||
                                `${bomData.supplier.firstName || ''} ${bomData.supplier.lastName || ''}`.trim() ||
                                'Unknown'
                        };
                    }

                    // Get material details
                    const materialDetails = material.productId || {};

                    // Format GRN details
                    const grnDetails = (material.grnDetails || []).map(detail => ({
                        grnId: detail.grnId?._id || detail.grnId,
                        grnNumber: detail.grnId?.grnNumber || '',
                        grnDate: detail.grnId?.grnDate,
                        traceability: detail.grnId?.traceability || '',
                        issuedQty: detail.issuedQty || 0,
                        breakdownId: detail.breakdownId || ''
                    }));

                    return {
                        material_id: {
                            _id: materialDetails._id,
                            name: materialDetails.name,
                            partNumber: materialDetails.partNumber,
                            description: materialDetails.description,
                            code: materialDetails.code,
                            color: materialDetails.color,
                            unit: materialDetails.unit
                        },
                        quantity: bomData.quantity || material.quantity || 0,
                        supplier: supplier,
                        wip: material.wip || 0,
                        issuedQty: material.issuedQty || 0,
                        excessQty: material.excessQty || 0,
                        requiredQty: material.requiredQty || 0,
                        grnNumbers: material.grnNumbers || '',
                        grnId: material.grnId || [],
                        grnDetails: grnDetails,
                        issuedDate: material.issuedDate,
                        traceability: material.traceability || '',
                        bomQuantity: bomData.quantity || material.quantity || 0
                    };
                });
            }
        } else {
            // If no BOM found, format without supplier info
            rawMaterialsWithBomData = mrin.rawMaterials.map(material => {
                const materialDetails = material.productId || {};

                const grnDetails = (material.grnDetails || []).map(detail => ({
                    grnId: detail.grnId?._id || detail.grnId,
                    grnNumber: detail.grnId?.grnNumber || '',
                    grnDate: detail.grnId?.grnDate,
                    traceability: detail.grnId?.traceability || '',
                    issuedQty: detail.issuedQty || 0
                }));

                return {
                    material_id: {
                        _id: materialDetails._id,
                        name: materialDetails.name,
                        partNumber: materialDetails.partNumber,
                        description: materialDetails.description,
                        code: materialDetails.code,
                        color: materialDetails.color,
                        unit: materialDetails.unit
                    },
                    quantity: material.quantity || 0,
                    supplier: null,
                    wip: material.wip || 0,
                    issuedQty: material.issuedQty || 0,
                    excessQty: material.excessQty || 0,
                    requiredQty: material.requiredQty || 0,
                    grnNumbers: material.grnNumbers || '',
                    grnId: material.grnId || [],
                    grnDetails: grnDetails,
                    issuedDate: material.issuedDate,
                    traceability: material.traceability || '',
                    bomQuantity: material.quantity || 0
                };
            });
        }

        // Construct the response
        const responseData = {
            _id: mrin._id,
            mrinNumber: mrin.mrinNumber,
            saleOrderId: mrin.saleOrderId,
            finalGood: mrin.finalGood,
            shopOrderQty: mrin.shopOrderQty,
            bomId: bomDetails || mrin.bomId,
            raw_materials: rawMaterialsWithBomData,
            isApproved: mrin.isApproved,
            createdAt: mrin.createdAt,
            updatedAt: mrin.updatedAt,

            // Additional details for display
            customer: customerInfo,
            saleOrder_details: saleOrderDetails,
            isElligibleRouteCard: mrin.isElligibleRouteCard,
            isReceived: mrin.isReceived,
            isTdo: mrin.isTdo,
            fromInsufficient: mrin.fromInsufficient,
            updatedUsers: mrin.updatedUsers

        };

        return res.status(200).json({
            success: true,
            data: responseData,
            message: "MRIN data retrieved successfully"
        });

    } catch (error) {
        console.error("Error in getMRINViewById:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};

const approveMRIN = async (req, res) => {
    try {
        const mrinId = req.params.id;
        const userId = pickUserId(req.body?.approvedUser, req);

        if (!mrinId) {
            return res.status(400).json({
                success: false,
                message: "MRIN id is required"
            });
        };

        const updatedMRIN = await MRIN.findByIdAndUpdate(
            mrinId,
            {
                isApproved: true,
                fromInsufficient: true,
                isTdo: true,
                'updatedUsers.tdoBy': userId,
                'updatedUsers.tdoDate': new Date()
            },
            {new: true}
        );

        if (!updatedMRIN) {
            return res.status(404).json({
                success: false,
                message: "MRIN not found"
            });
        };

        return res.status(200).json({
            success: true,
            message: "MRIN approved successfully",
            data: updatedMRIN
        });

    } catch (error) {
        console.error('Approve MRIN error:', error);
        res.status(500).json({
            success: false,
            message: 'Error approving MRIN',
            error: error.message
        });
    }
}

const receivedMRIN = async (req, res) => {
    try {
        const mrinId = req.params.id;
        const userId = pickUserId(req.body?.approvedUser, req);

        if (!mrinId) {
            return res.status(400).json({
                success: false,
                message: "MRIN id is required"
            });
        };

        const mrins = await MRIN.findById(mrinId);

        for (const material of mrins.rawMaterials) {
            /* Update GRN stock and create logs */
            for (const grn of material.grnDetails) {
                // Find the inventory log document
                const inventoryLogDoc = await inventoryLog.findOne({
                    productId: material.productId,
                    grnId: grn.grnId,
                    breakdownId: grn.breakdownId
                });

                if (!inventoryLogDoc) {
                    return res.status(400).json({
                        message: `Inventory log not found for product ${material.productId} and GRN ${grn.grnId}`
                    });
                }

                // Store the previous quantity
                const previousQty = inventoryLogDoc.availableQty;
                const decreasedQty = grn.issuedQty;
                const newQty = previousQty - decreasedQty;

                // Add log entry to the quantityLogs array
                inventoryLogDoc.quantityLogs.push({
                    previousQty: previousQty,
                    newQty: newQty,
                    changedQty: decreasedQty,
                    mrinId: mrinId,
                    note: `Stock decreased from MRIN`,
                    referenceNo: mrins.mrinNumber,
                    timestamp: new Date()
                });

                // Update the current available quantity
                inventoryLogDoc.availableQty = newQty;

                // Save the document
                await inventoryLogDoc.save();

                // ADD PRODUCT INVENTORY LOG
                const product = await Product.findById(material.productId);

                if (product) {

                    const lastLog =
                        product.inventoryLogs.length > 0
                            ? product.inventoryLogs[product.inventoryLogs.length - 1]
                            : null;

                    const previousBalance = lastLog ? lastLog.balanceStock : 0;

                    const newBalance = Number(previousBalance) - Number(grn.issuedQty)

                    product.inventoryLogs.push({
                        date: new Date(),
                        referenceNo: `MRIN-${mrins.mrinNumber}`,
                        openingStock: grn.issuedQty,
                        balanceStock: newBalance,
                        wipStock: material.excessQty,
                        signType: "decrease"
                    });

                    await product.save();
                }
            }

            /* Update main inventory */
            const inventory = await Inventory.findOne({
                productId: material.productId
            });

            if (!inventory) {
                return res.status(400).json({
                    message: `Inventory not found for product ${material.productId}`
                });
            }

            inventory.quantity -= material.issuedQty;
            await inventory.save();

            if (material.excessQty > 0) {
                const updateLastMRIN = await Inventory.findOneAndUpdate({productId: material.productId}, {$set: {lastMRIN: mrins._id}})
            }

        }

        // Update MRIN flag after stock update
        await MRIN.findByIdAndUpdate(
            mrinId,
            {
                isElligibleRouteCard: true,
                pendingMRIN: "completed",
                testingFlow: "pending",
                'updatedUsers.approvedBy': userId,
                'updatedUsers.approvedDate': new Date()
            }
        );

        return res.status(200).json({
            success: true,
            message: "MRIN approved successfully",
        });

    } catch (error) {
        console.error('Approve MRIN error:', error);
        res.status(500).json({
            success: false,
            message: 'Error approving MRIN',
            error: error.message
        });
    }
};

const getRecentMRINsWithSearch = async (req, res) => {
    try {
        const {search = '', limit = 50} = req.query;
        const numLimit = parseInt(limit);

        // Build query
        const query = {
            pendingMRIN: "pending"
        };

        // Add filters
        if (search) {
            query.$or = [
                {mrinNumber: {$regex: search, $options: 'i'}},
            ];
        }

        // Get all matching customers without pagination
        const mrins = await MRIN.find(query, {mrinNumber: 1, _id: 1})
            .sort({createdAt: -1})
            .limit(numLimit);

        const formattedMrins = mrins.map(m => ({
            id: m._id,
            mrinNumber: m.mrinNumber
        }));

        res.status(200).json({
            success: true,
            message: 'MRIN fetched successfully',
            data: formattedMrins
        });
    } catch (err) {
        console.error('Error fetching MRIN:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching MRIN',
            error: err.message
        });
    }
};


const deleteMRIN = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const mrinId = req.params.id;

        /* -------------------- FIND MRIN -------------------- */
        const mrin = await MRIN.findById(mrinId)
            .session(session)
            .lean();

        if (!mrin) {
            return res.status(404).json({message: "MRIN not found"});
        }

        const {saleOrderId, finalGood} = mrin;

        /* -------------------- CHECK NEXT MRIN STATUS -------------------- */
        const relatedMrins = await MRIN.find({
            saleOrderId,
            finalGood
        })
            .sort({createdAt: 1, _id: 1})
            .select("_id isElligibleRouteCard rawMaterials")
            .session(session);

        const currentIndex = relatedMrins.findIndex(
            item => item._id.toString() === mrinId
        );

        const hasCompletedNextMrin = relatedMrins
            .slice(currentIndex + 1)
            .some(item => item.isElligibleRouteCard);

        /* -------------------- DELETE MRIN -------------------- */
        await MRIN.findByIdAndDelete(mrinId).session(session);

        /* -------------------- INVENTORY ROLLBACK -------------------- */
        if (!hasCompletedNextMrin) {

            for (const deletedMaterial of mrin.rawMaterials) {

                const inventory = await Inventory.findOne({
                    productId: deletedMaterial.productId
                }).session(session);

                if (!inventory) continue;

                // Give back only what this MRIN did to the shared WIP pool (it took `wip` and
                // left `excessQty`), so later MRINs of other sale orders keep their effect
                const restoredWip = Math.max(0, round4(
                    (inventory.wip || 0) - ((deletedMaterial.excessQty || 0) - (deletedMaterial.wip || 0))
                ));

                // get remaining MRIN chain for this product
                const mrins = await MRIN.find({
                    saleOrderId,
                    finalGood,
                    "rawMaterials.productId": deletedMaterial.productId
                })
                    .sort({createdAt: 1, _id: 1})
                    .session(session)
                    .lean();

                const last = mrins[mrins.length - 1];

                if (!last) {
                    // -------------------- NO MRIN LEFT --------------------
                    const history = inventory.lastGrnHistory || [];

                    const previousLastGrn =
                        history.length > 0
                            ? history[history.length - 1].grnId
                            : null;

                    if (history.length > 0) history.pop();

                    await Inventory.findByIdAndUpdate(
                        inventory._id,
                        {
                            $set: {
                                wip: restoredWip,
                                lastGrn: previousLastGrn,
                                lastGrnHistory: history
                            }
                        },
                        {session}
                    );

                    continue;
                }

                // -------------------- RESTORE FROM LAST MRIN --------------------
                const latestMaterial = last.rawMaterials.find(
                    rm =>
                        rm.productId.toString() ===
                        deletedMaterial.productId.toString()
                );

                if (!latestMaterial) continue;

                const latestLastGrn =
                    latestMaterial.grnDetails?.length
                        ? latestMaterial.grnDetails.at(-1).grnId
                        : null;

                const history = inventory.lastGrnHistory || [];
                if (history.length > 0) history.pop();

                await Inventory.findByIdAndUpdate(
                    inventory._id,
                    {
                        $set: {
                            wip: restoredWip,
                            lastGrn: latestLastGrn,
                            lastGrnHistory: history
                        }
                    },
                    {session}
                );
            }
        }

        /* -------------------- RECALCULATE REMAINING QTY -------------------- */
        const saleOrder = await SaleOrder.findById(saleOrderId)
            .select("items")
            .session(session)
            .lean();

        if (!saleOrder) throw new Error("Sale order not found");

        const targetItem = saleOrder.items.find(
            item => item.productId.toString() === finalGood.toString()
        );

        if (!targetItem) throw new Error("Product not found in sale order");

        const mrinsForProduct = await MRIN.find({
            saleOrderId,
            finalGood
        })
            .select("shopOrderQty")
            .session(session)
            .lean();

        const totalShopOrderQty = mrinsForProduct.reduce(
            (sum, m) => sum + (m.shopOrderQty || 0),
            0
        );

        const remainingQty = Math.max(0, targetItem.qty - totalShopOrderQty);

        await SaleOrder.updateOne(
            {
                _id: saleOrderId,
                "items.productId": finalGood
            },
            {
                $set: {
                    "items.$.remainingQty": remainingQty
                }
            },
            {session}
        );

        /* -------------------- UPDATE FLAGS -------------------- */
        const updatedSaleOrder = await SaleOrder.findById(saleOrderId)
            .select("items")
            .session(session)
            .lean();

        const mrinCompleted = updatedSaleOrder.items.every(
            item => (item.remainingQty ?? item.qty) === 0
        );

        const anyMrinExists = await MRIN.exists({
            saleOrderId
        }).session(session);

        await SaleOrder.findByIdAndUpdate(
            saleOrderId,
            {
                $set: {
                    mrinCompleted,
                    isEligibleMRIN: !!anyMrinExists
                }
            },
            {session}
        );

        await session.commitTransaction();

        return res.status(200).json({
            message: "MRIN deleted successfully",
            mrinCompleted
        });

    } catch (error) {
        await session.abortTransaction();
        console.error("DELETE MRIN ERROR:", error);

        return res.status(500).json({
            message: "Failed to delete MRIN",
            error: error.message
        });

    } finally {
        session.endSession();
    }
};


const receivedApproveMRIN = async (req, res) => {
    try {
        const mrinId = req.params.id;
        const userId = pickUserId(req.body?.receivedBy, req);

        if (!mrinId) {
            return res.status(400).json({
                success: false,
                message: "MRIN id is required"
            });
        };

        const updatedMRIN = await MRIN.findByIdAndUpdate(
            mrinId,
            {
                // isApproved: true,
                // fromInsufficient: true,
                isReceived: true,
                'updatedUsers.receivedBy': userId,
                'updatedUsers.receivedDate': new Date()
            },
            {new: true}
        );

        if (!updatedMRIN) {
            return res.status(404).json({
                success: false,
                message: "MRIN not found"
            });
        };

        return res.status(200).json({
            success: true,
            message: "MRIN approved successfully",
            data: updatedMRIN
        });

    } catch (error) {
        console.error('Approve MRIN error:', error);
        res.status(500).json({
            success: false,
            message: 'Error approving MRIN',
            error: error.message
        });
    }
}


const getAllReceivedApprove = async (req, res) => {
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
        const matchQuery = {isApproved: true};

        if (status) {
            matchQuery.status = status;
        }

        if (startDate || endDate) {
            matchQuery.createdAt = {};
            if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
            if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
        }

        pipeline.push({$match: matchQuery});

        // ---------------------------
        // Lookup SaleOrder
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'saleorders',
                localField: 'saleOrderId',
                foreignField: '_id',
                as: 'saleOrder'
            }
        });

        pipeline.push({
            $unwind: {
                path: '$saleOrder',
                preserveNullAndEmptyArrays: true
            }
        });

        // ---------------------------
        // Lookup Final Good (Product)
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: "products", // change if your collection name is different
                localField: "finalGood",
                foreignField: "_id",
                as: "finalGood"
            }
        });

        pipeline.push({
            $unwind: {
                path: "$finalGood",
                preserveNullAndEmptyArrays: true
            }
        });

        // ---------------------------
        // Lookup Customer (billTo)
        // ---------------------------
        pipeline.push({
            $lookup: {
                from: 'customers',
                localField: 'saleOrder.billTo',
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
        // Search Logic (SAFE)
        // ---------------------------
        if (search) {
            const searchRegex = new RegExp(search, 'i');
            const orConditions = [
                {poNumber: searchRegex},
                {indentNumber: searchRegex},
                {'items.name': searchRegex},
                {'billTo.name': searchRegex},
                {'saleOrder.saleOrderNumber': searchRegex},
            ];

            //  numeric search ONLY if search is a number
            if (!isNaN(search)) {
                orConditions.push({mrinNumber: Number(search)});
            }

            pipeline.push({
                $match: {$or: orConditions}
            });
        }

        // ---------------------------
        // Count
        // ---------------------------
        const countPipeline = [...pipeline, {$count: 'total'}];
        const countResult = await MRIN.aggregate(countPipeline);
        const total = countResult[0]?.total || 0;

        // ---------------------------
        // Pagination & Sort
        // ---------------------------
        pipeline.push(
            // MRIN number descending (e.g. NWHT/MRIN/26-27/012 before .../011)
            {$sort: {mrinNumber: -1, _id: -1}},
            {$skip: skip},
            {$limit: Number(limit)}
        );

        // numericOrdering compares digit runs as numbers, so ".../1000" sorts above ".../999"
        // and FY "26-27" above "25-26", even though mrinNumber is stored as a string
        const mrins = await MRIN.aggregate(pipeline).collation({locale: "en", numericOrdering: true});

        // ---------------------------
        // Format Response
        // ---------------------------
        const formatDate = (date) => {
            if (!date) return null;
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}, ${d.toLocaleString('default', {month: 'short'})
                } ${d.getFullYear()}`;
        };

        const formattedMrins = mrins.map((mrin) => ({
            id: mrin._id,
            mrinNumber: mrin.mrinNumber,
            finalGood: mrin.finalGood
                ? {
                    id: mrin.finalGood._id,
                    code: mrin.finalGood.code || null,
                    name: mrin.finalGood.name || null,
                }
                : null,
            saleOrderNumber: mrin.saleOrder?.saleOrderNumber || null,
            billTo: mrin.billTo ? {
                id: mrin.billTo._id,
                code: mrin.billTo.code || null,
                name: mrin.billTo.name,
                email: mrin.billTo.email || null,
                phone: mrin.billTo.phone || null,
                // image: mrin.billTo.image
                //     ? `${baseUrl}${mrin.billTo.image.replace(/\\/g, '/')}`
                //     : '',
                image: mrin.billTo.image
                    ? getImageUrl(mrin.billTo.image)
                    : '',
                billingAddress: mrin.billTo.billingAddress || null
            } : null,
            isApproved: mrin.isApproved,
            isReceived: mrin.isReceived,
            isEdit: mrin.isEdit,
            fromInsufficient: mrin.fromInsufficient,
            createdAt: formatDate(mrin.createdAt),
            updatedAt: formatDate(mrin.updatedAt),
            itemsCount: mrin.items?.length || 0,
            isElligibleRouteCard: mrin.isElligibleRouteCard
        }));

        res.status(200).json({
            success: true,
            message: 'MRIN retrieved successfully',
            data: {
                mrins: formattedMrins,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (err) {
        console.error('List MRIN error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching MRIN',
            error: err.message
        });
    }
};


module.exports = {
    getAllSaleOrdersForMrin,
    getSaleOrderByIdMrin,
    getMrinData,
    getInventoryLogGrn,
    getInventoryLogGrnHistory,
    getGrnDecreaseHistory,
    generateMRIN,
    updateMrin,
    getAllProductionMRIN,
    getAllApprovalMRIN,
    getAllIssueMRIN,
    getMrinDataById,
    approveMRIN,
    receivedMRIN,
    getRecentMRINsWithSearch,
    deleteMRIN,
    receivedApproveMRIN,
    getAllReceivedApprove
}