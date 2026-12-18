import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Constants from '../../../constants/api';
import { toast } from 'react-toastify';
// import {Upload, X} from 'lucide-react';
import { useSelector } from 'react-redux';
import type { RootState } from '../../../store';
import SubmitButton from '@components/admin/SubmitButton';
// import {useDebounce} from '@hooks/useDebounce';
// import SmartDropdown from '@components/admin/SmartDropdown';
// import CreateCategoryModal from './CreateCategoryModal';
// import CreateBrandModal from './CreateBrandModal';
// import CreateUnitModal from './CreateUnitModal';
// import CreateTaxGroupModal from './CreateTaxGroupModal';
// import InvoiceTableRow from '@components/admin/InvoiceTableRow';
import BomTableRow from './BomTableRow';
import AsyncSelect from "react-select/async";

// interface OptionType {
//     id: string;
//     name: string;
// }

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
    updatedById: string;
}

type Supplier = {
    id: string;
    supplierName: string;
};

// For the component's props
interface ProductFormProps {
    productData?: IProduct;
    suppliers: Supplier[];
}

// For the form's state
interface IFormData {
    item_type: 'Product' | 'Service';
    name: string;
    code: string;
    category: string;
    brand: string;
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
    updatedById: string;
    reason?: String;
    document_no?: string;
    revision_no?: string;
    rohs_reach_compliance?: boolean;
    document_date?: string;
}

interface ProductItem {
    id: string;
    name: string;
    unit: string;
    qty: number;
    rate: number;
    discount: number;
    tax: number;
    amount: number;
    tax_group_id?: string;
    discount_type?: 'Fixed' | 'Percentage';
    discount_value?: number;
    supplierId?: string;    // required
    supplierName?: string;
}

interface InvoiceFormData {
    invoiceNumber: string;
    invoiceDate: Date | null;
    dueDate: Date | null;
    status: string;
    isRecurring: boolean;
    repeatEvery: 'day' | 'week' | 'month' | 'year' | 'custom' | null;
    customIntervalNumber: number | null;
    customIntervalType: 'day' | 'week' | 'month' | 'year' | null;
    startOn: Date | null;
    endsOn: Date | null;
    neverExpire: boolean;
    billFrom: string;
    billTo: string;
    items: ProductItem[];
    notes: string;
    termsAndCondition: string;
    bank: string | null;
    sign_type: 'digitalSignature' | 'eSignature';
    signatureId: string | null;
    signatureName: string;
    esignDataUrl: string | null;
    subTotal: number | null;
    totalTax: number | null;
    totalDiscount: number | null;
    grandTotal: number | null;
}

interface UserOptions {
    updatedById: string;
    firstName: string;
    lastName: string;
}

// For form validation errors
type FormErrors = Partial<Record<keyof IFormData | 'product_image', string>>;

export default function BomReviewForm({ productData, suppliers }: ProductFormProps) {
    const navigate = useNavigate();
    const { token, user } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);

    const isEditMode = Boolean(productData);
    const [bomData, setBomData] = useState<any>(null);
    const [loadingBom, setLoadingBom] = useState(false);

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
        updatedById: user?.id || '',
        reason: "",
        document_no: "",
        revision_no: "",
        rohs_reach_compliance: false,
        document_date: ""
    });

    // Change the initial state to NOT include an empty row by default:
    const [invoiceFormData, setInvoiceFormData] = useState<InvoiceFormData>({
        invoiceNumber: '',
        invoiceDate: new Date(),
        dueDate: null,
        status: 'DRAFT',
        isRecurring: false,
        repeatEvery: null,
        customIntervalNumber: null,
        customIntervalType: null,
        startOn: new Date(),
        endsOn: null,
        neverExpire: true,
        billFrom: '',
        billTo: '',
        items: [], // Empty array, NOT with a default empty row
        notes: '',
        termsAndCondition: '',
        bank: null,
        sign_type: 'digitalSignature',
        signatureId: null,
        signatureName: '',
        esignDataUrl: null,
        subTotal: null,
        totalTax: null,
        totalDiscount: null,
        grandTotal: null
    });

    const [formErrors, setFormErrors] = useState<FormErrors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedUser, setSelectedUser] = useState<UserOptions | null>(null);

    // Fetch existing BOM data
    useEffect(() => {
        const fetchBom = async () => {
            if (productData?._id && isEditMode) {
                try {
                    setLoadingBom(true);
                    const response = await axios.get(
                        `${Constants.GET_BOM}/check/${productData._id}`,
                        { headers: { Authorization: `Bearer ${token}` } }
                    );
                    // console.log("DD", response.data)
                    setBomData(response.data);

                    setFormData(prev => ({
                        ...prev,
                        document_no: response.data.document_no || '',       // ← add this
                        revision_no: response.data.revision_no || '',
                        rohs_reach_compliance: response.data.rohs_reach_compliance ?? false,
                        document_date: response.data.document_date?.split('T')[0] || ''
                    }));

                    const data = response.data;
                    // Set the selected user for AsyncSelect
                    if (data.updatedById._id) {
                        try {
                            const userResponse = await axios.get(`${Constants.FETCH_USER_BY_ID_URL}/${data.updatedById._id}`, {
                                headers: { 'Authorization': `Bearer ${token}` }
                            });

                            if (userResponse.data.data) {
                                const userData = userResponse.data.data;

                                const selectedUserData: UserOptions = {
                                    updatedById: userData.id,
                                    firstName: userData.firstName || '',
                                    lastName: userData.lastName || ''
                                };
                                setSelectedUser(selectedUserData);
                            }

                        } catch (error) {
                            console.error('Error fetching user details:', error);
                            // Fallback: set basic user info if fetch fails
                            const fallbackUser: UserOptions = {
                                updatedById: user?.id,
                                firstName: '',
                                lastName: 'User'
                            };
                            setSelectedUser(fallbackUser);
                        }
                    }
                } catch (error) {
                    console.error('Failed to fetch BOM:', error);
                } finally {
                    setLoadingBom(false);
                }
            }
        };
        fetchBom();
    }, [productData?._id, token, isEditMode]);

    console.log("bomData", bomData)

    // Update the BOM data loading useEffect:
    useEffect(() => {
        if (bomData?.raw_materials?.length > 0) {
            const bomItems: ProductItem[] = bomData.raw_materials.map((mat: any) => ({
                id: mat.material_id?._id || '',
                name: mat.material_id?.name || '',
                unit: mat.material_id?.unit || '',
                qty: mat.quantity || 1,
                rate: mat.material_id?.selling_price || 0,
                discount: 0,
                tax: 0,
                amount: (mat.quantity || 1) * (mat.material_id?.selling_price || 0),
                supplierId: mat.supplier_id || mat.material_id?.supplier?.id || '',
                supplierName: mat.supplier || mat.material_id?.supplier?.name || ''
            }));

            setInvoiceFormData(prev => ({
                ...prev,
                items: bomItems
            }));
        }
    }, [bomData]);

    // Populate form if in edit mode
    useEffect(() => {
        if (isEditMode && productData) {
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
                images_to_remove: [],
                updatedById: productData.updatedById || user?.id,
                document_no: bomData?.document_no || '',
                revision_no: bomData?.revision_no || '',
                rohs_reach_compliance: bomData?.rohs_reach_compliance ?? false,
                document_date: bomData?.document_date?.split('T')[0] || ''
            });
            if (productData.productImageUrl) {
            }
            if (productData.gallery_images) {
                let _baseUrl = Constants.BASE_URL;
                if (_baseUrl.endsWith('/')) {
                    _baseUrl = _baseUrl.slice(0, -1);
                }
            }
        }
    }, [isEditMode, productData, bomData]);

    // console.log("edit", formData)
    // Add useEffect to auto-select current user on component mount
    useEffect(() => {
        if (user) {
            // Format the current user as a UserOptions object
            const currentUser: UserOptions = {
                updatedById: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };

            setSelectedUser(currentUser);
            setFormData(prev => ({
                ...prev,
                updatedById: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            }));
        }
    }, [user]); // Run when user data is available

    // Load user options for AsyncSelect
    const loadUserOptions = async (inputValue: string): Promise<UserOptions[]> => {
        if (!inputValue) return [];

        try {
            const response = await axios.get(`${Constants.GET_RECENT_USERS_WITH_SEARCH_URL}`, {
                params: { search: inputValue, limit: 100, page: 1 },
                headers: { 'Authorization': `Bearer ${token}` }
            });

            return response.data.data.map((user: any) => ({
                updatedById: user.userId,
                firstName: user.firstName,
                lastName: user.lastName
            }));
        } catch (error) {
            console.error("Error fetching Users:", error);
            return [];
        }
    };

    // Handle user selection change
    const handleUserChange = (selectedOption: UserOptions | null) => {
        setSelectedUser(selectedOption);
        setFormData(prev => ({
            ...prev,
            updatedById: selectedOption?.updatedById || user?.id || user?._id || '',
        }));
    };
    const handleReasonChange = (reason: String) => {
        // setSelectedUser(selectedOption);
        setFormData(prev => ({
            ...prev,
            reason: reason,
        }));
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleComplianceChange = (value: boolean) => {
        setFormData(prev => ({ ...prev, rohs_reach_compliance: value }));
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormErrors({});

        try {
            setIsSubmitting(true);

            const config = {
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                }
            };
            const bomPayload = {
                final_good: productData?._id,
                raw_materials: invoiceFormData.items
                    .filter(item => item.id && item.qty)
                    .map(item => ({
                        material_id: item.id,
                        quantity: item.qty,
                        supplier_id: item.supplierId
                    })),
                updatedById: formData.updatedById,
                reason: formData.reason,
                document_no: formData.document_no,
                revision_no: formData.revision_no,
                rohs_reach_compliance: formData.rohs_reach_compliance,
                document_date: formData.document_date
            };

            await axios.post(Constants.CREATE_BOM, bomPayload, config);
            toast.success("BOM Approved successfully!");
            navigate("/admin/bom");
        } catch (error: any) {
            toast.error("Something went wrong ")
        } finally {
            setIsSubmitting(false);
        }
    };

    // handle Reviwe
    const handleReview = async (_e: React.MouseEvent<HTMLButtonElement>) => {
        setFormErrors({});

        try {
            setIsSubmitting(true);

            const config = {
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                }
            };
            const bomPayload = {
                final_good: productData?._id,
                raw_materials: invoiceFormData.items
                    .filter(item => item.id && item.qty)
                    .map(item => ({
                        material_id: item.id,
                        quantity: item.qty,
                        supplier_id: item.supplierId
                    })),
                updatedById: formData.updatedById,
                reason: formData.reason,
                document_no: formData.document_no,
                revision_no: formData.revision_no,
                rohs_reach_compliance: formData.rohs_reach_compliance,
                document_date: formData.document_date
            };

            await axios.post(Constants.REVIEW_BOM, bomPayload, config);
            toast.success("BOM reviewed successfully!");
            navigate("/admin/bom-review");
        } catch (error: any) {
            toast.error("Something went wrong");
        } finally {
            setIsSubmitting(false);
        }
    };

    // //handleApprove
    // const handleApprove = async (_e: React.MouseEvent<HTMLButtonElement>) => {
    //     setFormErrors({});

    //     try {
    //         setIsSubmitting(true);

    //         const config = {
    //             headers: {
    //                 Authorization: `Bearer ${token}`,
    //                 "Content-Type": "application/json"
    //             }
    //         };
    //         const bomPayload = {
    //             final_good: productData?._id,
    //             raw_materials: invoiceFormData.items
    //                 .filter(item => item.id && item.qty)
    //                 .map(item => ({
    //                     material_id: item.id,
    //                     quantity: item.qty,
    //                     supplier_id: item.supplierId
    //                 })),
    //             updatedById: formData.updatedById,
    //             reason: formData.reason,
    //             document_no: formData.document_no,
    //             document_date: formData.document_date
    //         };

    //         await axios.post(Constants.APPROVE_BOM, bomPayload, config);
    //         toast.success("BOM approved successfully!");
    //         navigate("/admin/bom");
    //     } catch (error: any) {
    //         toast.error("Something went wrong");
    //     } finally {
    //         setIsSubmitting(false);
    //     }
    // };

    // In the useEffect that loads BOM data:
    useEffect(() => {
        if (bomData?.raw_materials?.length > 0) {
            const bomItems: ProductItem[] = bomData.raw_materials.map((mat: any) => ({
                id: mat.material_id._id,
                name: mat.material_id.name,
                unit: mat.material_id.unit || '',
                qty: mat.quantity || 1,
                rate: mat.material_id.selling_price || 0,
                discount: 0,
                tax: 0,
                amount: (mat.quantity || 1) * (mat.material_id.selling_price || 0),
                supplierId: mat.supplier_id || mat.material_id.supplier?.id || '', // Fallback to material's supplier
                supplierName: mat.supplier || mat.material_id.supplier?.name || '' // Fallback to material's supplier name,

            }));

            setInvoiceFormData(prev => ({
                ...prev,
                items: bomItems
            }));
        }
    }, [bomData]);

    // Add this useEffect in BomReviewForm.tsx to debug
    const handleNewRow = () => {
        const newId = crypto.randomUUID();

        setInvoiceFormData((prev) => ({
            ...prev,
            items: [...prev.items, {
                id: newId,
                name: '',
                unit: '',
                qty: 1,
                rate: 0,
                discount: 0,
                tax: 0,
                amount: 0,
                supplierId: undefined,
                supplierName: ''
            }]
        }));
    }

    const handleNewProductClick = () => {
        // setIsProductModalOpen(true);
    }

    // In BomReviewForm, add logging:
    const handleInLineItemChange = (product: ProductItem, rowId: string) => {
        const updatedProduct = {
            ...product,
            amount: product.qty * product.rate
        };

        setInvoiceFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => {
                if (item.id === rowId) {
                    return updatedProduct;
                }
                return item;
            })
        }));

    };

    const handleEditItem = (_itemToEdit: ProductItem) => {
    };

    const handleFormChange = (field: keyof InvoiceFormData, value: any) => {
        setInvoiceFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleRemoveItem = (itemToRemove: ProductItem) => {
        const newItems = invoiceFormData.items.filter(item => item.id !== itemToRemove.id);
        handleFormChange('items', newItems);
    };

    return (
        <>
            <form onSubmit={handleSubmit} className="space-y-4 bg-white">

                <div className="flex flex-row flex-wrap gap-3 justify-between">
                    {/* Name */}
                    <div className='flex justify-center items-center gap-2'>
                        <label htmlFor="name" className="block text-xl font-medium">Name</label>
                        <input type="text" name="name" id="name" readOnly value={formData.name} onChange={handleInputChange} className="mt-1 block text-black bg-gray-200 p-2 w-full border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600" />
                        {formErrors.name && <p className="text-red-500 text-xs mt-1">{formErrors.name}</p>}
                    </div>
                    <div className='flex flex-row gap-3 justify-center items-center'>
                        <label className="w-max text-xl font-medium whitespace-nowrap">
                            Document Date:
                        </label>
                        <input
                            type="date"
                            name="document_date"
                            id="document_date"
                            value={formData.document_date || ''}
                            onChange={handleInputChange}   // already handles any named field
                            className="mt-1 block text-black bg-gray-200 p-2 w-full border border-gray-200 
                   rounded-md focus:outline-none focus:ring-1 focus:ring-purple-600 
                   focus:border-purple-600"
                        />
                    </div>

                    <div className='flex flex-row gap-3 justify-center items-center'>
                        <label className="w-max text-xl font-medium whitespace-nowrap">
                            Document No:
                        </label>
                        <input
                            type="text"
                            name="document_no"
                            id="document_no"
                            value={formData.document_no || ''}
                            onChange={handleInputChange}
                            placeholder="Enter document number..."
                            className="mt-1 block text-black bg-gray-200 p-2 w-full border border-gray-200 
                                       rounded-md focus:outline-none focus:ring-1 focus:ring-purple-600 
                                       focus:border-purple-600"
                        />
                    </div>

                    <div className='flex flex-row gap-3 justify-center items-center'>
                        <label className="w-max text-xl font-medium whitespace-nowrap">
                            Revision No:
                        </label>
                        <input
                            type="text"
                            name="revision_no"
                            id="revision_no"
                            value={formData.revision_no || ''}
                            onChange={handleInputChange}
                            placeholder="Enter revision number..."
                            className="mt-1 block text-black bg-gray-200 p-2 w-full border border-gray-200
                                       rounded-md focus:outline-none focus:ring-1 focus:ring-purple-600
                                       focus:border-purple-600"
                        />
                    </div>

                    <div className='flex flex-row gap-3 justify-center items-center'>
                        <label className="w-max text-xl font-medium whitespace-nowrap">
                            ROHS / REACH Compliance:
                        </label>
                        <label className="flex items-center gap-1">
                            <input
                                type="radio"
                                name="rohs_reach_compliance"
                                value="yes"
                                checked={formData.rohs_reach_compliance === true}
                                onChange={() => handleComplianceChange(true)}
                                className="h-4 w-4"
                            />
                            Yes
                        </label>
                        <label className="flex items-center gap-1">
                            <input
                                type="radio"
                                name="rohs_reach_compliance"
                                value="no"
                                checked={formData.rohs_reach_compliance === false}
                                onChange={() => handleComplianceChange(false)}
                                className="h-4 w-4"
                            />
                            No
                        </label>
                    </div>
                </div>

                <div className="bg-white  rounded-lg border border-gray-200 ">
                    <div className="p-4">
                        {/* {formErrors?.items && <span className="text-red-500 text-sm">{formErrors.items}</span>} */}
                        <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                            <thead className="bg-gray-950 text-white">
                                <tr>
                                    <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Name</th>
                                    <th className="p-3 text-left text-sm font-semibold">Unit</th>
                                    <th className="p-3 text-left text-sm font-semibold">Quantity</th>
                                    <th className="p-3 text-left text-sm font-semibold">Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {loadingBom ? (
                                    <tr>
                                        <td colSpan={4} className="p-3 text-center text-gray-500">
                                            Loading BOM data...
                                        </td>
                                    </tr>
                                ) : invoiceFormData.items.length === 0 ? (
                                    <tr className="bg-white text-gray-950">
                                        <td className="p-3 font-medium text-center" colSpan={4}>
                                            No BOM items
                                        </td>
                                    </tr>
                                ) : (
                                    invoiceFormData.items.map((item) => (
                                        <BomTableRow
                                            key={item.id}
                                            item={item}
                                            currencySymbol={systemSettings?.currency.symbol ?? '$'}
                                            onInLineItemChange={(updatedItem) => handleInLineItemChange(updatedItem, item.id)}
                                            onEditItem={handleEditItem}
                                            onDeleteItem={handleRemoveItem}
                                            availableItems={invoiceFormData.items}
                                            addNewProduct={handleNewProductClick}
                                            suppliers={suppliers}
                                        />
                                    ))
                                )}
                            </tbody>
                        </table>

                        {/* Add New Product */}
                        <div className="p-4 flex">
                            <button type='button' onClick={() => handleNewRow()} className="flex items-center text-sm text-purple-600  font-semibold">
                                Add New Row
                            </button>
                        </div>
                    </div>
                </div>

                {/* User */}
                <div className='flex flex-row gap-5'>
                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                            User
                        </label>
                        <AsyncSelect
                            cacheOptions
                            loadOptions={loadUserOptions}
                            defaultOptions
                            value={selectedUser}
                            onChange={handleUserChange}
                            placeholder="Search and select user..."
                            isClearable
                            noOptionsMessage={({ inputValue }) =>
                                inputValue ? "No users found" : "Type to search users"
                            }
                            getOptionLabel={(option) => `${option.firstName} ${option.lastName}`}
                            getOptionValue={(option) => option.updatedById}
                            className="react-select-container w-sm"
                            classNamePrefix="react-select"
                            styles={{
                                control: (base) => ({
                                    ...base,
                                    borderColor: '#d1d5db',
                                    boxShadow: "none",
                                    '&.react-select__control--is-focused': {
                                        borderColor: '#7539ff',
                                        borderWidth: "3px",
                                    },
                                    borderRadius: "8px",
                                    minHeight: "41px",
                                })
                            }}
                        />
                    </div>

                    <div className="flex flex-col w-full">
                        <label htmlFor="reason" className="text-sm font-medium text-gray-700 mb-2">
                            Reason
                        </label>

                        <textarea
                            name="reason"
                            id="reason"
                            onChange={(e) => handleReasonChange(e.target.value)}
                            placeholder="Enter reason..."
                            className="
                                w-full 
                                border border-gray-300 
                                rounded-lg 
                                px-3 py-2 
                                text-sm
                                transition-all duration-200
                                focus:outline-none 
                                focus:ring-2 focus:ring-purple-500 
                                focus:border-purple-500
                                hover:border-gray-400
                                resize-none
                                "
                        />
                    </div>
                </div>


                {/* Reason */}


                {/* --- Action Buttons --- */}
                <div className="flex justify-end space-x-4 pt-6 ">
                    <button type="button" onClick={() => navigate('/admin/bom-review')} className="px-6 py-2 border rounded-md text-gray-700 hover:bg-gray-50">Cancel</button>

                    <button
                        type="button"
                        className={`px-6 py-2 border border-yellow-500 bg-yellow-500 text-white rounded-md  ${bomData?.isApproved ? 'cursor-not-allowed opacity-50' : 'hover:bg-yellow-600'}`}
                        onClick={handleReview}
                        disabled={bomData?.isApproved}  // Disable if already approved
                    >
                        Review
                    </button>
                    {/* <button
                        type="button"
                        className={"px-6 py-2 bg-green-500 text-white rounded-md" + (bomData?.isApproved ? ' cursor-not-allowed opacity-50' : ' hover:bg-green-600')}
                        onClick={handleApprove}
                        disabled={bomData?.isApproved}  // Disable if already approved
                    >
                        Approve
                    </button> */}
                    <SubmitButton isDisabled={isSubmitting || bomData?.isApproved} isLoading={isSubmitting} mode={isEditMode ? 'edit' : 'create'} />
                </div>
            </form >

        </>
    );
}