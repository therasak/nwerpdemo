const mongoose = require('mongoose');
const Inventory = require('../models/Inventory');
const PGRN = require('../models/PGRN');
const Counter = require('../models/Counter');
const inventoryLog = require('../models/InventoryLog');
const Product = require('../models/Product');
const ExcelJS = require('exceljs');
const Grn = require('../models/Grn')
const generateDocId = require('@utils/generateDocId');

const getProductForPGRN = async (req, res) => {
    try {
        const {search = '', limit = 50} = req.query;
        const numLimit = parseInt(limit);

        const inventories = await Inventory.find({isDeleted: false, wip: {$gt: 0}})
            .populate({
                path: 'productId',
                select: 'name code unit description ',
                populate: [

                    {
                        path: 'unit',
                        select: 'name short_name'
                    }
                ]
            })
            .populate({
                path: 'lastMRIN',
                select: 'mrinNumber'
            })
            .sort({createdAt: -1})
            .limit(search.trim() ? 0 : numLimit);

        const filtered = search.trim()
            ? inventories.filter(inv => {
                const p = inv.productId;
                if (!p) return false;
                const s = search.toLowerCase();
                return (
                    p.name?.toLowerCase().includes(s) ||
                    p.code?.toLowerCase().includes(s) ||
                    p.description?.toLowerCase().includes(s)
                );
            })
            : inventories;

        const formattedProducts = filtered.map(inv => {
            const product = inv.productId;
            return {
                id: inv._id,
                productId: product?._id,
                name: product?.name,
                code: product?.code,
                unit: product?.unit?.short_name,
                quantity: inv.quantity,
                wip: inv.wip,
                lastGrn: inv.lastGrn,
                lastMRIN: inv.lastMRIN,
                description: product?.description,
                createdAt: inv.createdAt,
                updatedAt: inv.updatedAt
            };
        });

        res.status(200).json({
            success: true,
            message: search.trim()
                ? 'Product search results'
                : `Last ${numLimit} products retrieved`,
            data: formattedProducts,
            count: formattedProducts.length,
            pagination: {
                limit: numLimit,
                returned: formattedProducts.length
            }
        });

    } catch (error) {
        console.error('Product fetch error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while fetching products',
            error: process.env.NODE_ENV === 'development' ? error.message : null
        });
    }
};

const getAllPGRN = async (req, res) => {
    try {
        const {
            search = '',
            page = 1,
            limit = 10,
            status = '',
            startDate,
            endDate
        } = req.query;

        const numPage = parseInt(page);
        const numLimit = parseInt(limit);
        const skip = (numPage - 1) * numLimit;

        const query = {};

        if (status.trim()) query.status = status;

        if (search.trim()) {
            query.$or = [
                {pgrnNumber: {$regex: search, $options: 'i'}}
            ];
        }

        // Date filter
        if (startDate || endDate) {
            query.pgrnDate = {};

            if (startDate) {
                query.pgrnDate.$gte = new Date(startDate);
            }

            if (endDate) {
                query.pgrnDate.$lte = new Date(endDate);
            }
        }

        const total = await PGRN.countDocuments(query);

        const pgrns = await PGRN.aggregate([
            {$match: query},

            {
                $addFields: {
                    finalUpdatedById: {
                        $ifNull: ["$updatedById", "$createdById"]
                    }
                }
            },

            {
                $lookup: {
                    from: 'users',
                    localField: 'createdById',
                    foreignField: '_id',
                    as: 'createdBy'
                }
            },
            {$unwind: {path: '$createdBy', preserveNullAndEmptyArrays: true}},

            {
                $lookup: {
                    from: 'users',
                    localField: 'finalUpdatedById',
                    foreignField: '_id',
                    as: 'updatedBy'
                }
            },
            {$unwind: {path: '$updatedBy', preserveNullAndEmptyArrays: true}},

            {
                $project: {
                    pgrnNumber: 1,
                    pgrnDate: 1,
                    product: 1,

                    createdByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    {$ifNull: ["$createdBy.firstName", ""]},
                                    " ",
                                    {$ifNull: ["$createdBy.lastName", ""]}
                                ]
                            }
                        }
                    },
                    updatedByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    {$ifNull: ["$updatedBy.firstName", ""]},
                                    " ",
                                    {$ifNull: ["$updatedBy.lastName", ""]}
                                ]
                            }
                        }
                    },
                    status: 1,
                }
            },

            {$sort: {createdAt: 1}},
            {$skip: skip},
            {$limit: numLimit}
        ]);

        return res.status(200).json({
            success: true,
            message: "PGRNs fetched successfully",
            data: pgrns,
            pagination: {
                total,
                page: numPage,
                limit: numLimit,
                pages: Math.ceil(total / numLimit)
            }
        });

    } catch (error) {
        console.error("Error fetching PGRNs:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

const createPGRN = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {pgrnDate, items, createdById} = req.body;

        if (!items || !Array.isArray(items) || items.length === 0) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "At least one item is required."
            });
        }

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item.productId || !item.shopOrderNo) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Item at index ${i} is missing required fields (productId, shopOrderNo)`
                });
            }
        }

        // Generate next PGRN number
        const pgrnNumber = await generateDocId("PGR", session);


        const pgrn = new PGRN({
            pgrnNumber,
            pgrnDate: pgrnDate || new Date(),
            status: "pending",
            product: items.map(item => ({
                woDate: item.woDate || new Date(),
                productId: item.productId,
                productName: item.partDescription,
                shopOrderNo: item.shopOrderNo,
                returnQty: item.returnQty || 0,
                uom: item.uom,
                packingCondition: item.packingCondition || "",
                remark: item.remarks
            })),
            createdById
        });

        await pgrn.save();

        await session.commitTransaction();

        return res.status(201).json({
            success: true,
            message: "PGRN created successfully",
            data: pgrn
        });

    } catch (error) {
        await session.abortTransaction();
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

const getSinglePGRN = async (req, res) => {
    try {
        const {id} = req.params;

        const pgrn = await PGRN.findById(id)
            .populate('createdById', 'firstName lastName')
            .populate('updatedById', 'firstName lastName')
            .populate('reviewdBy', 'firstName lastName')
            .populate('approvedBy', 'firstName lastName');

        if (!pgrn) {
            return res.status(404).json({
                success: false,
                message: "PGRN not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "PGRN fetched successfully",
            data: pgrn
        });

    } catch (error) {
        console.error("Error fetching PGRN:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};


const updatePGRN = async (req, res) => {
    try {
        const {id} = req.params;
        const {pgrnDate, items, updatedById} = req.body;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "PGRN ID is required"
            });
        }

        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one item is required"
            });
        }

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item.productId || !item.shopOrderNo) {
                return res.status(400).json({
                    success: false,
                    message: `Item at index ${i} is missing required fields (productId, shopOrderNo)`
                });
            }
        }

        const pgrn = await PGRN.findById(id);

        if (!pgrn) {
            return res.status(404).json({
                success: false,
                message: "PGRN not found"
            });
        }

        if (pgrn.status === "completed") {
            return res.status(400).json({
                success: false,
                message: "Completed PGRN cannot be edited"
            });
        }

        // Update fields
        pgrn.pgrnDate = pgrnDate || pgrn.pgrnDate;
        pgrn.product = items.map(item => ({
            _id: item._id,
            woDate: item.woDate || new Date(),
            productId: item.productId,
            productName: item.partDescription,
            shopOrderNo: item.shopOrderNo,
            returnQty: item.returnQty || 0,
            uom: item.uom,
            packingCondition: item.packingCondition || "",
            remark: item.remarks
        }));
        pgrn.updatedById = updatedById || pgrn.updatedById;

        await pgrn.save();

        return res.status(200).json({
            success: true,
            message: "PGRN updated successfully",
            data: pgrn
        });

    } catch (error) {
        console.error("Error updating PGRN:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

const getAllPendingPGRN = async (req, res) => {
    try {
        const {search = '', page = 1, limit = 10, status = ''} = req.query;
        const numPage = parseInt(page);
        const numLimit = parseInt(limit);
        const skip = (numPage - 1) * numLimit;

        const query = {status: "pending"};

        if (status.trim()) query.status = status;

        if (search.trim()) {
            query.$or = [
                {pgrnNumber: {$regex: search, $options: 'i'}}
            ];
        }

        const total = await PGRN.countDocuments(query);

        const pgrns = await PGRN.aggregate([
            {$match: query},

            {
                $addFields: {
                    finalUpdatedById: {
                        $ifNull: ["$updatedById", "$createdById"]
                    }
                }
            },

            {
                $lookup: {
                    from: 'users',
                    localField: 'createdById',
                    foreignField: '_id',
                    as: 'createdBy'
                }
            },
            {$unwind: {path: '$createdBy', preserveNullAndEmptyArrays: true}},

            {
                $lookup: {
                    from: 'users',
                    localField: 'finalUpdatedById',
                    foreignField: '_id',
                    as: 'updatedBy'
                }
            },
            {$unwind: {path: '$updatedBy', preserveNullAndEmptyArrays: true}},

            {
                $project: {
                    pgrnNumber: 1,
                    pgrnDate: 1,
                    product: 1,

                    createdByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    {$ifNull: ["$createdBy.firstName", ""]},
                                    " ",
                                    {$ifNull: ["$createdBy.lastName", ""]}
                                ]
                            }
                        }
                    },
                    updatedByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    {$ifNull: ["$updatedBy.firstName", ""]},
                                    " ",
                                    {$ifNull: ["$updatedBy.lastName", ""]}
                                ]
                            }
                        }
                    },
                    status: 1
                }
            },

            {$sort: {createdAt: -1}},
            {$skip: skip},
            {$limit: numLimit}
        ]);

        return res.status(200).json({
            success: true,
            message: "PGRNs fetched successfully",
            data: pgrns,
            pagination: {
                total,
                page: numPage,
                limit: numLimit,
                pages: Math.ceil(total / numLimit)
            }
        });

    } catch (error) {
        console.error("Error fetching PGRNs:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

const getPGRNAccept = async (req, res) => {
    try {
        const {id} = req.params;

        const pgrn = await PGRN.findById(id);

        if (!pgrn) {
            return res.status(404).json({
                success: false,
                message: "PGRN not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "PGRN fetched successfully",
            data: pgrn
        });

    } catch (error) {
        console.error("Error fetching PGRN:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

const acceptPGRN = async (req, res) => {
    try {
        const {id} = req.params;
        const {pgrnDate, items, updatedById} = req.body;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "PGRN ID is required"
            });
        }

        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one item is required"
            });
        }

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item.productId || !item.shopOrderNo) {
                return res.status(400).json({
                    success: false,
                    message: `Item at index ${i} is missing required fields (productId, shopOrderNo)`
                });
            }
        }

        const pgrn = await PGRN.findById(id);

        if (!pgrn) {
            return res.status(404).json({
                success: false,
                message: "PGRN not found"
            });
        }

        if (pgrn.status === "completed") {
            return res.status(400).json({
                success: false,
                message: "PGRN is already completed"
            });
        }

        // Update WIP in inventory + create inventory log for each item
        await Promise.all(
            items.map(async (item) => {

                // ─── 1. INVENTORY UPDATE ───────────────────────────────────────────────

                const inventory = await Inventory.findOne({productId: item.productId});

                if (!inventory) {
                    throw new Error(`Inventory not found for productId: ${item.productId}`);
                }

                const newWip = (inventory.wip || 0) - (item.returnQty || 0);
                const newQty = (inventory.quantity || 0) + (item.returnQty || 0);

                inventory.wip = newWip;
                inventory.quantity = newQty;

                await inventory.save();

                // ─── 2. GRN UPDATE ───────────────────────────────────────────────
                // Some inventory records (e.g. stock not sourced from a GRN)
                // have no lastGrn to reconcile against — skip the GRN/log
                // reconciliation for those instead of failing the whole PGRN.
                if (inventory.lastGrn) {
                    const grn = await Grn.findById(inventory.lastGrn);

                    if (!grn) {
                        throw new Error(`GRN not found for lastGrn: ${inventory.lastGrn}`);
                    }

                    // Find matching item in GRN items array
                    const grnItem = grn.items.find(
                        (gItem) => String(gItem.id) === String(item.productId)
                    );

                    // Find matching breakdown in GRN breakdown array
                    const breakdownItem = grn.breakdown.find(
                        (bd) => String(bd.productId) === String(item.productId)
                    );

                    if (!breakdownItem) {
                        throw new Error(`Breakdown not found in GRN for productId: ${item.productId}`);
                    }

                    const breakdownId = breakdownItem._id;

                    // Update breakdown quantity (add returnQty back)
                    const previousBreakdownQty = breakdownItem.quantity;
                    breakdownItem.quantity = previousBreakdownQty + (item.returnQty || 0);

                    // Update GRN item qtyReceived if grnItem exists
                    if (grnItem) {
                        grnItem.qtyReceived = (grnItem.qtyReceived || 0) + (item.returnQty || 0);
                    }

                    await grn.save();

                    // ─── 3. INVENTORY LOG UPDATE ─────────────────────────────────────
                    const existingLog = await inventoryLog.findOne({
                        grnId: inventory.lastGrn,
                        breakdownId: String(breakdownId),
                    });

                    if (existingLog) {
                        const previousAvailableQty = existingLog.availableQty;
                        const previousOpeningQty = existingLog.openingQty;

                        // openingQty and availableQty: add returnQty back
                        existingLog.openingQty = previousOpeningQty + (item.returnQty || 0);
                        existingLog.availableQty = previousAvailableQty + (item.returnQty || 0);

                        // Push a new quantity log entry
                        existingLog.quantityLogs.push({
                            previousQty: previousAvailableQty,
                            newQty: existingLog.availableQty,
                            changedQty: item.returnQty,
                            note: `WIP returned via PGRN ${pgrn.pgrnNumber}`,
                            timestamp: new Date(),
                        });

                        await existingLog.save();
                    }
                } else {
                    console.warn(`Skipping GRN/inventory-log reconciliation for productId: ${item.productId} — inventory has no lastGrn`);
                }

                // ─── 4. PRODUCT INVENTORY LOG ────────────────────────────────────
                const product = await Product.findById(item.productId);

                if (product) {
                    const lastLog =
                        product.inventoryLogs.length > 0
                            ? product.inventoryLogs[product.inventoryLogs.length - 1]
                            : null;

                    const previousBalance = lastLog ? lastLog.balanceStock : 0;
                    const newBalance = Number(previousBalance) + Number(item.returnQty);

                    product.inventoryLogs.push({
                        date: new Date(),
                        referenceNo: pgrn.pgrnNumber,
                        openingStock: item.returnQty,
                        balanceStock: newBalance,
                        signType: "increase",
                    });

                    await product.save();
                }
            })
        );

        // Update PGRN status and products
        pgrn.pgrnDate = pgrnDate || pgrn.pgrnDate;
        pgrn.status = "completed";
        pgrn.isApproved = true;
        pgrn.approvedBy = updatedById;
        pgrn.product = items.map((item) => ({
            _id: item._id,
            woDate: item.woDate || new Date(),
            productId: item.productId,
            productName: item.partDescription,
            shopOrderNo: item.shopOrderNo,
            returnQty: item.returnQty || 0,
            uom: item.uom,
            packingCondition: item.packingCondition || "",
            remark: item.remarks
        }));

        await pgrn.save();

        return res.status(200).json({
            success: true,
            message: "PGRN accepted and completed successfully",
            data: pgrn
        });

    } catch (error) {
        console.error("Error accepting PGRN:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Internal server error"
        });
    }
};


const downloadPgrnReport = async (req, res) => {
    try {
        const {
            search = '',
            status,
            startDate,
            endDate
        } = req.query;

        // Build query (same as getAllPGRNs)
        const query = {};

        if (status && ['pending', 'completed'].includes(status)) {
            query.status = status;
        }

        // Date filter
        if (startDate || endDate) {
            query.pgrnDate = {};

            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                query.pgrnDate.$gte = start;
            }

            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                query.pgrnDate.$lte = end;
            }
        }

        // Search
        // if (search) {
        //     query.$or = [
        //         { pgrnNumber: { $regex: search, $options: "i" } }
        //     ];
        // }

        // Get ALL PGRNs without pagination
        const pgrns = await PGRN.aggregate([
            {$match: query},

            {
                $addFields: {
                    finalUpdatedById: {
                        $ifNull: ["$updatedById", "$createdById"]
                    }
                }
            },

            {
                $lookup: {
                    from: 'users',
                    localField: 'createdById',
                    foreignField: '_id',
                    as: 'createdBy'
                }
            },
            {$unwind: {path: '$createdBy', preserveNullAndEmptyArrays: true}},

            {
                $lookup: {
                    from: 'users',
                    localField: 'finalUpdatedById',
                    foreignField: '_id',
                    as: 'updatedBy'
                }
            },
            {$unwind: {path: '$updatedBy', preserveNullAndEmptyArrays: true}},

            {
                $project: {
                    pgrnNumber: 1,
                    pgrnDate: 1,
                    product: 1,

                    createdByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    {$ifNull: ["$createdBy.firstName", ""]},
                                    " ",
                                    {$ifNull: ["$createdBy.lastName", ""]}
                                ]
                            }
                        }
                    },
                    updatedByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    {$ifNull: ["$updatedBy.firstName", ""]},
                                    " ",
                                    {$ifNull: ["$updatedBy.lastName", ""]}
                                ]
                            }
                        }
                    },

                    status: 1,
                    createdAt: 1,
                    updatedAt: 1,
                }
            },

            {$sort: {createdAt: -1}}
        ]);

        // Create Excel workbook
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('PGRN Report');

        // Add headers
        worksheet.columns = [
            {header: 'PGRN Number', key: 'pgrnNumber', width: 20},
            {header: 'PGRN Date', key: 'pgrnDate', width: 15},
            {header: 'Total Items', key: 'totalItems', width: 12},
            {header: 'Item Names', key: 'itemNames', width: 30},
            // { header: 'Item Codes', key: 'itemCodes', width: 20 },
            {header: 'Item Shop Order No', key: 'itemShopOrderNo', width: 20},
            {header: 'Item Return Qty', key: 'itemReturnQty', width: 15},
            {header: 'Status', key: 'status', width: 15},
            {header: 'Created By', key: 'createdBy', width: 20},
            // { header: 'Updated By', key: 'updatedBy', width: 20 },
        ];

        // Format date function
        const formatDate = (date) => {
            if (!date) return '';
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
        };

        // Format datetime function
        const formatDateTime = (date) => {
            if (!date) return '';
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
        };

        // Add data rows
        pgrns.forEach(pgrn => {
            // Extract item information from the embedded items array
            const itemNames = pgrn.product?.map(item => item.productName || 'Unknown') || [];
            // const itemCodes = pgrn.product?.map(item => item.partNumber || 'N/A') || [];
            const itemShopOrderNo = pgrn.product?.map(item => item.shopOrderNo || 'N/A') || [];
            const itemReturnQty = pgrn.product?.map(item => `${item.returnQty || 0} ${item.uom || ''}`) || [];

            worksheet.addRow({
                pgrnNumber: pgrn.pgrnNumber,
                pgrnDate: formatDate(pgrn.pgrnDate),
                totalItems: pgrn.product?.length || 0,
                itemNames: itemNames.join('\n'),
                // itemCodes: itemCodes.join('\n'),
                itemShopOrderNo: itemShopOrderNo.join('\n'),
                itemReturnQty: itemReturnQty.join('\n'),
                status: pgrn.status.charAt(0).toUpperCase() + pgrn.status.slice(1),
                createdBy: pgrn.createdByName || '',
                // updatedBy: pgrn.updatedByName || '',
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
        for (let i = 2; i <= worksheet.rowCount; i++) {
            const row = worksheet.getRow(i);

            // Apply wrapping to item-related columns (columns 6-11)
            for (let j = 4; j <= 6; j++) {
                const cell = row.getCell(j);
                cell.alignment = {
                    wrapText: true,
                    vertical: 'top'
                };
            }

            // Apply alignment to other columns
            row.getCell(2).alignment = {vertical: 'top'}; // PGRN Date
            row.getCell(3).alignment = {vertical: 'top'}; // Total Items
            row.getCell(7).alignment = {vertical: 'top'}; // Status
            row.getCell(8).alignment = {vertical: 'top'}; // Created By
            // row.getCell(12).alignment = { vertical: 'top' }; // Updated By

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
            to: `K${worksheet.rowCount}`
        };

        // Set column widths for better readability
        worksheet.getColumn(1).width = 20; // PGRN Number
        worksheet.getColumn(2).width = 15; // PGRN Date
        worksheet.getColumn(3).width = 12; // Total Items
        worksheet.getColumn(4).width = 30; // Item Names
        // worksheet.getColumn(5).width = 20; // Item Codes
        worksheet.getColumn(5).width = 20; // Item Shop Order
        worksheet.getColumn(6).width = 20; // Item Return Qty
        worksheet.getColumn(7).width = 20; // Status
        worksheet.getColumn(8).width = 20; // Created By
        // worksheet.getColumn(9).width = 20; // Updated By

        // Set response headers for Excel download
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename=pgrn-report-${formatDate(new Date())}.xlsx`
        );

        // Write to response
        await workbook.xlsx.write(res);
        res.end();

    } catch (error) {
        console.error("Error generating PGRN report:", error);
        res.status(500).json({
            success: false,
            message: "Error generating report",
            error: error.message
        });
    }
};


const getAllPGRNReview = async (req, res) => {
    try {
        const {
            search = '',
            page = 1,
            limit = 10,
            status = '',
            startDate,
            endDate
        } = req.query;

        const numPage = parseInt(page);
        const numLimit = parseInt(limit);
        const skip = (numPage - 1) * numLimit;

        const query = {isReviewd: false};

        if (status.trim()) query.status = status;

        if (search.trim()) {
            query.$or = [
                {pgrnNumber: {$regex: search, $options: 'i'}}
            ];
        }

        // Date filter
        if (startDate || endDate) {
            query.pgrnDate = {};

            if (startDate) {
                query.pgrnDate.$gte = new Date(startDate);
            }

            if (endDate) {
                query.pgrnDate.$lte = new Date(endDate);
            }
        }

        const total = await PGRN.countDocuments(query);

        const pgrns = await PGRN.aggregate([
            {$match: query},

            {
                $addFields: {
                    finalUpdatedById: {
                        $ifNull: ["$updatedById", "$createdById"]
                    }
                }
            },

            {
                $lookup: {
                    from: 'users',
                    localField: 'createdById',
                    foreignField: '_id',
                    as: 'createdBy'
                }
            },
            {$unwind: {path: '$createdBy', preserveNullAndEmptyArrays: true}},

            {
                $lookup: {
                    from: 'users',
                    localField: 'finalUpdatedById',
                    foreignField: '_id',
                    as: 'updatedBy'
                }
            },
            {$unwind: {path: '$updatedBy', preserveNullAndEmptyArrays: true}},

            {
                $project: {
                    pgrnNumber: 1,
                    pgrnDate: 1,
                    product: 1,

                    createdByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    {$ifNull: ["$createdBy.firstName", ""]},
                                    " ",
                                    {$ifNull: ["$createdBy.lastName", ""]}
                                ]
                            }
                        }
                    },
                    updatedByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    {$ifNull: ["$updatedBy.firstName", ""]},
                                    " ",
                                    {$ifNull: ["$updatedBy.lastName", ""]}
                                ]
                            }
                        }
                    },
                    status: 1,
                }
            },

            {$sort: {createdAt: 1}},
            {$skip: skip},
            {$limit: numLimit}
        ]);

        return res.status(200).json({
            success: true,
            message: "PGRNs fetched successfully",
            data: pgrns,
            pagination: {
                total,
                page: numPage,
                limit: numLimit,
                pages: Math.ceil(total / numLimit)
            }
        });

    } catch (error) {
        console.error("Error fetching PGRNs:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

const reviewPgrn = async (req, res) => {
    try {
        const {id} = req.params;
        const {pgrnDate, items, updatedById} = req.body;

        // Validate ID
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "PGRN ID is required"
            });
        }

        // Validate items
        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one item is required"
            });
        }

        // Validate item fields
        for (let i = 0; i < items.length; i++) {
            const item = items[i];

            if (!item.productId || !item.shopOrderNo) {
                return res.status(400).json({
                    success: false,
                    message: `Item at index ${i} is missing required fields (productId, shopOrderNo)`
                });
            }
        }

        // Find PGRN
        const pgrn = await PGRN.findById(id);

        if (!pgrn) {
            return res.status(404).json({
                success: false,
                message: "PGRN not found"
            });
        }

        // Don't allow completed PGRN
        if (pgrn.status === "completed") {
            return res.status(400).json({
                success: false,
                message: "Completed PGRN cannot be reviewed"
            });
        }

        // Optional: Prevent reviewing twice
        // if (pgrn.isReviewd) {
        //     return res.status(400).json({
        //         success: false,
        //         message: "PGRN has already been reviewed"
        //     });
        // }

        // Update PGRN
        pgrn.pgrnDate = pgrnDate || pgrn.pgrnDate;

        pgrn.product = items.map(item => ({
            _id: item._id,
            woDate: item.woDate || new Date(),
            productId: item.productId,
            productName: item.partDescription,
            shopOrderNo: item.shopOrderNo,
            returnQty: item.returnQty || 0,
            uom: item.uom,
            packingCondition: item.packingCondition || "",
            remark: item.remarks
        }));

        pgrn.updatedById = updatedById;
        pgrn.reviewdBy = updatedById;
        pgrn.reviewdDate = new Date();
        pgrn.isReviewd = true;

        await pgrn.save();

        return res.status(200).json({
            success: true,
            message: "PGRN reviewed successfully",
            data: pgrn
        });

    } catch (error) {
        console.error("Error reviewing PGRN:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};
module.exports = {
    getProductForPGRN,
    createPGRN,
    getAllPGRN,
    getSinglePGRN,
    updatePGRN,
    getAllPendingPGRN,
    getPGRNAccept,
    acceptPGRN,
    downloadPgrnReport,
    getAllPGRNReview,
    reviewPgrn
}