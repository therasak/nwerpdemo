const mongoose = require('mongoose')
const Product = require('../models/Product');
const Unit = require('../models/Unit');
const Brand = require('../models/Brand');
const getFilePath = (file) => file ? `/uploads/products/${file.filename}` : null;
const TaxGroup = require('../models/TaxGroup');
const Category = require('../models/Category');
const Inventory = require('../models/Inventory');
const Supplier = require('../models/Supplier');
const {BOM_STATUSES} = require('../utils/bomStatus');

exports.createProduct = async (req, res) => {
    try {

        const data = {...req.body};

        const checkCategory = await Category.findById(data.category)

        // Only parse dimensional and visual inspection data if category is Raw Material
        if (checkCategory.category_name === 'Raw Material') {
            if (typeof data.visual_inspection_paramters === 'string') {
                data.visual_inspection_paramters = JSON.parse(data.visual_inspection_paramters);
            }

            if (typeof data.dimentional_data === 'string') {
                data.dimentional_data = JSON.parse(data.dimentional_data);
            }
        } else {
            // Remove these fields if category is not Raw Material
            delete data.visual_inspection_paramters;
            delete data.dimentional_data;
        }

        Object.keys(data).forEach(key => {
            if (data[key] === '') {
                delete data[key];
            }
        });

        if (checkCategory.category_name == 'Final Goods') {
            delete data['supplier']
        } else {
            delete data['customer']
        }

        const productImageArray = req.files?.product_image ?? [];
        const product_image = productImageArray.length
            ? getFilePath(productImageArray[0])
            : null;

        const galleryImagesArray = req.files?.gallery_images ?? [];
        const gallery_images = galleryImagesArray.map(file => getFilePath(file));

        if (typeof data.supplier === 'string') {
            data.supplier = data.supplier
                .replace(/[\[\]'"]/g, '')   // remove [, ], ', "
                .split(',')                 // split by comma
                .map(id => id.trim())
                .filter(id => mongoose.Types.ObjectId.isValid(id));
        }

        let product = new Product({
            ...data,
            product_image,
            gallery_images
        });

        await product.save();

        if (product.enable_inventory && product.stock > 0) {
            const inventory = new Inventory({
                productId: product._id,
                quantity: product.stock,
                userId: req.user || null,
                inventory_history: [{
                    unitId: product.unit,
                    quantity: product.stock,
                    type: 'stock_in',
                    adjustment: product.stock,
                    notes: 'Initial stock entry',
                    createdBy: req.user?._id || null
                }]
            });
            await inventory.save();
        }

        // Populate references
        product = await Product.findById(product._id)
            .populate('category', 'category_name')
            .populate('customer', 'name')
            .populate('brand', 'brand_name')
            .populate('unit', 'unit_name short_name')
            .populate({
                path: 'tax',
                populate: {path: 'tax_rate_ids', model: 'TaxRate'}
            })
            .lean();

        const totalTaxRate = product.tax?.tax_rate_ids?.reduce((sum, t) => sum + (t.tax_rate || 0), 0) || 0;
        const selling_with_tax = product.selling_price + (product.selling_price * totalTaxRate / 100);
        const purchase_with_tax = product.purchase_price + (product.purchase_price * totalTaxRate / 100);

        const responseData = {
            id: product._id,
            item_type: product.item_type,
            name: product.name,
            code: product.code,
            category: product.category ? {
                id: product.category._id,
                name: product.category.category_name
            } : null,
            brand: product.brand ? {
                id: product.brand._id,
                name: product.brand.brand_name
            } : null,
            customer: product.customer ? {
                id: product.customer._id,
                name: product.customer.name
            } : null,
            unit: product.unit ? {
                id: product.unit._id,
                name: product.unit.short_name
            } : null,
            prices: {
                selling: product.selling_price,
                purchase: product.purchase_price,
                selling_with_tax,
                purchase_with_tax
            },
            discount: {
                type: product.discount_type,
                value: product.discount_value
            },
            tax: {
                group_id: product.tax?._id,
                group_name: product.tax?.tax_name,
                total_rate: totalTaxRate,
                components: product.tax?.tax_rate_ids?.map(t => ({
                    rate_id: t._id,
                    name: t.tax_name,
                    rate: t.tax_rate,
                    status: t.status
                })) || []
            },
            barcode: product.barcode,
            stock: {
                enable_inventory: product.enable_inventory,
                quantity: product.stock,
                alert_quantity: product.alert_quantity
            },
            description: product.description,
            images: {
                main: product_image,
                gallery: gallery_images
            },

            hsn_number: product.hsn_number,
            minimumQty: product.minimumQty,
            maximumQty: product.maximumQty,

            status: product.status,
            createdAt: product.createdAt,
            updatedAt: product.updatedAt
        };

        res.status(201).json({
            message: 'Product created successfully',
            data: responseData
        });

    } catch (error) {
        console.log("ERROR MESH", error.message);
        res.status(500).json({message: 'Server error', error: error.message});
    }
};

exports.getAllProducts = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            category = '',  // Add category parameter
            category_id = '',  // Optional: accept category ID too
            bomStatus = ''  // Optional: comma-separated BOM workflow statuses
        } = req.query;

        // Build the base query
        const query = {};

        const bomStatuses = String(bomStatus).split(',').filter(status => BOM_STATUSES.includes(status));
        if (bomStatuses.length) {
            query.bomStatus = {$in: bomStatuses};
        }

        // console.log(category_id)

        // Add category filter if provided
        if (category && category.trim() !== '') {
            // Find category by name
            const categoryObj = await Category.findOne({
                category_name: {$regex: new RegExp(category.trim(), 'i')}
            }).select('_id');

            if (categoryObj) {
                query.category = categoryObj._id;
            }
        }

        // OR use category_id if provided
        if (category_id && category_id.trim() !== '') {
            query.category = category_id.trim();
        }

        if (search && search.trim() !== '') {
            const searchRegex = new RegExp(search.trim(), 'i');

            // Search in product fields
            const productSearch = {
                $or: [
                    {name: searchRegex},
                    {code: searchRegex},
                    {description: searchRegex},
                    {barcode: searchRegex}
                ]
            };

            // Search in populated brand and category names
            const [matchingBrands, matchingCategories] = await Promise.all([
                Brand.find({brand_name: searchRegex}).select('_id'),
                Category.find({category_name: searchRegex}).select('_id')
            ]);

            const brandIds = matchingBrands.map(b => b._id);
            const categoryIds = matchingCategories.map(c => c._id);

            // Combine all search conditions
            const searchConditions = [
                productSearch,
                brandIds.length ? {brand: {$in: brandIds}} : null,
                categoryIds.length ? {category: {$in: categoryIds}} : null
            ].filter(condition => condition !== null);

            // If we already have a category filter, combine with AND
            if (query.category) {
                // We want products that match the category AND (search conditions)
                query.$and = [
                    query.category && {category: query.category},
                    {$or: searchConditions}
                ].filter(condition => condition !== null);

                // Remove the direct category filter since we moved it to $and
                delete query.category;
            } else {
                query.$or = searchConditions;
            }
        }

        // Get total count for pagination
        const total = await Product.countDocuments(query);

        // Get paginated results with populated fields
        const products = await Product.find(query)
            .populate({
                path: 'category',
                select: 'category_name'
            })
            .populate({
                path: 'brand',
                select: 'brand_name'
            })
            .populate({
                path: 'tax',
                select: 'name total_tax_rate'
            })
            .populate({
                path: 'unit',
                select: 'name'
            })
            .populate('customer', 'name code email phone')
            .sort({createdAt: -1})
            .skip((page - 1) * limit)
            .limit(Number(limit));

        res.status(200).json({
            success: true,
            message: 'Products fetched successfully',
            data: {
                products,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit)
                }
            }
        });
    } catch (error) {
        console.error('Error fetching products:', error);
        res.status(500).json({
            success: false,
            message: 'Server error',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

exports.getProductById = async (req, res) => {
    try {
        // console.log("Product ID:", req.params.id);
        const product = await Product.findById(req.params.id)
            .populate('category brand unit discount_type tax supplier')
            .populate('customer', 'name code')

        // console.log("P data", product)

        if (!product) {
            return res.status(404).json({message: 'Product not found'});
        }

        res.status(200).json(product);
    } catch (error) {
        res.status(500).json({message: 'Server error', error: error.message});
    }
};


exports.updateProduct = async (req, res) => {
    try {

        const productId = req.params.id;
        const existingProduct = await Product.findById(productId);

        if (!existingProduct) {
            return res.status(404).json({message: 'Product not found'});
        }

        let newProductImagePath = existingProduct.product_image;

        const productImageArray = req.files && req.files.product_image ? req.files.product_image : [];
        if (productImageArray.length > 0) {
            newProductImagePath = getFilePath(productImageArray[0]);
        }

        let newGalleryImages = existingProduct.gallery_images || [];

        const uploadedGalleryImages = req.files && req.files.gallery_images ? req.files.gallery_images : [];

        if (uploadedGalleryImages.length > 0) {
            const newUploadedPaths = uploadedGalleryImages.map(file => getFilePath(file));
            newGalleryImages = [...newGalleryImages, ...newUploadedPaths];
        }

        const imagesToRemove = req.body.images_to_remove || [];
        if (imagesToRemove.length > 0) {
            newGalleryImages = newGalleryImages.filter(imgPath => !imagesToRemove.includes(imgPath));
        }

        // Parse embedded array fields
        if (typeof req.body.dimentional_data === "string") {
            req.body.dimentional_data = JSON.parse(req.body.dimentional_data);
        }

        if (typeof req.body.visual_inspection_paramters === "string") {
            req.body.visual_inspection_paramters = JSON.parse(req.body.visual_inspection_paramters);
        }

        Object.keys(req.body).forEach(key => {
            if (req.body[key] === '') {
                delete req.body[key];
            }
        });

        if (typeof req.body.supplier === 'string') {
            req.body.supplier = req.body.supplier
                .split(',')
                .map(id => id.trim())
                .filter(id => id); // removes empty value from last comma
        }

        const checkCategory = await Category.findById(req.body.category)

        const unsetFields = {};

        if (checkCategory.category_name === 'Final Goods') {
            unsetFields.supplier = 1;
            delete req.body.supplier;   // IMPORTANT
        } else {
            unsetFields.customer = 1;
            delete req.body.customer;   // IMPORTANT
        }

        const updateData = {
            ...req.body,
            product_image: newProductImagePath,
            gallery_images: newGalleryImages
        };

        const updateQuery = {
            $set: updateData
        };

        if (Object.keys(unsetFields).length > 0) {
            updateQuery.$unset = unsetFields;
        }

        const updatedProduct = await Product.findByIdAndUpdate(
            productId,
            updateQuery,
            {new: true, runValidators: true}
        );

        res.status(200).json({
            message: 'Product updated successfully',
            data: updatedProduct
        });
    } catch (error) {
        console.error("Error updating product:", error);
        res.status(500).json({message: 'Server error', error: error.message});
    }
};

exports.deleteProduct = async (req, res) => {
    try {
        const deleted = await Product.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({message: 'Product not found'});
        }

        res.status(200).json({
            message: 'Product deleted successfully'
        });
    } catch (error) {
        res.status(500).json({message: 'Server error', error: error.message});
    }
};

exports.getAllProductCategories = async (req, res) => {
    try {
        const {search = '', status} = req.query;

        const query = {};

        // Add search filter with correct field name
        if (search) {
            query.category_name = {$regex: search, $options: 'i'};
        }

        if (status !== undefined) {
            query.status = status === 'true';
        } else {
            query.status = true;
        }

        const categories = await Category.find(query)
            .sort({createdAt: -1})
            .limit(search ? 0 : 10);

        const baseUrl = `${req.protocol}://${req.get('host')}/`;

        const formattedCategories = categories.map(cat => ({
            id: cat._id,
            categoryName: cat.category_name,
            categoryImage: cat.category_image
                ? `${baseUrl}uploads/${cat.category_image.replace(/\\/g, '/')}`
                : null,
            status: cat.status,
            createdAt: cat.createdAt,
            updatedAt: cat.updatedAt
        }));

        res.status(200).json({
            success: true,
            message: search ? 'Search results for categories' : 'Last 10 categories retrieved',
            data: formattedCategories,
            count: formattedCategories.length
        });
    } catch (error) {
        console.error('Error fetching categories:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching categories',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

exports.getAllProductBrands = async (req, res) => {
    try {
        const {search = '', status} = req.query;

        const query = {};

        if (search) {
            query.brand_name = {$regex: search, $options: 'i'};
        }

        if (status !== undefined) {
            query.status = status === 'true';
        } else {
            query.status = true;
        }

        const brands = await Brand.find(query)
            .sort({createdAt: -1})
            .limit(search ? 0 : 10);

        const baseUrl = `${req.protocol}://${req.get('host')}/`;

        const formattedBrands = brands.map(brand => ({
            id: brand._id,
            brandName: brand.brand_name,
            brandImage: brand.brand_image
                ? `${baseUrl}uploads/${brand.brand_image.replace(/\\/g, '/')}`
                : null,
            status: brand.status,
            createdAt: brand.createdAt,
            updatedAt: brand.updatedAt
        }));

        res.status(200).json({
            success: true,
            message: search ? 'Search results for brands' : 'Last 10 brands retrieved',
            data: formattedBrands,
            count: formattedBrands.length
        });
    } catch (error) {
        console.error('Error fetching brands:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching brands',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

exports.getAllUnits = async (req, res) => {
    try {
        const {search = '', status} = req.query;

        const query = {};

        if (search) {
            query.$or = [
                {unit_name: {$regex: search, $options: 'i'}},
                {short_name: {$regex: search, $options: 'i'}}
            ];
        }

        if (status !== undefined) {
            query.status = status === 'true';
        } else {
            query.status = true;
        }

        const units = await Unit.find(query)
            .sort({createdAt: -1})
            .limit(search ? 0 : 10);

        const formattedUnits = units.map(unit => ({
            id: unit._id,
            unitName: unit.unit_name,
            shortName: unit.short_name,
            status: unit.status,
            createdAt: unit.createdAt,
            updatedAt: unit.updatedAt
        }));

        res.status(200).json({
            success: true,
            message: search ? 'Search results for units' : 'Last 10 units retrieved',
            data: formattedUnits,
            count: formattedUnits.length
        });
    } catch (error) {
        console.error('Error fetching units:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching units',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

exports.getAllTaxGroups = async (req, res) => {
    try {
        const {search = '', status} = req.query;

        const query = {};

        if (search) {
            query.tax_name = {$regex: search, $options: 'i'};
        }

        if (status !== undefined) {
            query.status = status === 'true';
        } else {
            query.status = true;
        }

        const taxes = await TaxGroup.find(query)
            .sort({createdAt: -1})
            .limit(search ? 0 : 10);

        const formattedTaxes = taxes.map(tax => ({
            id: tax._id,
            taxGroupName: tax.tax_name,
            taxRate: tax.tax_rate_ids,
            status: tax.status,
            createdAt: tax.createdAt,
            updatedAt: tax.updatedAt
        }));

        res.status(200).json({
            success: true,
            message: search ? 'Search results for tax groups' : 'Last 10 tax groups retrieved',
            data: formattedTaxes,
            count: formattedTaxes.length
        });
    } catch (error) {
        console.error('Error fetching tax groups:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching tax groups',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};


exports.getProductInventoryLog = async (req, res) => {
    try {
        const {productId} = req.params;

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: "Product ID is required"
            });
        }

        const product = await Product.findById(productId).select('name code inventoryLogs');

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        return res.status(200).json({
            success: true,
            data: product.inventoryLogs || [],
            productName: product.name,
            productCode: product.code
        });

    } catch (error) {
        console.error("Error fetching inventory logs: ", error);

        res.status(500).json({
            success: false,
            message: "Error fetching inventory logs",
            error: error.message
        })
    }
}


exports.displayProducts = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        // const category = await Category.find();
        const category = await Category.findOne({ category_name: 'Raw Material' });

        if (!category) {
            return res.status(404).json({
                success: false,
                message: 'Raw Material category not found'
            });
        }

        const totalProducts = await Product.countDocuments({ category: category._id });
        const totalPages = Math.ceil(totalProducts / limit);

        const products = await Product.find({ category: category._id })
            .select('name code description minimumQty maximumQty supplier')
            .skip(skip)
            .limit(limit);

        const productIds = products.map(p => p._id);

        // Get all unique supplier IDs from all products
        const allSupplierIds = [...new Set(
            products.flatMap(p => p.supplier.map(id => id.toString()))
        )];

        // Fetch suppliers from Supplier collection using _id
        const suppliers = await Supplier.find({
            _id: { $in: allSupplierIds },
            isDeleted: false
        }).select('_id supplier_name');

        // Map supplier by _id for quick lookup
        const supplierMap = {};
        suppliers.forEach(sup => {
            supplierMap[sup._id.toString()] = sup.supplier_name;
        });

        // Fetch inventory for all products
        const inventories = await Inventory.find({
            productId: { $in: productIds },
            isDeleted: false
        }).select('productId quantity');

        // Map inventory by productId for quick lookup
        const inventoryMap = {};
        inventories.forEach(inv => {
            inventoryMap[inv.productId.toString()] = inv.quantity;
        });

        const data = products.map(product => ({
            name: product.name,
            code: product.code,
            description: product.description,
            quantity: inventoryMap[product._id.toString()] ?? 0,
            minimumQty: product.minimumQty,
            maximumQty: product.maximumQty,
            suppliers: product.supplier
                .map(id => supplierMap[id.toString()])
                .filter(Boolean)
        }));

        res.status(200).json({
            success: true,
            message: 'Products fetched successfully',
            data,
            totalProducts,
            totalPages,
            currentPage: page
        });

    } catch (error) {
        console.error('Error fetching products:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching products',
        });
    }
};