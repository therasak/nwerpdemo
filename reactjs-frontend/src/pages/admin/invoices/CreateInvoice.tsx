import React, {useEffect, useState, useMemo, useRef} from 'react';
import {
    PlusCircle,
    Edit,
    Mail,
    // Settings, 
    Loader2Icon,
    X
} from 'lucide-react';
import DateInput from '@components/admin/DateInput';
import axios from 'axios';
import Constants from '@constants/api';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import {useDebounce} from '@hooks/useDebounce';
import Modal from '@components/admin/Modal';
import SignatureCanvas from 'react-signature-canvas';
import {numberToWords} from '@utils/converters';
import {toast} from 'react-toastify';
import {useNavigate} from 'react-router-dom';
import Switch from '@components/admin/Switch';
import FullPageLoader from '@components/admin/FullPageLoader';
import AdminCard from '@components/admin/AdminCard';
import CustomerCard from '@components/admin/CustomerCard';
import InvoiceTableRow from '@components/admin/InvoiceTableRow';
import CreateProductForm from '@components/admin/CreateProductForm';
import CreateCustomerForm from '@components/admin/CreateCustomerForm';
import CreateSignatureModal from './CreateSignatureModal';
import CreateBankAccountModal from './CreateBankAccountModal';
import type {Customer} from '@models/customer';
import type {OptionType, SelectedAdmin} from '@models/common';
import type {Product} from '@models/product';
import type {SignatureOptions} from '@models/signature';
import type {BankAccountCreatedResponse} from '@models/bank-account';
// import InvoiceNumberConfigModal from './InvoiceNumberConfigModal';
import CustomCheckbox from '@components/admin/CustomCheckbox';
import {useCurrencyFormatter} from '@hooks/useCurrencyFormatter';
import SmartDropdown from '@components/admin/SmartDropdown';
import UserSelect, {type UserOption} from '@components/admin/UserSelect';

interface TaxRate {
    _id: string;
    tax_name: string;
    tax_rate: number;
    status: boolean;
}

interface TaxGroup {
    _id: string;
    tax_name: string;
    total_tax_rate: number;
    tax_rates: TaxRate[];
    status: boolean;
    createdAt?: string;
    updatedAt?: string;
}

interface TaxBreakdown {
    taxName: string;
    rate: number;
    amount: number;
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

interface InvoiceFormData {
    invoiceNumber: string;
    invoiceDate: Date | null;
    dueDate: Date | null;
    status: string;
    referenceNo?: string;
    deliveryNote?: string;
    buyersOrderNo?: string;
    dispatchDocNo?: string;
    dispatchThrough?: string;
    termsOfDelivery?: string;
    saleOrder: string | null;
    isRecurring: boolean;
    repeatEvery: 'day' | 'week' | 'month' | 'year' | 'custom' | null;
    customIntervalNumber: number | null;
    customIntervalType: 'day' | 'week' | 'month' | 'year' | null;
    startOn: Date | null;
    endsOn: Date | null;
    neverExpire: boolean;
    billFrom: string;
    billTo: string;
    items: ExtendedProductItem[];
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
    amortization: number;
    freight: number;
    currencyId: string;
    taxBreakdown?: {
        [key: string]: number;
    };
    createdById: string;
    purchaseValue?: number;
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
}

interface SaleOrder {
    id: string;
    saleOrderNumber: string;
}

// Extended ProductItem interface to include tax breakdown
interface ExtendedProductItem extends ProductItem {
    taxBreakdown?: TaxBreakdown[];
    currencyId?: string;
    currencySymbol?: string;
    code?: string;
    hsn_number?: string;
    mrin?: string;
    productId?: string;
    maximumQty?: number;
}

// Sale Order interface with populated billFrom and billTo
interface SaleOrder {
    id: string;
    saleOrderNumber: string;
    billFrom?: {
        id: string;
        email: string;
        phone: string;
    };
    billTo?: {
        id: string;
        name: string;
        email: string;
        phone: string;
        image: string;
        billingAddress?: {
            addressLine1: string;
            city: string;
            state: string;
            country: string;
        };
    };
    items?: ExtendedProductItem[];
    poNumber?: string;  // Add this
    poDate?: string;
}


const CreateInvoice: React.FC = () => {
    const navigate = useNavigate();
    const {token, user} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    const {format} = useCurrencyFormatter();

    const [adminUsers, setAdminUsers] = useState<OptionType[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);

    const [customerSearchInput, setCustomerSearchInput] = useState<string>('');
    const debouncedSearchTermCustomer = useDebounce(customerSearchInput, 500);
    const [selectedAdmin, setSelectedAdmin] = useState<OptionType | null>(null);
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [companyDetails, setCompanyDetails] = useState<SelectedAdmin | null>(null);
    const [customerDetails, setCustomerDetails] = useState<Customer | null>(null);

    const [isProductModalOpen, setIsProductModalOpen] = useState(false);
    const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);

    const [invoiceFormData, setInvoiceFormData] = useState<InvoiceFormData>({
        invoiceNumber: '',
        invoiceDate: new Date(),
        dueDate: null,
        status: 'DRAFT',
        saleOrder: null,
        referenceNo: "",
        deliveryNote: "",
        buyersOrderNo: "",
        dispatchDocNo: "",
        dispatchThrough: "",
        termsOfDelivery: "",
        isRecurring: false,
        repeatEvery: null,
        customIntervalNumber: null,
        customIntervalType: null,
        startOn: new Date(),
        endsOn: null,
        neverExpire: true,
        billFrom: '',
        billTo: '',
        items: [
            {
                id: crypto.randomUUID(),
                name: '',
                unit: '',
                qty: 1,
                rate: 0,
                discount: 0,
                discount_type: 'Fixed',
                tax: 0,
                amount: 0,
                taxBreakdown: [],
                currencyId: '',
                currencySymbol: ''
            }
        ],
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
        grandTotal: null,
        amortization: 0,
        freight: 0,
        currencyId: '',
        createdById: user?.id || '',
        taxBreakdown: {},
        purchaseValue: 0
    });

    // Edit Modal State
    const [isEditProductModalOpen, setIsEditProductModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<ProductItem | null>(null);
    const [taxes, setTaxes] = useState<TaxGroup[]>([]);
    const [currentTaxGroupId, setCurrentTaxGroupId] = useState<string>('');
    const [currencies, setCurrencies] = useState<Currency[]>([]);
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

    // Add this new state at the top with other state declarations
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [pendingAction, setPendingAction] = useState<'draft' | 'send' | null>(null);

    // Extra Information State
    const [activeInfoTab, setActiveInfoTab] = useState<'notes' | 'termsAndCondition' | 'bank'>('notes');
    const [bankAccounts, setBankAccounts] = useState<OptionType[]>([]);
    const [manualSignatures, setManualSignatures] = useState<SignatureOptions[]>([]);
    const [isSignatureModalOpen, setSignatureModalOpen] = useState(false);
    const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});
    const sigPadRef = useRef<SignatureCanvas>(null);
    const [isFetching, setIsFetching] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [signatureSearchInput, setSignatureSearchInput] = useState<string>('');
    const debouncedSearchTermSignature = useDebounce(signatureSearchInput, 500);
    const [isCreateSignModalOpen, setIsCreateSignModalOpen] = useState(false);
    const [bankAccountSearchInput, setBankAccountSearchInput] = useState<string>('');
    const debouncedSearchTermBankAccount = useDebounce(bankAccountSearchInput, 500);
    const [isCreateBankAccountModalOpen, setIsCreateBankAccountModalOpen] = useState(false);
    const [adminSearchInput, setAdminSearchInput] = useState<string>('');
    // const [invoiceNumberConfigModalOpen, setInvoiceNumberConfigModalOpen] = useState(false);
    const [isLoading, _setIsLoading] = useState(false);
    const [repeatEverySearchKeyword, setRepeatEverySearchKeyword] = useState<string>('');
    const [customIntervalTypeSearchKeyword, setCustomIntervalTypeSearchKeyword] = useState<string>('');

    const [saleOrders, setSaleOrders] = useState<SaleOrder[]>([]);

    const selectedCurrency = useMemo(() => {
        return currencies.find(c => c.id === invoiceFormData.currencyId) || currencies.find(c => c.isDefault) || null;
    }, [currencies, invoiceFormData.currencyId]);


    const [showSaleOrderDropdown, setShowSaleOrderDropdown] = useState(false);
    const [saleOrderSearch, setSaleOrderSearch] = useState("");
    const [selectedSaleOrder, setSelectedSaleOrder] = useState<SaleOrder | null>(null);
    const saleOrderDropdownRef = useRef<HTMLUListElement>(null);
    const saleOrderWrapperRef = useRef<HTMLDivElement>(null);
    const [saleOrderSearchInput, setSaleOrderSearchInput] = useState<string>('');
    const debouncedSaleOrderSearch = useDebounce(saleOrderSearchInput, 500);
    const [mrinData, setMrinData] = useState<any>(null);

    const [nextINV, setNextINV] = useState("");

    // Close on outside click
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (saleOrderWrapperRef.current && !saleOrderWrapperRef.current.contains(e.target as Node)) {
                setShowSaleOrderDropdown(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const filteredSaleOrders = saleOrders.filter(so =>
        so.saleOrderNumber.toLowerCase().includes(saleOrderSearch.toLowerCase())
    );

    useEffect(() => {
        fetchAdminUsers();
        fetchTaxes();
        // fetchNextInvoiceNumber();
        fetchCurrencies();
        fetchNextId();
    }, []);

    const fetchNextId = async () => {
        const res = await axios.get(`${Constants.GET_NEXT_DOC_ID}/INV`,
            {
                headers: {'Authorization': `Bearer ${token}`}
            }
        );
        setNextINV(res.data.data.id);
    };

    // const fetchNextInvoiceNumber = async () => {
    //     try {
    //         setIsLoading(true);
    //         const response = await axios.get(Constants.FETCH_NEXT_INVOICE_NO_URL, {
    //             headers: { 'Authorization': `Bearer ${token}` }
    //         });
    //         let data = response.data.data;
    //         if (data) {
    //             if (data.invoiceNumberType === 'auto') {
    //                 sessionStorage.setItem('defaultNextInvNo', data.nextInvoiceNumber);
    //                 sessionStorage.setItem('nextInvoiceNo', data.nextInvoiceNumber);
    //                 setInvoiceFormData(prev => ({ ...prev, invoiceNumber: data.nextInvoiceNumber }));
    //             } else {
    //                 sessionStorage.setItem('defaultNextInvNo', data.nextInvoiceNumber);
    //                 sessionStorage.setItem('nextInvoiceNo', data.nextInvoiceNumber);
    //                 setInvoiceFormData(prev => ({ ...prev, invoiceNumber: '' }));
    //             }
    //         }
    //     } catch (error) {
    //         toast.error('Failed to fetch next invoice number.');
    //     } finally {
    //         setIsLoading(false);
    //     }
    // }

    const repeatEveryOptions = [
        {id: 'day', name: 'Day'},
        {id: 'week', name: 'Week'},
        {id: 'month', name: 'Month'},
        {id: 'year', name: 'Year'},
        {id: 'custom', name: 'Custom'}
    ];
    const customIntervalTypeOptions = [
        {id: 'day', name: 'Day(s)'},
        {id: 'week', name: 'Week(s)'},
        {id: 'month', name: 'Month(s)'},
        {id: 'year', name: 'Year(s)'}
    ];

    const handleRepeatEverySelect = (option: OptionType) => {
        if (option) {
            setRepeatEverySearchKeyword('');
            setInvoiceFormData(prev => ({...prev, repeatEvery: option.id as 'day' | 'week' | 'month' | 'year' | 'custom'}));
        } else {
            setInvoiceFormData(prev => ({...prev, repeatEvery: null}));
        }
    }

    const handleIntervalTypeSelect = (option: OptionType) => {
        if (option) {
            setCustomIntervalTypeSearchKeyword('');
            setInvoiceFormData(prev => ({...prev, customIntervalType: option.id as 'day' | 'week' | 'month' | 'year'}));
        } else {
            setInvoiceFormData(prev => ({...prev, customIntervalType: null}));
        }
    }

    const fetchTaxes = async () => {
        if (!token) return;
        try {
            const response = await axios.get(Constants.FETCH_TAX_GROUPS_URL, {
                headers: {'Authorization': `Bearer ${token}`}
            });

            setTaxes(response.data.data);
        } catch (error) {
            console.error('Error fetching taxes:', error);
            setTaxes([]);
        }
    };

    // console.log("SO", selectedSaleOrder)

    const fetchSaleOrders = async () => {
        try {
            const response = await axios.get(Constants.FETCH_SALE_ORDERS_URL, {
                params: {search: debouncedSaleOrderSearch, limit: 10, page: 1},

                headers: {'Authorization': `Bearer ${token}`}
            });

            const saleOrdersData = response.data.data;
            // console.log("saleOrdersData", saleOrdersData);

            const mapped = saleOrdersData.map((order: any) => ({
                id: order.id,
                saleOrderNumber: order.saleOrderNumber,
                billFrom: order.billFrom,
                billTo: order.billTo,
                items: order.items,
                poNumber: order.poNumber,
                poDate: order.poDate
            }));

            setSaleOrders(mapped);
        } catch (error) {
            console.error('Error fetching sale orders:', error);
        }
    };

    // Handle Function for saleOrder
    const handleSaleOrderSelect = async (so: SaleOrder) => {
        console.log("SO", so)
        setSelectedSaleOrder(so);
        setSaleOrderSearch("");
        setShowSaleOrderDropdown(false);
        setInvoiceFormData(prev => ({
            ...prev,
            saleOrder: so.id,
            buyersOrderNo: so.poNumber || '',  // Set PO Number to buyersOrderNo
            referenceNo: so.poDate || '',
            items: [createEmptyItem()]      // Set PO Date to referenceNo
        }));

        try {
            const mrinResponse = await axios.get(`${Constants.FETCH_MRIN_DETAILS_URL}/${so.id}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            setMrinData(mrinResponse.data.data);
            console.log("MRIN Data", mrinResponse.data.data);
        } catch (error) {
            console.error('Failed to fetch MRIN details:', error);
            setMrinData(null);
        }


        // Auto-fill billFrom
        if (so.billFrom?.id) {
            try {
                setIsFetching(true);
                const response = await axios.get(`${Constants.FETCH_COMPANY_SETTINGS_URL}/${so.billFrom.id}`, {
                    headers: {'Authorization': `Bearer ${token}`}
                });
                const adminOption: OptionType = {id: so.billFrom.id, name: response.data.data.companyName || so.billFrom.email};
                setSelectedAdmin(adminOption);
                setCompanyDetails(response.data.data);
                setInvoiceFormData(prev => ({...prev, billFrom: so.billFrom!.id}));
            } catch {
                console.error('Failed to fetch company details for billFrom');
            } finally {
                setIsFetching(false);
            }
        }

        // Auto-fill billTo
        if (so.billTo?.id) {
            const customer: Customer = {
                id: so.billTo.id,
                name: so.billTo.name,
                email: so.billTo.email,
                phone: so.billTo.phone,
                image: so.billTo.image,
            } as Customer;
            setSelectedCustomer(customer);
            setCustomerDetails(customer);
            setInvoiceFormData(prev => ({...prev, billTo: so.billTo!.id}));
        }
    };

    useEffect(() => {
        fetchSaleOrders();
    }, [debouncedSaleOrderSearch]);

    // Fetch currencies
    const fetchCurrencies = async () => {
        try {
            const response = await axios.get(Constants.GET_CURRENCIES_URL, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            const currenciesData = response.data.data.currencies;
            setCurrencies(currenciesData);

            // Set default currency
            const defaultCurrency = currenciesData.find((c: Currency) => c.isDefault);
            if (defaultCurrency) {
                handleCurrencyChange(defaultCurrency.id, defaultCurrency);
            }
        } catch (error) {
            console.error("Error fetching currencies:", error);
            toast.error("Failed to fetch currencies.");
        }
    };

    useEffect(() => {
        const fetchBankAccounts = async () => {
            try {
                const response = await axios.get(Constants.FETCH_BANK_ACCOUNTS_WITH_SEARCH_URL, {
                    params: {search: debouncedSearchTermBankAccount},
                    headers: {'Authorization': `Bearer ${token}`}
                });
                if (response.data.data.length > 0) {
                    const formattedBankAccounts = response.data.data.map((item: any) => {
                        return {
                            id: item.id,
                            name: item.bankName
                        }
                    });

                    setBankAccounts(formattedBankAccounts);
                } else {
                    setBankAccounts([]);
                }
            } catch (error) {
                console.error("Error fetching bank accounts:", error);
            }
        }
        fetchBankAccounts();
    }, [debouncedSearchTermBankAccount]);


    useEffect(() => {
        const fetchManualSignatures = async () => {
            try {
                const response = await axios.get(Constants.FETCH_SIGNATURES_WITH_SEARCH_URL, {
                    params: {search: debouncedSearchTermSignature},
                    headers: {'Authorization': `Bearer ${token}`}
                });
                if (response.data.data.length > 0) {
                    const formattedSignatures = response.data.data.map((item: any) => {
                        return {
                            id: item.id,
                            name: item.signatureName,
                            imageUrl: item.signatureImage
                        }
                    });

                    setManualSignatures(formattedSignatures);
                } else {
                    setManualSignatures([]);
                }
            } catch (error) {
                console.error("Error fetching manual signatures:", error);
            }
        }

        fetchManualSignatures();
    }, [debouncedSearchTermSignature]);

    // Handle user selection change
    const handleUserChange = (selectedOption: UserOption | null) => {
        setSelectedUser(selectedOption);
        setInvoiceFormData(prev => ({
            ...prev,
            createdById: selectedOption?.id || user?.id || user?._id || '',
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
            setInvoiceFormData(prev => ({
                ...prev,
                createdById: user._id || user.id,
            }));
        }
    }, [user]);

    const handleCurrencyChange = (currencyId: string, currency: Currency) => {
        setInvoiceFormData(prev => ({
            ...prev,
            currencyId: currencyId,
            items: prev.items.map(item => ({
                ...item,
                currencyId: currencyId,
                currencySymbol: currency.symbol
            }))
        }));
    };

    const handleAdminChange = async (user: OptionType) => {
        setSelectedAdmin(user);
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_COMPANY_SETTINGS_URL}/${user.id}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            //set billFrom to formData
            setInvoiceFormData(prev => ({...prev, billFrom: user.id}));
            setCompanyDetails(response.data.data);
        } catch (error) {
            setCompanyDetails(null);
            setInvoiceFormData(prev => ({...prev, billFrom: ''}));
            setSelectedAdmin(null);
        } finally {
            setIsFetching(false);
        }
    };

    const handleCustomerChange = async (user: Customer) => {
        if (user) {
            setSelectedCustomer(user);
            setInvoiceFormData(prev => ({...prev, billTo: user.id}));
            setCustomerDetails(user);
        } else {
            setSelectedCustomer(null);
            setInvoiceFormData(prev => ({...prev, billTo: ''}));
        }
    };

    // --- ITEM & FORM HANDLERS ---
    const handleFormChange = (field: keyof InvoiceFormData, value: any) => {
        setInvoiceFormData(prev => ({...prev, [field]: value}));
    };

    const handleAmortizationChange = (value: number) => {
        setInvoiceFormData(prev => ({
            ...prev,
            amortization: value
        }));
    };

    const handleFreightChange = (value: number) => {
        setInvoiceFormData(prev => ({
            ...prev,
            freight: value
        }));
    };

    const handleRemoveItem = (itemToRemove: ProductItem) => {
        handleFormChange('items', invoiceFormData.items.filter(item => item.id !== itemToRemove.id));
    };

    const handleEditItem = (itemToEdit: ProductItem) => {
        setEditingItem({...itemToEdit});
        setIsEditProductModalOpen(true);
    };

    // Calculate tax breakdown for an item
    const calculateTaxBreakdown = (item: {qty: number; rate: number; discount: number}, selectedTaxGroup: TaxGroup | undefined): TaxBreakdown[] => {
        if (!selectedTaxGroup || !selectedTaxGroup.tax_rates || selectedTaxGroup.tax_rates.length === 0) {
            return [];
        }

        const subtotal = item.qty * item.rate;
        const discountAmount = item.discount || 0;
        const taxableAmount = Math.max(0, subtotal - discountAmount);

        return selectedTaxGroup.tax_rates.map(taxRate => ({
            taxName: taxRate.tax_name,
            rate: taxRate.tax_rate,
            amount: (taxableAmount * taxRate.tax_rate) / 100
        }));
    };

    // Calculate overall tax breakdown across all items
    const overallTaxBreakdown = useMemo(() => {
        const breakdown: {[key: string]: number} = {};

        invoiceFormData.items.forEach(item => {
            if (item.taxBreakdown) {
                item.taxBreakdown.forEach(tax => {
                    const key = tax.taxName;
                    breakdown[key] = (breakdown[key] || 0) + tax.amount;
                });
            }
        });

        return breakdown;
    }, [invoiceFormData.items]);

    const handleEditingItemChange = (field: keyof ProductItem, value: string | number) => {
        setEditingItem(prev => {
            if (!prev) return null;

            // Fields that should be treated as numbers
            const numericFields = ['qty', 'rate', 'discount_value'] as (keyof ProductItem)[];
            let newValue: string | number = value;

            if (numericFields.includes(field)) {
                newValue = Number(value) || 0;
            }

            const updatedItem = {...prev, [field]: newValue} as any;

            // Extract and normalize fields
            const qty = Number(updatedItem.qty || 0);
            const rate = Number(updatedItem.rate || 0);
            let discount_value = Number(updatedItem.discount_value || 0);
            const discount_type = updatedItem.discount_type || 'Fixed';
            const tax_group_id = updatedItem.tax_group_id;

            const subtotal = qty * rate;

            // Find tax group and calculate tax BEFORE discount
            const selectedTaxGroup = taxes.find(t => String(t._id) === String(tax_group_id));
            const taxRate = selectedTaxGroup?.total_tax_rate || 0;
            const totalTax = (subtotal * taxRate) / 100;

            const subtotalWithTax = subtotal + totalTax;

            // Clamp discount_value based on type
            if (discount_type === 'Percentage') {
                if (discount_value < 0) discount_value = 0;
                if (discount_value > 100) discount_value = 100;
            } else {
                // Fixed discount cannot exceed subtotalWithTax
                if (discount_value < 0) discount_value = 0;
                if (discount_value > subtotalWithTax) discount_value = subtotalWithTax;
            }

            // Calculate discount amount (after tax)
            const discountAmount =
                discount_type === 'Percentage'
                    ? (subtotalWithTax * discount_value) / 100
                    : discount_value;

            // Ensure discount never exceeds total with tax
            const safeDiscountAmount = Math.min(discountAmount, subtotalWithTax);

            // Final amount after discount
            const newAmount = subtotalWithTax - safeDiscountAmount;

            return {
                ...updatedItem,
                qty,
                rate,
                discount_value,
                discount_type: discount_type ?? 'Fixed',
                discount: safeDiscountAmount,
                tax: totalTax,
                amount: newAmount,
            } as ProductItem;
        });
    };
    const handleUpdateItem = () => {
        if (!editingItem) return;
        const updatedItems = invoiceFormData.items.map(item =>
            item.id === editingItem.id ? editingItem : item
        );
        handleFormChange('items', updatedItems);
        setIsEditProductModalOpen(false);
        setEditingItem(null);
    };

    // --- SIGNATURE HANDLERS ---
    const clearSignature = () => sigPadRef.current?.clear();
    const saveSignature = () => {
        if (sigPadRef.current) {
            const dataUrl = sigPadRef.current.getCanvas().toDataURL('image/png');
            handleFormChange('esignDataUrl', dataUrl);
            setSignatureModalOpen(false);
        }
    };

    // --- DYNAMIC CALCULATIONS ---
    const {subTotal, totalTax, totalDiscount, grandTotal} = useMemo(() => {
        const totals = invoiceFormData.items.reduce((acc, item) => {
            acc.subTotal += item.rate * item.qty;
            acc.totalDiscount += item.discount;
            acc.totalTax += item.tax;
            return acc;
        }, {subTotal: 0, totalTax: 0, totalDiscount: 0});

        let grand_total = totals.subTotal
            - totals.totalDiscount
            + totals.totalTax
            + (invoiceFormData.amortization || 0)
            + (invoiceFormData.freight || 0);

        // const grandTotalInteger = Math.floor(grand_total);

        // Calculate purchase value in base currency (system currency)
        const purchaseValue = selectedCurrency?.amount
            ? Number((grand_total * selectedCurrency.amount).toFixed(4))
            : Number(grand_total.toFixed(4));

        setInvoiceFormData(prev => ({
            ...prev,
            subTotal: totals.subTotal,
            totalTax: totals.totalTax,
            totalDiscount: totals.totalDiscount,
            grandTotal: grand_total,
            taxBreakdown: overallTaxBreakdown,
            purchaseValue: purchaseValue
        }));

        return {...totals, grandTotal: grand_total};

    }, [invoiceFormData.items, overallTaxBreakdown, invoiceFormData.amortization, invoiceFormData.freight]);

    const totalInWords = useMemo(() => {
        if (grandTotal <= 0) return 'Zero';
        const grandTotalInteger = Math.floor(grandTotal);
        return numberToWords(grandTotalInteger);
    }, [grandTotal]);

    const selectedManualSignatureImage = useMemo(() => {
        return manualSignatures.find(sig => sig.id === invoiceFormData.signatureId)?.imageUrl || null;
    }, [invoiceFormData.signatureId, manualSignatures]);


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
        const fetchCustomersByQuery = async () => {
            try {
                const response = await axios.get(`${Constants.GET_CUSTOMERS_WITH_SEARCH_URL}`, {
                    params: {search: debouncedSearchTermCustomer, limit: 100, page: 1},
                    headers: {'Authorization': `Bearer ${token}`}
                });
                let data = response.data.data;
                if (data.customers.length > 0) {
                    setCustomers(response.data.data.customers);
                } else {
                    setCustomers([]);
                }
            } catch (error) {
                console.error('Error fetching customers:', error);
            }
        }
        fetchCustomersByQuery();
    }, [debouncedSearchTermCustomer, token]);


    const createEmptyItem = (): ExtendedProductItem => ({
        id: crypto.randomUUID(),
        name: '',
        unit: '',
        qty: 1,
        rate: 0,
        discount: 0,
        discount_type: 'Fixed',
        tax: 0,
        amount: 0,
        taxBreakdown: [],
        currencyId: selectedCurrency?.id || '',
        currencySymbol: selectedCurrency?.symbol || '',
        code: '',
        hsn_number: ''
    });

    // Unified tax handler - updates ALL items when ANY tax is changed
    const handleTaxChange = (_itemId: string, taxGroupId: string) => {
        setCurrentTaxGroupId(taxGroupId);
        const selectedTaxGroup = taxes.find(t => t._id === taxGroupId);

        // console.log("iv", invoiceFormData)
        setInvoiceFormData(prev => {
            const updatedItems = prev.items.map(item => {
                // Skip items with no name (empty rows)
                if (!item.name) return item;  //  add this

                const subtotal = item.qty * item.rate;
                const discountAmount = item.discount || 0;

                const taxBreakdown = selectedTaxGroup
                    ? calculateTaxBreakdown(
                        {qty: item.qty, rate: item.rate, discount: discountAmount},
                        selectedTaxGroup
                    )
                    : [];

                const totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);
                const newAmount = subtotal - discountAmount;

                return {
                    ...item,
                    tax_group_id: taxGroupId,
                    tax: totalTax,
                    amount: newAmount,
                    taxBreakdown
                };
            });

            return {
                ...prev,
                items: updatedItems,
                taxBreakdown: overallTaxBreakdown
            };
        });

        if (selectedTaxGroup) {
            toast.info(`Applied ${selectedTaxGroup.tax_name} to all items`);
        } else {
            toast.info('Removed tax from all items');
        }
    };

    const handleInLineItemChange = async (product: ExtendedProductItem, rowId: string) => {
        const selectedTaxGroup = taxes.find(t => t._id === currentTaxGroupId);
        const previousItem = invoiceFormData.items.find(item => item.id === rowId);

        const isFreshProductSearchSelection =
            previousItem &&
            previousItem.productId !== product.productId &&
            !product.mrin;

        let qty = product.qty;
        let maximumQty = previousItem?.maximumQty; // carry forward existing cap by default

        if (
            isFreshProductSearchSelection &&
            invoiceFormData.saleOrder &&
            invoiceFormData.invoiceDate
        ) {
            try {
                const res = await axios.get(Constants.FETCH_AVAILABLE_QTY_URL, {
                    params: {
                        saleOrderId: invoiceFormData.saleOrder,
                        productId: product.productId,
                        invoiceDate: invoiceFormData.invoiceDate.toISOString()
                    },
                    headers: {Authorization: `Bearer ${token}`}
                });
                qty = res.data?.data?.qty ?? product.qty;
                maximumQty = qty; // new cap whenever a fresh product is selected
            } catch (error) {
                console.error('Failed to fetch available qty:', error);
            }
        }

        // ── NEW: enforce the cap on every change, including manual qty edits from InvoiceTableRow ──
        if (
            !isFreshProductSearchSelection &&        // don't reject the autofill itself
            maximumQty !== undefined &&
            qty > maximumQty
        ) {
            toast.warning(`Quantity (${qty}) exceeds available limit of ${maximumQty}`);
            qty = maximumQty; // clamp instead of rejecting outright
        }

        const {rate, discount_value, discount_type} = product;
        const subtotal = qty * rate;

        const discountAmount = discount_type === 'Percentage'
            ? (subtotal * (discount_value || 0)) / 100
            : (discount_value || 0);

        const discountedSubtotal = subtotal - discountAmount;

        const taxBreakdown = currentTaxGroupId && selectedTaxGroup
            ? calculateTaxBreakdown({qty, rate, discount: discountAmount}, selectedTaxGroup)
            : [];

        const totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);
        const newAmount = discountedSubtotal;

        const updatedProduct = {
            ...product,
            qty,
            maximumQty,
            discount: discountAmount,
            tax: totalTax,
            amount: newAmount,
            tax_group_id: currentTaxGroupId || undefined,
            currencyId: selectedCurrency?.id || '',
            currencySymbol: selectedCurrency?.symbol || '',
            taxBreakdown
        };

        setInvoiceFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => item.id === rowId ? updatedProduct : item)
        }));
    };

    const handleNewProductCreated = (product: Product) => {
        const discount_type = product.discount?.type;
        const discount_value = product.discount?.value;
        const rate = product.prices?.selling ?? 0;
        const qty = 1;
        const subtotal = rate * qty;

        const discountAmount = discount_type === 'Percentage'
            ? (subtotal * (discount_value || 0)) / 100
            : (discount_value || 0);

        // Use current tax group instead of product's tax
        let taxBreakdown: TaxBreakdown[] = [];
        let totalTax = 0;

        if (currentTaxGroupId) {
            const selectedTaxGroup = taxes.find(t => t._id === currentTaxGroupId);
            if (selectedTaxGroup) {
                taxBreakdown = calculateTaxBreakdown(
                    {qty, rate, discount: discountAmount},
                    selectedTaxGroup
                );
                totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);
            }
        }

        // Amount is subtotal - discount (without tax)
        const newAmount = subtotal - discountAmount;

        let updated = false;
        setInvoiceFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => {
                if (!updated && item.name === "") {
                    updated = true;
                    return {
                        ...item,
                        id: product.id,
                        name: product.name,
                        unit: product.unit?.name ?? '',
                        code: product.code,
                        hsn_number: product.hsn_number,
                        qty: qty,
                        rate: product.prices?.selling ?? 0,
                        amount: newAmount,
                        discount: discountAmount,
                        tax: totalTax,
                        tax_group_id: currentTaxGroupId || undefined,
                        discount_type: product.discount?.type || "Fixed",
                        discount_value: product.discount?.value,
                        currencyId: selectedCurrency?.id || '',
                        currencySymbol: selectedCurrency?.symbol || '',
                        taxBreakdown
                    };
                }
                return item;
            })
        }));
        setIsProductModalOpen(false);
    };

    const handleNewRow = () => {
        // Calculate tax for new item using current tax group
        let taxBreakdown: TaxBreakdown[] = [];
        let totalTax = 0;

        if (currentTaxGroupId) {
            const selectedTaxGroup = taxes.find(t => t._id === currentTaxGroupId);
            if (selectedTaxGroup) {
                // For a new empty row with rate 0, tax should be 0
                taxBreakdown = calculateTaxBreakdown({qty: 1, rate: 0, discount: 0}, selectedTaxGroup);
                totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);
            }
        }

        setInvoiceFormData((prev) => ({
            ...prev,
            items: [...prev.items, {
                id: crypto.randomUUID(),
                name: '',
                unit: '',
                qty: 1,
                rate: 0,
                discount: 0,
                discount_type: 'Fixed',
                tax: totalTax,
                amount: 0, // Amount without tax (0 - 0 = 0)
                tax_group_id: currentTaxGroupId || undefined,
                currencyId: selectedCurrency?.id || '',
                currencySymbol: selectedCurrency?.symbol || '',
                taxBreakdown,
                code: '',
                hsn_number: ''
            }]
        }));
    };

    const validateQuotationData = () => {
        // Add your validation logic here
        const newErrors: {[key: string]: string} = {};
        //order date required
        if (!invoiceFormData.invoiceDate) newErrors.invoiceDate = 'Invoice date is required.';
        //status required
        if (!invoiceFormData.status.trim()) newErrors.status = 'Status is required.';
        if (!invoiceFormData.currencyId) newErrors.currencyId = 'Currency is required.';
        //is recurring then recurring type, start on required
        if (invoiceFormData.isRecurring) {
            if (!invoiceFormData.repeatEvery) {newErrors.repeatEvery = 'Repeat every is required.';}
            if (!invoiceFormData.startOn) {newErrors.startOn = 'Start on is required.';}
            if (invoiceFormData.repeatEvery === 'custom') {
                if (!invoiceFormData.customIntervalNumber) newErrors.customIntervalNumber = 'Custom interval number is required.';
                if (!invoiceFormData.customIntervalType) newErrors.customIntervalType = 'Custom interval type is required.';
            }
            if (!invoiceFormData.neverExpire && !invoiceFormData.endsOn) {
                newErrors.endsOn = 'Ends on is required when never expire is not checked.';
            }
        }
        //billFrom required
        if (!invoiceFormData.billFrom.trim()) newErrors.billFrom = 'Bill from is required.';
        //billTo required
        if (!invoiceFormData.billTo.trim()) newErrors.billTo = 'Bill to is required.';
        //atleast 1 item required
        const hasItemPopulated = invoiceFormData.items.some(item => item.name.trim() !== '');
        if (!hasItemPopulated) newErrors.items = 'At least one item is required.';
        //sign_type if manual then signatureId required
        // if (invoiceFormData.sign_type === 'digitalSignature' && !invoiceFormData.signatureId) newErrors.signatureId = 'Manual signature is required.';
        //sign_type if esignature then signatureName required
        // if (invoiceFormData.sign_type === 'eSignature' && !invoiceFormData.signatureName.trim()) newErrors.signatureName = 'Esignature name is required.';
        // if (invoiceFormData.sign_type === 'eSignature' && !invoiceFormData.esignDataUrl) newErrors.esignDataUrl = 'Esignature is required.';
        setFormErrors(newErrors);
        return newErrors;
    }

    const handleSaveAsDraft = (e: React.FormEvent) => {
        e.preventDefault();
        setPendingAction('draft');
        setShowConfirmModal(true);
    }

    const handleSaveAndSend = (e: React.FormEvent) => {
        e.preventDefault();
        setPendingAction('send');
        setShowConfirmModal(true);
    }

    const confirmSubmission = async () => {
        setShowConfirmModal(false);

        if (!pendingAction) return;

        const status = pendingAction === 'draft' ? 'DRAFT' : 'SENT';
        setInvoiceFormData(prev => ({...prev, status}));

        const errors = validateQuotationData();

        if (Object.keys(errors).length > 0) {
            const firstErrorField = Object.keys(errors)[0];
            const firstErrorElement = document.querySelector(`[name="${firstErrorField}"]`) as HTMLInputElement | null;
            firstErrorElement?.focus();
            setPendingAction(null);
            return;
        }

        const formData = new FormData();

        for (const [key, value] of Object.entries(invoiceFormData)) {
            if (key === 'esignDataUrl' && invoiceFormData.sign_type === 'eSignature') {
                const file = await dataURLtoFile(value, 'signature.png');
                if (file) {
                    formData.append('signatureImage', file);
                }
            } else if (value instanceof Date) {
                const year = value.getFullYear();
                const month = String(value.getMonth() + 1).padStart(2, "0");
                const day = String(value.getDate()).padStart(2, "0");
                formData.append(key, `${year}-${month}-${day}`);
            } else if (Array.isArray(value) && key === 'items') {
                const filteredItems = invoiceFormData.items.filter(item => item.name.trim() !== '');
                filteredItems.forEach((item, index) => {
                    Object.entries(item).forEach(([itemKey, itemValue]) => {
                        if (itemValue !== undefined && itemValue !== null) {
                            if (itemKey === 'taxBreakdown') {
                                formData.append(`items[${index}][${itemKey}]`, JSON.stringify(itemValue));
                            } else if (itemKey === 'amortization' || itemKey === 'freight') {
                                formData.append(key, String(value || 0));
                            } else {
                                formData.append(`items[${index}][${itemKey}]`, String(itemValue));
                            }
                        }
                    });
                });
            } else if (key === 'taxBreakdown') {
                formData.append('taxBreakdown', JSON.stringify(value));
            } else if (typeof value !== 'object' && value !== undefined && value !== null) {
                formData.append(key, String(value));
            }
        }

        formData.set('status', status);

        try {
            setIsSubmitting(true);
            await axios.post(Constants.CREATE_NEW_INVOICE_URL, formData, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data',
                },
            });

            toast.success(`Invoice ${status === 'DRAFT' ? 'saved as draft' : 'created and sent'} successfully.`);
            navigate('/admin/invoices');
        } catch (error: any) {
            if (error.response?.status !== 200 && error.response?.data?.errors) {
                setFormErrors(error.response.data.errors);
                toast.error('Please check the form for errors.');
            } else {
                toast.error(error.response?.data?.message);
            }
        } finally {
            setIsSubmitting(false);
            setPendingAction(null);
        }
    };

    const ConfirmationModal = () => {
        if (!showConfirmModal) return null;

        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs">
                <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
                    <div className="p-6">
                        <div className="mb-4">
                            <div className="flex items-center justify-center mb-4">
                                <div className="bg-yellow-100 rounded-full p-3">
                                    <svg className="w-8 h-8 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                    </svg>
                                </div>
                            </div>
                            <h3 className="text-lg font-semibold text-center text-gray-900 mb-2">
                                {pendingAction === 'draft' ? 'Save as Draft?' : 'Send Invoice?'}
                            </h3>
                            <p className="text-center text-gray-600">
                                Once the invoice is {pendingAction === 'draft' ? 'saved as draft' : 'sent'},
                                you cannot edit it further. Please review all details before confirming.
                            </p>
                        </div>

                        <div className="bg-gray-50 rounded-lg p-4 mb-4">
                            <p className="text-sm font-medium text-gray-700 mb-2">Summary:</p>
                            <div className="space-y-1 text-sm text-gray-600">
                                {/* <p>Invoice Number: <span className="font-medium">{invoiceFormData.invoiceNumber || 'Not set'}</span></p> */}
                                <p>Invoice Number: <span className="font-medium">{nextINV}</span></p>
                                <p>Customer: <span className="font-medium">{selectedCustomer?.name || 'Not selected'}</span></p>
                                <p>Total Amount: <span className="font-medium">{selectedCurrency?.symbol || '$'}{grandTotal.toFixed(2)}</span></p>
                                <p>Status: <span className="font-medium">{pendingAction === 'draft' ? 'Draft' : 'Sent'}</span></p>
                            </div>
                        </div>

                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setShowConfirmModal(false);
                                    setPendingAction(null);
                                }}
                                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={confirmSubmission}
                                className="px-4 py-2 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-md shadow-sm hover:bg-gray-950 focus:outline-none flex items-center gap-2"
                            >
                                {pendingAction === 'draft' ? 'Save as Draft' : 'Send Invoice'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const dataURLtoFile = async (input: string, filename: string): Promise<File | null> => {
        try {
            if (input.startsWith('data:')) {
                const arr = input.split(',');
                if (arr.length !== 2) return null;

                const mimeMatch = arr[0].match(/:(.*?);/);
                const mime = mimeMatch?.[1] || 'image/png';
                const bstr = atob(arr[1]);
                const u8arr = new Uint8Array(bstr.length);

                for (let i = 0; i < bstr.length; i++) {
                    u8arr[i] = bstr.charCodeAt(i);
                }

                return new File([u8arr], filename, {type: mime});
            } else if (input.startsWith('http') || input.startsWith('/')) {

                const response = await fetch(input);
                if (!response.ok) return null;

                const blob = await response.blob();
                const mime = blob.type || 'image/png';
                return new File([blob], filename, {type: mime});
            }

            return null;
        } catch {
            return null;
        }
    };

    const handleNewProductClick = () => {
        setIsProductModalOpen(true);
    }

    // const setNewInvoiceNumber = () => {
    //     let newInvoiceNumber = sessionStorage.getItem('nextInvoiceNo');
    //     if (newInvoiceNumber) {
    //         setInvoiceFormData(prev => ({ ...prev, invoiceNumber: newInvoiceNumber }));
    //     }
    //     setInvoiceNumberConfigModalOpen(false);
    // }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-screen">
                <div className='text-center text-2xl font-bold'><Loader2Icon className='animate-spin text-purple-600 h-10 w-10' /></div>
            </div>
        );
    }
    return (
        <div className="md:p-4 bg-white-50   min-h-screen border border-gray-200  rounded">
            <form>
                <div className="max-w-7xl mx-auto space-y-4">

                    {/* Header */}
                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950 ">New Invoice</h1>
                        <img src={systemSettings?.company.siteLogo} alt="" className='w-32' />
                    </div>
                    {/* Top Section: PO Details & Logo */}
                    <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 w-full">
                            <div className="w-full">
                                <label
                                    htmlFor="invoiceNumber"
                                    className="block text-sm font-medium text-gray-900"
                                >
                                    Invoice Number
                                </label>

                                <div className="relative mt-1">
                                    <input
                                        type="text"
                                        name="invoiceNumber"
                                        id="invoiceNumber"
                                        className="border border-gray-300 rounded-md px-4 py-2 w-full pr-10 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                        placeholder="Invoice Number"
                                        value={nextINV}
                                        readOnly
                                    // value={invoiceFormData.invoiceNumber ?? ''}
                                    // onChange={(e) => handleFormChange("invoiceNumber", e.target.value)}
                                    />

                                    {/* Icon inside input */}
                                    {/* <Settings
                                        size={18}
                                        onClick={() => setInvoiceNumberConfigModalOpen(true)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 cursor-pointer hover:text-purple-600"
                                    /> */}
                                </div>

                                {/* {formErrors?.invoiceNumber && (
                                    <span className="text-red-500 text-sm">{formErrors.invoiceNumber}</span>
                                )} */}
                            </div>

                            <div className="w-full">
                                <DateInput
                                    label="Invoice Date"
                                    value={invoiceFormData.invoiceDate}
                                    onChange={(newDate) => {
                                        setInvoiceFormData(prev => ({
                                            ...prev,
                                            invoiceDate: newDate,
                                            items: [createEmptyItem()]   // ADD THIS — clear all rows on date change
                                        }));
                                    }}
                                    // minDate={new Date()}
                                    isRequired
                                />
                                {formErrors?.invoiceDate && <span className="text-red-500 text-sm">{formErrors.invoiceDate}</span>}
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Due Date"
                                    value={invoiceFormData.dueDate}
                                    onChange={(newDate) => handleFormChange('dueDate', newDate)}
                                    minDate={invoiceFormData.invoiceDate || new Date()}
                                    isRequired={false}
                                />
                                {formErrors?.dueDate && <span className="text-red-500 text-sm">{formErrors.dueDate}</span>}
                            </div>
                            {/* Currency Selection */}
                            <div className="w-full">
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Currency <span className='text-red-500'>*</span>
                                </label>
                                <select
                                    value={invoiceFormData.currencyId}
                                    onChange={(e) => {
                                        const currency = currencies.find(c => c.id === e.target.value);
                                        if (currency) {
                                            handleCurrencyChange(e.target.value, currency);
                                        }
                                    }}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                >
                                    <option value="">Select Currency</option>
                                    {currencies.map((currency) => (
                                        <option key={currency.id} value={currency.id}>
                                            {currency.name} ({currency.code}) - {currency.symbol}
                                        </option>
                                    ))}
                                </select>
                                {formErrors?.currencyId && (
                                    <span className="text-red-500 text-sm">{formErrors.currencyId}</span>
                                )}
                            </div>

                            {/* Sale Order selection */}
                            <div className="w-full relative" ref={saleOrderWrapperRef}>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Sale Order <span className='text-red-500'>*</span>
                                </label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        className="p-2 h-10 mt-1 w-full pr-8 border text-gray-700 text-sm border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600"
                                        placeholder="Select Sale Order"
                                        value={selectedSaleOrder ? selectedSaleOrder.saleOrderNumber : saleOrderSearch}
                                        onChange={(e) => {
                                            setSaleOrderSearchInput(e.target.value); // triggers debounced backend search
                                            setSaleOrderSearch(e.target.value);      // keeps display input in sync
                                            setSelectedSaleOrder(null);
                                            setShowSaleOrderDropdown(true);
                                        }}
                                        onFocus={() => setShowSaleOrderDropdown(true)}
                                    />
                                    {selectedSaleOrder && (
                                        <button
                                            type="button"
                                            className="absolute inset-y-0 right-2 flex items-center text-gray-400 hover:text-red-500"
                                            onClick={() => {
                                                setSelectedSaleOrder(null);
                                                setSaleOrderSearch("");
                                                setInvoiceFormData(prev => ({
                                                    ...prev,
                                                    saleOrder: null,
                                                    items: [createEmptyItem()]   // ADD THIS
                                                }));
                                                setMrinData(null); // also clear stale MRIN options
                                            }}
                                        >
                                            <X size={16} />
                                        </button>
                                    )}
                                </div>

                                {showSaleOrderDropdown && (
                                    <ul
                                        ref={saleOrderDropdownRef}
                                        className="absolute top-full left-0 w-full bg-white border border-gray-200 z-10 max-h-48 overflow-auto rounded-md shadow-lg"
                                    >
                                        {filteredSaleOrders.length > 0 ? (
                                            filteredSaleOrders.map((so) => (
                                                <li
                                                    key={so.id}
                                                    className="p-3 cursor-pointer hover:bg-purple-50 text-sm text-gray-700"
                                                    onMouseDown={() => {
                                                        setSelectedSaleOrder(so);
                                                        setSaleOrderSearch("");
                                                        setShowSaleOrderDropdown(false);
                                                        handleSaleOrderSelect(so)

                                                    }}
                                                >
                                                    {so.saleOrderNumber}
                                                </li>
                                            ))
                                        ) : (
                                            <li className="p-3 text-center text-sm text-gray-500">
                                                No results for "{saleOrderSearch}"
                                            </li>
                                        )}
                                    </ul>
                                )}
                            </div>

                            {/* Devlivery Note */}
                            <div className='w-full mt-1'>
                                <label
                                    htmlFor="deliveryNote"
                                    className="block text-sm font-medium text-gray-900 mb-1"
                                >
                                    Devlivery Note
                                </label>
                                <input type="text" name="deliveryNote" id="deliveryNote"
                                    onChange={(e) => handleFormChange("deliveryNote", e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full pr-10 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            {/* Reference No & Date */}
                            <div className='w-full mt-1'>
                                <label
                                    htmlFor="referenceNo"
                                    className="block text-sm font-medium text-gray-900 mb-1"
                                >
                                    Buyer's Date
                                </label>
                                <input
                                    type="date"
                                    name="referenceNo"
                                    id="referenceNo"
                                    onChange={(e) => handleFormChange("referenceNo", e.target.value)}
                                    value={
                                        invoiceFormData.referenceNo
                                            ? new Date(invoiceFormData.referenceNo).toISOString().split('T')[0]
                                            : ''
                                    }
                                    className="uppercase border border-gray-300 rounded-md px-4 py-2 w-full pr-10 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            {/* Buyer's Order No */}
                            <div className='w-full mt-1'>
                                <label
                                    htmlFor="buyersOrderNo"
                                    className="block text-sm font-medium text-gray-900 mb-1"
                                >
                                    Buyer's Order No
                                </label>
                                <input
                                    type="text"
                                    name="buyersOrderNo"
                                    id="buyersOrderNo"
                                    value={invoiceFormData.buyersOrderNo || ''}
                                    onChange={(e) => handleFormChange("buyersOrderNo", e.target.value)}
                                    // readOnly
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full pr-10 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            {/* Dispatch Doc No */}
                            <div className='w-full mt-1'>
                                <label
                                    htmlFor="dispatchDocNo"
                                    className="block text-sm font-medium text-gray-900 mb-1"
                                >
                                    Dispatch Doc No
                                </label>
                                <input type="text" name="dispatchDocNo" id="dispatchDocNo"
                                    onChange={(e) => handleFormChange("dispatchDocNo", e.target.value)}

                                    className="border border-gray-300 rounded-md px-4 py-2 w-full pr-10 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            {/* Dispatch through */}
                            <div className='w-full mt-1'>
                                <label
                                    htmlFor="deliveryThough"
                                    className="block text-sm font-medium text-gray-900 mb-1"
                                >
                                    Dispatch through
                                </label>
                                <input type="text" name="deliveryThough" id="deliveryThough"
                                    onChange={(e) => handleFormChange("dispatchThrough", e.target.value)}

                                    className="border border-gray-300 rounded-md px-4 py-2 w-full pr-10 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            {/* Terms of Delivery */}
                            <div className='w-full mt-1'>
                                <label
                                    htmlFor="termsOfDelivery"
                                    className="block text-sm font-medium text-gray-900 mb-1"
                                >
                                    Terms of Delivery
                                </label>
                                <input type="text" name="termsOfDelivery" id="termsOfDelivery"
                                    onChange={(e) => handleFormChange("termsOfDelivery", e.target.value)}

                                    className="border border-gray-300 rounded-md px-4 py-2 w-full pr-10 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                        </div>
                    </div>


                    {/* Recurring Section */}
                    <div className="bg-white p-4 rounded-lg border border-gray-200">
                        {/* Recurring switch */}
                        <div className="flex items-center justify-start gap-4 mb-4">
                            <label className="text-sm font-medium text-gray-700">
                                Is Recurring <em className="text-red-500">*</em>
                            </label>
                            <Switch
                                checked={invoiceFormData.isRecurring ?? false}
                                onChange={(e) => handleFormChange('isRecurring', e.target.checked)}
                                name="isRecurring"
                            />
                        </div>

                        {/* Recurring details */}
                        {invoiceFormData.isRecurring && (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {/* Repeat Every */}
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                        Repeat Every <em className="text-red-500">*</em>
                                    </label>
                                    <SmartDropdown
                                        items={repeatEveryOptions}
                                        value={repeatEverySearchKeyword}
                                        placeholder='Select any option'
                                        onChange={(keyword) => setRepeatEverySearchKeyword(keyword)}
                                        onSelect={(item) => handleRepeatEverySelect(item as OptionType)}
                                        selectedItem={repeatEveryOptions.find(item => item.id === invoiceFormData.repeatEvery)}
                                        serverside={false}
                                    />
                                    {formErrors?.repeatEvery && <span className="text-red-500 text-sm">{formErrors.repeatEvery}</span>}
                                </div>

                                {/* Interval */}
                                {invoiceFormData.repeatEvery === 'custom' && (
                                    <>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                                Interval <em className="text-red-500">*</em>
                                            </label>
                                            <input
                                                type="number"
                                                name="customIntervalNumber"
                                                id="customIntervalNumber"
                                                value={invoiceFormData.customIntervalNumber ?? ''}
                                                onChange={(e) => handleFormChange('customIntervalNumber', e.target.value)}
                                                placeholder="Enter Number"
                                                maxLength={5}
                                                className="border border-gray-300 rounded-md px-4 py-2 w-full focus:outline-none focus:ring-1 focus:ring-purple-600"
                                            />
                                            {formErrors?.customIntervalNumber && <span className="text-red-500 text-sm">{formErrors.customIntervalNumber}</span>}
                                        </div>

                                        {/* Interval Type */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                                Interval Type
                                            </label>
                                            <SmartDropdown
                                                items={customIntervalTypeOptions}
                                                value={customIntervalTypeSearchKeyword}
                                                onChange={(keyword) => setCustomIntervalTypeSearchKeyword(keyword)}
                                                onSelect={(item) => handleIntervalTypeSelect(item as OptionType)}
                                                selectedItem={customIntervalTypeOptions.find(item => item.id === invoiceFormData.customIntervalType)}
                                                serverside={false}
                                            />
                                            {formErrors?.customIntervalType && <span className="text-red-500 text-sm">{formErrors.customIntervalType}</span>}
                                        </div>
                                    </>
                                )}

                                {/* Start On */}
                                <div>
                                    <DateInput
                                        label="Start On"
                                        value={invoiceFormData.startOn || new Date()}
                                        onChange={(newDate) => handleFormChange('startOn', newDate)}
                                    // minDate={new Date()}
                                    />
                                    {formErrors?.startOn && <span className="text-red-500 text-sm">{formErrors.startOn}</span>}
                                </div>

                                {/* Ends On */}
                                <div>
                                    <DateInput
                                        label="Ends On"
                                        value={invoiceFormData.endsOn || null}
                                        onChange={(newDate) => handleFormChange('endsOn', newDate)}
                                    // minDate={new Date()}
                                    />
                                    {formErrors?.endsOn && <span className="text-red-500 text-sm">{formErrors.endsOn}</span>}
                                </div>

                                {/* Never Expire */}
                                <div className="flex items-center gap-2 mt-4 md:mt-0">
                                    <CustomCheckbox
                                        checked={invoiceFormData.neverExpire}
                                        onChange={(checked) => handleFormChange('neverExpire', checked)}
                                        name="neverExpire"
                                    />
                                    {formErrors?.neverExpire && <span className="text-red-500 text-sm">{formErrors.neverExpire}</span>}
                                    <label className="text-sm font-medium text-gray-700" htmlFor='neverExpire'>Never Expire</label>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Billing Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white  p-4 rounded-lg border border-gray-200 ">
                            <h3 className="font-bold text-gray-950 ">Bill From <span className='text-red-500'>*</span></h3>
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
                                {!selectedAdmin && formErrors?.billFrom && <span className="text-red-500 text-sm">{formErrors.billFrom}</span>}
                                {!selectedAdmin && <p className="mt-2 text-xs text-gray-500  p-2 font-semibold">
                                    Select admin to view company details.
                                </p>}
                                {/* spacer */}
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

                        <div className="bg-white  p-4 rounded-lg border border-gray-200 ">
                            <div className="flex justify-between items-center">
                                <h3 className="font-bold text-gray-950 ">Bill To <span className='text-red-500'>*</span></h3>
                                <button
                                    type='button'
                                    onClick={() => setIsCustomerModalOpen(true)}
                                    className="flex items-center text-sm text-purple-600  font-semibold cursor-pointer">
                                    <PlusCircle className="h-4 w-4 mr-1" />
                                    New Customer
                                </button>
                            </div>
                            <div className="mt-4">
                                <SmartDropdown
                                    items={customers}
                                    value={customerSearchInput}
                                    onChange={setCustomerSearchInput}
                                    onSelect={(selectedCustomer) => handleCustomerChange(selectedCustomer as Customer)}
                                    onAddNew={() => setIsCustomerModalOpen(true)}
                                    selectedItem={customers.find((customer) => customer.id === selectedCustomer?.id) || null}
                                    addNewLabel='New Customer'
                                    placeholder='Type to search customer'
                                />
                                {!selectedCustomer && formErrors?.billTo && <span className="text-red-500 text-sm">{formErrors.billTo}</span>}
                                {!selectedCustomer && <p className="mt-2 text-xs text-gray-500  p-2 font-semibold">
                                    Select customer to view customer details
                                </p>}
                                {/* spacer */}
                                <div className="h-4"></div>
                                {selectedCustomer && customerDetails && (
                                    <CustomerCard
                                        image={customerDetails.image}
                                        name={customerDetails.name}
                                        email={customerDetails.email}
                                        phone={customerDetails.phone}
                                    />
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Items & Details Section */}
                    <div className="bg-white  rounded-lg border border-gray-200 ">
                        <div className="p-4">
                            {formErrors?.items && <span className="text-red-500 text-sm">{formErrors.items}</span>}
                            <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                                <thead className="bg-gray-950 text-white">
                                    <tr>
                                        {/* <th className="p-3 text-left text-sm font-semibold rounded-tl-md">MRIN</th> */}
                                        <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Name</th>
                                        <th className="p-3 text-left text-sm font-semibold">Part No</th>
                                        <th className="p-3 text-left text-sm font-semibold">HSN Code</th>
                                        <th className="p-3 text-left text-sm font-semibold">UOM</th>
                                        <th className="p-3 text-left text-sm font-semibold">Quantity</th>
                                        <th className="p-3 text-left text-sm font-semibold">Unit Per Price ({selectedCurrency?.symbol || '$'})</th>
                                        <th className="p-3 text-left text-sm font-semibold">Discount</th>
                                        <th className="p-3 text-left text-sm font-semibold">Tax</th>
                                        <th className="p-3 text-left text-sm font-semibold">Amount ({selectedCurrency?.symbol || '$'})</th>
                                        <th className="p-3 text-left text-sm font-semibold rounded-tr-md">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {invoiceFormData.items.map((item) => (
                                        <InvoiceTableRow
                                            page='invoice'
                                            key={item.id}
                                            item={item}
                                            mrinData={mrinData}
                                            currencySymbol={selectedCurrency?.symbol || systemSettings?.currency.symbol || '$'}
                                            onInLineItemChange={(updatedItem) => handleInLineItemChange(updatedItem, item.id)}
                                            onEditItem={handleEditItem}
                                            onDeleteItem={handleRemoveItem}
                                            availableItems={invoiceFormData.items}
                                            addNewProduct={handleNewProductClick}
                                            taxes={taxes}
                                            onTaxChange={handleTaxChange}
                                            currentTaxGroupId={currentTaxGroupId}
                                        />
                                    ))}
                                    {invoiceFormData.items.length === 0 && (
                                        <tr className="bg-white  text-gray-950 ">
                                            <td className="p-3 font-medium text-center" colSpan={8}>
                                                No Items Selected
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                            {/* Add New Product */}
                            <div className="p-4 flex">
                                <button type='button' onClick={() => handleNewRow()} className="flex items-center text-sm text-purple-600  font-semibold">
                                    <PlusCircle className="h-4 w-4 mr-1" />
                                    Add New Row
                                </button>
                            </div>
                        </div>
                    </div>


                    {/* Other sections can go here */}

                </div>

                {/* Edit Product Modal */}
                <Modal isOpen={isEditProductModalOpen} onClose={() => setIsEditProductModalOpen(false)} title={`Edit: ${editingItem?.name}`}>
                    {editingItem && (
                        <div className="p-4 space-y-4">
                            <div>
                                <label htmlFor="edit-qty" className="block text-sm font-medium text-gray-700 ">Quantity</label>
                                <input
                                    type="number"
                                    id="edit-qty"
                                    min="1"
                                    step="1"
                                    value={editingItem.qty}
                                    onChange={(e) => handleEditingItemChange('qty', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label htmlFor="edit-rate" className="block text-sm font-medium text-gray-700 ">Unit Per Price ({selectedCurrency?.symbol || systemSettings?.currency.symbol})</label>
                                <input
                                    type="number"
                                    id="edit-rate"
                                    min="0"
                                    value={editingItem.rate}
                                    onChange={(e) => handleEditingItemChange('rate', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            {/* Discount Type */}
                            <div>
                                <label htmlFor="edit-discount-type" className="block text-sm font-medium text-gray-700 ">Discount Type</label>
                                <select
                                    id="edit-discount-type"
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    value={editingItem.discount_type}
                                    onChange={(e) => handleEditingItemChange('discount_type', e.target.value)}
                                >
                                    <option value="Fixed">Fixed</option>
                                    <option value="Percentage">Percentage</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="edit-discount" className="block text-sm font-medium text-gray-700 ">Discount Amount ({selectedCurrency?.symbol || systemSettings?.currency.symbol})</label>
                                <input
                                    type="number"
                                    id="edit-discount"
                                    min="0"
                                    value={editingItem.discount_value || 0}
                                    onChange={(e) => handleEditingItemChange('discount_value', e.target.value)}
                                    max={editingItem.rate || 0}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label htmlFor="edit-tax-select" className="block text-sm font-medium text-gray-700 ">Apply Tax Group</label>
                                <select
                                    id="edit-tax-select"
                                    data-tax-group={editingItem.tax_group_id}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    value={currentTaxGroupId || editingItem.tax_group_id || ''}
                                    onChange={(e) => {
                                        const taxGroupId = e.target.value;
                                        handleTaxChange(editingItem?.id || '', taxGroupId);
                                    }}
                                >
                                    <option value="">None</option>
                                    {taxes.map(taxGroup => (
                                        <option key={taxGroup._id} value={taxGroup._id}>
                                            {taxGroup.tax_name} ({taxGroup.total_tax_rate}%)
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="pt-2">
                                <p className="text-lg font-semibold text-gray-950 ">
                                    New Amount: ({selectedCurrency?.symbol || systemSettings?.currency.symbol}){editingItem.amount.toFixed(2)}
                                </p>
                            </div>

                            <div className="flex justify-end gap-4 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setIsEditProductModalOpen(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50   "
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleUpdateItem}
                                    className="px-4 py-2 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-md hover:bg-gray-950"
                                >
                                    Update Item
                                </button>
                            </div>
                        </div>
                    )}
                </Modal>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">

                    {/* Left Side: Tabs */}
                    <div>
                        <h3 className="text-lg font-semibold text-gray-950  mb-3">Extra Information</h3>
                        <div className="flex items-center gap-2 mb-4">
                            <button type='button' onClick={() => setActiveInfoTab('notes')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'notes' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Add Notes</button>
                            <button type='button' onClick={() => setActiveInfoTab('termsAndCondition')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'termsAndCondition' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Add Terms & Conditions</button>
                            <button type='button' onClick={() => setActiveInfoTab('bank')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'bank' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Bank Details</button>
                        </div>

                        {activeInfoTab === 'notes' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Additional Notes</label>
                                <textarea value={invoiceFormData.notes} onChange={(e) => handleFormChange('notes', e.target.value)} rows={4} placeholder="Enter Notes" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'termsAndCondition' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Terms & Conditions</label>
                                <textarea value={invoiceFormData.termsAndCondition} onChange={(e) => handleFormChange('termsAndCondition', e.target.value)} rows={4} placeholder="Enter Terms & Conditions" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'bank' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Account</label>
                                <SmartDropdown
                                    items={bankAccounts}
                                    value={bankAccountSearchInput}
                                    onChange={(value) => {setBankAccountSearchInput(value); handleFormChange('bank', null);}}
                                    onSelect={(item) => handleFormChange('bank', (item as OptionType)?.id || null)}
                                    onAddNew={() => setIsCreateBankAccountModalOpen(true)}
                                    selectedItem={bankAccounts.find(item => item.id === invoiceFormData.bank)}
                                    addNewLabel='New Bank Account'
                                    placeholder='Type to search Bank Account...'
                                />
                            </div>
                        )}
                    </div>

                    {/* Right Side: Totals & Signature */}
                    <div className="bg-white  p-4 rounded-lg border border-gray-200  space-y-3">
                        <div className="flex justify-between text-sm text-gray-600 ">
                            <span>Amount</span>
                            <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(subTotal)}</span>
                        </div>

                        {/* Amortization  */}
                        <div className="flex justify-between items-center text-sm text-gray-600" style={{display: "none "}}>
                            <span>Amortization</span>
                            <div className="flex items-center gap-2">
                                <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}</span>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={invoiceFormData.amortization}
                                    onChange={(e) => handleAmortizationChange(Number(e.target.value) || 0)}
                                    className="w-24 text-right border border-gray-300 rounded-md px-2 py-1 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    placeholder="0.00"
                                />
                            </div>
                        </div>

                        {/* Freight */}
                        <div className="flex justify-between items-center text-sm text-gray-600" style={{display: "none "}}>
                            <span>Freight</span>
                            <div className="flex items-center gap-2">
                                <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}</span>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={invoiceFormData.freight}
                                    onChange={(e) => handleFreightChange(Number(e.target.value) || 0)}
                                    className="w-24 text-right border border-gray-300 rounded-md px-2 py-1 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    placeholder="0.00"
                                />
                            </div>
                        </div>

                        {/* Tax Breakdown */}
                        {Object.keys(overallTaxBreakdown).length > 0 && (
                            <div className="space-y-1">
                                {Object.entries(overallTaxBreakdown).map(([taxName, amount]) => (
                                    <div key={taxName} className="flex justify-between text-sm text-gray-600">
                                        <span>{taxName}</span>
                                        <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(amount)}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex justify-between text-sm text-gray-600">
                            <span>Total Tax</span>
                            <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(totalTax)}</span>
                        </div>

                        <div className="flex justify-between text-sm text-gray-600 ">
                            <span>Discount</span>
                            <span>- {selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(totalDiscount)}</span>
                        </div>

                        <hr className="border-gray-200 " />

                        <div className="flex justify-between font-bold text-gray-950 ">
                            <span>Total <small className='text-xs text-gray-500 font-medium'>(Rounded)</small> </span>
                            <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(grandTotal)}</span>
                        </div>

                        <p className="text-sm text-gray-500  capitalize">{totalInWords}</p>

                        <div className='flex justify-between text-sm font-semibold text-gray-500'>
                            <p>Purchase Value: <span className='text-xs'>(For display purpose only)</span></p>
                            <span>
                                {systemSettings?.currency.symbol}
                                {format(grandTotal * (selectedCurrency?.amount || 1))}
                            </span>
                        </div>

                        <div className="flex items-center gap-4 pt-4" style={{display: "none"}}>
                            <div className="flex items-center"><input id="manual-sig" type="radio" name="signature" checked={invoiceFormData.sign_type === 'digitalSignature'} onChange={() => handleFormChange('sign_type', 'digitalSignature')} className="h-4 w-4 text-purple-600 cursor-pointer" /><label htmlFor="manual-sig" className="ml-2 block text-sm text-gray-700  cursor-pointer">Manual Signature</label></div>
                            <div className="flex items-center"><input id="e-sig" type="radio" name="signature" checked={invoiceFormData.sign_type === 'eSignature'} onChange={() => handleFormChange('sign_type', 'eSignature')} className="h-4 w-4 text-purple-600 cursor-pointer" /><label htmlFor="e-sig" className="ml-2 block text-sm text-gray-700  cursor-pointer">eSignature</label></div>
                        </div>

                        {invoiceFormData.sign_type === 'digitalSignature' ? (
                            <div style={{display: "none"}}>
                                <label className="block text-sm font-medium text-gray-700  mb-2">Select Signature Name <span className="text-red-500">*</span></label>
                                <SmartDropdown
                                    items={manualSignatures}
                                    value={signatureSearchInput}
                                    onChange={(value) => setSignatureSearchInput(value)}
                                    onSelect={(item) => handleFormChange('signatureId', item?.id || '')}
                                    selectedItem={manualSignatures.find(sig => sig.id === invoiceFormData.signatureId) || null}
                                    onAddNew={() => setIsCreateSignModalOpen(true)}
                                    addNewLabel='New Signature'
                                    placeholder='Type to search signatures...'
                                />
                                {formErrors?.signatureId && <p className="text-red-500 text-xs mt-1">{formErrors.signatureId}</p>}
                                <p className="mt-2 text-sm font-medium text-gray-700 ">Signature Image</p>
                                <div className="mt-2 h-20 w-48 bg-gray-100  rounded-md flex items-center justify-center">
                                    {selectedManualSignatureImage ? <img src={selectedManualSignatureImage} alt="Selected Signature" className="max-h-full max-w-full" /> : <span className="text-xs text-gray-400">No signature selected</span>}
                                </div>
                            </div>
                        ) : (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Signature Name <span className="text-red-500">*</span></label>
                                <input name='signatureName' type="text" value={invoiceFormData.signatureName} onChange={e => handleFormChange('signatureName', e.target.value)} placeholder="Enter Signature Name" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600" />
                                {formErrors?.signatureName && <p className="text-red-500 text-xs mt-1">{formErrors.signatureName}</p>}
                                <p className="mt-2 text-sm font-medium text-gray-700 ">Draw your eSignature</p>
                                <div className="mt-2 h-20 w-48 bg-gray-100  rounded-md flex items-center justify-center cursor-pointer border-2 border-dashed border-gray-400" onClick={() => setSignatureModalOpen(true)}>
                                    {invoiceFormData.esignDataUrl ? <img src={invoiceFormData.esignDataUrl} alt="Drawn Signature" className="max-h-full max-w-full" /> : <div className="text-center text-gray-500"><Edit size={20} className="mx-auto mb-1" /><span className="text-xs">Draw Signature</span></div>}
                                </div>
                                {formErrors?.esignDataUrl && <p className="text-red-500 text-xs mt-1">{formErrors.esignDataUrl}</p>}
                            </div>
                        )}
                    </div>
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

                <div className="flex justify-end mt-4 gap-3">
                    <button type='button' onClick={() => navigate('/admin/invoices')} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50    cursor-pointer">Cancel</button>
                    <button
                        type="button"
                        className="px-4 py-2 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-md shadow-sm hover:bg-gray-950 focus:outline-none flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        disabled={isSubmitting}
                        onClick={handleSaveAsDraft}
                    >
                        Save as Draft
                    </button>
                    <button
                        type="submit"
                        className="px-4 py-2 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-md shadow-sm hover:bg-gray-950 focus:outline-none flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        disabled={isSubmitting}
                        onClick={handleSaveAndSend}
                    >
                        <Mail size={16} />
                        Save & Send
                    </button>
                </div>

                <Modal isOpen={isSignatureModalOpen} onClose={() => setSignatureModalOpen(false)} title="Draw Signature">
                    <div className="p-4">
                        <div className="bg-white border border-gray-400">
                            <SignatureCanvas
                                ref={sigPadRef}
                                penColor='black'
                                canvasProps={{className: 'w-full h-48'}}
                            />
                        </div>
                        <div className="flex justify-end gap-3 mt-4">
                            <button type='button' onClick={clearSignature} className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 cursor-pointer">Clear</button>
                            <button type='button' onClick={() => setSignatureModalOpen(false)} className="px-4 py-2 text-sm font-medium text-white bg-gray-500 rounded-md hover:bg-gray-600 cursor-pointer">Cancel</button>
                            <button type='button' onClick={saveSignature} className="px-4 py-2 text-sm font-medium text-white bg-black rounded-md hover:bg-gray-950 cursor-pointer">Save</button>
                        </div>
                    </div>
                </Modal>
            </form>

            {/* Create Product Form */}
            <CreateProductForm
                isOpen={isProductModalOpen}
                onClose={() => setIsProductModalOpen(false)}
                onSuccess={(newProduct: Product) => handleNewProductCreated(newProduct)}
            />

            {/* Create Customer Form */}
            <CreateCustomerForm
                isOpen={isCustomerModalOpen}
                onClose={() => setIsCustomerModalOpen(false)}
                onSuccess={(newCustomer: Customer) => {
                    setCustomers(prevCustomers => [newCustomer, ...prevCustomers]);
                    setIsCustomerModalOpen(false);
                }}
            />

            {/* Create Signature Modal */}
            <CreateSignatureModal
                isOpen={isCreateSignModalOpen}
                onClose={() => setIsCreateSignModalOpen(false)}
                onSuccess={(newSignature: any) => {
                    const formattedSignature: SignatureOptions = {
                        id: newSignature.id,
                        name: newSignature.signatureName,
                        imageUrl: newSignature.signatureImage
                    };
                    setManualSignatures(prevSignatures => [formattedSignature, ...prevSignatures]);
                    setIsCreateSignModalOpen(false);
                }}
            />

            {/* Create Bank Account Modal */}
            <CreateBankAccountModal
                isOpen={isCreateBankAccountModalOpen}
                onClose={() => setIsCreateBankAccountModalOpen(false)}
                onSuccess={(newBankAccount: BankAccountCreatedResponse) => {
                    const formattedBankAccount: OptionType = {
                        id: newBankAccount.id,
                        name: newBankAccount.bankName
                    };
                    setBankAccounts(prevBankAccounts => [formattedBankAccount, ...prevBankAccounts]);
                    setIsCreateBankAccountModalOpen(false);
                }}
            />

            {/* Inovoice Number Configuration */}
            {/* <InvoiceNumberConfigModal
                isOpen={invoiceNumberConfigModalOpen}
                onClose={() => setInvoiceNumberConfigModalOpen(false)}
                onSuccess={() => setNewInvoiceNumber()}
            /> */}

            <ConfirmationModal />

            {isFetching && <FullPageLoader />}
        </div>
    );
};

export default CreateInvoice;