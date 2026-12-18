const Tools = require('../models/Tools')
const Assets = require('../models/Asset')
const Machines = require('../models/Machines')
const Instrument = require('../models/Instruments')

// Tools Controllers

const requestTool = async (req, res) => {
    try {
        const { type, name, qty, pendingQty, description, reason } = req.body

        const newTool = new Tools({
            toolType: type,
            name,
            qty: Number(qty),
            pendingQty: Number(pendingQty),
            spec: description,
            reason,
            image: req.file ? req.file.path : null,
            status: 'pending'
        })

        await newTool.save()

        res.status(201).json({
            success: true,
            message: 'Tool request submitted successfully',
            data: newTool
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to submit tool request',
            error: err.message
        })
    }
}

const getAllTools = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            status
        } = req.query

        const skip = (page - 1) * limit

        const matchQuery = {}

        if (status) {
            matchQuery.status = status
        }

        if (search) {
            matchQuery.$or = [
                { name: new RegExp(search, 'i') },
                { type: new RegExp(search, 'i') },
                { spec: new RegExp(search, 'i') }
            ]
        }

        const total = await Tools.countDocuments(matchQuery)

        const tools = await Tools.find(matchQuery)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(Number(limit))

        res.status(200).json({
            success: true,
            message: 'Tools retrieved successfully',
            data: {
                tools,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch tools',
            error: err.message
        })
    }
}

const updateTool = async (req, res) => {
    try {
        const { id } = req.params
        const { name, toolType, qty, minQty, maxQty, spec, reason, status, purchaseDate, warrantyDate, placed } = req.body

        const updateData = {}

        if (name !== undefined) updateData.name = name
        if (toolType !== undefined) updateData.toolType = toolType
        if (qty !== undefined) updateData.qty = Number(qty)
        if (minQty !== undefined) updateData.minQty = Number(minQty)
        if (maxQty !== undefined) updateData.maxQty = Number(maxQty)
        if (spec !== undefined) updateData.spec = spec
        if (reason !== undefined) updateData.reason = reason
        if (status !== undefined) updateData.status = status
        if (purchaseDate !== undefined) updateData.purchaseDate = purchaseDate
        if (warrantyDate !== undefined) updateData.warrantyDate = warrantyDate
        if (placed !== undefined) updateData.placed = placed
        if (req.file) updateData.image = req.file.path

        const tool = await Tools.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true, runValidators: true }
        )

        if (!tool) {
            return res.status(404).json({
                success: false,
                message: 'Tool not found'
            })
        }

        res.status(200).json({
            success: true,
            message: 'Tool updated successfully',
            data: tool
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to update tool',
            error: err.message
        })
    }
}

const deleteTools = async (req, res) => {
    const { id } = req.params;

    try {
        const deleteData = await Tools.findByIdAndDelete(id);

        // If no data found
        if (!deleteData) {
            return res.status(404).json({
                success: false,
                message: "Tool not found"
            });
        }

        // Success response
        return res.status(200).json({
            success: true,
            message: "Tool deleted successfully",
            data: deleteData
        });

    } catch (err) {
        console.error("Error deleting tool:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to delete tool"
        });
    }
};




// Assets Controllers

const requestAsset = async (req, res) => {
    try {
        const { type, name, qty, pendingQty, spec, reason } = req.body

        const newAsset = new Assets({
            toolType: type,
            name,
            qty: Number(qty),
            pendingQty: Number(pendingQty),
            spec,
            reason,
            image: req.file ? req.file.path : null,
            status: 'pending'
        })

        await newAsset.save()

        res.status(201).json({
            success: true,
            message: 'Asset request submitted successfully',
            data: newAsset
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to submit asset request',
            error: err.message
        })
    }
}

const getAllAssets = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            status
        } = req.query

        const skip = (page - 1) * limit

        const matchQuery = {}

        if (status) {
            matchQuery.status = status
        }

        if (search) {
            matchQuery.$or = [
                { name: new RegExp(search, 'i') },
                { toolType: new RegExp(search, 'i') },
                { spec: new RegExp(search, 'i') }
            ]
        }

        const total = await Assets.countDocuments(matchQuery)

        const assets = await Assets.find(matchQuery)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(Number(limit))

        res.status(200).json({
            success: true,
            message: 'Assets retrieved successfully',
            data: {
                assets,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch assets',
            error: err.message
        })
    }
}

const updateAsset = async (req, res) => {
    try {
        const { id } = req.params
        const { name, toolType, qty, minQty, maxQty, spec, reason, status, purchaseDate, warrantyDate, placed } = req.body

        const updateData = {}

        if (name !== undefined) updateData.name = name
        if (toolType !== undefined) updateData.toolType = toolType
        if (qty !== undefined) updateData.qty = Number(qty)
        if (minQty !== undefined) updateData.minQty = Number(minQty)
        if (maxQty !== undefined) updateData.maxQty = Number(maxQty)
        if (spec !== undefined) updateData.spec = spec
        if (reason !== undefined) updateData.reason = reason
        if (status !== undefined) updateData.status = status
        if (purchaseDate !== undefined) updateData.purchaseDate = purchaseDate
        if (warrantyDate !== undefined) updateData.warrantyDate = warrantyDate
        if (placed !== undefined) updateData.placed = placed
        if (req.file) updateData.image = req.file.path

        const asset = await Assets.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true, runValidators: true }
        )

        if (!asset) {
            return res.status(404).json({
                success: false,
                message: 'Asset not found'
            })
        }

        res.status(200).json({
            success: true,
            message: 'Asset updated successfully',
            data: asset
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to update asset',
            error: err.message
        })
    }
}


const deleteAsset = async (req, res) => {
    try {
        const { id } = req.params

        const asset = await Assets.findByIdAndDelete(id)

        if (!asset) {
            return res.status(404).json({
                success: false,
                message: 'Asset not found'
            })
        }

        res.status(200).json({
            success: true,
            message: 'Asset deleted successfully'
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to delete asset',
            error: err.message
        })
    }
}


// Machines Controller
const requestMachine = async (req, res) => {
    try {
        const { 
            type, 
            name, 
            qty, 
            pendingQty, 
            spec, 
            reason,

            machineNumber,
            installationDate,
            make,
            modelNumber,
            powerSource,
            capacity,
            leastCount,
            criticalParts,
            kw,
            hp
        } = req.body

        const newMachine = new Machines({
            toolType: type,
            name,
            qty: Number(qty),
            pendingQty: Number(pendingQty),
            spec,
            reason,
            image: req.file ? req.file.path : null,
            status: 'pending',

            ...(type === 'machines' && {
                machineNumber,
                installationDate: installationDate || new Date(),
                make,
                modelNumber,
                powerSource,
                capacity,
                leastCount,
                criticalParts,
                kw,
                hp
            })
        })

        await newMachine.save()

        res.status(201).json({
            success: true,
            message: 'Machine request submitted successfully',
            data: newMachine
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to submit machine request',
            error: err.message
        })
    }
}

/* =======================
   GET ALL MACHINES
======================= */
const getAllMachines = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            status
        } = req.query

        const skip = (page - 1) * limit

        const matchQuery = {}

        if (status) {
            matchQuery.status = status
        }

        if (search) {
            matchQuery.$or = [
                { name: new RegExp(search, 'i') },
                { toolType: new RegExp(search, 'i') },
                { spec: new RegExp(search, 'i') }
            ]
        }

        const total = await Machines.countDocuments(matchQuery)

        const machines = await Machines.find(matchQuery)
            .sort({ createdAt: -1 })
            .skip(Number(skip))
            .limit(Number(limit))

        res.status(200).json({
            success: true,
            message: 'Machines retrieved successfully',
            data: {
                machines,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch machines',
            error: err.message
        })
    }
}

/* =======================
   UPDATE MACHINE
======================= */
const updateMachine = async (req, res) => {
    try {
        const { id } = req.params
        const { 
            name, 
            toolType, 
            // qty, 
            pendingQty, 
            minQty, 
            maxQty, 
            spec, 
            reason, 
            status, 
            purchaseDate, 
            warrantyDate, 
            placed,

            machineNumber,
            installationDate,
            make,
            modelNumber,
            powerSource,
            capacity,
            leastCount,
            criticalParts,
            kw,
            hp
        } = req.body

        const updateData = {}

        if (name !== undefined) updateData.name = name
        if (toolType !== undefined) updateData.toolType = toolType
        // if (qty !== undefined) updateData.qty = Number(qty)
        if (pendingQty !== undefined) updateData.pendingQty = Number(pendingQty)
        if (minQty !== undefined) updateData.minQty = Number(minQty)
        if (maxQty !== undefined) updateData.maxQty = Number(maxQty)
        if (spec !== undefined) updateData.spec = spec
        if (reason !== undefined) updateData.reason = reason
        if (status !== undefined) updateData.status = status
        if (purchaseDate !== undefined) updateData.purchaseDate = purchaseDate
        if (warrantyDate !== undefined) updateData.warrantyDate = warrantyDate
        if (placed !== undefined) updateData.placed = placed
        if (req.file) updateData.image = req.file.path

        if (machineNumber !== undefined) updateData.machineNumber = machineNumber
        if (installationDate !== undefined) updateData.installationDate = installationDate
        if (make !== undefined) updateData.make = make
        if (modelNumber !== undefined) updateData.modelNumber = modelNumber
        if (powerSource !== undefined) updateData.powerSource = powerSource
        if (capacity !== undefined) updateData.capacity = capacity
        if (leastCount !== undefined) updateData.leastCount = leastCount
        if (criticalParts !== undefined) updateData.criticalParts = criticalParts
        if (kw !== undefined) updateData.kw = kw
        if (hp !== undefined) updateData.hp = hp

        const machine = await Machines.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true, runValidators: true }
        )

        if (!machine) {
            return res.status(404).json({
                success: false,
                message: 'Machine not found'
            })
        }

        res.status(200).json({
            success: true,
            message: 'Machine updated successfully',
            data: machine
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to update machine',
            error: err.message
        })
    }
}


/* =======================
   DELETE MACHINE
======================= */
const deleteMachine = async (req, res) => {
    try {
        const { id } = req.params

        const machine = await Machines.findByIdAndDelete(id)

        if (!machine) {
            return res.status(404).json({
                success: false,
                message: 'Machine not found'
            })
        }

        res.status(200).json({
            success: true,
            message: 'Machine deleted successfully'
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to delete machine',
            error: err.message
        })
    }
}


//Instrument Controller

const requestInstrument = async (req, res) => {
    try {
        const {
            type,
            name,
            qty,
            pendingQty,
            spec,
            reason,

            instrumentNumber,
            instrumentRange,
            make,
            slNoInstrument,
            leastCount,
            frequency,
            errorAcceptance,
            refStandard,
            calibratedDate,
            calibratedDueDate
        } = req.body

        const instrumentData = {
            toolType: type,
            name,
            qty: Number(qty),
            pendingQty: Number(pendingQty),
            spec,
            reason,
            image: req.file ? req.file.path : null,
            status: 'pending'
        };

        if (instrumentNumber) instrumentData.instrumentNumber = instrumentNumber;
        if (instrumentRange) instrumentData.instrumentRange = instrumentRange;
        if (make) instrumentData.make = make;
        if (slNoInstrument) instrumentData.slNoInstrument = slNoInstrument;
        if (leastCount) instrumentData.leastCount = leastCount;
        if (frequency) instrumentData.frequency = frequency;
        if (errorAcceptance) instrumentData.errorAcceptance = errorAcceptance;
        if (refStandard) instrumentData.refStandard = refStandard;
        if (calibratedDate) instrumentData.calibratedDate = new Date(calibratedDate);
        if (calibratedDueDate) instrumentData.calibratedDueDate = new Date(calibratedDueDate);

        const newInstrument = new Instrument(instrumentData);

        await newInstrument.save();

        res.status(201).json({
            success: true,
            message: 'Instrument request submitted successfully',
            data: newInstrument
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to submit instrument request',
            error: err.message
        })
    }
}

/* =======================
   GET ALL INSTRUMENTS
   GET /admin/get-all-instruments
======================= */
const getAllInstruments = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            status
        } = req.query

        const skip = (Number(page) - 1) * Number(limit)

        const matchQuery = {}

        if (status) {
            matchQuery.status = status
        }

        if (search) {
            matchQuery.$or = [
                { name: new RegExp(search, 'i') },
                { toolType: new RegExp(search, 'i') },
                { spec: new RegExp(search, 'i') }
            ]
        }

        const total = await Instrument.countDocuments(matchQuery)

        const instruments = await Instrument.find(matchQuery)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(Number(limit))

        res.status(200).json({
            success: true,
            message: 'Instrument retrieved successfully',
            data: {
                instruments,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / Number(limit))
                }
            }
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch instruments',
            error: err.message
        })
    }
}

/* =======================
   UPDATE INSTRUMENT
   PUT /admin/update-instrument/:id
======================= */
const updateInstrument = async (req, res) => {
    try {
        const { id } = req.params
        const {
            type,
            name,
            // qty,
            pendingQty,
            spec,
            reason,
            status,

            instrumentNumber,
            instrumentRange,
            make,
            slNoInstrument,
            leastCount,
            frequency,
            errorAcceptance,
            refStandard,
            calibratedDate,
            calibratedDueDate
        } = req.body

        const updateData = {}

        if (type !== undefined) updateData.type = type
        if (name !== undefined) updateData.name = name
        // if (qty !== undefined) updateData.qty = Number(qty)
        if (pendingQty !== undefined) updateData.pendingQty = Number(pendingQty)
        // if (minQty !== undefined) updateData.minQty = Number(minQty)
        // if (maxQty !== undefined) updateData.maxQty = Number(maxQty)
        if (spec !== undefined) updateData.spec = spec
        if (reason !== undefined) updateData.reason = reason
        if (status !== undefined) updateData.status = status
        if (req.file) updateData.image = req.file.path

        if (instrumentNumber !== undefined) updateData.instrumentNumber = instrumentNumber
        if (instrumentRange !== undefined) updateData.instrumentRange = instrumentRange
        if (make !== undefined) updateData.make = make
        if (slNoInstrument !== undefined) updateData.slNoInstrument = slNoInstrument
        if (leastCount !== undefined) updateData.leastCount = leastCount
        if (frequency !== undefined) updateData.frequency = frequency
        if (errorAcceptance !== undefined) updateData.errorAcceptance = errorAcceptance
        if (refStandard !== undefined) updateData.refStandard = refStandard

        // Calibration dates
        if (calibratedDate !== undefined) updateData.calibratedDate = calibratedDate ? new Date(calibratedDate) : null
        if (calibratedDueDate !== undefined) updateData.calibratedDueDate = calibratedDueDate ? new Date(calibratedDueDate) : null

        const instrument = await Instrument.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true, runValidators: true }
        )

        if (!instrument) {
            return res.status(404).json({
                success: false,
                message: 'Instrument not found'
            })
        }

        res.status(200).json({
            success: true,
            message: 'Instrument updated successfully',
            data: instrument
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to update instrument',
            error: err.message
        })
    }
}

/* =======================
   DELETE INSTRUMENT
   DELETE /admin/delete-instrument/:id
======================= */
const deleteInstrument = async (req, res) => {
    try {
        const { id } = req.params

        const instrument = await Instrument.findByIdAndDelete(id)

        if (!instrument) {
            return res.status(404).json({
                success: false,
                message: 'Instrument not found'
            })
        }

        res.status(200).json({
            success: true,
            message: 'Instrument deleted successfully'
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to delete instrument',
            error: err.message
        })
    }
}

// Accpet tools COnstollers


const modelMap = {
    tools: Tools,
    assets: Assets,
    machines: Machines,
    instrument: Instrument,
}

/* =======================
   GET ALL PENDING (merged)
   GET /admin/pending-requests
======================= */
const getAllPendingRequests = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
        } = req.query

        const skip = (Number(page) - 1) * Number(limit)

        const matchQuery = { status: 'pending' }

        if (search) {
            matchQuery.$or = [
                { name: new RegExp(search, 'i') },
                { spec: new RegExp(search, 'i') },
            ]
        }

        const [toolsData, assetsData, machinesData, instrumentsData] = await Promise.all([
            Tools.find(matchQuery).populate('createdBy', 'name email').sort({ createdAt: -1 }).lean(),
            Assets.find(matchQuery).populate('createdBy', 'name email').sort({ createdAt: -1 }).lean(),
            Machines.find(matchQuery).populate('createdBy', 'name email').sort({ createdAt: -1 }).lean(),
            Instrument.find(matchQuery).populate('createdBy', 'name email').sort({ createdAt: -1 }).lean(),
        ])

        const combined = [
            ...toolsData.map((r) => ({ ...r, source: 'tools' })),
            ...assetsData.map((r) => ({ ...r, source: 'assets' })),
            ...machinesData.map((r) => ({ ...r, source: 'machines' })),
            ...instrumentsData.map((r) => ({ ...r, source: 'instrument' }))
        ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

        const total = combined.length
        const paginated = combined.slice(skip, skip + Number(limit))

        res.status(200).json({
            success: true,
            message: 'Pending requests retrieved successfully',
            data: {
                requests: paginated,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / Number(limit)),
                },
            },
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch pending requests',
            error: err.message,
        })
    }
}

const acceptPendingRequest = async (req, res) => {
    try {
        const { id } = req.params;

        const {
            source,
            name,
            toolType,
            pendingQty, // qty coming from form (new stock added)
            minQty,
            maxQty,
            spec,
            reason,
            placed,
            purchaseDate,
            warrantyDate,
        } = req.body;

        const Model = modelMap[source];



        if (!Model) {
            return res.status(400).json({
                success: false,
                message: `Invalid source: ${source}`,
            });
        }

        //  STEP 1: Get existing data
        const existing = await Model.findById(id);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Request not found",
            });
        }

        const newQty = Number(pendingQty || 0);

        //  SAFETY CHECK
        if (newQty > existing.pendingQty) {
            return res.status(400).json({
                success: false,
                message: "Cannot add more than pending quantity",
            });
        }

        //  STEP 2: Calculate
        const updatedPendingQty = (existing.pendingQty || 0) - newQty;
        const updatedQty = (existing.qty || 0) + newQty;

        const updateData = {
            createdBy: req.user._id,
            pendingQty: updatedPendingQty,
            qty: updatedQty,
        };

        //  STEP 3: Status logic
        if (updatedPendingQty === 0) {
            updateData.status = "completed";
        } else {
            updateData.status = "pending"; // better than "pending"
        }

        //  Optional updates
        if (name) updateData.name = name;
        if (toolType) updateData.toolType = toolType;
        if (minQty) updateData.minQty = Number(minQty);
        if (maxQty) updateData.maxQty = Number(maxQty);
        if (spec) updateData.spec = spec;
        if (reason) updateData.reason = reason;
        if (placed) updateData.placed = placed;

        //  File handling
        if (req.files?.image?.[0]) updateData.image = req.files.image[0].path;
        if (req.files?.documentAttach?.[0]) {
            updateData.documentAttach = req.files.documentAttach[0].path;
        }

        //  STEP 4: Purchase History Entry
        const purchaseEntry = {
            purchaseDate: purchaseDate,
            warrantyDate: warrantyDate,
            placed: placed || "",
            purchaseQty: newQty,
        };

        //  STEP 5: Update DB
        const updated = await Model.findByIdAndUpdate(
            id,
            {
                $set: updateData,
                ...(newQty > 0 && {
                    $push: { purchaseHistory: purchaseEntry }
                })
            },
            { new: true, runValidators: true }
        );

        res.status(200).json({
            success: true,
            message: "Request accepted and updated successfully",
            data: updated,
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Failed to accept request",
            error: err.message,
        });
    }
};

// DELETE REQUEST
const deletePendingRequest = async (req, res) => {
    try {
        const { id } = req.params
        const { source } = req.query

        const Model = modelMap[source]

        if (!Model) {
            return res.status(400).json({
                success: false,
                message: `Invalid source: ${source}`,
            })
        }

        const deleted = await Model.findByIdAndDelete(id)

        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: 'Request not found',
            })
        }

        res.status(200).json({
            success: true,
            message: 'Request deleted successfully',
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to delete request',
            error: err.message,
        })
    }
}


const getAllCompletedRequests = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
        } = req.query

        const skip = (Number(page) - 1) * Number(limit)

        const matchQuery = { status: 'completed' }

        if (search) {
            matchQuery.$or = [
                { name: new RegExp(search, 'i') },
                { spec: new RegExp(search, 'i') },
            ]
        }

        const [toolsData, assetsData, machinesData, instrumentsData] = await Promise.all([
            Tools.find(matchQuery).populate('createdBy', 'name email').sort({ createdAt: -1 }).lean(),
            Assets.find(matchQuery).populate('createdBy', 'name email').sort({ createdAt: -1 }).lean(),
            Machines.find(matchQuery).populate('createdBy', 'name email').sort({ createdAt: -1 }).lean(),
            Instrument.find(matchQuery).populate('createdBy', 'name email').sort({ createdAt: -1 }).lean(),
        ])

        const combined = [
            ...toolsData.map((r) => ({ ...r, source: 'tools' })),
            ...assetsData.map((r) => ({ ...r, source: 'assets' })),
            ...machinesData.map((r) => ({ ...r, source: 'machines' })),
            ...instrumentsData.map((r) => ({ ...r, source: 'instrument' }))
        ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

        const total = combined.length
        const paginated = combined.slice(skip, skip + Number(limit))

        res.status(200).json({
            success: true,
            message: 'Pending requests retrieved successfully',
            data: {
                requests: paginated,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / Number(limit)),
                },
            },
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch pending requests',
            error: err.message,
        })
    }
}


// Issue Tool/Machine Controller

const modelMapForIssue = {
    tools: Tools,
    assets: Assets,
    instrument: Instrument,
    machines: Machines,
}

const issueToolMachine = async (req, res) => {
    try {
        const { _id, name, toolType, issueQty, issueDepartment } = req.body

        // Validate toolType
        const Model = modelMapForIssue[toolType]
        if (!Model) {
            return res.status(400).json({
                success: false,
                message: `Invalid toolType: "${toolType}". Must be one of: ${Object.keys(modelMap).join(', ')}`
            })
        }

        // Find the item
        const item = await Model.findById(_id)
        if (!item) {
            return res.status(404).json({
                success: false,
                message: `${toolType} not found`
            })
        }

        // Check sufficient quantity
        if (item.qty < issueQty) {
            return res.status(400).json({
                success: false,
                message: `Insufficient quantity. Available: ${item.qty}, Requested: ${issueQty}`
            })
        }

        // Deduct issued quantity
        const updated = await Model.findByIdAndUpdate(
            _id,
            {
                $inc: { qty: -issueQty },
                $push: {
                    issueHistory: {
                        issueDate: new Date(),
                        issueDepartment,
                        issueQty,
                    }
                }
            },
            { new: true, runValidators: true }
        )

        res.status(200).json({
            success: true,
            message: `${toolType} issued successfully`,
            data: {
                _id: updated._id,
                name: updated.name,
                toolType,
                remainingQty: updated.qty,
                issuedQty: issueQty,
                issueDepartment,
            }
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to issue tool/machine',
            error: err.message,
        })
    }
}


const reStcokToolMachine = async (req, res) => {
    try {
        const { _id, toolType, reStockQty, reason } = req.body;

        const Model = modelMapForIssue[toolType];

        if (!Model) {
            return res.status(400).json({
                success: false,
                message: `Invalid toolType: "${toolType}". Must be valid`,
            });
        }

        //  Get existing record
        const existing = await Model.findById(_id);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Tool/Machine not found",
            });
        }

        const qtyToAdd = Number(reStockQty || 0);

        //  Update pendingQty (ADD)
        const updatedPendingQty = (existing.pendingQty || 0) + qtyToAdd;

        //  Prepare update
        const updateData = {
            pendingQty: updatedPendingQty,
            status: "pending", // force to pending
        };

        // optional reason update
        if (reason) updateData.reason = reason;

        //  Update DB
        const updated = await Model.findByIdAndUpdate(
            _id,
            { $set: updateData },
            { new: true }
        );

        res.status(200).json({
            success: true,
            message: "Restocked successfully",
            data: updated,
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: 'Failed to restock tool/machine',
            error: err.message,
        });
    }
};

module.exports = {
    requestTool,
    getAllTools,
    updateTool,
    deleteTools,
    requestAsset,
    getAllAssets,
    updateAsset,
    deleteAsset,
    requestMachine,
    getAllMachines,
    updateMachine,
    deleteMachine,
    getAllPendingRequests,
    acceptPendingRequest,
    deletePendingRequest,
    requestInstrument,
    getAllInstruments,
    updateInstrument,
    deleteInstrument,
    getAllCompletedRequests,
    issueToolMachine,
    reStcokToolMachine
}