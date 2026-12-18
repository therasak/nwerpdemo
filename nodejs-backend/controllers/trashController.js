const Trash = require('../models/Trash');
const mongoose = require('mongoose');

const getAllTrash = async (req, res) => {
    try {
        let { page = 1, limit = 10 } = req.query;

        // Convert safely
        page = Math.max(1, parseInt(page));
        limit = Math.max(1, parseInt(limit));

        const skip = (page - 1) * limit;

        // Total count
        const total = await Trash.countDocuments();

        // Fetch paginated data
        const trashResponse = await Trash.find()
            .populate('mrin', 'mrinNumber')
            .populate('invoice', 'invoiceNumber')
            .populate('productId', 'code name')
            .populate('delivery_challan', 'challanNumber')
            .sort({ createdAt: -1 }) // latest first (optional)
            .skip(skip)
            .limit(limit);


        const totalPages = Math.ceil(total / limit);

        return res.status(200).json({
            success: true,
            data: {
                trash: trashResponse,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages,
                    hasNextPage: page < totalPages,
                    hasPrevPage: page > 1
                }
            }
        });

    } catch (err) {
        console.error("Error fetching trash:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch trash data",
            error: err.message,
        });
    }
};

const deleteTrash = async (req, res) => {
    try {
        const { id } = req.params;

        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid or missing trash ID" });
        }

        const trash = await Trash.findById(id);
        if (!trash) {
            return res.status(404).json({ message: "Trash record not found" });
        }

        await Trash.findByIdAndDelete(id);

        return res.status(200).json({ message: "Trash record deleted successfully" });

    } catch (err) {
        console.error("Delete trash error:", err);
        return res.status(500).json({ message: "Error deleting trash record", error: err.message });
    }
};

module.exports = {
    getAllTrash,
    deleteTrash,
}