import React, {useEffect, useState} from 'react';
import DateInput from '@components/admin/DateInput';
import axios from 'axios';
import Constants from '@constants/api';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import {toast} from 'react-toastify';
import {useNavigate, useParams, useLocation} from 'react-router-dom';
import SupplierCard from '@components/admin/SupplierCard';
import AdminCard from '@components/admin/AdminCard';
import FullPageLoader from '@components/admin/FullPageLoader';
import SubmitButton from '@components/admin/SubmitButton';
import type {OptionType, SelectedAdmin, SelectedSupplier} from '@models/common';
import UserSelect, {type UserOption} from '@components/admin/UserSelect';
import ConfirmationModal from '@components/admin/ConfirmationModal';

interface BreakdownItem {
    id: string;
    productId: string;
    productName: string;
    note: string;
    quantity: number;
    traceability: string;
}

interface SpareItem {
    id: string;
    spareName: string;
    unit?: {
        _id: string,
        unit_name: string
    };
    spareCode: string;
    qty: number;            // qty being received on THIS grn
    qtyReceived: number;
    rate: number;
    amount: number;
    originalQty: number;
    receivedQty: number;
    remainingQty: number;
    taxPercent: number;
}

interface SpareGrnFormData {
    _id: string;
    purchaseId: string;
    purchaseOrderNumber: string;
    userId: string;
    billFrom: string;
    billTo: string;
    orderDate: Date | null;
    billOfEntry: string;
    invoiceNumber: string;
    invoiceDate: Date | null;
    grnDate: Date | null;
    spares: SpareItem[];
    grnRemarks: string;
    createdById: string;
    currencyId: string;
}

const CreateSpareGrn: React.FC = () => {
    const navigate = useNavigate()
    const {id} = useParams<{id: string}>();
    const location = useLocation();
    const isEditMode = location.pathname.includes('/edit');
    const {token, user} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    const [selectedAdmin, setSelectedAdmin] = useState<OptionType | null>(null);
    const [selectedSupplier, setSelectedSupplier] = useState<OptionType | null>(null);
    const [companyDetails, setCompanyDetails] = useState<SelectedAdmin | null>(null);
    const [supplierDetails, setSupplierDetails] = useState<SelectedSupplier | null>(null);

    const [formData, setFormData] = useState<SpareGrnFormData>({
        _id: '',
        purchaseId: '',
        purchaseOrderNumber: '',
        userId: user?.id || '',
        billFrom: '',
        billTo: '',
        orderDate: null,
        billOfEntry: '',
        invoiceNumber: '',
        invoiceDate: new Date(),
        grnDate: new Date(),
        spares: [],
        grnRemarks: '',
        createdById: user?.id || '',
        currencyId: '',
    });

    const [breakdownItems, setBreakdownItems] = useState<BreakdownItem[]>([]);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});
    const [isFetching, setIsFetching] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);
    const [nextGrnNumber, setNextGrnNumber] = useState('');
    const [_loading, setLoading] = useState<boolean>(false)

    useEffect(() => {
        if (isEditMode) {
            fetchGrnDetails();
        } else {
            fetchPurchaseForGrn();
        }

        const fetchNextId = async () => {
            try {
                const res = await axios.get(`${Constants.GET_NEXT_DOC_ID}/SGRN`, {
                    headers: {'Authorization': `Bearer ${token}`}
                });
                setNextGrnNumber(res.data.data.id);
            } catch (error) {
                console.error('Error fetching next GRN number:', error);
            }
        };

        fetchNextId();
    }, [id, isEditMode]);

    useEffect(() => {
        if (user && !selectedUser) {
            const currentUser: UserOption = {
                id: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };
            setSelectedUser(currentUser);
            setFormData(prev => ({
                ...prev,
                createdById: user._id || user.id,
            }));
        }
    }, [user]);

    const fetchPurchaseForGrn = async () => {
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.GET_SPARE_PURCHASE_DETAILS_URL}/${id}`, {
                headers: {'Authorization': `Bearer ${token}`},
            });

            const data = response.data.data;
            console.log('Data', data)

            if (data) {
                if (data.billFrom) {
                    const admin = {id: data.billFrom.id, name: data.billFrom.name};
                    setSelectedAdmin(admin);
                    fetchCompanyDetails(admin.id);
                }

                if (data.billTo) {
                    const supplier = {id: data.billTo.id, name: data.billTo.supplier_name};
                    setSelectedSupplier(supplier);
                    setSupplierDetails(data.billTo);
                }

                // spares already come with originalQty / receivedQty / remainingQty / rate / taxBreakdown
                // from withRemainingQty() on the backend — invoice qty defaults to remainingQty
                const sparesWithDefaults: SpareItem[] = (data.spares || [])
                    .filter((s: any) => s.remainingQty > 0)
                    .map((s: any) => {
                        const baseQty = s.remainingQty || 0;
                        const baseAmount = baseQty * (s.rate || 0);

                        const totalTaxPercent = (s.taxBreakdown || []).reduce(
                            (sum: number, tax: any) => sum + (tax?.rate || 0),
                            0
                        );

                        const taxAmount = baseAmount * (totalTaxPercent / 100);
                        const amountWithTax = baseAmount + taxAmount;

                        return {
                            id: s.id,
                            spareName: s.spareName,
                            unit: s.unit,
                            spareCode: s.spareCode,
                            qty: baseQty,
                            qtyReceived: baseQty,
                            rate: s.rate || 0,
                            amount: amountWithTax,
                            originalQty: s.originalQty,
                            receivedQty: s.receivedQty || 0,
                            remainingQty: s.remainingQty || 0,
                            taxPercent: totalTaxPercent,
                        };
                    });

                setFormData(prev => ({
                    ...prev,
                    _id: '',
                    purchaseId: data.id,
                    purchaseOrderNumber: data.orderNumber,
                    userId: user?.id || '',
                    billFrom: data.billFrom?._id || '',
                    billTo: data.billTo?._id || '',
                    orderDate: data.orderDate ? new Date(data.orderDate) : null,
                    spares: sparesWithDefaults,
                    currencyId: data.currencyId?._id || '',
                }));

                const initialBreakdown: BreakdownItem[] = [];
                sparesWithDefaults.forEach((s) => {
                    if (s.remainingQty > 0) {
                        initialBreakdown.push({
                            id: `${s.id}-${Date.now()}-${Math.random()}`,
                            productId: s.id,
                            productName: s.spareName,
                            note: '',
                            quantity: s.remainingQty,
                            traceability: ''
                        });
                    }
                });
                setBreakdownItems(initialBreakdown);
            }
        } catch (error) {
            console.error('Error fetching spare purchase for GRN:', error);
            toast.error('Failed to load purchase details');
        } finally {
            setIsFetching(false);
        }
    };

    const fetchGrnDetails = async () => {
        try {
            setLoading(true);

            const response = await axios.get(
                `${Constants.GET_SPARE_GRN_BY_ID_URL}/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            const data = response.data.data;

            console.log("GRN EDIT DATA:", data);

            // Don't allow editing if IIR already exists
            if (data.hasIIR) {
                toast.error(
                    'This GRN already has an inspection report and cannot be edited.'
                );

                navigate('/admin/spare-grn');

                return;
            }
            const purchaseItemsMap = new Map<string, any>(
                (data.purchaseItems || []).map((p: any) => [p.id?.toString(), p])
            );
            // Set main GRN form
            setFormData({
                _id: data.id,
                purchaseId: data.purchaseId?._id || data.purchaseId || '',
                purchaseOrderNumber: data.purchaseOrderId || '',
                userId: data.userId?._id || data.userId || '',
                billFrom: data.billFrom?._id || data.billFrom || '',
                billTo: data.billTo?._id || data.billTo || '',
                orderDate: null,
                billOfEntry: data.billOfEntry || '',
                invoiceNumber: data.invoiceNumber || '',
                invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : null,
                grnDate: data.grnDate ? new Date(data.grnDate) : null,

                spares: (data.items || []).map((item: any) => {
                    const spareIdStr = (
                        item.spareId?._id ||
                        item.spareId ||
                        item.id
                    ).toString();

                    const purchaseLine = purchaseItemsMap.get(spareIdStr);
                    const qtyOnThisGrn = Number(item.qty || 0);

                    // purchaseLine.remainingQty is read live off the purchase doc and
                    // still includes THIS GRN's own qty (it's only reversed inside
                    // updateSpareGrn on save) — so add it back to get the true
                    // editable ceiling for this row.
                    const originalQty = purchaseLine?.originalQty ?? qtyOnThisGrn;
                    const receivedQtyOnPurchase = purchaseLine?.receivedQty ?? qtyOnThisGrn;
                    const remainingQty = (purchaseLine?.remainingQty ?? 0) + qtyOnThisGrn;

                    return {
                        id: spareIdStr,
                        spareName: item.spareName || '',
                        spareCode: item.spareCode || '',
                        unit: item.unit || null,
                        qty: qtyOnThisGrn,
                        qtyReceived: qtyOnThisGrn,
                        amount: Number(item.amount || 0),
                        rate: Number(item.rate || 0),
                        taxPercent: Number(item.taxPercent || 0),
                        originalQty,
                        receivedQty: receivedQtyOnPurchase,
                        remainingQty,
                    };
                }),

                grnRemarks: data.grnRemarks || '',
                createdById: data.createdById?._id || data.createdById || '',
                currencyId: data.currencyId?._id || data.currencyId || '',
            });

            // Set breakdown
            setBreakdownItems(
                (data.breakdown || []).map(
                    (item: any, index: number) => ({
                        id: `${item.productId}-${index}`,

                        productId:
                            item.productId,

                        productName:
                            (data.items || []).find(
                                (spare: any) =>
                                    (
                                        spare.spareId?._id ||
                                        spare.spareId ||
                                        spare.id
                                    ).toString() ===
                                    item.productId.toString()
                            )?.spareName || '',

                        note:
                            item.note || '',

                        quantity:
                            Number(item.quantity || 0),

                        traceability:
                            item.traceability || '',
                    })
                )
            );

        } catch (error: any) {

            console.error(
                'Error fetching GRN:',
                error
            );

            toast.error(
                error.response?.data?.message ||
                'Failed to load GRN'
            );

        } finally {
            setLoading(false);
        }
    };

    const fetchCompanyDetails = async (adminId: string) => {
        try {
            const response = await axios.get(`${Constants.FETCH_COMPANY_SETTINGS_URL}/${adminId}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            setCompanyDetails(response.data.data);
        } catch (error) {
            console.error('Error fetching company details:', error);
        }
    };

    const handleUserChange = (selectedOption: UserOption | null) => {
        setSelectedUser(selectedOption);
        setFormData(prev => ({
            ...prev,
            createdById: selectedOption?.id || user?.id || user?._id || '',
        }));
    };

    const handleFormChange = (field: keyof SpareGrnFormData, value: any) => {
        setFormData(prev => ({...prev, [field]: value}));
    };

    // Inline spare row change (qty / rate)
    const handleInlineSpareChange = (spare: SpareItem, rowId: string) => {
        const {qty, rate, taxPercent} = spare;

        const baseAmount = qty * rate;
        const taxAmount = baseAmount * ((taxPercent || 0) / 100);

        const updatedSpare = {
            ...spare,
            qtyReceived: qty,
            amount: baseAmount + taxAmount,
        };

        setFormData(prev => ({
            ...prev,
            spares: prev.spares.map(s => s.id === rowId ? updatedSpare : s)
        }));
    };

    // Breakdown handlers — identical pattern to CreateGrn.tsx
    const handleAddBreakdownRow = (productId: string, productName: string) => {
        const newRow: BreakdownItem = {
            id: `${productId}-${Date.now()}-${Math.random()}`,
            productId,
            productName,
            note: '',
            quantity: 0,
            traceability: ''
        };
        setBreakdownItems([...breakdownItems, newRow]);
    };

    const handleBreakdownChange = (id: string, field: keyof BreakdownItem, value: string | number) => {
        setBreakdownItems(prev => prev.map(item =>
            item.id === id ? {...item, [field]: value} : item
        ));
    };

    const handleDeleteBreakdownRow = (id: string, productId: string) => {
        const count = breakdownItems.filter(item => item.productId === productId).length;
        if (count > 1) {
            setBreakdownItems(breakdownItems.filter(item => item.id !== id));
        } else {
            toast.warning('Each spare must have at least one breakdown row');
        }
    };

    const getBreakdownByProduct = (productId: string) =>
        breakdownItems.filter(item => item.productId === productId);

    const getTotalBreakdownQuantityForProduct = (productId: string) =>
        breakdownItems
            .filter(item => item.productId === productId)
            .reduce((sum, item) => sum + (item.quantity || 0), 0);

    const validateGrnData = () => {
        const newErrors: {[key: string]: string} = {};

        if (!formData.invoiceNumber || formData.invoiceNumber.trim() === '') {
            toast.error('Invoice number is required.');
            newErrors.invoiceNumber = 'Invoice number is required.';
            setFormErrors(newErrors);
            return false;
        }

        if (!formData.invoiceDate) {
            newErrors.invoiceDate = 'Invoice date is required.';
        }

        const hasSparesToReceive = formData.spares.some(s => s.qty > 0);
        if (!hasSparesToReceive) {
            newErrors.spares = 'At least one spare must be received.';
        }

        formData.spares.forEach((spare) => {
            if (spare.qty > 0) {
                const remainingQty = spare.remainingQty ?? 0;
                if (spare.qty > remainingQty) {
                    newErrors[`spare_${spare.id}`] = `Cannot receive more than remaining quantity (${remainingQty})`;
                }
            }
        });

        formData.spares.forEach((spare) => {
            if (spare.qty > 0) {
                const totalBreakdownQty = getTotalBreakdownQuantityForProduct(spare.id);
                if (totalBreakdownQty > spare.qty) {
                    newErrors[`breakdown_${spare.id}`] = `Total breakdown quantity (${totalBreakdownQty}) exceeds invoice quantity (${spare.qty}) for ${spare.spareName}`;
                } else if (totalBreakdownQty < spare.qty) {
                    newErrors[`breakdown_${spare.id}`] = `Total breakdown quantity (${totalBreakdownQty}) is less than invoice quantity (${spare.qty}) for ${spare.spareName}`;
                }
            }
        });

        setFormErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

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
        const payload = new FormData();

        const sparesForSubmission = formData.spares
            .filter(s => s.qty > 0)
            .map(s => ({
                id: s.id,
                spareName: s.spareName,
                spareCode: s.spareCode || '',
                unit: s.unit || '',
                qty: s.qty,
                amount: s.amount,
                rate: s.rate,
                taxPercent: s.taxPercent,
            }));

        const breakdownData = breakdownItems
            .filter(b => b.quantity > 0)
            .map(b => ({
                productId: b.productId,
                note: b.note,
                quantity: b.quantity,
                traceability: b.traceability,
            }));

        const totalAmount = sparesForSubmission.reduce(
            (sum, s) => sum + Number(s.amount || 0),
            0
        );

        for (const [key, value] of Object.entries(formData)) {
            if (value instanceof Date) {
                const year = value.getFullYear();
                const month = String(value.getMonth() + 1).padStart(2, '0');
                const day = String(value.getDate()).padStart(2, '0');
                payload.append(key, `${year}-${month}-${day}`);
            } else if (key === 'spares') {
                payload.append('items', JSON.stringify(sparesForSubmission)); // controller expects `items`
            } else if (key !== '_id' && typeof value !== 'object' && value !== undefined && value !== null) {
                payload.append(key, String(value));
            }
        }

        payload.append('breakdown', JSON.stringify(breakdownData));
        payload.append('TotalAmount', String(totalAmount));

        try {
            setIsSaving(true);

            let response;

            if (isEditMode) {
                response = await axios.put(
                    `${Constants.UPDATE_SPARE_GRN_URL}/${formData._id}`,
                    payload,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );
            } else {
                response = await axios.post(
                    Constants.CREATE_SPARE_GRN_URL,
                    payload,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );
            }

            toast.success(
                response.data?.message ||
                (
                    isEditMode
                        ? 'GRN updated successfully.'
                        : 'GRN created successfully.'
                )
            );
            navigate('/admin/spare-grn-list');
        } catch (error: any) {
            console.error('Error creating spare GRN:', {
                status: error.response?.status,
                data: error.response?.data,
                message: error.message,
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

    return (
        <div className="md:p-4 bg-white-50 min-h-screen border border-gray-200 rounded">
            <form onSubmit={handleSubmit}>
                <div className="max-w-7xl mx-auto space-y-4">

                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950">Create Spare GRN</h1>
                        <img src={systemSettings?.company.siteLogo} alt="" className='w-32' />
                    </div>

                    <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-1 md:grid-cols-3 gap-4 w-full">
                            <div className="w-full">
                                <label htmlFor="po-id" className="block text-sm font-medium text-gray-700 mb-1">
                                    Order Number
                                </label>
                                <input
                                    type="text"
                                    id="po-id"
                                    value={formData.purchaseOrderNumber}
                                    readOnly
                                    className="border bg-gray-100 border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            {/* <div className="w-full">
                                <DateInput
                                    label="Order Date"
                                    value={formData.orderDate}
                                    onChange={(newDate) => handleFormChange('orderDate', newDate)}
                                    isRequired
                                />
                            </div> */}
                            <div className="w-full">
                                <label htmlFor="grn-no" className="block text-sm font-medium text-gray-700 mb-1">
                                    GRN Number
                                </label>
                                <input
                                    type="text"
                                    id="grn-no"
                                    value={nextGrnNumber}
                                    readOnly
                                    className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="GRN Issue Date"
                                    value={formData.grnDate}
                                    onChange={(newDate) => handleFormChange('grnDate', newDate)}
                                    isRequired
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
                                    value={formData.billOfEntry}
                                    onChange={(e) => handleFormChange('billOfEntry', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div className="w-full">
                                <label htmlFor="invoice-no" className="block text-sm font-medium text-gray-700 mb-1">
                                    Invoice No <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    id="invoice-no"
                                    value={formData.invoiceNumber}
                                    onChange={(e) => handleFormChange('invoiceNumber', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                                {formErrors?.invoiceNumber && <span className="text-red-500 text-sm">{formErrors.invoiceNumber}</span>}
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Invoice Date"
                                    value={formData.invoiceDate}
                                    onChange={(newDate) => handleFormChange('invoiceDate', newDate)}
                                    isRequired
                                />
                                {formErrors?.invoiceDate && <span className="text-red-500 text-sm">{formErrors.invoiceDate}</span>}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white p-4 rounded-lg border border-gray-200">
                            <h3 className="font-bold text-gray-950">Bill To</h3>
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

                        <div className="bg-white p-4 rounded-lg border border-gray-200">
                            <h3 className="font-bold text-gray-950">Bill From</h3>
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

                    {/* Spares Table */}
                    <div className="bg-white rounded-lg border border-gray-200">
                        <div className="p-4">
                            {formErrors?.spares && <span className="text-red-500 text-sm">{formErrors.spares}</span>}
                            <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                                <thead className="bg-gray-950 text-white">
                                    <tr>
                                        <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Name</th>
                                        <th className="p-3 text-left text-sm font-semibold">UOM</th>
                                        <th className="p-3 text-left text-sm font-semibold">Invoice Qty</th>
                                        <th className="p-3 text-left text-sm font-semibold">Rate</th>
                                        <th className="p-3 text-left text-sm font-semibold">Total Amount</th>
                                        <th className="p-3 text-left text-sm font-semibold">Qty Received</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {formData.spares.map((spare) => (
                                        <tr key={spare.id} className="bg-white text-gray-950 border-b border-gray-200 hover:bg-gray-50 text-sm">
                                            <td className="p-3">
                                                <input
                                                    type="text"
                                                    value={spare.spareName}
                                                    readOnly
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full bg-gray-50 text-gray-950"
                                                />
                                            </td>
                                            <td className="p-3">
                                                <input
                                                    type="text"
                                                    value={spare.unit?.unit_name}
                                                    readOnly
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full bg-gray-50 text-gray-950"
                                                />
                                            </td>
                                            <td className="p-3">
                                                <input
                                                    type="number"
                                                    name={`spare_${spare.id}`}
                                                    value={spare.qty}
                                                    onChange={(e) => handleInlineSpareChange({
                                                        ...spare,
                                                        qty: Number(e.target.value),
                                                    }, spare.id)}
                                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                    max={spare.remainingQty}
                                                    min={0}
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                />
                                                <p className="text-xs text-gray-500 mt-1">Remaining: {spare.remainingQty}</p>
                                                {formErrors[`spare_${spare.id}`] && (
                                                    <span className="text-red-500 text-xs">{formErrors[`spare_${spare.id}`]}</span>
                                                )}
                                            </td>
                                            <td className="p-3">
                                                <input
                                                    type="number"
                                                    value={spare.rate}
                                                    onChange={(e) => handleInlineSpareChange({
                                                        ...spare,
                                                        rate: Number(e.target.value),
                                                    }, spare.id)}
                                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                />
                                            </td>
                                            <td className="p-3">
                                                <input
                                                    type="number"
                                                    value={spare.amount}
                                                    readOnly
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full bg-gray-50 text-gray-950"
                                                />
                                            </td>
                                            <td className="p-3">
                                                <input
                                                    type="number"
                                                    value={spare.qtyReceived ?? ''}
                                                    readOnly
                                                    placeholder={`Default: ${spare.qty}`}
                                                    className="border border-gray-300 rounded-md px-2 py-1 w-full bg-gray-50 text-gray-950"
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                    {formData.spares.length === 0 && (
                                        <tr className="bg-white text-gray-950">
                                            <td className="p-3 font-medium text-center" colSpan={6}>
                                                No spares available to receive — all fully covered by existing GRNs
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Breakdown Sections */}
                    {formData.spares.map((spare) => {
                        if (spare.qty === 0) return null;

                        const productBreakdown = getBreakdownByProduct(spare.id);
                        const totalBreakdownQty = getTotalBreakdownQuantityForProduct(spare.id);
                        const hasError = formErrors[`breakdown_${spare.id}`];

                        return (
                            <div key={spare.id} className="bg-white rounded-lg border border-gray-200 p-4">
                                <div className="flex justify-between items-center mb-4">
                                    <div>
                                        <h3 className="font-bold text-gray-950">
                                            <span className='text-gray-600'>Quantity Breakdown:</span> {spare.spareName}
                                        </h3>
                                        <p className="text-sm text-gray-600">
                                            Invoice Quantity: {spare.qty} | Total Breakdown: {totalBreakdownQty}
                                            {totalBreakdownQty !== spare.qty && (
                                                <span className="ml-2 text-yellow-600">
                                                    (Remaining: {spare.qty - totalBreakdownQty})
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
                                                        onClick={() => handleDeleteBreakdownRow(item.id, spare.id)}
                                                        className="text-red-500 text-sm hover:text-red-700 font-medium px-3 py-1 border border-red-300 rounded hover:bg-red-50 disabled:opacity-50"
                                                        disabled={productBreakdown.length === 1}
                                                    >
                                                        Delete
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>

                                    <button
                                        type="button"
                                        onClick={() => handleAddBreakdownRow(spare.id, spare.spareName)}
                                        className="flex items-center text-sm text-purple-600 font-semibold hover:text-purple-800 mt-3"
                                    >
                                        <span className="mr-1">+</span> Add Row
                                    </button>
                                </table>
                            </div>
                        );
                    })}

                    <div className="mt-4">
                        <label className="block text-sm font-medium text-gray-700">
                            Remarks
                        </label>
                        <textarea
                            value={formData.grnRemarks || ''}
                            onChange={(e) => handleFormChange('grnRemarks', e.target.value)}
                            className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                    </div>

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
                </div>

                <div className="flex justify-end mt-4 gap-3">
                    <button type='button' onClick={() => navigate('/admin/spare-grn-list')} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer">Cancel</button>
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

export default CreateSpareGrn;