const mongoose = require('mongoose');
const PurchaseOrder = require('@models/PurchaseOrder');
const User = require('@models/User');
const Supplier = require('@models/Supplier');
const Product = require('@models/Product');
const BankDetail = require('@models/BankDetail');
const Signature = require('@models/Signature');
const TaxGroup = require('@models/TaxGroup');
const {response} = require('express');
const {sendMail} = require("@utils/mailer");
const Purchase = require('@models/Purchase');
const getImageUrl = require('@utils/getImageUrl');
const generateDocId = require('@utils/generateDocId');

const createPurchaseOrder = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {
            vendorId,
            orderDate,
            dueDate,
            referenceNo,
            items,
            status,
            shippingTo,
            receiverName,
            receiverPhone,
            paymentMode,
            termsOfDelivery,
            termsAndCondition,
            termsOfPayment,
            dispatchedThrough,
            destination,
            sign_type,
            signatureId,
            signatureName,
            userId,
            billFrom,
            billTo,
            convert_type,
            currencyId,
            taxBreakdown,
            subTotal,
            totalTax,
            totalDiscount,
            grandTotal,
            amortization,
            freight,
            createdById,
            purchaseValue
        } = req.body;

        // Validate requesting user
        const user = await User.findById(userId).session(session);
        if (!user) throw new Error('Invalid user ID');

        // Validate requesting user
        const createdUser = await User.findById(createdById).session(session);
        if (!createdUser) throw new Error('Invalid created by user ID');

        // Bill from & bill to validation
        const [billFromUser, billToUser] = await Promise.all([
            User.findById(billFrom).session(session),
            Supplier.findById(billTo).session(session)
        ]);
        if (!billFromUser || !billToUser) throw new Error('Invalid bill from or bill to user ID');

        // Signature type validation
        const validSignatureTypes = ['none', 'digitalSignature', 'eSignature'];
        if (sign_type && !validSignatureTypes.includes(sign_type)) throw new Error('Invalid signature type');
        if (sign_type === 'eSignature') {
            if (!req.file) throw new Error('Signature image is required for eSignature');
            if (!signatureName) throw new Error('Signature name is required for eSignature');
        }

        // Normalize signature data
        let normalizedSignType = sign_type;
        if (!normalizedSignType || normalizedSignType === '' || (normalizedSignType === 'digitalSignature' && !signatureId)) {
            normalizedSignType = 'none';
        }

        let normalizedSignatureId = null;
        let normalizedSignatureImage = null;
        let normalizedSignatureName = null;

        if (normalizedSignType === 'eSignature') {
            normalizedSignatureImage = req.file?.path || null;
            normalizedSignatureName = signatureName || null;
        }

        if (normalizedSignType === 'digitalSignature') {
            normalizedSignatureId = signatureId;
        }

        // Handle amortization and freight values
        const amortizationAmount = amortization !== undefined ? Number(amortization) : 0;
        const freightAmount = freight !== undefined ? Number(freight) : 0;

        const purchaseValueAmount = purchaseValue !== undefined ? Number(purchaseValue) : 0;

        // Calculate grand total including amortization and freight if not provided
        let calculatedGrandTotal = Number(grandTotal) || 0;
        if (grandTotal === undefined && items) {
            const itemsTotal = formattedItems.reduce((sum, item) => sum + item.amount, 0);
            calculatedGrandTotal = itemsTotal + amortizationAmount + freightAmount;
        }

        // Format items with tax breakdown
        const formattedItems = items.map(item => ({
            id: item.id,
            name: item.name,
            code: item.code,
            hsn_number: item.hsn_number,
            unit: item.unit,
            qty: Number(item.qty),
            rate: Number(item.rate),
            discount: Number(item.discount),
            tax: Number(item.tax),
            tax_group_id: item.tax_group_id,
            discount_type: item.discount_type,
            discount_value: Number(item.discount_value),
            amount: Number(item.amount),
            taxBreakdown: item.taxBreakdown ? JSON.parse(item.taxBreakdown) : {} // Parse tax breakdown
        }));

        // Generate purchaseOrderId
        const purchaseOrderId = await generateDocId("PO", session);

        // Create purchase order
        const purchaseOrder = new PurchaseOrder({
            purchaseOrderId,
            vendorId,
            purchaseOrderDate: new Date(orderDate),
            dueDate: dueDate ? new Date(dueDate) : null,
            referenceNo: referenceNo || '',
            items: formattedItems,
            status: status || 'new',
            shippingTo: shippingTo || '',
            receiverName: receiverName || '',
            receiverPhone: receiverPhone || '',
            paymentMode,
            taxableAmount: Number(subTotal) || 0,
            totalDiscount: Number(totalDiscount) || 0,
            vat: Number(totalTax) || 0,
            roundOff: req.body.roundOff || false,
            TotalAmount: calculatedGrandTotal,
            bank: req.body.bank || null,
            termsOfDelivery: termsOfDelivery || '',
            termsAndCondition: termsAndCondition || '',
            termsOfPayment: termsOfPayment || '',
            dispatchedThrough: dispatchedThrough || '',
            destination: destination || '',
            currencyId: currencyId || '',
            sign_type: normalizedSignType,
            signatureId: normalizedSignatureId,
            signatureImage: normalizedSignatureImage,
            signatureName: normalizedSignatureName,
            userId,
            createdById,
            billFrom,
            billTo,
            convert_type: convert_type || 'purchase',
            taxBreakdown: taxBreakdown ? JSON.parse(taxBreakdown) : {},
            amortization: amortizationAmount,
            freight: freightAmount,
            purchaseValue: purchaseValueAmount
        });

        await purchaseOrder.save({session});

        // Commit transaction
        await session.commitTransaction();
        session.endSession();

        res.status(200).json({
            message: 'Purchase order created successfully',
            data: purchaseOrder
        });

        // Send email in background
        // if (billToUser?.email && process.env.SMTP_EMAIL && process.env.SMTP_PASSWORD) {
        //     sendMail({
        //         from: `"Your Company" <${process.env.SMTP_EMAIL}>`,
        //         to: billToUser.email,
        //         subject: "New Purchase Order Created",
        //         html: `
        //             <h3>Hello ${billToUser.name},</h3>
        //             <p>A new purchase order has been created for you.</p>
        //             <p><strong>Reference No:</strong> ${purchaseOrder.referenceNo}</p>
        //             <p><strong>Total Amount:</strong> ${purchaseOrder.TotalAmount}</p>
        //             <p>Due Date: ${new Date(purchaseOrder.dueDate).toLocaleDateString()}</p>
        //             <br>
        //             <p>Best Regards,<br>Your Company</p>
        //         `
        //     }).catch(err => {
        //         console.error("Failed to send purchase order email:", err.message);
        //     });
        // }

    } catch (err) {
        console.error('purchase order create error ', err)
        await session.abortTransaction();
        session.endSession();
        res.status(500).json({
            message: 'Error creating purchase order',
            error: err.message
        });
    }
};

const listUsersByType = async (req, res) => {
    try {
        const {type} = req.params;
        const {search} = req.query;

        // Validate type parameter
        if (![1, 2].includes(Number(type))) {
            return res.status(400).json({
                success: false,
                message: 'Invalid user type. Must be 1 (regular) or 2 (supplier)'
            });
        }

        // Build the query
        const query = {user_type: Number(type)};

        // Add search condition if search query exists
        if (search) {
            const searchRegex = new RegExp(search, 'i');
            query.$or = [
                {firstName: searchRegex},
                {lastName: searchRegex},
                {email: searchRegex},
                {phone: searchRegex}
            ];
        }

        const users = await User.find(query)
            .select('-password -__v')
            .sort({createdAt: -1});

        res.status(200).json({
            success: true,
            count: users.length,
            data: users.map(user => ({
                id: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                phone: user.phone,
                user_type: user.user_type,
                profileImage: user.profileImageUrl, // Using virtual
                address: user.address,
                balance: user.balance,
                balance_type: user.balance_type,
                createdAt: user.createdAt
            }))
        });

    } catch (err) {
        console.error('Error listing users:', err);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve users',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

const listSuppliersForBill = async (req, res) => {
    try {
        const {search} = req.query;

        // Build the query
        const query = {};

        // Add search condition if search query exists
        if (search) {
            const searchRegex = new RegExp(search, 'i');
            query.$or = [
                {supplier_name: searchRegex},
                {supplier_email: searchRegex},
                {supplier_phone: searchRegex},
                {supplier_address: searchRegex},
                {supplier_gst: searchRegex},
                {fc_id: searchRegex}
            ];
        }

        // Fetch all suppliers
        const suppliers = await Supplier.find(query)
            .sort({createdAt: -1});

        // Format response data
        const formattedSuppliers = suppliers.map(supplier => ({
            id: supplier._id,
            supplier_name: supplier.supplier_name,
            supplier_email: supplier.supplier_email,
            supplier_phone: supplier.supplier_phone,
            supplier_address: supplier.supplier_address,
            supplier_gst: supplier.supplier_gst,
            fc_id: supplier.fc_id,
            profileImage: supplier.profileImage
                ? `${req.protocol}://${req.get('host')}/${supplier.profileImage.replace(/\\/g, '/')}`
                : null,
            balance: supplier.balance,
            balance_type: supplier.balance_type,
            createdAt: supplier.createdAt,
            updatedAt: supplier.updatedAt
        }));

        res.status(200).json({
            success: true,
            count: suppliers.length,
            data: formattedSuppliers
        });

    } catch (err) {
        console.error('Error listing suppliers:', err);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve suppliers',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

const getUserById = async (req, res) => {
    try {
        const {id} = req.params;

        // Validate ID format
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid user ID format'
            });
        }

        // Find user by ID
        const user = await User.findById(id)
            .select('-password -__v'); // Exclude sensitive fields

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Format response
        const responseData = {
            id: user._id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            phone: user.phone,
            gst: user.gst,
            user_type: user.user_type,
            profileImage: user.profileImageUrl, // Using virtual property
            address: user.address,
            country: user.country,
            state: user.state,
            city: user.city,
            postalCode: user.postalCode,
            gender: user.gender,
            dateOfBirth: user.dateOfBirth,
            balance: user.balance,
            balance_type: user.balance_type,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt
        };

        res.status(200).json({
            success: true,
            data: responseData
        });

    } catch (err) {
        console.error('Error fetching user:', err);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user details',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

const getSupplierById = async (req, res) => {
    try {
        const {id} = req.params;

        // Validate ID format
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid supplier ID format'
            });
        }

        // Find supplier by ID
        const supplier = await Supplier.findById(id)

        if (!supplier) {
            return res.status(404).json({
                success: false,
                message: 'Supplier not found'
            });
        }

        // Format response
        const responseData = {
            id: supplier._id,
            supplier_name: supplier.supplier_name,
            supplier_email: supplier.supplier_email,
            supplier_phone: supplier.supplier_phone,
            supplier_address: supplier.supplier_address,
            supplier_gst: supplier.supplier_gst,
            fc_id: supplier.fc_id,
            profileImage: getImageUrl(supplier.profileImage),
            balance: supplier.balance,
            balance_type: supplier.balance_type,
            createdAt: supplier.createdAt,
            updatedAt: supplier.updatedAt
        };

        res.status(200).json({
            success: true,
            data: responseData
        });

    } catch (err) {
        console.error('Error fetching supplier:', err);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve supplier details',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

const getRecentProductsWithSearch = async (req, res) => {
    try {
        const {
            search = '',
            limit = 50,
            bomApproved
        } = req.query;

        // console.log(bomApproved)
        const numLimit = parseInt(limit, 10);

        const query = {};

        // Search
        if (search.trim()) {
            query.$or = [
                {name: {$regex: search.trim(), $options: 'i'}},
                {code: {$regex: search.trim(), $options: 'i'}},
                {description: {$regex: search.trim(), $options: 'i'}},
                {barcode: {$regex: search.trim(), $options: 'i'}}
            ];
        }


        // Optional BOM filter
        if (bomApproved === 'true') {
            query.bomApproved = true;
        }

        const products = await Product.find(query)
            .populate('category', 'category_name')
            .populate('brand', 'brand_name')
            .populate('unit', 'unit_name short_name')
            .populate({
                path: 'tax',
                model: 'TaxGroup',
                populate: {
                    path: 'tax_rate_ids',
                    model: 'TaxRate',
                    select: 'tax_name tax_rate status'
                }
            })
            .populate(
                'supplier',
                'firstName lastName email phone supplier_address gst'
            )
            .sort({createdAt: -1})
            .limit(search.trim() ? 0 : numLimit);

        const formattedProducts = products.map((product) => {
            let totalTaxRate = 0;
            let taxDetails = null;

            if (product.tax) {
                totalTaxRate = product.tax.tax_rate_ids.reduce(
                    (total, rate) => total + (rate.tax_rate || 0),
                    0
                );

                taxDetails = {
                    group_id: product.tax._id,
                    group_name: product.tax.tax_name,
                    total_rate: totalTaxRate,
                    components: product.tax.tax_rate_ids.map((rate) => ({
                        rate_id: rate._id,
                        name: rate.tax_name,
                        rate: rate.tax_rate,
                        status: rate.status
                    }))
                };
            }

            return {
                id: product._id,
                item_type: product.item_type,
                name: product.name,
                code: product.code,
                hsn_number: product.hsn_number,

                category: {
                    id: product.category?._id,
                    name: product.category?.category_name
                },

                brand: {
                    id: product.brand?._id,
                    name: product.brand?.brand_name
                },

                unit: {
                    id: product.unit?._id,
                    name: product.unit?.short_name
                },

                supplier: product.supplier
                    ? {
                        id: product.supplier._id,
                        name: `${product.supplier.firstName} ${product.supplier.lastName || ''}`.trim(),
                        email: product.supplier.email,
                        phone: product.supplier.phone,
                        address: product.supplier.supplier_address,
                        gst: product.supplier.gst
                    }
                    : null,

                prices: {
                    selling: product.selling_price,
                    purchase: product.purchase_price,
                    selling_with_tax:
                        product.selling_price * (1 + totalTaxRate / 100),
                    purchase_with_tax:
                        product.purchase_price * (1 + totalTaxRate / 100)
                },

                discount: {
                    type: product.discount_type,
                    value: product.discount_value
                },

                tax: taxDetails,

                barcode: product.barcode,

                stock: {
                    quantity: product.stock,
                    alert_quantity: product.alert_quantity
                },

                description: product.description,

                images: {
                    main: product.product_image,
                    gallery: product.gallery_images || []
                },

                minimumQty: product.minimumQty,
                maximumQty: product.maximumQty,

                bomApproved: product.bomApproved,

                status: product.status,
                createdAt: product.createdAt,
                updatedAt: product.updatedAt
            };
        });

        return res.status(200).json({
            success: true,
            message: search.trim()
                ? "Product search results"
                : `Last ${numLimit} products retrieved`,
            data: formattedProducts,
            count: formattedProducts.length,
            pagination: {
                limit: numLimit,
                returned: formattedProducts.length
            }
        });

    } catch (error) {
        console.error("Product fetch error:", error);

        return res.status(500).json({
            success: false,
            message: "Server error while fetching products",
            error:
                process.env.NODE_ENV === "development"
                    ? error.message
                    : null
        });
    }
};

const listBankDetails = async (req, res) => {
    try {
        const {userId, status, search = ''} = req.query;

        const baseQuery = {isDeleted: false};

        if (userId) {
            if (!mongoose.Types.ObjectId.isValid(userId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid user ID format'
                });
            }
            baseQuery.userId = userId;
        }

        // Add status filter if provided
        if (status !== undefined) {
            baseQuery.status = status === 'true';
        }

        // Build search query if search term exists
        const searchQuery = search ? {
            $or: [
                {accountHoldername: {$regex: search, $options: 'i'}},
                {bankName: {$regex: search, $options: 'i'}},
                {branchName: {$regex: search, $options: 'i'}},
                {accountNumber: {$regex: search, $options: 'i'}},
                {IFSCCode: {$regex: search, $options: 'i'}}
            ]
        } : {};

        // Combine all queries
        const query = {...baseQuery, ...searchQuery};

        // Get bank details - if search is empty, get last 10, otherwise get all matching
        const bankDetails = await BankDetail.find(query)
            .sort({createdAt: -1})
            .limit(search ? 0 : 10) // No limit when searching
            .lean();

        // Transform the data
        const transformedDetails = bankDetails.map(detail => ({
            id: detail._id,
            accountHoldername: detail.accountHoldername,
            bankName: detail.bankName,
            branchName: detail.branchName,
            accountNumber: detail.accountNumber,
            IFSCCode: detail.IFSCCode,
            accountType: detail.accountType,
            openingBalance: parseFloat(detail.openingBalance ? detail.openingBalance.toString() : '0'),
            currentBalance: parseFloat(detail.currentBalance ? detail.currentBalance.toString() : '0'),
            asOnDate: detail.asOnDate,
            status: detail.status,
            userId: detail.userId,
            createdAt: detail.createdAt,
            updatedAt: detail.updatedAt
        }));

        res.status(200).json({
            success: true,
            message: search
                ? 'Search results for bank details'
                : 'Last 10 bank details retrieved',
            data: transformedDetails,
            count: transformedDetails.length
        });
    } catch (err) {
        console.error('List bank details error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching bank details',
            error: err.message
        });
    }
};

const getUserSignatures = async (req, res) => {
    try {
        const userId = req.user;
        const {
            search = '',
            status
        } = req.query;

        // Build base query
        const query = {
            userId,
            isDeleted: false
        };

        // Add search filter if search term exists
        if (search) {
            query.signatureName = {
                $regex: search,
                $options: 'i'
            };
        }

        // Add status filter if provided
        if (status !== undefined) {
            query.status = status === 'true';
        }

        // Get signatures - if search is empty, get last 10, otherwise get all matching
        const signatures = await Signature.find(query)
            .sort({createdAt: -1})
            .limit(search ? 0 : 10); // No limit when searching

        const baseUrl = `${req.protocol}://${req.get('host')}/`;

        // Format response
        const formattedSignatures = signatures.map(sig => ({
            id: sig._id,
            signatureName: sig.signatureName,
            signatureImage: sig.signatureImage
                ? `${baseUrl}${sig.signatureImage.replace(/\\/g, '/')}`
                : null,
            status: sig.status,
            markAsDefault: sig.markAsDefault,
            createdAt: sig.createdAt,
            updatedAt: sig.updatedAt
        }));

        res.status(200).json({
            success: true,
            message: search
                ? 'Search results for signatures'
                : 'Last 10 signatures retrieved',
            data: formattedSignatures,
            count: formattedSignatures.length
        });
    } catch (err) {
        console.error('Error fetching signatures:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching signatures',
            error: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
        });
    }
};

// List all purchase orders
const listPurchaseOrders = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            status,
            search = '',
            vendorId,
            startDate,
            endDate
        } = req.query;

        const userId = req.user;
        const skip = (page - 1) * limit;

        // Build query
        const query = {isDeleted: false};

        // Status filter
        if (status && ['new', 'pending', 'completed', 'cancelled'].includes(status)) {
            query.status = status;
        }

        // Vendor filter
        if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
            query.vendorId = vendorId;
        }

        // Add date range filter
        if (startDate || endDate) {
            query.purchaseOrderDate = {};

            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                query.purchaseOrderDate.$gte = start;
            }

            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                query.purchaseOrderDate.$lte = end;
            }
        }

        // Search filter
        if (search) {
            query.$or = [
                {purchaseOrderId: {$regex: search, $options: 'i'}},
                {referenceNo: {$regex: search, $options: 'i'}},
                {termsOfDelivery: {$regex: search, $options: 'i'}}
            ];
        }

        // Total count
        const total = await PurchaseOrder.countDocuments(query);

        // Purchase orders
        const purchaseOrders = await PurchaseOrder.find(query)
            .populate('vendorId', 'firstName lastName email phone')
            .populate('signatureId', 'signatureName')
            .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst profileImage')
            .populate({
                path: 'bank',
                model: 'BankDetail',
                select: 'bankName accountNumber accountHoldername IFSCCode'
            })
            .populate('currencyId', 'name symbol')
            .populate('createdById', 'firstName lastName')
            .populate('updatedById', 'firstName lastName')
            .sort({createdAt: -1})
            .skip(skip)
            .limit(Number(limit));

        // Next purchase order ID
        const lastPurchaseOrder = await PurchaseOrder.findOne().sort({purchaseOrderId: -1}).select('purchaseOrderId');
        let nextPurchaseOrderId = 'PO-000001';
        if (lastPurchaseOrder) {
            const lastNumber = parseInt(lastPurchaseOrder.purchaseOrderId.split('-')[1]);
            nextPurchaseOrderId = `PO-${String(lastNumber + 1).padStart(6, '0')}`;
        }

        // Format orders
        const formattedOrders = await Promise.all(purchaseOrders.map(async (order) => {
            const baseUrl = `${req.protocol}://${req.get('host')}/`;
            const signatureImage = order.signatureImage ? `${baseUrl}${order.signatureImage.replace(/\\/g, '/')}` : null;

            // Format date
            const formatDate = (date) => {
                if (!date) return null;
                const d = new Date(date);
                const day = d.getDate().toString().padStart(2, '0');
                const month = d.toLocaleString('default', {month: 'short'});
                const year = d.getFullYear();
                return `${day}, ${month} ${year}`;
            };

            // Current Details
            const currencyDetails = order.currencyId ? {
                id: order.currencyId._id,
                name: order.currencyId.name,
                symbol: order.currencyId.symbol
            } : null;

            // Vendor details
            const vendorDetails = order.vendorId ? {
                id: order.vendorId._id,
                name: `${order.vendorId.firstName || ''} ${order.vendorId.lastName || ''}`.trim(),
                email: order.vendorId.email || null,
                phone: order.vendorId.phone || null
            } : null;

            // BillTo details
            const billToDetails = order.billTo ? {
                id: order.billTo._id,
                supplier_name: order.billTo.supplier_name || null,
                supplier_email: order.billTo.supplier_email || null,
                supplier_phone: order.billTo.supplier_phone || null,
                profileImage: getImageUrl(order.billTo.profileImage) || ""
            } : null;

            // Bank details
            const bankDetails = order.bank ? {
                id: order.bank._id,
                name: order.bank.bankName || null,
                accountNumber: order.bank.accountNumber || null,
                accountHolderName: order.bank.accountHoldername || null,
                ifscCode: order.bank.IFSCCode || null
            } : null;

            // Signature details
            const signatureDetails = order.sign_type === 'eSignature' ? {
                name: order.signatureName || null,
                image: signatureImage
            } : order.signatureId ? {
                id: order.signatureId._id,
                name: order.signatureId.signatureName || null
            } : null;

            // Check if this order has been converted to a Purchase
            const convertedPurchase = await Purchase.findOne({purchaseOrderId: order._id}).select('_id');

            return {
                id: order._id,
                purchaseOrderId: order.purchaseOrderId,
                vendor: vendorDetails,
                purchaseOrderDate: formatDate(order.purchaseOrderDate),
                dueDate: order.dueDate ? formatDate(order.dueDate) : null,
                referenceNo: order.referenceNo,
                status: order.status,
                paymentMode: order.paymentMode,
                taxableAmount: order.taxableAmount,
                totalDiscount: order.totalDiscount,
                vat: order.vat,
                TotalAmount: order.TotalAmount,
                itemsCount: order.items.length,
                billFrom: order.billFrom,
                billTo: billToDetails,
                termsOfDelivery: order.termsOfDelivery,
                currency: currencyDetails,
                sign_type: order.sign_type,
                signature: signatureDetails,
                bank: bankDetails,
                convert_type: order.convert_type,
                convertedToPurchase: convertedPurchase ? true : false, // <-- NEW FLAG
                createdBy: order.createdById ? {
                    id: order.createdById._id,
                    name: `${order.createdById.firstName || ''} ${order.createdById.lastName || ''}`.trim()
                } : null,
                updatedBy: order.updatedById ? {
                    id: order.updatedById._id,
                    name: `${order.updatedById.firstName || ''} ${order.updatedById.lastName || ''}`.trim()
                } : null,
                createdAt: formatDate(order.createdAt),
                updatedAt: formatDate(order.updatedAt)
            };
        }));

        res.status(200).json({
            success: true,
            message: 'Purchase orders retrieved successfully',
            data: {
                purchaseOrders: formattedOrders,
                nextPurchaseOrderId,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (err) {
        console.error('List purchase orders error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching purchase orders',
            error: err.message
        });
    }
};

const listPurchasePendings = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            status,
            search = '',
            vendorId,
            startDate,
            endDate
        } = req.query;

        const userId = req.user;
        const skip = (page - 1) * limit;

        // Build query
        const query = {
            isDeleted: false,
            TotalAmount: {$gte: 100000},
            status: {$nin: ['completed', 'cancelled']}
        };

        // Status filter
        if (status && ['NEW', 'PENDING', 'COMPLETED', 'CANCELLED'].includes(status)) {
            query.status = status;
        }

        // Vendor filter
        if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
            query.vendorId = vendorId;
        }

        // Date range filter
        if (startDate || endDate) {
            query.purchaseOrderDate = {};
            if (startDate) query.purchaseOrderDate.$gte = new Date(startDate);
            if (endDate) query.purchaseOrderDate.$lte = new Date(endDate);
        }

        // Search filter
        if (search) {
            query.$or = [
                {purchaseOrderId: {$regex: search, $options: 'i'}},
                {referenceNo: {$regex: search, $options: 'i'}},
                {termsOfDelivery: {$regex: search, $options: 'i'}}
            ];
        }

        // Total count
        const total = await PurchaseOrder.countDocuments(query);

        // Purchase orders
        const purchaseOrders = await PurchaseOrder.find(query)
            .populate('vendorId', 'firstName lastName email phone')
            .populate('signatureId', 'signatureName')
            .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst profileImage')
            .populate({
                path: 'bank',
                model: 'BankDetail',
                select: 'bankName accountNumber accountHoldername IFSCCode'
            })
            .populate('createdById', 'firstName lastName')
            .populate('currencyId', 'name symbol amount')
            .populate('updatedById', 'firstName lastName')
            .sort({createdAt: -1})
            .skip(skip)
            .limit(Number(limit));

        // Next purchase order ID
        const lastPurchaseOrder = await PurchaseOrder.findOne().sort({purchaseOrderId: -1}).select('purchaseOrderId');
        let nextPurchaseOrderId = 'PO-000001';
        if (lastPurchaseOrder) {
            const lastNumber = parseInt(lastPurchaseOrder.purchaseOrderId.split('-')[1]);
            nextPurchaseOrderId = `PO-${String(lastNumber + 1).padStart(6, '0')}`;
        }

        // Format orders
        const formattedOrders = await Promise.all(purchaseOrders.map(async (order) => {
            const baseUrl = `${req.protocol}://${req.get('host')}/`;
            const signatureImage = order.signatureImage ? `${baseUrl}${order.signatureImage.replace(/\\/g, '/')}` : null;

            // Format date
            const formatDate = (date) => {
                if (!date) return null;
                const d = new Date(date);
                const day = d.getDate().toString().padStart(2, '0');
                const month = d.toLocaleString('default', {month: 'short'});
                const year = d.getFullYear();
                return `${day}, ${month} ${year}`;
            };

            // Vendor details
            const vendorDetails = order.vendorId ? {
                id: order.vendorId._id,
                name: `${order.vendorId.firstName || ''} ${order.vendorId.lastName || ''}`.trim(),
                email: order.vendorId.email || null,
                phone: order.vendorId.phone || null
            } : null;

            // BillTo details
            const billToDetails = order.billTo ? {
                id: order.billTo._id,
                supplier_name: order.billTo.supplier_name || null,
                supplier_email: order.billTo.supplier_email || null,
                supplier_phone: order.billTo.supplier_phone || null,
                profileImage: getImageUrl(order.billTo.profileImage) || ""
            } : null;

            // Bank details
            const bankDetails = order.bank ? {
                id: order.bank._id,
                name: order.bank.bankName || null,
                accountNumber: order.bank.accountNumber || null,
                accountHolderName: order.bank.accountHoldername || null,
                ifscCode: order.bank.IFSCCode || null
            } : null;

            // Signature details
            const signatureDetails = order.sign_type === 'eSignature' ? {
                name: order.signatureName || null,
                image: signatureImage
            } : order.signatureId ? {
                id: order.signatureId._id,
                name: order.signatureId.signatureName || null
            } : null;

            // Current Details
            const currencyDetails = order.currencyId ? {
                id: order.currencyId._id,
                name: order.currencyId.name,
                symbol: order.currencyId.symbol,
                amount: order.currencyId.amount,
            } : null;

            // Check if this order has been converted to a Purchase
            const convertedPurchase = await Purchase.findOne({purchaseOrderId: order._id}).select('_id');

            return {
                id: order._id,
                purchaseOrderId: order.purchaseOrderId,
                vendor: vendorDetails,
                purchaseOrderDate: formatDate(order.purchaseOrderDate),
                dueDate: order.dueDate ? formatDate(order.dueDate) : null,
                referenceNo: order.referenceNo,
                status: order.status,
                paymentMode: order.paymentMode,
                taxableAmount: order.taxableAmount,
                totalDiscount: order.totalDiscount,
                vat: order.vat,
                TotalAmount: order.TotalAmount,
                itemsCount: order.items.length,
                billFrom: order.billFrom,
                billTo: billToDetails,
                termsOfDelivery: order.termsOfDelivery,
                currency: currencyDetails,
                sign_type: order.sign_type,
                signature: signatureDetails,
                bank: bankDetails,
                convert_type: order.convert_type,
                convertedToPurchase: convertedPurchase ? true : false, // <-- NEW FLAG
                createdBy: order.createdById ? {
                    id: order.createdById._id,
                    name: `${order.createdById.firstName || ''} ${order.createdById.lastName || ''}`.trim()
                } : null,
                updatedBy: order.updatedById ? {
                    id: order.updatedById._id,
                    name: `${order.updatedById.firstName || ''} ${order.updatedById.lastName || ''}`.trim()
                } : null,
                createdAt: formatDate(order.createdAt),
                updatedAt: formatDate(order.updatedAt)
            };
        }));

        res.status(200).json({
            success: true,
            message: 'Purchase orders retrieved successfully',
            data: {
                purchaseOrders: formattedOrders,
                nextPurchaseOrderId,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (err) {
        console.error('List purchase orders error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching purchase orders',
            error: err.message
        });
    }
};

const listPurchaseOrdersMinimal = async (req, res) => {
    try {
        const {search = ''} = req.query;

        // Step 1: Get all purchaseOrderIds already used in Purchase collection
        const usedPurchaseOrders = await Purchase.find({isDeleted: false}).distinct('purchaseOrderId');

        // Step 2: Build query for PurchaseOrder
        const query = {
            isDeleted: false,
            status: {$in: ['new', 'completed']}
        };

        if (usedPurchaseOrders.length > 0) {
            query.purchaseOrderId = {$nin: usedPurchaseOrders};
        }

        // Step 3: Add search filter
        if (search) {
            query.purchaseOrderId = {
                ...query.purchaseOrderId,
                $regex: search,
                $options: 'i'
            };
        }

        // Step 4: Get purchase orders (only id and purchaseOrderId fields)
        const purchaseOrders = await PurchaseOrder.find(query)
            .select('_id purchaseOrderId')
            .sort({createdAt: -1});

        res.status(200).json({
            success: true,
            message: 'Purchase orders retrieved successfully',
            data: purchaseOrders.map(order => ({
                id: order._id,
                purchaseOrderId: order.purchaseOrderId
            }))
        });

    } catch (err) {
        console.error('List minimal purchase orders error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching purchase orders',
            error: err.message
        });
    }
};

// Get purchase order by ID
const getPurchaseOrderById = async (req, res) => {
    try {
        const {id} = req.params;
        const userId = req.user;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: 'Invalid purchase order ID format'
            });
        }

        const purchaseOrder = await PurchaseOrder.findOne({
            _id: id,
            isDeleted: false
        })
            .populate('vendorId', 'firstName lastName email phone address')
            .populate('signatureId', 'signatureName signatureImage')
            .populate('billFrom', 'firstName lastName email phone address profileImage')
            .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id profileImage')
            .populate({
                path: 'bank',
                model: 'BankDetail',
                select: 'bankName accountNumber IFSCCode accountHoldername branchName'
            })
            .populate('currencyId')
            .populate('items.tax_group_id')


        if (!purchaseOrder) {
            return res.status(404).json({
                message: 'Purchase order not found'
            });
        }

        // Format dates as "dd, MMM yyyy"
        const formatDate = (date) => {
            if (!date) return null;
            const d = new Date(date);
            const day = d.getDate().toString().padStart(2, '0');
            const month = d.toLocaleString('default', {month: 'short'});
            const year = d.getFullYear();
            return `${day}, ${month} ${year}`;
        };

        const baseUrl = `${req.protocol}://${req.get('host')}/`;

        // Format billFrom and billTo details
        const formatUserDetails = (user) => {
            if (!user) return null;
            return {
                id: user._id,
                name: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
                email: user.email || null,
                phone: user.phone || null,
                address: user.address || null,
                profileImage: user.profileImage
                    ? `${baseUrl}${user.profileImage.replace(/\\/g, '/')}`
                    : ''
            };
        };

        // Format signature based on sign_type
        let signature = null;
        if (purchaseOrder.sign_type === 'eSignature') {
            signature = {
                name: purchaseOrder.signatureName,
                image: purchaseOrder.signatureImage
                    ? `${baseUrl}${purchaseOrder.signatureImage.replace(/\\/g, '/')}`
                    : null
            };
        } else if (purchaseOrder.sign_type === 'digitalSignature' && purchaseOrder.signatureId) {
            signature = {
                id: purchaseOrder.signatureId._id,
                name: purchaseOrder.signatureId.signatureName,
                image: purchaseOrder.signatureId.signatureImage
                    ? `${baseUrl}${purchaseOrder.signatureId.signatureImage.replace(/\\/g, '/')}`
                    : null
            };
        }

        // Format bank details
        const bankDetails = purchaseOrder.bank ? {
            id: purchaseOrder.bank._id,
            bankName: purchaseOrder.bank.bankName,
            accountNumber: purchaseOrder.bank.accountNumber,
            accountHolderName: purchaseOrder.bank.accountHoldername,
            branchName: purchaseOrder.bank.branchName,
            ifscCode: purchaseOrder.bank.IFSCCode
        } : null;

        // Format vendor details
        const vendorDetails = purchaseOrder.vendorId ? {
            id: purchaseOrder.vendorId._id,
            name: `${purchaseOrder.vendorId.firstName || ''} ${purchaseOrder.vendorId.lastName || ''}`.trim(),
            email: purchaseOrder.vendorId.email,
            phone: purchaseOrder.vendorId.phone,
            address: purchaseOrder.vendorId.address
        } : null;

        // Format currency details
        const currencyDetails = purchaseOrder.currencyId ? {
            id: purchaseOrder.currencyId._id,
            name: purchaseOrder.currencyId.name || '',
            code: purchaseOrder.currencyId.code || '',
            symbol: purchaseOrder.currencyId.symbol || '',
            isDefault: purchaseOrder.currencyId.isDefault || false
        } : null;

        // Parse overall tax breakdown if it exists
        let taxBreakdown = {};
        if (purchaseOrder.taxBreakdown) {
            if (typeof purchaseOrder.taxBreakdown === 'string') {
                try {
                    taxBreakdown = JSON.parse(purchaseOrder.taxBreakdown);
                } catch (e) {
                    console.error('Error parsing taxBreakdown:', e);
                    taxBreakdown = {};
                }
            } else {
                taxBreakdown = purchaseOrder.taxBreakdown;
            }
        }

        // Format items
        const formattedItems = purchaseOrder.items.map(item => {

            // Parse item-level tax breakdown if it exists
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
                    itemTaxBreakdown = item.taxBreakdown || [];
                }
            }

            return {
                id: item.id,
                name: item.name,
                code: item.code,
                hsn_number: item.hsn_number,
                unit: item.unit,
                qty: item.qty,
                rate: item.rate,
                discount: item.discount,
                tax: item.tax,
                tax_group_id: item.tax_group_id,
                discount_type: item.discount_type,
                discount_value: item.discount_value,
                amount: item.amount,
                taxBreakdown: itemTaxBreakdown
            }
        });

        const responseData = {
            id: purchaseOrder._id,
            purchaseOrderId: purchaseOrder.purchaseOrderId,
            vendor: vendorDetails,
            purchaseOrderDate: formatDate(purchaseOrder.purchaseOrderDate),
            dueDate: purchaseOrder.dueDate ? formatDate(purchaseOrder.dueDate) : null,
            referenceNo: purchaseOrder.referenceNo,
            status: purchaseOrder.status,
            shippingTo: purchaseOrder.shippingTo,
            receiverName: purchaseOrder.receiverName,
            receiverPhone: purchaseOrder.receiverPhone,
            paymentMode: purchaseOrder.paymentMode,
            taxableAmount: purchaseOrder.taxableAmount,
            totalDiscount: purchaseOrder.totalDiscount,
            vat: purchaseOrder.vat,
            roundOff: purchaseOrder.roundOff,
            TotalAmount: purchaseOrder.TotalAmount,
            amortization: purchaseOrder.amortization || 0,
            freight: purchaseOrder.freight || 0,
            items: formattedItems,
            billFrom: formatUserDetails(purchaseOrder.billFrom),
            billTo: formatUserDetails(purchaseOrder.billTo),
            termsOfDelivery: purchaseOrder.termsOfDelivery,
            termsAndCondition: purchaseOrder.termsAndCondition,
            termsOfPayment: purchaseOrder.termsOfPayment,
            dispatchedThrough: purchaseOrder.dispatchedThrough,
            destination: purchaseOrder.destination,
            sign_type: purchaseOrder.sign_type,
            signature: signature,
            bank: bankDetails,
            currency: currencyDetails,
            currencyId: purchaseOrder.currencyId?._id || '',
            purchaseValue: purchaseOrder.purchaseValue || 0,
            taxBreakdown: taxBreakdown,
            convert_type: purchaseOrder.convert_type,
            createdById: purchaseOrder.createdById || '',
            updatedById: purchaseOrder.updatedById || '',
            createdAt: formatDate(purchaseOrder.createdAt),
            updatedAt: formatDate(purchaseOrder.updatedAt)
        };

        res.status(200).json({
            message: 'Purchase order retrieved successfully',
            data: responseData
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({
            message: 'Error fetching purchase order',
            error: err.message
        });
    }
};

const updatePurchaseOrder = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {id} = req.params;
        const {
            vendorId,
            orderDate,
            dueDate,
            referenceNo,
            items,
            status,
            shippingTo,
            receiverName,
            receiverPhone,
            paymentMode,
            termsOfDelivery,
            termsAndCondition,
            termsOfPayment,
            dispatchedThrough,
            destination,
            sign_type,
            signatureId,
            signatureName,
            userId,
            billFrom,
            billTo,
            convert_type,
            currencyId,
            subTotal,
            totalTax,
            totalDiscount,
            grandTotal,
            taxBreakdown,
            amortization,
            freight,
            updatedById,
            purchaseValue
        } = req.body;

        // Validate purchase order exists
        const existingOrder = await PurchaseOrder.findById(id).session(session);
        if (!existingOrder) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({message: 'Purchase order not found'});
        }

        // Validate requesting user exists
        const user = await User.findById(userId).session(session);
        if (!user) {
            await session.abortTransaction();
            session.endSession();
            return res.status(422).json({message: 'Invalid user ID'});
        }

        // Validate requesting user exists
        const createdUser = await User.findById(updatedById).session(session);
        if (!createdUser) {
            await session.abortTransaction();
            session.endSession();
            return res.status(422).json({message: 'Invalid created by user ID'});
        }

        // Validate billFrom / billTo users
        if (billFrom || billTo) {
            const billFromUser = billFrom ? await User.findById(billFrom).session(session) : null;
            const billToUser = billTo ? await Supplier.findById(billTo).session(session) : null;

            if ((billFrom && !billFromUser) || (billTo && !billToUser)) {
                await session.abortTransaction();
                session.endSession();
                return res.status(422).json({message: 'Invalid bill from or bill to user ID'});
            }
        }

        // Validate signature type
        const validSignatureTypes = ['none', 'digitalSignature', 'eSignature'];
        let normalizedSignType = sign_type || existingOrder.sign_type;

        if (normalizedSignType && !validSignatureTypes.includes(normalizedSignType)) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({message: 'Invalid signature type'});
        }

        // Handle signature normalization
        let normalizedSignatureId = existingOrder.signatureId;
        let normalizedSignatureImage = existingOrder.signatureImage;
        let normalizedSignatureName = existingOrder.signatureName;

        if (normalizedSignType === 'eSignature') {
            if (!req.file && !existingOrder.signatureImage) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({message: 'Signature image is required for eSignature'});
            }
            if (!signatureName && !existingOrder.signatureName) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({message: 'Signature name is required for eSignature'});
            }

            normalizedSignatureImage = req.file?.path || existingOrder.signatureImage;
            normalizedSignatureName = signatureName || existingOrder.signatureName;
            normalizedSignatureId = null; // Clear digital signature ID for eSignature
        }
        else if (normalizedSignType === 'digitalSignature') {
            normalizedSignatureId = signatureId || existingOrder.signatureId;
            normalizedSignatureImage = null;
            normalizedSignatureName = null;
        }
        else if (normalizedSignType === 'none') {
            normalizedSignatureId = null;
            normalizedSignatureImage = null;
            normalizedSignatureName = null;
        }

        // Process items with tax breakdown
        let processedItems = existingOrder.items;
        if (items && Array.isArray(items)) {
            processedItems = items.map(item => {
                // Handle tax_group_id - could be object or string
                let taxGroupId = null;
                if (item.tax_group_id && typeof item.tax_group_id === 'string' && item.tax_group_id.trim() !== '') {
                    taxGroupId = item.tax_group_id;
                }

                // Parse taxBreakdown if it's a string
                let itemTaxBreakdown = item.taxBreakdown || {};
                if (typeof itemTaxBreakdown === 'string') {
                    try {
                        itemTaxBreakdown = JSON.parse(itemTaxBreakdown);
                    } catch (e) {
                        itemTaxBreakdown = {};
                    }
                }

                return {
                    id: item.id,
                    name: item.name,
                    code: item.code,
                    hsn_number: item.hsn_number,
                    unit: item.unit,
                    qty: Number(item.qty) || 0,
                    rate: Number(item.rate) || 0,
                    discount: Number(item.discount) || 0,
                    tax: Number(item.tax) || 0,
                    tax_group_id: taxGroupId,
                    discount_type: item.discount_type || 'Fixed',
                    discount_value: Number(item.discount_value) || 0,
                    amount: Number(item.amount) || 0,
                    taxBreakdown: itemTaxBreakdown
                };
            });
        }

        // Handle amortization and freight values
        const amortizationAmount = amortization !== undefined ? Number(amortization) : (existingOrder.amortization || 0);
        const freightAmount = freight !== undefined ? Number(freight) : (existingOrder.freight || 0);
        const purchaseValueAmount = purchaseValue !== undefined ? Number(purchaseValue) : (existingOrder.purchaseValue || 0);

        // Validate non-negative values
        if (amortizationAmount < 0 || freightAmount < 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                message: 'Amortization and freight cannot be negative'
            });
        }

        // Calculate totals if not provided
        let calculatedSubTotal = subTotal !== undefined ? Number(subTotal) : existingOrder.taxableAmount;
        let calculatedTotalTax = totalTax !== undefined ? Number(totalTax) : existingOrder.vat;
        let calculatedTotalDiscount = totalDiscount !== undefined ? Number(totalDiscount) : existingOrder.totalDiscount;

        let calculatedGrandTotal = grandTotal !== undefined ? Number(grandTotal) : existingOrder.TotalAmount;

        // If items are updated but totals not provided, recalculate
        if (items && Array.isArray(items) && (subTotal === undefined || totalTax === undefined || grandTotal === undefined)) {
            calculatedSubTotal = 0;
            calculatedTotalTax = 0;
            calculatedTotalDiscount = 0;

            processedItems.forEach(item => {
                calculatedSubTotal += item.qty * item.rate;
                calculatedTotalTax += Number(item.tax) || 0;
                calculatedTotalDiscount += Number(item.discount) || 0;
            });

            // Include amortization and freight in grand total
            calculatedGrandTotal = calculatedSubTotal
                - calculatedTotalDiscount
                + calculatedTotalTax
                + amortizationAmount
                + freightAmount;
        } else if (grandTotal === undefined) {
            // If items weren't updated but amortization/freight changed, recalculate grand total
            calculatedGrandTotal = calculatedSubTotal
                - calculatedTotalDiscount
                + calculatedTotalTax
                + amortizationAmount
                + freightAmount;
        }

        // Parse overall taxBreakdown if provided
        let overallTaxBreakdown = existingOrder.taxBreakdown || {};
        if (taxBreakdown) {
            if (typeof taxBreakdown === 'string') {
                try {
                    overallTaxBreakdown = JSON.parse(taxBreakdown);
                } catch (e) {
                    overallTaxBreakdown = {};
                }
            } else {
                overallTaxBreakdown = taxBreakdown;
            }
        }

        // Prepare update data
        const updateData = {
            vendorId: vendorId || existingOrder.vendorId,
            purchaseOrderDate: orderDate ? new Date(orderDate) : existingOrder.purchaseOrderDate,
            dueDate: dueDate ? new Date(dueDate) : existingOrder.dueDate,
            referenceNo: referenceNo || existingOrder.referenceNo,
            items: processedItems,
            status: status || existingOrder.status,
            shippingTo: shippingTo !== undefined ? shippingTo : existingOrder.shippingTo,
            receiverName: receiverName !== undefined ? receiverName : existingOrder.receiverName,
            receiverPhone: receiverPhone !== undefined ? receiverPhone : existingOrder.receiverPhone,
            paymentMode: paymentMode || existingOrder.paymentMode,
            taxableAmount: calculatedSubTotal,
            totalDiscount: calculatedTotalDiscount,
            vat: calculatedTotalTax,
            TotalAmount: calculatedGrandTotal,
            bank: req.body.bank !== undefined ? req.body.bank : existingOrder.bank,
            termsOfDelivery: termsOfDelivery !== undefined ? termsOfDelivery : existingOrder.termsOfDelivery,
            termsAndCondition: termsAndCondition !== undefined ? termsAndCondition : existingOrder.termsAndCondition,
            termsOfPayment: termsOfPayment !== undefined ? termsOfPayment : existingOrder.termsOfPayment,
            dispatchedThrough: dispatchedThrough !== undefined ? dispatchedThrough : existingOrder.dispatchedThrough,
            destination: destination !== undefined ? destination : existingOrder.destination,
            currencyId: currencyId || existingOrder.currencyId,
            sign_type: normalizedSignType,
            signatureId: normalizedSignatureId,
            signatureImage: normalizedSignatureImage,
            signatureName: normalizedSignatureName,
            userId: userId || existingOrder.userId,
            billFrom: billFrom || existingOrder.billFrom,
            billTo: billTo || existingOrder.billTo,
            convert_type: convert_type || existingOrder.convert_type,
            taxBreakdown: overallTaxBreakdown,
            amortization: amortizationAmount,
            freight: freightAmount,
            purchaseValue: purchaseValueAmount,
            updatedById: updatedById || existingOrder.updatedById
        };

        const updatedOrder = await PurchaseOrder.findByIdAndUpdate(id, updateData, {
            new: true,
            session,
            runValidators: true
        });

        await session.commitTransaction();
        session.endSession();

        res.status(200).json({
            message: 'Purchase order updated successfully',
            data: {
                id: updatedOrder._id,
                purchaseOrderId: updatedOrder.purchaseOrderId,
                purchaseOrderDate: updatedOrder.purchaseOrderDate,
                dueDate: updatedOrder.dueDate,
                status: updatedOrder.status,
                shippingTo: updatedOrder.shippingTo,
                receiverName: updatedOrder.receiverName,
                receiverPhone: updatedOrder.receiverPhone,
                subTotal: updatedOrder.taxableAmount,
                totalTax: updatedOrder.vat,
                totalDiscount: updatedOrder.totalDiscount,
                grandTotal: updatedOrder.TotalAmount,
                billFrom: updatedOrder.billFrom,
                billTo: updatedOrder.billTo,
                sign_type: updatedOrder.sign_type,
                signatureName: updatedOrder.signatureName,
                currencyId: updatedOrder.currencyId,
                taxBreakdown: updatedOrder.taxBreakdown,
                amortization: updatedOrder.amortization,
                freight: updatedOrder.freight,
                items: updatedOrder.items.map(item => ({
                    id: item.id,
                    name: item.name,
                    code: item.code,
                    hsn_number: item.hsn_number,
                    unit: item.unit,
                    qty: item.qty,
                    rate: item.rate,
                    discount: item.discount,
                    tax: item.tax,
                    tax_group_id: item.tax_group_id,
                    discount_type: item.discount_type,
                    discount_value: item.discount_value,
                    amount: item.amount,
                    taxBreakdown: item.taxBreakdown
                }))
            }
        });

    } catch (err) {
        await session.abortTransaction();
        session.endSession();
        console.error('Error updating purchase order:', err);
        res.status(500).json({
            message: 'Error updating purchase order',
            error: err.message
        });
    }
};

// Delete purchase order (soft delete)
const deletePurchaseOrder = async (req, res) => {
    try {
        const {id} = req.params;
        const userId = req.user; // Assuming user ID is available in req.user

        // Validate ID format
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid purchase order ID format',
                error: 'INVALID_ID_FORMAT'
            });
        }

        // Check if purchase order exists, belongs to user, and isn't deleted
        const purchaseOrder = await PurchaseOrder.findOne({
            _id: id,
            userId: userId, // Ensure the PO belongs to the requesting user
            isDeleted: false
        });

        if (!purchaseOrder) {
            return res.status(404).json({
                success: false,
                message: 'Purchase order not found or already deleted',
                error: 'PO_NOT_FOUND'
            });
        }

        // Additional validation - check if PO can be deleted based on status
        if (purchaseOrder.status === 'COMPLETED' || purchaseOrder.status === 'PAID') {
            return res.status(403).json({
                success: false,
                message: 'Cannot delete a completed or paid purchase order',
                error: 'INVALID_PO_STATUS'
            });
        }

        // Soft delete with additional audit info
        const deletedPO = await PurchaseOrder.findByIdAndUpdate(
            id,
            {
                isDeleted: true,
                deletedAt: new Date(),
                deletedBy: userId
            },
            {new: true}
        );

        if (!deletedPO) {
            return res.status(404).json({
                success: false,
                message: 'Purchase order not found after deletion attempt',
                error: 'DELETE_FAILED'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Purchase order deleted successfully',
            data: {
                id: deletedPO._id,
                purchaseOrderId: deletedPO.purchaseOrderId,
                deletedAt: deletedPO.deletedAt
            }
        });

    } catch (err) {
        console.error('Delete purchase order error:', err);

        // Handle specific mongoose errors
        if (err.name === 'CastError') {
            return res.status(400).json({
                success: false,
                message: 'Invalid purchase order ID',
                error: 'INVALID_ID'
            });
        }

        res.status(500).json({
            success: false,
            message: 'Error deleting purchase order',
            error: process.env.NODE_ENV === 'development' ? err.message : 'INTERNAL_SERVER_ERROR',
            errorCode: 'SERVER_ERROR'
        });
    }
};

const getAllTaxGroupsDetails = async (req, res) => {
    try {
        const {search} = req.query;

        // Build the query
        const query = {};
        if (search) {
            query.$or = [
                {tax_name: {$regex: search, $options: 'i'}},
                {description: {$regex: search, $options: 'i'}}
            ];
        }

        // Fetch all tax groups with populated tax rates
        const taxGroups = await TaxGroup.find(query)
            .populate({
                path: 'tax_rate_ids',
                select: 'tax_name tax_rate status createdAt updatedAt'
            })
            .sort({createdAt: -1});

        // Format response with detailed tax rate information
        const result = taxGroups.map(taxGroup => {
            const totalTaxRate = taxGroup.tax_rate_ids.reduce(
                (sum, rate) => sum + (rate.tax_rate || 0), 0
            );

            return {
                _id: taxGroup._id,
                tax_name: taxGroup.tax_name,
                status: taxGroup.status,
                created_on: taxGroup.created_on,
                createdAt: taxGroup.createdAt,
                updatedAt: taxGroup.updatedAt,
                total_tax_rate: totalTaxRate,
                tax_rates: taxGroup.tax_rate_ids.map(rate => ({
                    _id: rate._id,
                    tax_name: rate.tax_name,
                    tax_rate: rate.tax_rate,
                    status: rate.status,
                    createdAt: rate.createdAt,
                    updatedAt: rate.updatedAt
                }))
            };
        });

        res.status(200).json({
            success: true,
            data: result,
            count: result.length
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch tax groups',
            error: err.message
        });
    }
};

module.exports = {
    createPurchaseOrder,
    listUsersByType,
    listSuppliersForBill,
    getUserById,
    getSupplierById,
    getRecentProductsWithSearch,
    listBankDetails,
    listPurchaseOrdersMinimal,
    getUserSignatures,
    listPurchaseOrders,
    listPurchasePendings,
    getPurchaseOrderById,
    updatePurchaseOrder,
    deletePurchaseOrder,
    getAllTaxGroupsDetails
};