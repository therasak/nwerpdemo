import React, {useEffect, useMemo, useState} from 'react';
import DateInput from '@components/admin/DateInput';
import axios from 'axios';
import Constants from '@constants/api';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import {useDebounce} from '@hooks/useDebounce';
import {toast} from 'react-toastify';
import {useLocation, useNavigate, useParams} from 'react-router-dom';
import SupplierCard from '@components/admin/SupplierCard';
import AdminCard from '@components/admin/AdminCard';
import FullPageLoader from '@components/admin/FullPageLoader';
import SubmitButton from '@components/admin/SubmitButton';
import type {OptionType, SelectedAdmin, SelectedSupplier} from '@models/common';
import type {ProductItem} from '@models/product';
import UserSelect, {type UserOption} from '@components/admin/UserSelect';
import ConfirmationModal from '@components/admin/ConfirmationModal';
import {useCurrencyFormatter} from '@hooks/useCurrencyFormatter';

interface BreakdownItem {
    id: string;
    productId: string;
    productName: string;
    note: string;
    quantity: number;
    traceability: string;
}

interface PurchaseFormData {
    _id: string;
    purchaseId: string;
    purchaseOrderId: string;
    userId: string;
    billFrom: string;
    billTo: string;
    purchaseDate: Date | null;
    status: string;
    billOfEntry: string;
    invoiceNumber: string;
    invoiceDate: Date | null;
    // grnNumber: string;
    grnDate: Date | null;
    items: ProductItem[];
    grnRemarks: string,
    createdById: string;
}

const CreateGrn: React.FC = () => {
    const navigate = useNavigate();
    // Return to the list this page was opened from (GRN or GRN Pendings)
    const listPath = useLocation().pathname.startsWith('/admin/grn-pendings') ? '/admin/grn-pendings' : '/admin/grn';
    const purchaseId = useParams().id || '';
    const {token, user} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const isAdmin = user?.user_type === 1;
    const [_adminUsers, setAdminUsers] = useState<OptionType[]>([]);
    const [_suppliers, setSuppliers] = useState<OptionType[]>([]);
    const [supplierSearchInput, _setSupplierSearchInput] = useState<string>('');
    const debouncedSupplierSearchTerm = useDebounce(supplierSearchInput, 500);

    const [selectedAdmin, setSelectedAdmin] = useState<OptionType | null>(null);
    const [selectedSupplier, setSelectedSupplier] = useState<OptionType | null>(null);
    const [companyDetails, setCompanyDetails] = useState<SelectedAdmin | null>(null);
    const [supplierDetails, setSupplierDetails] = useState<SelectedSupplier | null>(null);
    const [purchaseFormData, setPurchaseFormData] = useState<PurchaseFormData>({
        _id: '',
        userId: user?.id || '',
        purchaseId: '',
        purchaseOrderId: '',
        billFrom: '',
        billTo: '',
        purchaseDate: null,
        status: '',
        billOfEntry: '',
        invoiceNumber: '',
        invoiceDate: new Date(),
        // grnNumber: '',
        grnDate: new Date(),
        items: [],
        grnRemarks: '',
        createdById: user?.id || '',
    });

    console.log("user",user)

    // State for breakdown items
    const [breakdownItems, setBreakdownItems] = useState<BreakdownItem[]>([]);

    const [showConfirmModal, setShowConfirmModal] = useState(false);

    const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});
    const [isFetching, setIsFetching] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

    const [nextGRN, setNextGRN] = useState("")

    // Totals summary state
    const [packingForwardingCharge, setPackingForwardingCharge] = useState<number>(0);
    const [roundOffType, setRoundOffType] = useState<'plus' | 'minus'>('plus');
    const [roundOffValue, setRoundOffValue] = useState<number>(0);

    const {format} = useCurrencyFormatter();

    useEffect(() => {
        fetchAdminUsers();
        if (purchaseId) {
            fetchPurchaseForGrn();
        }

        const fetchNextId = async () => {
            const res = await axios.get(`${Constants.GET_NEXT_DOC_ID}/GRN`,
                {
                    headers: {'Authorization': `Bearer ${token}`}
                }
            );
            setNextGRN(res.data.data.id);
        };

        fetchNextId()
    }, [purchaseId]);

    const fetchPurchaseForGrn = async () => {
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_PURCHASE_FOR_GRN_URL}/${purchaseId}`, {
                headers: {'Authorization': `Bearer ${token}`},
            });

            const data = response.data.data;

            if (data) {
                // Set billFrom (admin)
                if (data.billFrom) {
                    let _admin = {id: data.billFrom.id, name: data.billFrom.name};
                    handleAdminChange(_admin);
                }

                // Set billTo (supplier/vendor)
                if (data.billTo) {
                    let _supplier = {id: data.billTo.id, name: data.billTo.supplier_name};
                    handleSupplierChange(_supplier);
                }



                // Prepare items - invoice qty should be the remaining qty
                const itemsWithDefaults = data.items.map((item: any) => {
                    const baseQty = item.remainingQty || 0;
                    const baseAmount = baseQty * (item.rate || 0);

                    // sum all tax rates from breakdown (SGST + CGST, or IGST alone, etc.) - purely for display
                    const totalTaxPercent = (item.taxBreakdown || []).reduce(
                        (sum: number, tax: any) => sum + (tax.rate || 0),
                        0
                    );

                    return {
                        id: item.id,
                        name: item.name,
                        unit: item.unit,
                        code: item.code,
                        qty: baseQty,
                        qtyReceived: baseQty,
                        rate: item.rate || 0,
                        amount: baseAmount,           // item total = rate * qty only
                        originalQty: item.originalQty,
                        receivedQty: item.receivedQty || 0,
                        remainingQty: item.remainingQty || 0,
                        taxPercent: totalTaxPercent,  // optional, handy if you want to display "18%" in the row
                        taxBreakdown: item.taxBreakdown || [], // tax names/rates as given by the purchase - not editable here
                    };
                });

                setPurchaseFormData(prev => ({
                    ...prev,
                    _id: '', // New GRN, so no ID
                    purchaseId: data.id,
                    purchaseOrderId: data.purchaseOrderId,
                    // grnNumber: data.grnNumber,
                    userId: user?.id || '',
                    billFrom: data.billFrom?.id || '',
                    billTo: data.billTo?.id || '',
                    purchaseDate: isAdmin ? (data.purchaseDate ? new Date(data.purchaseDate) : null) : new Date(),
                    status: 'pending', // New GRN starts as pending
                    items: itemsWithDefaults,
                    currencyId: data.currencyId._id
                }));

                // Initialize breakdown with one row for each product
                const initialBreakdown: BreakdownItem[] = [];
                itemsWithDefaults.forEach((item: any) => {
                    if (item.remainingQty > 0) {
                        initialBreakdown.push({
                            id: `${item.id}-${Date.now()}-${Math.random()}`,
                            productId: item.id,
                            productName: item.name,
                            note: '',
                            quantity: item.remainingQty,
                            traceability: ''
                        });
                    }
                });
                setBreakdownItems(initialBreakdown);
            }
        } catch (error) {
            console.error('Error fetching purchase for GRN:', error);
            toast.error('Failed to load purchase details');
        } finally {
            setIsFetching(false);
        }
    };

    // Handle user selection change
    const handleUserChange = (selectedOption: UserOption | null) => {
        setSelectedUser(selectedOption);
        setPurchaseFormData(prev => ({
            ...prev,
            createdById: selectedOption?.id || user?.id || user?._id || '',
        }));
    };

    useEffect(() => {
        if (!isAdmin) {
            setPurchaseFormData(prev => ({...prev, grnDate: new Date()}));
        }
    }, [isAdmin]);

    useEffect(() => {
        if (user && !selectedUser) {
            const currentUser: UserOption = {
                id: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };
            setSelectedUser(currentUser);
            setPurchaseFormData(prev => ({
                ...prev,
                createdById: user._id || user.id,
            }));
        }
    }, [user]);

    const handleAdminChange = async (user: OptionType) => {
        setSelectedAdmin(user);
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_COMPANY_SETTINGS_URL}/${user.id}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            //set billFrom to prev formData
            setPurchaseFormData(prev => ({...prev, billFrom: user.id}));
            setCompanyDetails(response.data.data);
        } catch (error) {
            setCompanyDetails(null);
            setSelectedAdmin(null);
            setPurchaseFormData(prev => ({...prev, billFrom: ''}));
        } finally {
            setIsFetching(false);
        }
    };

    const handleSupplierChange = async (user: OptionType) => {
        setSelectedSupplier(user);
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_SUPPLIER_BY_ID_URL}/${user.id}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            //set billTo to prev formData
            setPurchaseFormData(prev => ({...prev, billTo: user.id}));
            setSupplierDetails(response.data.data);
        } catch (error) {
            setSupplierDetails(null);
            setSelectedSupplier(null);
            setPurchaseFormData(prev => ({...prev, billTo: ''}));
        } finally {
            setIsFetching(false);
        }
    };

    // --- ITEM & FORM HANDLERS ---
    const handleFormChange = (field: keyof PurchaseFormData, value: any) => {
        setPurchaseFormData(prev => ({...prev, [field]: value}));
    };

    const fetchAdminUsers = async () => {
        try {
            const response = await axios.get(`${Constants.FETCH_USERS_URL}/1`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            if (response.data.data.length > 0) {
                const formattedUsers = response.data.data.map((user: any) => ({id: user.id, name: `${user.firstName} ${user.lastName}`}));
                setAdminUsers(formattedUsers);
            } else {
                setAdminUsers([]);
            }
        } catch (error) {
            console.error('Error fetching admin users:', error);
        }
    };

    // console.log("pr", purchaseFormData.items)

    useEffect(() => {
        const fetchSuppliersByQuery = async () => {
            try {
                const response = await axios.get(Constants.FETCH_SUPPLIER_FOR_BILL_URL, {
                    params: {search: debouncedSupplierSearchTerm, limit: 100, page: 1},
                    headers: {'Authorization': `Bearer ${token}`}
                });
                if (response.data.data.length > 0) {
                    const formattedSuppliers = response.data.data.map((supplier: any) => ({id: supplier.id, name: `${supplier.firstName} ${supplier.lastName}`}));
                    setSuppliers(formattedSuppliers);
                } else {
                    setSuppliers([]);
                }
            } catch (error) {
                console.error('Error fetching suppliers:', error);
            }
        }
        fetchSuppliersByQuery();
    }, [debouncedSupplierSearchTerm, token]);

    // Handle inline item changes
    const handleInLineItemChange = (product: ProductItem, rowId: string) => {

        const {qty, rate} = product;

        const updatedProduct = {
            ...product,
            qtyReceived: qty,
            amount: qty * rate, // item total = rate * qty only, tax is handled separately in the totals summary
        };
        setPurchaseFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => item.id === rowId ? updatedProduct : item)
        }));
    }

    // Breakdown item handlers
    const handleAddBreakdownRow = (productId: string, productName: string) => {
        const newBreakdownItem: BreakdownItem = {
            id: `${productId}-${Date.now()}-${Math.random()}`,
            productId: productId,
            productName: productName,
            note: '',
            quantity: 0,
            traceability: ''
        };
        setBreakdownItems([...breakdownItems, newBreakdownItem]);
    };

    const handleBreakdownChange = (id: string, field: keyof BreakdownItem, value: string | number) => {
        const updatedItems = breakdownItems.map(item => {
            if (item.id === id) {
                return {
                    ...item,
                    [field]: value
                };
            }
            return item;
        });
        setBreakdownItems(updatedItems);
    };

    const handleDeleteBreakdownRow = (id: string, productId: string) => {
        // Count how many breakdown items for this product
        const productBreakdownCount = breakdownItems.filter(item => item.productId === productId).length;

        // Only allow delete if there's more than 1 row for this product
        if (productBreakdownCount > 1) {
            setBreakdownItems(breakdownItems.filter(item => item.id !== id));
        } else {
            toast.warning('Each product must have at least one breakdown row');
        }
    };

    // Get breakdown items grouped by product
    const getBreakdownByProduct = (productId: string) => {
        return breakdownItems.filter(item => item.productId === productId);
    };

    // Calculate total breakdown quantity for a specific product
    const getTotalBreakdownQuantityForProduct = (productId: string) => {
        return breakdownItems
            .filter(item => item.productId === productId)
            .reduce((sum, item) => sum + (item.quantity || 0), 0);
    };

    // Items subtotal = sum of (rate * qty) across all rows
    const itemsSubtotal = useMemo(() => {
        return purchaseFormData.items.reduce(
            (sum, item) => sum + ((item.qty || 0) * (item.rate || 0)),
            0
        );
    }, [purchaseFormData.items]);

    // Aggregate tax by name across items. Rates/names come from the purchase (not editable here);
    // only the amount is recalculated against this GRN's rate*qty for each item.
    const overallTaxBreakdown = useMemo(() => {
        const breakdown: {[taxName: string]: {rate: number; amount: number}} = {};

        purchaseFormData.items.forEach(item => {
            const baseAmount = (item.qty || 0) * (item.rate || 0);
            (item.taxBreakdown || []).forEach(tax => {
                const key = tax.taxName;
                const amount = (baseAmount * (tax.rate || 0)) / 100;
                if (!breakdown[key]) {
                    breakdown[key] = {rate: tax.rate, amount: 0};
                }
                breakdown[key].amount += amount;
            });
        });

        // Packaging & Forwarding is taxed at the same blended rate as the items,
        // so scale every bucket up proportionally to include it in the tax base
        // (e.g. items 100 + P&F 100 @ 18% => tax on 200, not just on 100).
        if (itemsSubtotal > 0 && packingForwardingCharge) {
            const scaleFactor = (itemsSubtotal + packingForwardingCharge) / itemsSubtotal;
            Object.values(breakdown).forEach(tax => {
                tax.amount *= scaleFactor;
            });
        }

        return breakdown;
    }, [purchaseFormData.items, itemsSubtotal, packingForwardingCharge]);

    const totalTax = useMemo(
        () => Object.values(overallTaxBreakdown).reduce((sum, tax) => sum + tax.amount, 0),
        [overallTaxBreakdown]
    );

    const roundOffAmount = roundOffType === 'minus' ? -(roundOffValue || 0) : (roundOffValue || 0);

    const grandTotal = itemsSubtotal + (packingForwardingCharge || 0) + totalTax + roundOffAmount;

    // Validation - ensure receiving qty doesn't exceed remaining
    const validateGrnData = () => {
        const newErrors: {[key: string]: string} = {};

        if (!purchaseFormData.invoiceNumber || purchaseFormData.invoiceNumber.trim() === '') {
            toast.error('Invoice number is required.');
            newErrors.invoiceNumber = 'Invoice number is required.';
            return;
        }

        if (!purchaseFormData.invoiceDate) {
            newErrors.invoiceDate = 'Invoice date is required.';
        }

        // Check if any items are being received
        const hasItemsToReceive = purchaseFormData.items.some(item => item.qty > 0);
        if (!hasItemsToReceive) {
            newErrors.items = 'At least one item must be received.';
        }

        // Validate that receiving qty doesn't exceed remaining qty
        purchaseFormData.items.forEach((item) => {
            if (item.qty > 0) {
                // Check if this GRN's qty exceeds what's remaining
                const remainingQty = item.remainingQty ?? 0;
                if (item.qty > remainingQty) {
                    newErrors[`item_${item.id}`] = `Cannot receive more than remaining quantity (${remainingQty})`;
                }
            }
        });

        // Validate breakdown quantities for each product
        purchaseFormData.items.forEach((item) => {
            if (item.qty > 0) {
                const totalBreakdownQty = getTotalBreakdownQuantityForProduct(item.id);
                if (totalBreakdownQty > item.qty) {
                    newErrors[`breakdown_${item.id}`] = `Total breakdown quantity (${totalBreakdownQty}) exceeds invoice quantity (${item.qty}) for ${item.name}`;
                } else if (totalBreakdownQty < item.qty) {
                    newErrors[`breakdown_${item.id}`] = `Total breakdown quantity (${totalBreakdownQty}) is less than invoice quantity (${item.qty}) for ${item.name}`;
                }
            }
        });

        setFormErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!validateGrnData()) {
            const firstErrorField = Object.keys(formErrors)[0];
            const firstErrorElement = document.querySelector(`[name="${firstErrorField}"]`) as HTMLInputElement | null;
            firstErrorElement?.focus();
            return;
        }

        setShowConfirmModal(true);
    };

    const saveGrn = async () => {

        const formData = new FormData();

        // Prepare items for submission - FIX the structure
        const itemsForSubmission = purchaseFormData.items
            .filter(item => item.qty > 0) // Only include items being received
            .map(item => ({
                id: item.id,
                name: item.name,
                code: item.code || '',
                unit: item.unit || '',
                qty: item.qty, // This should be the receiving quantity
                amount: item.amount,
                rate: item.rate,
                taxPercent: item.taxPercent
            }));

        // Prepare breakdown data - group by product
        const breakdownData = breakdownItems
            .filter(b => b.quantity > 0) // Only include items with quantity > 0
            .map(b => ({
                productId: b.productId,
                note: b.note,
                quantity: b.quantity,
                traceability: b.traceability
            }));

        // Build form data
        for (const [key, value] of Object.entries(purchaseFormData)) {
            if (value instanceof Date) {
                const year = value.getFullYear();
                const month = String(value.getMonth() + 1).padStart(2, "0");
                const day = String(value.getDate()).padStart(2, "0");
                formData.append(key, `${year}-${month}-${day}`);
            } else if (key === 'items') {
                // FIX: Stringify items array
                formData.append('items', JSON.stringify(itemsForSubmission));
            } else if (key !== '_id' && typeof value !== 'object' && value !== undefined && value !== null) {
                formData.append(key, String(value));
            }
        }

        // Add purchaseId explicitly
        formData.append('breakdown', JSON.stringify(breakdownData));
        formData.append('purchaseId', purchaseFormData.purchaseId);
        formData.append('TotalAmount', String(grandTotal));
        formData.append('packingForwardingCharge', String(packingForwardingCharge || 0));
        formData.append('taxAmount', String(totalTax));
        formData.append('roundOffType', roundOffType);
        formData.append('roundOffValue', String(roundOffValue || 0));

        try {
            setIsSaving(true);

            await axios.post(`${Constants.CREATE_GRN_URL}`, formData, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data',
                },
            });

            toast.success('GRN created successfully.');
            navigate(listPath);
        } catch (error: any) {
            console.error('Error creating GRN:', {
                status: error.response?.status,
                data: error.response?.data,
                message: error.message
            });

            if (error.response?.data?.errors) {
                setFormErrors(error.response.data.errors);
                toast.error('Please fix the validation errors.');
            } else {
                toast.error(error.response?.data?.message || 'An unexpected error occurred.');
            }
        } finally {
            setIsSaving(false);
            setShowConfirmModal(false);
        }
    };

    console.log("purchaseFormData", purchaseFormData.items)

    return (
        <div className="md:p-4 bg-white-50   min-h-screen border border-gray-200  rounded">
            <form onSubmit={handleSubmit}>
                <div className="max-w-7xl mx-auto space-y-4">

                    {/* Header */}
                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950 ">Create GRN</h1>
                        <img src={systemSettings?.company.siteLogo} alt="" className='w-32' />
                    </div>
                    {/* Top Section: PO Details & Logo */}
                    <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full">
                            <div className="w-full">
                                <label htmlFor="po-id" className="block text-sm font-medium text-gray-700 mb-1">
                                    Order ID
                                </label>
                                <input
                                    type="text"
                                    id="po-id"
                                    value={purchaseFormData.purchaseOrderId}
                                    readOnly
                                    className="border bg-gray-100 border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Order Date"
                                    value={purchaseFormData.purchaseDate}
                                    onChange={(newDate) => handleFormChange('purchaseDate', newDate)}
                                    isRequired
                                    readOnly={!isAdmin}
                                />
                                {formErrors?.orderDate && <span className="text-red-500 text-sm">{formErrors.orderDate}</span>}
                            </div>
                            {/* <div className="w-full">
                                <label className="block text-sm font-medium text-gray-700 ">
                                    Status <em className='text-red-500'>*</em>
                                </label>
                                <select
                                    name="status"
                                    onChange={(e) => handleFormChange('status', e.target.value)}
                                    value={purchaseFormData.status}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                >
                                    <option>Select</option>
                                    <option value="new">New</option>
                                    <option value="pending">Pending</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                                {formErrors?.status && <span className="text-red-500 text-sm">{formErrors.status}</span>}
                            </div> */}
                            <div className="w-full">
                                <label htmlFor="grn-no" className="block text-sm font-medium text-gray-700 mb-1">
                                    GRN Number
                                </label>
                                <input
                                    type="text"
                                    id="grn-no"
                                    value={nextGRN}
                                    readOnly
                                    className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="GRN Issue Date"
                                    value={purchaseFormData.grnDate}
                                    onChange={(newDate) => handleFormChange('grnDate', newDate)}
                                    isRequired
                                    readOnly={!isAdmin}
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full mt-4">
                            <div className="w-full">
                                <label htmlFor="bill-of-entry" className="block text-sm font-medium text-gray-700 mb-1">
                                    Bill of entry NO. Date
                                </label>
                                <input
                                    type="text"
                                    id="bill-of-entry"
                                    value={purchaseFormData.billOfEntry}
                                    onChange={(e) => handleFormChange('billOfEntry', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div className="w-full">
                                <label htmlFor="invoice-no" className="block text-sm font-medium text-gray-700 mb-1">
                                    Invoice No <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    id="invoice-no"
                                    value={purchaseFormData.invoiceNumber}
                                    onChange={(e) => handleFormChange('invoiceNumber', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                                {formErrors?.invoiceNumber && <span className="text-red-500 text-sm">{formErrors.invoiceNumber}</span>}
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Invoice Date"
                                    value={purchaseFormData.invoiceDate}
                                    onChange={(newDate) => handleFormChange('invoiceDate', newDate)}
                                    isRequired
                                />
                                {formErrors?.invoiceDate && <span className="text-red-500 text-sm">{formErrors.invoiceDate}</span>}
                            </div>
                        </div>
                    </div>

                    {/* Billing Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white  p-4 rounded-lg border border-gray-200 ">
                            <h3 className="font-bold text-gray-950 ">Bill To </h3>
                            <div className="mt-4">
                                {selectedAdmin && companyDetails && (
                                    <AdminCard
                                        logoUrl={companyDetails.siteLogo}
                                        companyName={companyDetails.companyName}
                                        city={companyDetails.city?.name}
                                        state={companyDetails.state?.name}
                                        address={companyDetails.address}
                                    />
                                )}
                            </div>
                        </div>

                        <div className="bg-white  p-4 rounded-lg border border-gray-200 ">
                            <h3 className="font-bold text-gray-950 ">Bill From </h3>
                            <div className="mt-4">
                                {selectedSupplier && supplierDetails && (
                                    <SupplierCard
                                        profileImage={supplierDetails.profileImage}
                                        supplier_name={supplierDetails.supplier_name}
                                        supplier_email={supplierDetails.supplier_email}
                                        supplier_phone={supplierDetails.supplier_phone}
                                        supplier_gst={supplierDetails.supplier_gst}
                                        fc_id={supplierDetails.fc_id}
                                    />
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Items & Details Section */}
                    <div className="bg-white rounded-lg border border-gray-200">
                        <div className="p-4">
                            {formErrors?.items && <span className="text-red-500 text-sm">{formErrors.items}</span>}
                            <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                                <thead className="bg-gray-950 text-white">
                                    <tr>
                                        <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Name</th>
                                        <th className="p-3 text-left text-sm font-semibold">UOM</th>
                                        <th className="p-3 text-left text-sm font-semibold">Invoice Qty</th>
                                        <th className="p-3 text-left text-sm font-semibold">Item rate</th>
                                        <th className="p-3 text-left text-sm font-semibold">Total Amount</th>
                                        <th className="p-3 text-left text-sm font-semibold">Qty Received</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {purchaseFormData.items.map((item) => (
                                        <tr key={item.id} className="bg-white text-gray-950 border-b border-gray-200 hover:bg-gray-50 text-sm">
                                            {/* Product Name */}
                                            <td className="p-3">
                                                <input
                                                    type="text"
                                                    value={item.name}
                                                    onChange={(e) => handleInLineItemChange({
                                                        ...item,
                                                        name: e.target.value
                                                    }, item.id)}
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                    placeholder="Product name"
                                                />
                                            </td>

                                            {/* Unit */}
                                            <td className="p-3">
                                                <input
                                                    type="text"
                                                    value={item.unit}
                                                    readOnly
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                    placeholder="Unit"
                                                />
                                            </td>

                                            {/* Invoice Quantity */}
                                            <td className="p-3">
                                                <input
                                                    type="number"
                                                    value={item.qty}
                                                    onChange={(e) => handleInLineItemChange({
                                                        ...item,
                                                        qty: Number(e.target.value),
                                                        // rate:item.qty * item.rate
                                                    }, item.id)}
                                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                />
                                            </td>
                                            

                                            {/* Rate */}
                                            <td className="p-3">
                                                <input
                                                    type="number"
                                                    value={item.rate}
                                                    onChange={(e) => handleInLineItemChange({
                                                        ...item,
                                                        rate: Number(e.target.value),
                                                        // rate:item.qty * item.rate
                                                    }, item.id)}
                                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                />
                                            </td>

                                            {/* amount */}
                                            <td className="p-3">
                                                <input
                                                    type="number"
                                                    value={item.amount}
                                                    readOnly
                                                    onChange={(e) => handleInLineItemChange({
                                                        ...item,
                                                        amount: Number(e.target.value)
                                                    }, item.id)}
                                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                />
                                            </td>

                                            {/* Quantity Received */}
                                            <td className="p-3">
                                                <input
                                                    type="number"
                                                    value={item.qtyReceived !== undefined && item.qtyReceived !== null ? item.qtyReceived : ''}
                                                    readOnly
                                                    placeholder={`Default: ${item.qty}`}
                                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                    {purchaseFormData.items.length === 0 && (
                                        <tr className="bg-white text-gray-950">
                                            <td className="p-3 font-medium text-center" colSpan={9}>
                                                No Items Selected
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Quantity Breakdown Sections - One per product */}
                    {purchaseFormData.items.map((product) => {
                        if (product.qty === 0) return null;

                        const productBreakdown = getBreakdownByProduct(product.id);
                        const totalBreakdownQty = getTotalBreakdownQuantityForProduct(product.id);
                        const hasError = formErrors[`breakdown_${product.id}`];

                        return (
                            <div key={product.id} className="bg-white rounded-lg border border-gray-200 p-4">
                                <div className="flex justify-between items-center mb-4">
                                    <div>
                                        <h3 className="font-bold text-gray-950">
                                            <span className='text-gray-600'>Quantity Breakdown:</span> {product.name}
                                        </h3>
                                        <p className="text-sm text-gray-600">
                                            Invoice Quantity: {product.qty} | Total Breakdown: {totalBreakdownQty}
                                            {totalBreakdownQty !== product.qty && (
                                                <span className="ml-2 text-yellow-600">
                                                    (Remaining: {product.qty - totalBreakdownQty})
                                                </span>
                                            )}
                                        </p>
                                    </div>
                                </div>

                                {hasError && (
                                    <span className="text-red-500 text-sm block mb-2">{hasError}</span>
                                )}

                                <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                                    <thead className="bg-gray-950 text-white">
                                        <tr>
                                            <th className="p-3 text-left text-sm font-semibold rounded-tl-md">S.No</th>
                                            <th className="p-3 text-left text-sm font-semibold">Note</th>
                                            <th className="p-3 text-left text-sm font-semibold">Quantity</th>
                                            <th className="p-3 text-left text-sm font-semibold">Traceability</th>
                                            <th className="p-3 text-left text-sm font-semibold rounded-tr-md">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {productBreakdown.map((item, index) => (
                                            <tr key={item.id} className="bg-white text-gray-950 border-b">
                                                <td className="p-3">{index + 1}</td>
                                                <td className="p-3">
                                                    <input
                                                        type="text"
                                                        value={item.note}
                                                        onChange={(e) => handleBreakdownChange(item.id, 'note', e.target.value)}
                                                        className="w-full p-1 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-purple-500"
                                                        placeholder="Enter note"
                                                    />
                                                </td>
                                                <td className="p-3">
                                                    <input
                                                        type="number"
                                                        value={item.quantity}
                                                        onChange={(e) => handleBreakdownChange(item.id, 'quantity', Number(e.target.value))}
                                                        onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                        className="w-full p-1 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-purple-500"
                                                        placeholder="Enter quantity"
                                                        min="0"
                                                        step="0.01"
                                                    />
                                                </td>
                                                <td className="p-3">
                                                    <input
                                                        type="text"
                                                        value={item.traceability}
                                                        onChange={(e) => handleBreakdownChange(item.id, 'traceability', e.target.value)}
                                                        className="w-full p-1 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-purple-500"
                                                        placeholder="Enter traceability"
                                                    />
                                                </td>
                                                <td className="p-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteBreakdownRow(item.id, product.id)}
                                                        className="text-red-500 text-sm hover:text-red-700 font-medium px-3 py-1 border border-red-300 rounded hover:bg-red-50 disabled:opacity-50"
                                                        disabled={productBreakdown.length === 1}
                                                    >
                                                        Delete
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>

                                    {/* {productBreakdown.length > 0 && (
                                        <tfoot className="bg-gray-50">
                                            <tr>
                                                <td colSpan={2} className="p-3 text-right font-bold">Subtotal:</td>
                                                <td className="p-3 font-bold">{totalBreakdownQty}</td>
                                                <td colSpan={2}></td>
                                            </tr>
                                        </tfoot>
                                    )} */}

                                    <button
                                        type="button"
                                        onClick={() => handleAddBreakdownRow(product.id, product.name)}
                                        className="flex items-center text-sm text-purple-600 font-semibold hover:text-purple-800 mt-3"
                                    >
                                        <span className="mr-1">+</span> Add Row
                                    </button>
                                </table>
                            </div>
                        );
                    })}

                    {/* Remark */}
                    <div className="mt-4">
                        <label className="block text-sm font-medium text-gray-700">
                            Remarks
                        </label>
                        <textarea
                            value={purchaseFormData.grnRemarks || ""}
                            onChange={(e) =>
                                handleFormChange("grnRemarks", e.target.value)
                            }
                            className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 "
                        />
                    </div>

                    {/* User */}
                    <div className="mt-4">
                        <UserSelect
                            value={selectedUser}
                            onChange={handleUserChange}
                            label="User"
                            placeholder="Search and select user..."
                            error={formErrors?.createdById}
                            required={false}
                            isClearable
                        />
                    </div>

                    {/* Totals Summary */}
                    <div className="bg-white rounded-lg border border-gray-200 p-4">
                        <div className="max-w-md ml-auto space-y-3 text-sm text-gray-950">
                            <div className="flex justify-between">
                                <span>Items Subtotal</span>
                                <span className="font-medium">{format(itemsSubtotal)}</span>
                            </div>

                            <div className="flex justify-between items-center">
                                <span>Packaging &amp; Forwarding</span>
                                <input
                                    type="number"
                                    value={packingForwardingCharge}
                                    onChange={(e) => setPackingForwardingCharge(Number(e.target.value) || 0)}
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="border border-gray-300 rounded-md px-2 py-1 w-32 text-right text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            {Object.entries(overallTaxBreakdown).map(([taxName, tax]) => (
                                <div key={taxName} className="flex justify-between text-gray-600">
                                    <span>{taxName} ({tax.rate}%)</span>
                                    <span>{format(tax.amount)}</span>
                                </div>
                            ))}

                            <div className="flex justify-between font-medium border-t border-gray-200 pt-2">
                                <span>Total Tax</span>
                                <span>{format(totalTax)}</span>
                            </div>

                            <div className="flex justify-between items-center">
                                <span>Round Off</span>
                                <div className="flex items-center gap-3">
                                    <label className="flex items-center gap-1 text-xs text-gray-700">
                                        <input
                                            type="radio"
                                            name="roundOffType"
                                            checked={roundOffType === 'plus'}
                                            onChange={() => setRoundOffType('plus')}
                                        />
                                        +
                                    </label>
                                    <label className="flex items-center gap-1 text-xs text-gray-700">
                                        <input
                                            type="radio"
                                            name="roundOffType"
                                            checked={roundOffType === 'minus'}
                                            onChange={() => setRoundOffType('minus')}
                                        />
                                        -
                                    </label>
                                    <input
                                        type="number"
                                        value={roundOffValue}
                                        onChange={(e) => setRoundOffValue(Number(e.target.value) || 0)}
                                        onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                        className="border border-gray-300 rounded-md px-2 py-1 w-24 text-right text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2">
                                <span>Total Amount</span>
                                <span>{format(grandTotal)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex justify-end mt-4 gap-3">
                    <button type='button' onClick={() => navigate(listPath)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50    cursor-pointer">Cancel</button>
                    <SubmitButton isDisabled={isSaving} isLoading={isSaving} mode='edit' />
                </div>

            </form>

            <ConfirmationModal
                isOpen={showConfirmModal}
                title="Confirm Create"
                message="Are you sure you want to create this GRN? Please verify all details before continuing."
                confirmText="Yes, Create"
                cancelText="Cancel"
                onConfirm={saveGrn}
                onCancel={() => setShowConfirmModal(false)}
                isLoading={isSaving}
            />

            {isFetching && <FullPageLoader />}
        </div>
    );
};

export default CreateGrn;