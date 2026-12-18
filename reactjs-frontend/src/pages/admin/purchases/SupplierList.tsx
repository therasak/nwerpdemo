import { useEffect, useState, type FC } from 'react';
import Modal from '@components/admin/Modal';
import { CirclePlusIcon, DownloadIcon, Edit, Eye, Image, Trash2Icon } from 'lucide-react';
import RowRadioButtonsGroup from '@components/admin/RowRadioButtonsGroup';
import Constants from '@constants/api';
import axios, { AxiosError } from 'axios';
import { toast } from 'react-toastify';
import { useSelector } from 'react-redux';
import type { RootState } from '@store/index';
import Table from '@components/admin/Table';
import TableRow from '@components/admin/TableRow';
import { useSearchParams } from 'react-router-dom';
import PaginationWrapper from '@components/admin/PaginationWrapper';
import DeleteConfirmationModal from '@components/admin/DeleteConfirmationModal';
import type { PermissionAction } from '@models/permissions';
import { hasPermission } from '@utils/hasPermission';
import LoaderSpinner from '@components/admin/LoaderSpinner';
import useDateFormatter from '@hooks/useDateFormatter';
import ProfileCard from '@components/admin/ProfileImage';
import SubmitButton from '@components/admin/SubmitButton';
import { format as formatDateFn } from 'date-fns';
import AsyncSelect from "react-select/async";
import { useCurrencyFormatter } from '@hooks/useCurrencyFormatter';

interface Currency {
    id: string;
    name: string;
    code: string;
    symbol: string;
    status: boolean;
    amount: number;
    isDefault: boolean;
}

interface CurrencyOption {
    value: string;
    label: string;
    currency: Currency;
}

interface SupplierFormData {
    id?: string;
    supplier_name: string;
    supplier_email: string;
    supplier_phone: string;
    supplier_address: string,
    supplier_gst: string,
    fc_id: string,
    category: string;
    commodity: string;
    contact_person: string;
    balance?: number;
    balance_type?: 'credit' | 'debit' | '';
    profileImage?: File | null;
    profile_image_preview_url?: string;
    profile_image_removed?: boolean;
    currencyId?: string;
}

interface Supplier {
    id: string;
    supplier_name: string;
    supplier_email: string;
    supplier_phone: string;
    supplier_gst: string;
    fc_id: string;
    category: string;
    commodity: string;
    contact_person: string;
    balance: number;
    balance_type: 'credit' | 'debit' | '';
    profileImage: string;
    createdAt: string;
    closing_balance: number | null;
    currency?: Currency;
}

interface SupplierPagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const SupplierList: FC = () => {
    const { token, user } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const { format } = useCurrencyFormatter();

    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [isEditMode, setIsEditMode] = useState<boolean>(false);

    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [itemToDelete, setItemToDelete] = useState<any>({});

    const [showViewModal, setShowViewModal] = useState(false);
    const [viewSupplier, setViewSupplier] = useState<Supplier | null>(null);

    const [showModal, setShowModal] = useState<boolean>(false);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);
    const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);

    const [searchParams, setSearchParams] = useSearchParams();
    const [pagination, setPagination] = useState<SupplierPagination>({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);

    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);

    const { formatDate } = useDateFormatter();
    const [formData, setformData] = useState<SupplierFormData>({
        supplier_name: '',
        supplier_email: '',
        supplier_phone: '',
        supplier_address: '',
        supplier_gst: '',
        fc_id: '',
        category: '',
        commodity: '',
        contact_person: '',
        balance: 0,
        balance_type: 'credit',
        profileImage: null,
        profile_image_preview_url: '',
        profile_image_removed: false
    });
    const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});

    // const [currencies, setCurrencies] = useState<Currency[]>([]);
    const [selectedCurrencyOption, setSelectedCurrencyOption] = useState<CurrencyOption | null>(null);

    useEffect(() => {
        if (selectedCurrencyOption?.value) {
            setformData(prev => ({
                ...prev,
                currencyId: selectedCurrencyOption.value
            }));
        }
    }, [selectedCurrencyOption]);

    const loadCurrencyOptions = async (inputValue: string): Promise<CurrencyOption[]> => {
        if (!token) return [];

        try {
            const response = await axios.get(Constants.GET_CURRENCIES_URL, {
                params: {
                    search: inputValue,
                    limit: 20,
                    page: 1,
                    status: true
                },
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const currenciesData = response.data.data.currencies || [];

            return currenciesData.map((currency: any) => ({
                value: currency.id,
                label: `${currency.name} (${currency.code}) - ${currency.symbol}`,
                currency: currency
            }));
        } catch (error) {
            console.error("Error fetching currencies:", error);
            toast.error("Failed to fetch currencies.");
            return [];
        }
    };

    // Add useEffect to fetch default currency when modal opens
    useEffect(() => {
        if (isEditMode || !showModal) return;

        const fetchDefaultCurrency = async () => {
            try {
                const response = await axios.get(Constants.GET_CURRENCIES_URL, {
                    params: { isDefault: true },
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                const currenciesData = response.data.data.currencies || [];
                const defaultCurrency = currenciesData.find((c: Currency) => c.isDefault);

                if (defaultCurrency) {
                    const defaultOption: CurrencyOption = {
                        value: defaultCurrency.id,
                        label: `${defaultCurrency.name} (${defaultCurrency.code}) - ${defaultCurrency.symbol}`,
                        currency: defaultCurrency
                    };

                    setSelectedCurrencyOption(defaultOption);

                    setformData(prev => ({
                        ...prev,
                        currencyId: defaultCurrency.id
                    }));
                }
            } catch (error) {
                console.error("Error fetching default currency:", error);
            }
        };

        fetchDefaultCurrency();
    }, [token, showModal, isEditMode]);

    // Handle currency selection
    const handleCurrencySelect = (option: CurrencyOption | null) => {
        setSelectedCurrencyOption(option);
        setformData(prev => ({
            ...prev,
            currencyId: option?.value || ''
        }));
    };

    const tableActions = [
        {
            label: 'Edit',
            icon: <Edit size={14} />,
            onClick: (item: any) => { handleEditClick(item) }
        },
        {
            label: 'View',
            icon: <Eye size={14} />, // import from lucide-react
            onClick: (item: any) => handleViewClick(item)
        },
        {
            label: 'Report',
            icon: <DownloadIcon size={14} />,
            onClick: (item: any) => {
                setSelectedSupplier(item);
                setShowInlineConfirm(true);
            }
        },
        {
            label: 'Delete',
            icon: <Trash2Icon size={14} />,
            onClick: (item: any) => { handleDeleteClick(item) }
        },
    ]

    const tableHeaders = [
        '#',
        'Supplier',
        'Phone',
        'GST',
        'ID',
        // 'Category',
        // 'Commodity',
        // 'Contact Person',
        'Created On',
        // 'Closing Balance',
        'Balance',
        'Action'
    ];
    const restrictedActions = ["edit", "delete"];
    const allowedActions = tableActions.filter((action) => {
        const actionKey = action.label.toLowerCase() as PermissionAction;

        if (!restrictedActions.includes(actionKey)) {
            return true;
        }

        return hasPermission(permissions, "suppliers", actionKey);
    })
    if (allowedActions.length === 0) {
        tableHeaders.pop();
    }

    const handleEditClick = (item: any) => {
        const editFormData = {
            ...item,
            profile_image_preview_url: item.profileImage,
            profile_image_removed: false,
            currencyId: item.currencyId || item.currency?.id || ''  // Get from either field
        };
        setformData(editFormData);

        // Use currency data directly from the supplier object (already populated by backend)
        if (item.currency) {
            const currencyOption = {
                value: item.currency.id,
                label: `${item.currency.name} (${item.currency.code}) - ${item.currency.symbol}`,
                currency: item.currency
            };

            setSelectedCurrencyOption(currencyOption);
        }

        setIsEditMode(true);
        setShowModal(true);
    }

    const handleViewClick = (item: Supplier) => {
        setViewSupplier(item);
        setShowViewModal(true);
    };

    const handleDeleteClick = (supplier: any) => {
        setItemToDelete(supplier);
        setShowDeleteModal(true);
    }

    const confirmDelete = async () => {
        if (!itemToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_SUPPLIER_URL}/${itemToDelete.id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Supplier deleted successfully');
            fetchSuppliers();
            setShowDeleteModal(false);
            setItemToDelete(null);
        } catch (error) {
            console.error('Failed to delete supplier:', error);
            toast.error('Failed to delete supplier.');
        } finally {
            setIsDeleting(false);
        }
    }

    const handleSearch = (keyword: string) => {
        setSearchParams({
            search: keyword,
            limit: String(limit),
            page: '1',
        });
    }

    const handlePageLengthChange = (limit: number) => {
        setSearchParams({
            search,
            limit: String(limit),
            page: '1'
        });
    }

    const handlePageChange = (page: number) => {
        setSearchParams({
            search: search || '',
            limit: limit ? String(limit) : '10',
            page: String(page)
        });
    }

    useEffect(() => {
        fetchSuppliers(search, limit, page);
    }, [search, limit, page]);

    const fetchSuppliers = async (
        search?: string,
        limit?: number,
        page?: number
    ) => {

        try {
            setIsLoading(true);
            const params: any = { search, limit, page };

            const response = await axios.get(Constants.GET_SUPPLIERS_URL, {
                params,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            setSuppliers(response.data.data.suppliers);
            setPagination(response.data.data.pagination);
        } catch (error) {
            console.error("Error fetching suppliers:", error);
            toast.error("Failed to fetch suppliers.");
        } finally {
            setIsLoading(false);
        }
    }

    const validateSupplierForm = () => {
        const newErrors: { [key: string]: string } = {};
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        // const phoneRegex = /^[0-9]{10,15}$/;

        // Name
        if (!formData.supplier_name) {
            newErrors.supplier_name = 'Supplier name is required';
        } else if (formData.supplier_name.length < 3) {
            newErrors.supplier_name = 'Supplier name must be at least 3 characters';
        } else if (formData.supplier_name.length > 50) {
            newErrors.supplier_name = 'Supplier name must be less than 50 characters';
        }

        // Email
        if (!formData.supplier_email) {
            newErrors.supplier_email = 'Supplier email is required';
        } else if (!emailRegex.test(formData.supplier_email)) {
            newErrors.supplier_email = 'Supplier email is invalid';
        }

        // Phone
        if (!formData.supplier_phone) {
            newErrors.supplier_phone = 'Supplier phone is required';
        } else if (formData.supplier_phone.trim().length < 5) {
            newErrors.supplier_phone = 'Phone must be at least 5 characters';
        }

        const currencyId = selectedCurrencyOption?.value || formData.currencyId;
        if (!currencyId) {
            newErrors.currencyId = 'Currency is required';
        }

        if (!formData.category) {
            newErrors.category = 'Category is required';
        }

        // Balance type
        if (formData.balance && formData.balance < 0) {
            newErrors.balance = 'Balance must be greater than 0';
        } else if (formData.balance && formData.balance > 0 && formData.balance_type === '') {
            newErrors.balance_type = 'Balance type is required';
        }

        setFormErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!validateSupplierForm()) return;

        if (!selectedCurrencyOption?.value && !formData.currencyId) {
            toast.error("Currency not loaded. Please wait or select manually.");
            return;
        }
        
        try {
            setIsSubmitting(true);

            const data = new FormData();

            data.append('supplier_name', formData.supplier_name);
            data.append('supplier_email', formData.supplier_email);
            data.append('supplier_phone', formData.supplier_phone);
            data.append('supplier_address', formData.supplier_address);
            data.append('supplier_gst', formData.supplier_gst);
            data.append('fc_id', formData.fc_id);
            data.append('category', formData.category);
            data.append('commodity', formData.commodity);
            data.append('contact_person', formData.contact_person);
            data.append('balance', String(formData.balance));
            data.append('balance_type', formData.balance_type ?? 'credit');
            data.append('userId', user?.id || '');
            data.append('currencyId', selectedCurrencyOption?.value || formData.currencyId || '');

            if (formData.profileImage instanceof File) {
                data.append('profileImage', formData.profileImage);
            }

            if (formData.profile_image_removed) {
                data.append('profile_image_removed', 'true');
            }

            if (isEditMode) {

                await axios.put(`${Constants.UPDATE_SUPPLIER_URL}/${formData.id}`, data, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'multipart/form-data'
                    }
                });
                toast.success('Supplier updated successfully');
            } else {
                await axios.post(Constants.CREATE_SUPPLIER_URL, data, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'multipart/form-data'
                    }
                });
                toast.success('Supplier created successfully');
            }
            fetchSuppliers(search, limit, page);
            setShowModal(false);
        } catch (error: any | AxiosError) {
            setFormErrors(error?.response?.data?.errors || {});
            toast.error('Something went wrong');
        } finally {
            setIsSubmitting(false);
        }
    }

    const handleImageDelete = () => {
        setformData({
            ...formData,
            profileImage: null,
            profile_image_preview_url: '',
            profile_image_removed: true
        })
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setformData({
                ...formData,
                profileImage: file,
                profile_image_preview_url: URL.createObjectURL(file)
            })
        }
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        if (name === 'balance') {
            //allow only numbers
            const numericValue = value.replace(/[^0-9]/g, '');
            setformData({
                ...formData,
                [name]: numericValue ? Number(numericValue) : 0
            });
        } else if (name === 'supplier_email') {
            // Convert email to lowercase
            setformData({
                ...formData,
                [name]: value.toLowerCase()
            });
        } else {
            setformData({
                ...formData,
                [name]: value
            })
        }
    }

    const downloadSupplierPurchasesReport = async (supplierId: string, supplierName: string) => {
        let toastId: any;
        try {
            setIsDownloading(true);
            toastId = toast.loading('Generating report...');

            const params: any = {
                vendorId: supplierId,
            };

            const response = await axios.get(Constants.GET_SUPPLIER_DOWNLOAD_REPORT_URL, {
                params,
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                },
                responseType: 'blob' // Important for file download
            });

            // Create download link
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;

            // Set filename from Content-Disposition header or use default
            const contentDisposition = response.headers['content-disposition'];
            let filename = `supplier-purchases-${supplierName}-${formatDateFn(new Date(), 'yyyy-MM-dd')}.xlsx`;

            if (contentDisposition) {
                const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
                if (filenameMatch && filenameMatch[1]) {
                    filename = filenameMatch[1].replace(/['"]/g, '');
                }
            }

            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);

            // Update toast
            toast.update(toastId, {
                render: 'Report downloaded successfully',
                type: 'success',
                isLoading: false,
                autoClose: 3000
            });
            setIsDownloading(false);

        } catch (error: any) {
            console.error('Failed to download report:', error);
            setIsDownloading(false);

            let errorMessage = 'Failed to download report';

            // Handle error response (might be JSON error message)
            if (error.response?.data instanceof Blob) {
                const text = await error.response.data.text();
                try {
                    const errorData = JSON.parse(text);
                    errorMessage = errorData.message || errorMessage;
                } catch {
                    toast.error('Failed to download report');
                }
            } else {
                errorMessage = error.response?.data?.message || errorMessage;
            }

            toast.update(toastId, {
                render: errorMessage,
                type: 'error',
                isLoading: false,
                autoClose: 3000
            });
        }
    };

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Supplier</h1>
                {hasPermission(permissions, 'suppliers', 'create') &&
                    <button
                        onClick={() => {
                            setShowModal(true);
                            setFormErrors({});
                            setformData({
                                supplier_name: '',
                                supplier_email: '',
                                supplier_phone: '',
                                supplier_address: '',
                                supplier_gst: '',
                                fc_id: '',
                                category: '',
                                commodity: '',
                                contact_person: '',
                                balance: 0,
                                balance_type: 'credit',
                                profileImage: null,
                                profile_image_preview_url: '',
                            });
                            setSelectedCurrencyOption(null);
                            setIsEditMode(false);
                            setShowDeleteModal(false);
                        }}
                        className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <CirclePlusIcon size={14} /> New Supplier
                    </button>
                }
            </div>
            {/* Search Input & PageLength */}
            <div className="flex justify-between items-center">
                <input
                    type="text"
                    placeholder="Search..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                />

                <select
                    value={limit}
                    onChange={(e) => handlePageLengthChange(Number(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                >
                    {[10, 25, 50].map((num) => (
                        <option className="text-gray-950 " key={num} value={num}>{num} / page</option>
                    ))}
                </select>
            </div>
            <Table headers={tableHeaders}>
                {!isLoading && suppliers && suppliers.map((supplier, index) => (
                    <TableRow
                        key={supplier.id}
                        index={index + 1}
                        row={supplier}
                        columns={[
                            <ProfileCard
                                name={supplier.supplier_name}
                                imageUrl={supplier.profileImage}
                                // email={supplier.supplier_email}
                            />,
                            supplier.supplier_phone,
                            supplier.supplier_gst || '---',
                            supplier.fc_id || '---',
                            // supplier.category || '---',
                            // supplier.commodity || '---',
                            // supplier.contact_person || '---',
                            formatDate(supplier.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                            `${supplier?.currency?.symbol || ''}${format(supplier.balance || 0)}`
                        ]}
                        actions={allowedActions.length > 0 ? allowedActions : undefined}
                    />
                ))}
                {!isLoading && suppliers.length === 0 && (
                    <tr>
                        <td colSpan={6} className="text-center py-4 font-semibold">No Suppliers Found</td>
                    </tr>
                )}

                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={7}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            <PaginationWrapper
                count={pagination.totalPages}
                page={page}
                from={from}
                to={to}
                total={pagination.total}
                onChange={(_, newPage) => handlePageChange(newPage)}
                paginationVariant="outlined"
                paginationShape="rounded"
            />
            <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={isEditMode ? 'Update Supplier' : 'Create Supplier'} size='4xl'>
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="flex items-start gap-4 mb-4">
                        {/* Image Preview or Default */}
                        <div className="relative w-20 h-20 border border-gray-300 rounded-md flex items-center justify-center overflow-hidden bg-white">
                            {formData.profile_image_preview_url ? (
                                <img
                                    src={formData.profile_image_preview_url}
                                    alt="Preview"
                                    className="w-full h-full object-cover rounded"
                                />
                            ) : (
                                <span className="text-xl text-gray-400"><Image /></span>
                            )}

                            {/* Delete Button on Preview */}
                            {formData.profile_image_preview_url && (
                                <button
                                    type="button"
                                    className="absolute top-0 -right-px bg-white border border-red-500 text-white rounded-full p-1 shadow-md hover:bg-red-500 hover:border-white transition duration-200"
                                    onClick={handleImageDelete}
                                    title="Remove Image"
                                >
                                    <Trash2Icon size={14} className="text-red-500 hover:text-white cursor-pointer" />
                                </button>
                            )}
                        </div>

                        {/* Upload Button and Note */}
                        <div>
                            <label htmlFor="imageUpload">
                                <input
                                    type="file"
                                    accept="image/png, image/jpeg"
                                    onChange={handleFileChange}
                                    className="hidden"
                                    id="imageUpload"
                                />
                                <span className="inline-flex items-center bg-purple-600 hover:bg-gray-950 text-white text-sm px-4 py-2 rounded-md transition duration-200 cursor-pointer">
                                    <Image size={16} className="mr-2" />
                                    Upload Image
                                </span>

                            </label>
                            <p className="text-xs text-gray-500 mt-1">JPG or PNG format, not exceeding 5MB.</p>
                        </div>
                    </div>


                    {/* Name */}
                    <div>
                        <label className="block font-medium text-sm text-gray-700 ">
                            Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            name="supplier_name"
                            value={formData.supplier_name}
                            onChange={handleChange}
                            type="text"
                            placeholder="Enter Name"
                            className="border border-gray-300 rounded-md px-4 py-2 w-full   text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-none"
                        />
                        {formErrors.supplier_name && <p className="text-red-500 text-xs mt-1">{formErrors.supplier_name}</p>}
                    </div>

                    {/* Email & Phone */}
                    <div className="flex gap-4">
                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700 ">
                                Email <span className="text-red-500">*</span>
                            </label>
                            <input
                                name="supplier_email"
                                value={formData.supplier_email}
                                onChange={handleChange}
                                type="email"
                                placeholder="Enter Email Address"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-none"
                            />
                            {formErrors.supplier_email && <p className="text-red-500 text-xs mt-1">{formErrors.supplier_email}</p>}
                        </div>
                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700 ">
                                Phone Number <span className="text-red-500">*</span>
                            </label>
                            <input
                                name="supplier_phone"
                                value={formData.supplier_phone}
                                onChange={handleChange}
                                type="text"
                                inputMode='numeric'
                                maxLength={15}
                                placeholder="Enter Phone Number"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-none"
                            />
                            {formErrors.supplier_phone && <p className="text-red-500 text-xs mt-1">{formErrors.supplier_phone}</p>}
                        </div>
                    </div>

                    {/* Address & GST */}
                    <div className="flex gap-4">
                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700 ">
                                Address <span className="text-red-500">*</span>
                            </label>
                            <input
                                name="supplier_address"
                                value={formData.supplier_address}
                                onChange={handleChange}
                                type="text"
                                placeholder="Enter Address"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-none"
                            />
                            {formErrors.supplier_address && <p className="text-red-500 text-xs mt-1">{formErrors.supplier_address}</p>}
                        </div>
                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700 ">
                                GST Number
                            </label>
                            <input
                                name="supplier_gst"
                                value={formData.supplier_gst}
                                onChange={handleChange}
                                type="text"
                                maxLength={15}
                                placeholder="Enter GST Number"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-none"
                            />
                        </div>
                    </div>

                    {/* FC ID & Balance */}
                    <div className='flex gap-4'>
                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700 ">
                                ID
                            </label>
                            <input
                                name="fc_id"
                                value={formData.fc_id}
                                onChange={handleChange}
                                type="text"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-none"
                            />
                        </div>
                        <div className='flex-1'>
                            <label className="block font-medium text-sm text-gray-700 ">Balance</label>
                            <input
                                name="balance"
                                value={formData.balance}
                                onChange={handleChange}
                                type="text"
                                maxLength={10}
                                placeholder="Enter Balance Amount"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-none"
                            />
                            {formErrors.balance && <p className="text-red-500 text-xs mt-1">{formErrors.balance}</p>}
                        </div>
                    </div>

                    {/* Currency Selection & Category Dropdown */}
                    <div className='flex gap-4'>
                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700">
                                Currency <span className="text-red-500">*</span>
                            </label>
                            <AsyncSelect
                                cacheOptions
                                loadOptions={loadCurrencyOptions}
                                defaultOptions
                                value={selectedCurrencyOption}
                                onChange={handleCurrencySelect}
                                placeholder="Search and select currency..."
                                isClearable={false}
                                noOptionsMessage={({ inputValue }) =>
                                    inputValue ? "No currencies found" : "Type to search currencies"
                                }
                                getOptionLabel={(option: CurrencyOption) => option.label}
                                getOptionValue={(option: CurrencyOption) => option.value}
                                className="react-select-container"
                                classNamePrefix="react-select"
                                styles={{
                                    control: (base) => ({
                                        ...base,
                                        borderColor: '#d1d5db',
                                        boxShadow: "none",
                                        '&:hover': {
                                            borderColor: '#7539ff',
                                        },
                                        '&.react-select__control--is-focused': {
                                            borderColor: '#7539ff',
                                            borderWidth: "2px",
                                            boxShadow: "none",
                                        },
                                        borderRadius: "8px",
                                        minHeight: "41px",
                                    }),
                                    option: (base, state) => ({
                                        ...base,
                                        backgroundColor: state.isSelected ? '#7539ff' : state.isFocused ? '#f3f0ff' : 'white',
                                        color: state.isSelected ? 'white' : '#374151',
                                        cursor: 'pointer',
                                        '&:active': {
                                            backgroundColor: state.isSelected ? '#7539ff' : '#e9e3ff',
                                        },
                                    }),
                                }}
                            />
                            {formErrors?.currencyId && (
                                <p className="text-red-500 text-xs mt-1">{formErrors.currencyId}</p>
                            )}
                        </div>

                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700">
                                Category <span className="text-red-500">*</span>
                            </label>
                            <select
                                name="category"
                                value={formData.category}
                                onChange={handleChange}
                                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950"
                            >
                                <option value="">Select Category</option>
                                <option value="Trader">Trader</option>
                                <option value="Manufacturer">Manufacturer</option>
                                <option value="Authorized Distributor">Authorized Distributor</option>
                            </select>
                        </div>
                    </div>

                    {/* Commodity & Contact Person */}
                    <div className="flex gap-4">
                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700">
                                Commodity
                            </label>
                            <input
                                name="commodity"
                                value={formData.commodity}
                                onChange={handleChange}
                                type="text"
                                placeholder="Enter Commodity"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950"
                            />
                        </div>
                        <div className="flex-1">
                            <label className="block font-medium text-sm text-gray-700">
                                Contact Person
                            </label>
                            <input
                                name="contact_person"
                                value={formData.contact_person}
                                onChange={handleChange}
                                type="text"
                                placeholder="Enter Contact Person"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950"
                            />
                        </div>
                    </div>

                    {/* Balance Type */}
                    <div>
                        <label htmlFor="balance_type" className="block font-medium text-sm text-gray-700  mb-1">Mode</label>
                        <RowRadioButtonsGroup
                            name="balance_type"
                            value={formData.balance_type ? formData.balance_type : 'credit'}
                            onChange={handleChange}
                            options={[{ label: 'Credit', value: 'credit' }, { label: 'Debit', value: 'debit' }]}
                        />
                        {formErrors.balance_type && <p className="text-red-500 text-xs mt-1">{formErrors.balance_type}</p>}
                    </div>

                    {/* Buttons */}
                    <div className="flex justify-end pt-4 gap-2">
                        <button
                            type="button"
                            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 cursor-pointer"
                            onClick={() => setShowModal(false)}
                        >
                            Cancel
                        </button>
                        <SubmitButton isDisabled={isSubmitting} isLoading={isSubmitting} mode={isEditMode ? 'edit' : 'create'} />
                    </div>
                </form>
            </Modal>

            {/* View Modal */}
            {showViewModal && viewSupplier && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                    {/* Overlay */}
                    <div
                        className="absolute inset-0 bg-black/40 backdrop-blur-sm h-screen"
                        onClick={() => setShowViewModal(false)}
                    />

                    {/* Modal Box */}
                    <div className="relative bg-white rounded-lg shadow-xl w-full max-w-2xl p-6 z-10">

                        <h2 className="text-xl font-semibold text-gray-900 mb-4">
                            Supplier Details
                        </h2>

                        <div className="space-y-4 text-gray-800">

                            {/* Profile */}
                            <div className="flex items-center gap-4">
                                <img
                                    src={viewSupplier.profileImage}
                                    alt="profile"
                                    className="w-16 h-16 rounded-full object-cover border"
                                />
                                <div>
                                    <h2 className="text-lg font-semibold">
                                        {viewSupplier.supplier_name}
                                    </h2>
                                    <p className="text-sm text-gray-500">
                                        {viewSupplier.supplier_email}
                                    </p>
                                </div>
                            </div>

                            {/* Details Grid */}
                            <div className="grid grid-cols-2 gap-4 text-sm">

                                <div>
                                    <span className="font-medium">Phone:</span>
                                    <p>{viewSupplier.supplier_phone}</p>
                                </div>

                                <div>
                                    <span className="font-medium">GST:</span>
                                    <p>{viewSupplier.supplier_gst || '---'}</p>
                                </div>

                                <div>
                                    <span className="font-medium">Category:</span>
                                    <p>{viewSupplier.category}</p>
                                </div>

                                <div>
                                    <span className="font-medium">Commodity:</span>
                                    <p>{viewSupplier.commodity || '---'}</p>
                                </div>

                                <div>
                                    <span className="font-medium">Contact Person:</span>
                                    <p>{viewSupplier.contact_person || '---'}</p>
                                </div>

                                <div>
                                    <span className="font-medium">Balance:</span>
                                    <p>
                                        {viewSupplier.currency?.symbol}
                                        {format(viewSupplier.balance || 0)}
                                    </p>
                                </div>

                                <div>
                                    <span className="font-medium">Created On:</span>
                                    <p>
                                        {formatDate(
                                            viewSupplier.createdAt,
                                            systemSettings?.dateFormat.format || 'd-m-Y'
                                        )}
                                    </p>
                                </div>

                                <div>
                                    <span className="font-medium">Balance Type:</span>
                                    <p className="capitalize">
                                        {viewSupplier.balance_type || '---'}
                                    </p>
                                </div>

                            </div>

                            {/* Actions */}
                            <div className="flex justify-end pt-4">
                                <button
                                    onClick={() => setShowViewModal(false)}
                                    className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Confirm Deletion"
                message={`Are you sure you want to delete this supplier? ${itemToDelete?.supplier_name} will be permanently deleted.`}
            >
            </DeleteConfirmationModal>

            {/* Download report modal */}
            <div className="relative">
                {showInlineConfirm && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center">
                        {/* Overlay */}
                        <div
                            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                            onClick={() => setShowInlineConfirm(false)}
                        />
                        {/* Modal Box */}
                        <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md p-5 z-10">
                            <h2 className="text-lg font-semibold text-gray-900 mb-4">
                                Download Report
                            </h2>

                            <p className="text-sm text-gray-600 mb-4">
                                Are you sure you want to download the report for:
                            </p>

                            <div className="bg-gray-100 p-3 rounded-md text-center mb-6">
                                <p className="text-base font-semibold text-gray-900">
                                    {selectedSupplier?.supplier_name}
                                </p>
                                <p className="text-sm text-gray-600">
                                    {selectedSupplier?.supplier_email}
                                </p>
                            </div>
                            {/* Actions */}
                            <div className="flex justify-end gap-3">
                                <button
                                    onClick={() => setShowInlineConfirm(false)}
                                    className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={() => {
                                        if (selectedSupplier) {
                                            downloadSupplierPurchasesReport(
                                                selectedSupplier.id,
                                                selectedSupplier.supplier_name
                                            );
                                        }
                                        setShowInlineConfirm(false);
                                    }}
                                    disabled={isDownloading}
                                    className="px-4 py-2 text-sm bg-purple-600 text-white hover:bg-purple-700 rounded-md flex items-center gap-2"
                                >
                                    <DownloadIcon size={16} />
                                    Confirm
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default SupplierList;