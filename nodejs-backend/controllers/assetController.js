const Asset = require("@models/Asset");
const ExcelJS = require('exceljs');

// Escape user input before embedding it in a RegExp
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Category is stored as the lowercase value picked in the asset form, but older
// rows can differ in casing — match the whole string, case-insensitively.
const categoryFilter = (category) => ({
    $regex: `^${escapeRegex(category)}$`,
    $options: 'i'
});

const getAllAssets = async (req, res) => {
    try {
        const {
            search = '',
            page = 1,
            limit = 10,
            startDate,
            endDate,
            category
        } = req.query;

        let filter = {};

        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { category: { $regex: search, $options: 'i' } },
                { supplierName: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } }
            ];
        }

        if (category) {
            filter.category = categoryFilter(category);
        }

        if (startDate || endDate) {
            filter.date = {};
            if (startDate) {
                filter.date.$gte = new Date(startDate);
            }
            if (endDate) {
                filter.date.$lte = new Date(endDate);
            }
        }

        const pageNum = parseInt(page, 10) || 1;
        const limitNum = parseInt(limit, 10) || 10;
        const skip = (pageNum - 1) * limitNum;

        const total = await Asset.countDocuments(filter);

        const assets = await Asset.find(filter)
            .populate('uom', 'unit_name')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum);

        res.status(200).json({
            success: true,
            data: assets,
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    } catch (error) {
        console.error("Error getting assets:", error);
        res.status(500).json({
            success: false,
            message: "Failed to get assets"
        });
    }
};

const getAssetById = async (req, res) => {
    try {
        const asset = await Asset.findById(req.params.id);

        if (!asset) {
            return res.status(404).json({ message: "Asset not found" });
        }

        res.status(200).json(asset);
    } catch (error) {
        console.error("Error getting asset:", error);
        res.status(500).json({ message: "Failed to get asset" });
    }
};

const createAsset = async (req, res) => {
    try {
        console.log(req.body)
        const asset = await Asset.create(req.body);

        res.status(201).json(asset);
    } catch (error) {
        console.error("Error creating asset:", error);

        res.status(500).json({ message: "Failed to create asset" });
    }
};

const updateAsset = async (req, res) => {
    try {
        const asset = await Asset.findByIdAndUpdate(
            req.params.id,
            req.body,
            {
                new: true,
                runValidators: true,
            }
        );

        if (!asset) {
            return res.status(404).json({ message: "Asset not found" });
        }

        res.status(200).json(asset);
    } catch (error) {
        console.error("Error updating asset:", error);

        res.status(500).json({ message: "Failed to update asset" });
    }
};

const deleteAsset = async (req, res) => {
    try {
        const asset = await Asset.findByIdAndDelete(req.params.id);

        if (!asset) {
            return res.status(404).json({ message: "Asset not found" });
        }

        res.status(200).json({
            message: "Asset deleted successfully",
        });
    } catch (error) {
        console.error("Error deleting asset:", error);
        res.status(500).json({ message: "Failed to delete asset" });
    }
};

const downloadAssetsReport = async (req, res) => {
    try {
        const { search = '', startDate, endDate, category } = req.query;

        let filter = {};

        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { category: { $regex: search, $options: 'i' } },
                { supplierName: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } }
            ];
        }

        if (category) {
            filter.category = categoryFilter(category);
        }

        if (startDate || endDate) {
            filter.date = {};
            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                filter.date.$gte = start;
            }
            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                filter.date.$lte = end;
            }
        }

        const assets = await Asset.find(filter)
            .populate('uom', 'unit_name')
            .sort({ createdAt: -1 });

        // Create Excel workbook
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Assets Report');

        // Define columns with headers and widths
        worksheet.columns = [
            { header: 'S.No', key: 'sNo', width: 8 },
            { header: 'Category', key: 'category', width: 15 },
            { header: 'Date', key: 'date', width: 15 },
            { header: 'Asset Name', key: 'assetName', width: 25 },
            { header: 'Supplier Name', key: 'supplierName', width: 25 },
            { header: 'Quantity', key: 'quantity', width: 12 },
            { header: 'UOM', key: 'uom', width: 10 },
            { header: 'Unit Price (₹)', key: 'unitPrice', width: 15 },
            { header: 'Purchase Value (₹)', key: 'purchaseValue', width: 18 },
            { header: 'GST Amount (₹)', key: 'gstAmount', width: 15 },
            { header: 'Total Value (₹)', key: 'totalValue', width: 18 },
            { header: 'Description', key: 'description', width: 35 }
        ];

        // Format date helper
        const formatDate = (date) => {
            if (!date) return '';
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
        };

        // Add data rows
        assets.forEach((asset, index) => {
            worksheet.addRow({
                sNo: index + 1,
                category: asset.category || '',
                date: formatDate(asset.date),
                assetName: asset.name || '',
                supplierName: asset.supplierName || 'N/A',
                quantity: asset.quantity || 0,
                uom: asset.uom.unit_name || '',
                unitPrice: asset.unitPrice || 0,
                purchaseValue: asset.purchaseValue || 0,
                gstAmount: asset.gstAmount || 0,
                totalValue: asset.total || 0,
                description: asset.description || 'N/A'
            });
        });

        // Style the header row
        const headerRow = worksheet.getRow(1);
        headerRow.font = {
            bold: true,
            color: { argb: 'FFFFFFFF' }
        };
        headerRow.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF4F46E5' } // Indigo color
        };
        headerRow.alignment = {
            vertical: 'middle',
            horizontal: 'center'
        };
        headerRow.height = 25;

        // Apply number formatting and alignment to all data rows
        worksheet.eachRow((row, rowNumber) => {
            if (rowNumber === 1) return; // Skip header row

            // Align numeric columns to the right
            const numericCols = [8, 9, 10, 11]; // Unit Price, Purchase Value, GST Amount, Total Value
            numericCols.forEach(colIndex => {
                const cell = row.getCell(colIndex);
                cell.alignment = {
                    horizontal: 'right',
                    vertical: 'middle'
                };
                cell.numFmt = '#,##0.00'; // Format as currency with 2 decimal places
            });

            // Align other columns
            row.eachCell((cell, colNumber) => {
                if (!numericCols.includes(colNumber)) {
                    cell.alignment = {
                        vertical: 'middle',
                        horizontal: colNumber === 1 ? 'center' : 'left'
                    };
                }
                // Enable text wrapping for description column
                if (colNumber === 12) {
                    cell.alignment = {
                        wrapText: true,
                        vertical: 'top',
                        horizontal: 'left'
                    };
                }
            });

            // Auto-adjust row height for wrapped text
            row.height = undefined;
        });

        // Auto-filter for better data viewing
        worksheet.autoFilter = {
            from: 'A1',
            to: `L${worksheet.rowCount}`
        };

        // Set response headers
        const dateStr = new Date().toISOString().split('T')[0];
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename=assets-report-${dateStr}.xlsx`
        );

        // Write to response
        await workbook.xlsx.write(res);
        res.end();

    } catch (error) {
        console.error("Error downloading assets report:", error);
        res.status(500).json({
            success: false,
            message: "Failed to download assets report",
            error: error.message
        });
    }
};

module.exports = {
    getAllAssets,
    getAssetById,
    createAsset,
    updateAsset,
    deleteAsset,
    downloadAssetsReport
};