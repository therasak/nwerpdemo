const mongoose = require("mongoose");
const SparePurchase = require("../models/SparePurchase");
const generateDocId = require('@utils/generateDocId');

const createSparePurchase = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
        const {
            orderDate, spareRequest, orderType, status, deliveryDate,
            currencyId, billFrom, billTo, shippingTo, receiverName,
            receiverPhone, spares, totalAmount, amortization, freight,
            bank, createdUser,
        } = req.body;

        // --- validation block (all early returns now abort + end session) ---
        const fail = async (statusCode, message, extra = {}) => {
            await session.abortTransaction();
            session.endSession();
            return res.status(statusCode).json({success: false, message, ...extra});
        };

        if (!orderType) return await fail(400, "Order type is required");
        if (!["Request", "New"].includes(orderType)) return await fail(400, "Invalid order type. It must be Request or New");
        if (!billFrom) return await fail(400, "Bill From is required");
        if (!billTo) return await fail(400, "Bill To is required");
        if (!spares || !Array.isArray(spares) || spares.length === 0) return await fail(400, "At least one spare item is required");
        if (totalAmount === undefined || totalAmount === null) return await fail(400, "Total amount is required");
        if (orderType === "Request" && !spareRequest) return await fail(400, "Spare request is required for Request type purchase order");

        const objectIdFields = [
            {value: spareRequest, name: "Spare Request"},
            {value: currencyId, name: "Currency"},
            {value: billFrom, name: "Bill From"},
            {value: billTo, name: "Bill To"},
            {value: bank, name: "Bank"},
            {value: createdUser, name: "Created User"},
        ];
        for (const field of objectIdFields) {
            if (field.value && !mongoose.Types.ObjectId.isValid(field.value)) {
                return await fail(400, `Invalid ${field.name} ID`);
            }
        }

        // --- generate id + save, both inside the same session ---
        const orderNumber = await generateDocId('SPO', session);

        const sparePurchase = new SparePurchase({
            orderNumber,
            orderDate: orderDate || new Date(),
            spareRequest: orderType === "Request" ? spareRequest : null,
            orderType,
            status: status || "Pending",
            deliveryDate: deliveryDate || null,
            currencyId: currencyId || null,
            billFrom,
            billTo,
            shippingTo,
            receiverName,
            receiverPhone,
            spares,
            totalAmount,
            amortization: amortization || 0,
            freight: freight || 0,
            bank: bank || null,
            createdUser,
        });

        const savedPurchase = await sparePurchase.save({session}); // ✅ now transactional

        await session.commitTransaction(); // ✅ now committed
        session.endSession();

        return res.status(201).json({
            success: true,
            message: "Spare purchase order created successfully",
            data: savedPurchase,
        });

    } catch (error) {
        await session.abortTransaction(); // ✅ now actually rolls back the counter too
        session.endSession();

        console.error("Error creating spare purchase order:", error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Purchase order number already exists",
                error: error.keyValue,
            });
        }

        if (error.name === "ValidationError") {
            const errors = Object.values(error.errors).map((err) => err.message);
            return res.status(400).json({success: false, message: "Validation failed", errors});
        }

        return res.status(500).json({
            success: false,
            message: "Failed to create spare purchase order",
            error: error.message,
        });
    }
};

// get ALl 
const getAllSparePurchases = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = "",
            status,
            orderType,
        } = req.query;

        const pageNumber = Math.max(parseInt(page) || 1, 1);
        const limitNumber = Math.max(parseInt(limit) || 10, 1);
        const skip = (pageNumber - 1) * limitNumber;

        // Build filter
        const filter = {
            isDeleted: false,
        };

        // Search
        if (search.trim()) {
            filter.$or = [
                {
                    orderNumber: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
                {
                    receiverName: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
                {
                    receiverPhone: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
            ];
        }

        // Status filter
        if (status) {
            filter.status = status;
        }

        // Order type filter
        if (orderType) {
            filter.orderType = orderType;
        }

        // Get total count
        const totalOrders = await SparePurchase.countDocuments(filter);

        // Get orders
        const orders = await SparePurchase.find(filter)
            .populate("spareRequest")
            .populate("currencyId")
            .populate("billFrom", "name email")
            .populate("billTo")
            .populate("bank")
            .populate("createdUser", "name email")
            .populate("spares.spareId")
            .populate("spares.unit")
            .sort({createdAt: -1})
            .skip(skip)
            .limit(limitNumber)
            .lean();

        const totalPages = Math.ceil(totalOrders / limitNumber);

        return res.status(200).json({
            success: true,
            message: "Spare purchase orders fetched successfully",
            data: orders,
            pagination: {
                currentPage: pageNumber,
                totalPages,
                totalOrders,
                limit: limitNumber,
                hasNextPage: pageNumber < totalPages,
                hasPreviousPage: pageNumber > 1,
            },
        });

    } catch (error) {
        console.error("Error fetching spare purchase orders:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch spare purchase orders",
            error: error.message,
        });
    }
};

// GET BY ID
const getSparePurchaseById = async (req, res) => {
    try {
        const {id} = req.params;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Spare purchase ID is required.",
            });
        }

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid spare purchase ID.",
            });
        }

        const purchase = await SparePurchase.findById(id)
            .populate({
                path: "spareRequest",
                select: "_id req_number department reason request_date status",
            })
            .populate({
                path: "currencyId",
                select: "_id name code symbol status amount isDefault",
            })
            .populate({
                path: "billFrom",
            })
            .populate({
                path: "billTo",
            })
            .populate({
                path: "bank",
                select: "_id bankName",
            })
            .populate({
                path: "createdUser",
                select: "_id firstName lastName email",
            })
            .populate({
                path: "spares.spareId",
            })
            .populate({
                path: "spares.unit",
                select: "_id unit_name short_name name",
            });

        if (!purchase) {
            return res.status(404).json({
                success: false,
                message: "Spare purchase not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Spare purchase fetched successfully.",
            data: purchase,
        });

    } catch (error) {
        console.error("Error fetching spare purchase by ID:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch spare purchase.",
            error: error.message,
        });
    }
};

// Update the Order
const updateSparePurchase = async (req, res) => {
    try {
        const {id} = req.params;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Spare purchase ID is required",
            });
        }

        const {
            orderNumber,
            orderDate,
            spareRequest,
            orderType,
            status,
            deliveryDate,
            currencyId,
            billFrom,
            billTo,
            shippingTo,
            receiverName,
            receiverPhone,
            spares,
            totalAmount,
            amortization,
            freight,
            bank,
            createdUser,
        } = req.body;

        // Check whether purchase exists
        const existingPurchase = await SparePurchase.findById(id);

        if (!existingPurchase) {
            return res.status(404).json({
                success: false,
                message: "Spare purchase not found",
            });
        }

        // Validate required fields
        if (!orderDate) {
            return res.status(400).json({
                success: false,
                message: "Order date is required",
            });
        }

        if (!billFrom) {
            return res.status(400).json({
                success: false,
                message: "Bill from is required",
            });
        }

        if (!billTo) {
            return res.status(400).json({
                success: false,
                message: "Bill to is required",
            });
        }

        if (!currencyId) {
            return res.status(400).json({
                success: false,
                message: "Currency is required",
            });
        }

        if (!Array.isArray(spares) || spares.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one spare item is required",
            });
        }

        // Update purchase
        const updatedPurchase = await SparePurchase.findByIdAndUpdate(
            id,
            {
                orderNumber,
                orderDate,
                spareRequest: spareRequest || null,
                orderType,
                status,
                deliveryDate: deliveryDate || null,
                currencyId,
                billFrom,
                billTo,
                shippingTo,
                receiverName,
                receiverPhone,
                spares,
                totalAmount: Number(totalAmount) || 0,
                amortization: Number(amortization) || 0,
                freight: Number(freight) || 0,
                bank: bank || null,
                createdUser,
            },
            {
                new: true,
                runValidators: true,
            }
        )
            .populate("spareRequest")
            .populate("currencyId")
            .populate("billFrom")
            .populate("billTo")
            .populate("bank")
            .populate("createdUser");

        return res.status(200).json({
            success: true,
            message: "Spare purchase updated successfully",
            data: updatedPurchase,
        });

    } catch (error) {
        console.error("Error updating spare purchase:", error);

        // Mongoose validation error
        if (error.name === "ValidationError") {
            const errors = {};

            Object.keys(error.errors).forEach((field) => {
                errors[field] = error.errors[field].message;
            });

            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors,
            });
        }

        // Invalid ObjectId
        if (error.name === "CastError") {
            return res.status(400).json({
                success: false,
                message: "Invalid spare purchase ID",
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to update spare purchase",
            error: error.message,
        });
    }
};

// Delete Purchase
const deleteSparePurchase = async (req, res) => {
    try {
        const {id} = req.params;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Spare purchase ID is required",
            });
        }

        const sparePurchase = await SparePurchase.findById(id);

        if (!sparePurchase) {
            return res.status(404).json({
                success: false,
                message: "Spare purchase not found",
            });
        }

        // Optional: prevent deleting received purchases
        if (sparePurchase.status === "Received") {
            return res.status(400).json({
                success: false,
                message: "Received spare purchase cannot be deleted",
            });
        }

        await SparePurchase.findByIdAndDelete(id);

        return res.status(200).json({
            success: true,
            message: "Spare purchase deleted successfully",
        });

    } catch (error) {
        console.error("Error deleting spare purchase:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete spare purchase",
            error: error.message,
        });
    }
};

module.exports = {
    createSparePurchase,
    getAllSparePurchases,
    getSparePurchaseById,
    updateSparePurchase,
    deleteSparePurchase
};