const FinalGoods = require('../models/FinalGood')
const FinalGoodLog = require('../models/FinalGoodLog')
const Product = require('../models/Product')
const listFinalGoods = async (req, res) => {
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
        const inventoryList = await FinalGoods.aggregate([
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
        const totalCount = await FinalGoods.countDocuments(query);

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



const getFinalGoodLog = async (req, res) => {
    try {
        const {id} = req.params; // productId

        if (!id) {
            return res.status(400).json({
                success: false,
                message: 'Product ID is required'
            });
        }


        const logs = await FinalGoodLog.find({productId: id})
            .populate(
                'productId',
                'name code'
            )
            .populate({
                path: 'mrin',
                select: 'mrinNumber',
                populate: {
                    path: 'saleOrderId',
                    select: 'saleOrderNumber saleOrderDate poNumber'
                }
            })
            .populate({
                path: 'routeCard',
                select: 'routeCardNumber'
            })
            .populate({
                path: 'invoice',
                select: 'invoiceNumber'
            })
            .sort({createdAt: -1})
            .lean(); // optional but recommended



        return res.status(200).json({
            success: true,
            count: logs.length,
            data: logs
        });

    } catch (error) {
        console.error('getFinalGoodLog error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to fetch final good logs',
            error: error.message
        });
    }
};

module.exports = {
    listFinalGoods,
    getFinalGoodLog
}