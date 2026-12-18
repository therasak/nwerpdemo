const mongoose = require('mongoose');
const Quotation = require('@models/Quotation');
const User = require('@models/User');
const Product = require('@models/Product');
const Customer = require('@models/Customer');
const { sendMail } = require("@utils/mailer");
const CompanySettings = require('@models/CompanySettings');

const BOM = require("../../../models/BOM");
const WorkFlow = require("../../../models/WorkFlow");

const getImageUrl = require("@utils/getImageUrl");

const createQuotation = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    // console.log("DARTA", req.body);

    try {
        const {
            customerId,
            quotationDate,
            expiryDate,
            referenceNo,
            items,
            status,
            paymentTerms,
            notes,
            termsAndCondition,
            sign_type,
            signatureId,
            signatureName,
            billFrom,
            billTo,
            bank,
            salesPerson,
            convert_type
        } = req.body;

        const userId = req.user;
        const user = await User.findById(userId).session(session);
        if (!user) throw new Error('Invalid user ID');

        const billFromUser = await User.findById(billFrom).session(session);
        const billToUser = await Customer.findById(billTo).session(session);

        if (!billFromUser || !billToUser) {
            throw new Error('Invalid bill from or bill to user ID');
        }

        // Signature type validation
        // const validSignatureTypes = ['none', 'digitalSignature', 'eSignature'];
        // if (sign_type && !validSignatureTypes.includes(sign_type)) {
        //     throw new Error('Invalid signature type');
        // }

        // if (sign_type === 'eSignature') {
        //     if (!req.file) throw new Error('Signature image is required for eSignature');
        //     if (!signatureName) throw new Error('Signature name is required for eSignature');
        // }

        // Calculate totals with proper number conversion
        let taxableAmount = 0;
        let totalDiscount = 0;
        let vat = 0;
        let totalAmount = 0;

        items.forEach(item => {
            const itemQty = Number(item.qty) || 0;
            const itemRate = Number(item.rate) || 0;
            const itemDiscount = Number(item.discount) || 0;
            const itemTax = Number(item.tax) || 0;
            const itemAmount = Number(item.amount) || (itemQty * itemRate);

            taxableAmount += itemAmount;
            totalDiscount += itemDiscount;
            vat += itemTax;
            totalAmount += itemAmount;
        });

        // Handle totalDiscount - ensure it's a number, not an array
        const finalTotalDiscount = Array.isArray(req.body.totalDiscount)
            ? req.body.totalDiscount.reduce((sum, val) => sum + Number(val || 0), 0)
            : Number(req.body.totalDiscount || totalDiscount);

        // Create quotation with all fields including BOM and work_flow_chart
        const quotation = new Quotation({
            customerId,
            quotationDate: new Date(quotationDate),
            expiryDate: expiryDate ? new Date(expiryDate) : null,
            referenceNo: referenceNo || '',
            items: items.map(item => ({
                id: item.id,
                name: item.name,
                unit: item.unit,
                code: item.code || null,
                hsn_number: item.hsn_number || null,
                qty: Number(item.qty) || 0,
                rate: Number(item.rate) || 0,
                discount: Number(item.discount) || 0,
                tax: Number(item.tax) || 0,
                tax_group_id: item.tax_group_id || null,
                discount_type: item.discount_type || 'Fixed',
                discount_value: Number(item.discount_value) || 0,
                amount: Number(item.amount) || 0,
                bom: item.bom || null, // Add BOM ID
                work_flow_chart: item.work_flow_chart || null // Add Workflow ID
            })),
            status: status || 'draft',
            bank: bank || null,
            paymentTerms: paymentTerms || '',
            taxableAmount: Number(req.body.taxableAmount || req.body.subTotal || taxableAmount),
            totalDiscount: finalTotalDiscount,
            vat: Number(req.body.vat || req.body.totalTax || vat),
            roundOff: req.body.roundOff || false,
            TotalAmount: Number(req.body.TotalAmount || req.body.grandTotal || totalAmount),
            notes: notes || '',
            termsAndCondition: termsAndCondition || '',
            sign_type: sign_type || 'none',
            signatureId: signatureId || null,
            signatureImage: sign_type === 'eSignature' ? req.file?.path : null,
            signatureName: sign_type === 'eSignature' ? signatureName : null,
            userId,
            salesPerson: salesPerson || null,
            billFrom,
            billTo,
            convert_type: convert_type || 'quotation',
            isDeleted: false,
            invoiceId: null // Default to null
        });

        await quotation.save({ session });

        // Commit DB transaction
        await session.commitTransaction();
        session.endSession();

        // Send email if status is 'sent'
        if (
            quotation.status === 'sent' &&
            billToUser?.email &&
            process.env.SMTP_EMAIL &&
            process.env.SMTP_PASSWORD
        ) {
            try {
                await sendMail({
                    from: `"${billFromUser.name || 'Your Company'}" <${process.env.SMTP_EMAIL}>`,
                    to: billToUser.email,
                    subject: "New Quotation Sent",
                    html: `
            <h3>Hello ${billToUser.name},</h3>
            <p>A new quotation has been sent to you.</p>
            <p><strong>Quotation No:</strong> ${quotation.quotationId}</p>
            <p><strong>Total Amount:</strong> ${quotation.TotalAmount}</p>
            <p><strong>Status:</strong> ${quotation.status}</p>
            <p><strong>Quotation Date:</strong> ${new Date(quotation.quotationDate).toLocaleDateString()}</p>
            <p><strong>Expiry Date:</strong> ${new Date(quotation.expiryDate).toLocaleDateString()}</p>
            <br>
            <p>Best Regards,<br>${billFromUser.name || 'Your Company'}</p>
          `
                });
            } catch (emailErr) {
                console.error("Failed to send quotation email:", emailErr.message);
            }
        }

        res.status(200).json({
            success: true,
            message: 'Quotation created successfully',
            data: quotation
        });

    } catch (err) {
        await session.abortTransaction();
        session.endSession();

        console.error("Error creating quotation:", err);

        res.status(500).json({
            success: false,
            message: 'Error creating quotation',
            error: err.message
        });
    }
};

const getQuotationById = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user?.id || req.user?._id;
        const baseUrl = `${req.protocol}://${req.get('host')}/`;

        const quotation = await Quotation.findOne({
            _id: id,
            isDeleted: false
        })
            .populate('customerId', 'name email phone image billingAddress')
            .populate('userId', 'firstName lastName email phone profileImage address')
            .populate('salesPerson', 'firstName lastName email phone profileImage')
            .populate('billFrom', 'firstName lastName email phone profileImage address')
            .populate('billTo', 'name email phone image billingAddress')
            .populate('items.id', 'name description price unit code')
            .populate({
                path: 'items.bom',
                model: 'BOM', // Make sure this matches your BOM model name
                select: '_id bom_id final_good raw_materials createdAt updatedAt',
                populate: [
                    {
                        path: 'final_good',
                        model: 'Product',
                        select: '_id name code unit description price'
                    },
                    {
                        path: 'raw_materials.material_id',
                        model: 'Product',
                        select: '_id name code unit item_type prices images'
                    },
                    {
                        path: 'raw_materials.supplier',
                        model: 'User',
                        select: '_id firstName lastName email phone profileImage companyName'
                    }
                ]
            })
            .populate({
                path: 'items.work_flow_chart',
                model: 'WorkFlow', // Make sure this matches your Workflow model name
                select: '_id final_good product_code process_steps createdAt updatedAt',
                populate: {
                    path: 'final_good',
                    model: 'Product',
                    select: '_id name code unit description'
                }
            })
            .populate('signatureId', 'signatureName signatureImage')
            .populate('bank', '_id accountHoldername bankName branchName accountNumber IFSCCode')
            .lean(); // Use lean() for better performance

        if (!quotation) {
            return res.status(404).json({
                success: false,
                message: 'Quotation not found'
            });
        }

        // Format dates
        const formatDate = (date) => {
            if (!date) return null;
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
        };

        // Format customer
        const customerDetails = quotation.customerId ? {
            id: quotation.customerId._id,
            name: quotation.customerId.name || '',
            email: quotation.customerId.email || null,
            phone: quotation.customerId.phone || null,
            image: quotation.customerId.image
                ? `${baseUrl}${quotation.customerId.image.replace(/\\/g, '/')}`
                : null,
            billingAddress: quotation.customerId.billingAddress || null
        } : null;

        // Format sales person
        const salesPersonDetails = quotation.salesPerson ? {
            id: quotation.salesPerson._id,
            name: `${quotation.salesPerson.firstName || ''} ${quotation.salesPerson.lastName || ''}`.trim(),
            email: quotation.salesPerson.email || null,
            phone: quotation.salesPerson.phone || null,
            profileImage: quotation.salesPerson.profileImage
                ? `${baseUrl}${quotation.salesPerson.profileImage.replace(/\\/g, '/')}`
                : null
        } : null;

        // Format billFrom
        const billFromDetails = quotation.billFrom ? {
            id: quotation.billFrom._id,
            name: `${quotation.billFrom.firstName || ''} ${quotation.billFrom.lastName || ''}`.trim(),
            email: quotation.billFrom.email || null,
            phone: quotation.billFrom.phone || null,
            profileImage: quotation.billFrom.profileImage
                ? `${baseUrl}${quotation.billFrom.profileImage.replace(/\\/g, '/')}`
                : null,
            address: quotation.billFrom.address || null
        } : null;

        // Format billTo
        const billToDetails = quotation.billTo ? {
            id: quotation.billTo._id,
            name: quotation.billTo.name || '',
            email: quotation.billTo.email || null,
            phone: quotation.billTo.phone || null,
            image: quotation.billTo.image
                ? `${baseUrl}${quotation.billTo.image.replace(/\\/g, '/')}`
                : null,
            billingAddress: quotation.billTo.billingAddress || null
        } : null;

        // Format bank
        const bankDetails = quotation.bank ? {
            id: quotation.bank._id,
            accountHoldername: quotation.bank.accountHoldername || '',
            bankName: quotation.bank.bankName || '',
            branchName: quotation.bank.branchName || '',
            accountNumber: quotation.bank.accountNumber || '',
            IFSCCode: quotation.bank.IFSCCode || ''
        } : null;

        // Format signature
        let signatureDetails = null;
        if (quotation.sign_type === 'eSignature') {
            signatureDetails = {
                name: quotation.signatureName || null,
                image: quotation.signatureImage
                    ? `${baseUrl}${quotation.signatureImage.replace(/\\/g, '/')}`
                    : null
            };
        } else if (quotation.signatureId) {
            signatureDetails = {
                id: quotation.signatureId._id,
                name: quotation.signatureId.signatureName || null,
                image: quotation.signatureId.signatureImage
                    ? `${baseUrl}${quotation.signatureId.signatureImage.replace(/\\/g, '/')}`
                    : null
            };
        }

        // Format items with DEEP BOM and Workflow population
        const formattedItems = quotation.items.map(item => {
            const product = item.id || {};

            // Format BOM details with DEEP population
            let bomDetails = null;
            if (item.bom && item.bom._id) {
                bomDetails = {
                    _id: item.bom._id,
                    bom_id: item.bom.bom_id || item.bom.bomId,
                    final_good: item.bom.final_good ? {
                        id: item.bom.final_good._id,
                        name: item.bom.final_good.name || '',
                        code: item.bom.final_good.code || '',
                        unit: item.bom.final_good.unit || '',
                        description: item.bom.final_good.description || '',
                        price: item.bom.final_good.price || 0
                    } : null,
                    raw_materials: (item.bom.raw_materials || []).map(material => ({
                        _id: material._id,
                        material_id: material.material_id?._id || material.material_id,
                        material_details: material.material_id ? {
                            id: material.material_id._id,
                            name: material.material_id.name || '',
                            code: material.material_id.code || '',
                            unit: material.material_id.unit || '',
                            item_type: material.material_id.item_type || '',
                            prices: material.material_id.prices || {},
                            images: material.material_id.images || []
                        } : null,
                        quantity: material.quantity || 0,
                        supplier: material.supplier?._id || material.supplier,
                        supplier_details: material.supplier ? {
                            id: material.supplier._id,
                            name: `${material.supplier.firstName || ''} ${material.supplier.lastName || ''}`.trim(),
                            companyName: material.supplier.companyName || '',
                            email: material.supplier.email || '',
                            phone: material.supplier.phone || '',
                            profileImage: material.supplier.profileImage
                                ? `${baseUrl}${material.supplier.profileImage.replace(/\\/g, '/')}`
                                : null
                        } : null
                    })),
                    createdAt: formatDate(item.bom.createdAt),
                    updatedAt: formatDate(item.bom.updatedAt)
                };
            }

            // Format Workflow details with DEEP population
            let workFlowDetails = null;
            if (item.work_flow_chart && item.work_flow_chart._id) {
                workFlowDetails = {
                    _id: item.work_flow_chart._id,
                    final_good: item.work_flow_chart.final_good ? {
                        id: item.work_flow_chart.final_good._id,
                        name: item.work_flow_chart.final_good.name || '',
                        code: item.work_flow_chart.final_good.code || '',
                        unit: item.work_flow_chart.final_good.unit || '',
                        description: item.work_flow_chart.final_good.description || ''
                    } : null,
                    product_code: item.work_flow_chart.product_code || '',
                    process_steps: (item.work_flow_chart.process_steps || []).map(step => ({
                        _id: step._id,
                        step: step.step || '',
                        description: step.description || '',
                        assigned_to: step.assigned_to || null,
                        status: step.status || 'pending',
                        due_date: formatDate(step.due_date),
                        completed_date: formatDate(step.completed_date)
                    })),
                    createdAt: formatDate(item.work_flow_chart.createdAt),
                    updatedAt: formatDate(item.work_flow_chart.updatedAt)
                };
            }

            return {
                id: item._id, // Item ID in quotation items array
                productId: item.id?._id || item.id,
                name: item.name || product.name || '',
                description: product.description || '',
                code: product.code || '',
                hsn_number: product.hsn_number || '',
                unit: item.unit || product.unit || '',
                qty: item.qty || 0,
                rate: item.rate || product.price || 0,
                discount: item.discount || 0,
                tax: item.tax || 0,
                tax_group_id: item.tax_group_id || null,
                discount_type: item.discount_type || 'Fixed',
                discount_value: item.discount_value || 0,
                amount: item.amount || 0,
                bom: item.bom?._id || null,
                bom_details: bomDetails,
                work_flow_chart: item.work_flow_chart?._id || null,
                work_flow_details: workFlowDetails
            };
        });

        // Build response
        const response = {
            id: quotation._id,
            quotationId: quotation.quotationId,
            customer: customerDetails,
            salesPerson: salesPersonDetails,
            user: quotation.userId ? {
                id: quotation.userId._id,
                name: `${quotation.userId.firstName || ''} ${quotation.userId.lastName || ''}`.trim(),
                email: quotation.userId.email || null,
                phone: quotation.userId.phone || null,
                profileImage: quotation.userId.profileImage
                    ? `${baseUrl}${quotation.userId.profileImage.replace(/\\/g, '/')}`
                    : null,
                address: quotation.userId.address || null
            } : null,
            quotationDate: formatDate(quotation.quotationDate),
            expiryDate: formatDate(quotation.expiryDate),
            referenceNo: quotation.referenceNo || '',
            status: quotation.status,
            paymentTerms: quotation.paymentTerms || '',
            taxableAmount: quotation.taxableAmount || 0,
            totalDiscount: quotation.totalDiscount || 0,
            vat: quotation.vat || 0,
            roundOff: quotation.roundOff || false,
            TotalAmount: quotation.TotalAmount || 0,
            items: formattedItems,
            billFrom: billFromDetails,
            billTo: billToDetails,
            bank: bankDetails,
            notes: quotation.notes || '',
            termsAndCondition: quotation.termsAndCondition || '',
            sign_type: quotation.sign_type,
            signature: signatureDetails,
            convert_type: quotation.convert_type,
            invoiceId: quotation.invoiceId || null,
            createdAt: formatDate(quotation.createdAt),
            updatedAt: formatDate(quotation.updatedAt)
        };

        res.status(200).json({
            success: true,
            message: 'Quotation retrieved successfully',
            data: response
        });

    } catch (err) {
        console.error('Get quotation by ID error:', err);
        res.status(500).json({
            success: false,
            message: 'Error retrieving quotation',
            error: err.message
        });
    }
};

const updateQuotation = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { id } = req.params;
        // console.log('Update Quotation ID:', id);
        // console.log(req.body);

        const updateData = req.body;

        // console.log('Update Data Received:', {
        //     itemsCount: updateData.items?.length || 0,
        //     totalDiscount: updateData.totalDiscount,
        //     taxableAmount: updateData.taxableAmount,
        //     vat: updateData.vat,
        //     TotalAmount: updateData.TotalAmount
        // });

        // ------------------ FIND QUOTATION ------------------
        const quotation = await Quotation.findById(id).session(session);
        if (!quotation) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: 'Quotation not found'
            });
        }

        // ------------------ STATUS CHECK ------------------
        if (['accepted', 'declined'].includes(quotation.status)) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Cannot edit an accepted or declined quotation'
            });
        }

        // ------------------ BASIC FIELD UPDATE ------------------
        const updateFields = [
            'quotationDate',
            'expiryDate',
            'referenceNo',
            'status',
            'paymentTerms',
            'notes',
            'termsAndCondition',
            'sign_type',
            'signatureId',
            'convert_type',
            'bank',
            'salesPerson',
            'billFrom',
            'billTo'
        ];

        updateFields.forEach(field => {
            if (updateData[field] !== undefined) {
                if (
                    (field === 'quotationDate' || field === 'expiryDate') &&
                    updateData[field]
                ) {
                    quotation[field] = new Date(updateData[field]);
                } else {
                    quotation[field] = updateData[field];
                }
            }
        });

        // ------------------ SIGNATURE HANDLING ------------------
        if (updateData.sign_type === 'eSignature' && req.file) {
            quotation.signatureImage = req.file.path;
            quotation.signatureName = updateData.signatureName || quotation.signatureName;
        }

        // ------------------ ITEMS UPDATE ------------------
        if (Array.isArray(updateData.items)) {
            // console.log('Processing items update with BOM / Workflow');

            // Validate BOM & Workflow (optional)
            for (const item of updateData.items) {
                if (item.bom) {
                    const bomExists = await BOM.findById(item.bom).session(session);
                    if (!bomExists) {
                        throw new Error(`BOM with ID ${item.bom} not found`);
                    }
                }

                if (item.work_flow_chart) {
                    const workflowExists = await WorkFlow.findById(item.work_flow_chart).session(session);
                    if (!workflowExists) {
                        throw new Error(`Workflow with ID ${item.work_flow_chart} not found`);
                    }
                }
            }

            // Map items
            quotation.items = updateData.items.map(item => {
                const qty = Number(item.qty) || 0;
                const rate = Number(item.rate) || 0;
                const discount = Number(item.discount) || 0;
                const tax = Number(item.tax) || 0;
                const discount_value = Number(item.discount_value) || 0;
                const amount = Number(item.amount) || qty * rate;

                return {
                    id: item.id,
                    name: item.name || '',
                    unit: item.unit || '',
                    qty,
                    rate,
                    discount,
                    tax,
                    tax_group_id: item.tax_group_id || null,
                    discount_type: item.discount_type || 'Fixed',
                    discount_value,
                    amount,
                    bom: item.bom || null,
                    work_flow_chart: item.work_flow_chart || null
                };
            });

            // ------------------ TOTAL CALCULATION ------------------
            let taxableAmount = 0;
            let totalDiscount = 0;
            let vat = 0;
            let TotalAmount = 0;

            quotation.items.forEach(item => {
                taxableAmount += item.amount;
                totalDiscount += item.discount;
                vat += item.tax;
                TotalAmount += item.amount;
            });

            quotation.taxableAmount = Number(updateData.taxableAmount) || taxableAmount;
            quotation.totalDiscount = Number(updateData.totalDiscount) || totalDiscount;
            quotation.vat = Number(updateData.vat) || vat;
            quotation.TotalAmount = Number(updateData.TotalAmount) || TotalAmount;
            quotation.roundOff =
                updateData.roundOff !== undefined
                    ? Boolean(updateData.roundOff)
                    : quotation.roundOff;

            // console.log('Final calculated totals:', {
            //     taxableAmount: quotation.taxableAmount,
            //     totalDiscount: quotation.totalDiscount,
            //     vat: quotation.vat,
            //     TotalAmount: quotation.TotalAmount,
            //     itemsCount: quotation.items.length
            // });
        }

        // ------------------ SAVE ------------------
        await quotation.validate();
        await quotation.save({ session });

        await session.commitTransaction();
        session.endSession();

        // ------------------ RESPONSE ------------------
        const updatedQuotation = await Quotation.findById(id)
            .populate('customerId', 'name email phone image billingAddress')
            .populate('userId', 'firstName lastName email phone profileImage address')
            .populate('salesPerson', 'firstName lastName email phone profileImage')
            .populate('billFrom', 'firstName lastName email phone profileImage address')
            .populate('billTo', 'name email phone image billingAddress')
            .populate({
                path: 'items.bom',
                model: 'BOM',
                select: '_id bom_id final_good'
            })
            .populate({
                path: 'items.work_flow_chart',
                model: 'WorkFlow',
                select: '_id final_good product_code'
            })
            .populate('signatureId', 'signatureName signatureImage')
            .populate('bank', '_id accountHoldername bankName branchName accountNumber IFSCCode')
            .lean();

        res.status(200).json({
            success: true,
            message: 'Quotation updated successfully',
            data: updatedQuotation
        });

    } catch (err) {
        await session.abortTransaction();
        session.endSession();

        console.error('Error updating quotation:', err);

        if (err.code === 11000) {
            return res.status(400).json({
                success: false,
                message: 'Duplicate quotation ID or reference'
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
            message: 'Error updating quotation',
            error: err.message
        });
    }
};


const deleteQuotation = async (req, res) => {
    try {
        const { id } = req.params;

        const quotation = await Quotation.findByIdAndUpdate(
            id,
            { isDeleted: true },
            { new: true }
        );

        if (!quotation) {
            return res.status(404).json({
                message: 'Quotation not found'
            });
        }

        res.status(200).json({
            message: 'Quotation deleted successfully',
            data: quotation
        });
    } catch (err) {
        res.status(500).json({
            message: 'Error deleting quotation',
            error: err.message
        });
    }
};

const listQuotations = async (req, res) => {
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

        const userId = req.user;
        const skip = (page - 1) * limit;

        // Build query
        const query = {
            isDeleted: false
        };

        // Add status filter
        if (status && ['draft', 'sent', 'accepted', 'rejected', 'expired'].includes(status)) {
            query.status = status;
        }

        // Add customer filter
        if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
            query.customerId = customerId;
        }

        // Add date range filter
        if (startDate || endDate) {
            query.quotationDate = {};
            if (startDate) {
                query.quotationDate.$gte = new Date(startDate);
            }
            if (endDate) {
                query.quotationDate.$lte = new Date(endDate);
            }
        }

        // Add search filter
        if (search) {
            const searchRegex = new RegExp(search, 'i');
            query.$or = [
                { quotationId: searchRegex },
                { referenceNo: searchRegex },
                { 'items.name': searchRegex },
                { notes: searchRegex }
            ];
        }

        // Get total count
        const total = await Quotation.countDocuments(query);

        // Get quotations with pagination
        const quotations = await Quotation.find(query)
            .populate('customerId', 'name email phone image')
            .populate('signatureId', 'signatureName')
            .populate('billTo', 'name email phone image billingAddress')
            .populate('bank', 'accountHoldername bankName branchName accountNumber IFSCCode') // Add bank population
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(Number(limit));

        // Get the next quotation ID
        const lastQuotation = await Quotation.findOne()
            .sort({ quotationId: -1 })
            .select('quotationId');

        let nextQuotationId = 'QT-000001'; // Default if no quotations exist
        if (lastQuotation) {
            const lastNumber = parseInt(lastQuotation.quotationId.split('-')[1]);
            nextQuotationId = `QT-${String(lastNumber + 1).padStart(6, '0')}`;
        }

        const baseUrl = `${req.protocol}://${req.get('host')}/`;

        const formattedQuotations = quotations.map((quotation) => {
            // Format dates as "dd, MMM yyyy"
            const formatDate = (date) => {
                if (!date) return null;
                const d = new Date(date);
                const day = d.getDate().toString().padStart(2, '0');
                const month = d.toLocaleString('default', { month: 'short' });
                const year = d.getFullYear();
                return `${day}, ${month} ${year}`;
            };

            // Customer details with image
            const customerDetails = quotation.customerId ? {
                id: quotation.customerId._id,
                name: quotation.customerId.name || '',
                email: quotation.customerId.email || null,
                phone: quotation.customerId.phone || null,
                image: quotation.customerId.image
                    ? `${baseUrl}${quotation.customerId.image.replace(/\\/g, '/')}`
                    : ''
            } : null;

            // BillTo details (from Customer model)
            const billToDetails = quotation.billTo ? {
                id: quotation.billTo._id,
                name: quotation.billTo.name || '',
                email: quotation.billTo.email || null,
                phone: quotation.billTo.phone || null,
                image: quotation.billTo.image
                    ? `${baseUrl}${quotation.billTo.image.replace(/\\/g, '/')}`
                    : '',
                billingAddress: quotation.billTo.billingAddress || null
            } : null;

            // Bank details
            const bankDetails = quotation.bank ? {
                accountHoldername: quotation.bank.accountHoldername || '',
                bankName: quotation.bank.bankName || '',
                branchName: quotation.bank.branchName || '',
                accountNumber: quotation.bank.accountNumber || '',
                IFSCCode: quotation.bank.IFSCCode || ''
            } : null;

            // Signature details
            const signatureImage = quotation.signatureImage
                ? `${baseUrl}${quotation.signatureImage.replace(/\\/g, '/')}`
                : null;

            const signatureDetails = quotation.sign_type === 'eSignature' ? {
                name: quotation.signatureName || null,
                image: signatureImage
            } : quotation.signatureId ? {
                id: quotation.signatureId._id,
                name: quotation.signatureId.signatureName || null
            } : null;

            return {
                id: quotation._id,
                quotationId: quotation.quotationId,
                customer: customerDetails,
                quotationDate: formatDate(quotation.quotationDate),
                expiryDate: formatDate(quotation.expiryDate),
                referenceNo: quotation.referenceNo,
                status: quotation.status,
                paymentTerms: quotation.paymentTerms,
                taxableAmount: quotation.taxableAmount,
                totalDiscount: quotation.totalDiscount,
                vat: quotation.vat,
                TotalAmount: quotation.TotalAmount,
                itemsCount: quotation.items.length,
                billFrom: quotation.billFrom,
                billTo: billToDetails,
                bank: bankDetails, // Include bank details in response
                notes: quotation.notes,
                sign_type: quotation.sign_type,
                signature: signatureDetails,
                convert_type: quotation.convert_type,
                invoiceId: quotation.invoiceId ?? null,
                createdAt: formatDate(quotation.createdAt),
                updatedAt: formatDate(quotation.updatedAt)
            };
        });

        res.status(200).json({
            success: true,
            message: 'Quotations retrieved successfully',
            data: {
                quotations: formattedQuotations,
                nextQuotationId,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (err) {
        console.error('List quotations error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching quotations',
            error: err.message
        });
    }
};

const listQuotationsMinimal = async (req, res) => {
    try {
        const { search = '' } = req.query;
        const userId = req.user;

        // Build base query
        const query = {
            userId,
            isDeleted: false
        };

        // Add search filter
        if (search) {
            const searchRegex = new RegExp(search, 'i');
            query.$or = [
                { quotationId: searchRegex },
                { referenceNo: searchRegex },
                { 'customerId.name': searchRegex },
                { 'items.name': searchRegex }
            ];
        }

        const quotations = await Quotation.find(query)
            .select('_id quotationId referenceNo quotationDate status TotalAmount customerId')
            .populate('customerId', 'name') // Minimal customer info
            .sort({ quotationDate: -1 })
            .limit(search ? 0 : 20); // Limit to 20 if no search

        const formattedQuotations = quotations.map(q => ({
            id: q._id,
            quotationId: q.quotationId,
            referenceNo: q.referenceNo,
            quotationDate: q.quotationDate,
            status: q.status,
            totalAmount: q.TotalAmount,
            customer: q.customerId ? {
                id: q.customerId._id,
                name: q.customerId.name
            } : null
        }));

        res.status(200).json({
            success: true,
            message: search
                ? 'Search results for quotations retrieved successfully'
                : 'Last 20 quotations retrieved successfully',
            data: formattedQuotations,
            meta: {
                count: quotations.length,
                isSearchResult: !!search
            }
        });

    } catch (err) {
        console.error('List minimal quotations error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching quotations',
            error: err.message
        });
    }
};


const getAllCustomers = async (req, res) => {
    try {
        const { search = '', status } = req.query;

        // Build query
        const query = {
            isDeleted: false
        };

        // Add filters
        if (status) query.status = status;
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { code: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { phone: { $regex: search, $options: 'i' } },
                { 'billingAddress.city': { $regex: search, $options: 'i' } },
                { 'shippingAddress.city': { $regex: search, $options: 'i' } }
            ];
        }

        // Get all matching customers without pagination
        const customers = await Customer.find(query)
            .collation({ locale: 'en', strength: 2 }) // case-insensitive
            .sort({ name: 1 });

        // console.log(customers)

        res.status(200).json({
            success: true,
            message: 'Customers fetched successfully',
            data: {
                customers: customers.map(customer => formatCustomerResponse(customer)),
                count: customers.length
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

function formatCustomerResponse(customer) {
    return {
        id: customer._id,
        name: customer.name,
        code: customer.code,
        email: customer.email,
        phone: customer.phone,
        status: customer.status,
        image: getImageUrl(customer.imageUrl) || null, // Include the image URL from virtual
        billingAddress: customer.billingAddress,
        shippingAddress: customer.shippingAddress,
        createdAt: customer.createdAt,
        updatedAt: customer.updatedAt
    };
};

const updateQuotationStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!['accepted', 'declined'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid status. Allowed values: 'accepted' or 'declined'.",
            });
        }

        const quotation = await Quotation.findById(id);
        if (!quotation) {
            return res.status(404).json({
                success: false,
                message: 'Quotation not found.',
            });
        }

        quotation.status = status;
        await quotation.save();

        res.status(200).json({
            success: true,
            message: `Quotation has been ${status}.`,
            data: quotation,
        });
    } catch (error) {
        console.error('Error updating quotation status:', error);
        res.status(500).json({
            success: false,
            message: 'Internal Server Error',
            error: error.message,
        });
    }
};

const sendQuotationEmailAndUpdateStatus = async (req, res) => {
    try {
        const {
            quotationId,
            to,
            cc,
            subject,
            htmlContent,
            status, // expected values: 'accepted' or 'declined'
            sendAttachment = false
        } = req.body;

        // Validate required fields
        if (!quotationId || !to || !subject || !htmlContent || !status) {
            return res.status(400).json({ message: "Required fields missing" });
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

        // Fetch quotation
        const quotation = await Quotation.findById(quotationId);
        if (!quotation) {
            return res.status(404).json({ message: "Quotation not found" });
        }

        // Update status
        quotation.status = status;
        await quotation.save();
        const companySettings = await CompanySettings.findOne().sort({ createdAt: -1 }); // get latest entry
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
                    filename: `Quotation-${quotationId}.pdf`,
                    path: `${process.env.QUOTATION_UPLOAD_PATH || "./uploads/quotations"}/${quotationId}.pdf`,
                },
            ];
        }

        // Send email
        await sendMail(mailOptions);

        res.status(200).json({
            success: true,
            message: `Quotation ${status} and email sent successfully`,
            data: quotation,
        });
    } catch (err) {
        console.error("Failed to send quotation email:", err.message);
        res.status(500).json({
            success: false,
            message: "Failed to send quotation email or update status",
            error: err.message,
        });
    }
};




const getBOMandWorkFlow = async (req, res) => {
    try {
        const { id } = req.params; // product id

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Product ID is required",
            });
        }

        // find BOM by final_good
        const bom = await BOM.findOne({ final_good: id })
            .populate("final_good", "name code unit")
            .populate("raw_materials.material_id", "name code unit")
        // .populate("raw_materials.supplier", "name");

        // find Workflow by final_good
        const workflow = await WorkFlow.findOne({ final_good: id });

        return res.status(200).json({
            success: true,
            data: {
                bom,
                workflow,
            },
        });
    } catch (error) {
        console.error("Error fetching BOM & Workflow:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch BOM & Workflow",
            error: error.message,
        });
    }
};

module.exports = {
    getBOMandWorkFlow,
};

module.exports = {
    createQuotation,
    getQuotationById,
    updateQuotation,
    deleteQuotation,
    listQuotations,
    listQuotationsMinimal,
    getAllCustomers,
    updateQuotationStatus,
    sendQuotationEmailAndUpdateStatus,
    getBOMandWorkFlow
};