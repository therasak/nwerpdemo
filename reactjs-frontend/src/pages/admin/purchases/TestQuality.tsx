import React, {useEffect, useState} from 'react';
import DateInput from '@components/admin/DateInput';
import axios from 'axios';
import Constants from '@constants/api';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import {useDebounce} from '@hooks/useDebounce';
import {toast} from 'react-toastify';
import {useNavigate, useParams} from 'react-router-dom';
import SupplierCard from '@components/admin/SupplierCard';
import AdminCard from '@components/admin/AdminCard';
import FullPageLoader from '@components/admin/FullPageLoader';
import SubmitButton from '@components/admin/SubmitButton';
import type {OptionType, SelectedAdmin, SelectedSupplier} from '@models/common';

interface PurchaseFormData {
    _id: string;
    purchaseId: string;
    purchaseOrderId: string;
    userId: string;
    billFrom: string;
    billTo: string;
    purchaseDate: Date | null;
    status: string;
    grnNumber: string;
    grnDate: Date | null;
    testDate: Date | null;
    shippingTo: string,
    receiverName: string,
    receiverPhone: string,
    items: QualityTestItem[];
    notes: string;
    termsAndCondition: string;
    paymentMode: string;
    paymentModeSlug: string;
    checkNumber?: string;
    bank?: string | null;
    sign_type: 'digitalSignature' | 'eSignature';
    signatureId: string | null;
    signatureName: string;
    esignDataUrl: string | null;
    subTotal: number | null;
    totalTax: number | null;
    totalDiscount: number | null;
    grandTotal: number | null;
}

export interface QualityTestItem {
    id: string;
    name: string;
    qty: number;
    pass: number;
    fail: number;
    pending: number;
}

const EditQualityTesting: React.FC = () => {
    const navigate = useNavigate();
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
        grnNumber: '',
        grnDate: new Date(),
        testDate: new Date(),
        shippingTo: '',
        receiverName: '',
        receiverPhone: '',
        items: [],
        notes: '',
        termsAndCondition: '',
        paymentMode: '',
        paymentModeSlug: '',
        checkNumber: '',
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
    const [isFetching, setIsFetching] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        fetchAdminUsers();
        if (purchaseId) {
            fetchPurchase();
        }
    }, []);

    const fetchPurchase = async () => {
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_QUALITY_TESTING_URL}/${purchaseId}`, {
                headers: {'Authorization': `Bearer ${token}`},
            });

            const data = response.data.data;

            if (data) {
                if (data.billTo) {
                    let _supplier = {id: data.billTo.id, name: data.billTo.name};
                    handleSupplierChange(_supplier);
                }

                if (data.billFrom) {
                    let _admin = {id: data.billFrom.id, name: data.billFrom.name};
                    handleAdminChange(_admin);
                }

                setPurchaseFormData(prev => ({
                    ...prev,
                    _id: data.id,
                    purchaseId: data.purchaseId || '',
                    purchaseOrderId: data.purchaseOrderId || '',
                    userId: user?.id || '',
                    billFrom: data.billFrom?.id || '',
                    billTo: data.billTo?.id || '',
                    purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null,
                    status: data.status || '',
                    grnNumber: data.grnNumber || '',
                    grnDate: data.grnDate ? new Date(data.grnDate) : new Date(),
                    testDate: isAdmin ? (data.testDate ? new Date(data.testDate) : new Date()) : new Date(),
                    shippingTo: data.shippingTo || '',
                    receiverName: data.receiverName || '',
                    receiverPhone: data.receiverPhone || '',
                    items: data.items || [],
                    notes: data.notes || '',
                    termsAndCondition: data.termsAndCondition || '',
                    bank: data.bank?.id || null,
                    sign_type: data.sign_type || 'digitalSignature',
                    signatureId: data.signature?.id || null,
                    signatureName: data.signature?.name || '',
                    esignDataUrl: data.signature?.image || null
                }));
            }
        } catch (error) {
            console.error('Error fetching purchase order:', error);
        } finally {
            setIsFetching(false);
        }
    };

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
            const response = await axios.get(`${Constants.FETCH_USER_BY_ID_URL}/${user.id}`, {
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
    const handleItemChange = (
        index: number,
        field: "pass" | "fail",
        value: number
    ) => {
        setPurchaseFormData((prev) => {
            const items: QualityTestItem[] = [...prev.items];
            const currentItem = items[index];

            const pass = field === "pass" ? value : currentItem.pass;
            const fail = field === "fail" ? value : currentItem.fail;

            if (pass + fail > currentItem.qty) {
                toast.error("Pass + Fail cannot exceed quantity");
                return prev;
            }

            const pending = Math.max(currentItem.qty - pass - fail, 0);

            items[index] = {
                ...currentItem,
                pass,
                fail,
                pending,
            };
            return {
                ...prev,
                items,
            };
        });
    };

    const handleFormChange = (field: string, value: any) => {
        setPurchaseFormData(prev => ({
            ...prev,
            [field]: value,
        }));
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

    useEffect(() => {
        const fetchSuppliersByQuery = async () => {
            try {
                const response = await axios.get(`${Constants.FETCH_USERS_URL}/2`, {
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

    const saveQualityTest = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            setIsSaving(true);

            await axios.post(Constants.SAVE_QUALITY_TEST_URL,
                {
                    purchaseId,
                    testDate: purchaseFormData.testDate,
                    items: purchaseFormData.items,
                },
                {
                    headers: {Authorization: `Bearer ${token}`},
                }
            );

            toast.success("Quality test saved");
            navigate("/admin/quality-testing");
        } catch (err) {
            toast.error("Failed to save quality test");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="md:p-4 bg-white-50   min-h-screen border border-gray-200  rounded">
            <form onSubmit={saveQualityTest}>
                <div className="max-w-7xl mx-auto space-y-4">

                    {/* Header */}
                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950 ">Quality Testing</h1>
                        <img src={systemSettings?.company.siteLogo} alt="" className='w-32' />
                    </div>
                    {/* Top Section: PO Details & Logo */}
                    <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full">
                            <div className="w-full">
                                <label htmlFor="po-id" className="block text-sm font-medium text-gray-700 ">
                                    Order ID
                                </label>
                                <input
                                    type="text"
                                    id="po-id"
                                    value={purchaseFormData.purchaseOrderId}
                                    readOnly
                                    className="border bg-gray-100 border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                />
                            </div>
                            <div className="w-full">
                                <label htmlFor="po-id" className="block text-sm font-medium text-gray-700 ">
                                    Order Date
                                </label>
                                <input
                                    type="date"
                                    value={purchaseFormData.purchaseDate ? purchaseFormData.purchaseDate.toISOString().split('T')[0] : ''}
                                    readOnly
                                    className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                />
                            </div>
                            <div className="w-full">
                                <label className="block text-sm font-medium text-gray-700 ">
                                    Status
                                </label>
                                <input
                                    type="text"
                                    id="po-id"
                                    value={purchaseFormData.status}
                                    readOnly
                                    className="border bg-gray-100 border-gray-300 rounded-md px-4 py-2 w-full capitalize text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full mt-4">
                            <div className="w-full">
                                <label htmlFor="grn-no" className="block text-sm font-medium text-gray-700 ">
                                    GRN Number
                                </label>
                                <input
                                    type="text"
                                    id="grn-no"
                                    value={purchaseFormData.grnNumber}
                                    readOnly
                                    className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                />
                            </div>
                            <div className="w-full">
                                <label className="block text-sm font-medium text-gray-700 ">
                                    GRN Number
                                </label>
                                <input
                                    type="date"
                                    value={purchaseFormData.grnDate ? purchaseFormData.grnDate.toISOString().split('T')[0] : ''}
                                    readOnly
                                    className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                />
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Quality Test Date"
                                    value={purchaseFormData.testDate}
                                    onChange={(newDate) => handleFormChange('testDate', newDate)}
                                    isRequired
                                    readOnly={!isAdmin}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Billing Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white p-4 rounded-lg border border-gray-200 ">
                            <h3 className="font-bold text-gray-950 ">Bill From</h3>
                            <div>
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

                        <div className="bg-white p-4 rounded-lg border border-gray-200 ">
                            <div className="flex justify-between items-center">
                                <h3 className="font-bold text-gray-950 ">Bill To</h3>
                            </div>
                            <div>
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
                        {/* Shipping To, Receiver Name & Phone */}
                        <div className="bg-white col-span-2 p-4 rounded-lg border border-gray-200 ">
                            <h3 className="font-bold text-gray-950 ">Shipping to</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 w-full mt-4">
                                <div className="w-full">
                                    <label htmlFor="ship-address" className="block text-sm font-medium text-gray-700 ">
                                        Shipping Address
                                    </label>
                                    <input
                                        type="text"
                                        id="ship-address"
                                        value={purchaseFormData.shippingTo}
                                        readOnly
                                        className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                    />
                                </div>
                                <div className="w-full">
                                    <label htmlFor="receiver-name" className="block text-sm font-medium text-gray-700 ">
                                        Receiver Name
                                    </label>
                                    <input
                                        type="text"
                                        id="receiver-name"
                                        value={purchaseFormData.receiverName}
                                        readOnly
                                        className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                    />
                                </div>
                                <div className="w-full">
                                    <label htmlFor="receiver-phone" className="block text-sm font-medium text-gray-700 ">
                                        Receiver Phone
                                    </label>
                                    <input
                                        type="text"
                                        id="receiver-phone"
                                        value={purchaseFormData.receiverPhone}
                                        readOnly
                                        className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Items & Details Section */}
                    <div className="bg-white rounded-lg border border-gray-200">
                        <div className="p-4 space-y-4">

                            {purchaseFormData.items.map((item, index) => {

                                return (
                                    <div
                                        key={item.id}
                                        className="border border-gray-200 rounded-md p-4 space-y-3"
                                    >
                                        {/* Product Name */}
                                        <h4 className="font-semibold text-gray-950">{item.name}</h4>

                                        {/* Fields */}
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">

                                            {/* Pass */}
                                            <div>
                                                <label className="text-sm text-gray-600">Pass</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={item.pass}
                                                    onChange={(e) =>
                                                        handleItemChange(index, "pass", Number(e.target.value))
                                                    }
                                                    className="w-full border border-gray-300 rounded-md px-3 py-2"
                                                />
                                            </div>

                                            {/* Fail */}
                                            <div>
                                                <label className="text-sm text-gray-600">Fail</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={item.fail}
                                                    onChange={(e) =>
                                                        handleItemChange(index, "fail", Number(e.target.value))
                                                    }
                                                    className="w-full border border-gray-300 rounded-md px-3 py-2"
                                                />
                                            </div>

                                            {/* Pending Pass */}
                                            <div>
                                                <label className="text-sm text-gray-600">Pending</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={item.pending}
                                                    readOnly
                                                    className="w-full border border-gray-300 rounded-md px-3 py-2"
                                                />
                                            </div>

                                            {/* Quantity (Read Only) */}
                                            <div>
                                                <label className="text-sm text-gray-600">Total</label>
                                                <input
                                                    type="number"
                                                    value={item.qty}
                                                    readOnly
                                                    className="w-full bg-gray-100 border border-gray-300 rounded-md px-3 py-2"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {purchaseFormData.items.length === 0 && (
                                <p className="text-center text-gray-500 py-4">
                                    No Items Selected
                                </p>
                            )}

                        </div>
                    </div>
                </div>
                <div className="flex justify-end mt-4 gap-3">
                    <button type='button' onClick={() => navigate('/admin/quality-testing')} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer">Cancel</button>
                    <SubmitButton isDisabled={isSaving} isLoading={isSaving} mode='edit' />
                </div>
            </form>
            {isFetching && <FullPageLoader />}
        </div>
    );
};

export default EditQualityTesting;