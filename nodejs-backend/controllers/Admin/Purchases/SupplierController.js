const mongoose = require('mongoose');
const User = require('@models/User');
const fs = require('fs');
const path = require('path');
const Supplier = require('@models/Supplier');
const Purchase = require('@models/Purchase');
const ExcelJS = require('exceljs');
const getImageUrl = require('@utils/getImageUrl');

//create
const createSupplier = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {
            supplier_name,
            supplier_email,
            supplier_phone,
            supplier_address,
            supplier_gst,
            fc_id,
            balance = 0,
            balance_type,
            userId,
            currencyId,
            category,
            commodity,
            contact_person,

        } = req.body;

        const profileImage = req.file ? req.file.path : undefined;

        // Create supplier
        const supplier = new Supplier({
            userId,
            supplier_name,
            supplier_email,
            supplier_phone,
            supplier_address,
            supplier_gst,
            fc_id,
            category,
            commodity,
            contact_person,
            balance: Number(balance),
            balance_type: balance == 0 ? null : (balance_type || 'credit'),
            profileImage,
            currencyId,
        });

        await supplier.save({ session });

        // Commit the transaction
        await session.commitTransaction();
        session.endSession();

        res.status(201).json({
            success: true,
            message: 'Supplier created successfully',
            data: {
                id: supplier._id,
                supplier_name: supplier.supplier_name,
                supplier_email: supplier.supplier_email,
                supplier_phone: supplier.supplier_phone,
                supplier_address: supplier.supplier_address,
                supplier_gst: supplier.supplier_gst,
                fc_id: supplier.fc_id,
                balance: supplier.balance,
                balance_type: supplier.balance_type,
                profileImage: supplier.profileImage
                    ? `${req.protocol}://${req.get('host')}/${supplier.profileImage.replace(/\\/g, '/')}`
                    : null
            }
        });

    } catch (err) {
        // Only abort if session is still active and transaction hasn't been committed
        if (session && !session.hasEnded) {
            try {
                await session.abortTransaction();
            } catch (abortErr) {
                console.error('Error aborting transaction:', abortErr);
            }
            session.endSession();
        }

        // Clean up uploaded file if there was an error
        if (req.file && req.file.path) {
            try {
                fs.unlinkSync(req.file.path);
            } catch (fileErr) {
                console.error('Error cleaning up profile image:', fileErr);
            }
        }

        console.error('Supplier creation error:', err);
        res.status(500).json({
            success: false,
            message: 'Error creating supplier',
            error: err.message
        });
    }
};

//list
const listSuppliers = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            startDate,
            endDate,
        } = req.query;

        const query = {
            isDeleted: false
        };

        // Add date range filter
        if (startDate || endDate) {
            query.createdAt = {};

            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                query.createdAt.$gte = start;
            }

            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                query.createdAt.$lte = end;
            }
        }

        // Build search query
        if (search) {
            query.$or = [
                { supplier_name: { $regex: search, $options: 'i' } },
                { supplier_email: { $regex: search, $options: 'i' } },
                { supplier_phone: { $regex: search, $options: 'i' } },
                { supplier_address: { $regex: search, $options: 'i' } },
                { supplier_gst: { $regex: search, $options: 'i' } },
                { fc_id: { $regex: search, $options: 'i' } }
            ];
        }

        // Get total count for pagination
        const total = await Supplier.countDocuments(query);

        // Get paginated results
        const suppliers = await Supplier.find(query)
            .populate('currencyId', 'symbol name code')
            .sort({ createdAt: -1 }) // Sort by newest first
            .skip((page - 1) * limit)
            .limit(Number(limit));

        // Transform the data to match your desired format
        const formattedSuppliers = suppliers.map(supplier => ({
            id: supplier._id,
            supplier_name: supplier.supplier_name,
            supplier_email: supplier.supplier_email,
            supplier_phone: supplier.supplier_phone,
            supplier_address: supplier.supplier_address,
            supplier_gst: supplier.supplier_gst,
            fc_id: supplier.fc_id,
            category: supplier.category,
            commodity: supplier.commodity,
            contact_person: supplier.contact_person,
            balance: supplier.balance,
            balance_type: supplier.balance_type,
            profileImage: getImageUrl(supplier.profileImage),
            currency: supplier.currencyId
                ? {
                    id: supplier.currencyId._id,
                    name: supplier.currencyId.name,
                    symbol: supplier.currencyId.symbol,
                    code: supplier.currencyId.code
                }
                : null,
            createdAt: supplier.createdAt,
            updatedAt: supplier.updatedAt
        }));

        res.status(200).json({
            success: true,
            message: 'Suppliers fetched successfully',
            data: {
                suppliers: formattedSuppliers,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });
    } catch (err) {
        console.error('Error fetching suppliers:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching suppliers',
            error: err.message
        });
    }
};

// Update supplier
const updateSupplier = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { id } = req.params;
        let updates = req.body;

        // Get existing supplier inside transaction
        const existingSupplier = await Supplier.findById(id).session(session);

        if (!existingSupplier) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "Supplier not found"
            });
        }

        // Handle profile image removal
        if (updates.profile_image_removed === "true") {
            try {
                if (existingSupplier.profileImage) {
                    const fullPath = path.join(process.cwd(), existingSupplier.profileImage);
                    if (fs.existsSync(fullPath)) {
                        fs.unlinkSync(fullPath);
                    }
                }
                updates.profileImage = null;
            } catch (err) {
                console.error('Error removing profile image:', err);
            }
            delete updates.profile_image_removed;
        }

        // Handle new profile image upload
        if (req.file) {
            // Delete old profile image if it exists
            if (existingSupplier.profileImage) {
                try {
                    const fullPath = path.join(process.cwd(), existingSupplier.profileImage);
                    if (fs.existsSync(fullPath)) {
                        fs.unlinkSync(fullPath);
                    }
                } catch (err) {
                    console.error('Error deleting old profile image:', err);
                }
            }
            updates.profileImage = req.file.path;
        }

        // Remove fields that shouldn't be updated
        const restrictedFields = ['_id', 'userId', 'createdAt', 'updatedAt'];
        restrictedFields.forEach(field => {
            if (updates[field]) {
                delete updates[field];
            }
        });

        // Handle balance validation
        if (updates.balance !== undefined) {
            updates.balance = Number(updates.balance);

            // If balance is 0, set balance_type to null, otherwise validate balance_type
            if (updates.balance === 0) {
                updates.balance_type = null;
            } else if (updates.balance_type) {
                // Validate balance_type if provided
                if (!['credit', 'debit'].includes(updates.balance_type)) {
                    await session.abortTransaction();
                    session.endSession();

                    // Clean up uploaded file if there was an error
                    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
                        fs.unlinkSync(req.file.path);
                    }

                    return res.status(400).json({
                        success: false,
                        message: "Invalid balance_type. Must be 'credit' or 'debit'"
                    });
                }
            }
        }

        // Update the supplier
        const updatedSupplier = await Supplier.findByIdAndUpdate(
            id,
            updates,
            { new: true, runValidators: true, session }
        );

        if (!updatedSupplier) {
            // Clean up uploaded file if update failed
            if (req.file && req.file.path && fs.existsSync(req.file.path)) {
                fs.unlinkSync(req.file.path);
            }

            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "Supplier not found or update failed"
            });
        }

        // Commit transaction
        await session.commitTransaction();
        session.endSession();

        // Return success response
        res.status(200).json({
            success: true,
            message: 'Supplier updated successfully',
            data: {
                id: updatedSupplier._id,
                supplier_name: updatedSupplier.supplier_name,
                supplier_email: updatedSupplier.supplier_email,
                supplier_phone: updatedSupplier.supplier_phone,
                supplier_address: updatedSupplier.supplier_address,
                supplier_gst: updatedSupplier.supplier_gst,
                fc_id: updatedSupplier.fc_id,
                balance: updatedSupplier.balance,
                balance_type: updatedSupplier.balance_type,
                profileImage: updatedSupplier.profileImage
                    ? `${req.protocol}://${req.get('host')}/${updatedSupplier.profileImage.replace(/\\/g, '/')}`
                    : null,
                currencyId: updatedSupplier.currencyId,
                category: updatedSupplier.category,
                commodity: updatedSupplier.commodity,
                contact_person: updatedSupplier.contact_person,
            }
        });

    } catch (err) {
        // Abort transaction if still active
        if (session && !session.hasEnded) {
            try {
                await session.abortTransaction();
            } catch (abortErr) {
                console.error('Error aborting transaction:', abortErr);
            }
            session.endSession();
        }

        // Clean up uploaded file if there was an error
        if (req.file && req.file.path && fs.existsSync(req.file.path)) {
            try {
                fs.unlinkSync(req.file.path);
            } catch (fileErr) {
                console.error('Error cleaning up uploaded file:', fileErr);
            }
        }

        console.error('Supplier update error:', err);
        res.status(500).json({
            success: false,
            message: 'Error updating supplier',
            error: err.message
        });
    }
};

const deleteSupplier = async (req, res) => {
    try {
        const { id } = req.params;

        const deleteSupplier = await Supplier.findOneAndUpdate(
            {
                _id: id,
                isDeleted: false
            },
            {
                isDeleted: true,
                deletedAt: new Date()
            },
            { new: true }
        );

        if (!deleteSupplier) {
            return res.status(404).json({
                message: "Supplier not found"
            });
        }

        // TODO: Add any additional cleanup (e.g., delete profile image file)

        res.status(200).json({
            message: 'Supplier deleted successfully',
            data: deleteSupplier
        });
    } catch (err) {
        res.status(500).json({
            message: 'Error deleting supplier',
            error: err.message
        });
    }
}

const downloadSupplierPurchasesReport = async (req, res) => {
    try {
        const {
            vendorId,
            // status,
        } = req.query;

        if (!vendorId || !mongoose.Types.ObjectId.isValid(vendorId)) {
            return res.status(400).json({
                message: 'Valid vendor ID is required'
            });
        }

        // Build query
        const query = {
            // vendorId: vendorId,
            billTo: vendorId,
            isDeleted: false
        };

        // Add status filter
        // if (status && ['new', 'pending', 'completed', 'cancelled', 'partially_paid', 'paid'].includes(status)) {
        //     query.status = status;
        // }

        // Get supplier info first
        const supplier = await Supplier.findById(vendorId).select('supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id');

        if (!supplier) {
            return res.status(404).json({
                message: 'Supplier not found'
            });
        }

        // Get all purchases for this supplier
        const purchases = await Purchase.find(query)
            .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst profileImage')
            // .populate('vendorId', 'supplier_name supplier_email supplier_phone supplier_gst')
            .populate('userId', 'firstName lastName email')
            .populate('billFrom', 'firstName lastName email profileImage phone')
            .populate({
                path: 'bank',
                model: 'BankDetail',
                select: 'bankName accountNumber accountHoldername IFSCCode'
            })
            .populate('currencyId', 'name symbol')
            .populate('createdById', 'firstName lastName')
            .populate('updatedById', 'firstName lastName')
            .sort({ purchaseDate: -1 });

        // Create Excel workbook
        const workbook = new ExcelJS.Workbook();

        // Add summary sheet
        const summarySheet = workbook.addWorksheet('Summary');

        // Add supplier information
        summarySheet.addRow(['Supplier Report']);
        summarySheet.addRow([]);
        summarySheet.addRow(['Supplier Name:', supplier.supplier_name]);
        summarySheet.addRow(['Email:', supplier.supplier_email || 'N/A']);
        summarySheet.addRow(['Phone:', supplier.supplier_phone || 'N/A']);
        summarySheet.addRow(['Address:', supplier.supplier_address || 'N/A']);
        summarySheet.addRow(['GST:', supplier.supplier_gst || 'N/A']);
        summarySheet.addRow(['FC ID:', supplier.fc_id || 'N/A']);
        summarySheet.addRow([]);
        // summarySheet.addRow(['Report Period:', `${startDate || 'All'} to ${endDate || 'All'}`]);
        summarySheet.addRow(['Total Purchases:', purchases.length]);

        // Calculate totals
        const totalAmount = purchases.reduce((sum, p) => sum + (p.totalAmount || 0), 0);
        // const totalPaid = purchases.reduce((sum, p) => sum + (p.paidAmount || 0), 0);
        // const totalDue = purchases.reduce((sum, p) => sum + ((p.totalAmount || 0) - (p.paidAmount || 0)), 0);

        summarySheet.addRow(['Total Amount:', `₹${totalAmount.toFixed(2)}`]);
        // summarySheet.addRow(['Total Paid:', `₹${totalPaid.toFixed(2)}`]);
        // summarySheet.addRow(['Total Due:', `₹${totalDue.toFixed(2)}`]);

        // Style summary sheet
        summarySheet.getColumn(1).width = 20;
        summarySheet.getColumn(2).width = 30;
        summarySheet.getRow(1).font = { bold: true, size: 14 };

        // Main purchases sheet
        const worksheet = workbook.addWorksheet('Purchases');

        // Add headers
        worksheet.columns = [
            { header: 'Purchase ID', key: 'purchaseId', width: 20 },
            { header: 'Purchase Date', key: 'purchaseDate', width: 15 },
            { header: 'Status', key: 'status', width: 15 },
            { header: 'Total Amount', key: 'totalAmount', width: 15 },
            { header: 'Purchase Value', key: 'purchaseValue', width: 15 },
            { header: 'Items Count', key: 'itemsCount', width: 10 },
            { header: 'Item Names', key: 'itemNames', width: 30 },
            { header: 'Item Quantities', key: 'itemQuantities', width: 20 },
            // { header: 'Item Prices', key: 'itemPrices', width: 20 },
            // { header: 'Created By', key: 'createdBy', width: 20 },
        ];

        // Format date function
        const formatDate = (date) => {
            if (!date) return '';
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
        };

        // Add data
        purchases.forEach(purchase => {

            // Extract item information
            const itemNames = purchase.items?.map(item => item.name || 'Unknown') || [];
            const itemQuantities = purchase.items?.map(item => `${item.qty || 0} ${item.unit || ''}`) || [];
            // const itemPrices = purchase.items?.map(item => `₹${item.price || 0}`) || [];

            worksheet.addRow({
                purchaseId: purchase.purchaseId,
                purchaseDate: formatDate(purchase.purchaseDate),
                status: purchase.status ? purchase.status.charAt(0).toUpperCase() + purchase.status.slice(1) : '',
                totalAmount: `${purchase.currencyId?.symbol || '₹'}${purchase.totalAmount || 0}`,
                purchaseValue: `₹${purchase.purchaseValue || ''}`,
                itemsCount: purchase.items?.length || 0,
                itemNames: itemNames.join('\n'),
                itemQuantities: itemQuantities.join('\n'),
                // itemPrices: itemPrices.join('\n'),
                // createdBy: purchase.createdById ?
                //     `${purchase.createdById.firstName || ''} ${purchase.createdById.lastName || ''}`.trim() : '',
            });
        });

        // Style the header row
        worksheet.getRow(1).font = { bold: true };
        worksheet.getRow(1).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFE0E0E0' }
        };

        // Apply text wrapping to all cells
        for (let i = 2; i <= worksheet.rowCount; i++) {
            const row = worksheet.getRow(i);

            // Apply wrapping to specific columns
            for (let j = 9; j <= 11; j++) { // Columns for item details
                const cell = row.getCell(j);
                cell.alignment = {
                    wrapText: true,
                    vertical: 'top'
                };
            }

            // Apply to other columns
            row.eachCell({ includeEmpty: true }, (cell) => {
                if (!cell.alignment) {
                    cell.alignment = { vertical: 'top' };
                }
            });

            // Auto-adjust row height
            row.height = undefined;
        }

        // Style header row
        worksheet.getRow(1).eachCell(cell => {
            cell.alignment = {
                vertical: 'middle',
                horizontal: 'center',
                wrapText: true
            };
            cell.font = { bold: true };
        });

        // Auto-filter
        worksheet.autoFilter = {
            from: 'A1',
            to: `N${worksheet.rowCount}`
        };

        // Set response headers for Excel download
        // const filename = `supplier-purchases-${supplier.supplier_name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}-${formatDate(new Date())}.xlsx`;

        const fullName = `${supplier.firstName} ${supplier.lastName || ''}`.trim();
        const filename = `supplier-purchases-${fullName
            .replace(/[^a-z0-9]/gi, '_')
            .toLowerCase()}-${formatDate(new Date())}.xlsx`;

        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${filename}"`
        );

        // Write to response
        await workbook.xlsx.write(res);
        res.end();

    } catch (err) {
        console.error('Download supplier purchases report error:', err);
        res.status(500).json({
            message: 'Error generating supplier report',
            error: err.message
        });
    }
};

module.exports = {
    createSupplier,
    listSuppliers,
    updateSupplier,
    deleteSupplier,
    downloadSupplierPurchasesReport
};