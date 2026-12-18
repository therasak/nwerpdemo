const BOM = require('../models/BOM')
const Role = require('../models/Role')
const Inventory = require('../models/Inventory')
const SaleOrder = require('../models/SaleOrder')
const WorkFlow = require('../models/WorkFlow');
const inventoryLog = require('../models/InventoryLog')
const mongoose = require('mongoose');
const MRIN = require('../models/MRIN')
const User = require('../models/User')
const RouteCard = require('../models/RouteCard');
const router = require('../routes/adminRoutes');
const FinalGood = require('../models/FinalGood')
const FinalGoodLog = require('../models/FinalGoodLog');
const getImageUrl = require("@utils/getImageUrl");
const generateDocId = require('@utils/generateDocId');
const {evaluateProductionFlow} = require('@utils/routeCardStatus');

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
        const matchQuery = {isApproved: true, isElligibleRouteCard: true};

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


        pipeline.push({
            $lookup: {
                from: "products", // Product collection name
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
            // Newest created MRIN first
            {$sort: {createdAt: -1, _id: -1}},
            {$skip: skip},
            {$limit: Number(limit)}
        );

        const mrins = await MRIN.aggregate(pipeline);
        // console.log(mrins)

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
                    name: mrin.finalGood.name,
                    code: mrin.finalGood.code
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
            isEdit: mrin.isEdit,
            fromInsufficient: mrin.fromInsufficient,
            createdAt: formatDate(mrin.createdAt),
            updatedAt: formatDate(mrin.updatedAt),
            itemsCount: mrin.items?.length || 0,
            isEligibleStock: mrin?.isEligibleStock,
            testingFlow: mrin?.testingFlow,
            productionFlow: mrin?.productionFlow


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

const getMRINforRouteCreate = async (req, res) => {
    try {
        const {id} = req.params;

        // First, check if route card exists for this MRIN
        const existingRouteCard = await RouteCard.findOne({mrin: id});

        if (existingRouteCard) {
            // If route card exists, get the populated MRIN data
            const populatedMRIN = await MRIN.findById(id)
                .populate({
                    path: 'finalGood',
                    select: 'name code customer supplier_part_number description',
                    populate: {
                        path: 'customer',
                        select: 'name email phone code'
                    }
                })
                .select('finalGood mrinNumber createdAt shopOrderQty')
                .populate({
                    path: 'saleOrderId',
                    select: 'billTo',
                    populate: {path: 'billTo', select: 'name email phone code'}
                });

            // Return the saved data with populated MRIN
            return res.status(200).json({
                success: true,
                message: 'Existing route card data fetched successfully',
                data: {
                    MRINData: populatedMRIN,
                    routeCardData: existingRouteCard.routeCardData,
                    workFlowData: null // Not needed when route card exists
                },
                isEdit: true,
            });
        }

        // If no route card exists, fetch MRIN with nested populate
        const MRINData = await MRIN.findById(id)
            .populate({
                path: 'finalGood',
                select: 'name code customer supplier_part_number description',
                populate: {
                    path: 'customer',
                    select: 'name email code phone'
                }
            })
            .populate({
                path: 'saleOrderId',
                select: 'billTo',
                populate: {path: 'billTo', select: 'name email phone code'}
            })
            .select('finalGood mrinNumber createdAt shopOrderQty');

        // Handle MRIN not found
        if (!MRINData) {
            return res.status(404).json({
                success: false,
                message: 'MRIN not found'
            });
        }

        // Fetch workflow using populated finalGood
        const workFlowData = await WorkFlow.find({
            final_good: MRINData.finalGood._id
        });

        // Send success response with workflow data (no route card data)
        res.status(200).json({
            success: true,
            message: 'MRIN data fetched successfully',
            data: {
                MRINData,
                workFlowData: workFlowData[0] || null,
                routeCardData: null // No existing route card
            }
        });

    } catch (err) {
        console.error(err);

        // Proper error response
        res.status(500).json({
            success: false,
            message: 'Internal Server Error',
            error: err.message
        });
    }
};
//Customer Data for Route Card
const getCustomersForRouteCard = async (req, res) => {
    try {
        const {search = '', status} = req.query;

        // Build query
        const query = {
            isDeleted: false,
            user_type: 3
        };

        // Add filters
        if (status) query.status = status;
        if (search) {
            query.$or = [
                {firstName: {$regex: search, $options: 'i'}},
                {lastName: {$regex: search, $options: 'i'}},
                {email: {$regex: search, $options: 'i'}},
                {phone: {$regex: search, $options: 'i'}},
            ];
        }

        // Get all matching customers without pagination
        const Staffs = await User.find(query)
            .collation({locale: 'en', strength: 2}) // case-insensitive
            .sort({name: 1});


        res.status(200).json({
            success: true,
            message: 'Staff fetched successfully',
            data: {
                staffs: Staffs,
                count: Staffs.length
            }
        });
    } catch (err) {
        console.error('Error fetching customers:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching customers',
            error: err.message
        });
    }
};

// Helper fucntion for check prevous operation qty
const isTestingFlowCompleted = (rows, shopOrderQty) => {
    if (!rows || rows.length === 0) return false;

    // Group rows by operation number
    const operationMap = {};

    rows.forEach((row) => {
        if (row.operation_no == null) return;

        if (!operationMap[row.operation_no]) {
            operationMap[row.operation_no] = [];
        }

        operationMap[row.operation_no].push(row);
    });

    const operations = Object.keys(operationMap)
        .map(Number)
        .sort((a, b) => a - b);

    let previousTargetQty = shopOrderQty;

    for (const operationNo of operations) {
        const group = operationMap[operationNo];

        const totalOkQty = group.reduce(
            (sum, row) => sum + (Number(row.totalOkQty) || 0),
            0
        );

        if (totalOkQty < previousTargetQty) {
            return false;
        }

        previousTargetQty = totalOkQty;
    }

    return true;
};

// productionFlow is worked out from the saved rows rather than taken from the
// request: only the production page sent it, so saves from the testing page
// left it stale (testing completed, production still pending).
const syncProductionFlow = async (mrinId, rows) => {
    const mrin = await MRIN.findById(mrinId).select('shopOrderQty');
    if (!mrin) return;

    const {status} = evaluateProductionFlow(rows, mrin.shopOrderQty);
    await MRIN.updateOne({_id: mrinId}, {$set: {productionFlow: status}});
};

const createRouteCard = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {mrinId, routeCardData} = req.body;


        // Validate required fields
        if (!mrinId) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: 'MRIN ID is required'
            });
        }

        if (!routeCardData || !routeCardData.rows) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: 'Route card data with rows is required'
            });
        }

        // Check if route card already exists for this MRIN
        let routeCard = await RouteCard.findOne({mrin: mrinId});

        let isEligibleInventory = false;
        let totalOkQty = 0;
        let pendingMRIN = "pending";
        let testingFlow = "pending";

        if (routeCard) {
            // Capture previous totalOkQty BEFORE updating route card
            let previousOkQty = 0;
            const previousRows = routeCard.routeCardData?.rows || [];
            previousRows.forEach((val) => {
                if (val.processName?.trim().toLowerCase() === "packing" && Number(val.totalOkQty) > 0) {
                    console.log(`Adding ${val.totalOkQty} to totalOkQty from process ${val.processName}`);

                    previousOkQty += Number(val.totalOkQty);
                }
            });

            // Update route card with new data
            routeCard.routeCardData = routeCardData;
            await routeCard.save();
            await syncProductionFlow(routeCard.mrin, routeCard.routeCardData.rows);

            // Calculate NEW total ok qty from updated rows
            routeCard.routeCardData.rows.forEach((val) => {
                if (val.processName?.trim().toLowerCase() === "packing" && Number(val.totalOkQty) > 0) {
                    isEligibleInventory = true;
                    console.log(`Adding ${val.totalOkQty} to totalOkQty from process ${val.processName}`);
                    totalOkQty = Number(totalOkQty) + Number(val.totalOkQty);
                }
            });

            // Only add the DIFFERENCE (newly added qty), not the full total
            const newlyAddedQty = totalOkQty - previousOkQty;

            // Only proceed if something new was actually added
            if (isEligibleInventory && newlyAddedQty > 0) {

                const mrinData = await MRIN.findById(routeCard.mrin)
                    .select("finalGood shopOrderQty isEligibleStock");

                if (!mrinData) {
                    throw new Error("MRIN not found");
                }

                const productId = mrinData.finalGood;
                const qtyToAdd = newlyAddedQty; // Use delta, not total
                const userId = req.user;

                // Check if inventory already exists
                let inventory = await FinalGood.findOne({
                    productId: productId,
                    isDeleted: false
                });

                // Determine new eligibility and pending status based on total OK quantity
                if (totalOkQty == mrinData.shopOrderQty) {
                    pendingMRIN = "completed";
                    testingFlow = "completed";
                    isEligibleInventory = false;
                } else {
                    pendingMRIN = "pending";
                }

                const isEligibleStock = pendingMRIN === "completed";

                const updateMrin = await MRIN.findOneAndUpdate(
                    {_id: routeCard.mrin},
                    {
                        $set: {
                            isEligibleStock: isEligibleStock,
                            pendingMRIN: pendingMRIN,
                            testingFlow: testingFlow
                        }
                    },
                    {new: true}
                );

                if (inventory) {
                    // FIX: Add only newly added qty, not cumulative total
                    inventory.quantity += qtyToAdd;
                    await inventory.save();

                    //  FIX: Log only the newly added qty
                    await FinalGoodLog.create({
                        productId: productId,
                        mrin: routeCard.mrin,
                        routeCard: routeCard._id,
                        openingQty: qtyToAdd,
                        availableQty: qtyToAdd,
                        user: userId
                    });

                } else {
                    // Create new inventory
                    inventory = await FinalGood.create({
                        productId: productId,
                        quantity: qtyToAdd,
                        userId: userId,
                        inventory_history: [
                            {
                                quantity: qtyToAdd,
                                type: "stock_in",
                                adjustment: qtyToAdd,
                                referenceId: routeCard._id,
                                referenceType: "adjustment",
                                createdBy: userId,
                                notes: "Initial stock from Route Card"
                            }
                        ]
                    });

                    // Log only the newly added qty
                    await FinalGoodLog.create({
                        productId: productId,
                        mrin: routeCard.mrin,
                        routeCard: routeCard._id,
                        openingQty: qtyToAdd,
                        availableQty: qtyToAdd,
                        user: userId
                    });
                }
            }

            return res.status(200).json({
                success: true,
                message: 'Route card updated successfully',
                data: routeCard
            });

        } else {
            // Create new route card
            const routeCardNumber = await generateDocId("RC", session);

            routeCard = new RouteCard({
                mrin: mrinId,
                routeCardNumber,
                routeCardData: routeCardData
            });

            await routeCard.save();
            await syncProductionFlow(mrinId, routeCard.routeCardData.rows);

            return res.status(201).json({
                success: true,
                message: 'Route card created successfully',
                data: routeCard
            });
        }

        await session.commitTransaction();

    } catch (error) {
        console.error('Error in createRouteCard:', error);
        await session.abortTransaction();
        return res.status(500).json({
            success: false,
            message: 'Failed to save route card',
            error: error.message
        });
    }
};

const getUserRole = async (req, res) => {
    try {
        const roles = await Role.find({
            roleName: {
                $in: ["Quality Control", "Operator"]
            }
        });

        if (!roles || roles.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Required roles not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Roles fetched successfully.",
            data: roles
        });

    } catch (error) {
        console.error("Error fetching roles:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error.",
            error: error.message
        });
    }
}


module.exports = {
    getAllProductionMRIN,
    getMRINforRouteCreate,
    getCustomersForRouteCard,
    createRouteCard,
    getUserRole
}