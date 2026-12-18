const Spare = require('../models/Spare');
const Unit = require('../models/Unit');
const getFilePath = (file) => file ? `/uploads/spares/${file.filename}` : null;
const SpareRequest = require('../models/SpareRequest')
const Counter = require('../models/Counter')
const ExcelJS = require('exceljs');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Shared filter for spare list + Excel download (search + category)
const buildSpareFilter = ({search = "", category = ""}) => {
    const filter = {};
    const searchTerm = String(search).trim();
    const categoryTerm = String(category).trim();

    if (searchTerm) {
        const regex = {$regex: escapeRegex(searchTerm), $options: "i"};
        filter.$or = [
            {spareName: regex},
            {spareCode: regex},
        ];
    }

    if (categoryTerm) {
        filter.category = categoryTerm;
    }

    return filter;
};

// Older spares have no createdAt; the ObjectId carries the creation time
const getSpareCreatedAt = (spare) =>
    spare.createdAt || (spare._id?.getTimestamp ? spare._id.getTimestamp() : null);

// Create a new spare
const createSpare = async (req, res) => {
    try {
        const {
            spareName,
            spareCode,
            price,
            color,
            category,
            unit,
            description,
            minimumQty,
            leadTime
        } = req.body;

        console.log("RE",req.body)

        const spareImage = req.file
            ? req.file.filename
            : null;

        const productImage = getFilePath(req.file);
        const spare = await Spare.create({
            spareName,
            spareCode,
            category,
            price,
            color,
            unit,
            description,
            minimumQty: minimumQty || 0,
            leadTime: leadTime || 0,
            spareImage: productImage
        });

        res.status(201).json(spare);

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
};

// Get all spares
const getAllSpares = async (req, res) => {
    try {
        const {
            search = "",
            category = "",
            page = 1,
            limit = 10,
        } = req.query;

        const currentPage = Math.max(
            Number(page) || 1,
            1
        );

        const pageLimit = Math.max(
            Number(limit) || 10,
            1
        );

        const skip =
            (currentPage - 1) * pageLimit;

        // -----------------------------
        // SEARCH + CATEGORY FILTER
        // -----------------------------

        const filter = buildSpareFilter({search, category});

        // -----------------------------
        // GET TOTAL COUNT
        // -----------------------------

        const total = await Spare.countDocuments(
            filter
        );

        // -----------------------------
        // GET PAGINATED DATA
        // -----------------------------

        const spares = await Spare.find(filter)
            .populate("unit")
            .skip(skip)
            .limit(pageLimit)
            .sort({_id: -1});

        const totalPages = Math.max(
            Math.ceil(total / pageLimit),
            1
        );

        res.status(200).json({
            data: spares,
            total,
            page: currentPage,
            limit: pageLimit,
            totalPages,
        });

    } catch (error) {
        console.error(
            "Error fetching spares:",
            error
        );

        res.status(500).json({
            message: error.message,
        });
    }
};

// Get Spare By ID
const getSpareById = async (req, res) => {
    try {
        const {id} = req.params;
        const spare = await Spare.findById(id);
        if (!spare) {
            return res.status(404).json({
                message: "Spare not found"
            });
        }
        res.status(200).json(spare);
    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

// Update Spare 
const updateSpare = async (req, res) => {
    try {
        const {id} = req.params;
        const {
            spareName,
            spareCode,
            price,
            color,
            unit,
            category,
            description,
            minimumQty,
            leadTime
        } = req.body;

        const spare = await Spare.findById(id);
        if (!spare) {
            return res.status(404).json({
                message: "Spare not found"
            });
        }

        // Update fields
        spare.spareName = spareName || spare.spareName;
        spare.spareCode = spareCode || spare.spareCode;
        spare.price = price || spare.price;
        spare.color = color || spare.color;
        spare.unit = unit || spare.unit;
        spare.category = category || spare.category;
        spare.description = description || spare.description;
        spare.minimumQty = minimumQty !== undefined && minimumQty !== '' ? minimumQty : spare.minimumQty;
        spare.leadTime = leadTime !== undefined && leadTime !== '' ? leadTime : spare.leadTime;
        if (req.file) {
            spare.spareImage = getFilePath(req.file);
        }
        await spare.save();
        res.status(200).json(spare);
    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

//delete Spare
const deleteSpare = async (req, res) => {
    try {
        const {id} = req.params;
        const spare = await Spare.findByIdAndDelete(id);
        if (!spare) {
            return res.status(404).json({
                message: "Spare not found"
            });
        }
        res.status(200).json({
            message: "Spare deleted successfully"
        });
    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

// Download Spare List as Excel (all rows matching the current filters, no pagination)
const downloadSpares = async (req, res) => {
    try {
        const {search = "", category = ""} = req.query;
        const filter = buildSpareFilter({search, category});

        const spares = await Spare.find(filter)
            .sort({_id: -1})
            .lean();

        const formatDate = (date) => {
            if (!date) return '';
            const d = new Date(date);
            return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
        };

        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Spare List');

        const columns = [
            {header: 'S.No', key: 'sNo', width: 8},
            {header: 'Spare Name', key: 'spareName', width: 30},
            {header: 'Spare Code', key: 'spareCode', width: 18},
            {header: 'Category', key: 'category', width: 18},
            {header: 'Price (₹)', key: 'price', width: 15},
            {header: 'Color', key: 'color', width: 15},
            {header: 'Created Date', key: 'createdAt', width: 15},
        ];
        const lastCol = String.fromCharCode(64 + columns.length);

        // Report title + applied filters
        worksheet.mergeCells(`A1:${lastCol}1`);
        const titleCell = worksheet.getCell('A1');
        titleCell.value = 'Spare List Report';
        titleCell.font = {bold: true, size: 14};
        titleCell.alignment = {horizontal: 'center', vertical: 'middle'};
        worksheet.getRow(1).height = 24;

        const filterParts = [
            `Category: ${String(category).trim() || 'All'}`,
            String(search).trim() ? `Search: ${String(search).trim()}` : null,
            `Total Records: ${spares.length}`,
            `Generated On: ${formatDate(new Date())}`,
        ].filter(Boolean);

        worksheet.mergeCells(`A2:${lastCol}2`);
        const filterCell = worksheet.getCell('A2');
        filterCell.value = filterParts.join('   |   ');
        filterCell.font = {italic: true, color: {argb: 'FF555555'}};
        filterCell.alignment = {horizontal: 'center', vertical: 'middle'};

        // Column header row (row 4)
        const HEADER_ROW = 4;
        columns.forEach((col, i) => {
            worksheet.getColumn(i + 1).key = col.key;
            worksheet.getColumn(i + 1).width = col.width;
        });
        const headerRow = worksheet.getRow(HEADER_ROW);
        headerRow.values = columns.map((col) => col.header);
        headerRow.font = {bold: true, color: {argb: 'FFFFFFFF'}};
        headerRow.alignment = {vertical: 'middle', horizontal: 'center'};
        headerRow.height = 22;
        headerRow.eachCell((cell) => {
            cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF4F46E5'}};
        });

        // Data rows
        spares.forEach((spare, index) => {
            const row = worksheet.addRow({
                sNo: index + 1,
                spareName: spare.spareName || '',
                spareCode: spare.spareCode || '',
                category: spare.category || '',
                price: Number(spare.price) || 0,
                color: spare.color || '',
                createdAt: formatDate(getSpareCreatedAt(spare)),
            });

            row.eachCell({includeEmpty: true}, (cell, colNumber) => {
                cell.alignment = {
                    vertical: 'middle',
                    horizontal: colNumber === 1 || colNumber === 7 ? 'center' : 'left',
                };
            });
            const priceCell = row.getCell(5);
            priceCell.numFmt = '#,##0.00';
            priceCell.alignment = {vertical: 'middle', horizontal: 'right'};
        });

        worksheet.autoFilter = {
            from: {row: HEADER_ROW, column: 1},
            to: {row: Math.max(worksheet.rowCount, HEADER_ROW), column: columns.length},
        };
        worksheet.views = [{state: 'frozen', ySplit: HEADER_ROW}];

        const categorySlug = String(category).trim()
            ? `-${String(category).trim().replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`
            : '';
        const dateStr = new Date().toISOString().split('T')[0];

        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename=spare-list${categorySlug}-${dateStr}.xlsx`
        );

        await workbook.xlsx.write(res);
        res.end();

    } catch (error) {
        console.error("Error downloading spare list:", error);
        res.status(500).json({
            message: "Failed to download spare list",
            error: error.message,
        });
    }
};



/// Request Controler functions 
const getAllSpareRequest = async (req, res) => {
    try {
        const {
            search = "",
            page = 1,
            limit = 10,
        } = req.query;

        const currentPage = Math.max(
            Number(page) || 1,
            1
        );

        const pageLimit = Math.max(
            Number(limit) || 10,
            1
        );

        const skip =
            (currentPage - 1) * pageLimit;

        const filter = {};

        if (search.trim()) {
            filter.$or = [
                {
                    req_number: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
                {
                    department: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
                {
                    reason: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
            ];
        }

        const total = await SpareRequest.countDocuments(
            filter
        );

        const spareRequests = await SpareRequest.find(filter)
            .populate("spares.spare")
            .populate("requestedById", "firstName lastName")
            .skip(skip)
            .limit(pageLimit)
            .sort({_id: -1});

        const totalPages = Math.max(
            Math.ceil(total / pageLimit),
            1
        );

        res.status(200).json({
            data: spareRequests,
            total,
            page: currentPage,
            limit: pageLimit,
            totalPages,
        });

    } catch (error) {
        console.error(
            "Error fetching spare requests:",
            error
        );

        res.status(500).json({
            message: error.message,
        });
    }
};

//Get request By Id
const getRequestById = async (req, res) => {
    try {
        const {id} = req.params;

        const spareRequest = await SpareRequest.findById(id)
            .populate({
                path: "spares.spare",
                populate: {path: "unit"},
            })
            .populate("requestedById", "firstName lastName");

        if (!spareRequest) {
            return res.status(404).json({
                message: "Spare request not found",
            });
        }

        res.status(200).json({
            data: spareRequest,
        });

    } catch (error) {
        console.error(
            "Error fetching spare request:",
            error
        );

        res.status(500).json({
            message: error.message,
        });
    }
};

// Create a request 
const createSpareRequest = async (req, res) => {
    try {
        const {
            request_date,
            department,
            reason,
            spares,
            requestedById,
        } = req.body;

        if (!request_date || !department || !reason) {
            return res.status(400).json({
                message: "request_date, department and reason are required",
            });
        }

        if (!Array.isArray(spares) || spares.length === 0) {
            return res.status(400).json({
                message: "At least one spare is required",
            });
        }

        const formattedSpares = spares
            .filter(item => item.spare_id)
            .map(item => ({
                spare: item.spare_id,
                quantity: Math.max(Number(item.quantity) || 1, 1),
                issuedQty: 0,
            }));

        if (formattedSpares.length === 0) {
            return res.status(400).json({
                message: "At least one valid spare is required",
            });
        }

        const counter = await Counter.findOneAndUpdate(
            {name: "SREQ"},
            {$inc: {seq: 1}},
            {new: true, upsert: true}
        );

        const req_number = `SREQ${String(counter.seq).padStart(3, '0')}`;

        const spareRequest = await SpareRequest.create({
            req_number,
            request_date,
            department,
            reason,
            spares: formattedSpares,
            requestedById: requestedById || req.user?.id,
        });

        res.status(201).json({
            data: spareRequest,
            message: "Spare request created successfully",
        });

    } catch (error) {
        console.error(
            "Error creating spare request:",
            error
        );

        res.status(500).json({
            message: error.message,
        });
    }
};


//Update Request
const updateSpareRequest = async (req, res) => {
    try {
        const {id} = req.params;

        const {
            request_date,
            department,
            reason,
            spares,
            status,
            requestedById,
        } = req.body;

        const spareRequest = await SpareRequest.findById(id);

        if (!spareRequest) {
            return res.status(404).json({
                message: "Spare request not found",
            });
        }

        if (request_date) spareRequest.request_date = request_date;
        if (department) spareRequest.department = department;
        if (reason) spareRequest.reason = reason;
        if (status) spareRequest.status = status;
        if (requestedById) spareRequest.requestedById = requestedById;

        if (Array.isArray(spares)) {
            const formattedSpares = spares
                .filter(item => item.spare_id)
                .map(item => ({
                    spare: item.spare_id,
                    quantity: Math.max(Number(item.quantity) || 1, 1),
                }));

            if (formattedSpares.length === 0) {
                return res.status(400).json({
                    message: "At least one valid spare is required",
                });
            }

            spareRequest.spares = formattedSpares;
        }

        await spareRequest.save();

        res.status(200).json({
            data: spareRequest,
            message: "Spare request updated successfully",
        });

    } catch (error) {
        console.error(
            "Error updating spare request:",
            error
        );

        res.status(500).json({
            message: error.message,
        });
    }
};

// delete 
const deleteSpareRequest = async (req, res) => {
    try {
        const {id} = req.params;

        const spareRequest = await SpareRequest.findByIdAndDelete(id);

        if (!spareRequest) {
            return res.status(404).json({
                message: "Spare request not found",
            });
        }

        res.status(200).json({
            message: "Spare request deleted successfully",
        });

    } catch (error) {
        console.error(
            "Error deleting spare request:",
            error
        );

        res.status(500).json({
            message: error.message,
        });
    }
};

// Spare request Pending 
const getPendingRequest = async (req, res) => {
    try {
        const {
            search = "",
            page = 1,
            limit = 10,
        } = req.query;

        const currentPage = Math.max(
            Number(page) || 1,
            1
        );

        const pageLimit = Math.max(
            Number(limit) || 10,
            1
        );

        const skip =
            (currentPage - 1) * pageLimit;

        const filter = {status: "PENDING"};

        if (search.trim()) {
            filter.$or = [
                {
                    req_number: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
                {
                    department: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
                {
                    reason: {
                        $regex: search.trim(),
                        $options: "i",
                    },
                },
            ];
        }

        const total = await SpareRequest.countDocuments(
            filter
        );

        const spareRequests = await SpareRequest.find(filter)
            .populate("spares.spare")
            .populate("requestedById", "firstName lastName")
            .skip(skip)
            .limit(pageLimit)
            .sort({_id: -1});

        const totalPages = Math.max(
            Math.ceil(total / pageLimit),
            1
        );

        res.status(200).json({
            data: spareRequests,
            total,
            page: currentPage,
            limit: pageLimit,
            totalPages,
        });

    } catch (error) {
        console.error(
            "Error fetching spare requests:",
            error
        );

        res.status(500).json({
            message: error.message,
        });
    }
};

const acceptSpareRequest = async (req, res) => {
    try {
        const {id} = req.params;
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Request ID is required",
            });
        }

        const request = await SpareRequest.findById(id);

        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Spare request not found",
            });
        }

        // Make sure only pending requests can be approved
        if (request.status !== "PENDING") {
            return res.status(400).json({
                success: false,
                message: `Request is already ${request.status}`,
            });
        }

        // Change status to APPROVED
        request.status = "APPROVED";

        await request.save();

        return res.status(200).json({
            success: true,
            message: "Spare request approved successfully",
            data: request,
        });

    } catch (err) {
        console.error("Error accepting spare request:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to approve spare request",
            error: err.message,
        });
    }
};

module.exports = {
    createSpare,
    getAllSpares,
    getSpareById,
    updateSpare,
    deleteSpare,
    downloadSpares,
    getAllSpareRequest,
    getRequestById,
    createSpareRequest,
    updateSpareRequest,
    deleteSpareRequest,
    getPendingRequest,
    acceptSpareRequest
};