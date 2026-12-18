const BOM = require('./../models/BOM');
const Quotation = require('./../models/Quotation')
const Counter = require('./../models/Counter')
const Product = require('../models/Product')
const User = require('../models/User')
const {BOM_STATUS, legacyBomFlags} = require('../utils/bomStatus');

const isAdminUser = async (userId) => {
    const user = await User.findById(userId).select('user_type');
    return user?.user_type === 1;
};

const getProductBomStatus = async (productId) => {
    const product = await Product.findById(productId).select('bomStatus');
    return product?.bomStatus || BOM_STATUS.NOT_CREATED;
};

const setProductBomStatus = (productId, status) =>
    Product.findByIdAndUpdate(productId, {$set: {bomStatus: status, ...legacyBomFlags(status)}});

const describeStatus = (status) =>
    status === BOM_STATUS.REVISION ? 'under revision' : status.replace('_', ' ');

exports.createBOM = async (req, res) => {
    try {
        const {
            final_good,
            raw_materials,
            updatedById,
            reason,
            document_no,
            revision_no,
            rohs_reach_compliance,
            document_date,
            adminEdit
        } = req.body;

        if (!final_good) {
            return res.status(400).json({
                success: false,
                message: "Final product (final_good) is required."
            });
        }

        if (!Array.isArray(raw_materials) || raw_materials.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one raw material is required."
            });
        }

        for (let i = 0; i < raw_materials.length; i++) {
            const rm = raw_materials[i];

            if (!rm.material_id || !rm.quantity) {
                return res.status(400).json({
                    success: false,
                    message: `Raw material at index ${i} is missing required fields`
                });
            }
        }

        const mappedMaterials = raw_materials.map(rm => ({
            material_id: rm.material_id,
            quantity: rm.quantity
        }));

        let bom = await BOM.findOne({final_good});

        // =============================
        // UPDATE EXISTING BOM
        // =============================
        if (bom) {

            // An approved revision is a controlled document: changing it has to go
            // through Re-Revision so the change gets its own revision entry.
            // Admins may still correct it from the BOM edit page (adminEdit) —
            // the review and approve forms post here too and never send it.
            const isApproved = await getProductBomStatus(final_good) === BOM_STATUS.APPROVED;
            if (isApproved && !(adminEdit && await isAdminUser(req.user))) {
                return res.status(409).json({
                    success: false,
                    message: "This BOM is approved. Use Re-Revision before editing it."
                });
            }

            bom.raw_materials = mappedMaterials;
            bom.updatedById = updatedById;
            bom.document_no = document_no;
            bom.document_date = document_date;

            // Only overwrite when the caller actually sent it — the review and
            // approve forms post to this endpoint too and would otherwise blank it.
            if (revision_no !== undefined) {
                bom.revision_no = revision_no;
            }

            if (rohs_reach_compliance !== undefined) {
                bom.rohs_reach_compliance = rohs_reach_compliance;
            }

            // Admin correction of an approved BOM: update the document in place.
            // updatedDates is the revision record, so it and the approval stay as they are.
            if (isApproved) {
                await bom.save();

                return res.status(200).json({
                    success: true,
                    message: "Approved BOM updated",
                    data: bom
                });
            }

            bom.isCreated = true;


            // Update current revision (last object)
            if (bom.updatedDates.length > 0) {
                const lastRevision =
                    bom.updatedDates[bom.updatedDates.length - 1];

                lastRevision.createdBy = updatedById;
                lastRevision.createdDate = new Date();
                lastRevision.rev_date = document_date;

                if (reason) {
                    lastRevision.reason_for_revision = reason;
                }

                // Edited content has to be reviewed again
                lastRevision.reviewedBy = null;
                lastRevision.reviewedDate = null;
            }

            bom.status = 0;
            bom.isReviewed = false;
            bom.isApproved = false;

            await bom.save();
            await setProductBomStatus(final_good, BOM_STATUS.CREATED);

            return res.status(200).json({
                success: true,
                message: "BOM updated and sent for review",
                data: bom
            });
        }

        // =============================
        // CREATE NEW BOM
        // =============================

        const counter = await Counter.findOneAndUpdate(
            {name: "bom_id"},
            {$inc: {seq: 1}},
            {new: true, upsert: true}
        );


        bom = new BOM({
            bom_id: counter.seq,

            final_good,

            raw_materials: mappedMaterials,

            status: 0,

            isApproved: false,
            isCreated: true,

            approve_no: 0,

            createdById: updatedById,

            updatedById: updatedById,

            document_no,

            revision_no,

            rohs_reach_compliance,

            document_date,

            updatedDates: [
                {
                    rev_no: 0,

                    reason_for_revision: reason || "Created",

                    createdBy: updatedById,
                    createdDate: new Date(),
                    rev_date: document_date,


                    reviewedBy: null,
                    reviewedDate: null,

                    approvedBy: null,
                    approvedDate: null
                }
            ]
        });



        await bom.save();
        await setProductBomStatus(final_good, BOM_STATUS.CREATED);

        return res.status(201).json({
            success: true,
            message: "BOM created and sent for review",
            data: bom
        });

    } catch (error) {

        console.error("Create BOM Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

exports.getBOM = async (req, res) => {
    try {
        const {final_good} = req.params;

        const bom = await BOM.findOne({final_good})
            .populate({
                path: 'raw_materials.material_id',
                select: 'name selling_price unit color code supplier_part_number description',
                populate: {
                    path: 'unit',
                    select: 'unit_name short_name'
                }
            })
            .populate({
                path: 'final_good',
                select: 'code description name customer',
                populate: {
                    path: 'customer',
                    select: 'name phone code email'
                }
            })
            .populate('updatedDates.createdBy', 'firstName lastName')
            .populate('updatedDates.reviewedBy', 'firstName lastName')
            .populate('updatedDates.approvedBy', 'firstName lastName')
            .populate('createdById', 'firstName lastName')
            .populate('updatedById', 'firstName lastName')
            .populate('approvedBy', 'firstName lastName');

        if (!bom) {
            return res.json({
                raw_materials: [],
                updatedDates: []
            });
        }

        const bomObj = bom.toObject();

        const transformedRawMaterials = bomObj.raw_materials.map(rm => {
            const material = rm.material_id;

            return {
                _id: rm._id,
                quantity: rm.quantity,

                material_id: {
                    _id: material._id,
                    name: material.name,
                    selling_price: material.selling_price,
                    color: material.color,
                    code: material.code,
                    supplier_part_number: material.supplier_part_number,
                    description: material.description,
                    unit: material.unit
                        ? material.unit.short_name
                        : ""
                }
            };
        });

        const transformedBom = {
            ...bomObj,

            customer_data: bomObj.final_good?.customer || null,

            raw_materials: transformedRawMaterials,

            updatedDates: bomObj.updatedDates,

            createdById: bomObj.createdById,
            updatedById: bomObj.updatedById,
            approvedBy: bomObj.approvedBy
        };

        return res.status(200).json(transformedBom);

    } catch (error) {
        console.error("BOM ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Server error",
            details: error.message
        });
    }
};

// approve Bom

exports.approveBOM = async (req, res) => {
    try {
        const {
            final_good,
            updatedById,
            rohs_reach_compliance,
            // reason,
            // raw_materials,
            // document_no,
            // document_date
        } = req.body;

        const bom = await BOM.findOne({final_good});

        if (!bom) {
            return res.status(404).json({
                success: false,
                message: "BOM not found"
            });
        }

        const currentStatus = await getProductBomStatus(final_good);
        if (currentStatus !== BOM_STATUS.REVIEWED) {
            return res.status(409).json({
                success: false,
                message: `Only reviewed BOMs can be approved. This BOM is ${describeStatus(currentStatus)}.`
            });
        }

        // Update BOM
        // bom.raw_materials = raw_materials.map(mat => ({
        //     material_id: mat.material_id,
        //     quantity: mat.quantity
        // }));

        // bom.document_no = document_no;
        // bom.document_date = document_date;

        // The approve form can change this, so keep it. Only overwrite when the
        // caller sent it — the approve print page posts without it.
        if (rohs_reach_compliance !== undefined) {
            bom.rohs_reach_compliance = rohs_reach_compliance;
        }

        // Workflow
        bom.status = 2;          // Approved
        bom.isApproved = true;

        bom.approvedBy = updatedById;
        bom.approvedDate = new Date();
        // bom.approveReason = reason;


        // Increment approved revision number
        bom.approve_no += 1;

        // Update current revision (last object)
        if (bom.updatedDates.length > 0) {
            const lastRevision = bom.updatedDates[bom.updatedDates.length - 1];

            lastRevision.approvedBy = updatedById;
            lastRevision.approvedDate = new Date();

            // if (reason) {
            //     lastRevision.reason_for_revision = reason;
            // }
        }

        await bom.save();
        await setProductBomStatus(final_good, BOM_STATUS.APPROVED);

        return res.status(200).json({
            success: true,
            message: "BOM approved successfully",
            data: bom
        });

    } catch (error) {
        console.error("Approve BOM Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

// Review Bom
exports.reviewBOM = async (req, res) => {
    try {
        const {
            final_good,
            updatedById,
            rohs_reach_compliance,
            // reason,
            // raw_materials,
            // document_no,
            // document_date
        } = req.body;

        const bom = await BOM.findOne({final_good});

        if (!bom) {
            return res.status(404).json({
                success: false,
                message: "BOM not found"
            });
        }

        const currentStatus = await getProductBomStatus(final_good);
        if (currentStatus !== BOM_STATUS.CREATED) {
            return res.status(409).json({
                success: false,
                message: `Only created BOMs can be reviewed. This BOM is ${describeStatus(currentStatus)}.`
            });
        }

        // console.log("UPDATED ID",updatedById)
        // Update BOM data
        // bom.raw_materials = raw_materials.map(mat => ({
        //     material_id: mat.material_id,
        //     quantity: mat.quantity
        // }));

        // The review form can change this, so keep it. Only overwrite when the
        // caller sent it — the review print page posts without it.
        if (rohs_reach_compliance !== undefined) {
            bom.rohs_reach_compliance = rohs_reach_compliance;
        }

        bom.updatedById = updatedById;
        // bom.document_no = document_no;
        // bom.document_date = document_date;

        // Workflow
        bom.status = 1; // Review
        bom.isApproved = false;
        bom.isReviewed = true;

        // Update latest revision
        if (bom.updatedDates.length > 0) {
            const lastRevision = bom.updatedDates[bom.updatedDates.length - 1];
            lastRevision.reviewedBy = updatedById;
            lastRevision.reviewedDate = new Date();
        }

        await bom.save();
        await setProductBomStatus(final_good, BOM_STATUS.REVIEWED);

        return res.status(200).json({
            success: true,
            message: "BOM reviewed successfully",
            data: bom
        });

    } catch (error) {
        console.error("Review BOM Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: error.message
        });
    }
};

// Re Revisoon 

exports.reReviewBom = async (req, res) => {
    try {
        const {
            revisionReason,
            selectedProduct,
            updatedById
        } = req.body;

        const bom = await BOM.findOne({
            final_good: selectedProduct._id
        });

        if (!bom) {
            return res.status(404).json({
                success: false,
                message: "BOM not found"
            });
        }

        const currentStatus = await getProductBomStatus(selectedProduct._id);
        if (![BOM_STATUS.REVIEWED, BOM_STATUS.APPROVED].includes(currentStatus)) {
            return res.status(409).json({
                success: false,
                message: `Only reviewed or approved BOMs can be sent for re-revision. This BOM is ${describeStatus(currentStatus)}.`
            });
        }

        // Create next revision entry
        bom.updatedDates.push({
            rev_no: bom.approve_no + 1,
            reason_for_revision: revisionReason,

            createdBy: null,
            createdDate: null,

            reviewedBy: null,
            reviewedDate: null,

            approvedBy: null,
            approvedDate: null
        });

        // Reset workflow
        bom.status = 0; // Draft
        bom.isApproved = false;

        bom.approvedBy = null;
        bom.approvedDate = null;
        bom.approveReason = "";

        bom.updatedById = null;

        bom.isCreated = false;
        bom.isReviewed = false;

        await bom.save();
        await setProductBomStatus(selectedProduct._id, BOM_STATUS.REVISION);

        return res.status(200).json({
            success: true,
            message: "BOM moved for re-revision successfully.",
            data: bom
        });

    } catch (err) {
        console.error("Re Revision Error:", err);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            details: err.message
        });
    }
};