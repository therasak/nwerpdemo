import React, {useEffect, useMemo, useState} from 'react';
import {useLocation, useNavigate, useParams} from 'react-router-dom';
import axios from 'axios';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import {toast} from 'react-toastify';
import Constants from '@constants/api';
import DateInput from '@components/admin/DateInput';
import SubmitButton from '@components/admin/SubmitButton';
import FullPageLoader from '@components/admin/FullPageLoader';
import SupplierCard from '@components/admin/SupplierCard';
import AdminCard from '@components/admin/AdminCard';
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

interface GrnItem {
    id: string;
    name: string;
    unit: string;
    qty: number;
    amount: number;
    taxPercent: number;
    rate: number;
    qtyReceived?: number;
}

interface TaxBreakdownEntry {
    taxName: string;
    rate: number;
    amount: number;
}

const EditGrn: React.FC = () => {
    const navigate = useNavigate();
    // Return to the list this page was opened from (GRN or GRN Pendings)
    const listPath = useLocation().pathname.startsWith('/admin/grn-pendings') ? '/admin/grn-pendings' : '/admin/grn';
    const {id} = useParams<{id: string}>();
    const {token, user} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const isAdmin = user?.user_type === 1;

    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});

    const [showConfirmModal, setShowConfirmModal] = useState(false);

    const [grnData, setGrnData] = useState({
        _id: '',
        purchaseId: '',
        purchaseOrderId: '',
        grnNumber: '',
        grnDate: new Date(),
        billOfEntry: '',
        invoiceNumber: '',
        invoiceDate: new Date(),
        grnRemarks: '',
        userId: '',
        createdById: '',
        billFrom: '',
        billTo: '',
        statusFlag: ''
    });

    const [items, setItems] = useState<GrnItem[]>([]);
    const [breakdownItems, setBreakdownItems] = useState<BreakdownItem[]>([]);
    const [purchaseItems, setPurchaseItems] = useState<any[]>([]);
    const [selectedAdmin, setSelectedAdmin] = useState<any>(null);
    const [selectedSupplier, setSelectedSupplier] = useState<any>(null);
    const [companyDetails, setCompanyDetails] = useState<any>(null);
    const [supplierDetails, setSupplierDetails] = useState<any>(null);
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

    // Totals summary state
    const [packingForwardingCharge, setPackingForwardingCharge] = useState<number>(0);
    const [roundOffType, setRoundOffType] = useState<'plus' | 'minus'>('plus');
    const [roundOffValue, setRoundOffValue] = useState<number>(0);

    const {format} = useCurrencyFormatter();

    useEffect(() => {
        if (id) {
            fetchGrnDetails();
        }
    }, [id]);

    useEffect(() => {
        if (user && !selectedUser) {
            const currentUser: UserOption = {
                id: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };
            setSelectedUser(currentUser);
            setGrnData(prev => ({
                ...prev,
                userId: user._id || user.id,
                createdById: user._id || user.id,
            }));
        }
    }, [user]);

    // Add these functions
    const fetchCompanyDetails = async (userId: string) => {
        try {
            const response = await axios.get(`${Constants.FETCH_COMPANY_SETTINGS_URL}/${userId}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            setCompanyDetails(response.data.data);
        } catch (error) {
            console.error('Error fetching company details:', error);
        }
    };

    const fetchSupplierDetails = async (supplierId: string) => {
        try {
            const response = await axios.get(`${Constants.FETCH_SUPPLIER_BY_ID_URL}/${supplierId}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            setSupplierDetails(response.data.data);
        } catch (error) {
            console.error('Error fetching supplier details:', error);
        }
    };

    const fetchGrnDetails = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(`${Constants.GET_GRN_BY_ID_URL}/${id}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });

            const data = response.data.data;

            // Check if GRN has IIR
            if (data.hasIIR) {
                toast.error('This GRN cannot be edited because it already has an inspection report');
                navigate(listPath);
                return;
            }

            // Ensure purchaseId is stored as string
            const purchaseIdValue = typeof data.purchaseId === 'object' && data.purchaseId !== null
                ? data.purchaseId._id || data.purchaseId.id
                : data.purchaseId;

            // Set GRN data
            setGrnData({
                _id: data.id || data._id,
                purchaseId: purchaseIdValue || '',
                purchaseOrderId: data.purchaseOrderId || '',
                grnNumber: data.grnNumber || '',
                grnDate: isAdmin ? (data.grnDate ? new Date(data.grnDate) : new Date()) : new Date(),
                billOfEntry: data.billOfEntry || '',
                invoiceNumber: data.invoiceNumber || '',
                invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : new Date(),
                grnRemarks: data.grnRemarks || '',
                userId: data.userId?._id || data.userId || user?.id,
                createdById: data.createdById?._id || data.createdById || user?.id,
                billFrom: data.billFrom?.id || data.billFrom || '',
                billTo: data.billTo?.id || data.billTo || '',
                statusFlag: data.statusFlag || ''
            });

            // Set items
            setItems(data.items || []);

            // Set totals summary values
            setPackingForwardingCharge(data.packingForwardingCharge || 0);
            setRoundOffType(data.roundOffType === 'minus' ? 'minus' : 'plus');
            setRoundOffValue(data.roundOffValue || 0);


            // Set breakdown items
            setBreakdownItems(
                (data.breakdown || []).map((item: any) => ({
                    id: item.id || `${item.productId}-${Math.random()}`,
                    productId: item.productId,
                    productName: item.productName,
                    note: item.note || '',
                    quantity: item.quantity || 0,
                    traceability: item.traceability || ''
                }))
            );

            // Set purchase items for reference
            setPurchaseItems(data.purchaseItems || []);

            // fetch bill from
            if (data.billFrom) {
                const billFromId = data.billFrom.id || data.billFrom;
                setSelectedAdmin({id: billFromId, name: data.billFrom.name || 'Company'});
                await fetchCompanyDetails(billFromId);
            }

            if (data.billTo) {
                const billToId = data.billTo.id || data.billTo;
                setSelectedSupplier({id: billToId, name: data.billTo.supplier_name || 'Supplier'});
                // Use data directly if available, otherwise fetch
                if (data.billTo.supplier_name) {
                    setSupplierDetails(data.billTo);
                } else if (data.billTo.id) {
                    await fetchSupplierDetails(billToId);
                }
            }

        } catch (error) {
            console.error('Error fetching GRN details:', error);
            toast.error('Failed to load GRN details');
            navigate(listPath);
        } finally {
            setIsLoading(false);
        }
    };

    const handleFormChange = (field: keyof typeof grnData, value: any) => {
        setGrnData(prev => ({...prev, [field]: value}));
    };

    const handleItemChange = (itemId: string, field: keyof GrnItem, value: any) => {
        setItems(prev => prev.map(item => {
            if (item.id !== itemId) return item;

            const updatedItem = {...item, [field]: value};

            // Recalculate amount whenever qty (or rate) changes - item total is rate * qty only
            if (field === 'qty' || field === 'rate') {
                updatedItem.amount = updatedItem.qty * updatedItem.rate;
            }

            return updatedItem;
        }));
    };

    const handleBreakdownChange = (breakdownId: string, field: keyof BreakdownItem, value: any) => {
        setBreakdownItems(prev => prev.map(item =>
            item.id === breakdownId ? {...item, [field]: value} : item
        ));
    };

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

    const handleDeleteBreakdownRow = (breakdownId: string, productId: string) => {
        const productBreakdownCount = breakdownItems.filter(item => item.productId === productId).length;

        if (productBreakdownCount > 1) {
            setBreakdownItems(breakdownItems.filter(item => item.id !== breakdownId));
        } else {
            toast.warning('Each product must have at least one breakdown row');
        }
    };

    const getBreakdownByProduct = (productId: string) => {
        return breakdownItems.filter(item => item.productId === productId);
    };

    const getTotalBreakdownQuantityForProduct = (productId: string) => {
        return breakdownItems
            .filter(item => item.productId === productId)
            .reduce((sum, item) => sum + (item.quantity || 0), 0);
    };

    // Items subtotal = sum of (rate * qty) across all rows
    const itemsSubtotal = useMemo(() => {
        return items.reduce((sum, item) => sum + ((item.qty || 0) * (item.rate || 0)), 0);
    }, [items]);

    // Aggregate tax by name across items. Rates/names come from the purchase (not editable here);
    // only the amount is recalculated against this GRN's current rate*qty for each item.
    const overallTaxBreakdown = useMemo(() => {
        const breakdown: {[taxName: string]: {rate: number; amount: number}} = {};

        items.forEach(item => {
            const purchaseItem = purchaseItems.find(pi => pi.id === item.id);
            const baseAmount = (item.qty || 0) * (item.rate || 0);
            const taxBreakdown: TaxBreakdownEntry[] = purchaseItem?.taxBreakdown || [];

            taxBreakdown.forEach(tax => {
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
    }, [items, purchaseItems, itemsSubtotal, packingForwardingCharge]);

    const totalTax = useMemo(
        () => Object.values(overallTaxBreakdown).reduce((sum, tax) => sum + tax.amount, 0),
        [overallTaxBreakdown]
    );

    const roundOffAmount = roundOffType === 'minus' ? -(roundOffValue || 0) : (roundOffValue || 0);

    const grandTotal = itemsSubtotal + (packingForwardingCharge || 0) + totalTax + roundOffAmount;

    const validateGrnData = () => {
        const newErrors: {[key: string]: string} = {};

        // Validate items
        const hasItemsToReceive = items.some(item => item.qty > 0);
        if (!hasItemsToReceive) {
            newErrors.items = 'At least one item must be received.';
        }

        // Check if any item quantity exceeds the remaining quantity from purchase
        items.forEach((item) => {
            if (item.qty > 0) {
                const purchaseItem = purchaseItems.find(pi => pi.id === item.id);
                if (purchaseItem) {
                    const maxAllowed = purchaseItem.remainingQty + item.qty; // Current GRN qty + remaining from other GRNs
                    if (item.qty > maxAllowed) {
                        newErrors[`item_${item.id}`] = `Cannot receive more than available quantity (${maxAllowed})`;
                    }
                }
            }
        });

        // Validate breakdown quantities
        items.forEach((item) => {
            if (item.qty > 0) {
                const totalBreakdownQty = getTotalBreakdownQuantityForProduct(item.id);
                if (totalBreakdownQty > item.qty) {
                    newErrors[`breakdown_${item.id}`] = `Total breakdown quantity (${totalBreakdownQty}) exceeds invoice quantity (${item.qty}) for ${item.name}`;
                } else if (totalBreakdownQty < item.qty && totalBreakdownQty > 0) {
                    newErrors[`breakdown_${item.id}`] = `Total breakdown quantity (${totalBreakdownQty}) is less than invoice quantity (${item.qty}) for ${item.name}`;
                }
            }
        });

        setFormErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!validateGrnData()) return;

        setShowConfirmModal(true);
    };

    const confirmSubmit = async () => {
        const formData = new FormData();

        // Prepare items for submission
        const itemsForSubmission = items
            .filter(item => item.qty > 0)
            .map(item => ({
                id: item.id,
                name: item.name,
                unit: item.unit || '',
                qty: item.qty,
                amount: item.amount,
                rate: item.rate,
                taxPercent: item.taxPercent
            }));

        // Prepare breakdown data
        const breakdownData = breakdownItems
            .filter(b => b.quantity > 0)
            .map(b => ({
                productId: b.productId,
                note: b.note,
                quantity: b.quantity,
                traceability: b.traceability
            }));

        // Build form data
        for (const [key, value] of Object.entries(grnData)) {
            if (key === '_id') continue; // Skip _id field

            if (value instanceof Date) {
                const year = value.getFullYear();
                const month = String(value.getMonth() + 1).padStart(2, "0");
                const day = String(value.getDate()).padStart(2, "0");
                formData.append(key, `${year}-${month}-${day}`);
            } else if (key === 'purchaseId') {
                // Ensure purchaseId is a string, not an object
                const purchaseIdValue = typeof value === 'object' && value !== null
                    ? (value as any).id || (value as any)._id || String(value)
                    : String(value || '');
                formData.append(key, purchaseIdValue);
            } else if (typeof value !== 'object' && value !== undefined && value !== null) {
                formData.append(key, String(value));
            }
        }

        // Add arrays as JSON strings
        formData.append('items', JSON.stringify(itemsForSubmission));
        formData.append('breakdown', JSON.stringify(breakdownData));
        formData.append('updatedById', user?.id || '');
        formData.append('TotalAmount', String(grandTotal));
        formData.append('packingForwardingCharge', String(packingForwardingCharge || 0));
        formData.append('taxAmount', String(totalTax));
        formData.append('roundOffType', roundOffType);
        formData.append('roundOffValue', String(roundOffValue || 0));

        // Double-check purchaseId is set correctly
        const purchaseIdValue = typeof grnData.purchaseId === 'object' && grnData.purchaseId !== null
            ? (grnData.purchaseId as any).id || (grnData.purchaseId as any)._id
            : grnData.purchaseId;

        if (purchaseIdValue && typeof purchaseIdValue === 'string') {
            formData.set('purchaseId', purchaseIdValue);
        }

        try {
            setIsSaving(true);
            await axios.put(`${Constants.UPDATE_GRN_URL}/${id}`, formData, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data',
                },
            });

            toast.success('GRN updated successfully.');
            navigate(listPath);
        } catch (error: any) {
            console.error('Error updating GRN:', error);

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

    if (isLoading) {
        return <FullPageLoader />;
    }

    return (
        <div className="md:p-4 bg-white-50 min-h-screen border border-gray-200 rounded">
            <form onSubmit={handleSubmit}>
                <div className="max-w-7xl mx-auto space-y-4">
                    {/* Header */}
                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950">Edit GRN</h1>
                        <img src={systemSettings?.company.siteLogo} alt="" className='w-32' />
                    </div>

                    {/* Top Section */}
                    <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full">
                            <div className="w-full">
                                <label htmlFor="po-id" className="block text-sm font-medium text-gray-700 mb-1">
                                    Order ID
                                </label>
                                <input
                                    type="text"
                                    id="po-id"
                                    value={grnData.purchaseOrderId}
                                    readOnly
                                    className="border bg-gray-100 border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Order Date"
                                    value={new Date(grnData.grnDate)}
                                    onChange={(newDate) => handleFormChange('grnDate', newDate)}
                                    isRequired
                                    readOnly={!isAdmin}
                                />
                            </div>
                            <div className="w-full">
                                <label htmlFor="grn-no" className="block text-sm font-medium text-gray-700 mb-1">
                                    GRN Number
                                </label>
                                <input
                                    type="text"
                                    id="grn-no"
                                    value={grnData.grnNumber}
                                    readOnly
                                    className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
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
                                    value={grnData.billOfEntry}
                                    onChange={(e) => handleFormChange('billOfEntry', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div className="w-full">
                                <label htmlFor="invoice-no" className="block text-sm font-medium text-gray-700 mb-1">
                                    Invoice No
                                </label>
                                <input
                                    type="text"
                                    id="invoice-no"
                                    value={grnData.invoiceNumber}
                                    onChange={(e) => handleFormChange('invoiceNumber', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Invoice Date"
                                    value={grnData.invoiceDate}
                                    onChange={(newDate) => handleFormChange('invoiceDate', newDate)}
                                    isRequired
                                />
                            </div>
                        </div>
                    </div>

                    {/* Billing Section */}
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

                    {/* Items Section */}
                    <div className="bg-white rounded-lg border border-gray-200">
                        <div className="p-4">
                            {formErrors?.items && <span className="text-red-500 text-sm">{formErrors.items}</span>}
                            <div className="overflow-x-auto">
                                <table className="w-full border-separate border-spacing-0">
                                    <thead className="bg-gray-950 text-white">
                                        <tr>
                                            <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Name</th>
                                            <th className="p-3 text-left text-sm font-semibold">UOM</th>
                                            <th className="p-3 text-left text-sm font-semibold">Original Qty</th>
                                            <th className="p-3 text-left text-sm font-semibold">Received Qty</th>
                                            <th className="p-3 text-left text-sm font-semibold">Remaining Qty</th>
                                            <th className="p-3 text-left text-sm font-semibold">Current GRN Qty</th>
                                            <th className="p-3 text-left text-sm font-semibold">Total Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map((item) => {
                                            const purchaseItem = purchaseItems.find(pi => pi.id === item.id);
                                            const maxAllowed = purchaseItem ? (purchaseItem.remainingQty + item.qty) : item.qty;

                                            return (
                                                <tr key={item.id} className="bg-white text-gray-950 border-b border-gray-200 hover:bg-gray-50 text-sm">
                                                    <td className="p-3">
                                                        <input
                                                            type="text"
                                                            value={item.name}
                                                            readOnly
                                                            className="border border-gray-300 rounded-md px-2 py-1 w-full bg-gray-50"
                                                        />
                                                    </td>
                                                    <td className="p-3">
                                                        <input
                                                            type="text"
                                                            value={item.unit}
                                                            readOnly
                                                            className="border border-gray-300 rounded-md px-2 py-1 w-full bg-gray-50"
                                                        />
                                                    </td>
                                                    <td className="p-3">
                                                        <span className="px-2 py-1">{purchaseItem?.originalQty || 0}</span>
                                                    </td>
                                                    <td className="p-3">
                                                        <span className="px-2 py-1">{purchaseItem?.receivedQty || 0}</span>
                                                    </td>
                                                    <td className="p-3">
                                                        <span className="px-2 py-1 text-orange-600">{purchaseItem?.remainingQty || 0}</span>
                                                    </td>
                                                    <td className="p-3">
                                                        <input
                                                            type="number"
                                                            value={item.qty}
                                                            onChange={(e) => handleItemChange(item.id, 'qty', Number(e.target.value))}
                                                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                            max={maxAllowed}
                                                            min="0"
                                                            step="0.01"
                                                            className="border border-gray-300 rounded-md px-2 py-1 w-full focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                        />
                                                        {formErrors[`item_${item.id}`] && (
                                                            <span className="text-red-500 text-xs">{formErrors[`item_${item.id}`]}</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3">
                                                        <input
                                                            type="number"
                                                            value={item.amount}
                                                            readOnly
                                                            onChange={(e) => handleItemChange(item.id, 'amount', Number(e.target.value))}
                                                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                            max={maxAllowed}
                                                            min="0"
                                                            step="0.01"
                                                            className="border border-gray-300 rounded-md px-2 py-1 w-full focus:outline-none focus:ring-1 focus:ring-purple-600"
                                                        />

                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    {/* Quantity Breakdown Sections */}
                    {items.map((product) => {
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

                                <div className="overflow-x-auto">
                                    <table className="w-full border-separate border-spacing-0">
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
                                    </table>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleAddBreakdownRow(product.id, product.name)}
                                    className="flex items-center text-sm text-purple-600 font-semibold hover:text-purple-800 mt-3"
                                >
                                    <span className="mr-1">+</span> Add Row
                                </button>
                            </div>
                        );
                    })}

                    {/* Remarks */}
                    <div className="mt-4">
                        <label className="block text-sm font-medium text-gray-700">Remarks</label>
                        <textarea
                            value={grnData.grnRemarks || ""}
                            onChange={(e) => handleFormChange("grnRemarks", e.target.value)}
                            rows={3}
                            className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                    </div>

                    {/* User Selection */}
                    <div className="mt-4">
                        <UserSelect
                            value={selectedUser}
                            onChange={setSelectedUser}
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
                    <button
                        type='button'
                        onClick={() => navigate(listPath)}
                        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer"
                    >
                        Cancel
                    </button>
                    <SubmitButton isDisabled={isSaving} isLoading={isSaving} mode='edit' />
                </div>
            </form>

            <ConfirmationModal
                isOpen={showConfirmModal}
                title="Confirm Update"
                message="Are you sure you want to update this GRN? Please verify all details before continuing."
                confirmText="Yes, Update"
                cancelText="Cancel"
                onConfirm={confirmSubmit}
                onCancel={() => setShowConfirmModal(false)}
                isLoading={isSaving}
            />

        </div>
    );
};

export default EditGrn;