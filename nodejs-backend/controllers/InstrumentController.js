const Instrument = require("../models/Instruments");
const fs = require("fs");
const path = require("path");
const Spare = require("../models/Spare")

const createInstrument = async (req, res) => {
    try {
        const {instrumentName, availableQty} = req.body;

        let imageUrl = "";

        if (req.file) {
            imageUrl = `${req.protocol}://${req.get("host")}/uploads/products/${req.file.filename}`;
        }

        const checkDuplicate = await Instrument.findOne({instrumentName: instrumentName})
        if (checkDuplicate) {
            res.status(400).json({
                success: true,
                message: "Instrument already exist",
                // data: instrument,
            });
        }

        const instrument = await Instrument.create({
            instrumentName,
            availableQty,
            instrumentImage: imageUrl,
            userId: req.user,
        });

        res.status(201).json({
            success: true,
            message: "Instrument created successfully",
            data: instrument,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

const getInstruments = async (req, res) => {
    try {
        const search = req.query.search || "";
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;

        const skip = (page - 1) * limit;

        //  Search condition
        const query = {
            instrumentName: {$regex: search, $options: "i"},
        };

        //  Fetch instruments
        const instruments = await Instrument.find(query)
            .sort({createdAt: -1})
            .skip(skip)
            .limit(limit);

        //  Total count
        const total = await Instrument.countDocuments(query);

        res.status(200).json({
            success: true,
            data: {
                instruments,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                },
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

const updateInstrument = async (req, res) => {
    try {
        const {id} = req.params;
        const {instrumentName, availableQty} = req.body;

        const updateData = {
            instrumentName,
            availableQty,
        };

        // ONLY update image if new file exists
        if (req.file) {
            updateData.instrumentImage = `${req.protocol}://${req.get("host")}/uploads/products/${req.file.filename}`;
        }

        const updatedInstrument = await Instrument.findByIdAndUpdate(
            id,
            updateData,
            {new: true, runValidators: true}
        );

        if (!updatedInstrument) {
            return res.status(404).json({
                success: false,
                message: "Instrument not found",
            });
        }

        res.status(200).json({
            success: true,
            message: "Instrument updated successfully",
            data: updatedInstrument,
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: "Failed to update instrument",
        });
    }
};

const deleteInstrument = async (req, res) => {
    try {
        const {id} = req.params;

        // Find instrument first
        const instrument = await Instrument.findById(id);

        if (!instrument) {
            return res.status(404).json({
                success: false,
                message: "Instrument not found",
            });
        }

        // Delete image file if exists
        if (instrument.instrumentImage) {
            const imagePath = instrument.instrumentImage
                .replace(`${req.protocol}://${req.get("host")}`, "")
                .replace(/\//g, path.sep);

            const fullPath = path.join(process.cwd(), imagePath);

            if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
            }
        }

        //  Delete document
        await Instrument.findByIdAndDelete(id);

        res.status(200).json({
            success: true,
            message: "Instrument deleted successfully",
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: "Failed to delete instrument",
        });
    }
};

const getRecentInstrumentsWithSearch = async (req, res) => {
    try {
        const {search = '', limit = 50} = req.query;
        const numLimit = parseInt(limit);

        // Build query
        const query = {category:"Instruments"};

        // Add filters
        if (search) {
            query.$or = [
                {spareName: {$regex: search, $options: 'i'}},
                {spareCode: {$regex: search, $options: 'i'}},
            ];
        }

        // Get all matching customers without pagination
        const instruments = await Spare.find(query, {spareName: 1, spareCode: 1, _id: 1})
            .sort({createdAt: -1})
            .limit(numLimit);

        const formattedInstruments = instruments.map(m => ({
            instrumentId: m._id,
            instrumentName: m.spareName
        }));

        res.status(200).json({
            success: true,
            message: 'Instruments fetched successfully',
            data: formattedInstruments
        });
    } catch (err) {
        console.error('Error fetching Instruments:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching Instruments',
            error: err.message
        });
    }
};

module.exports = {
    createInstrument,
    getInstruments,
    updateInstrument,
    deleteInstrument,
    getRecentInstrumentsWithSearch
};
