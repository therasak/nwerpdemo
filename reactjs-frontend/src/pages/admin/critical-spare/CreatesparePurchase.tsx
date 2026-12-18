import React, {useEffect, useState, useMemo} from 'react';
import {PlusCircle} from 'lucide-react';
import DateInput from '@components/admin/DateInput';
import axios from 'axios';
import Constants from '@constants/api';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import {useDebounce} from '@hooks/useDebounce';
import {toast} from 'react-toastify';
import {useNavigate} from 'react-router-dom';
import CreateSupplierForm from '@pages/admin/purchases/CreateSupplierForm';
import FullPageLoader from '@components/admin/FullPageLoader';
import SupplierCard from '@components/admin/SupplierCard';
import AdminCard from '@components/admin/AdminCard';
import SubmitButton from '@components/admin/SubmitButton';
import type {OptionType, SelectedAdmin, SelectedSupplier} from '@models/common';
import SmartDropdown from '@components/admin/SmartDropdown';
import CreateBankAccountModal from '../invoices/CreateBankAccountModal';
import type {BankAccountCreatedResponse} from '@models/bank-account';
import {useCurrencyFormatter} from '@hooks/useCurrencyFormatter';
import AsyncSelect from 'react-select/async';
import UserSelect, {type UserOption} from '@components/admin/UserSelect';
import ConfirmationModal from '@components/admin/ConfirmationModal';
import SpareItemRow, {createEmptySpareItem} from '../critical-spare/SpareItemRow';
import type {Spare, Tax, SpareItem} from '../critical-spare/SpareItemRow';
import {useParams} from "react-router-dom";


// ================= TYPES =================


interface SpareRequestItem {
    spare: Spare | string;
    quantity: number;
}

interface SpareRequestOption {
    _id: string;
    req_number: string;
    department: string;
    reason: string;
    request_date: string;
    spares: SpareRequestItem[];
    status: string;
}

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

interface SparePurchaseFormData {
    orderNumber: string;
    orderDate: Date | null;
    spareRequest: string | null;
    orderType: 'Request' | 'New';
    status: string;
    deliveryDate: Date | null;
    currencyId: string;
    billFrom: string;
    billTo: string;
    shippingTo: string;
    receiverName: string;
    receiverPhone: string;
    spares: SpareItem[];
    amortization: number;
    freight: number;
    bank: string | null;
    createdUser: string;
}


const CreateSparePurchase: React.FC = () => {
    const navigate = useNavigate();
    const {token, user} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    const [adminUsers, setAdminUsers] = useState<OptionType[]>([]);
    const [suppliers, setSuppliers] = useState<OptionType[]>([]);
    const [supplierSearchInput, setSupplierSearchInput] = useState<string>('');
    const debouncedSupplierSearchTerm = useDebounce(supplierSearchInput, 500);

    const [selectedAdmin, setSelectedAdmin] = useState<OptionType | null>(null);
    const [selectedSupplier, setSelectedSupplier] = useState<OptionType | null>(null);
    const [companyDetails, setCompanyDetails] = useState<SelectedAdmin | null>(null);
    const [supplierDetails, setSupplierDetails] = useState<SelectedSupplier | null>(null);
    const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);

    const [taxes, setTaxes] = useState<Tax[]>([]);

    // Spare Request selection
    const [spareRequests, setSpareRequests] = useState<OptionType[]>([]);
    const [requestSearchInput, setRequestSearchInput] = useState<string>('');
    const debouncedRequestSearchTerm = useDebounce(requestSearchInput, 500);
    const [selectedRequest, setSelectedRequest] = useState<OptionType | null>(null);
    const [_isLoadingRequestDetail, setIsLoadingRequestDetail] = useState(false);
    // const [purchaseId, setPurchaseId] = useState<string | null>(null);
    const {id} = useParams();
    const isEditMode = Boolean(id);

    const [sparePurchaseId, setSparePurchaseId] = useState('');

    const [purchaseFormData, setPurchaseFormData] = useState<SparePurchaseFormData>({
        orderNumber: '',
        orderDate: new Date(),
        spareRequest: null,
        orderType: 'New',
        status: 'Pending',
        deliveryDate: null,
        currencyId: '',
        billFrom: '',
        billTo: '',
        shippingTo: '',
        receiverName: '',
        receiverPhone: '',
        spares: [createEmptySpareItem()],
        amortization: 0,
        freight: 0,
        bank: null,
        createdUser: user?.id || '',
    });

    const [bankAccounts, setBankAccounts] = useState<OptionType[]>([]);
    const [bankAccountSearchInput, setBankAccountSearchInput] = useState<string>('');
    const debouncedSearchTermBankAccount = useDebounce(bankAccountSearchInput, 500);
    const [isCreateBankAccountModalOpen, setIsCreateBankAccountModalOpen] = useState(false);

    const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});
    const [isFetching, setIsFetching] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [adminSearchInput, setAdminSearchInput] = useState<string>('');

    const {format} = useCurrencyFormatter();
    const [currencies, setCurrencies] = useState<Currency[]>([]);
    const [selectedCurrencyOption, setSelectedCurrencyOption] = useState<CurrencyOption | null>(null);
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

    const [showConfirmModal, setShowConfirmModal] = useState(false);

    const selectedCurrency = useMemo(() => {
        if (selectedCurrencyOption?.currency) {
            return selectedCurrencyOption.currency;
        }
        return currencies.find((c) => c.isDefault) || null;
    }, [selectedCurrencyOption, currencies]);

    //FETCH IF EDIT MODE 
    useEffect(() => {
        if (id) {
            fetchPurchaseOrder(id);
        }
    }, [id]);


    const fetchPurchaseOrder = async (id: string) => {
        try {
            setIsFetching(true);

            const response = await axios.get(
                `${Constants.SPARE_PURCHASE}/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            if (response.data.success) {
                const purchase = response.data.data;
                // Convert API spares to SpareItem[]
                const items: SpareItem[] = (purchase.spares || []).map(
                    (item: any) => ({
                        id: crypto.randomUUID(),

                        spareId: item.spareId?._id || item.spareId || "",

                        spareName:
                            item.spareName ||
                            item.spareId?.spareName ||
                            "",

                        spareCode:
                            item.spareCode ||
                            item.spareId?.spareCode ||
                            "",

                        spareImage:
                            item.spareId?.spareImage,

                        color:
                            item.spareId?.color,

                        price: item.price || 0,

                        unit:
                            item.unit?._id ||
                            item.unit ||
                            item.spareId?.unit?._id ||
                            item.spareId?.unit ||
                            "",

                        unitName:
                            item.unit?.unit_name ||
                            item.unit?.short_name ||
                            "",

                        description:
                            item.description ||
                            item.spareId?.description ||
                            "",

                        qty: item.qty || 1,

                        amount: item.amount || 0,

                        tax: item.tax || null,

                        taxValue: item.taxValue || 0,
                    })
                );

                // Update YOUR existing form state
                setPurchaseFormData((prev) => ({
                    ...prev,

                    orderNumber: purchase.orderNumber || "",

                    orderDate: purchase.orderDate
                        ? new Date(purchase.orderDate)
                        : new Date(),

                    spareRequest:
                        purchase.spareRequest?._id ||
                        purchase.spareRequest ||
                        null,

                    orderType:
                        purchase.orderType === "Request"
                            ? "Request"
                            : "New",

                    status:
                        purchase.status || "Pending",

                    deliveryDate:
                        purchase.deliveryDate
                            ? new Date(purchase.deliveryDate)
                            : null,

                    currencyId:
                        purchase.currencyId?._id ||
                        purchase.currencyId ||
                        "",

                    billFrom:
                        purchase.billFrom?._id ||
                        purchase.billFrom ||
                        "",

                    billTo:
                        purchase.billTo?._id ||
                        purchase.billTo ||
                        "",
                    supplier: "",
                    shippingTo:
                        purchase.shippingTo || "",

                    receiverName:
                        purchase.receiverName || "",

                    receiverPhone:
                        purchase.receiverPhone || "",

                    spares:
                        items.length > 0
                            ? items
                            : [createEmptySpareItem()],

                    amortization:
                        purchase.amortization || 0,

                    freight:
                        purchase.freight || 0,

                    bank:
                        purchase.bank?._id ||
                        purchase.bank ||
                        null,

                    createdUser:
                        purchase.createdUser?._id ||
                        purchase.createdUser ||
                        user?.id ||
                        "",
                }));

                // Set selected supplier in edit mode
                if (purchase.billTo) {
                    const supplierId =
                        purchase.billTo._id ||
                        purchase.billTo.id ||
                        purchase.billTo;

                    try {
                        const supplierResponse = await axios.get(
                            `${Constants.FETCH_SUPPLIER_BY_ID_URL}/${supplierId}`,
                            {
                                headers: {
                                    Authorization: `Bearer ${token}`,
                                },
                            }
                        );

                        const supplier = supplierResponse.data.data;

                        if (supplier) {
                            const supplierOption: OptionType = {
                                id: supplier._id || supplier.id,
                                name: supplier.supplier_name,
                            };

                            setSelectedSupplier(supplierOption);
                            setSupplierDetails(supplier);

                            setPurchaseFormData((prev) => ({
                                ...prev,
                                billTo: supplierOption.id,
                            }));
                        }
                    } catch (error) {
                        console.error("Error fetching purchase supplier:", error);
                    }
                }

                // Set Order ID displayed in the input
                setSparePurchaseId(
                    purchase.orderNumber || ""
                );

                // Set selected currency
                if (purchase.currencyId) {
                    const currency =
                        purchase.currencyId;

                    setSelectedCurrencyOption({
                        value: currency._id,
                        label: `${currency.name} (${currency.code}) - ${currency.symbol}`,
                        currency: {
                            id: currency._id,
                            name: currency.name,
                            code: currency.code,
                            symbol: currency.symbol,
                            status: currency.status,
                            amount: currency.amount,
                            isDefault: currency.isDefault,
                        },
                    });
                }

                // Set selected request
                if (purchase.spareRequest) {
                    setSelectedRequest({
                        id: purchase.spareRequest._id,
                        name: purchase.spareRequest.req_number,
                    });
                }

                toast.success("Purchase order loaded successfully.");
            }
        } catch (error: any) {
            console.error(
                "Error fetching purchase order:",
                error
            );

            toast.error(
                error?.response?.data?.message ||
                "Failed to load purchase order"
            );
        } finally {
            setIsFetching(false);
        }
    };

    // ================= INITIAL LOAD =================
    useEffect(() => {
        fetchAdminUsers();
        fetchTaxes();

        // Generate new order number ONLY in create mode
        if (!isEditMode) {
            const fetchNextId = async () => {
                try {
                    const res = await axios.get(
                        `${Constants.GET_NEXT_DOC_ID}/SPO`,
                        {
                            headers: {
                                Authorization: `Bearer ${token}`,
                            },
                        }
                    );

                    console.log(res.data)

                    setSparePurchaseId(res.data.data.id);

                    setPurchaseFormData((prev) => ({
                        ...prev,
                        orderNumber: res.data.data.id,
                    }));
                } catch (error) {
                    console.error(
                        "Error fetching next spare purchase id:",
                        error
                    );
                }
            };

            fetchNextId();
        }
    }, [isEditMode, token]);

    const fetchTaxes = async () => {
        if (!token) return;
        try {
            const response = await axios.get(Constants.FETCH_TAX_GROUPS_URL, {
                headers: {Authorization: `Bearer ${token}`},
            });
            setTaxes(response.data.data || []);
        } catch (error) {
            console.error('Error fetching taxes:', error);
            setTaxes([]);
        }
    };

    const fetchAdminUsers = async () => {
        try {
            const response = await axios.get(`${Constants.FETCH_USERS_URL}/1`, {
                headers: {Authorization: `Bearer ${token}`},
            });
            if (response.data.data.length > 0) {
                const formattedUsers = response.data.data.map((u: any) => ({
                    id: u.id,
                    name: `${u.firstName} ${u.lastName}`,
                }));
                setAdminUsers(formattedUsers);

                if (!selectedAdmin) {
                    const firstAdmin = formattedUsers[0];
                    setSelectedAdmin(firstAdmin);
                    handleAdminChange(firstAdmin);
                }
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
                const response = await axios.get(Constants.FETCH_SUPPLIER_FOR_BILL_URL, {
                    params: {search: debouncedSupplierSearchTerm, limit: 100, page: 1},
                    headers: {Authorization: `Bearer ${token}`},
                });
                if (response.data.data.length > 0) {
                    const formattedSuppliers = response.data.data.map((supplier: any) => ({
                        id: supplier.id,
                        name: supplier.supplier_name,
                    }));
                    setSuppliers(formattedSuppliers);
                } else {
                    setSuppliers([]);
                }
            } catch (error) {
                console.error('Error fetching suppliers:', error);
            }
        };
        fetchSuppliersByQuery();
    }, [debouncedSupplierSearchTerm, token]);

    useEffect(() => {
        const fetchBankAccounts = async () => {
            try {
                const response = await axios.get(Constants.FETCH_BANK_ACCOUNTS_WITH_SEARCH_URL, {
                    params: {search: debouncedSearchTermBankAccount},
                    headers: {Authorization: `Bearer ${token}`},
                });
                if (response.data.data.length > 0) {
                    const formattedBankAccounts = response.data.data.map((item: any) => ({
                        id: item.id,
                        name: item.bankName,
                    }));
                    setBankAccounts(formattedBankAccounts);
                } else {
                    setBankAccounts([]);
                }
            } catch (error) {
                console.error('Error fetching bank accounts:', error);
            }
        };
        fetchBankAccounts();
    }, [debouncedSearchTermBankAccount]);

    useEffect(() => {
        const fetchCurrencies = async () => {
            try {
                const response = await axios.get(Constants.GET_CURRENCIES_URL, {
                    headers: {Authorization: `Bearer ${token}`},
                });
                const currenciesData = response.data.data.currencies;
                setCurrencies(currenciesData);

                const defaultCurrency = currenciesData.find((c: Currency) => c.isDefault);
                if (defaultCurrency) {
                    const defaultOption: CurrencyOption = {
                        value: defaultCurrency.id,
                        label: `${defaultCurrency.name} (${defaultCurrency.code}) - ${defaultCurrency.symbol}`,
                        currency: defaultCurrency,
                    };
                    setSelectedCurrencyOption(defaultOption);
                    handleFormChange('currencyId', defaultCurrency.id);
                }
            } catch (error) {
                console.error('Error fetching currencies:', error);
                toast.error('Failed to fetch currencies.');
            }
        };
        fetchCurrencies();
    }, []);

    const loadCurrencyOptions = async (inputValue: string): Promise<CurrencyOption[]> => {
        if (!token) return [];
        try {
            const response = await axios.get(Constants.GET_CURRENCIES_URL, {
                params: {search: inputValue, limit: 20, page: 1, status: true},
                headers: {Authorization: `Bearer ${token}`},
            });
            const currenciesData = response.data.data.currencies || [];
            return currenciesData.map((currency: any) => ({
                value: currency.id,
                label: `${currency.name} (${currency.code}) - ${currency.symbol}`,
                currency,
            }));
        } catch (error) {
            console.error('Error fetching currencies:', error);
            toast.error('Failed to fetch currencies.');
            return [];
        }
    };

    // ================= SPARE REQUEST SEARCH =================
    useEffect(() => {
        const fetchSpareRequests = async () => {
            try {
                const response = await axios.get(Constants.SPARE_REQUEST_CONTROLLER, {
                    params: {search: debouncedRequestSearchTerm, page: 1, limit: 20},
                    headers: {Authorization: `Bearer ${token}`},
                });

                const list: SpareRequestOption[] = response.data.data || [];
                const formatted = list.map((r) => ({id: r._id, name: r.req_number}));
                setSpareRequests(formatted);
            } catch (error) {
                console.error('Error fetching spare requests:', error);
                setSpareRequests([]);
            }
        };
        fetchSpareRequests();
    }, [debouncedRequestSearchTerm, token]);

    // When a request number is picked, fetch its detail and fill items
    const handleRequestSelect = async (option: OptionType | null) => {
        setSelectedRequest(option);

        if (!option) {
            setPurchaseFormData((prev) => ({
                ...prev,
                spareRequest: null,
                orderType: 'New',
            }));
            return;
        }

        try {
            setIsLoadingRequestDetail(true);
            const response = await axios.get(`${Constants.SPARE_REQUEST_CONTROLLER}/${option.id}`, {
                headers: {Authorization: `Bearer ${token}`},
            });

            const requestDetail: SpareRequestOption = response.data.data;

            const items: SpareItem[] = (requestDetail.spares || []).map((entry) => {
                const spare = entry.spare as Spare;
                const price = spare?.price ?? 0;
                const unitId =
                    typeof spare?.unit === 'object' && spare?.unit ? spare.unit._id : (spare?.unit as string) || '';
                const unitName = typeof spare?.unit === 'object' && spare?.unit ? spare.unit.name : '';
                const qty = entry.quantity || 1;
                const baseAmount = qty * price;

                // Spare model carries no tax field — tax is chosen manually
                // per row after the items are pulled in from the request.
                return {
                    id: crypto.randomUUID(),
                    spareId: spare?._id || '',
                    spareName: spare?.spareName || '',
                    spareCode: spare?.spareCode || '',
                    spareImage: spare?.spareImage,
                    color: spare?.color,
                    description: spare?.description || '',
                    price,
                    unit: unitId,
                    unitName,
                    qty,
                    amount: baseAmount,
                    tax: null,
                    taxValue: 0,
                };
            });

            setPurchaseFormData((prev) => ({
                ...prev,
                spareRequest: requestDetail._id,
                orderType: 'Request',
                spares: items.length > 0 ? items : [createEmptySpareItem()],
            }));

            toast.info(`Loaded items from request ${requestDetail.req_number}`);
        } catch (error) {
            console.error('Error fetching request detail:', error);
            toast.error('Failed to load spare request details.');
        } finally {
            setIsLoadingRequestDetail(false);
        }
    };

    // ================= HANDLERS =================
    const handleUserChange = (selectedOption: UserOption | null) => {
        setSelectedUser(selectedOption);
        setPurchaseFormData((prev) => ({
            ...prev,
            createdUser: selectedOption?.id || user?.id || user?._id || '',
        }));
    };

    useEffect(() => {
        if (user && !selectedUser) {
            const currentUser: UserOption = {
                id: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };
            setSelectedUser(currentUser);
            setPurchaseFormData((prev) => ({
                ...prev,
                createdUser: user._id || user.id,
            }));
        }
    }, [user]);

    useEffect(() => {
        if (companyDetails) {
            const shippingAddress = `${companyDetails.address || ''}${companyDetails.city?.name ? ', ' + companyDetails.city.name : ''
                }${companyDetails.state?.name ? ', ' + companyDetails.state.name : ''}`;

            setPurchaseFormData((prev) => ({
                ...prev,
                shippingTo: prev.shippingTo || shippingAddress,
                receiverName: prev.receiverName || companyDetails.companyName || '',
                receiverPhone: prev.receiverPhone || companyDetails.phone || '',
            }));
        }
    }, [companyDetails]);

    const handleAdminChange = async (adminUser: OptionType) => {
        setSelectedAdmin(adminUser);
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_COMPANY_SETTINGS_URL}/${adminUser.id}`, {
                headers: {Authorization: `Bearer ${token}`},
            });
            setPurchaseFormData((prev) => ({...prev, billFrom: adminUser.id}));
            setCompanyDetails(response.data.data);
        } catch (error) {
            setCompanyDetails(null);
        } finally {
            setIsFetching(false);
        }
    };

    const handleSupplierChange = async (supplierUser: OptionType) => {
        setSelectedSupplier(supplierUser);
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_SUPPLIER_BY_ID_URL}/${supplierUser.id}`, {
                headers: {Authorization: `Bearer ${token}`},
            });
            setPurchaseFormData((prev) => ({...prev, billTo: supplierUser.id}));
            setSupplierDetails(response.data.data);
        } catch (error) {
            setSupplierDetails(null);
        } finally {
            setIsFetching(false);
        }
    };

    const handleCurrencySelect = (option: CurrencyOption | null) => {
        setSelectedCurrencyOption(option);
        handleFormChange('currencyId', option?.value || '');
    };

    const handleFormChange = (field: keyof SparePurchaseFormData, value: any) => {
        setPurchaseFormData((prev) => ({...prev, [field]: value}));
    };

    const handleAmortizationChange = (value: number) => {
        setPurchaseFormData((prev) => ({...prev, amortization: value}));
    };

    const handleFreightChange = (value: number) => {
        setPurchaseFormData((prev) => ({...prev, freight: value}));
    };

    const handleItemChange = (updatedItem: SpareItem) => {
        setPurchaseFormData((prev) => ({
            ...prev,
            spares: prev.spares.map((item) => (item.id === updatedItem.id ? updatedItem : item)),
        }));
    };

    const handleRemoveItem = (itemToRemove: SpareItem) => {
        setPurchaseFormData((prev) => ({
            ...prev,
            spares: prev.spares.filter((item) => item.id !== itemToRemove.id),
        }));
    };

    const handleNewRow = () => {
        setPurchaseFormData((prev) => ({
            ...prev,
            spares: [...prev.spares, createEmptySpareItem()],
        }));
    };

    const safeNavigate = (path: string) => {
        navigate(path);
    };

    // ================= TOTALS =================
    const {subTotal, totalTax, grandTotal} = useMemo(() => {
        const totals = purchaseFormData.spares.reduce(
            (acc, item) => {
                acc.subTotal += item.amount;
                acc.totalTax += item.taxValue;
                return acc;
            },
            {subTotal: 0, totalTax: 0}
        );

        const grand_total =
            totals.subTotal + totals.totalTax + (purchaseFormData.amortization || 0) + (purchaseFormData.freight || 0);

        return {...totals, grandTotal: grand_total};
    }, [purchaseFormData.spares, purchaseFormData.amortization, purchaseFormData.freight]);

    // ================= VALIDATION & SUBMIT =================
    const validateSparePurchaseData = () => {
        const newErrors: {[key: string]: string} = {};

        if (!purchaseFormData.orderDate) newErrors.orderDate = 'Order date is required.';
        if (!purchaseFormData.billFrom.trim()) newErrors.billFrom = 'Bill from is required.';
        if (!purchaseFormData.billTo.trim()) newErrors.billTo = 'Bill to is required.';
        if (!purchaseFormData.currencyId) newErrors.currencyId = 'Currency is required.';

        const hasItemPopulated = purchaseFormData.spares.some((item) => item.spareId);
        if (!hasItemPopulated) newErrors.spares = 'At least one spare item is required.';

        setFormErrors(newErrors);
        return newErrors;
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        const errors = validateSparePurchaseData();
        if (Object.keys(errors).length > 0) {
            const firstErrorField = Object.keys(errors)[0];
            const firstErrorElement = document.querySelector(
                `[name="${firstErrorField}"]`
            ) as HTMLInputElement | null;
            firstErrorElement?.focus();
            return;
        }

        setShowConfirmModal(true);
    };

    const saveSparePurchase = async () => {
        try {
            setIsSubmitting(true);

            const validItems = purchaseFormData.spares.filter(
                (item) => item.spareId
            );

            const payload = {
                orderNumber: purchaseFormData.orderNumber,
                orderDate: purchaseFormData.orderDate,
                spareRequest: purchaseFormData.spareRequest,
                orderType: purchaseFormData.orderType,
                status: purchaseFormData.status,
                deliveryDate: purchaseFormData.deliveryDate,
                currencyId: purchaseFormData.currencyId,
                billFrom: purchaseFormData.billFrom,
                billTo: purchaseFormData.billTo,
                shippingTo: purchaseFormData.shippingTo,
                receiverName: purchaseFormData.receiverName,
                receiverPhone: purchaseFormData.receiverPhone,

                spares: validItems.map((item) => ({
                    spareId: item.spareId,
                    spareName: item.spareName,
                    spareCode: item.spareCode,
                    price: item.price,
                    unit: item.unit || null,
                    description: item.description,
                    qty: item.qty,
                    amount: item.amount,
                    tax: item.tax,
                    taxValue: item.taxValue,
                })),

                totalAmount: grandTotal,
                amortization: purchaseFormData.amortization,
                freight: purchaseFormData.freight,
                bank: purchaseFormData.bank,
                createdUser: purchaseFormData.createdUser,
            };

            let response;

            if (isEditMode && id) {
                // UPDATE
                response = await axios.put(
                    `${Constants.SPARE_PURCHASE}/${id}`,
                    payload,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );

                toast.success(
                    response.data?.message ||
                    'Spare purchase updated successfully.'
                );

            } else {
                // CREATE
                response = await axios.post(
                    Constants.SPARE_PURCHASE,
                    payload,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );

                toast.success(
                    response.data?.message ||
                    'Spare purchase created successfully.'
                );
            }

            navigate('/admin/spare-purchase-list');

        } catch (error: any) {
            console.error('Error saving spare purchase:', error);

            if (error.response?.data?.errors) {
                setFormErrors(error.response.data.errors);
            }

            toast.error(
                error.response?.data?.message ||
                'Failed to save spare purchase.'
            );

        } finally {
            setIsSubmitting(false);
            setShowConfirmModal(false);
        }
    };

    // ================= RENDER =================
    return (
        <div className="md:p-4 bg-white-50 min-h-screen border border-gray-200 rounded">
            <form onSubmit={handleSubmit}>
                <div className="max-w-7xl mx-auto space-y-4">
                    {/* Header */}
                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950">New Spare Purchase</h1>
                        <img src={systemSettings?.company.siteLogo} alt="" className="w-32" />
                    </div>

                    {/* Top Section */}
                    <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 w-full">
                            <div className="w-full">
                                <label htmlFor="sp-id" className="block text-sm font-medium text-gray-700 mb-1">
                                    Order ID
                                </label>
                                <input
                                    type="text"
                                    id="sp-id"
                                    value={sparePurchaseId}
                                    readOnly
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div className="w-full">
                                <DateInput
                                    label="Order Date"
                                    value={purchaseFormData.orderDate}
                                    onChange={(newDate) => handleFormChange('orderDate', newDate)}
                                    isRequired
                                />
                                {formErrors?.orderDate && (
                                    <span className="text-red-500 text-sm">{formErrors.orderDate}</span>
                                )}
                            </div>

                            <div className="w-full">
                                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                                <select
                                    name="status"
                                    value={purchaseFormData.status}
                                    onChange={(e) => handleFormChange('status', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                >
                                    <option value="Pending">Pending</option>
                                    <option value="Confirmed">Confirmed</option>
                                    <option value="Received">Received</option>
                                    <option value="Cancelled">Cancelled</option>
                                </select>
                            </div>

                            <div className="w-full">
                                <DateInput
                                    label="Delivery Date"
                                    value={purchaseFormData.deliveryDate}
                                    onChange={(newDate) => handleFormChange('deliveryDate', newDate)}
                                />
                            </div>

                            {/* Request Number selection */}
                            <div className="w-full">
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Spare Request <span className="text-xs text-gray-400">(optional)</span>
                                </label>
                                <SmartDropdown
                                    items={spareRequests}
                                    value={requestSearchInput}
                                    onChange={setRequestSearchInput}
                                    onSelect={(item) => handleRequestSelect(item as OptionType)}
                                    selectedItem={selectedRequest}
                                    placeholder="Search request number..."
                                    // isLoading={isLoadingRequestDetail}
                                    serverside
                                />
                                <p className="mt-1 text-xs text-gray-500">
                                    Order Type:{' '}
                                    <span className="font-semibold text-gray-700">{purchaseFormData.orderType}</span>
                                </p>
                            </div>

                            {/* Currency Selection */}
                            <div className="w-full">
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Currency <span className="text-red-500">*</span>
                                </label>
                                <AsyncSelect
                                    cacheOptions
                                    loadOptions={loadCurrencyOptions}
                                    defaultOptions
                                    value={selectedCurrencyOption}
                                    onChange={handleCurrencySelect}
                                    placeholder="Search and select currency..."
                                    isClearable
                                    noOptionsMessage={({inputValue}) =>
                                        inputValue ? 'No currencies found' : 'Type to search currencies'
                                    }
                                    getOptionLabel={(option: CurrencyOption) => option.label}
                                    getOptionValue={(option: CurrencyOption) => option.value}
                                    className="react-select-container"
                                    classNamePrefix="react-select"
                                    styles={{
                                        control: (base) => ({
                                            ...base,
                                            borderColor: '#d1d5db',
                                            boxShadow: 'none',
                                            '&:hover': {borderColor: '#7539ff'},
                                            '&.react-select__control--is-focused': {
                                                borderColor: '#7539ff',
                                                borderWidth: '2px',
                                                boxShadow: 'none',
                                            },
                                            borderRadius: '8px',
                                            minHeight: '41px',
                                        }),
                                        option: (base, state) => ({
                                            ...base,
                                            backgroundColor: state.isSelected
                                                ? '#7539ff'
                                                : state.isFocused
                                                    ? '#f3f0ff'
                                                    : 'white',
                                            color: state.isSelected ? 'white' : '#374151',
                                            cursor: 'pointer',
                                            '&:active': {
                                                backgroundColor: state.isSelected ? '#7539ff' : '#e9e3ff',
                                            },
                                        }),
                                    }}
                                />
                                {formErrors?.currencyId && (
                                    <span className="text-red-500 text-sm">{formErrors.currencyId}</span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Billing Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white p-4 rounded-lg border border-gray-200">
                            <h3 className="font-bold text-gray-950">
                                Bill To <span className="text-red-500">*</span>
                            </h3>
                            <div className="mt-4">
                                <SmartDropdown
                                    items={adminUsers}
                                    value={adminSearchInput}
                                    onChange={setAdminSearchInput}
                                    onSelect={(item) => handleAdminChange(item as OptionType)}
                                    selectedItem={selectedAdmin}
                                    placeholder="Type to search..."
                                    serverside={false}
                                />
                                {!selectedAdmin && formErrors?.billFrom && (
                                    <span className="text-red-500 text-sm">{formErrors.billFrom}</span>
                                )}
                                {!selectedAdmin && (
                                    <p className="mt-2 text-xs text-gray-500 p-2 bg-gray-50 rounded-md font-semibold">
                                        Select admin to view company details.
                                    </p>
                                )}
                                <div className="h-4"></div>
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
                            <div className="flex justify-between items-center">
                                <h3 className="font-bold text-gray-950">
                                    Bill From <span className="text-red-500">*</span>
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setIsSupplierModalOpen(true)}
                                    className="flex items-center text-sm text-purple-600 font-semibold cursor-pointer"
                                >
                                    <PlusCircle className="h-4 w-4 mr-1" />
                                    New Supplier
                                </button>
                            </div>
                            <div className="mt-4">
                                <SmartDropdown
                                    items={suppliers}
                                    value={supplierSearchInput}
                                    onChange={setSupplierSearchInput}
                                    onSelect={(item) => handleSupplierChange(item as OptionType)}
                                    selectedItem={selectedSupplier}
                                    placeholder="Type to search..."
                                    onAddNew={() => setIsSupplierModalOpen(true)}
                                    addNewLabel="New Supplier"
                                />
                                {!selectedSupplier && formErrors?.billTo && (
                                    <span className="text-red-500 text-sm">{formErrors.billTo}</span>
                                )}
                                {!selectedSupplier && (
                                    <p className="mt-2 text-xs text-gray-500 p-2 bg-gray-50 rounded-md font-semibold">
                                        Select supplier to view vendor details
                                    </p>
                                )}
                                <div className="h-4"></div>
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

                        <div className="bg-white col-span-2 p-4 rounded-lg border border-gray-200">
                            <h3 className="font-bold text-gray-950">Shipping to</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 w-full mt-4">
                                <div className="w-full">
                                    <label htmlFor="ship-address" className="block text-sm font-medium text-gray-700">
                                        Shipping Address
                                    </label>
                                    <input
                                        type="text"
                                        id="ship-address"
                                        value={purchaseFormData.shippingTo}
                                        onChange={(e) => handleFormChange('shippingTo', e.target.value)}
                                        className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    />
                                </div>
                                <div className="w-full">
                                    <label htmlFor="receiver-name" className="block text-sm font-medium text-gray-700">
                                        Receiver Name
                                    </label>
                                    <input
                                        type="text"
                                        id="receiver-name"
                                        value={purchaseFormData.receiverName}
                                        onChange={(e) => handleFormChange('receiverName', e.target.value)}
                                        className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    />
                                </div>
                                <div className="w-full">
                                    <label htmlFor="receiver-phone" className="block text-sm font-medium text-gray-700">
                                        Receiver Phone
                                    </label>
                                    <input
                                        type="text"
                                        id="receiver-phone"
                                        value={purchaseFormData.receiverPhone}
                                        onChange={(e) => handleFormChange('receiverPhone', e.target.value)}
                                        className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Items Section */}
                    <div className="bg-white rounded-lg border border-gray-200">
                        <div className="p-4">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-lg font-semibold text-gray-800">Spares</h3>
                                {selectedCurrency && (
                                    <span className="text-sm text-gray-600">
                                        All amounts are in {selectedCurrency.code} ({selectedCurrency.symbol})
                                    </span>
                                )}
                            </div>
                            {formErrors?.spares && <span className="text-red-500 text-sm">{formErrors.spares}</span>}
                            <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                                <thead className="bg-gray-950 text-white">
                                    <tr>
                                        <th className="p-3 text-left text-sm font-semibold rounded-tl-md">
                                            Spare Code
                                        </th>
                                        <th className="p-3 text-left text-sm font-semibold">Description</th>
                                        <th className="p-3 text-left text-sm font-semibold">Unit</th>
                                        <th className="p-3 text-left text-sm font-semibold">Qty</th>
                                        <th className="p-3 text-left text-sm font-semibold">
                                            Price ({selectedCurrency?.symbol || '$'})
                                        </th>
                                        <th className="p-3 text-left text-sm font-semibold">Tax</th>
                                        <th className="p-3 text-left text-sm font-semibold">
                                            Amount ({selectedCurrency?.symbol || '$'})
                                        </th>
                                        <th className="p-3 text-left text-sm font-semibold rounded-tr-md">
                                            Action
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {purchaseFormData.spares.map((item) => (
                                        <SpareItemRow
                                            key={item.id}
                                            item={item}
                                            currencySymbol={
                                                selectedCurrency?.symbol || systemSettings?.currency.symbol || '$'
                                            }
                                            taxes={taxes}
                                            availableItems={purchaseFormData.spares}
                                            onChange={handleItemChange}
                                            onDelete={handleRemoveItem}
                                            token={token}
                                        />
                                    ))}
                                </tbody>
                            </table>
                            <div className="p-4 flex">
                                <button
                                    type="button"
                                    onClick={handleNewRow}
                                    className="flex items-center text-sm text-purple-600 font-semibold"
                                >
                                    <PlusCircle className="h-4 w-4 mr-1" />
                                    Add New Row
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                    {/* Left: Bank */}
                    <div>
                        <h3 className="text-lg font-semibold text-gray-950 mb-3">Bank Details</h3>
                        <label className="block text-sm font-medium text-gray-700">Account</label>
                        <SmartDropdown
                            items={bankAccounts}
                            value={bankAccountSearchInput}
                            onChange={(value) => {
                                setBankAccountSearchInput(value);
                                handleFormChange('bank', null);
                            }}
                            onSelect={(item) => handleFormChange('bank', (item as OptionType)?.id || null)}
                            onAddNew={() => setIsCreateBankAccountModalOpen(true)}
                            selectedItem={bankAccounts.find((item) => item.id === purchaseFormData.bank)}
                            addNewLabel="New Bank Account"
                            placeholder="Type to search Bank Account..."
                        />

                        <div className="mt-4">
                            <UserSelect
                                value={selectedUser}
                                onChange={handleUserChange}
                                label="Created By"
                                placeholder="Search and select user..."
                                error={formErrors?.createdUser}
                                required={false}
                                isClearable
                            />
                        </div>
                    </div>

                    {/* Right: Totals */}
                    <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-3">
                        <div className="flex justify-between text-sm text-gray-600">
                            <span>Amount</span>
                            <span>
                                {selectedCurrency?.symbol || systemSettings?.currency.symbol}
                                {format(subTotal)}
                            </span>
                        </div>

                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>Amortization</span>
                            <div className="flex items-center gap-2">
                                <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}</span>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={purchaseFormData.amortization}
                                    onChange={(e) => handleAmortizationChange(Number(e.target.value) || 0)}
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="w-24 text-right border border-gray-300 rounded-md px-2 py-1 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    placeholder="0.00"
                                />
                            </div>
                        </div>

                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>Freight</span>
                            <div className="flex items-center gap-2">
                                <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}</span>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={purchaseFormData.freight}
                                    onChange={(e) => handleFreightChange(Number(e.target.value) || 0)}
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="w-24 text-right border border-gray-300 rounded-md px-2 py-1 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    placeholder="0.00"
                                />
                            </div>
                        </div>

                        <div className="flex justify-between text-sm text-gray-600">
                            <span>Total Tax</span>
                            <span>
                                {selectedCurrency?.symbol || systemSettings?.currency.symbol}
                                {format(totalTax)}
                            </span>
                        </div>

                        <hr className="border-gray-200" />
                        <div className="flex justify-between font-bold text-gray-950">
                            <span>
                                Total <small className="text-xs text-gray-500 font-medium">(Rounded)</small>
                            </span>
                            <span>
                                {selectedCurrency?.symbol || systemSettings?.currency.symbol}
                                {format(grandTotal)}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Cancel and Submit Button */}
                <div className="flex justify-end mt-4 gap-3">
                    <button
                        type="button"
                        onClick={() => safeNavigate('/admin/spare-purchases-list')}
                        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer"
                    >
                        Cancel
                    </button>
                    <SubmitButton isDisabled={isSubmitting} isLoading={isSubmitting} mode="create" />
                </div>
            </form>

            {/* Create Supplier Form */}
            <CreateSupplierForm
                isOpen={isSupplierModalOpen}
                onClose={() => setIsSupplierModalOpen(false)}
                onSuccess={(newSupplier: any) => {
                    const formattedNewSupplier = {
                        id: newSupplier.id,
                        name: newSupplier.supplier_name,
                    };
                    setSuppliers([formattedNewSupplier, ...suppliers]);
                    setIsSupplierModalOpen(false);
                }}
            />

            {/* Create Bank Account Modal */}
            <CreateBankAccountModal
                isOpen={isCreateBankAccountModalOpen}
                onClose={() => setIsCreateBankAccountModalOpen(false)}
                onSuccess={(newBankAccount: BankAccountCreatedResponse) => {
                    const formattedBankAccount: OptionType = {
                        id: newBankAccount.id,
                        name: newBankAccount.bankName,
                    };
                    setBankAccounts((prevBankAccounts) => [formattedBankAccount, ...prevBankAccounts]);
                    setIsCreateBankAccountModalOpen(false);
                }}
            />

            <ConfirmationModal
                isOpen={showConfirmModal}
                title="Confirm Create"
                message="Are you sure you want to create this Spare Purchase? Please verify all details before continuing."
                confirmText="Yes, Create"
                cancelText="Cancel"
                onConfirm={saveSparePurchase}
                onCancel={() => setShowConfirmModal(false)}
                isLoading={isSubmitting}
            />
            {isFetching && <FullPageLoader />}
        </div>
    );
};

export default CreateSparePurchase;