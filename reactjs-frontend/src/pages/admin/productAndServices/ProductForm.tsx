import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Constants from '../../../constants/api';
import { toast } from 'react-toastify';
import { Upload, Trash } from 'lucide-react';
import { useSelector } from 'react-redux';
import type { RootState } from '../../../store';
import SubmitButton from '@components/admin/SubmitButton';
import { useDebounce } from '@hooks/useDebounce';
import SmartDropdown from '@components/admin/SmartDropdown';
import CreateCategoryModal from './CreateCategoryModal';
import CreateBrandModal from './CreateBrandModal';
import CreateUnitModal from './CreateUnitModal';
import CreateTaxGroupModal from './CreateTaxGroupModal';
import MultiSelect from '@components/admin/Multiselect';

interface OptionType {
    id: string;
    name: string;
}

// Visual Inspection Interface
interface visualInspectionReport {
    parameter_check: string;
    specification: string;
    observation: string;
    measurement_technique: string;
    remark: string;
}

// Diamentional Check
interface dimentionalCheck {
    inspection_parameter: string;
    specific_value: string;
    value_type: string;
    tolerence_level: string;
    unit: string
}

// For the main product data object (used in props)
interface IProduct {
    _id: string;
    item_type: 'Product' | 'Service';
    name: string;
    code: string;
    category?: { _id: string };
    brand?: { _id: string };
    unit?: { _id: string };
    selling_price: number;
    purchase_price: number;
    discount_type: 'Fixed' | 'Percentage';
    discount_value: number;
    tax?: { _id: string };
    barcode: string;
    alert_quantity: number;
    description: string;
    product_image: string;
    gallery_images: string[];
    productImageUrl?: string;
    supplier?: { _id: string };
    customer?: { _id: string },
    color?: string;
    supplier_part_number?: string;
    hsn_number?: string;
    minimumQty?: number;
    maximumQty?: number;
    model?: string;
    manufacturing_code?: string;
    visual_inspection_paramters?: visualInspectionReport[] | null;
    dimentional_data?: dimentionalCheck[] | null;
}

// For the component's props
interface ProductFormProps {
    productData?: IProduct;
}

// For the form's state
interface IFormData {
    item_type: 'Product' | 'Service';
    name: string;
    code: string;
    category: string;
    brand: string | null;
    unit: string;
    selling_price: string | number;
    purchase_price: string | number;
    discount_type: 'Fixed' | 'Percentage';
    discount_value: number;
    tax: string;
    barcode: string;
    alert_quantity: string | number;
    description: string;
    images_to_remove?: string[];
    productImageUrl?: string;
    customer: string | null;
    supplier: string[];
    color: string;
    hsn_number: string;
    minimumQty: number;
    maximumQty: number;
    supplier_part_number: string;
    model?: string;
    manufacturing_code?: string;
    visual_inspection_paramters?: visualInspectionReport[] | null;
    dimentional_data?: dimentionalCheck[] | null
}

// Supplier Interface
interface Supplier {
    id: string;
    supplier_name: string;
    supplier_email: string;
    supplier_phone: string;
    balance: number;
    balance_type: string | null;
    profileImage: string;
    createdAt: string;
    updatedAt: string;
}

// Customer Interface 
interface Customer {
    id: string | number
    name: string;
    code: string;
    phone: string;
    email: string;
}

interface SupplierOption {
    id: string;
    name: string;
}

interface selectedCategoryInterface {
    id: string;
    name: string;
}

// For form validation errors
type FormErrors = Partial<Record<keyof IFormData | 'product_image', string>>;

export default function ProductForm({ productData }: ProductFormProps) {
    const navigate = useNavigate();
    const { token } = useSelector((state: RootState) => state.auth);
    const isEditMode = Boolean(productData);

    const [visualInspectionData, setVisualInspectionData] = useState<visualInspectionReport[]>(productData?.visual_inspection_paramters || [])

    const [diamentionalData, setDiamentionalData] = useState<dimentionalCheck[]>(productData?.dimentional_data || [])
    const [formData, setFormData] = useState<IFormData>({
        item_type: 'Product',
        name: '',
        code: '',
        category: '',
        brand: '',
        unit: '',
        selling_price: '',
        purchase_price: '',
        discount_type: 'Fixed',
        discount_value: 0,
        tax: '',
        barcode: '',
        alert_quantity: 0,
        description: '',
        supplier: [],
        customer: '',
        color: '',
        supplier_part_number: '',
        hsn_number: '',
        minimumQty: 0,
        maximumQty: 0,
        model: '',
        manufacturing_code: '',
        visual_inspection_paramters: visualInspectionData,
        dimentional_data: diamentionalData
    });

    const [productImage, setProductImage] = useState<File | null>(null);
    const [productImagePreview, setProductImagePreview] = useState<string>('');
    const [galleryImages, _setGalleryImages] = useState<File[]>([]);
    const [_galleryImagePreviews, _setGalleryImagePreviews] = useState<string[]>([]);
    const [formErrors, setFormErrors] = useState<FormErrors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    // Dynamic data states
    const [categories, setCategories] = useState<OptionType[]>([]);
    const [_brands, setBrands] = useState<OptionType[]>([]);
    const [units, setUnits] = useState<OptionType[]>([]);
    const [taxes, setTaxes] = useState<OptionType[]>([]);
    const [categorySearchInput, setCategorySearchInput] = useState<string>('');
    const debouncedCategorySearch = useDebounce(categorySearchInput, 500);
    const [brandSearchInput, _setBrandSearchInput] = useState<string>('');
    const debouncedBrandSearch = useDebounce(brandSearchInput, 500);
    const [unitSearchInput, setUnitSearchInput] = useState<string>('');
    const debouncedUnitSearch = useDebounce(unitSearchInput, 500);
    const [taxSearchInput, setTaxSearchInput] = useState<string>('');
    const debouncedTaxSearch = useDebounce(taxSearchInput, 500);
    const [isCategoryCreateModalOpen, setIsCategoryCreateModalOpen] = useState(false);
    const [isCreateBrandModalOpen, setIsCreateBrandModalOpen] = useState(false);
    const [isCreateUnitModalOpen, setIsCreateUnitModalOpen] = useState(false);
    const [isCreateTaxModalOpen, setIsCreateTaxModalOpen] = useState(false);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [supplierSearchInput, setSupplierSearchInput] = useState<string>('');
    const debouncedSearchTermSupplier = useDebounce(supplierSearchInput, 500);
    const [_selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null)
    const [customersData, setCustomersData] = useState<Customer[]>([])
    const [customerSearchInput, setCustomerSearchInput] = useState<string>('');
    const debouncedSearchTermCustomer = useDebounce(customerSearchInput, 500);
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [selectedSuppliers, setSelectedSuppliers] = useState<SupplierOption[]>([]);

    const [selectedCategory, setSelectedCategory] =
        useState<selectedCategoryInterface>({
            id: '',
            name: ''
        });

    const supplierOptions = suppliers.map(s => ({
        value: s.id,
        label: s.supplier_name
    }));

    const selectedSupplierOptions = selectedSuppliers.map(s => ({
        value: s.id,
        label: s.name
    }));

    useEffect(() => {
        const fetchCategoriesByQuery = async () => {
            const headers = { 'Authorization': `Bearer ${token}` };
            try {
                const response = await axios.get(`${Constants.FETCH_PRODUCT_CATEGORIES_URL}?search=${debouncedCategorySearch}`, { headers });
                const formattedCategories = response.data.data.map((category: any) => ({
                    id: category.id,
                    name: category.categoryName
                }));
                setCategories(formattedCategories);
            } catch (error) {
                console.error("Failed to fetch categories:", error);
                toast.error("Failed to load required data for the form.");
            }
        }
        fetchCategoriesByQuery();
    }, [debouncedCategorySearch]);


    useEffect(() => {
        const fetchBrandsByQuery = async () => {
            const headers = { 'Authorization': `Bearer ${token}` };
            try {
                const response = await axios.get(`${Constants.FETCH_PRODUCT_BRANDS_URL}?search=${debouncedBrandSearch}`, { headers });
                const formattedBrands = response.data.data.map((brand: any) => ({
                    id: brand.id,
                    name: brand.brandName
                }));
                setBrands(formattedBrands);
            } catch (error) {
                console.error("Failed to fetch brands:", error);
                toast.error("Failed to load required data for the form.");
            }
        }
        fetchBrandsByQuery();
    }, [debouncedBrandSearch]);

    useEffect(() => {
        const fetchUnitsByQuery = async () => {
            const headers = { 'Authorization': `Bearer ${token}` };
            try {
                const response = await axios.get(`${Constants.FETCH_PRODUCT_UNITS_URL}?search=${debouncedUnitSearch}`, { headers });
                const formattedUnits = response.data.data.map((unit: any) => ({
                    id: unit.id,
                    name: unit.unitName
                }));
                setUnits(formattedUnits);
            } catch (error) {
                console.error("Failed to fetch units:", error);
                toast.error("Failed to load required data for the form.");
            }
        }
        fetchUnitsByQuery();
    }, [debouncedUnitSearch]);


    useEffect(() => {
        const fetchTaxesByQuery = async () => {
            const headers = { 'Authorization': `Bearer ${token}` };
            try {
                const response = await axios.get(`${Constants.FETCH_PRODUCT_TAXES_URL}?search=${debouncedTaxSearch}`, { headers });
                const formattedTaxes = response.data.data.map((tax: any) => ({
                    id: tax.id,
                    name: tax.taxGroupName
                }));
                setTaxes(formattedTaxes);
            } catch (error) {
                console.error("Failed to fetch taxes:", error);
                toast.error("Failed to load required data for the form.");
            }
        }
        fetchTaxesByQuery();
    }, [debouncedTaxSearch]);

    useEffect(() => {
        if (isEditMode && productData) {
            console.log("Product Data in Edit Mode:", productData);
            setFormData({
                item_type: productData.item_type || 'Product',
                name: productData.name || '',
                code: productData.code || '',
                category: productData.category?._id || '',
                brand: productData.brand?._id || '',
                unit: productData.unit?._id || '',
                selling_price: productData.selling_price || '',
                purchase_price: productData.purchase_price || '',
                discount_type: productData.discount_type || 'Fixed',
                discount_value: productData.discount_value || 0,
                tax: productData.tax?._id || '',
                barcode: productData.barcode || '',
                alert_quantity: productData.alert_quantity || 0,
                description: productData.description || '',
                supplier: (productData.supplier as any)?.id || productData.supplier?._id || '',
                customer: (productData.customer as any)?.id || productData.customer?._id || '',
                images_to_remove: [],
                color: productData.color || '',
                supplier_part_number: productData.supplier_part_number || '',
                hsn_number: productData.hsn_number || '',
                minimumQty: productData.minimumQty || 0,
                maximumQty: productData.maximumQty || 0,
                model: productData.model || '',
                manufacturing_code: productData.manufacturing_code || '',
                dimentional_data: productData?.dimentional_data ?? [],
                visual_inspection_paramters: productData?.visual_inspection_paramters ?? []
            });

            // setDiamentionalData(..p)

            // set selectedCategory from productData so UI knows the category name in edit mode
            if ((productData as any).category) {
                const cat = (productData as any).category;
                const catName = cat.categoryName || cat.category_name || cat.name || '';
                setSelectedCategory({
                    id: String(cat._id || cat.id || ''),
                    name: String(catName)
                });

                // If the category is Raw material, ensure model is cleared in edit mode
                if (catName === 'Raw material') {
                    setFormData(prev => ({ ...prev, model: '' }));
                }
            }

            // Set image preview if exists
            if (productData.productImageUrl) {
                setProductImagePreview(productData.productImageUrl);
            }

            // Check if category is Raw material and clear model
            if ((productData as any).category) {
                const cat = (productData as any).category;
                const catName = cat.categoryName || cat.category_name || cat.name || '';
                setSelectedCategory({
                    id: String(cat._id || cat.id || ''),
                    name: String(catName)
                });

                // If the category is Raw material, ensure model is cleared
                if (catName === 'Raw material') {
                    setFormData(prev => ({ ...prev, model: '' }));
                }
            }

            // If product has supplier, set selected supplier
            if (productData.supplier) {
                const supplierFromData = productData.supplier as any;

                // Use transformSupplierData
                const selectedSupplierData = transformSupplierData(supplierFromData);

                setSelectedSupplier(selectedSupplierData);
                setSupplierSearchInput(selectedSupplierData.supplier_name);
            }

            //  If product has customer, set selected customer (EDIT MODE)
            if (productData.customer) {
                const customerFromData = productData.customer as any;

                const selectedCustomerData = transformCustomerData(customerFromData);

                if (selectedCustomerData) {
                    setSelectedCustomer(selectedCustomerData as any);
                    setCustomerSearchInput(selectedCustomerData.name || '');

                    setFormData(prev => ({
                        ...prev,
                        customer: selectedCustomerData.id
                    }));
                }
            }

            if (productData.supplier && Array.isArray(productData.supplier)) {
                const prefilled: SupplierOption[] = productData.supplier.map((s: any) => ({
                    id: s._id || s.id || s,
                    name: s.supplier_name || ''
                }));

                setSelectedSuppliers(prefilled);

                setFormData(prev => ({
                    ...prev,
                    supplier: prefilled.map(s => s.id)
                }));
            }

        }
    }, [isEditMode, productData]);
    // Fetch customers for dropdown

    useEffect(() => {
        const fetchSuppliersByQuery = async () => {
            try {

                //  Fetch Data for Raw Material
                if (selectedCategory.name === "Raw material") {
                    const response = await axios.get(`${Constants.GET_SUPPLIERS_URL}`, {
                        params: { search: debouncedSearchTermSupplier, limit: 100, page: 1 },
                        headers: { 'Authorization': `Bearer ${token}` }
                    });

                    if (response.data.data && response.data.data.suppliers) {
                        const suppliersData: Supplier[] = response.data.data.suppliers;
                        setSuppliers(suppliersData);
                    } else {
                        setSuppliers([]);
                    }
                }
                // Fetch Data for Final Good
                else {
                    const response = await axios.get(`${Constants.GET_CUSTOMERS_WITH_SEARCH_URL}`, {
                        params: { search: debouncedSearchTermCustomer, limit: 100, page: 1 },
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    let data = response.data.data;
                    if (data.customers.length > 0) {
                        setCustomersData(response.data.data.customers);
                        console.log("Fetched customers:", response.data.data.customers);
                    } else {
                        setCustomersData([]);
                    }
                }

            } catch (error) {
                console.error('Error fetching suppliers:', error);
                setSuppliers([]);
            }
        }

        fetchSuppliersByQuery();
    }, [debouncedSearchTermSupplier, debouncedSearchTermCustomer, token]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;

        if (name === 'category') {
            // Find the selected category name
            const selectedCat = categories.find(cat => cat.id === value);
            const catName = selectedCat?.name || '';

            setFormData(prev => {
                const updatedData = { ...prev, [name]: value };
                // Clear model if category is "Raw material"
                if (catName === 'Raw material') {
                    updatedData.model = '';
                }
                return updatedData;
            });
            // Update selected category state
            if (selectedCat) {
                setSelectedCategory({
                    id: selectedCat.id,
                    name: selectedCat.name
                });
            }
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleProductImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const MAX_SIZE = 1 * 1024 * 1024
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > MAX_SIZE) {
                toast.error("Image size must be less than or equal to 1 MB");
                return 0;
            }
            console.log(file.size)
            setProductImage(file);
            setProductImagePreview(URL.createObjectURL(file));
        }
    };

    const generateProductCode = () => {
        let code = generateRandomCode();
        setFormData(prev => ({ ...prev, code: code }));
    }

    const generateRandomCode = (): string => {
        return `PROD-${Math.random().toString(36).substring(2, 11).toUpperCase()}`;
    };

    const generateRandomBarcode = (): string => {
        return Math.random().toString().slice(2, 15);
    };

    const prefillAutoGeneratedFields = () => {
        let updated = { ...formData };

        if (!updated.code) {
            updated.code = generateRandomCode();
        }
        if (!updated.barcode) {
            updated.barcode = generateRandomBarcode();
        }
        if (!updated.alert_quantity) {
            updated.alert_quantity = 0;
        }
        if (!updated.discount_value) {
            updated.discount_value = 0;
        }

        setFormData(updated);
        return updated;
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormErrors({});

        const filledData = prefillAutoGeneratedFields();

        const submissionData = new FormData();
        Object.keys(filledData).forEach(key => {
            const formKey = key as keyof IFormData;
            const value = filledData[formKey];

            if (value !== undefined && value !== null) {
                if (formKey === 'visual_inspection_paramters' || formKey === 'dimentional_data') {
                    const arrayValue = Array.isArray(value) ? value : [];
                    submissionData.append(formKey, JSON.stringify(arrayValue));
                } else {
                    submissionData.append(formKey, String(value));
                }
            }
        });

        if (productImage) {
            submissionData.append('product_image', productImage);
        }

        galleryImages.forEach(file => {
            submissionData.append('gallery_images', file);
        });

        submissionData.set('description', filledData.description);

        try {
            setIsSubmitting(true);
            const config = { headers: { 'Authorization': `Bearer ${token}` } };
            if (isEditMode) {
                await axios.put(`${Constants.UPDATE_PRODUCT_URL}/${productData?._id}`, submissionData, config);
                toast.success("Product updated successfully!");
            } else {
                await axios.post(Constants.CREATE_PRODUCT_URL, submissionData, config);
                toast.success("Product created successfully!");
            }
            navigate('/admin/products');
        } catch (error: any) {
            if (error.response && error.response.status === 422) {
                setFormErrors(error.response.data.errors);
            } else {
                console.error("Submission failed:", error);
                toast.error(error.response?.data?.message || "An unexpected error occurred.");
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    // Add this useEffect to handle initial population of dropdown values
    useEffect(() => {
        const fetchInitialData = async () => {
            try {
                // Fetch all suppliers initially
                const suppliersResponse = await axios.get(`${Constants.GET_SUPPLIERS_URL}`, {
                    params: { limit: 100, page: 1 },
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                if (suppliersResponse.data.data && suppliersResponse.data.data.suppliers) {
                    setSuppliers(suppliersResponse.data.data.suppliers);

                    // If in edit mode and supplier exists, make sure it's in the suppliers list
                    if (isEditMode && productData?.supplier) {
                        const supplierFromData = productData.supplier as any;
                        const existingSupplier = suppliersResponse.data.data.suppliers.find(
                            (s: any) => s.id === (supplierFromData.id || supplierFromData._id)
                        );

                        if (!existingSupplier) {
                            // Use the transformSupplierData helper
                            const transformedSupplier = transformSupplierData(supplierFromData);
                            setSuppliers(prev => [...prev, transformedSupplier]);
                        }
                    }
                }
            } catch (error) {
                console.error('Error fetching initial suppliers:', error);
            }
        };

        fetchInitialData();
    }, [isEditMode, productData?.supplier, token]);

    // Add this helper function
    const transformSupplierData = (supplierData: any): Supplier => {
        // If it's from suppliers API (has supplier_name)
        if (supplierData.supplier_name) {
            return {
                id: supplierData.id,
                supplier_name: supplierData.supplier_name,
                supplier_email: supplierData.supplier_email || '',
                supplier_phone: supplierData.supplier_phone || '',
                balance: supplierData.balance || 0,
                balance_type: supplierData.balance_type,
                profileImage: supplierData.profileImage || '',
                createdAt: supplierData.createdAt || '',
                updatedAt: supplierData.updatedAt || ''
            };
        }
        // If it's from product data (has firstName, lastName)
        else if (supplierData.firstName || supplierData.lastName) {
            return {
                id: supplierData.id || supplierData._id,
                supplier_name: `${supplierData.firstName || ''} ${supplierData.lastName || ''}`.trim(),
                supplier_email: supplierData.email || '',
                supplier_phone: supplierData.phone || '',
                balance: supplierData.balance || 0,
                balance_type: supplierData.balance_type,
                profileImage: supplierData.profileImageUrl || '',
                createdAt: supplierData.createdAt || '',
                updatedAt: supplierData.updatedAt || ''
            };
        }
        // Fallback
        return {
            id: supplierData.id || supplierData._id || '',
            supplier_name: supplierData.name || 'Unknown Supplier',
            supplier_email: supplierData.email || '',
            supplier_phone: supplierData.phone || '',
            balance: supplierData.balance || 0,
            balance_type: supplierData.balance_type,
            profileImage: supplierData.profileImage || supplierData.profileImageUrl || '',
            createdAt: supplierData.createdAt || '',
            updatedAt: supplierData.updatedAt || ''
        };
    };

    const transformCustomerData = (customer: any) => {
        if (!customer) return null;

        return {
            id: customer._id || customer.id || customer,
            name: customer.name || customer.customer_name || '',
            code: customer.code || '',
        };
    };

    const handleChangeInspectionReport = (
        index: number,
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;

        setVisualInspectionData(prev => {
            const updated = prev.map((item, i) =>
                i === index ? { ...item, [name]: value } : item
            );

            // Update formData with the new array
            setFormData(prevForm => ({
                ...prevForm,
                visual_inspection_paramters: updated
            }));

            return updated;
        });
    };

    // Add new For Inspection
    const handleNewInspectionRow = () => {
        setVisualInspectionData(prev => ([
            ...prev,
            {
                parameter_check: '',
                specification: '',
                observation: '',
                measurement_technique: '',
                remark: ''
            }
        ]));
    };

    //Remove the row in inspection table
    const handleRemoveInspectionRow = (index: number) => {
        setVisualInspectionData(prev => {
            const updated = prev.filter((_, i) => i !== index);
            setFormData(prevForm => ({
                ...prevForm,
                visual_inspection_paramters: updated
            }));

            return updated;
        });
    };

    // Handle change function for diamentional check
    const handleChangeDiamention = (
        index: number,
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;

        setDiamentionalData(prev => {
            const updated = prev.map((item, i) =>
                i === index ? { ...item, [name]: value } : item
            );
            setFormData(prevForm => ({
                ...prevForm,
                dimentional_data: updated
            }));
            return updated;
        });
    };

    // Add new Row For Dimention
    const handleNewRowDimention = () => {
        setDiamentionalData(prev => ([
            ...prev,
            {
                inspection_parameter: '',
                specific_value: '',
                value_type: '',
                tolerence_level: '',
                unit: ''
            }
        ]));
    };


    // delete For Dimentions
    const handleRemoveDimention = (index: number) => {
        setDiamentionalData(prev => {
            // if (prev.length <= 1) return prev;

            const updated = prev.filter((_, i) => i !== index);

            setFormData(prevForm => ({
                ...prevForm,
                dimentional_data: updated
            }));

            return updated;
        });
    };

    return (
        <>
            <form onSubmit={handleSubmit} className="space-y-4 bg-white">

                {/* Product Image */}
                <div>
                    <label className="block text-sm font-medium text-black mb-2">Product Image </label>
                    <div className="mt-1 flex items-center space-x-6">
                        <div className="w-24 h-24 border-2 border-dashed border-gray-200 rounded-md flex items-center justify-center bg-gray-50">
                            {productImagePreview ? (
                                <img src={productImagePreview} alt="Preview" className="w-full h-full object-cover rounded-md" />
                            ) : (
                                <Upload className="text-gray-400 w-8 h-8" />
                            )}
                        </div>
                        <div>
                            <label className="cursor-pointer bg-purple-600 text-white px-4 py-2 text-sm rounded-md hover:bg-gray-950">
                                <span>Upload Image</span>
                                <input type="file" className="hidden" onChange={handleProductImageChange} accept="image/png, image/jpeg, image/webp" />
                            </label>
                            <p className="text-xs text-gray-500 mt-2">JPG, PNG or WEBP format, not exceeding 1MB.</p>
                        </div>
                    </div>
                    {formErrors.product_image && <p className="text-red-500 text-xs mt-1">{formErrors.product_image}</p>}
                </div>

                {/* Form Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 ">

                    {/* Category */}
                    <div>
                        <label htmlFor="category" className="block text-sm font-medium ">Category <span className='text-red-500'>*</span></label>
                        <SmartDropdown
                            items={categories}
                            value={categorySearchInput}
                            onChange={(value) => setCategorySearchInput(value)}
                            onSelect={(selected) => {
                                const selectedId = selected?.id || '';
                                const selectedName = selected?.name || '';

                                setFormData(prev => {
                                    // If selected category is "Raw material", clear the model field
                                    const updatedData = { ...prev, category: selectedId as string };
                                    if (selectedName === 'Raw material') {
                                        updatedData.model = '';
                                    }
                                    return updatedData;
                                });

                                setSelectedCategory({
                                    id: String(selectedId),
                                    name: selectedName
                                });
                            }}
                            placeholder="Type to search category..."
                            selectedItem={categories.find(cat => cat.id === formData.category) || null}
                            onAddNew={() => { setIsCategoryCreateModalOpen(true) }}
                            addNewLabel='New Category'
                        />
                        {formErrors.category && <p className="text-red-500 text-xs mt-1">{formErrors.category}</p>}
                    </div>

                    {/* Name */}
                    <div>
                        <label htmlFor="name" className="block text-sm font-medium ">Name <span className='text-red-500'>*</span></label>
                        <input type="text" name="name" id="name" value={formData.name} onChange={handleInputChange} className="mt-1 block text-gray-700 p-2 w-full border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600" />
                        {formErrors.name && <p className="text-red-500 text-xs mt-1">{formErrors.name}</p>}
                    </div>

                    {/* Code */}
                    <div>
                        <label htmlFor="code" className="block text-sm font-medium ">Internal Part Number </label>
                        <div className="mt-1 flex">
                            <input type="text" name="code" id="code" value={formData.code} onChange={handleInputChange} className="grow block text-gray-700 p-2 w-full border border-gray-200 rounded-l-md focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600" />
                            <button type="button" onClick={generateProductCode} className="px-3 py-2 bg-gray-200 text-gray-700 border border-l-0 border-gray-200 rounded-r-md hover:bg-gray-300 text-sm focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600">Generate</button>
                        </div>
                        {formErrors.code && <p className="text-red-500 text-xs mt-1">{formErrors.code}</p>}
                    </div>

                    {/* Model Number Field */}
                    {selectedCategory.name === "Final Goods" && (
                        <div>
                            <label htmlFor="model" className="block text-sm font-medium ">Model</label>
                            <input type="text" name="model" id="model" value={formData.model} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block w-full focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 border border-gray-200 rounded-md " />
                            {formErrors.model && <p className="text-red-500 text-xs mt-1">{formErrors.model}</p>}
                        </div>)}

                    {/* Manufacturing Number */}
                    <div>
                        <label htmlFor="manufacturing_code" className="block text-sm font-medium ">Manufacturing Name</label>
                        <input type="text" name="manufacturing_code" id="manufacturing_code" value={formData.manufacturing_code} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block w-full focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 border border-gray-200 rounded-md " />
                        {formErrors.manufacturing_code && <p className="text-red-500 text-xs mt-1">{formErrors.manufacturing_code}</p>}
                    </div>

                    {/* Supplier Dropdown */}
                    {selectedCategory.name === "Raw Material" && (
                        <div>
                            <label className="block text-sm font-medium">
                                Supplier <span className="text-red-500">*</span>
                            </label>

                            <MultiSelect
                                options={supplierOptions}
                                selectedOptions={selectedSupplierOptions}
                                placeholder="Select suppliers..."
                                onChange={(selected) => {
                                    const supplierList: SupplierOption[] = selected.map(opt => ({
                                        id: opt.value,
                                        name: opt.label
                                    }));

                                    setSelectedSuppliers(supplierList);

                                    setFormData(prev => ({
                                        ...prev,
                                        supplier: supplierList.map(s => s.id) // array of IDs
                                    }));
                                }}
                            />

                            {formErrors.supplier && (
                                <p className="text-red-500 text-xs mt-1">
                                    {formErrors.supplier}
                                </p>
                            )}
                        </div>
                    )}

                    {selectedCategory.name === "Final Goods" && (
                        <div>
                            <label className="block text-sm font-medium">
                                Customer <span className="text-red-500">*</span>
                            </label>

                            <SmartDropdown
                                items={customersData.map(customer => ({
                                    id: customer.id,
                                    name: customer.name
                                }))}
                                value={
                                    selectedCustomer
                                        ? selectedCustomer.name
                                        : customerSearchInput
                                }
                                onChange={(value) => {
                                    setCustomerSearchInput(value);

                                    // Clear selection if text changed
                                    if (selectedCustomer && value !== selectedCustomer.name) {
                                        setSelectedCustomer(null);
                                        setFormData(prev => ({ ...prev, customer: '' }));
                                    }

                                    if (value === '') {
                                        setSelectedCustomer(null);
                                        setFormData(prev => ({ ...prev, customer: '' }));
                                    }
                                }}
                                onSelect={(selectedItem) => {
                                    if (selectedItem) {
                                        const customer = customersData.find(
                                            c => c.id === selectedItem.id
                                        );
                                        setSelectedCustomer(customer || null);
                                        setCustomerSearchInput(selectedItem.name || '');
                                        setFormData(prev => ({
                                            ...prev,
                                            customer: selectedItem.id as string
                                        }));
                                    } else {
                                        setSelectedCustomer(null);
                                        setCustomerSearchInput('');
                                        setFormData(prev => ({ ...prev, customer: '' }));
                                    }
                                }}
                                selectedItem={
                                    selectedCustomer
                                        ? { id: selectedCustomer.id, name: selectedCustomer.name }
                                        : null
                                }
                                placeholder="Type to search customer..."
                            />

                            {formErrors.customer && (
                                <p className="text-red-500 text-xs mt-1">
                                    {formErrors.customer}
                                </p>
                            )}
                        </div>
                    )}

                    {/*  customer code */}
                    {selectedCategory.name === "Final Goods" &&
                        (<div>
                            <label htmlFor="customer_code" className="block text-sm font-medium ">Customer code</label>
                            <input type="text" name="customer_code" id="customer_code" readOnly value={selectedCustomer?.code || ''} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block w-full focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 border border-gray-200 rounded-md " />
                            {/* {selectedCustomer?.code && <p className="text-red-500 text-xs mt-1">{formErrors.supplier_part_number}</p>} */}
                        </div>)
                    }

                    {/*  Supplier part Number */}

                    <div>
                        <label htmlFor="supplier_part_number" className="block text-sm font-medium "> {selectedCategory.name === "Final Goods" ? "Customer Part Number" : "Supplier Part Number"} </label>
                        <input type="text" name="supplier_part_number" id="supplier_part_number" value={formData.supplier_part_number} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block w-full focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 border border-gray-200 rounded-md " />
                        {formErrors.supplier_part_number && <p className="text-red-500 text-xs mt-1">{formErrors.supplier_part_number}</p>}
                    </div>

                    {/* Color */}
                    <div>
                        <label htmlFor="color" className="block text-sm font-medium ="> Color</label>
                        <input type="text" name="color" id="color" value={formData.color} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block w-full focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 border border-gray-200 rounded-md " />
                        {formErrors.color && <p className="text-red-500 text-xs mt-1">{formErrors.color}</p>}
                    </div>

                    {/* Selling Price */}
                    <div>
                        <label htmlFor="selling_price" className="block text-sm font-medium"> Price <span className='text-red-500'>*</span></label>
                        <input type="number" onWheel={(e) => e.currentTarget.blur()} name="selling_price" id="selling_price" value={formData.selling_price} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block w-full focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 border border-gray-200 rounded-md " />
                        {formErrors.selling_price && <p className="text-red-500 text-xs mt-1">{formErrors.selling_price}</p>}
                    </div>

                    {/* Units */}
                    <div>
                        <label htmlFor="unit" className="block text-sm font-medium ">Units <span className='text-red-500'>*</span></label>
                        <SmartDropdown
                            items={units}
                            value={unitSearchInput}
                            onChange={(value) => setUnitSearchInput(value)}
                            onSelect={(selected) => setFormData(prev => ({ ...prev, unit: (selected?.id || '') as string }))}
                            placeholder="Type to search unit..."
                            selectedItem={units.find(unit => unit.id === formData.unit) || null}
                            onAddNew={() => { setIsCreateUnitModalOpen(true) }}
                            addNewLabel='New Unit'
                        />
                        {formErrors.unit && <p className="text-red-500 text-xs mt-1">{formErrors.unit}</p>}
                    </div>

                    {/* Discount Type */}
                    <div>
                        <label htmlFor="discount_type" className="block text-sm font-medium">Discount Type</label>
                        <select name="discount_type" id="discount_type" value={formData.discount_type} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block w-full border border-gray-200 rounded-md ">
                            <option value="Fixed">Fixed</option>
                            <option value="Percentage">Percentage</option>
                        </select>
                        {formErrors.discount_type && <p className="text-red-500 text-xs mt-1">{formErrors.discount_type}</p>}
                    </div>

                    {/* Discount Value */}
                    <div>
                        <label htmlFor="discount_value" className="block text-sm font-medium ">Discount Value </label>
                        <input type="number" onWheel={(e) => e.currentTarget.blur()} name="discount_value" id="discount_value" value={formData.discount_value} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 block w-full border border-gray-200 rounded-md " />
                        {formErrors.discount_value && <p className="text-red-500 text-xs mt-1">{formErrors.discount_value}</p>}
                    </div>

                    {/* Alert Quantity */}
                    <div style={{ display: "none" }}>
                        <label htmlFor="alert_quantity" className="block text-sm font-medium ">Alert Quantity </label>
                        <input type="number" name="alert_quantity" id="alert_quantity" value={formData.alert_quantity} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 w-full border border-gray-200 rounded-md " />
                        {/* {formErrors.alert_quantity && <p className="text-red-500 text-xs mt-1">{formErrors.alert_quantity}</p>} */}
                    </div>

                    {/* Tax */}
                    <div>
                        <label htmlFor="tax" className="block text-sm font-medium ">Tax</label>
                        <SmartDropdown
                            items={taxes}
                            value={taxSearchInput}
                            onChange={(value) => setTaxSearchInput(value)}
                            onSelect={(selected) => setFormData(prev => ({ ...prev, tax: (selected?.id || '') as string }))}
                            placeholder="Type to search tax..."
                            selectedItem={taxes.find(tax => tax.id === formData.tax) || null}
                            onAddNew={() => { setIsCreateTaxModalOpen(true) }}
                            addNewLabel='New Tax Group'
                        />
                        {formErrors.tax && <p className="text-red-500 text-xs mt-1">{formErrors.tax}</p>}
                    </div>

                    {/* HSN CODE */}
                    <div>
                        <label htmlFor="hsn_number" className="block text-sm font-medium ">HSN Code<span className='text-red-500'>*</span></label>
                        <input type="text" name="hsn_number" id="hsn_numbery" value={formData.hsn_number} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 w-full border border-gray-200 rounded-md " />

                        {formErrors.hsn_number && <p className="text-red-500 text-xs mt-1">{formErrors.hsn_number}</p>}
                    </div>

                    {/* Minimum Qty */}
                    <div>
                        <label htmlFor="minimumQty" className="block text-sm font-medium ">
                            Minimum Quantity {/* <span className='text-red-500'>*</span> */}
                        </label>
                        <input
                            type="number"
                            name="minimumQty"
                            id="minimumQty"
                            value={formData.minimumQty}
                            onChange={handleInputChange}
                            className="mt-1 text-gray-700 p-2 block focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 w-full border border-gray-200 rounded-md "
                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                        />
                    </div>

                    {/* Maximum Qty */}
                    <div>
                        <label htmlFor="maximumQty" className="block text-sm font-medium ">
                            Maximum Quantity {/* <span className='text-red-500'>*</span> */}
                        </label>
                        <input
                            type="number"
                            name="maximumQty"
                            id="maximumQty"
                            value={formData.maximumQty}
                            onChange={handleInputChange}
                            className="mt-1 text-gray-700 p-2 block focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 w-full border border-gray-200 rounded-md"
                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                        />
                    </div>

                </div>

                {/* Description */}
                <div>
                    <label htmlFor="description" className="block text-sm font-medium ">Part Description </label>
                    <textarea name="description" id="description" rows={2} value={formData.description} onChange={handleInputChange} className="mt-1 text-gray-700 p-2 block focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 w-full border border-gray-200 rounded-md "></textarea>
                    {formErrors.description && <p className="text-red-500 text-xs mt-1">{formErrors.description}</p>}
                </div>


                {selectedCategory.name === "Raw Material" && (
                    <div>
                        <hr className='my-4' />
                        {/* Incoing Inspection Report  */}
                        <div className="bg-white rounded-lg border border-gray-200">
                            <span className='p-3 text-black font-bold'>INCOMING INSPECTION REPORT SPECIFICATION</span>
                            <div className="p-4">
                                <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                                    <thead className="bg-gray-950 text-white">
                                        <tr>
                                            <th className="p-3 text-left text-sm font-semibold  rounded-tl-md">
                                                Visual Check as mentions in spec sheet[CHECK PARAMETERS]
                                            </th>
                                            <th className="p-3 text-left text-sm font-semibold">
                                                Specification
                                            </th>
                                            {/* <th className="p-3 text-left text-sm font-semibold">
                                                Observation
                                            </th> */}
                                            <th className="p-3 text-left text-sm font-semibold">
                                                Measurement Techniques
                                            </th>
                                            <th className="p-3 text-left text-sm font-semibold">
                                                Remark
                                            </th>
                                            <th className="p-3 text-left text-sm font-semibold rounded-tr-md">
                                                Action
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visualInspectionData?.map((val, index) => (
                                            <tr key={index} className="bg-white text-gray-950  border-b">
                                                <td className="p-3">
                                                    <input className='border pl-2 rounded-sm w-100 h-8 border-gray-500'
                                                        value={val.parameter_check}
                                                        type="text"
                                                        id='parameter_check'
                                                        name='parameter_check'
                                                        onChange={(e) => handleChangeInspectionReport(index, e)}
                                                        placeholder=' ' />
                                                </td>
                                                <td className="p-3">
                                                    <input className='border pl-2 rounded-sm h-8  border-gray-500 '
                                                        value={val.specification}
                                                        id='specification'
                                                        type='text'
                                                        name='specification'
                                                        onChange={(e) => handleChangeInspectionReport(index, e)}
                                                        placeholder=' ' />
                                                </td>
                                                <td className="p-3">
                                                    <input className='border pl-2 rounded-sm h-8 border-gray-500'
                                                        value={val.measurement_technique}
                                                        id='measurement_technique'
                                                        type="text"
                                                        name='measurement_technique'
                                                        onChange={(e) => handleChangeInspectionReport(index, e)}
                                                        placeholder=' ' />
                                                </td>
                                                <td className="p-3">
                                                    <input className='border pl-2 rounded-sm h-8 border-gray-500'
                                                        value={val.remark}
                                                        id='remark'
                                                        type="text"
                                                        name='remark'
                                                        onChange={(e) => handleChangeInspectionReport(index, e)}
                                                        placeholder=' ' />
                                                </td>
                                                <td className="p-3">
                                                    <button className="text-red-600 text-s font-medium"
                                                        onClick={() => handleRemoveInspectionRow(index)}
                                                    >
                                                        <Trash />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                        <tr className="bg-white text-gray-950">
                                            <td className="p-3 font-medium text-center" colSpan={8}>
                                                {/* No Items Selected */}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                                {/* Add New Product */}
                                <div className="p-4 flex">
                                    <span
                                        className="flex cursor-pointer items-center px-6 py-2 border rounded-md text-sm text-purple-600 font-semibold"
                                        onClick={handleNewInspectionRow}
                                    >
                                        {/* <span className="text-base font-semibold">+</span> */}
                                        + Add New Row
                                    </span>
                                </div>
                            </div>
                        </div>
                        <hr className='my-4' />
                        {/* Dimentional Check*/}
                        <div className="bg-white rounded-lg border border-gray-200">
                            <span className='p-3 text-black font-bold '>DIMENSIONAL CHECK</span>
                            <div className="p-4">
                                <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                                    <thead className="bg-gray-950 text-white">
                                        <tr>
                                            <th className="p-3 text-left text-sm font-semibold rounded-tl-md">
                                                Measurement / Inspection Parameter
                                            </th>
                                            <th className="p-3 text-left text-sm font-semibold">
                                                Specified Value
                                            </th>
                                            <th className="p-3 text-left text-sm font-semibold">
                                                Value Type
                                            </th>
                                            <th className="p-3 text-left text-sm font-semibold">
                                                Tolarance level
                                            </th>
                                            <th className="p-3 text-left text-sm font-semibold">
                                                Unit
                                            </th>
                                            <th className="p-3 text-left text-sm font-semibold">
                                                Action
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {diamentionalData?.map((val, index) => (
                                            <tr className="bg-white text-gray-950 border-b" key={index}>
                                                <td className="p-3 ">
                                                    <input type="text" className='border pl-2 rounded-sm  h-8 border-gray-500'
                                                        name="inspection_parameter"
                                                        id="inspection_parameter"
                                                        value={val.inspection_parameter}
                                                        onChange={(e) => handleChangeDiamention(index, e)}
                                                    />
                                                </td>
                                                <td className="p-3">
                                                    <input type="text"
                                                        className='border rounded-sm pl-2 h-8 border-gray-500'
                                                        name='specific_value'
                                                        id='specific_value'
                                                        value={val.specific_value}
                                                        onChange={(e) => handleChangeDiamention(index, e)}
                                                    />
                                                </td>
                                                {/* <td className="p-3">
                                                    <select
                                                        className="border border-gray-400 rounded-sm pl-2 h-8"
                                                        name="value_type"
                                                        id="value_type"
                                                        value={val.value_type}
                                                        onChange={(e) => handleChangeDiamention(index, e)}
                                                    >
                                                        <option value="">Select</option>
                                                        <option value="+">Maximum (+)</option>
                                                        <option value="-">Minimum (-)</option>
                                                        <option value="+-">Plus-Minus (±)</option>
                                                        <option value="nominal">Nominal</option>
                                                    </select>
                                                </td>
                                                <td className="p-3">
                                                    <input type="text"
                                                        className='border rounded-sm pl-2 h-8 border-gray-500'
                                                        name='tolerence_level'
                                                        id='tolerence_level'
                                                        value={val.tolerence_level}
                                                        onChange={(e) => handleChangeDiamention(index, e)}
                                                    />
                                                </td> */}
                                                <td className="p-3">
                                                    <select
                                                        className="border border-gray-400 rounded-sm pl-2 h-8"
                                                        name="value_type"
                                                        value={val.value_type}
                                                        onChange={(e) => {
                                                            const valueType = e.target.value;

                                                            handleChangeDiamention(index, e);

                                                            // If changing to Plus-Minus, keep existing value.
                                                            // If changing away from Plus-Minus, clear unequal format.
                                                            if (valueType !== "+-") {
                                                                setDiamentionalData(prev => {
                                                                    const updated = prev.map((item, i) =>
                                                                        i === index
                                                                            ? {
                                                                                ...item,
                                                                                value_type: valueType,
                                                                                tolerence_level:
                                                                                    valueType === "nominal"
                                                                                        ? ""
                                                                                        : item.tolerence_level.includes("/")
                                                                                            ? ""
                                                                                            : item.tolerence_level
                                                                            }
                                                                            : item
                                                                    );

                                                                    setFormData(prevForm => ({
                                                                        ...prevForm,
                                                                        dimentional_data: updated
                                                                    }));

                                                                    return updated;
                                                                });
                                                            }
                                                        }}
                                                    >
                                                        <option value="">Select</option>
                                                        <option value="+">Maximum (+)</option>
                                                        <option value="-">Minimum (-)</option>
                                                        <option value="+-">Plus-Minus (±)</option>
                                                        <option value="nominal">Nominal</option>
                                                    </select>
                                                </td>

                                                <td className="p-3">
                                                    {val.value_type === "+-" ? (
                                                        <div className="flex flex-col gap-2">
                                                            <input
                                                                type="text"
                                                                className="border rounded-sm pl-2 h-8 border-gray-500"
                                                                name="tolerence_level"
                                                                value={val.tolerence_level}
                                                                placeholder="+0.30/-0.15"
                                                                onChange={(e) =>
                                                                    handleChangeDiamention(index, e)
                                                                }
                                                            />

                                                            <span className="text-xs text-gray-500">
                                                                Equal: 0.15 &nbsp; | &nbsp;
                                                                Unequal: +0.30/-0.15
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <input
                                                            type="text"
                                                            className="border rounded-sm pl-2 h-8 border-gray-500"
                                                            name="tolerence_level"
                                                            value={val.tolerence_level}
                                                            onChange={(e) =>
                                                                handleChangeDiamention(index, e)
                                                            }
                                                        />
                                                    )}
                                                </td>
                                                <select
                                                    className="border border-gray-400 rounded-sm mt-3 pl-3 pr-3 h-8"
                                                    name="unit"
                                                    id="unit"
                                                    value={val.unit}
                                                    onChange={(e) => handleChangeDiamention(index, e)}
                                                >
                                                    <option value="">Select</option>
                                                    {units.map((unit, ind) => (
                                                        <option key={ind} value={unit.name}>
                                                            {unit.name}
                                                        </option>
                                                    ))}
                                                </select>
                                                <td className="p-3">
                                                    <button className="text-red-600 text-sm font-medium"
                                                        onClick={() => handleRemoveDimention(index)}
                                                    >
                                                        <Trash />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="p-4 flex">
                                    <span
                                        onClick={handleNewRowDimention}
                                        className="flex cursor-pointer items-center px-6 py-2 border rounded-md text-sm text-purple-600 font-semibold"
                                    >
                                        <span className="mr-1">+</span>
                                        Add New Row
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Action Buttons */}
                <div className="flex justify-end space-x-4 pt-6 ">
                    <SubmitButton isDisabled={isSubmitting} isLoading={isSubmitting} mode={isEditMode ? 'edit' : 'create'} />
                </div>
            </form>

            {/* Category Create Modal */}
            <CreateCategoryModal
                isOpen={isCategoryCreateModalOpen}
                onClose={() => setIsCategoryCreateModalOpen(false)}
                onSuccess={() => setIsCategoryCreateModalOpen(false)}
            />

            {/* Create Brand Modal */}
            <CreateBrandModal
                isOpen={isCreateBrandModalOpen}
                onClose={() => setIsCreateBrandModalOpen(false)}
                onSuccess={() => setIsCreateBrandModalOpen(false)}
            />

            {/* Create Unit Modal */}
            <CreateUnitModal
                isOpen={isCreateUnitModalOpen}
                onClose={() => setIsCreateUnitModalOpen(false)}
                onSuccess={() => setIsCreateUnitModalOpen(false)}
            />

            {/* Create Tax Group Modal */}
            <CreateTaxGroupModal
                isOpen={isCreateTaxModalOpen}
                onClose={() => setIsCreateTaxModalOpen(false)}
                onSuccess={() => setIsCreateTaxModalOpen(false)}
            />
        </>
    );
}