const mongoose = require('mongoose');
const Customer = require('@models/Customer');
const Invoice = require('@models/Invoice');
const InvoicePayment = require('@models/InvoicePayment');
const PaymentMode = require('@models/PaymentMode');
const BankDetail = require('@models/BankDetail');
const BankTransaction = require('@models/BankTransaction');
const generateDocId = require('@utils/generateDocId');

const round4 = (num) => {
    if (num === undefined || num === null) return 0;
    return Math.round(num * 10000) / 10000;
};

const addVoucher = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { customerId, amount, description = 'Advance payment added', bankId, payment_method } = req.body;
        const userId = req.user;

        // Validate input
        if (!customerId || !amount) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Customer ID and amount are required'
            });
        }

        if (amount <= 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Amount must be greater than 0'
            });
        }

        // Validate bank account (if provided)
        let bank = null;
        if (bankId) {
            bank = await BankDetail.findById(bankId).session(session);
            if (!bank) {
                await session.abortTransaction();
                session.endSession();
                return res.status(404).json({
                    success: false,
                    message: 'Bank account not found'
                });
            }
        }

        // Validate payment method (if provided)
        let paymentModeDoc = null;
        if (payment_method) {
            paymentModeDoc = await PaymentMode.findById(payment_method).session(session);
            if (!paymentModeDoc) {
                await session.abortTransaction();
                session.endSession();
                return res.status(404).json({
                    success: false,
                    message: 'Payment mode not found'
                });
            }
        }

        // Find customer
        const customer = await Customer.findById(customerId);
        if (!customer) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: 'Customer not found'
            });
        }

        // Store balance before update for bank transaction
        let balanceBefore = 0;
        let newBalance = 0;

        // Update bank balance if bank is selected
        if (bank) {
            balanceBefore = bank.currentBalance || 0;
            newBalance = parseFloat(balanceBefore.toString()) + parseFloat(amount);
            bank.currentBalance = newBalance;
            bank.asOnDate = new Date();
            await bank.save({ session });
        }

        // Determine transaction type
        let transactionType = 'DEPOSIT';
        if (paymentModeDoc && paymentModeDoc.slug?.toLowerCase() === 'cash') {
            transactionType = 'DEPOSIT';
        } else {
            transactionType = 'TRANSFER_IN';
        }

        // Update customer voucher balance
        customer.voucherBalance = (customer.voucherBalance || 0) + amount;
        customer.voucherHistory.push({
            amount: amount,
            type: 'credit',
            description: description,
            date: new Date()
        });

        await customer.save({ session });

        // Create bank transaction if bank is selected
        let bankTransaction = null;
        if (bank) {
            bankTransaction = new BankTransaction({
                bankAccountId: bank._id,
                transactionDate: new Date(),
                type: transactionType,
                amount: amount,
                balanceBefore: balanceBefore,
                balanceAfter: newBalance,
                paymentModeId: paymentModeDoc ? paymentModeDoc._id : null,
                remarks: description || `Voucher added for ${customer.name} (${customer.code})`,
                relatedType: 'CUSTOMER_VOUCHER',
                relatedId: customer._id
            });

            await bankTransaction.save({ session });
        }

        await session.commitTransaction();
        session.endSession();

        res.status(200).json({
            success: true,
            message: 'Voucher added successfully',
            data: {
                customerId: customer._id,
                customerName: customer.name,
                voucherBalance: customer.voucherBalance,
                voucherHistory: customer.voucherHistory.slice(-5),
                bankTransaction: bankTransaction,
                bankBalance: bank ? bank.currentBalance : null
            }
        });
    } catch (err) {
        await session.abortTransaction();
        session.endSession();
        console.error('Add voucher error:', err);
        res.status(500).json({
            success: false,
            message: 'Error adding voucher',
            error: err.message
        });
    }
};

const getCustomerVoucher = async (req, res) => {
    try {
        const { customerId } = req.params;
        const userId = req.user;
        const { page = 1, limit = 10 } = req.query;

        if (!customerId) {
            return res.status(400).json({
                success: false,
                message: 'Customer ID is required'
            });
        }

        const customer = await Customer.findById(customerId)
            .select('name email phone voucherBalance voucherHistory');

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: 'Customer not found'
            });
        }

        // Sort history by date descending (newest first)
        const sortedHistory = customer.voucherHistory.sort((a, b) => b.date - a.date);
        const totalCount = sortedHistory.length;

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const limitNum = parseInt(limit);

        // Get paginated history
        const paginatedHistory = sortedHistory.slice(skip, skip + limitNum);

        // Format voucher history for response
        const formattedHistory = paginatedHistory.map(entry => ({
            id: entry._id,
            amount: entry.amount,
            type: entry.type,
            description: entry.description,
            invoiceId: entry.invoiceId,
            date: entry.date
        }));

        const hasMore = skip + paginatedHistory.length < totalCount;

        res.status(200).json({
            success: true,
            data: {
                customerId: customer._id,
                customerName: customer.name,
                email: customer.email,
                phone: customer.phone,
                voucherBalance: round4(customer.voucherBalance || 0),
                voucherHistory: formattedHistory,
                pagination: {
                    page: parseInt(page),
                    limit: limitNum,
                    total: totalCount,
                    totalPages: Math.ceil(totalCount / limitNum),
                    hasMore: hasMore
                },
                totalCount: totalCount,
                hasMore: hasMore
            }
        });
    } catch (err) {
        console.error('Get customer voucher error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching voucher details',
            error: err.message
        });
    }
};

const getAllCustomersWithVoucher = async (req, res) => {
    try {
        const userId = req.user;
        const {
            search = '',
            page = 1,
            limit = 20
        } = req.query;

        const query = {
            userId: userId,
            isDeleted: false,
            status: 'Active'
        };

        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { code: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } }
            ];
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const limitNum = parseInt(limit);

        const [customers, totalCount] = await Promise.all([
            Customer.find(query)
                .select('name code email phone voucherBalance image')
                .sort({ name: 1 })
                .skip(skip)
                .limit(limitNum)
                .lean(),
            Customer.countDocuments(query)
        ]);

        const formattedCustomers = customers.map(customer => ({
            id: customer._id,
            name: customer.name,
            code: customer.code,
            email: customer.email,
            phone: customer.phone,
            voucherBalance: round4(customer.voucherBalance || 0),
            image: customer.image
        }));

        res.status(200).json({
            success: true,
            data: formattedCustomers,
            pagination: {
                page: parseInt(page),
                limit: limitNum,
                total: totalCount,
                totalPages: Math.ceil(totalCount / limitNum),
                hasMore: skip + formattedCustomers.length < totalCount
            }
        });
    } catch (err) {
        console.error('Get customers with voucher error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching customers',
            error: err.message
        });
    }
};

// Use voucher for invoice payment
const useVoucherForPayment = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { invoiceId, customerId, amount } = req.body;
        const userId = req.user;

        // Validate input
        if (!invoiceId || !customerId || !amount) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Invoice ID, Customer ID, and amount are required'
            });
        }

        if (amount <= 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Amount must be greater than 0'
            });
        }

        // Find customer and check balance
        const customer = await Customer.findById(customerId).session(session);
        if (!customer) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: 'Customer not found'
            });
        }

        if ((customer.voucherBalance || 0) < amount) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Insufficient voucher balance',
                availableBalance: round4(customer.voucherBalance || 0),
                requestedAmount: round4(amount)
            });
        }

        // Find invoice
        const invoice = await Invoice.findOne({
            _id: invoiceId,
            isDeleted: false
        }).session(session);

        if (!invoice) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: 'Invoice not found'
            });
        }

        // Check if invoice has enough remaining balance
        const existingPayments = await InvoicePayment.aggregate([
            { $match: { invoiceId: new mongoose.Types.ObjectId(invoiceId) } },
            { $group: { _id: null, totalPaid: { $sum: "$amount" } } }
        ]).session(session);

        const totalPaid = existingPayments.length > 0 ? existingPayments[0].totalPaid : 0;
        const remainingBalance = invoice.TotalAmount - totalPaid;

        if (remainingBalance <= 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Invoice is already fully paid'
            });
        }

        const paymentAmount = Math.min(amount, remainingBalance);

        // FIND OR CREATE VOUCHER PAYMENT MODE
        let voucherPaymentMode = await PaymentMode.findOne({
            slug: 'voucher',
            status: true
        }).session(session);

        if (!voucherPaymentMode) {
            voucherPaymentMode = new PaymentMode({
                name: 'Voucher',
                slug: 'voucher',
                status: true,
                description: 'Payment made using customer voucher balance'
            });
            await voucherPaymentMode.save({ session });
        }

        // Generate payment ID
        const paymentId = await generateDocId("VPAY", session);

        // CREATE PAYMENT WITH VOUCHER ID
        const payment = new InvoicePayment({
            paymentId: paymentId,
            invoiceId: invoiceId,
            customerId: customerId,
            amount: paymentAmount,
            payment_method: voucherPaymentMode._id, // Store ObjectId
            payValue: paymentAmount,
            received_on: new Date(),
            received_by: userId,
            createdById: userId,
            updatedById: userId,
            notes: `Payment made using voucher balance. Voucher balance before: ${round4(customer.voucherBalance || 0)}`,
            sourceType: 'VOUCHER',
            referenceNo: `VOUCHER-${Date.now()}`
        });

        await payment.save({ session });

        // Update customer voucher balance
        customer.voucherBalance = (customer.voucherBalance || 0) - paymentAmount;

        if (!customer.voucherHistory) {
            customer.voucherHistory = [];
        }

        customer.voucherHistory.push({
            amount: paymentAmount,
            type: 'used',
            description: `Used for invoice ${invoice.invoiceNumber}`,
            invoiceId: invoiceId,
            date: new Date(),
            paymentId: payment._id
        });

        await customer.save({ session });

        // Update invoice status
        const newTotalPaid = totalPaid + paymentAmount;
        if (newTotalPaid >= invoice.TotalAmount) {
            invoice.status = 'PAID';
        } else if (newTotalPaid > 0) {
            invoice.status = 'PARTIALLY_PAID';
        }
        await invoice.save({ session });

        await session.commitTransaction();
        session.endSession();

        res.status(200).json({
            success: true,
            message: 'Voucher used for payment successfully',
            data: {
                paymentId: payment._id,
                invoiceId: invoice._id,
                invoiceNumber: invoice.invoiceNumber,
                paymentAmount: round4(paymentAmount),
                remainingVoucherBalance: round4(customer.voucherBalance || 0),
                invoiceRemainingBalance: round4(invoice.TotalAmount - newTotalPaid),
                invoiceStatus: invoice.status
            }
        });
    } catch (err) {
        await session.abortTransaction();
        session.endSession();
        console.error('Use voucher for payment error:', err);
        res.status(500).json({
            success: false,
            message: 'Error processing voucher payment',
            error: err.message
        });
    }
};

module.exports = {
    addVoucher,
    getCustomerVoucher,
    getAllCustomersWithVoucher,
    useVoucherForPayment
};