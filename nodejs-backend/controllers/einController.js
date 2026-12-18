const mongoose = require('mongoose');
const EIN = require('../models/EIN');
const inventoryLog = require('../models/InventoryLog');
const Inventory = require('../models/Inventory');
const Product = require("../models/Product");
const ScrapLog = require("../models/ScrapLog");
const ExcelJS = require('exceljs')
const generateDocId = require('@utils/generateDocId');
const MRIN= require('../models/MRIN')

const createEIN = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { einDate, items, createdById } = req.body;

        if (!items || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Items are required"
            });
        }

        // Generate EIN Number
        const einNumber = await generateDocId("EIN", session);

        const newEIN = await EIN.create(
            [{
                einNumber,
                einDate,
                items,
                createdById
            }],
            { session }
        );

        // Commit DB transaction
        await session.commitTransaction();
        session.endSession();

        res.status(201).json({
            success: true,
            message: "Excess Issue Note created successfully",
            data: newEIN
        });

    } catch (error) {
        console.error("Error creating Excess Issue Note:", error);

        await session.abortTransaction();
        session.endSession();

        res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

const getAllEINs = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            status,
            startDate,
            endDate
        } = req.query;

        const pageNum = Number(page);
        const limitNum = Number(limit);
        const skip = (pageNum - 1) * limitNum;

        const query = {
            isDeleted: false
        };

        if (status && ['pending', 'completed'].includes(status)) {
            query["items.status"] = status;
        }

        // Date filter
        if (startDate || endDate) {
            query.einDate = {};

            if (startDate) {
                query.einDate.$gte = new Date(startDate);
            }

            if (endDate) {
                query.einDate.$lte = new Date(endDate);
            }
        }

        // Search
        if (search) {
            query.$or = [
                { einNumber: { $regex: search, $options: "i" } }
            ];
        }

        const total = await EIN.countDocuments(query);

        const eins = await EIN.aggregate([
            { $match: query },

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
            { $unwind: { path: '$createdBy', preserveNullAndEmptyArrays: true } },

            {
                $lookup: {
                    from: 'users',
                    localField: 'finalUpdatedById',
                    foreignField: '_id',
                    as: 'updatedBy'
                }
            },
            { $unwind: { path: '$updatedBy', preserveNullAndEmptyArrays: true } },

            {
                $project: {
                    einNumber: 1,
                    einDate: 1,
                    items: 1,

                    createdByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    { $ifNull: ["$createdBy.firstName", ""] },
                                    " ",
                                    { $ifNull: ["$createdBy.lastName", ""] }
                                ]
                            }
                        }
                    },
                    updatedByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    { $ifNull: ["$updatedBy.firstName", ""] },
                                    " ",
                                    { $ifNull: ["$updatedBy.lastName", ""] }
                                ]
                            }
                        }
                    }
                }
            },

            { $sort: { createdAt: -1 } },
            { $skip: skip },
            { $limit: limitNum }
        ]);

        res.status(200).json({
            success: true,
            message: "EINs fetched successfully",
            data: eins,
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                pages: Math.ceil(total / limitNum)
            }
        });

    } catch (error) {
        console.error("Error fetching EINs:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

const getEinPendings = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            startDate,
            endDate
        } = req.query;

        const pageNum = Number(page);
        const limitNum = Number(limit);
        const skip = (pageNum - 1) * limitNum;

        const query = {
            isDeleted: false,
        };

        // Add date range filter
        if (startDate || endDate) {
            query.einDate = {};

            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                query.einDate.$gte = start;
            }
            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                query.einDate.$lte = end;
            }
        }

        // Search
        if (search) {
            query.$or = [
                { einNumber: { $regex: search, $options: "i" } }
            ];
        }

        // Pending items filter
        query["items.status"] = "pending";

        const total = await EIN.countDocuments(query);

        const eins = await EIN.aggregate([
            { $match: query },
            {
                $project: {
                    einNumber: 1,
                    einDate: 1,
                    items: {
                        $filter: {
                            input: "$items",
                            as: "item",
                            cond: { $eq: ["$$item.status", "pending"] }
                        }
                    }
                }
            },
            { $sort: { createdAt: -1 } },
            { $skip: skip },
            { $limit: limitNum }
        ]);

        res.status(200).json({
            success: true,
            message: "EINs fetched successfully",
            data: eins,
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                pages: Math.ceil(total / limitNum)
            }
        });

    } catch (error) {
        console.error("Error fetching EINs:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

// const getEinPendings = async (req, res) => {
//     try {
//         const {
//             page = 1,
//             limit = 10,
//             search = '',
//             startDate,
//             endDate
//         } = req.query;

//         const pageNum = Number(page);
//         const limitNum = Number(limit);
//         const skip = (pageNum - 1) * limitNum;

//         const matchStage = {
//             isDeleted: false
//         };

//         // Date filter
//         if (startDate || endDate) {
//             matchStage.einDate = {};
//             if (startDate) matchStage.einDate.$gte = new Date(startDate);
//             if (endDate) matchStage.einDate.$lte = new Date(endDate);
//         }

//         // Search
//         if (search) {
//             matchStage.$or = [
//                 { einNumber: { $regex: search, $options: "i" } }
//             ];
//         }

//         // Aggregation pipeline to get only EINs where all items are pending
//         const pipeline = [
//             { $match: matchStage },
//             {
//                 $addFields: {
//                     // Check if any item is not pending
//                     hasNonPendingItems: {
//                         $reduce: {
//                             input: "$items",
//                             initialValue: false,
//                             in: {
//                                 $or: [
//                                     "$$value",
//                                     { $ne: ["$$this.status", "pending"] }
//                                 ]
//                             }
//                         }
//                     }
//                 }
//             },
//             {
//                 // Filter out EINs that have any non-pending items
//                 $match: {
//                     hasNonPendingItems: false
//                 }
//             },
//             {
//                 // Remove the temporary field
//                 $project: {
//                     hasNonPendingItems: 0
//                 }
//             }
//         ];

//         // Get total count for pagination
//         const countPipeline = [...pipeline, { $count: "total" }];
//         const countResult = await EIN.aggregate(countPipeline);
//         const total = countResult[0]?.total || 0;

//         // Add pagination and sorting
//         pipeline.push(
//             { $sort: { createdAt: -1 } },
//             { $skip: skip },
//             { $limit: limitNum }
//         );

//         const eins = await EIN.aggregate(pipeline);

//         res.status(200).json({
//             success: true,
//             message: "Pending EINs fetched successfully",
//             data: eins,
//             pagination: {
//                 total,
//                 page: pageNum,
//                 limit: limitNum,
//                 pages: Math.ceil(total / limitNum)
//             }
//         });

//     } catch (error) {
//         console.error("Error fetching pending EINs:", error);
//         res.status(500).json({
//             success: false,
//             message: "Internal Server Error"
//         });
//     }
// };

const getEINById = async (req, res) => {
    try {
        const { id } = req.params;

        const ein = await EIN.findById(id);

        if (!ein) {
            return res.status(404).json({
                success: false,
                message: "EIN not found"
            });
        }

        res.status(200).json({
            success: true,
            data: ein
        });

    } catch (error) {

        console.error("Error fetching EIN:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }
};

const updateEIN = async (req, res) => {
    try {
        const { id } = req.params;
        const { einDate, items, updatedById } = req.body;

        if (!items || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Items are required"
            });
        }

        const updatedEIN = await EIN.findByIdAndUpdate(
            id,
            {
                einDate,
                items,
                updatedById
            },
            { new: true }
        );

        if (!updatedEIN) {
            return res.status(404).json({
                success: false,
                message: "EIN not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "EIN updated successfully",
            data: updatedEIN
        });

    } catch (error) {
        console.error("Error updating EIN:", error);
        res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

// Get Inventory Log with GRN details for a product
const getInventoryLogEin = async (req, res) => {
    try {

        const inventoryLogData = await inventoryLog.find({
            productId: req.params.id,
            availableQty: { $gt: 0 }
        })
            .populate('grnId', 'grnNumber grnDate traceability')
            .lean();

        const wipData = await Inventory.findOne({ productId: req.params.id })
            .select('wip lastGrn')
            .populate('lastGrn', 'grnNumber')
            .lean();

        res.json({ data: { inventoryLogData, wipData } });

    } catch (err) {

        console.error("Inventory Log Error:", err);

        res.status(500).json({
            message: "Failed to fetch inventory log",
            error: err.message
        });

    }
};

// const updateStoreEIN = async (req, res) => {
//     try {
//         const { id } = req.params;
//         const { einNumber, items } = req.body;

//         const existingEIN = await EIN.findById(id);

//         if (!existingEIN) {
//             return res.status(404).json({
//                 success: false,
//                 message: "EIN not found"
//             });
//         }

//         // Process each item: reduce WIP and/or inventory + inventoryLog
//         for (let i = 0; i < existingEIN.items.length; i++) {
//             const update = items[i];
//             if (!update) continue;

//             const productId = existingEIN.items[i].productId;
//             const grnDetails = update.grnDetails || [];
//             const wipQty = Number(update.wipQty) || 0;
//             const wipProductId = update.productId || productId;

//             // Reduce WIP if wipQty > 0 
//             if (wipQty > 0) {
//                 const wipDoc = await Inventory.findOne({ productId: wipProductId });

//                 if (!wipDoc) {
//                     return res.status(400).json({
//                         success: false,
//                         message: `Inventory record not found for product ${wipProductId}`
//                     });
//                 }

//                 if (wipDoc.wip < wipQty) {
//                     return res.status(400).json({
//                         success: false,
//                         message: `Insufficient WIP stock for product ${wipProductId}. Available: ${wipDoc.wip}, Requested: ${wipQty}`
//                     });
//                 }

//                 wipDoc.wip -= wipQty;
//                 await wipDoc.save();
//             }

//             // Reduce inventoryLog + main Inventory for each grnDetail 
//             for (const grn of grnDetails) {
//                 const grnId = grn.grnId;
//                 const grnIssuedQty = Number(grn.issuedQty) || 0;
//                 const breakdownId = grn.breakdownId || null;

//                 if (!grnIssuedQty) continue; // nothing to deduct

//                 // Inventory log
//                 const inventoryLogDoc = await inventoryLog.findOne({
//                     productId,
//                     grnId,
//                     breakdownId
//                 });

//                 if (!inventoryLogDoc) {
//                     return res.status(400).json({
//                         success: false,
//                         message: `Inventory log not found for product ${productId}, GRN ${grnId}${breakdownId ? `, breakdown ${breakdownId}` : ""}`
//                     });
//                 }

//                 const previousQty = inventoryLogDoc.availableQty;
//                 const newQty = previousQty - grnIssuedQty;

//                 if (newQty < 0) {
//                     return res.status(400).json({
//                         success: false,
//                         message: `Insufficient stock in inventory log for product ${productId}, GRN ${grnId}. Available: ${previousQty}, Requested: ${grnIssuedQty}`
//                     });
//                 }

//                 inventoryLogDoc.quantityLogs.push({
//                     previousQty,
//                     newQty,
//                     changedQty: grnIssuedQty,
//                     einId: id,
//                     timestamp: new Date()
//                 });

//                 inventoryLogDoc.availableQty = newQty;
//                 await inventoryLogDoc.save();

//                 // Main inventory
//                 const inventoryDoc = await Inventory.findOne({ productId });

//                 if (!inventoryDoc) {
//                     return res.status(400).json({
//                         success: false,
//                         message: `Inventory not found for product ${productId}`
//                     });
//                 }

//                 if (inventoryDoc.quantity < grnIssuedQty) {
//                     return res.status(400).json({
//                         success: false,
//                         message: `Insufficient main inventory for product ${productId}. Available: ${inventoryDoc.quantity}, Requested: ${grnIssuedQty}`
//                     });
//                 }

//                 inventoryDoc.quantity -= grnIssuedQty;
//                 await inventoryDoc.save();

//                 // Product InventoryLog Update
//                 const product = await Product.findById(productId);

//                 if (product) {
//                     const lastLog =
//                         product.inventoryLogs.length > 0
//                             ? product.inventoryLogs[product.inventoryLogs.length - 1]
//                             : null

//                     const previousBalance = lastLog ? lastLog.balanceStock : 0;

//                     const newBalance = Number(previousBalance) - Number(update.issueQty);

//                     product.inventoryLogs.push({
//                         date: new Date(),
//                         referenceNo: `EIN-${einNumber}`,
//                         openingStock: update.issueQty,
//                         balanceStock: newBalance,
//                         signType: "decrease"
//                     });

//                     await product.save()
//                 }
//             }
//         }

//         // Update EIN items with the editable fields
//         const updatedItems = existingEIN.items.map((item, index) => {
//             const update = items[index] || {};

//             return {
//                 ...item.toObject(),
//                 issueQty: update.issueQty ?? item.issueQty,
//                 grnNo: update.grnNo ?? item.grnNo,
//                 grnDetails: update.grnDetails ?? item.grnDetails,
//                 issueDate: update.issueDate ?? item.issueDate,
//                 remarks: update.remarks ?? item.remarks,
//                 operatorCode: update.operatorCode ?? item.operatorCode
//             };
//         });

//         existingEIN.items = updatedItems;
//         existingEIN.status = "completed";

//         await existingEIN.save();

//         return res.status(200).json({
//             success: true,
//             message: "EIN updated successfully",
//             data: existingEIN
//         });

//     } catch (error) {
//         console.error("Error updating EIN:", error);
//         res.status(500).json({
//             success: false,
//             message: "Internal Server Error",
//             error: error.message
//         });
//     }
// };

// Accept single EIN item controller
const acceptEINItem = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {
            einId,
            productId,
            issueQty,
            issueDate,
            grnNo,
            grnDetails,
            wipQty,
            wipProductId,
            einNumber,
            itemIndex,
            remarks,
            operatorCode
        } = req.body;

        // Get the EIN document
        const ein = await EIN.findById(einId).session(session);

        if (!ein) {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: "EIN not found"
            });
        }

        const item = ein.items[itemIndex];

        // Check if already processed
        if (item.status === "completed" || item.status === "scrapped") {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Item already ${item.status}`
            });
        }

        // Reduce WIP if wipQty > 0
        if (wipQty > 0) {
            const wipDoc = await Inventory.findOne({ productId: wipProductId }).session(session);

            if (!wipDoc) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Inventory record not found for product ${wipProductId}`
                });
            }

            if (wipDoc.wip < wipQty) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Insufficient WIP stock. Available: ${wipDoc.wip}, Requested: ${wipQty}`
                });
            }

            wipDoc.wip -= wipQty;
            await wipDoc.save({ session });
        }

        // Reduce inventory for each GRN detail
        for (const grn of grnDetails) {
            const grnId = grn.grnId;
            const grnIssuedQty = Number(grn.issuedQty) || 0;
            const breakdownId = grn.breakdownId || null;

            if (!grnIssuedQty) continue;

            // Update inventory log
            const inventoryLogDoc = await inventoryLog.findOne({
                productId,
                grnId,
                breakdownId
            }).session(session);

            if (!inventoryLogDoc) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Inventory log not found for product ${productId}`
                });
            }

            const previousQty = inventoryLogDoc.availableQty;
            const newQty = previousQty - grnIssuedQty;

            if (newQty < 0) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Insufficient stock. Available: ${previousQty}, Requested: ${grnIssuedQty}`
                });
            }

            inventoryLogDoc.quantityLogs.push({
                previousQty,
                newQty,
                changedQty: grnIssuedQty,
                einId: einId,
                timestamp: new Date()
            });

            inventoryLogDoc.availableQty = newQty;
            await inventoryLogDoc.save({ session });

            // Update main inventory
            const inventoryDoc = await Inventory.findOne({ productId }).session(session);

            if (!inventoryDoc) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Inventory not found for product ${productId}`
                });
            }

            if (inventoryDoc.quantity < grnIssuedQty) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Insufficient main inventory`
                });
            }

            inventoryDoc.quantity -= grnIssuedQty;
            await inventoryDoc.save({ session });
        }

        // Update product inventory logs
        const product = await Product.findById(productId).session(session);
        if (product) {
            const lastLog = product.inventoryLogs.length > 0
                ? product.inventoryLogs[product.inventoryLogs.length - 1]
                : null;

            const previousBalance = lastLog ? lastLog.balanceStock : 0;
            const newBalance = previousBalance - issueQty;

            product.inventoryLogs.push({
                date: new Date(),
                referenceNo: einNumber,
                openingStock: issueQty,
                balanceStock: newBalance,
                signType: "decrease"
            });

            await product.save({ session });
        }

        // Update the specific item status in EIN
        item.issueQty = issueQty ?? item.issueQty;
        item.grnNo = grnNo ?? item.grnNo,
            item.grnDetails = grnDetails ?? item.grnDetails;
        item.issueDate = issueDate ?? new Date();
        item.remarks = remarks ?? item.remarks;
        item.operatorCode = operatorCode ?? item.operatorCode;
        item.status = "completed";

        await ein.save({ session });

        await session.commitTransaction();

        return res.status(200).json({
            success: true,
            message: "Item accepted successfully",
            data: ein.items[itemIndex]
        });

    } catch (error) {
        await session.abortTransaction();
        console.error("Error accepting EIN item:", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error",
            error: error.message
        });
    } finally {
        session.endSession();
    }
};

// Scrap single EIN item controller
const scrapEINItem = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { einId, productId, itemIndex, isScrapped } = req.body;

        const ein = await EIN.findById(einId).session(session);

        if (!ein) {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: "EIN not found"
            });
        }

        const item = ein.items[itemIndex];

        // Check if already processed
        if (item.status === "completed" || item.status === "scrapped") {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Item already ${item.status}`
            });
        }

        // Update the item status to scrapped
        ein.items[itemIndex].status = "completed";
        ein.items[itemIndex].isScrapped = true;

        // You can create a ScrapLog
        await ScrapLog.create([{
            einId: einId,
            productId: productId,
            quantity: item.requiredQty,
            // reason: "Manual scrapping",
            scrappedAt: new Date()
        }], { session });

        await ein.save({ session });

        await session.commitTransaction();

        return res.status(200).json({
            success: true,
            message: "Item scrapped successfully",
            data: ein.items[itemIndex]
        });

    } catch (error) {
        await session.abortTransaction();
        console.error("Error scrapping EIN item:", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error",
            error: error.message
        });
    } finally {
        session.endSession();
    }
};

const viewEinById = async (req, res) => {
    try {
        const { id } = req.params;

        const ein = await EIN.findById(id);

        if (!ein) {
            return res.status(404).json({
                success: false,
                message: "EIN not found"
            });
        }

        res.status(200).json({
            success: true,
            data: ein
        });

    } catch (error) {

        console.error("Error fetching EIN:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }
};

const downloadEinReport = async (req, res) => {
    try {
        const {
            search = '',
            status,
            startDate,
            endDate
        } = req.query;

        // Build query (same as getAllEINs)
        const query = {
            isDeleted: false
        };

        if (status && ['pending', 'completed'].includes(status)) {
            query["items.status"] = status;
        }

        // Date filter
        if (startDate || endDate) {
            query.einDate = {};

            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                query.einDate.$gte = start;
            }

            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                query.einDate.$lte = end;
            }
        }

        // Search
        if (search) {
            query.$or = [
                { einNumber: { $regex: search, $options: "i" } }
            ];
        }

        // Get ALL EINs without pagination
        const eins = await EIN.aggregate([
            { $match: query },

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
            { $unwind: { path: '$createdBy', preserveNullAndEmptyArrays: true } },

            {
                $lookup: {
                    from: 'users',
                    localField: 'finalUpdatedById',
                    foreignField: '_id',
                    as: 'updatedBy'
                }
            },
            { $unwind: { path: '$updatedBy', preserveNullAndEmptyArrays: true } },

            {
                $project: {
                    einNumber: 1,
                    einDate: 1,
                    items: 1,
                    createdAt: 1,
                    updatedAt: 1,

                    createdByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    { $ifNull: ["$createdBy.firstName", ""] },
                                    " ",
                                    { $ifNull: ["$createdBy.lastName", ""] }
                                ]
                            }
                        }
                    },
                    updatedByName: {
                        $trim: {
                            input: {
                                $concat: [
                                    { $ifNull: ["$updatedBy.firstName", ""] },
                                    " ",
                                    { $ifNull: ["$updatedBy.lastName", ""] }
                                ]
                            }
                        }
                    }
                }
            },

            { $sort: { createdAt: -1 } }
        ]);

        // Create Excel workbook
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('EIN Report');

        // Add headers
        worksheet.columns = [
            { header: 'EIN Number', key: 'einNumber', width: 20 },
            { header: 'EIN Date', key: 'einDate', width: 15 },
            { header: 'Total Items', key: 'totalItems', width: 12 },
            { header: 'Item Names', key: 'itemNames', width: 30 },
            { header: 'Item Codes', key: 'itemCodes', width: 20 },
            { header: 'Item Required Qty', key: 'itemRequiredQty', width: 15 },
            { header: 'Item Issued Qty', key: 'itemIssuedQty', width: 15 },
            { header: 'Item Statuses', key: 'itemStatuses', width: 15 },
            { header: 'Status', key: 'status', width: 15 },
            { header: 'Item Prices', key: 'itemPrices', width: 15 },
            { header: 'Item Total Amounts', key: 'itemTotalAmounts', width: 15 },
            { header: 'Created By', key: 'createdBy', width: 20 },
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
        eins.forEach(ein => {
            // Extract item information from the embedded items array
            const itemNames = ein.items?.map(item => item.partDescription || 'Unknown') || [];
            const itemCodes = ein.items?.map(item => item.partNumber || 'N/A') || [];
            const itemRequiredQty = ein.items?.map(item => `${item.requiredQty || 0} ${item.uom || ''}`) || [];
            const itemIssuedQty = ein.items?.map(item => `${item.issueQty || 0} ${item.uom || ''}`) || [];
            const itemStatuses = ein.items?.map(item => item.status.charAt(0).toUpperCase() + item.status.slice(1) || 'N/A') || [];
            const status = ein.items?.map(item => {
                if (item?.status?.toLowerCase() === 'pending') return '';
                return item.isScrapped ? 'Scrapped' : 'Inward';
            }) || [];
            const itemPrices = ein.items?.map(item => `₹${item.price || 0}`) || [];
            const itemTotalAmounts = ein.items?.map(item => `₹${item.totalValue || 0}`) || [];

            worksheet.addRow({
                einNumber: ein.einNumber,
                einDate: formatDate(ein.einDate),
                totalItems: ein.items?.length || 0,
                itemNames: itemNames.join('\n'),
                itemCodes: itemCodes.join('\n'),
                itemRequiredQty: itemRequiredQty.join('\n'),
                itemIssuedQty: itemIssuedQty.join('\n'),
                itemStatuses: itemStatuses.join('\n'),
                status: status.join('\n'),
                itemPrices: itemPrices.join('\n'),
                itemTotalAmounts: itemTotalAmounts.join('\n'),
                createdBy: ein.createdByName || '',
                // updatedBy: ein.updatedByName || '',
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

            // Apply wrapping to item-related columns (columns 6-11)
            for (let j = 4; j <= 11; j++) {
                const cell = row.getCell(j);
                cell.alignment = {
                    wrapText: true,
                    vertical: 'top'
                };
            }

            // Apply alignment to other columns
            row.getCell(2).alignment = { vertical: 'top' }; // EIN Date
            row.getCell(3).alignment = { vertical: 'top' }; // Total Items
            row.getCell(12).alignment = { vertical: 'top' }; // Created By
            // row.getCell(13).alignment = { vertical: 'top' }; // Updated By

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
        worksheet.getColumn(1).width = 20; // EIN Number
        worksheet.getColumn(2).width = 15; // EIN Date
        worksheet.getColumn(3).width = 12; // Total Items
        worksheet.getColumn(4).width = 30; // Item Names
        worksheet.getColumn(5).width = 20; // Item Codes
        worksheet.getColumn(6).width = 20; // Item Required Qty
        worksheet.getColumn(7).width = 20; // Item Issued Qty
        worksheet.getColumn(8).width = 15; // Item Statuses
        worksheet.getColumn(9).width = 15; // Item Statuses
        worksheet.getColumn(10).width = 15; // Item Prices
        worksheet.getColumn(11).width = 20; // Item Total Amounts
        worksheet.getColumn(12).width = 20; // Created By
        // worksheet.getColumn(13).width = 20; // Updated By

        // Set response headers for Excel download
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename=ein-report-${formatDate(new Date())}.xlsx`
        );

        // Write to response
        await workbook.xlsx.write(res);
        res.end();

    } catch (error) {
        console.error("Error generating EIN report:", error);
        res.status(500).json({
            success: false,
            message: "Error generating report",
            error: error.message
        });
    }
};

const getScrapLogs = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            startDate,
            endDate
        } = req.query;

        const skip = (page - 1) * limit;

        let filter = {};

        if (startDate || endDate) {
            filter.scrappedAt = {};

            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                filter.scrappedAt.$gte = start;
            }

            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                filter.scrappedAt.$lte = end;
            }
        }

        const [logs, total] = await Promise.all([
            ScrapLog.find(filter)
                .sort({ scrappedAt: -1 })
                .skip(skip)
                .limit(Number(limit))
                .populate("productId", "name code"),
            ScrapLog.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            data: {
                scraps: logs,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (error) {
        console.error("Error fetching scrap logs:", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error",
            error: error.message
        });
    }
};

/// For Get ALL MRIN

const getAllMRINsWithSearch = async (req, res) => {
    try {
        const {search = '', limit = 50} = req.query;
        const numLimit = parseInt(limit);

        // Build query
        const query = {
            isElligibleRouteCard: true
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

module.exports = {
    createEIN,
    getAllEINs,
    getEinPendings,
    getEINById,
    updateEIN,
    // updateStoreEIN,
    acceptEINItem,
    scrapEINItem,
    viewEinById,
    getInventoryLogEin,
    downloadEinReport,
    getScrapLogs,
    getAllMRINsWithSearch
}