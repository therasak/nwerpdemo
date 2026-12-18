const WorkFlow = require('../models/WorkFlow')

// Helper function to get file path
const getFilePath = (file) => file ? `/uploads/products/${file.filename}` : null;

exports.createWorkflow = async (req, res) => {
    try {

        let { final_good, product_code, process_steps, updatedById } = req.body;

        // If process_steps is a string (from FormData), parse it
        if (typeof process_steps === 'string') {
            try {
                process_steps = JSON.parse(process_steps);
            } catch (parseError) {
                console.error('Error parsing process_steps:', parseError);
                return res.status(400).json({
                    success: false,
                    message: 'Invalid process_steps format. Must be valid JSON array.'
                });
            }
        }

        // Validation
        if (!final_good) {
            return res.status(400).json({
                success: false,
                message: 'Product ID (final_good) is required'
            });
        }

        if (!product_code) {
            return res.status(400).json({
                success: false,
                message: 'Product code is required'
            });
        }

        if (!Array.isArray(process_steps)) {
            return res.status(400).json({
                success: false,
                message: 'process_steps must be an array'
            });
        }

        // Process uploaded files and update process_steps
        if (req.files && req.files.length > 0) {

            // Create a copy of process_steps to avoid modifying the original
            const updatedSteps = [...process_steps];

            req.files.forEach(file => {

                // Extract index from fieldname like operation_img_0
                const match = file.fieldname.match(/operation_img_(\d+)/);

                if (match) {
                    const index = parseInt(match[1]);
                    if (index >= 0 && index < updatedSteps.length) {
                        // Save file path using the helper function
                        const filePath = getFilePath(file);
                        if (filePath) {
                            updatedSteps[index].operation_img = filePath;

                        }
                    } else {
                        // console.log(`Invalid index ${index} for file ${file.fieldname}`);
                    }
                }
            });

            process_steps = updatedSteps;
        }

        const workflow = await WorkFlow.findOneAndUpdate(
            { final_good },
            {
                $set: {
                    product_code,
                    process_steps,
                    updatedById: updatedById
                },
                $setOnInsert: {
                    createdById: updatedById   // only when creating
                }
            },
            {
                new: true,     // return updated doc
                upsert: true,  // create if not exists
                runValidators: true
            }
        );

        return res.status(200).json({
            success: true,
            message: 'Workflow saved successfully',
            data: workflow
        });

    } catch (error) {
        console.error('Error saving workflow:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error',
            error: error.message
        });
    }
};

exports.getWorkflow = async (req, res) => {
    try {
        const { id } = req.params; // product id (final_good)

        if (!id) {
            return res.status(400).json({
                success: false,
                message: 'Product ID is required'
            });
        }

        const workflow = await WorkFlow.findOne({ final_good: id })
            .populate('final_good', 'name code category brand')
            .populate('updatedById', 'firstName lastName')
            .lean();

        // if (!workflow) {
        //     return res.status(404).json({
        //         success: false,
        //         message: 'Workflow not found for this product'
        //     });
        // }

        return res.status(200).json({
            success: true,
            data: workflow
        });

    } catch (error) {
        console.error('Error fetching workflow:', error);

        if (error.name === 'CastError') {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID'
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Server error',
            error: error.message
        });
    }
};
