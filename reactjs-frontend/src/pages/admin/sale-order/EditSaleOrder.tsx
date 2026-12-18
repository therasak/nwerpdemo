import React, {useEffect, useState, useMemo, useRef} from 'react';
import {useParams, useNavigate} from 'react-router-dom';
import {PlusCircle, Edit3, ChevronDown, ChevronUp, Save} from 'lucide-react';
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
import FullPageLoader from '@components/admin/FullPageLoader';
import AdminCard from '@components/admin/AdminCard';
import CustomerCard from '@components/admin/CustomerCard';
import type {Product, ProductItem} from '@models/product';
import type {OptionType, SelectedAdmin} from '@models/common';
import type {Customer} from '@models/customer';
import type {SignatureOptions} from '@models/signature';
import CreateProductForm from '@components/admin/CreateProductForm';
import CreateCustomerForm from '@components/admin/CreateCustomerForm';
import CreateSignatureModal from '../invoices/CreateSignatureModal';
import CreateBankAccountModal from '../invoices/CreateBankAccountModal';
import type {BankAccountCreatedResponse} from '@models/bank-account';
import SmartDropdown from '@components/admin/SmartDropdown';
import InvoiceTableRow from '@components/admin/InvoiceTableRow';
import type {SaleOrderPreference} from '@models/modulesettings/saleOrder';
import {useCurrencyFormatter} from '@hooks/useCurrencyFormatter';
import AsyncSelect from 'react-select/async';
import UserSelect, {type UserOption} from '@components/admin/UserSelect';

// Enhanced interfaces for tax breakdown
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

// Extended ProductItem interface to include tax breakdown
interface ExtendedProductItem extends ProductItem {
    productId?: string;
    taxBreakdown?: TaxBreakdown[];
    currencyId?: string;
    currencySymbol?: string;
    code?: string;
    hsn_number?: string;
}

interface SaleOrderFormData {
    userId: string;
    salesPerson: string | null;
    billFrom: string;
    billTo: string;
    saleOrderNumber: string;
    saleOrderDate: Date | null;
    poNumber: string;
    poDate: Date | null;
    indentNumber: string;
    department: string;
    yourRef: string;
    ourRef: string;
    shippingTo: string;
    receiverName: string;
    receiverPhone: string;
    validity: Date | null;
    status: string;
    items: ExtendedProductItem[];
    remark: string;
    termsAndCondition: string;
    paymentTerms: string;
    incoterms: string;
    placeOfDelivery: string;
    bank: string | null;
    sign_type: 'digitalSignature' | 'eSignature';
    signatureId: string | null;
    signatureName: string;
    esignDataUrl: string | null;
    subTotal: number | null;
    totalTax: number | null;
    totalDiscount: number | null;
    grandTotal: number | null;
    currencyId: string;
    taxBreakdown?: {
        [key: string]: number;
    };
    amortization: number;
    freight: number;
    updatedById: string;
    purchaseValue?: number;
}

interface RawMaterial {
    material_id: string | {
        _id: string;
        name: string;
        code: string;
        unit: string;
        id: string;
    };
    quantity: number;
    supplier?: string | {
        _id: string;
        profileImageUrl?: string;
        id: string;
    };
    materialName?: string;
    _id?: string;
}

interface BOM {
    _id: string;
    bom_id: number;
    final_good: string | {
        _id: string;
        name: string;
        code: string;
        unit: string;
        id: string;
    };
    raw_materials: RawMaterial[];
    createdAt?: string;
    updatedAt?: string;
}

interface ProcessStep {
    _id?: string;
    step: string;
    description?: string;
    assigned_to?: string | null;
    status?: string;
    due_date?: string | null;
    completed_date?: string | null;
}

export interface Workflow {
    _id: string;
    final_good: string;
    product_code: string;
    process_steps: ProcessStep[];
    createdAt?: string;
    updatedAt?: string;
}

interface Currency {
    id: string;
    name: string;
    code: string;
    symbol: string;
    amount: number;
    status: boolean;
    isDefault: boolean;
}

interface CurrencyOption {
    value: string;
    label: string;
    currency: Currency;
}

interface AccordionState {
    [productId: string]: boolean;
}

const EditSaleOrder: React.FC = () => {
    const {id} = useParams<{id: string}>();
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

    const [bomData, setBomData] = useState<BOM[]>([]);
    const [workflowData, setWorkflowData] = useState<Workflow[]>([]);

    // Accordion state
    const [expandedProducts, setExpandedProducts] = useState<AccordionState>({});

    const [saleOrderFormData, setSaleOrderFormData] = useState<SaleOrderFormData>({
        userId: user?.id || '',
        salesPerson: '',
        billFrom: '',
        billTo: '',
        saleOrderNumber: '',
        saleOrderDate: new Date(),
        poNumber: '',
        poDate: null,
        indentNumber: '',
        department: '',
        yourRef: '',
        ourRef: '',
        validity: null,
        shippingTo: '',
        receiverName: '',
        receiverPhone: '',
        status: '',
        items: [],
        remark: '',
        termsAndCondition: '',
        paymentTerms: '',
        incoterms: '',
        placeOfDelivery: '',
        bank: null,
        sign_type: 'digitalSignature',
        signatureId: null,
        signatureName: '',
        esignDataUrl: null,
        subTotal: null,
        totalTax: null,
        totalDiscount: null,
        grandTotal: null,
        currencyId: '',
        taxBreakdown: {},
        amortization: 0,
        freight: 0,
        updatedById: user?.id || '',
        purchaseValue: 0
    });

    // Edit Modal State
    const [isEditProductModalOpen, setIsEditProductModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<ExtendedProductItem | null>(null);

    const [taxes, setTaxes] = useState<TaxGroup[]>([]);
    const [currentTaxGroupId, setCurrentTaxGroupId] = useState<string>('');

    // Extra Information State
    const [activeInfoTab, setActiveInfoTab] = useState<
        'remark' |
        'termsAndCondition' |
        'bank' |
        'paymentTerms' |
        'incoterms' |
        'placeOfDelivery'
    >('remark');
    const [bankAccounts, setBankAccounts] = useState<OptionType[]>([]);
    const [manualSignatures, setManualSignatures] = useState<SignatureOptions[]>([]);
    const [isSignatureModalOpen, setSignatureModalOpen] = useState(false);
    const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});

    const sigPadRef = useRef<SignatureCanvas>(null);

    const [isFetching, setIsFetching] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isProductModalOpen, setIsProductModalOpen] = useState(false);
    const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);

    const [signatureSearchInput, setSignatureSearchInput] = useState<string>('');
    const debouncedSearchTermSignature = useDebounce(signatureSearchInput, 500);
    const [isCreateSignModalOpen, setIsCreateSignModalOpen] = useState(false);

    const [bankAccountSearchInput, setBankAccountSearchInput] = useState<string>('');
    const debouncedSearchTermBankAccount = useDebounce(bankAccountSearchInput, 500);
    const [isCreateBankAccountModalOpen, setIsCreateBankAccountModalOpen] = useState(false);

    const [adminSearchInput, setAdminSearchInput] = useState<string>('');
    const [moduleSettings, setModuleSettings] = useState<SaleOrderPreference | null>(null);

    const [_salesPersons, setSalesPersons] = useState<OptionType[]>([]);
    const [salesPersonSearchInput, _setSalesPersonSearchInput] = useState<string>('');
    const debouncedSearchTermSalesPerson = useDebounce(salesPersonSearchInput, 500);
    const [_fetchingSalesPersons, setFetchingSalesPersons] = useState(false);

    const [currencies, setCurrencies] = useState<Currency[]>([]);
    const [selectedCurrencyOption, setSelectedCurrencyOption] = useState<CurrencyOption | null>(null);
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

    const [loading, setLoading] = useState(true);
    const [initialDataLoaded, setInitialDataLoaded] = useState(false);


    // Get selected currency details
    const selectedCurrency = useMemo(() => {
        return currencies.find(c => c.id === saleOrderFormData.currencyId) || currencies.find(c => c.isDefault) || null;
    }, [currencies, saleOrderFormData.currencyId]);

    // Load all initial dropdown data first
    useEffect(() => {
        const loadInitialData = async () => {
            try {
                setIsFetching(true);
                await Promise.all([
                    fetchModuleSettings(),
                    fetchAdminUsers(),
                    fetchTaxes(),
                    fetchCurrencies(),
                    fetchAllCustomers()
                ]);
                setInitialDataLoaded(true);
            } catch (error) {
                toast.error('Failed to load initial data');
            } finally {
                setIsFetching(false);
            }
        };

        loadInitialData();
    }, [token]);

    // Fetch all customers for dropdown
    const fetchAllCustomers = async () => {
        try {
            const response = await axios.get(`${Constants.GET_CUSTOMERS_WITH_SEARCH_URL}`, {
                params: {limit: 100, page: 1},
                headers: {'Authorization': `Bearer ${token}`}
            });
            setCustomers(response.data.data.customers || []);
        } catch (error) {
            console.error('Error fetching customers:', error);
        }
    };

    // Fetch sale order data by ID after initial data is loaded
    useEffect(() => {
        if (!initialDataLoaded) return;
        const fetchSaleOrder = async () => {
            if (!id || !token || !initialDataLoaded) return;

            try {
                setLoading(true);
                const response = await axios.get(`${Constants.GET_SALEORDER_BY_ID_URL}/${id}`, {
                    headers: {'Authorization': `Bearer ${token}`}
                });

                const data = response.data.data;

                // Parse dates and set form data
                const formData: SaleOrderFormData = {
                    userId: data.userId?.id || user?.id || '',
                    salesPerson: data.salesPerson || '',
                    billFrom: data.billFrom?.id || data.billFrom || '',
                    billTo: data.billTo?.id || data.billTo || '',
                    saleOrderNumber: data.saleOrderNumber || '',
                    saleOrderDate: data.saleOrderDate ? new Date(data.saleOrderDate) : new Date(),
                    poNumber: data.poNumber || '',
                    poDate: data.poDate ? new Date(data.poDate) : null,
                    indentNumber: data.indentNumber || '',
                    department: data.department || '',
                    yourRef: data.yourRef || '',
                    ourRef: data.ourRef || '',
                    shippingTo: data.shippingTo || '',
                    receiverName: data.receiverName || '',
                    receiverPhone: data.receiverPhone || '',
                    validity: data.validity ? new Date(data.validity) : null,
                    status: data.status || 'draft',
                    remark: data.remark || '',
                    termsAndCondition: data.termsAndCondition || '',
                    paymentTerms: data.paymentTerms || '',
                    incoterms: data.incoterms || '',
                    placeOfDelivery: data.placeOfDelivery || '',
                    bank: data.bank?.id || data.bankId || null,
                    sign_type: data.signType || 'digitalSignature',
                    signatureId: data.signature?.id || data.signatureId || null,
                    signatureName: data.signature?.name || data.signatureName || '',
                    esignDataUrl: data.signature?.dataUrl || null,
                    subTotal: data.subTotal || 0,
                    totalTax: data.totalTax || 0,
                    totalDiscount: data.totalDiscount || 0,
                    grandTotal: data.grandTotal || 0,
                    currencyId: data.currency?.id || data.currencyId || '',
                    taxBreakdown: data.taxBreakdown || {},
                    items: [],
                    amortization: data.amortization || 0,
                    freight: data.freight || 0,
                    updatedById: data.updatedById || data.createdById || user?.id || '',
                    purchaseValue: data.purchaseValue || 0,
                };

                const userId = data.updatedById && data.updatedById !== '' ? data.updatedById : data.createdById || user?.id || '';

                // Set the selected user for AsyncSelect
                if (userId) {
                    try {
                        const userResponse = await axios.get(`${Constants.FETCH_USER_BY_ID_URL}/${userId}`, {
                            headers: {'Authorization': `Bearer ${token}`}
                        });

                        if (userResponse.data.data) {
                            const userData = userResponse.data.data;
                            const selectedUserData: UserOption = {
                                id: userData.id,
                                firstName: userData.firstName || '',
                                lastName: userData.lastName || '',
                                email: userData.email || ''
                            };
                            setSelectedUser(selectedUserData);
                        }
                    } catch (error) {
                        console.error('Error fetching user details:', error);
                        // Don't set fallback here, let the auto-select handle it
                    }
                }

                // Process items and collect BOM/Workflow data
                const processedItems: ExtendedProductItem[] = [];
                const bomList: BOM[] = [];
                const workflowList: Workflow[] = [];
                const expandedState: AccordionState = {};

                data.items?.forEach((item: any) => {
                    // Create processed item
                    const processedItem: ExtendedProductItem = {
                        id: item.id || item.productId || crypto.randomUUID(),
                        productId: item.productId,
                        name: item.name || '',
                        code: item.code || '',
                        hsn_number: item.hsnCode || item.hsn_number || '',
                        unit: item.unit || '',
                        qty: item.qty || 1,
                        rate: item.rate || 0,
                        discount: item.discount || 0,
                        discount_type: item.discountType || item.discount_type || 'Fixed',
                        discount_value: item.discountValue || item.discount_value || 0,
                        tax: item.tax || 0,
                        tax_group_id: item.taxGroupId || item.tax_group_id || '',
                        taxBreakdown: item.taxBreakdown || [],
                        amount: item.amount || 0,
                        bom: item.bom_details?.id || item.bom || '',
                        work_flow_chart: item.work_flow_details?.id || item.work_flow_chart || '',
                        currencyId: item.currencyId || data.currency?.id || '',
                        currencySymbol: item.currencySymbol || data.currency?.symbol || ''
                    };

                    processedItems.push(processedItem);

                    // Extract BOM data if available
                    if (item.bom_details) {
                        const bom: BOM = {
                            _id: item.bom_details.id,
                            bom_id: item.bom_details.bomId || item.bom_details.bom_id,
                            final_good: item.bom_details.finalGood || processedItem.id,
                            raw_materials: item.bom_details.rawMaterials?.map((rm: any) => ({
                                materialName: rm.materialName || (typeof rm.material_id === 'object' ? rm.material_id.name : ''),
                                material_id: rm.materialId || rm.material_id,
                                quantity: rm.quantity,
                                supplier: rm.supplier,
                                _id: rm.id || rm._id
                            })) || [],
                            createdAt: item.bom_details.createdAt,
                            updatedAt: item.bom_details.updatedAt
                        };
                        bomList.push(bom);
                        expandedState[processedItem.id] = true;
                    }

                    // Extract Workflow data if available - FIXED: use processSteps (camelCase) not process_steps
                    if (item.work_flow_details) {

                        const workflow: Workflow = {
                            _id: item.work_flow_details.id,
                            final_good: item.work_flow_details.finalGood?.id || processedItem.id,
                            product_code: item.work_flow_details.productCode || '',
                            // Use processSteps (camelCase) from the API response
                            process_steps: (item.work_flow_details.processSteps || []).map((step: any) => ({
                                step: step.step || '',
                                description: step.description || '',
                                assigned_to: step.assignedTo || step.assigned_to || null,
                                status: step.status || 'pending',
                                due_date: step.dueDate || step.due_date || null,
                                completed_date: step.completedDate || step.completed_date || null,
                                _id: step.id || step._id
                            })),
                            createdAt: item.work_flow_details.createdAt,
                            updatedAt: item.work_flow_details.updatedAt
                        };
                        workflowList.push(workflow);
                        expandedState[processedItem.id] = true;
                    }
                });


                // Update all states
                setSaleOrderFormData(prev => ({
                    ...prev,
                    ...formData,
                    items: processedItems
                }));

                setBomData(bomList);
                setWorkflowData(workflowList);
                setExpandedProducts(expandedState);

                // Set selected admin
                if (data.billFrom) {
                    if (typeof data.billFrom === 'object') {
                        const adminUser = {
                            id: data.billFrom.id,
                            name: data.billFrom.name || data.billFrom.companyName || `${data.billFrom.firstName || ''} ${data.billFrom.lastName || ''}`.trim()
                        };
                        handleAdminChange(adminUser);
                    } else {
                        const adminUser = adminUsers.find(u => u.id === data.billFrom);
                        if (adminUser) {
                            handleAdminChange(adminUser);
                        }
                    }
                }

                // Set selected customer
                if (data.billTo) {
                    if (typeof data.billTo === 'object') {
                        const customer: Customer = {
                            id: data.billTo.id,
                            name: data.billTo.name || '',
                            code: data.billTo.code || '',
                            email: data.billTo.email || '',
                            phone: data.billTo.phone || '',
                            image: data.billTo.image || null,
                            status: data.billTo.status || true,
                            billingAddress: data.billTo.billingAddress || '',
                            shippingAddress: data.billTo.shippingAddress || ''
                        };
                        handleCustomerChange(customer);
                    } else {
                        const customer = customers.find(c => c.id === data.billTo);
                        if (customer) {
                            handleCustomerChange(customer);
                        }
                    }
                }

                // Set currency
                if (data.currency) {
                    const currency: Currency = {
                        id: data.currency.id,
                        name: data.currency.name,
                        code: data.currency.code,
                        symbol: data.currency.symbol,
                        amount: data.currency.amount,
                        status: data.currency.status || true,
                        isDefault: data.currency.isDefault || false
                    };
                    handleCurrencyChange(data.currency.id, currency);

                    // Set the selected currency option for AsyncSelect
                    const currencyOption: CurrencyOption = {
                        value: currency.id,
                        label: `${currency.name} (${currency.code}) - ${currency.symbol}`,
                        currency: currency
                    };
                    setSelectedCurrencyOption(currencyOption);
                }

                // Set bank if exists
                if (data.bank) {
                    const bankOption = {
                        id: data.bank.id,
                        name: data.bank.bankName || data.bank.name || ''
                    };
                    setBankAccounts(prev => {
                        const exists = prev.some(b => b.id === bankOption.id);
                        return exists ? prev : [...prev, bankOption];
                    });
                    handleFormChange('bank', data.bank.id);
                }

                if (processedItems.length > 0) {
                    const firstItemWithTax = processedItems.find(item => item.tax_group_id);
                    if (firstItemWithTax?.tax_group_id) {
                        setCurrentTaxGroupId(firstItemWithTax.tax_group_id);
                    }
                }

            } catch (error: any) {
                console.error('Error fetching sale order:', error);
                toast.error(error.response?.data?.message || 'Failed to fetch sale order');
                navigate('/admin/sale-order');
            } finally {
                setLoading(false);
            }
        };

        fetchSaleOrder();
    }, [id, token, initialDataLoaded]);

    // Fetch currencies
    const fetchCurrencies = async () => {
        try {
            const response = await axios.get(Constants.GET_CURRENCIES_URL, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            const currenciesData = response.data.data.currencies;
            setCurrencies(currenciesData);

            // If there's already a currencyId in the form data, set the selected option
            if (saleOrderFormData.currencyId) {
                const selectedCurrency = currenciesData.find((c: Currency) => c.id === saleOrderFormData.currencyId);
                if (selectedCurrency) {
                    const currencyOption: CurrencyOption = {
                        value: selectedCurrency.id,
                        label: `${selectedCurrency.name} (${selectedCurrency.code}) - ${selectedCurrency.symbol}`,
                        currency: selectedCurrency
                    };
                    setSelectedCurrencyOption(currencyOption);
                }
            }
        } catch (error) {
            console.error("Error fetching currencies:", error);
            toast.error("Failed to fetch currencies.");
        }
    };

    // Currency search function for AsyncSelect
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
                headers: {'Authorization': `Bearer ${token}`}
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

    const handleCurrencyChange = (currencyId: string, currency?: Currency) => {
        if (!currency) {
            currency = currencies.find(c => c.id === currencyId);
        }

        if (currency) {
            setSaleOrderFormData(prev => ({
                ...prev,
                currencyId: currencyId,
                items: prev.items.map(item => ({
                    ...item,
                    currencyId: currencyId,
                    currencySymbol: currency.symbol
                }))
            }));
        }
    };

    // Handle currency selection
    const handleCurrencySelect = (option: CurrencyOption | null) => {
        setSelectedCurrencyOption(option);

        if (option && option.currency) {
            handleCurrencyChange(option.value, option.currency);
        } else {
            // Clear currency selection
            setSaleOrderFormData(prev => ({
                ...prev,
                currencyId: '',
                items: prev.items.map(item => ({
                    ...item,
                    currencyId: '',
                    currencySymbol: ''
                }))
            }));
        }
    };

    // Handle User selection
    const handleUserChange = (selectedOption: UserOption | null) => {
        setSelectedUser(selectedOption);
        setSaleOrderFormData(prev => ({
            ...prev,
            updatedById: selectedOption?.id || user?.id || user?._id || '',
        }));
    };

    // Auto-select useEffect
    useEffect(() => {
        if (user && !selectedUser) {
            const currentUser: UserOption = {
                id: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };
            setSelectedUser(currentUser);
            setSaleOrderFormData(prev => ({
                ...prev,
                updatedById: user._id || user.id,
            }));
        }
    }, [user]);

    const fetchModuleSettings = async () => {
        try {
            const response = await axios.get(Constants.GET_GENERAL_SETTINGS_URL, {
                params: {groupSlug: 'saleOrder'},
                headers: {'Authorization': `Bearer ${token}`}
            });
            let settings: SaleOrderPreference = {
                quoteCustomerRemark: '',
                quoteTermsConditions: '',
                quoteSalesPersonRole: '',
                quotePlaceOfDelivery: '',
                quoteIncoterms: '',
                quotePaymentTerms: ''
            };

            let data = response.data.data;
            if (data) {
                data.forEach((setting: any) => {
                    const key = setting.key as keyof SaleOrderPreference;
                    settings[key] = setting.value;
                });
                setModuleSettings(settings);
            }
        } catch (error) {
            console.error('Error fetching module settings:', error);
        }
    }

    useEffect(() => {
        const fetchSalesPersons = async () => {
            const salesPersonRoleId = moduleSettings?.quoteSalesPersonRole || '';
            if (!salesPersonRoleId) return;
            try {
                setFetchingSalesPersons(true);
                const response = await axios.get(`${Constants.FETCH_USERS_BY_ROLE_WITH_SEARCH_URL}/${salesPersonRoleId}`, {
                    params: {search: debouncedSearchTermSalesPerson},
                    headers: {'Authorization': `Bearer ${token}`}
                });
                let data = response.data.data;
                if (data) {
                    const formattedSalesPersons = data.map((user: any) => ({id: user.id, name: `${user.firstName ?? ''} ${user.lastName ?? ''}`}));
                    setSalesPersons(formattedSalesPersons);
                }
            } catch (error) { }
            finally {
                setFetchingSalesPersons(false);
            }
        }
        fetchSalesPersons();
    }, [moduleSettings?.quoteSalesPersonRole, debouncedSearchTermSalesPerson]);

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

    const handleAdminChange = async (user: OptionType) => {
        setSelectedAdmin(user);
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_COMPANY_SETTINGS_URL}/${user.id}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            setSaleOrderFormData(prev => ({...prev, billFrom: user.id}));
            setCompanyDetails(response.data.data);
        } catch (error) {
            setCompanyDetails(null);
            setSaleOrderFormData(prev => ({...prev, billFrom: ''}));
            setSelectedAdmin(null);
        } finally {
            setIsFetching(false);
        }
    };

    const handleCustomerChange = async (user: Customer) => {
        if (user) {
            setSelectedCustomer(user);
            setSaleOrderFormData(prev => ({...prev, billTo: user.id}));
            setCustomerDetails(user);
        } else {
            setSelectedCustomer(null);
            setSaleOrderFormData(prev => ({...prev, billTo: ''}));
        }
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

        saleOrderFormData.items.forEach(item => {
            if (item.taxBreakdown) {
                item.taxBreakdown.forEach(tax => {
                    const key = tax.taxName;
                    breakdown[key] = (breakdown[key] || 0) + tax.amount;
                });
            }
        });

        return breakdown;
    }, [saleOrderFormData.items]);

    // --- ITEM & FORM HANDLERS ---
    const handleFormChange = (field: keyof SaleOrderFormData, value: any) => {
        setSaleOrderFormData(prev => ({...prev, [field]: value}));
    };

    const handleAmortizationChange = (value: number) => {
        setSaleOrderFormData(prev => ({
            ...prev,
            amortization: value
        }));
    };

    const handleFreightChange = (value: number) => {
        setSaleOrderFormData(prev => ({
            ...prev,
            freight: value
        }));
    };

    const handleRemoveItem = (itemToRemove: ExtendedProductItem) => {
        // console.log('removing id:', itemToRemove.id, 'all ids:', saleOrderFormData.items.map(i => i.id));

        const updatedItems = saleOrderFormData.items.filter(item => item.id !== itemToRemove.id);
        handleFormChange('items', updatedItems);

        setBomData(prev => prev.filter(bom => {
            const finalGoodId = typeof bom.final_good === 'string'
                ? bom.final_good
                : bom.final_good?._id || bom.final_good?.id;
            return finalGoodId !== itemToRemove.id;
        }));

        setWorkflowData(prev => prev.filter(workflow => workflow.final_good !== itemToRemove.id));

        setExpandedProducts(prev => {
            const newState = {...prev};
            delete newState[itemToRemove.id];
            return newState;
        });
    };

    const handleEditItem = (itemToEdit: ExtendedProductItem) => {
        setEditingItem({...itemToEdit});
        setIsEditProductModalOpen(true);
    };

    const handleEditingItemChange = (field: keyof ExtendedProductItem, value: string | number) => {
        setEditingItem(prev => {
            if (!prev) return null;

            const fieldsToNumber = ['qty', 'rate', 'discount_value'];

            const newValue = fieldsToNumber.includes(field as string)
                ? Number(value) || 0
                : value;

            const updatedItem = {...prev, [field]: newValue};

            const {qty, rate, discount_value, discount_type, tax_group_id} = updatedItem;

            const subtotal = qty * rate;

            const discountAmount = discount_type === 'Percentage'
                ? (subtotal * (discount_value || 0)) / 100
                : (discount_value || 0);

            const discountedSubtotal = subtotal - discountAmount;

            const selectedTaxGroup = taxes.find(t => String(t._id) === String(tax_group_id));

            // Calculate tax breakdown
            const taxBreakdown = calculateTaxBreakdown(updatedItem, selectedTaxGroup);

            // Calculate total tax from breakdown
            const totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);

            const newAmount = discountedSubtotal + totalTax;

            return {
                ...updatedItem,
                discount_type: discount_type || 'Fixed',
                discount: discountAmount,
                tax: totalTax,
                amount: newAmount,
                taxBreakdown
            };
        });
    };

    const handleUpdateItem = () => {
        if (!editingItem) return;
        const updatedItems = saleOrderFormData.items.map(item =>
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

        const totals = saleOrderFormData.items.reduce((acc, item) => {
            acc.subTotal += item.rate * item.qty;
            acc.totalDiscount += item.discount;
            acc.totalTax += item.tax;
            return acc;
        }, {subTotal: 0, totalTax: 0, totalDiscount: 0});

        let grand_total = totals.subTotal
            - totals.totalDiscount
            + totals.totalTax
            + (saleOrderFormData.amortization || 0)
            + (saleOrderFormData.freight || 0);

        // const grandTotalInteger = Math.round(grand_total);

        // Calculate purchase value in base currency (system currency)
        const purchaseValue = selectedCurrency?.amount
            ? Number((grand_total * selectedCurrency.amount).toFixed(4))
            : Number(grand_total.toFixed(4));

        setSaleOrderFormData(prev => ({
            ...prev,
            subTotal: totals.subTotal,
            totalTax: totals.totalTax,
            totalDiscount: totals.totalDiscount,
            grandTotal: grand_total,
            taxBreakdown: overallTaxBreakdown,
            purchaseValue: purchaseValue
        }));

        return {...totals, grandTotal: grand_total};

    }, [saleOrderFormData.items, overallTaxBreakdown, saleOrderFormData.amortization, saleOrderFormData.freight, selectedCurrency]);

    const totalInWords = useMemo(() => {
        if (grandTotal <= 0) return 'Zero';
        const grandTotalInteger = Math.round(grandTotal);
        return numberToWords(grandTotalInteger);
    }, [grandTotal]);

    const selectedManualSignatureImage = useMemo(() => {
        return manualSignatures.find(sig => sig.id === saleOrderFormData.signatureId)?.imageUrl || null;
    }, [saleOrderFormData.signatureId, manualSignatures]);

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
            if (!debouncedSearchTermCustomer) return;

            try {
                const response = await axios.get(`${Constants.GET_CUSTOMERS_WITH_SEARCH_URL}`, {
                    params: {search: debouncedSearchTermCustomer, limit: 100, page: 1},
                    headers: {'Authorization': `Bearer ${token}`}
                });
                setCustomers(response.data.data.customers || []);
            } catch (error) {
                console.error('Error fetching customers:', error);
            }
        }

        if (debouncedSearchTermCustomer) {
            fetchCustomersByQuery();
        }
    }, [debouncedSearchTermCustomer, token]);

    const handleInLineItemChange = (product: ExtendedProductItem, rowId: string) => {
        // Use current tax group instead of product's tax_group_id
        console.log('rowId:', rowId, 'product.id:', product.id, 'items:', saleOrderFormData.items.map(i => i.id));
        const selectedTaxGroup = taxes.find(t => t._id === currentTaxGroupId);

        const existingItem = saleOrderFormData.items.find(item => item.id === rowId);
        const existingBomId = existingItem?.bom || '';
        const existingWorkflowId = existingItem?.work_flow_chart || '';

        const {qty, rate, discount_value, discount_type} = product;
        const subtotal = qty * rate;

        const discountAmount = discount_type === 'Percentage'
            ? (subtotal * (discount_value || 0)) / 100
            : (discount_value || 0);

        const discountedSubtotal = subtotal - discountAmount;

        // Calculate tax breakdown using current tax group
        const taxBreakdown = currentTaxGroupId && selectedTaxGroup
            ? calculateTaxBreakdown(
                {...product, qty, rate, discount: discountAmount},
                selectedTaxGroup
            )
            : [];

        // Calculate total tax from breakdown
        const totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);

        // Amount is subtotal - discount (without tax)
        const newAmount = discountedSubtotal;

        const updatedProduct = {
            ...product,
            id: rowId,
            discount: discountAmount,
            tax: totalTax,
            amount: newAmount,
            bom: existingBomId,
            work_flow_chart: existingWorkflowId,
            tax_group_id: currentTaxGroupId || undefined,
            currencyId: selectedCurrency?.id || '',
            currencySymbol: selectedCurrency?.symbol || '',
            taxBreakdown
        };

        setSaleOrderFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => item.id === rowId ? updatedProduct : item)
        }));

        if (!product.name || product.name.trim() === '') {
            setBomData(prev => prev.filter(b => {
                const bFinalGoodId = typeof b.final_good === 'string'
                    ? b.final_good
                    : b.final_good?._id || b.final_good?.id;
                return bFinalGoodId !== rowId;
            }));

            setWorkflowData(prev => prev.filter(w => w.final_good !== rowId));

            setExpandedProducts(prev => {
                const newState = {...prev};
                delete newState[rowId];
                return newState;
            });
        }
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
                const tempItem = {qty, rate, discount: discountAmount};
                taxBreakdown = calculateTaxBreakdown(tempItem as any, selectedTaxGroup);
                totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);
            }
        }

        // Amount is subtotal - discount (without tax)
        const newAmount = subtotal - discountAmount;

        const tempItem: ExtendedProductItem = {
            id: product.id,
            productId: product.id,
            name: product.name,
            unit: product.unit?.name ?? '',
            qty: qty,
            rate: rate,
            amount: newAmount,
            discount: discountAmount,
            tax: totalTax,
            tax_group_id: currentTaxGroupId || undefined,
            discount_type: product.discount?.type,
            discount_value: product.discount?.value,
            currencyId: selectedCurrency?.id || '',
            currencySymbol: selectedCurrency?.symbol || '',
            bom: '',
            work_flow_chart: '',
            hsn_number: product.hsn_number,
            code: product.code,
            taxBreakdown
        };

        let updated = false;
        setSaleOrderFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => {
                if (!updated && item.name === "") {
                    updated = true;
                    return tempItem;
                }
                return item;
            })
        }));
        setIsProductModalOpen(false);
    };

    // Unified tax handler - updates ALL items when ANY tax is changed
    const handleTaxChange = (_itemId: string, taxGroupId: string) => {
        // _itemId is not used because we apply tax to ALL items
        // Update the current tax group
        setCurrentTaxGroupId(taxGroupId);

        // Find the selected tax group
        const selectedTaxGroup = taxes.find(t => t._id === taxGroupId);

        setSaleOrderFormData(prev => {
            // Update ALL items with the new tax
            const updatedItems = prev.items.map(item => {
                const subtotal = item.qty * item.rate;
                const discountAmount = item.discount || 0;

                // Calculate tax breakdown
                const taxBreakdown = selectedTaxGroup
                    ? calculateTaxBreakdown(
                        {...item, qty: item.qty, rate: item.rate, discount: discountAmount},
                        selectedTaxGroup
                    )
                    : [];

                // Calculate total tax from breakdown
                const totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);

                // Amount is subtotal - discount (without tax) - matching your other components
                const newAmount = subtotal - discountAmount;

                return {
                    ...item,
                    tax_group_id: taxGroupId,
                    tax: totalTax,
                    amount: newAmount, // Amount without tax
                    taxBreakdown: taxBreakdown
                };
            });

            return {
                ...prev,
                items: updatedItems
            };
        });

        if (selectedTaxGroup) {
            toast.info(`Applied ${selectedTaxGroup.tax_name} to all items`);
        } else {
            toast.info('Removed tax from all items');
        }
    };

    const handleNewRow = () => {
        // Calculate tax for new item using current tax group
        let taxBreakdown: TaxBreakdown[] = [];
        let totalTax = 0;

        if (currentTaxGroupId) {
            const selectedTaxGroup = taxes.find(t => t._id === currentTaxGroupId);
            if (selectedTaxGroup) {
                // For a new empty row with rate 0, tax should be 0
                const tempItem = {qty: 1, rate: 0, discount: 0};
                taxBreakdown = calculateTaxBreakdown(tempItem as any, selectedTaxGroup);
                totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);
            }
        }

        setSaleOrderFormData((prev) => ({
            ...prev,
            items: [...prev.items, {
                id: crypto.randomUUID(),
                productId: '',
                name: '',
                unit: '',
                qty: 1,
                rate: 0,
                discount: 0,
                tax: totalTax,
                amount: 0, // Amount without tax (0 - 0 = 0)
                bom: '',
                work_flow_chart: '',
                tax_group_id: currentTaxGroupId || undefined,
                currencyId: selectedCurrency?.id || '',
                currencySymbol: selectedCurrency?.symbol || '',
                taxBreakdown,
                hsn_number: '',
                code: ''
            }]
        }));
    };

    const validateSaleOrderData = () => {
        const newErrors: {[key: string]: string} = {};

        if (!saleOrderFormData.saleOrderDate) newErrors.saleOrderDate = 'SaleOrder date is required.';
        if (!saleOrderFormData.billFrom.trim()) newErrors.billFrom = 'Bill from is required.';
        if (!saleOrderFormData.billTo.trim()) newErrors.billTo = 'Bill to is required.';
        if (!saleOrderFormData.currencyId) newErrors.currencyId = 'Currency is required.';

        const hasItemPopulated = saleOrderFormData.items.some(item => item.name.trim() !== '');
        if (!hasItemPopulated) newErrors.items = 'At least one item is required.';

        setFormErrors(newErrors);
        return newErrors;
    }

    const handleUpdate = async (e: React.FormEvent) => {
        e.preventDefault();

        const errors = validateSaleOrderData();
        if (Object.keys(errors).length > 0) {
            const firstErrorField = Object.keys(errors)[0];
            const firstErrorElement = document.querySelector(`[name="${firstErrorField}"]`) as HTMLInputElement | null;
            firstErrorElement?.focus();
            return;
        }

        const formData = new FormData();

        // Prepare items without BOM and workflow (since they're display-only)
        const itemsWithoutBomWorkflow = saleOrderFormData.items.map((item) => {

            return {
                productId: item.productId || item.id,
                name: item.name,
                code: item.code,
                hsn_number: item.hsn_number,
                unit: item.unit,
                qty: item.qty,
                rate: item.rate,
                discount: item.discount,
                discount_type: item.discount_type,
                discount_value: item.discount_value,
                tax: item.tax,
                tax_group_id: item.tax_group_id,
                taxBreakdown: item.taxBreakdown,
                amount: item.amount,
                currencyId: item.currencyId,
                currencySymbol: item.currencySymbol
            };
        });

        // Process form data
        for (const [key, value] of Object.entries(saleOrderFormData)) {
            if (key === 'esignDataUrl' && saleOrderFormData.sign_type === 'eSignature') {
                const file = await dataURLtoFile(value, 'signature.png');
                if (file) {
                    formData.append('signatureImage', file);
                }
            } else if (value instanceof Date) {
                const year = value.getFullYear();
                const month = String(value.getMonth() + 1).padStart(2, "0");
                const day = String(value.getDate()).padStart(2, "0");
                formData.append(key, `${year}-${month}-${day}`);
            } else if (key === 'items') {
                // Use items without BOM/Workflow
                itemsWithoutBomWorkflow.forEach((item, index) => {
                    Object.entries(item).forEach(([itemKey, itemValue]) => {
                        if (itemValue !== undefined && itemValue !== null) {
                            if (itemKey === 'taxBreakdown') {
                                // Stringify tax breakdown for storage
                                formData.append(`items[${index}][${itemKey}]`, JSON.stringify(itemValue));
                            } else {
                                formData.append(`items[${index}][${itemKey}]`, String(itemValue));
                            }
                        }
                    });
                });
            } else if (key === 'taxBreakdown') {
                formData.append('taxBreakdown', JSON.stringify(value));

            } else if (key === 'amortization' || key === 'freight') {
                formData.append(key, String(value || 0));

            } else if (key !== 'items' && typeof value !== 'object' && value !== undefined && value !== null) {
                // Skip 'items' as it's already handled, and only append non-object values
                formData.append(key, String(value));
            }
        }

        // Append calculated totals
        formData.append('taxableAmount', String(subTotal));
        formData.append('totalDiscount', String(totalDiscount));
        formData.append('grandTotal', String(grandTotal));
        formData.append('vat', String(totalTax));

        try {
            setIsSaving(true);
            await axios.put(`${Constants.UPDATE_SALEORDER_URL}/${id}`, formData, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data',
                },
            });

            toast.success('Sale Order updated successfully.');
            navigate('/admin/sale-order');
        } catch (error: any) {
            if (error.response?.status !== 200 && error.response?.data?.errors) {
                setFormErrors(error.response.data.errors);
            } else {
                toast.error(error.response?.data?.message || 'An unexpected error occurred.');
            }
            console.error('Update error:', error);
        } finally {
            setIsSaving(false);
        }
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

    const handleBomWorkflowFetched = (productId: string, bom: BOM | null, workflow: Workflow | null) => {
        if (!bom) {
            setBomData(prev => prev.filter(b => {
                const bFinalGoodId = typeof b.final_good === 'string'
                    ? b.final_good
                    : b.final_good?._id || b.final_good?.id;
                return bFinalGoodId !== productId;
            }));
            setWorkflowData(prev => prev.filter(w => w.final_good !== productId));

            setExpandedProducts(prev => {
                const newState = {...prev};
                delete newState[productId];
                return newState;
            });
            return;
        }

        const normalizedBom: BOM = {
            _id: bom._id,
            bom_id: bom.bom_id,
            final_good: bom.final_good,
            raw_materials: bom.raw_materials?.map((rm: any) => ({
                material_id: rm.material_id,
                quantity: rm.quantity,
                supplier: rm.supplier,
                _id: rm._id
            })) || [],
            createdAt: bom.createdAt,
            updatedAt: bom.updatedAt
        };

        const finalGoodId = typeof normalizedBom.final_good === 'string'
            ? normalizedBom.final_good
            : normalizedBom.final_good?._id || normalizedBom.final_good?.id || productId;

        setBomData(prev => {
            const existingIndex = prev.findIndex(b => {
                const bFinalGoodId = typeof b.final_good === 'string'
                    ? b.final_good
                    : b.final_good?._id || b.final_good?.id;
                return bFinalGoodId === finalGoodId;
            });

            if (existingIndex !== -1) {
                const newData = [...prev];
                newData[existingIndex] = normalizedBom;
                return newData;
            } else {
                return [...prev, normalizedBom];
            }
        });

        if (workflow) {
            const normalizedWorkflow: Workflow = {
                _id: workflow._id,
                final_good: workflow.final_good,
                product_code: workflow.product_code,
                process_steps: workflow.process_steps || [],
                createdAt: workflow.createdAt,
                updatedAt: workflow.updatedAt
            };

            setWorkflowData(prev => {
                const existingIndex = prev.findIndex(w => w.final_good === finalGoodId);

                if (existingIndex !== -1) {
                    const newData = [...prev];
                    newData[existingIndex] = normalizedWorkflow;
                    return newData;
                } else {
                    return [...prev, normalizedWorkflow];
                }
            });

            setExpandedProducts(prev => ({
                ...prev,
                [finalGoodId]: true
            }));
        } else {
            setWorkflowData(prev => prev.filter(w => w.final_good !== finalGoodId));
        }
    };

    // Toggle accordion for a product
    const toggleAccordion = (productId: string) => {
        setExpandedProducts(prev => ({
            ...prev,
            [productId]: !prev[productId]
        }));
    };

    const customerDropdownItems = customers.map((c) => ({
        id: c.id,
        name: c.code,
        code: c.code,
        image: c.image,
        email: c.email,
        phone: c.phone,
    }));

    const selectedCustomerDropdownItem =
        customerDropdownItems.find(
            (item) => item.id === selectedCustomer?.id
        ) || null;

    // Render BOM and Workflow as accordions
    const renderBomWorkflowAccordion = () => {
        if (bomData.length === 0 && workflowData.length === 0) {
            return (
                <div className="p-4 text-center text-gray-500 bg-gray-50 rounded-lg">
                    No BOM or Workflow data available for selected products
                </div>
            );
        }


        return (
            <div className="space-y-3 mt-4">
                {bomData.map((bom) => {
                    const finalGoodId = typeof bom.final_good === 'string'
                        ? bom.final_good
                        : bom.final_good?._id || bom.final_good?.id;

                    const workflow = workflowData.find(w => w.final_good === finalGoodId);
                    const productItem = saleOrderFormData.items.find(item => item.id === finalGoodId);
                    const productName = productItem?.name ||
                        (typeof bom.final_good === 'object' ? bom.final_good.name : 'Product');

                    const isExpanded = expandedProducts[finalGoodId] || false;

                    return (
                        <div key={bom._id || finalGoodId} className="border border-gray-200 rounded-lg overflow-hidden">
                            <div
                                className="flex items-center justify-between p-4 bg-gray-50 cursor-pointer hover:bg-gray-100"
                                onClick={() => toggleAccordion(finalGoodId)}
                            >
                                <div className="flex items-center gap-3">
                                    <span className="font-semibold text-gray-800">{productName}</span>
                                    <span className="text-xs bg-gray-200 px-2 py-1 rounded-full">
                                        {bom.raw_materials?.length || 0} Materials
                                    </span>
                                    {workflow && (
                                        <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                                            {workflow.process_steps?.length || 0} Steps
                                        </span>
                                    )}
                                </div>
                                <button type="button" className="text-gray-500 hover:text-gray-700">
                                    {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                                </button>
                            </div>

                            {isExpanded && (
                                <div className="p-4 bg-white">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <h4 className="font-semibold text-sm text-gray-700 mb-3">Bill of Materials</h4>
                                            {bom.raw_materials && bom.raw_materials.length > 0 ? (
                                                <table className="w-full text-sm">
                                                    <thead className="bg-gray-100">
                                                        <tr>
                                                            <th className="p-2 text-left">Material</th>
                                                            <th className="p-2 text-left">Quantity</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {bom.raw_materials.map((material, idx) => (
                                                            <tr key={idx} className="border-b border-gray-100">
                                                                <td className="p-2">{material.materialName}</td>
                                                                <td className="p-2">{material.quantity}</td>
                                                            </tr>

                                                        ))}
                                                    </tbody>
                                                </table>
                                            ) : (
                                                <p className="text-gray-500 text-sm">No materials defined</p>
                                            )}
                                        </div>

                                        <div>
                                            <h4 className="font-semibold text-sm text-gray-700 mb-3">Workflow Steps</h4>
                                            {workflow?.process_steps && workflow.process_steps.length > 0 ? (
                                                <table className="w-full text-sm">
                                                    <thead className="bg-gray-100">
                                                        <tr>
                                                            <th className="p-2 text-left">Step #</th>
                                                            <th className="p-2 text-left">Description</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {workflow.process_steps.map((step, idx) => (
                                                            <tr key={idx} className="border-b border-gray-100">
                                                                <td className="p-2">{idx + 1}</td>
                                                                <td className="p-2">{step.step}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            ) : (
                                                <p className="text-gray-500 text-sm">No workflow steps defined</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };

    if (loading || isFetching) {
        return <FullPageLoader />;
    }

    return (
        <div className="md:p-4 bg-white-50 min-h-screen border border-gray-200 rounded">
            <form onSubmit={handleUpdate}>
                <div className="max-w-7xl mx-auto space-y-4">

                    {/* Header */}
                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950">Edit Sale Order</h1>
                        <img src={systemSettings?.company.siteLogo} alt="" className='w-32' />
                    </div>

                    {/* Top Section: Dates & References */}
                    <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full">
                            <div className='w-full'>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Sale Order Number</label>
                                <input
                                    type="text"
                                    value={saleOrderFormData.saleOrderNumber}
                                    // onChange={(e) => handleFormChange('saleOrderNumber', e.target.value)}
                                    readOnly
                                    placeholder="Enter SO Number"
                                    className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                                />
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Sale Order Date"
                                    value={saleOrderFormData.saleOrderDate}
                                    onChange={(newDate) => handleFormChange('saleOrderDate', newDate)}
                                    // minDate={new Date()}
                                    isRequired
                                />
                                {formErrors?.saleOrderDate && <span className="text-red-500 text-sm">{formErrors.saleOrderDate}</span>}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">PO Number</label>
                                <input
                                    type="text"
                                    value={saleOrderFormData.poNumber}
                                    onChange={(e) => handleFormChange('poNumber', e.target.value)}
                                    placeholder="Enter PO Number"
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>
                            <div>
                                <DateInput
                                    label="PO Date"
                                    value={saleOrderFormData?.poDate}
                                    onChange={(newDate) => handleFormChange('poDate', newDate)}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Second Row - Additional Reference Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Indent Number</label>
                            <input
                                type="text"
                                value={saleOrderFormData.indentNumber}
                                onChange={(e) => handleFormChange('indentNumber', e.target.value)}
                                placeholder="Enter Indent Number"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                            <input
                                type="text"
                                value={saleOrderFormData.department}
                                onChange={(e) => handleFormChange('department', e.target.value)}
                                placeholder="Enter Department"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Your Ref</label>
                            <input
                                type="text"
                                value={saleOrderFormData.yourRef}
                                onChange={(e) => handleFormChange('yourRef', e.target.value)}
                                placeholder="Enter Your Reference"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Our Ref</label>
                            <input
                                type="text"
                                value={saleOrderFormData.ourRef}
                                onChange={(e) => handleFormChange('ourRef', e.target.value)}
                                placeholder="Enter Our Reference"
                                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            />
                        </div>
                    </div>

                    {/* Third Row - More Reference Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                            <DateInput
                                label="Validity"
                                value={saleOrderFormData?.validity}
                                onChange={(newDate) => handleFormChange('validity', newDate)}
                            />
                        </div>

                        {/* Currency Selection */}
                        <div className="w-full">
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Currency <span className='text-red-500'>*</span>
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
                                <span className="text-red-500 text-sm">{formErrors.currencyId}</span>
                            )}
                        </div>
                    </div>

                    {/* Billing Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white p-4 rounded-lg border border-gray-200">
                            <h3 className="font-bold text-gray-950">Bill From <span className='text-red-500'>*</span></h3>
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
                                {!selectedAdmin && <p className="mt-2 text-xs text-gray-500 p-2 bg-gray-50 rounded-md font-semibold">
                                    Select admin to view company details.
                                </p>}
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
                                <h3 className="font-bold text-gray-950">Bill To <span className='text-red-500'>*</span></h3>
                                <button
                                    type='button'
                                    onClick={() => setIsCustomerModalOpen(true)}
                                    className="flex items-center text-sm text-purple-600 font-semibold cursor-pointer">
                                    <PlusCircle className="h-4 w-4 mr-1" />
                                    New Customer
                                </button>
                            </div>
                            <div className="mt-4">
                                <SmartDropdown
                                    items={customerDropdownItems}
                                    value={customerSearchInput}
                                    onChange={setCustomerSearchInput}
                                    onSelect={(item) => {
                                        if (!item) {
                                            handleCustomerChange(null as any);
                                            return;
                                        }
                                        const fullCustomer = customers.find(c => c.id === item.id) || null;
                                        if (fullCustomer) handleCustomerChange(fullCustomer);
                                    }}
                                    onAddNew={() => setIsCustomerModalOpen(true)}
                                    selectedItem={selectedCustomerDropdownItem}
                                    addNewLabel='New Customer'
                                    placeholder='Type to search customer'
                                />
                                {formErrors?.billTo && <span className="text-red-500 text-sm">{formErrors.billTo}</span>}
                                <p className="mt-2 text-xs text-gray-500 p-2 bg-gray-50 rounded-md font-semibold">
                                    Select customer to view customer details
                                </p>
                                <div className="h-4"></div>
                                {selectedCustomer && customerDetails && (
                                    <CustomerCard
                                        image={customerDetails.image}
                                        code={customerDetails.code}
                                    // name={customerDetails.name}
                                    // email={customerDetails.email}
                                    // phone={customerDetails.phone}
                                    />
                                )}
                            </div>
                        </div>
                        {/* Shipping To, receiver Name & Phone */}
                        <div className="bg-white col-span-2 p-4 rounded-lg border border-gray-200 ">
                            <h3 className="font-bold text-gray-950 ">Shipping to <span className='text-red-500'>*</span></h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 w-full mt-4">
                                <div className="w-full">
                                    <label htmlFor="ship-address" className="block text-sm font-medium text-gray-700 ">
                                        Shipping Address
                                    </label>
                                    <input
                                        type="text"
                                        id="ship-address"
                                        value={saleOrderFormData.shippingTo}
                                        onChange={(e) => handleFormChange('shippingTo', e.target.value)}
                                        className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    />
                                </div>
                                <div className="w-full">
                                    <label htmlFor="receiver-name" className="block text-sm font-medium text-gray-700 ">
                                        Receiver Name
                                    </label>
                                    <input
                                        type="text"
                                        id="receiver-name"
                                        value={saleOrderFormData.receiverName}
                                        onChange={(e) => handleFormChange('receiverName', e.target.value)}
                                        className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    />
                                </div>
                                <div className="w-full">
                                    <label htmlFor="receiver-phone" className="block text-sm font-medium text-gray-700 ">
                                        Receiver Phone
                                    </label>
                                    <input
                                        type="text"
                                        id="receiver-phone"
                                        value={saleOrderFormData.receiverPhone}
                                        onChange={(e) => handleFormChange('receiverPhone', e.target.value)}
                                        className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Items Table */}
                    <div className="bg-white rounded-lg border border-gray-200">
                        <div className="p-4">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-lg font-semibold text-gray-800">Items</h3>
                                {selectedCurrency && (
                                    <span className="text-sm text-gray-600">
                                        All amounts are in {selectedCurrency.code} ({selectedCurrency.symbol})
                                    </span>
                                )}
                            </div>
                            {formErrors?.items && <span className="text-red-500 text-sm">{formErrors.items}</span>}
                            <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                                <thead className="bg-gray-950 text-white">
                                    <tr>
                                        <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Name</th>
                                        <th className="p-3 text-left text-sm font-semibold">Items</th>
                                        <th className="p-3 text-left text-sm font-semibold">HSN Code</th>
                                        <th className="p-3 text-left text-sm font-semibold">Unit</th>
                                        <th className="p-3 text-left text-sm font-semibold">Quantity</th>
                                        <th className="p-3 text-left text-sm font-semibold">Rate ({selectedCurrency?.symbol || '$'})</th>
                                        <th className="p-3 text-left text-sm font-semibold">Discount</th>
                                        <th className="p-3 text-left text-sm font-semibold">Tax</th>
                                        <th className="p-3 text-left text-sm font-semibold">Amount ({selectedCurrency?.symbol || '$'})</th>
                                        <th className="p-3 text-left text-sm font-semibold rounded-tr-md">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {saleOrderFormData.items.map((item) => (
                                        <InvoiceTableRow
                                            page='sale order'
                                            key={item.id}
                                            item={item}
                                            currencySymbol={selectedCurrency?.symbol || systemSettings?.currency.symbol || '$'}
                                            onInLineItemChange={(updatedItem) => handleInLineItemChange(updatedItem, item.id)}
                                            onEditItem={handleEditItem}
                                            onDeleteItem={() => handleRemoveItem(item)}
                                            availableItems={saleOrderFormData.items}
                                            addNewProduct={handleNewProductClick}
                                            onBomWorkflowFetched={handleBomWorkflowFetched}
                                            taxes={taxes}
                                            onTaxChange={handleTaxChange}
                                            currentTaxGroupId={currentTaxGroupId}
                                        />
                                    ))}
                                    {saleOrderFormData.items.length === 0 && (
                                        <tr className="bg-white text-gray-950">
                                            <td className="p-3 font-medium text-center" colSpan={9}>
                                                No Items Selected
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>

                            {/* Add New Row Button */}
                            <div className="p-4 flex justify-between items-center">
                                <button
                                    type='button'
                                    onClick={handleNewRow}
                                    className="flex items-center text-sm text-purple-600 font-semibold"
                                >
                                    <PlusCircle className="h-4 w-4 mr-1" />
                                    Add New Row
                                </button>
                            </div>
                        </div>

                        {/* BOM and Workflow Accordion Section */}
                        <div className="border-t border-gray-200 p-4">
                            <h3 className="text-lg font-semibold text-gray-800 mb-4">Product Details</h3>
                            {renderBomWorkflowAccordion()}
                        </div>
                    </div>
                </div>

                {/* Edit Product Modal */}
                <Modal isOpen={isEditProductModalOpen} onClose={() => setIsEditProductModalOpen(false)} title={`Edit: ${editingItem?.name}`}>
                    {editingItem && (
                        <div className="p-4 space-y-4">
                            <div>
                                <label htmlFor="edit-qty" className="block text-sm font-medium text-gray-700">Quantity</label>
                                <input
                                    type="number"
                                    id="edit-qty"
                                    min="1"
                                    step="1"
                                    value={editingItem.qty}
                                    onChange={(e) => handleEditingItemChange('qty', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label htmlFor="edit-rate" className="block text-sm font-medium text-gray-700">
                                    Rate ({selectedCurrency?.symbol || systemSettings?.currency.symbol})
                                </label>
                                <input
                                    type="number"
                                    id="edit-rate"
                                    min="0"
                                    value={editingItem.rate}
                                    onChange={(e) => handleEditingItemChange('rate', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label htmlFor="edit-discount-type" className="block text-sm font-medium text-gray-700">Discount Type</label>
                                <select
                                    id="edit-discount-type"
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    value={editingItem.discount_type}
                                    onChange={(e) => handleEditingItemChange('discount_type', e.target.value)}
                                >
                                    <option value="Fixed">Fixed</option>
                                    <option value="Percentage">Percentage</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="edit-discount" className="block text-sm font-medium text-gray-700">
                                    Discount Amount ({selectedCurrency?.symbol || systemSettings?.currency.symbol})
                                </label>
                                <input
                                    type="number"
                                    id="edit-discount"
                                    min="0"
                                    value={editingItem.discount_value || 0}
                                    onChange={(e) => handleEditingItemChange('discount_value', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label htmlFor="edit-tax-select" className="block text-sm font-medium text-gray-700">Apply Tax Group</label>
                                <select
                                    id="edit-tax-select"
                                    data-tax-group={editingItem.tax_group_id}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    value={currentTaxGroupId || editingItem.tax_group_id || ''}
                                    onChange={(e) => {
                                        const taxGroupId = e.target.value;
                                        // Call the unified tax handler to update all items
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

                            {/* Tax Breakdown Display */}
                            {editingItem.taxBreakdown && editingItem.taxBreakdown.length > 0 && (
                                <div className="bg-gray-50 p-3 rounded-md">
                                    <h4 className="text-sm font-medium text-gray-700 mb-2">Tax Breakdown</h4>
                                    <div className="space-y-1">
                                        {editingItem.taxBreakdown.map((tax, index) => (
                                            <div key={index} className="flex justify-between text-sm">
                                                <span className="text-gray-600">{tax.taxName} ({tax.rate}%):</span>
                                                <span className="font-medium">
                                                    {selectedCurrency?.symbol || systemSettings?.currency.symbol}{tax.amount.toFixed(2)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="pt-2">
                                <p className="text-lg font-semibold text-gray-950">
                                    New Amount: {selectedCurrency?.symbol || systemSettings?.currency.symbol}{editingItem.amount.toFixed(2)}
                                </p>
                            </div>

                            <div className="flex justify-end gap-4 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setIsEditProductModalOpen(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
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
                        <h3 className="text-lg font-semibold text-gray-950 mb-3">Extra Information</h3>
                        <div className="grid grid-cols-3 gap-2 mb-4">
                            <button type='button' onClick={() => setActiveInfoTab('remark')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'remark' ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'}`}>Add Remarks</button>
                            <button type='button' onClick={() => setActiveInfoTab('paymentTerms')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'paymentTerms' ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'}`}>Add Payment Terms</button>
                            <button type='button' onClick={() => setActiveInfoTab('incoterms')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'incoterms' ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'}`}>Add Incoterms</button>
                            <button type='button' onClick={() => setActiveInfoTab('placeOfDelivery')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'placeOfDelivery' ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'}`}>Add Place of Delivery</button>
                            <button type='button' onClick={() => setActiveInfoTab('termsAndCondition')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'termsAndCondition' ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'}`}>Add Terms & Conditions</button>
                            <button type='button' onClick={() => setActiveInfoTab('bank')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'bank' ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'}`}>Bank Details</button>
                        </div>

                        {activeInfoTab === 'remark' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Additional Remark</label>
                                <textarea value={saleOrderFormData.remark} onChange={(e) => handleFormChange('remark', e.target.value)} rows={4} placeholder="Enter Remark" className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'paymentTerms' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Payment Terms</label>
                                <textarea value={saleOrderFormData.paymentTerms} onChange={(e) => handleFormChange('paymentTerms', e.target.value)} rows={4} placeholder="Enter Payment Terms" className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'incoterms' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Incoterms</label>
                                <textarea value={saleOrderFormData.incoterms} onChange={(e) => handleFormChange('incoterms', e.target.value)} rows={4} placeholder="Enter Incoterms" className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'placeOfDelivery' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Place of Delivery</label>
                                <textarea value={saleOrderFormData.placeOfDelivery} onChange={(e) => handleFormChange('placeOfDelivery', e.target.value)} rows={4} placeholder="Enter Place of Delivery" className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'termsAndCondition' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Terms & Conditions</label>
                                <textarea value={saleOrderFormData.termsAndCondition} onChange={(e) => handleFormChange('termsAndCondition', e.target.value)} rows={4} placeholder="Enter Terms & Conditions" className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'bank' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Account</label>
                                <SmartDropdown
                                    items={bankAccounts}
                                    value={bankAccountSearchInput}
                                    onChange={(value) => {setBankAccountSearchInput(value); handleFormChange('bank', null);}}
                                    onSelect={(item) => handleFormChange('bank', (item as OptionType)?.id || null)}
                                    onAddNew={() => setIsCreateBankAccountModalOpen(true)}
                                    selectedItem={bankAccounts.find(item => item.id === saleOrderFormData.bank)}
                                    addNewLabel='New Bank Account'
                                    placeholder='Type to search Bank Account...'
                                />
                            </div>
                        )}
                    </div>

                    {/* Right Side: Totals & Signature */}
                    <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-3">
                        <div className="flex justify-between text-sm text-gray-600">
                            <span>Amount</span>
                            <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(subTotal)}</span>
                        </div>

                        {/* Amortization  */}
                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>Amortization</span>
                            <div className="flex items-center gap-2">
                                <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}</span>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={saleOrderFormData.amortization}
                                    onChange={(e) => handleAmortizationChange(Number(e.target.value) || 0)}
                                    className="w-24 text-right border border-gray-300 rounded-md px-2 py-1 text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    placeholder="0.00"
                                />
                            </div>
                        </div>

                        {/* Freight */}
                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>Freight</span>
                            <div className="flex items-center gap-2">
                                <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}</span>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={saleOrderFormData.freight}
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

                        <div className="flex justify-between text-sm text-gray-600">
                            <span>Discount</span>
                            <span>- {selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(totalDiscount)}</span>
                        </div>
                        <hr className="border-gray-200" />
                        <div className="flex justify-between font-bold text-gray-950">
                            <span>Total <small className='text-xs text-gray-500 font-medium'>(Rounded)</small></span>
                            <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(grandTotal)}</span>
                        </div>
                        <p className="text-sm text-gray-500 capitalize">{selectedCurrency?.code || ''} {totalInWords}</p>

                        <div className='flex justify-between text-sm font-semibold text-gray-500'>
                            <p>Purchase Value: <span className='text-xs'>(For display purpose only)</span></p>
                            <span>
                                {systemSettings?.currency.symbol}
                                {format(saleOrderFormData.purchaseValue || 0)}
                            </span>
                        </div>

                        <div className="flex items-center gap-4 pt-4" style={{display: 'none'}}>
                            <div className="flex items-center"><input id="manual-sig" type="radio" name="signature" checked={saleOrderFormData.sign_type === 'digitalSignature'} onChange={() => handleFormChange('sign_type', 'digitalSignature')} className="h-4 w-4 text-purple-600 cursor-pointer" /><label htmlFor="manual-sig" className="ml-2 block text-sm text-gray-700 cursor-pointer">Manual Signature</label></div>
                            <div className="flex items-center"><input id="e-sig" type="radio" name="signature" checked={saleOrderFormData.sign_type === 'eSignature'} onChange={() => handleFormChange('sign_type', 'eSignature')} className="h-4 w-4 text-purple-600 cursor-pointer" /><label htmlFor="e-sig" className="ml-2 block text-sm text-gray-700 cursor-pointer">eSignature</label></div>
                        </div>

                        {saleOrderFormData.sign_type === 'digitalSignature' ? (
                            <div style={{display: 'none'}}>
                                <label className="block text-sm font-medium text-gray-700">Select Signature Name <span className="text-red-500">*</span></label>
                                <SmartDropdown
                                    items={manualSignatures}
                                    value={signatureSearchInput}
                                    onChange={(value) => setSignatureSearchInput(value)}
                                    onSelect={(item) => handleFormChange('signatureId', item?.id || '')}
                                    selectedItem={manualSignatures.find(sig => sig.id === saleOrderFormData.signatureId) || null}
                                    onAddNew={() => setIsCreateSignModalOpen(true)}
                                    addNewLabel='New Signature'
                                    placeholder='Type to search signatures...'
                                />
                                {formErrors?.signatureId && <p className="text-red-500 text-xs mt-1">{formErrors.signatureId}</p>}
                                <p className="mt-2 text-sm font-medium text-gray-700">Signature Image</p>
                                <div className="mt-2 h-20 w-48 bg-gray-100 rounded-md flex items-center justify-center">
                                    {selectedManualSignatureImage ? <img src={selectedManualSignatureImage} alt="Selected Signature" className="max-h-full max-w-full" /> : <span className="text-xs text-gray-400">No signature selected</span>}
                                </div>
                            </div>
                        ) : (
                            <div style={{display: 'none'}}>
                                <label className="block text-sm font-medium text-gray-700">Signature Name <span className="text-red-500">*</span></label>
                                <input name='signatureName' type="text" value={saleOrderFormData.signatureName} onChange={e => handleFormChange('signatureName', e.target.value)} placeholder="Enter Signature Name" className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600" />
                                <p className="mt-2 text-sm font-medium text-gray-700">Draw your eSignature</p>
                                <div className="mt-2 h-20 w-48 bg-gray-100 rounded-md flex items-center justify-center cursor-pointer border-2 border-dashed border-gray-400" onClick={() => setSignatureModalOpen(true)}>
                                    {saleOrderFormData.esignDataUrl ? <img src={saleOrderFormData.esignDataUrl} alt="Drawn Signature" className="max-h-full max-w-full" /> : <div className="text-center text-gray-500"><Edit3 size={20} className="mx-auto mb-1" /><span className="text-xs">Draw Signature</span></div>}
                                </div>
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
                        error={formErrors?.updatedById}
                        required={false}
                        isClearable
                    />
                </div>

                <div className="flex justify-end mt-4 gap-3">
                    <button type='button' onClick={() => navigate('/admin/sale-order')} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer">Cancel</button>
                    <button
                        type="submit"
                        className="px-4 py-2 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-md shadow-sm hover:bg-gray-950 focus:outline-none flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        disabled={isSaving}
                    >
                        <Save size={16} />
                        {isSaving ? 'Updating...' : 'Update Sale Order'}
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

            {isFetching && <FullPageLoader />}
        </div>
    );
};

export default EditSaleOrder;