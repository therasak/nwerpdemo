const mongoose = require('mongoose');
const SparePurchase = require('../models/SparePurchase');
const SpareGrn = require('../models/SpareGrn');
const Spare = require('../models/Spare');
const generateDocId = require('@utils/generateDocId');
const SpareStock = require('../models/SpareStock')
const SpareStockTransaction = require('../models/SpareStockTransaction')
const SpareRequest = require('../models/SpareRequest')
const SpareIssueTransaction = require('../models/SpareIssueTransaction')
const ExcelJS = require('exceljs');
// ---------- helpers ----------

// Shared search filter for spare stock list + Excel download
const buildStockSearchFilter = (search = "") => {
    const searchText = String(search).trim();
    if (!searchText) return {};
    const regex = {
        $regex: searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        $options: "i",
    };
    return {
        $or: [
            {"spare.spareName": regex},
            {"spare.spareCode": regex},
        ],
    };
};

const withRemainingQty = (purchase) => {
    const obj = purchase.toObject ? purchase.toObject() : purchase;
    obj.id = obj._id;
    obj.spares = (obj.spares || []).map((s) => ({
        id: s.spareId?.toString() || s._id?.toString(),
        spareName: s.spareName,
        spareCode: s.spareCode,
        unit: s.unit,
        rate: s.price,
        taxBreakdown: s.tax ? [{rate: s.taxValue}] : [],
        originalQty: s.qty,
        receivedQty: s.receivedQty || 0,
        remainingQty: Math.max(s.qty - (s.receivedQty || 0), 0),
    }));
    return obj;
};

const recomputeGrnStatus = (purchase) => {
    const allDone = purchase.spares.every((s) => (s.receivedQty || 0) >= s.qty);
    const anyStarted = purchase.spares.some((s) => (s.receivedQty || 0) > 0);
    purchase.grnStatus = allDone ? 'completed' : anyStarted ? 'partially_received' : 'pending';
    purchase.status = allDone ? 'Received' : purchase.status === 'Pending' && anyStarted ? 'Confirmed' : purchase.status;
};

// ---------- list purchases available for GRN ----------

exports.getSparePurchaseForGrn = async (req, res) => {
    try {

        const {search = '', status, limit = 10, page = 1, startDate, endDate} = req.query;
        const filter = {isDeleted: false};

        if (status) filter.status = status;
        if (search) filter.orderNumber = {$regex: search, $options: 'i'};
        if (startDate || endDate) {
            filter.orderDate = {};
            if (startDate) filter.orderDate.$gte = new Date(startDate);
            if (endDate) filter.orderDate.$lte = new Date(endDate);
        }

        const skip = (Number(page) - 1) * Number(limit);

        // console.log("filter",filter)

        const [purchases, total] = await Promise.all([
            SparePurchase.find(filter)
                .populate('billTo', 'supplier_name supplier_email supplier_phone profileImage')
                .populate('currencyId', 'symbol code')
                .sort({createdAt: -1})
                .skip(skip)
                .limit(Number(limit)),
            SparePurchase.countDocuments(filter),
        ]);

        const formatted = purchases.map((p) => ({
            id: p._id,
            orderNumber: p.orderNumber,
            orderDate: p.orderDate,
            status: p.status,
            grnStatus: p.grnStatus,
            billTo: p.billTo,
            totalAmount: p.totalAmount,
            currency: p.currencyId,
            createdAt: p.createdAt,
        }));

        res.status(200).json({
            success: true,
            data: {
                sparePurchases: formatted,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / Number(limit)) || 1,
                },
            },
        });
    } catch (error) {
        console.error('getSparePurchaseForGrn error:', error);
        res.status(500).json({success: false, message: 'Failed to fetch spare purchase orders'});
    }
};

// ---------- single purchase with remainingQty per spare ----------

exports.getSparePurchaseDetails = async (req, res) => {
    try {
        const purchase = await SparePurchase.findOne({_id: req.params.id, isDeleted: false})
            .populate('billFrom', 'id name')
            .populate('billTo', 'id supplier_name supplier_email supplier_phone profileImage')
            .populate('currencyId', 'symbol code')
            .populate('spares.unit', 'unit_name')
        // .populate('spares?.tax', 'rate');

        console.log("PO", purchase)
        if (!purchase) {
            return res.status(404).json({success: false, message: 'Spare purchase not found'});
        }

        res.status(200).json({success: true, data: withRemainingQty(purchase)});
    } catch (error) {
        console.error('getSparePurchaseDetails error:', error);
        res.status(500).json({success: false, message: 'Failed to fetch purchase details'});
    }
};

// ---------- GRN history for a purchase ----------

exports.fetchSpareGrnsByPurchase = async (req, res) => {
    try {
        const grns = await SpareGrn.find({purchaseId: req.params.purchaseId, isDeleted: false})
            .sort({createdAt: -1});

        const formatted = grns.map((g) => ({
            _id: g._id,
            grnNumber: g.grnNumber,
            grnDate: g.grnDate,
            createdAt: g.createdAt,
            statusFlag:g.statusFlag,
            hasIIR: g.hasIIR || false,
            spares: g.spares.map((s) => ({
                id: s.id,
                spareName: s.spareName,
                qty: s.qty,
            })),
        }));

        res.status(200).json({success: true, data: formatted});
    } catch (error) {
        console.error('fetchSpareGrnsByPurchase error:', error);
        res.status(500).json({success: false, message: 'Failed to fetch GRN history'});
    }
};

// ---------- single GRN (for edit) ----------

exports.getSpareGrnById = async (req, res) => {
    try {
        const grn = await SpareGrn.findOne({_id: req.params.id, isDeleted: false})
            .populate('spares.unit', 'unit_name')
            ;
        if (!grn) {
            return res.status(404).json({success: false, message: 'GRN not found'});
        }

        const purchase = await SparePurchase.findById(grn.purchaseId);
        const purchaseSparesWithRemaining = purchase
            ? purchase.spares.map((s) => ({
                id: s.spareId.toString(),
                originalQty: s.qty,
                receivedQty: s.receivedQty || 0,
                remainingQty: Math.max(s.qty - (s.receivedQty || 0), 0),
            }))
            : [];

        res.status(200).json({
            success: true,
            data: {
                id: grn._id,
                purchaseId: grn.purchaseId,
                purchaseOrderId: grn.purchaseOrderNumber,
                grnNumber: grn.grnNumber,
                grnDate: grn.grnDate,
                billOfEntry: grn.billOfEntry,
                invoiceNumber: grn.invoiceNumber,
                invoiceDate: grn.invoiceDate,
                grnRemarks: grn.grnRemarks,
                userId: grn.userId,
                createdById: grn.createdById,
                billFrom: grn.billFrom,
                billTo: grn.billTo,
                statusFlag: grn.statusFlag,
                hasIIR: grn.hasIIR || false,
                items: grn.spares, // frontend's EditGrn expects `items`
                breakdown: grn.breakdown,
                purchaseItems: purchaseSparesWithRemaining, // remainingQty reference, same shape as EditGrn.tsx expects
            },
        });
    } catch (error) {
        console.error('getSpareGrnById error:', error);
        res.status(500).json({success: false, message: 'Failed to fetch GRN'});
    }
};

// ---------- create GRN ----------

exports.generateSpareGrn = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();


        const {
            purchaseId, grnDate, billOfEntry, invoiceNumber, invoiceDate,
            grnRemarks, userId, createdById, billFrom, billTo, currencyId,
        } = req.body;

        const items = JSON.parse(req.body.items || '[]');   // [{id, name, code, unit, qty, amount, rate, taxPercent}]
        const breakdown = JSON.parse(req.body.breakdown || '[]');
        const totalAmount = Number(req.body.TotalAmount || 0);

        if (!items.length) {
            await session.abortTransaction();
            return res.status(400).json({success: false, message: 'At least one spare item is required'});
        }

        const purchase = await SparePurchase.findById(purchaseId).session(session);
        if (!purchase) {
            await session.abortTransaction();
            return res.status(404).json({success: false, message: 'Spare purchase not found'});
        }

        // validate qty against remaining, then apply
        for (const item of items) {
            const line = purchase.spares.find((s) => s.spareId.toString() === item.id);
            if (!line) {
                await session.abortTransaction();
                return res.status(400).json({success: false, message: `Spare ${item.name} not found on purchase`});
            }
            const remaining = line.qty - (line.receivedQty || 0);
            if (item.qty > remaining) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Cannot receive more than remaining quantity (${remaining}) for ${item.name}`,
                });
            }
        }

        const grnNumber = await generateDocId('SGRN', session);
        // count for grn number prefix (SGRN-000001) — pre-save hook also handles this,
        // kept here only if you want it visible before save
        const grn = new SpareGrn({
            grnNumber,
            purchaseId,
            purchaseOrderNumber: purchase.orderNumber,
            grnDate,
            billOfEntry,
            invoiceNumber,
            invoiceDate,
            grnRemarks,
            userId,
            createdById,
            billFrom,
            billTo,
            currencyId,
            statusFlag: 'pending',
            totalAmount,
            spares: items.map((i) => ({
                id: i.id,
                spareId: i.id,
                spareName: i.spareName,
                spareCode: i.spareCode,
                unit: i.unit,
                qty: i.qty,
                qtyReceived: i.qty,
                rate: i.rate,
                amount: i.amount,
                taxPercent: i.taxPercent || 0,
            })),
            breakdown,
        });

        await grn.save({session});

        // write back receivedQty onto the purchase
        items.forEach((item) => {
            const line = purchase.spares.find((s) => s.spareId.toString() === item.id);
            line.receivedQty = (line.receivedQty || 0) + item.qty;
        });
        recomputeGrnStatus(purchase);
        await purchase.save({session});

        await session.commitTransaction();
        res.status(201).json({success: true, message: 'GRN created successfully', data: grn});
    } catch (error) {
        await session.abortTransaction();
        console.error('generateSpareGrn error:', error);
        res.status(500).json({success: false, message: error.message || 'Failed to create GRN'});
    } finally {
        session.endSession();
    }
};

// ---------- update GRN ----------

exports.updateSpareGrn = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const grn = await SpareGrn.findOne({_id: req.params.id, isDeleted: false}).session(session);
        if (!grn) {
            await session.abortTransaction();
            return res.status(404).json({success: false, message: 'GRN not found'});
        }
        if (grn.hasIIR) {
            await session.abortTransaction();
            return res.status(400).json({success: false, message: 'Cannot edit a GRN that already has an inspection report'});
        }

        const purchase = await SparePurchase.findById(grn.purchaseId).session(session);
        if (!purchase) {
            await session.abortTransaction();
            return res.status(404).json({success: false, message: 'Related spare purchase not found'});
        }

        const newItems = JSON.parse(req.body.items || '[]');
        const breakdown = JSON.parse(req.body.breakdown || '[]');
        const totalAmount = Number(req.body.TotalAmount || 0);

        // 1) reverse this GRN's old contribution
        grn.spares.forEach((oldLine) => {
            const line = purchase.spares.find((s) => s.spareId.toString() === oldLine.id);
            if (line) line.receivedQty = Math.max((line.receivedQty || 0) - oldLine.qty, 0);
        });

        // 2) validate new quantities against the now-reversed remaining
        for (const item of newItems) {
            const line = purchase.spares.find((s) => s.spareId.toString() === item.id);
            if (!line) {
                await session.abortTransaction();
                return res.status(400).json({success: false, message: `Spare ${item.name} not found on purchase`});
            }
            const remaining = line.qty - (line.receivedQty || 0);
            if (item.qty > remaining) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Cannot receive more than available quantity (${remaining}) for ${item.name}`,
                });
            }
        }

        // 3) reapply new contribution
        newItems.forEach((item) => {
            const line = purchase.spares.find((s) => s.spareId.toString() === item.id);
            line.receivedQty = (line.receivedQty || 0) + item.qty;
        });
        recomputeGrnStatus(purchase);
        await purchase.save({session});

        // 4) update the GRN doc itself
        grn.grnDate = req.body.grnDate || grn.grnDate;
        grn.billOfEntry = req.body.billOfEntry ?? grn.billOfEntry;
        grn.invoiceNumber = req.body.invoiceNumber ?? grn.invoiceNumber;
        grn.invoiceDate = req.body.invoiceDate || grn.invoiceDate;
        grn.grnRemarks = req.body.grnRemarks ?? grn.grnRemarks;
        grn.totalAmount = totalAmount;
        grn.spares = newItems.map((i) => ({
            id: i.id,
            spareId: i.id,
            spareName: i.spareName,
            spareCode: i.spareCode,
            unit: i.unit,
            qty: i.qty,
            qtyReceived: i.qty,
            rate: i.rate,
            amount: i.amount,
            taxPercent: i.taxPercent || 0,
        }));
        grn.breakdown = breakdown;

        await grn.save({session});

        await session.commitTransaction();
        res.status(200).json({success: true, message: 'GRN updated successfully', data: grn});
    } catch (error) {
        await session.abortTransaction();
        console.error('updateSpareGrn error:', error);
        res.status(500).json({success: false, message: error.message || 'Failed to update GRN'});
    } finally {
        session.endSession();
    }
};

// ---------- delete GRN ----------

exports.deleteSpareGrn = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const grn = await SpareGrn.findOne({_id: req.params.id, isDeleted: false}).session(session);
        if (!grn) {
            await session.abortTransaction();
            return res.status(404).json({success: false, message: 'GRN not found'});
        }
        if (grn.hasIIR) {
            await session.abortTransaction();
            return res.status(400).json({success: false, message: 'Cannot delete a GRN that already has an inspection report'});
        }

        const purchase = await SparePurchase.findById(grn.purchaseId).session(session);
        if (purchase) {
            grn.spares.forEach((oldLine) => {
                const line = purchase.spares.find((s) => s.spareId.toString() === oldLine.id);
                if (line) line.receivedQty = Math.max((line.receivedQty || 0) - oldLine.qty, 0);
            });
            recomputeGrnStatus(purchase);
            await purchase.save({session});
        }

        grn.isDeleted = true;
        await grn.save({session});

        await session.commitTransaction();
        res.status(200).json({success: true, message: 'GRN deleted successfully'});
    } catch (error) {
        await session.abortTransaction();
        console.error('deleteSpareGrn error:', error);
        res.status(500).json({success: false, message: error.message || 'Failed to delete GRN'});
    } finally {
        session.endSession();
    }
};


// Move item Qty to Stock 

exports.moveGrnToSpareStock = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        session.startTransaction();

        const {grnId} = req.params;
        console.log(grnId)

        // Get logged-in user
        const userId = req.user?._id || req.body.userId;

        // 1. Find GRN
        const grn = await SpareGrn.findOne({
            _id: grnId,
            isDeleted: false,
        }).session(session);

        if (!grn) {
            throw new Error('GRN not found');
        }


        // 3. Check whether this GRN is already moved to stock
        const existingTransaction =
            await SpareStockTransaction.findOne({
                referenceType: 'GRN',
                referenceId: grn._id,
                transactionType: 'IN',
            }).session(session);

        if (existingTransaction) {
            grn.statusFlag = 'completed';
            await grn.save({session});

            await session.commitTransaction();

            return res.status(200).json({
                success: true,
                message: `GRN ${grn.grnNumber} is already moved to spare stock and status updated to completed`,
                data: {
                    grnId: grn._id,
                    grnNumber: grn.grnNumber,
                    statusFlag: grn.statusFlag,
                },
            });
        }

        if (!grn.spares || grn.spares.length === 0) {
            throw new Error('No items found in GRN');
        }

        const transactions = [];

        // 4. Process each GRN item
        for (const item of grn.spares) {
            const spareId = item.id;
            const receivedQty = Number(item.qtyReceived || 0);

            // Skip items with no received quantity
            if (receivedQty <= 0) {
                continue;
            }

            // Validate Spare ID
            if (!mongoose.Types.ObjectId.isValid(spareId)) {
                throw new Error(
                    `Invalid spare ID: ${spareId}`
                );
            }

            // 5. Find SpareStock using item.id
            let spareStock = await SpareStock.findOne({
                spare: spareId,
            }).session(session);

            // 6. Create SpareStock if it doesn't exist
            if (!spareStock) {
                spareStock = new SpareStock({
                    spare: spareId,
                    quantity: 0,
                    unit: null,
                });

                await spareStock.save({session});
            }

            // 7. Get previous quantity
            const previousQuantity = spareStock.quantity || 0;

            // 8. Calculate new quantity
            const newQuantity =
                previousQuantity + receivedQty;

            // 9. Update SpareStock
            spareStock.quantity = newQuantity;

            await spareStock.save({session});

            // 10. Create transaction
            const transaction =
                new SpareStockTransaction({
                    spare: spareId,

                    spareStock: spareStock._id,

                    transactionType: 'IN',

                    quantity: receivedQty,

                    previousQuantity: previousQuantity,

                    newQuantity: newQuantity,

                    referenceType: 'GRN',

                    referenceId: grn._id,

                    transactionDate: grn.grnDate || new Date(),

                    remarks: `Stock received from GRN ${grn.grnNumber}`,

                    createdBy: userId || grn.createdById || null,
                });

            await transaction.save({session});

            transactions.push(transaction);
        }

        // 11. Check if any stock was added
        if (transactions.length === 0) {
            throw new Error(
                'No received quantity found in GRN items'
            );
        }

        // 12. Commit transaction
        await session.commitTransaction();

        res.status(200).json({
            success: true,
            message: `GRN ${grn.grnNumber} moved to spare stock successfully`,
            data: {
                grnId: grn._id,
                grnNumber: grn.grnNumber,
                transactions: transactions.map(
                    (transaction) => ({
                        transactionId: transaction._id,
                        spare: transaction.spare,
                        spareStock: transaction.spareStock,
                        quantity: transaction.quantity,
                        previousQuantity:
                            transaction.previousQuantity,
                        newQuantity:
                            transaction.newQuantity,
                    })
                ),
            },
        });
    } catch (error) {
        await session.abortTransaction();

        console.error(
            'Move GRN to Spare Stock Error:',
            error
        );

        res.status(400).json({
            success: false,
            message:
                error.message ||
                'Failed to move GRN to spare stock',
        });
    } finally {
        await session.endSession();
    }
};

// Spare Inventory controller 
exports.getAllSparesInventory = async (req, res) => {
    try {
        const {
            search = "",
            page = 1,
            limit = 10,
        } = req.query;

        const currentPage = Math.max(
            Number(page) || 1,
            1
        );

        const pageLimit = Math.max(
            Number(limit) || 10,
            1
        );

        const skip =
            (currentPage - 1) * pageLimit;

        // -----------------------------
        // SEARCH FILTER
        // -----------------------------

        const searchFilter = buildStockSearchFilter(search);

        // -----------------------------
        // TOTAL COUNT
        // -----------------------------

        const totalResult = await SpareStock.aggregate([
            {
                $lookup: {
                    from: "spares",
                    localField: "spare",
                    foreignField: "_id",
                    as: "spare",
                },
            },
            {
                $unwind: "$spare",
            },
            {
                $match: searchFilter,
            },
            {
                $count: "total",
            },
        ]);

        const total =
            totalResult.length > 0
                ? totalResult[0].total
                : 0;

        // -----------------------------
        // GET PAGINATED STOCK
        // -----------------------------

        const stocks = await SpareStock.aggregate([
            {
                $lookup: {
                    from: "spares",
                    localField: "spare",
                    foreignField: "_id",
                    as: "spare",
                },
            },

            {
                $unwind: "$spare",
            },

            {
                $match: searchFilter,
            },

            {
                $lookup: {
                    from: "units",
                    localField: "spare.unit",
                    foreignField: "_id",
                    as: "unit",
                },
            },

            {
                $unwind: {
                    path: "$unit",
                    preserveNullAndEmptyArrays: true,
                },
            },

            {
                $sort: {
                    _id: -1,
                },
            },

            {
                $skip: skip,
            },

            {
                $limit: pageLimit,
            },

            {
                $project: {
                    _id: 1,

                    quantity: 1,

                    createdAt: 1,
                    updatedAt: 1,

                    spare: {
                        _id: "$spare._id",
                        spareName: "$spare.spareName",
                        spareCode: "$spare.spareCode",
                        spareImage: "$spare.spareImage",
                        price: "$spare.price",
                        color: "$spare.color",
                        description: "$spare.description",
                        minimumQty: "$spare.minimumQty",
                        leadTime: "$spare.leadTime",
                    },

                    unit: {
                        _id: "$unit._id",
                        name: "$unit.name",
                        code: "$unit.code",
                    },
                },
            },
        ]);

        const totalPages = Math.max(
            Math.ceil(total / pageLimit),
            1
        );

        res.status(200).json({
            success: true,
            data: stocks,
            total,
            page: currentPage,
            limit: pageLimit,
            totalPages,
        });

    } catch (error) {
        console.error(
            "Error fetching spare inventory:",
            error
        );

        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Download Spare Stock List as Excel (table columns only, all rows matching search)
exports.downloadSparesInventory = async (req, res) => {
    try {
        const {search = ""} = req.query;
        const searchText = String(search).trim();

        const stocks = await SpareStock.aggregate([
            {$lookup: {from: "spares", localField: "spare", foreignField: "_id", as: "spare"}},
            {$unwind: "$spare"},
            {$match: buildStockSearchFilter(searchText)},
            {$sort: {_id: -1}},
            {
                $project: {
                    quantity: 1,
                    spareName: "$spare.spareName",
                    spareCode: "$spare.spareCode",
                    price: "$spare.price",
                    minimumQty: "$spare.minimumQty",
                    leadTime: "$spare.leadTime",
                },
            },
        ]);

        const formatDate = (date) => {
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
        };

        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Spare Stock');

        // Same columns as the Stock List table (Actions excluded)
        const columns = [
            {header: 'S.No', key: 'sNo', width: 8},
            {header: 'Spare Name', key: 'spareName', width: 30},
            {header: 'Spare Code', key: 'spareCode', width: 18},
            {header: 'Price (₹)', key: 'price', width: 15},
            {header: 'Quantity', key: 'quantity', width: 12},
            {header: 'Lead Time', key: 'leadTime', width: 14},
        ];
        const lastCol = String.fromCharCode(64 + columns.length);

        // Report title + applied filters
        worksheet.mergeCells(`A1:${lastCol}1`);
        const titleCell = worksheet.getCell('A1');
        titleCell.value = 'Spare Stock Report';
        titleCell.font = {bold: true, size: 14};
        titleCell.alignment = {horizontal: 'center', vertical: 'middle'};
        worksheet.getRow(1).height = 24;

        worksheet.mergeCells(`A2:${lastCol}2`);
        const filterCell = worksheet.getCell('A2');
        filterCell.value = [
            searchText ? `Search: ${searchText}` : null,
            `Total Records: ${stocks.length}`,
            `Generated On: ${formatDate(new Date())}`,
        ].filter(Boolean).join('   |   ');
        filterCell.font = {italic: true, color: {argb: 'FF555555'}};
        filterCell.alignment = {horizontal: 'center', vertical: 'middle'};

        // Column header row (row 4)
        const HEADER_ROW = 4;
        columns.forEach((col, i) => {
            worksheet.getColumn(i + 1).key = col.key;
            worksheet.getColumn(i + 1).width = col.width;
        });
        const headerRow = worksheet.getRow(HEADER_ROW);
        headerRow.values = columns.map((col) => col.header);
        headerRow.font = {bold: true, color: {argb: 'FFFFFFFF'}};
        headerRow.alignment = {vertical: 'middle', horizontal: 'center'};
        headerRow.height = 22;
        headerRow.eachCell((cell) => {
            cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF4F46E5'}};
        });

        // Data rows
        stocks.forEach((stock, index) => {
            const quantity = Number(stock.quantity) || 0;
            const leadTime = Number(stock.leadTime) || 0;

            const row = worksheet.addRow({
                sNo: index + 1,
                spareName: stock.spareName || '',
                spareCode: stock.spareCode || '',
                price: Number(stock.price) || 0,
                quantity,
                leadTime: leadTime ? `${leadTime} day(s)` : '-',
            });

            row.eachCell({includeEmpty: true}, (cell, colNumber) => {
                cell.alignment = {
                    vertical: 'middle',
                    horizontal: colNumber === 1 || colNumber >= 5 ? 'center' : 'left',
                };
            });

            const priceCell = row.getCell(4);
            priceCell.numFmt = '#,##0.00';
            priceCell.alignment = {vertical: 'middle', horizontal: 'right'};

            // Highlight low stock the same way the table does
            if (quantity <= (Number(stock.minimumQty) || 0)) {
                row.getCell(5).font = {bold: true, color: {argb: 'FFDC2626'}};
            }
        });

        worksheet.autoFilter = {
            from: {row: HEADER_ROW, column: 1},
            to: {row: Math.max(worksheet.rowCount, HEADER_ROW), column: columns.length},
        };
        worksheet.views = [{state: 'frozen', ySplit: HEADER_ROW}];

        const dateStr = new Date().toISOString().split('T')[0];
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename=spare-stock-${dateStr}.xlsx`
        );

        await workbook.xlsx.write(res);
        res.end();

    } catch (error) {
        console.error("Error downloading spare stock:", error);
        res.status(500).json({
            success: false,
            message: "Failed to download spare stock",
            error: error.message,
        });
    }
};

// get Inventory log Transaction
exports.getSpareInventoryLogs = async (req, res) => {
    try {
        const { spareId } = req.params;

        const {
            page = 1,
            limit = 10,
        } = req.query;

        if (!mongoose.Types.ObjectId.isValid(spareId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid spare ID",
            });
        }

        const currentPage = Math.max(
            Number(page) || 1,
            1
        );

        const pageLimit = Math.max(
            Number(limit) || 10,
            1
        );

        const skip =
            (currentPage - 1) * pageLimit;

        // Check spare exists
        const spare = await Spare.findById(spareId)
            .populate("unit");

        if (!spare) {
            return res.status(404).json({
                success: false,
                message: "Spare not found",
            });
        }

        // Total transactions
        const total =
            await SpareStockTransaction.countDocuments({
                spare: spareId,
            });

        // Get transactions
        const transactions =
            await SpareStockTransaction.find({
                spare: spareId,
            })
                .populate("spare", "spareName spareCode")
                .populate("spareStock", "quantity")
                .populate("createdBy", "name")
                .sort({
                    transactionDate: -1,
                    _id: -1,
                })
                .skip(skip)
                .limit(pageLimit);

        const totalPages = Math.max(
            Math.ceil(total / pageLimit),
            1
        );

        res.status(200).json({
            success: true,

            data: transactions,

            spare: {
                _id: spare._id,
                spareName: spare.spareName,
                spareCode: spare.spareCode,
                unit: spare.unit,
            },

            total,
            page: currentPage,
            limit: pageLimit,
            totalPages,
        });

    } catch (error) {
        console.error(
            "Error fetching spare inventory logs:",
            error
        );

        res.status(500).json({
            success: false,
            message:
                error.message ||
                "Failed to fetch spare inventory logs",
        });
    }
};

// Issue spare against the request
exports.issueSpares = async (req, res) => {
    try {
        const {id} = req.params;
        const {spares, remarks} = req.body; // [{ spare: id, issueQty: number }]
        const issuedById = req.user?._id; // adjust to your auth middleware's field

        if (!Array.isArray(spares) || spares.length === 0) {
            return res.status(400).json({message: "No spares provided for issue."});
        }

        const spareRequest = await SpareRequest.findById(id);

        if (!spareRequest) {
            return res.status(404).json({message: "Spare request not found"});
        }

        // map of spareId -> issueQty (ignore zero/invalid entries)
        const issueMap = new Map(
            spares
                .filter((s) => s.spare && Number(s.issueQty) > 0)
                .map((s) => [String(s.spare), Number(s.issueQty)])
        );

        if (issueMap.size === 0) {
            return res.status(400).json({
                message: "Issue quantity must be greater than 0 for at least one spare.",
            });
        }

        // validate against request balance AND stock availability before writing anything
        const stockDocs = new Map();

        for (const item of spareRequest.spares) {
            const spareId = String(item.spare);
            if (!issueMap.has(spareId)) continue;

            const issueQty = issueMap.get(spareId);
            const requestBalance = item.quantity - (item.issuedQty || 0);

            if (issueQty > requestBalance) {
                return res.status(400).json({
                    message: `Issue quantity (${issueQty}) exceeds requested balance (${requestBalance}) for one of the spares.`,
                });
            }

            const stock = await SpareStock.findOne({spare: spareId});
            if (!stock || stock.quantity < issueQty) {
                return res.status(400).json({
                    message: `Insufficient stock for one of the spares. Available: ${stock ? stock.quantity : 0}, Requested:  ${issueQty} Please Make PO.`,
                });
            }

            stockDocs.set(spareId, stock);
        }

        // apply: update request items, stock, and build transaction logs
        const issueTransactionItems = [];
        const stockTransactionDocs = [];

        for (const item of spareRequest.spares) {
            const spareId = String(item.spare);
            if (!issueMap.has(spareId)) continue;

            const issueQty = issueMap.get(spareId);
            const stock = stockDocs.get(spareId);

            const previousQuantity = stock.quantity;
            const newQuantity = previousQuantity - issueQty;

            stock.quantity = newQuantity;
            await stock.save();

            item.issuedQty = (item.issuedQty || 0) + issueQty;

            issueTransactionItems.push({spare: spareId, issuedQty: issueQty});

            stockTransactionDocs.push({
                spare: spareId,
                spareStock: stock._id,
                transactionType: 'OUT',
                quantity: issueQty,
                previousQuantity,
                newQuantity,
                referenceType: 'SPARE_ISSUE',
                referenceId: spareRequest._id,
                remarks: remarks || `Issued against request ${spareRequest.req_number}`,
                createdBy: issuedById || null,
            });
        }

        // recalc status from totals
        const totalRequested = spareRequest.spares.reduce((sum, i) => sum + i.quantity, 0);
        const totalIssued = spareRequest.spares.reduce((sum, i) => sum + (i.issuedQty || 0), 0);

        spareRequest.status =
            totalIssued === 0 ? "PENDING" :
            totalIssued < totalRequested ? "PARTIALLY-ISSUED" :
            "ISSUED";

        await spareRequest.save();

        await SpareIssueTransaction.create({
            spareRequest: spareRequest._id,
            items: issueTransactionItems,
            issuedById: issuedById || null,
            remarks,
        });

        await SpareStockTransaction.insertMany(stockTransactionDocs);

        const populated = await SpareRequest.findById(id)
            .populate({path: "spares.spare", populate: {path: "unit"}})
            .populate("requestedById", "firstName lastName");

        res.status(200).json({
            message: "Spares issued successfully.",
            data: populated,
        });

    } catch (error) {
        console.error("Error issuing spares:", error);
        res.status(500).json({message: error.message});
    }
};

exports.getIssueLogs = async (req, res) => {
    try {
        const {id} = req.params; // spareRequest id

        const logs = await SpareIssueTransaction.find({spareRequest: id})
            .populate({path: "items.spare", select: "spareName spareCode"})
            .populate("issuedById", "firstName lastName")
            .sort({createdAt: -1});

        res.status(200).json({data: logs});

    } catch (error) {
        console.error("Error fetching issue logs:", error);
        res.status(500).json({message: error.message});
    }
};

// exports.getStockTransactions = async (req, res) => {
//     try {
//         const {spareId} = req.params;

//         const filter = spareId ? {spare: spareId} : {};

//         const logs = await SpareStockTransaction.find(filter)
//             .populate("spare", "spareName spareCode")
//             .populate("createdBy", "firstName lastName")
//             .sort({createdAt: -1});

//         res.status(200).json({data: logs});

//     } catch (error) {
//         console.error("Error fetching stock transactions:", error);
//         res.status(500).json({message: error.message});
//     }
// };

