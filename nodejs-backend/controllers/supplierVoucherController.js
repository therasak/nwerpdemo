const mongoose = require('mongoose');
const Supplier = require('@models/Supplier');
const Grn = require('@models/Grn');
const SupplierPayment = require('@models/SupplierPayment');
const PaymentMode = require('@models/PaymentMode');
const BankDetail = require('@models/BankDetail');
const BankTransaction = require('@models/BankTransaction');
const generateDocId = require('@utils/generateDocId');

const round4 = (num) => {
    if (num === undefined || num === null) return 0;
    return Math.round(num * 10000) / 10000;
};

// Add an advance/voucher credit for a supplier (prepayment held against future GRN payments)
const addVoucher = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {supplierId, amount, description = 'Advance payment added', bankId, payment_method} = req.body;
        const userId = req.user;

        if (!supplierId || !amount) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Supplier ID and amount are required'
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

        const supplier = await Supplier.findById(supplierId).session(session);
        if (!supplier) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: 'Supplier not found'
            });
        }

        // Store balance before update for bank transaction
        let balanceBefore = 0;
        let newBalance = 0;

        // Prepaying a supplier is money going OUT of our bank, unlike a
        // customer voucher (money coming IN), so debit instead of credit.
        if (bank) {
            balanceBefore = bank.currentBalance || 0;
            newBalance = parseFloat(balanceBefore.toString()) - parseFloat(amount);
            bank.currentBalance = newBalance;
            bank.asOnDate = new Date();
            await bank.save({session});
        }

        supplier.voucherBalance = (supplier.voucherBalance || 0) + amount;
        supplier.voucherHistory.push({
            amount: amount,
            type: 'credit',
            description: description,
            date: new Date()
        });

        await supplier.save({session});

        let bankTransaction = null;
        if (bank) {
            bankTransaction = new BankTransaction({
                bankAccountId: bank._id,
                transactionDate: new Date(),
                type: 'TRANSFER_OUT',
                amount: amount,
                balanceBefore,
                balanceAfter: newBalance,
                paymentModeId: paymentModeDoc ? paymentModeDoc._id : null,
                remarks: description || `Voucher added for ${supplier.supplier_name}`,
                relatedType: 'SUPPLIER_VOUCHER',
                relatedId: supplier._id
            });

            await bankTransaction.save({session});
        }

        await session.commitTransaction();
        session.endSession();

        res.status(200).json({
            success: true,
            message: 'Voucher added successfully',
            data: {
                supplierId: supplier._id,
                supplierName: supplier.supplier_name,
                voucherBalance: supplier.voucherBalance,
                voucherHistory: supplier.voucherHistory.slice(-5),
                bankTransaction: bankTransaction,
                bankBalance: bank ? bank.currentBalance : null
            }
        });
    } catch (err) {
        await session.abortTransaction();
        session.endSession();
        console.error('Add supplier voucher error:', err);
        res.status(500).json({
            success: false,
            message: 'Error adding voucher',
            error: err.message
        });
    }
};

const getSupplierVoucher = async (req, res) => {
    try {
        const {supplierId} = req.params;
        const {page = 1, limit = 10} = req.query;

        if (!supplierId) {
            return res.status(400).json({
                success: false,
                message: 'Supplier ID is required'
            });
        }

        const supplier = await Supplier.findById(supplierId)
            .select('supplier_name supplier_email supplier_phone voucherBalance voucherHistory');

        if (!supplier) {
            return res.status(404).json({
                success: false,
                message: 'Supplier not found'
            });
        }

        const sortedHistory = [...supplier.voucherHistory].sort((a, b) => b.date - a.date);
        const totalCount = sortedHistory.length;

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const limitNum = parseInt(limit);

        const paginatedHistory = sortedHistory.slice(skip, skip + limitNum);

        const formattedHistory = paginatedHistory.map(entry => ({
            id: entry._id,
            amount: entry.amount,
            type: entry.type,
            description: entry.description,
            grnId: entry.grnId,
            date: entry.date
        }));

        const hasMore = skip + paginatedHistory.length < totalCount;

        res.status(200).json({
            success: true,
            data: {
                supplierId: supplier._id,
                supplierName: supplier.supplier_name,
                email: supplier.supplier_email,
                phone: supplier.supplier_phone,
                voucherBalance: round4(supplier.voucherBalance || 0),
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
        console.error('Get supplier voucher error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching voucher details',
            error: err.message
        });
    }
};

const getAllSuppliersWithVoucher = async (req, res) => {
    try {
        const {search = '', page = 1, limit = 20} = req.query;

        const query = {
            isDeleted: false,
            status: true
        };

        if (search) {
            query.$or = [
                {supplier_name: {$regex: search, $options: 'i'}},
                {supplier_email: {$regex: search, $options: 'i'}},
                {supplier_phone: {$regex: search, $options: 'i'}}
            ];
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const limitNum = parseInt(limit);

        const [suppliers, totalCount] = await Promise.all([
            Supplier.find(query)
                .select('supplier_name supplier_email supplier_phone voucherBalance profileImage')
                .sort({supplier_name: 1})
                .skip(skip)
                .limit(limitNum)
                .lean(),
            Supplier.countDocuments(query)
        ]);

        const formattedSuppliers = suppliers.map(supplier => ({
            id: supplier._id,
            name: supplier.supplier_name,
            email: supplier.supplier_email,
            phone: supplier.supplier_phone,
            voucherBalance: round4(supplier.voucherBalance || 0),
            image: supplier.profileImage
        }));

        res.status(200).json({
            success: true,
            data: formattedSuppliers,
            pagination: {
                page: parseInt(page),
                limit: limitNum,
                total: totalCount,
                totalPages: Math.ceil(totalCount / limitNum),
                hasMore: skip + formattedSuppliers.length < totalCount
            }
        });
    } catch (err) {
        console.error('Get suppliers with voucher error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching suppliers',
            error: err.message
        });
    }
};

// Use voucher balance to (fully or partially) pay a GRN
const useVoucherForPayment = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {grnId, supplierId, amount} = req.body;
        const userId = req.user;

        if (!grnId || !supplierId || !amount) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'GRN ID, Supplier ID, and amount are required'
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

        const supplier = await Supplier.findById(supplierId).session(session);
        if (!supplier) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: 'Supplier not found'
            });
        }

        if ((supplier.voucherBalance || 0) < amount) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'Insufficient voucher balance',
                availableBalance: round4(supplier.voucherBalance || 0),
                requestedAmount: round4(amount)
            });
        }

        const grn = await Grn.findOne({_id: grnId, isDeleted: false}).session(session);
        if (!grn) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: 'GRN not found'
            });
        }

        const existingPayments = await SupplierPayment.aggregate([
            {$match: {grnId: new mongoose.Types.ObjectId(grnId), isDeleted: false}},
            {$group: {_id: null, totalPaid: {$sum: '$paidAmount'}}}
        ]).session(session);

        const totalPaid = existingPayments.length > 0 ? existingPayments[0].totalPaid : 0;
        const remainingBalance = round4(Number(grn.totalAmount || 0) - totalPaid);

        if (remainingBalance <= 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: 'GRN is already fully paid'
            });
        }

        const paymentAmount = Math.min(amount, remainingBalance);

        const paymentId = await generateDocId('SVPAY', session);

        const payment = new SupplierPayment({
            paymentId,
            grnId,
            supplierId,
            referenceNumber: `VOUCHER-${Date.now()}`,
            paymentDate: new Date(),
            sourceType: 'VOUCHER',
            amount: remainingBalance,
            paidAmount: round4(paymentAmount),
            dueAmount: round4(remainingBalance - paymentAmount),
            purchaseValue: 0,
            voucherAmount: round4(paymentAmount),
            notes: `Paid using supplier voucher balance. Voucher balance before: ${round4(supplier.voucherBalance || 0)}`,
            createdBy: userId
        });

        await payment.save({session});

        supplier.voucherBalance = (supplier.voucherBalance || 0) - paymentAmount;
        supplier.voucherHistory.push({
            amount: paymentAmount,
            type: 'used',
            description: `Used for GRN ${grn.grnNumber}`,
            grnId: grnId,
            paymentId: payment._id,
            date: new Date()
        });

        await supplier.save({session});

        const newTotalPaid = round4(totalPaid + paymentAmount);
        const newDue = round4(Number(grn.totalAmount || 0) - newTotalPaid);
        const grnStatus = newDue <= 0 ? 'paid' : 'partially_paid';

        await Grn.findByIdAndUpdate(
            grnId,
            {$set: {status: grnStatus}},
            {session}
        );

        await session.commitTransaction();
        session.endSession();

        res.status(200).json({
            success: true,
            message: 'Voucher used for payment successfully',
            data: {
                paymentId: payment._id,
                grnId: grn._id,
                grnNumber: grn.grnNumber,
                paymentAmount: round4(paymentAmount),
                remainingVoucherBalance: round4(supplier.voucherBalance || 0),
                grnRemainingBalance: newDue,
                grnStatus: grnStatus
            }
        });
    } catch (err) {
        await session.abortTransaction();
        session.endSession();
        console.error('Use supplier voucher for payment error:', err);
        res.status(500).json({
            success: false,
            message: 'Error processing voucher payment',
            error: err.message
        });
    }
};

module.exports = {
    addVoucher,
    getSupplierVoucher,
    getAllSuppliersWithVoucher,
    useVoucherForPayment
};
