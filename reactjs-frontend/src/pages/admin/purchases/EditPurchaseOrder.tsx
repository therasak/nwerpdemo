import React, { useEffect, useState, useMemo, useRef } from 'react';
import { PlusCircle } from 'lucide-react';
import DateInput from '@components/admin/DateInput';
import axios from 'axios';
import Constants from '@constants/api';
import { useSelector } from 'react-redux';
import type { RootState } from '@store/index';
import { useDebounce } from '@hooks/useDebounce';
import Modal from '@components/admin/Modal';
import SignatureCanvas from 'react-signature-canvas';
import { numberToWords } from '@utils/converters';
import { toast } from 'react-toastify';
import { useNavigate, useParams } from 'react-router-dom';
import CreateSupplierForm from './CreateSupplierForm';
import SupplierCard from '@components/admin/SupplierCard';
import AdminCard from '@components/admin/AdminCard';
import FullPageLoader from '@components/admin/FullPageLoader';
import SubmitButton from '@components/admin/SubmitButton';
import type { OptionType, SelectedAdmin, SelectedSupplier } from '@models/common';
import type { Product, ProductItem } from '@models/product';
import type { SignatureOptions } from '@models/signature';
import InvoiceTableRow from '@components/admin/InvoiceTableRow';
import SmartDropdown from '@components/admin/SmartDropdown';
import CreateProductForm from '@components/admin/CreateProductForm';
import CreateSignatureModal from '../invoices/CreateSignatureModal';
import CreateBankAccountModal from '../invoices/CreateBankAccountModal';
import type { BankAccountCreatedResponse } from '@models/bank-account';
import { useCurrencyFormatter } from '@hooks/useCurrencyFormatter';
import AsyncSelect from "react-select/async";
import UserSelect, { type UserOption } from '@components/admin/UserSelect';

interface ExtendedProductItem extends ProductItem {
    currencyId?: string;
    currencySymbol?: string;
    taxBreakdown?: {
        taxName: string;
        rate: number;
        amount: number;
    }[];
}

interface PurchaseFormData {
    _id: string;
    purchaseOrderId: string;
    userId: string;
    billFrom: string;
    billTo: string;
    orderDate: Date | null;
    dueDate: Date | null;
    status: string;
    shippingTo: string,
    receiverName: string,
    receiverPhone: string,
    items: ExtendedProductItem[];
    termsOfDelivery: string;
    termsAndCondition: string;
    termsOfPayment: string;
    dispatchedThrough: string;
    destination: string;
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
    amortization: number;
    freight: number;
    updatedById: string;
    purchaseValue?: number;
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

interface taxGroup {
    _id: string;
    tax_name: string;
    total_tax_rate: number;
    tax_rates: {
        _id: string;
        tax_name: string;
        tax_rate: number;
    }[];
}

const EditPurchaseOrder: React.FC = () => {
    const navigate = useNavigate();
    const purchaseOrderId = useParams().id || '';
    const { token, user } = useSelector((state: RootState) => state.auth);
    const isAdmin = user?.user_type === 1;
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const [adminUsers, setAdminUsers] = useState<OptionType[]>([]);
    const [suppliers, setSuppliers] = useState<OptionType[]>([]);
    const [supplierSearchInput, setSupplierSearchInput] = useState<string>('');
    const debouncedSupplierSearchTerm = useDebounce(supplierSearchInput, 500);

    const [selectedAdmin, setSelectedAdmin] = useState<OptionType | null>(null);
    const [selectedSupplier, setSelectedSupplier] = useState<OptionType | null>(null);
    const [companyDetails, setCompanyDetails] = useState<SelectedAdmin | null>(null);
    const [supplierDetails, setSupplierDetails] = useState<SelectedSupplier | null>(null);
    const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
    const [purchaseFormData, setPurchaseFormData] = useState<PurchaseFormData>({
        _id: '',
        userId: user?.id || '',
        purchaseOrderId: '',
        billFrom: '',
        billTo: '',
        orderDate: null,
        dueDate: null,
        status: '',
        shippingTo: '',
        receiverName: '',
        receiverPhone: '',
        items: [],
        termsOfDelivery: '',
        termsAndCondition: '',
        termsOfPayment: '',
        dispatchedThrough: '',
        destination: '',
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
        amortization: 0,
        freight: 0,
        updatedById: user?.id || '',
        purchaseValue: 0
    });

    // Edit Modal State
    const [isEditProductModalOpen, setIsEditProductModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<ProductItem | null>(null);

    const [taxes, setTaxes] = useState<taxGroup[]>([]);
    const [currentTaxGroupId, setCurrentTaxGroupId] = useState<string>('');

    // Extra Information State
    const [activeInfoTab, setActiveInfoTab] = useState<
        'termsOfDelivery' |
        'termsAndCondition' |
        'bank' |
        'termsOfPayment' |
        'dispatchedThrough' |
        'destination'
    >('termsOfDelivery');
    const [bankAccounts, setBankAccounts] = useState<OptionType[]>([]);
    const [_manualSignatures, setManualSignatures] = useState<SignatureOptions[]>([]);
    const [isSignatureModalOpen, setSignatureModalOpen] = useState(false);
    const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
    const sigPadRef = useRef<SignatureCanvas>(null);
    const [isFetching, setIsFetching] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [adminSearchInput, setAdminSearchInput] = useState<string>('');
    const [isProductModalOpen, setIsProductModalOpen] = useState(false);
    const [signatureSearchInput, _setSignatureSearchInput] = useState<string>('');
    const debouncedSearchTermSignature = useDebounce(signatureSearchInput, 500);
    const [isCreateSignModalOpen, setIsCreateSignModalOpen] = useState(false);
    const [bankAccountSearchInput, setBankAccountSearchInput] = useState<string>('');
    const debouncedSearchTermBankAccount = useDebounce(bankAccountSearchInput, 500);
    const [isCreateBankAccountModalOpen, setIsCreateBankAccountModalOpen] = useState(false);

    const { format } = useCurrencyFormatter();
    const [currencies, setCurrencies] = useState<Currency[]>([]);
    const [selectedCurrencyOption, setSelectedCurrencyOption] = useState<CurrencyOption | null>(null);
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

    // Get selected currency details
    const selectedCurrency = useMemo(() => {
        return currencies.find(c => c.id === purchaseFormData.currencyId) || currencies.find(c => c.isDefault) || null;
    }, [currencies, purchaseFormData.currencyId]);

    useEffect(() => {
        fetchAdminUsers();
        fetchTaxes();
        fetchCurrencies();
        if (purchaseOrderId) {
            fetchPurchaseOrder();
        }
    }, []);

    const fetchPurchaseOrder = async () => {
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_PURCHASE_ORDER_URL}/${purchaseOrderId}`, {
                headers: { 'Authorization': `Bearer ${token}` },
            });

            const data = response.data.data;

            if (data) {
                if (data.billTo) {
                    let _supplier = { id: data.billTo.id, name: data.billTo.name };
                    handleSupplierChange(_supplier);
                }

                if (data.billFrom) {
                    let _admin = { id: data.billFrom.id, name: data.billFrom.name };
                    handleAdminChange(_admin);
                }

                if (data.bank) {
                    setBankAccounts((prev) => {
                        const exists = prev.find(bank => bank.id === data.bank.id);
                        if (exists) return prev;
                        return [...prev, { id: data.bank.id, name: data.bank.bankName }];
                    });
                }

                const itemsWithTaxBreakdown = data.items?.map((item: any) => {
                    // Extract the tax group ID properly
                    let taxGroupId = '';
                    if (item.tax_group_id) {
                        if (typeof item.tax_group_id === 'object') {
                            taxGroupId = item.tax_group_id._id || item.tax_group_id.id || '';
                        } else if (typeof item.tax_group_id === 'string') {
                            taxGroupId = item.tax_group_id;
                        }
                    }

                    return {
                        ...item,
                        tax_group_id: taxGroupId,
                        taxBreakdown: item.taxBreakdown || []
                    };
                }) || [];

                setPurchaseFormData(prev => ({
                    ...prev,
                    _id: data.id,
                    purchaseOrderId: data.purchaseOrderId || '',
                    userId: user?.id || '',
                    billFrom: data.billFrom?.id || '',
                    billTo: data.billTo?.id || '',
                    orderDate: isAdmin ? (data.purchaseOrderDate ? new Date(data.purchaseOrderDate) : null) : new Date(),
                    dueDate: data.dueDate ? new Date(data.dueDate) : null,
                    status: data.status || '',
                    shippingTo: data.shippingTo || '',
                    receiverName: data.receiverName || '',
                    receiverPhone: data.receiverPhone || '',
                    items: itemsWithTaxBreakdown,
                    termsOfDelivery: data.termsOfDelivery || '',
                    termsAndCondition: data.termsAndCondition || '',
                    termsOfPayment: data.termsOfPayment || '',
                    dispatchedThrough: data.dispatchedThrough || '',
                    destination: data.destination || '',
                    currencyId: data.currency?.id || data.currencyId || '',
                    bank: data.bank?.id || null,
                    sign_type: data.sign_type || 'digitalSignature',
                    signatureId: data.signature?.id || null,
                    signatureName: data.signature?.name || '',
                    esignDataUrl: data.signature?.image || null,
                    amortization: data.amortization || 0,
                    freight: data.freight || 0,
                    updatedById: data.updatedById || data.createdById || user?.id || '',
                    purchaseValue: data.purchaseValue || 0,
                }));

                const userId = data.updatedById && data.updatedById !== '' ? data.updatedById : data.createdById || user?.id || '';

                // Set the selected user for AsyncSelect
                if (userId) {
                    try {
                        const userResponse = await axios.get(`${Constants.FETCH_USER_BY_ID_URL}/${userId}`, {
                            headers: { 'Authorization': `Bearer ${token}` }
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

                // Set current tax group from the first item that has a tax group
                if (itemsWithTaxBreakdown.length > 0) {
                    const firstItemWithTax = itemsWithTaxBreakdown.find((item: any) => item.tax_group_id);
                    if (firstItemWithTax) {
                        setCurrentTaxGroupId(firstItemWithTax.tax_group_id);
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
            }
        } catch (error) {
            console.error('Error fetching purchase order:', error);
        } finally {
            setIsFetching(false);
        }
    };

    // Fetch currencies
    const fetchCurrencies = async () => {
        try {
            const response = await axios.get(Constants.GET_CURRENCIES_URL, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const currenciesData = response.data.data.currencies;
            setCurrencies(currenciesData);

            // If there's already a currencyId in the form data, set the selected option
            if (purchaseFormData.currencyId) {
                const selectedCurrency = currenciesData.find((c: Currency) => c.id === purchaseFormData.currencyId);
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

    const handleCurrencyChange = (currencyId: string, currency?: Currency) => {
        if (!currency) {
            currency = currencies.find(c => c.id === currencyId);
        }

        if (currency) {
            setPurchaseFormData(prev => ({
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
            setPurchaseFormData(prev => ({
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

    const fetchTaxes = async () => {
        if (!token) return;
        try {
            const response = await axios.get(Constants.FETCH_TAX_GROUPS_URL, {
                headers: { 'Authorization': `Bearer ${token}` }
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
                    params: { search: debouncedSearchTermBankAccount },
                    headers: { 'Authorization': `Bearer ${token}` }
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
                    params: { search: debouncedSearchTermSignature },
                    headers: { 'Authorization': `Bearer ${token}` }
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

    // Handle User selection
    const handleUserChange = (selectedOption: UserOption | null) => {
        setSelectedUser(selectedOption);
        setPurchaseFormData(prev => ({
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
            setPurchaseFormData(prev => ({
                ...prev,
                updatedById: user._id || user.id,
            }));
        }
    }, [user]);

    const handleAdminChange = async (user: OptionType) => {
        setSelectedAdmin(user);
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_COMPANY_SETTINGS_URL}/${user.id}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            //set billFrom to prev formData
            setPurchaseFormData(prev => ({ ...prev, billFrom: user.id }));
            setCompanyDetails(response.data.data);
        } catch (error) {
            setCompanyDetails(null);
            setSelectedAdmin(null);
            setPurchaseFormData(prev => ({ ...prev, billFrom: '' }));
        } finally {
            setIsFetching(false);
        }
    };

    const handleSupplierChange = async (user: OptionType) => {
        setSelectedSupplier(user);
        try {
            setIsFetching(true);
            const response = await axios.get(`${Constants.FETCH_SUPPLIER_BY_ID_URL}/${user.id}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            //set billTo to prev formData
            setPurchaseFormData(prev => ({ ...prev, billTo: user.id }));
            setSupplierDetails(response.data.data);
        } catch (error) {
            setSupplierDetails(null);
            setSelectedSupplier(null);
            setPurchaseFormData(prev => ({ ...prev, billTo: '' }));
        } finally {
            setIsFetching(false);
        }
    };

    // Unified tax handler - updates ALL items when ANY tax is changed
    const handleTaxChange = (_itemId: string, taxGroupId: string) => {
        // Update the current tax group
        setCurrentTaxGroupId(taxGroupId);

        // Find the selected tax group
        const selectedTaxGroup = taxes.find(t => t._id === taxGroupId);

        setPurchaseFormData(prev => {
            // Update ALL items with the new tax
            const updatedItems = prev.items.map(item => {
                const subtotal = item.qty * item.rate;
                const discountAmount = item.discount || 0;

                // Calculate tax breakdown
                const taxBreakdown = selectedTaxGroup
                    ? calculateTaxBreakdownForItem(
                        item.rate,
                        item.qty,
                        discountAmount,
                        selectedTaxGroup
                    )
                    : [];

                // Calculate total tax from breakdown
                const totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);

                const newAmount = subtotal - discountAmount;

                return {
                    ...item,
                    tax_group_id: taxGroupId,
                    tax: totalTax,
                    amount: newAmount,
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
        } else if (taxGroupId === '') {
            toast.info('Removed tax from all items');
        }
    };

    // Calculate tax breakdown for an item
    const calculateTaxBreakdownForItem = (
        rate: number,
        qty: number,
        discountAmount: number,
        selectedTaxGroup: taxGroup | undefined
    ): { taxName: string; rate: number; amount: number; }[] => {
        if (!selectedTaxGroup || !selectedTaxGroup.tax_rates || selectedTaxGroup.tax_rates.length === 0) {
            return [];
        }

        const subtotal = rate * qty;
        const taxableAmount = subtotal - discountAmount;

        return selectedTaxGroup.tax_rates.map(taxRate => ({
            taxName: taxRate.tax_name,
            rate: taxRate.tax_rate,
            amount: (taxableAmount * taxRate.tax_rate) / 100
        }));
    };

    // Calculate overall tax breakdown across all items
    const overallTaxBreakdown = useMemo(() => {
        const breakdown: { [key: string]: number } = {};

        purchaseFormData.items.forEach(item => {
            if (item.taxBreakdown) {
                item.taxBreakdown.forEach(tax => {
                    const key = tax.taxName;
                    breakdown[key] = (breakdown[key] || 0) + tax.amount;
                });
            }
        });

        return breakdown;
    }, [purchaseFormData.items]);

    // --- ITEM & FORM HANDLERS ---
    const handleFormChange = (field: keyof PurchaseFormData, value: any) => {
        setPurchaseFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleAmortizationChange = (value: number) => {
        setPurchaseFormData(prev => ({
            ...prev,
            amortization: value
        }));
    };

    const handleFreightChange = (value: number) => {
        setPurchaseFormData(prev => ({
            ...prev,
            freight: value
        }));
    };

    const handleRemoveItem = (itemToRemove: ProductItem) => {
        handleFormChange('items', purchaseFormData.items.filter(item => item.id !== itemToRemove.id));
    };

    const handleEditItem = (itemToEdit: ProductItem) => {
        setEditingItem({ ...itemToEdit });
        setIsEditProductModalOpen(true);
    };

    const handleEditingItemChange = (field: keyof ProductItem, value: string | number) => {
        setEditingItem(prev => {
            if (!prev) return null;

            const fieldsToNumber = ['qty', 'rate', 'discount_value'];

            const newValue = fieldsToNumber.includes(field as string)
                ? Number(value) || 0
                : value;

            const updatedItem = { ...prev, [field]: newValue };

            const { qty, rate, discount_value, discount_type, tax_group_id } = updatedItem;

            const subtotal = qty * rate;

            const discountAmount = discount_type === 'Percentage'
                ? (subtotal * (discount_value || 0)) / 100
                : (discount_value || 0);

            const discountedSubtotal = subtotal - discountAmount;

            const selectedTaxGroup = taxes.find(t => String(t._id) === String(tax_group_id));

            // Calculate tax breakdown
            const taxBreakdown = calculateTaxBreakdownForItem(
                rate,
                qty,
                discountAmount,
                selectedTaxGroup
            );

            const totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);

            const newAmount = discountedSubtotal + totalTax;

            return {
                ...updatedItem,
                discount: discountAmount,
                discount_type: discount_type || 'Fixed',
                tax: totalTax,
                amount: newAmount,
                taxBreakdown // Add tax breakdown
            };
        });
    };

    const handleUpdateItem = () => {
        if (!editingItem) return;
        const updatedItems = purchaseFormData.items.map(item =>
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
    const { subTotal, totalTax, totalDiscount, grandTotal } = useMemo(() => {
        const totals = purchaseFormData.items.reduce((acc, item) => {
            acc.subTotal += item.rate * item.qty;
            acc.totalDiscount += item.discount;
            acc.totalTax += item.tax;
            return acc;
        }, { subTotal: 0, totalTax: 0, totalDiscount: 0 });

        let grand_total = totals.subTotal
            - totals.totalDiscount
            + totals.totalTax
            + (purchaseFormData.amortization || 0)
            + (purchaseFormData.freight || 0);

        // const grandTotalInteger = Math.round(grand_total);

        // Calculate purchase value in base currency (system currency)
        const purchaseValue = selectedCurrency?.amount
            ? Number((grand_total * selectedCurrency.amount).toFixed(4))
            : Number(grand_total.toFixed(4));

        setPurchaseFormData(prev => ({
            ...prev,
            subTotal: totals.subTotal,
            totalTax: totals.totalTax,
            totalDiscount: totals.totalDiscount,
            grandTotal: grand_total,
            purchaseValue: purchaseValue
        }));

        return { ...totals, grandTotal: grand_total };
    }, [purchaseFormData.items, purchaseFormData.amortization, purchaseFormData.freight, selectedCurrency]);

    const totalInWords = useMemo(() => {
        if (grandTotal <= 0) return 'Zero';
        const grandTotalInteger = Math.round(grandTotal);
        return numberToWords(grandTotalInteger);
    }, [grandTotal]);

    // const selectedManualSignatureImage = useMemo(() => {
    //     return manualSignatures.find(sig => sig.id === purchaseFormData.signatureId)?.imageUrl || null;
    // }, [purchaseFormData.signatureId, manualSignatures]);


    const fetchAdminUsers = async () => {
        try {
            const response = await axios.get(`${Constants.FETCH_USERS_URL}/1`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.data.data.length > 0) {
                const formattedUsers = response.data.data.map((user: any) => ({ id: user.id, name: `${user.firstName} ${user.lastName}` }));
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
                const response = await axios.get(Constants.FETCH_SUPPLIER_FOR_BILL_URL, {
                    params: { search: debouncedSupplierSearchTerm, limit: 100, page: 1 },
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.data.data.length > 0) {
                    const formattedSuppliers = response.data.data.map((supplier: any) => ({ 
                        id: supplier.id, 
                        name: supplier.supplier_name 
                    }));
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

    const handleInLineItemChange = (product: ProductItem, rowId: string) => {
        // Use current tax group instead of product's tax_group_id
        const selectedTaxGroup = taxes.find(t => t._id === currentTaxGroupId);

        // Calculate values
        const { qty, rate, discount_value, discount_type } = product;
        const subtotal = qty * rate;

        const discountAmount = discount_type === 'Percentage'
            ? (subtotal * (discount_value || 0)) / 100
            : (discount_value || 0);

        // const discountedSubtotal = subtotal - discountAmount;

        // Calculate tax breakdown using current tax group
        const taxBreakdown = currentTaxGroupId && selectedTaxGroup
            ? calculateTaxBreakdownForItem(
                rate,
                qty,
                discountAmount,
                selectedTaxGroup
            )
            : [];

        // Calculate total tax from breakdown
        const totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);

        const newAmount = subtotal - discountAmount;

        const updatedProduct = {
            ...product,
            discount: discountAmount,
            tax: totalTax,
            amount: newAmount,
            tax_group_id: currentTaxGroupId || '',
            currencyId: selectedCurrency?.id || '',
            currencySymbol: selectedCurrency?.symbol || '',
            taxBreakdown
        };

        setPurchaseFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => item.id === rowId ? updatedProduct : item)
        }));
    };

    const handleNewRow = () => {
        // Calculate tax for new item using current tax group
        let taxBreakdown: { taxName: string; rate: number; amount: number; }[] = [];
        let totalTax = 0;

        if (currentTaxGroupId) {
            const selectedTaxGroup = taxes.find(t => t._id === currentTaxGroupId);
            if (selectedTaxGroup) {
                // For a new empty row with rate 0, tax should be 0
                taxBreakdown = calculateTaxBreakdownForItem(0, 1, 0, selectedTaxGroup);
                totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);
            }
        }

        setPurchaseFormData((prev) => ({
            ...prev,
            items: [...prev.items, {
                id: crypto.randomUUID(),
                name: '',
                code: '',
                hsn_number: '',
                unit: '',
                qty: 1,
                rate: 0,
                discount: 0,
                tax: totalTax,
                amount: 0,
                tax_group_id: currentTaxGroupId || '',
                currencyId: selectedCurrency?.id || '',
                currencySymbol: selectedCurrency?.symbol || '',
                taxBreakdown
            }]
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
        let taxBreakdown: { taxName: string; rate: number; amount: number; }[] = [];
        let totalTax = 0;

        if (currentTaxGroupId) {
            const selectedTaxGroup = taxes.find(t => t._id === currentTaxGroupId);
            if (selectedTaxGroup) {
                taxBreakdown = calculateTaxBreakdownForItem(
                    rate,
                    qty,
                    discountAmount,
                    selectedTaxGroup
                );
                totalTax = taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0);
            }
        }

        // const discountedSubtotal = subtotal - discountAmount;
        const newAmount = subtotal - discountAmount;

        // Find the first empty row
        const emptyRowIndex = purchaseFormData.items.findIndex(item => item.name === "");

        if (emptyRowIndex !== -1) {
            // Update the existing empty row
            setPurchaseFormData((prev) => ({
                ...prev,
                items: prev.items.map((item, index) => {
                    if (index === emptyRowIndex) {
                        return {
                            ...item,
                            id: product.id,
                            name: product.name,
                            code: product.code,
                            hsn_number: product.hsn_number,
                            unit: product.unit?.name ?? '',
                            qty: qty,
                            rate: product.prices?.selling ?? 0,
                            amount: newAmount,
                            discount: discountAmount,
                            tax: totalTax,
                            tax_group_id: currentTaxGroupId || '',
                            discount_type: product.discount?.type,
                            discount_value: product.discount?.value,
                            currencyId: selectedCurrency?.id || '',
                            currencySymbol: selectedCurrency?.symbol || '',
                            taxBreakdown
                        };
                    }
                    return item;
                })
            }));
        } else {
            // Add a new row if no empty row exists
            setPurchaseFormData((prev) => ({
                ...prev,
                items: [...prev.items, {
                    id: product.id,
                    name: product.name,
                    code: product.code,
                    hsn_number: product.hsn_number,
                    unit: product.unit?.name ?? '',
                    qty: qty,
                    rate: product.prices?.selling ?? 0,
                    amount: newAmount,
                    discount: discountAmount,
                    tax: totalTax,
                    tax_group_id: currentTaxGroupId || undefined,
                    discount_type: product.discount?.type,
                    discount_value: product.discount?.value,
                    currencyId: selectedCurrency?.id || '',
                    currencySymbol: selectedCurrency?.symbol || '',
                    taxBreakdown
                }]
            }));
        }

        setIsProductModalOpen(false);
    };

    const validatePurchaseOrderData = () => {
        // Add your validation logic here
        const newErrors: { [key: string]: string } = {};
        //order date required
        if (!purchaseFormData.orderDate) newErrors.orderDate = 'Order date is required.';
        //status required
        if (!purchaseFormData.status.trim()) newErrors.status = 'Status is required.';
        //billFrom required
        if (!purchaseFormData.billFrom.trim()) newErrors.billFrom = 'Bill from is required.';
        //billTo required
        if (!purchaseFormData.billTo.trim()) newErrors.billTo = 'Bill to is required.';
        if (!purchaseFormData.currencyId) newErrors.currencyId = 'Currency is required.';
        //atleast 1 item required
        const hasItemPopulated = purchaseFormData.items.some(item => item.name.trim() !== '');
        if (!hasItemPopulated) newErrors.items = 'At least one item is required.';

        if (purchaseFormData.amortization < 0) {
            newErrors.amortization = 'Amortization cannot be negative.';
        }

        if (purchaseFormData.freight < 0) {
            newErrors.freight = 'Freight cannot be negative.';
        }

        //sign_type if manual then signatureId required
        if (purchaseFormData.sign_type === 'digitalSignature' && !purchaseFormData.signatureId) newErrors.signatureId = 'Manual signature is required.';
        //sign_type if esignature then signatureName required
        if (purchaseFormData.sign_type === 'eSignature' && !purchaseFormData.signatureName.trim()) newErrors.signatureName = 'Esignature name is required.';
        if (purchaseFormData.sign_type === 'eSignature' && !purchaseFormData.esignDataUrl) newErrors.esignDataUrl = 'Esignature is required.';
        setFormErrors(newErrors);
        return newErrors;
    }

    const savePurchaseOrder = async (e: React.FormEvent) => {
        e.preventDefault();

        const errors = validatePurchaseOrderData();

        if (Object.keys(errors).length > 0) {
            const firstErrorField = Object.keys(errors)[0];
            const firstErrorElement = document.querySelector(`[name="${firstErrorField}"]`) as HTMLInputElement | null;
            firstErrorElement?.focus();
            return;
        }

        const formData = new FormData();

        // Prepare items with tax breakdown
        const itemsWithTaxBreakdown = purchaseFormData.items.map(item => ({
            ...item,
            taxBreakdown: item.taxBreakdown || []
        }));

        for (const [key, value] of Object.entries(purchaseFormData)) {
            if (key === 'esignDataUrl' && purchaseFormData.sign_type === 'eSignature') {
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
                itemsWithTaxBreakdown.forEach((item, index) => {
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
                formData.append('taxBreakdown', JSON.stringify(overallTaxBreakdown));

            } else if (key === 'amortization' || key === 'freight') {
                formData.append(key, String(value || 0));

            } else if (typeof value !== 'object' && value !== undefined && value !== null) {
                formData.append(key, String(value));
            }
        }

        try {
            setIsSaving(true);
            await axios.put(`${Constants.UPDATE_PURCHASE_ORDER_URL}/${purchaseFormData._id}`, formData, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data',
                },
            });

            toast.success('Purchase order updated successfully.');
            navigate('/admin/purchase-orders');
        } catch (error: any) {
            if (error.response?.status !== 200 && error.response?.data?.errors) {
                setFormErrors(error.response.data.errors);
            } else {
                toast.error('An unexpected error occurred.');
            }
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

                return new File([u8arr], filename, { type: mime });
            } else if (input.startsWith('http') || input.startsWith('/')) {

                const response = await fetch(input);
                if (!response.ok) return null;

                const blob = await response.blob();
                const mime = blob.type || 'image/png';
                return new File([blob], filename, { type: mime });
            }

            return null;
        } catch {
            return null;
        }
    };

    const handleNewProductClick = () => {
        setIsProductModalOpen(true);
    }

    return (
        <div className="md:p-4 bg-white-50   min-h-screen border border-gray-200  rounded">
            <form onSubmit={savePurchaseOrder}>
                <div className="max-w-7xl mx-auto space-y-4">

                    {/* Header */}
                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950 ">Edit Purchase Order</h1>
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
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div className="w-full">
                                <DateInput
                                    label="Order Date"
                                    value={purchaseFormData.orderDate}
                                    onChange={(newDate) => handleFormChange('orderDate', newDate)}
                                    // minDate={new Date()}
                                    isRequired
                                    readOnly={!isAdmin}
                                />
                                {formErrors?.orderDate && <span className="text-red-500 text-sm">{formErrors.orderDate}</span>}
                            </div>

                            <div className="w-full">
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
                                    {/* <option value="new">New</option> */}
                                    <option value="pending">Pending</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                                {formErrors?.status && <span className="text-red-500 text-sm">{formErrors.status}</span>}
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
                                    <span className="text-red-500 text-sm">{formErrors.currencyId}</span>
                                )}
                            </div>

                            <div className="w-full">
                                <DateInput
                                    label="Delivery Date"
                                    value={purchaseFormData.dueDate}
                                    onChange={(newDate) => handleFormChange('dueDate', newDate)}
                                    // minDate={new Date()}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Billing Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white  p-4 rounded-lg border border-gray-200 ">
                            <h3 className="font-bold text-gray-950 ">Bill To <span className='text-red-500'>*</span></h3>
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
                                {!selectedAdmin && <p className="mt-2 text-xs text-gray-500  p-2 bg-gray-50  rounded-md font-semibold">
                                    Select admin to view company details.
                                </p>}
                                {/* spacer */}
                                <div className='h-4'></div>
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
                                <h3 className="font-bold text-gray-950 ">Bill From <span className='text-red-500'>*</span></h3>
                                <button
                                    type='button'
                                    onClick={() => setIsSupplierModalOpen(true)}
                                    className="flex items-center text-sm text-purple-600  font-semibold cursor-pointer">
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
                                    addNewLabel='New Supplier'
                                />
                                {!selectedSupplier && formErrors?.billTo && <span className="text-red-500 text-sm">{formErrors.billTo}</span>}
                                {!selectedSupplier && <p className="mt-2 text-xs text-gray-500  p-2 bg-gray-50  rounded-md font-semibold">
                                    Select supplier to view vendor details
                                </p>}
                                {/* spacer */}
                                <div className='h-4'></div>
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
                                        value={purchaseFormData.shippingTo}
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
                                        value={purchaseFormData.receiverName}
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
                                        value={purchaseFormData.receiverPhone}
                                        onChange={(e) => handleFormChange('receiverPhone', e.target.value)}
                                        className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Items & Details Section */}
                    <div className="bg-white  rounded-lg border border-gray-200 ">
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
                                    {purchaseFormData.items.map((item) => (
                                        <InvoiceTableRow
                                            page='purchase order'
                                            key={item.id}
                                            item={item}
                                            currencySymbol={selectedCurrency?.symbol || systemSettings?.currency.symbol || '$'}
                                            onInLineItemChange={(updatedItem) => handleInLineItemChange(updatedItem, item.id)}
                                            onEditItem={handleEditItem}
                                            onDeleteItem={handleRemoveItem}
                                            availableItems={purchaseFormData.items}
                                            addNewProduct={handleNewProductClick}
                                            taxes={taxes}
                                            onTaxChange={handleTaxChange}
                                            currentTaxGroupId={currentTaxGroupId}
                                        />
                                    ))}
                                    {purchaseFormData.items.length === 0 && (
                                        <tr className="bg-white  text-gray-950 ">
                                            <td className="p-3 font-medium text-center" colSpan={8}>
                                                No Items Selected
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                            {/* Add New Row */}
                            <div className="p-4 flex">
                                <button type='button' onClick={() => handleNewRow()} className="flex items-center text-sm text-purple-600  font-semibold">
                                    <PlusCircle className="h-4 w-4 mr-1" />
                                    Add New Row
                                </button>
                            </div>
                        </div>
                    </div>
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
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label htmlFor="edit-rate" className="block text-sm font-medium text-gray-700 ">Rate ({selectedCurrency?.symbol || systemSettings?.currency.symbol})</label>
                                <input
                                    type="number"
                                    id="edit-rate"
                                    min="0"
                                    value={editingItem.rate}
                                    onChange={(e) => handleEditingItemChange('rate', e.target.value)}
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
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
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label htmlFor="edit-tax-select" className="block text-sm font-medium text-gray-700 ">Apply Tax Group</label>
                                <select
                                    id="edit-tax-select"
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

                            {editingItem?.taxBreakdown && editingItem.taxBreakdown.length > 0 && (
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
                                <p className="text-lg font-semibold text-gray-950 ">
                                    New Amount: {selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(editingItem.amount)}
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
                            <button type='button' onClick={() => setActiveInfoTab('termsOfDelivery')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'termsOfDelivery' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Add Terms of Delivery</button>
                            <button type='button' onClick={() => setActiveInfoTab('termsAndCondition')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'termsAndCondition' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Add Terms & Conditions</button>
                            <button type='button' onClick={() => setActiveInfoTab('bank')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'bank' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Add Bank Details</button>
                        </div>
                        <div className='flex items-center gap-2 mb-4'>
                            <button type='button' onClick={() => setActiveInfoTab('termsOfPayment')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'termsOfPayment' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Add Terms of Payment</button>
                            <button type='button' onClick={() => setActiveInfoTab('dispatchedThrough')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'dispatchedThrough' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Add Dispatched through</button>
                            <button type='button' onClick={() => setActiveInfoTab('destination')} className={`px-4 py-2 text-sm cursor-pointer font-medium rounded-md ${activeInfoTab === 'destination' ? 'bg-purple-600 text-white' : 'bg-gray-200  text-gray-700 '}`}>Add Destination</button>
                        </div>

                        {activeInfoTab === 'termsOfDelivery' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Additional termsOfDelivery</label>
                                <textarea value={purchaseFormData.termsOfDelivery} onChange={(e) => handleFormChange('termsOfDelivery', e.target.value)} rows={4} placeholder="Enter Terms of Delivery" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'termsAndCondition' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Terms & Conditions</label>
                                <textarea value={purchaseFormData.termsAndCondition} onChange={(e) => handleFormChange('termsAndCondition', e.target.value)} rows={4} placeholder="Enter Terms & Conditions" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'bank' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Account</label>
                                <SmartDropdown
                                    items={bankAccounts}
                                    value={bankAccountSearchInput}
                                    onChange={(value) => { setBankAccountSearchInput(value); handleFormChange('bank', null); }}
                                    onSelect={(item) => handleFormChange('bank', (item as OptionType)?.id || null)}
                                    onAddNew={() => setIsCreateBankAccountModalOpen(true)}
                                    selectedItem={bankAccounts.find(item => item.id === purchaseFormData.bank)}
                                    addNewLabel='New Bank Account'
                                    placeholder='Type to search Bank Account...'
                                />
                            </div>
                        )}
                        {activeInfoTab === 'termsOfPayment' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Terms Of Payment</label>
                                <textarea value={purchaseFormData.termsOfPayment} onChange={(e) => handleFormChange('termsOfPayment', e.target.value)} rows={4} placeholder="Enter Terms of Payment" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'dispatchedThrough' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Dispatched Through</label>
                                <textarea value={purchaseFormData.dispatchedThrough} onChange={(e) => handleFormChange('dispatchedThrough', e.target.value)} rows={4} placeholder="Enter Dispatched Through" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'destination' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Destination</label>
                                <textarea value={purchaseFormData.destination} onChange={(e) => handleFormChange('destination', e.target.value)} rows={4} placeholder="Enter Destination" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                    </div>

                    {/* Right Side: Totals & Signature */}
                    <div className="bg-white  p-4 rounded-lg border border-gray-200  space-y-3">
                        <div className="flex justify-between text-sm text-gray-600 ">
                            <span>Amount</span>
                            <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(subTotal)}</span>
                        </div>

                        {/* Amortization */}
                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>Amortization</span>
                            <div className="flex items-center gap-2">
                                <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}</span>
                                <input
                                    type="number"
                                    name="amortization"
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
                        {formErrors?.amortization && (
                            <p className="text-red-500 text-xs text-right">{formErrors.amortization}</p>
                        )}

                        {/* Freight */}
                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>Freight</span>
                            <div className="flex items-center gap-2">
                                <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}</span>
                                <input
                                    type="number"
                                    name="freight"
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
                        {formErrors?.freight && (
                            <p className="text-red-500 text-xs text-right">{formErrors.freight}</p>
                        )}

                        {/* Tax Breakdown */}
                        {Object.keys(overallTaxBreakdown).length > 0 && (
                            <div className="space-y-1">
                                {Object.entries(overallTaxBreakdown).map(([taxName, amount]) => (
                                    <div key={taxName} className="flex justify-between text-sm text-gray-600">
                                        <span>{taxName}</span>
                                        <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{amount.toFixed(2)}</span>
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
                            <span>Total <small className='text-xs text-gray-500 font-medium'>(Rounded)</small></span>
                            <span>{selectedCurrency?.symbol || systemSettings?.currency.symbol}{format(grandTotal)}</span>
                        </div>

                        <p className="text-sm text-gray-500  capitalize">{selectedCurrency?.code} {totalInWords}</p>

                        <div className='flex justify-between text-sm font-semibold text-gray-500'>
                            <p>Purchase Value: <span className='text-xs'>(For display purpose only)</span></p>
                            <span>
                                {systemSettings?.currency.symbol}
                                {format(purchaseFormData.purchaseValue || 0)}
                            </span>
                        </div>

                        <div className="flex items-center gap-4 pt-4" style={{ display: 'none' }}>
                            <div className="flex items-center"><input id="manual-sig" type="radio" name="signature" checked={purchaseFormData.sign_type === 'digitalSignature'} onChange={() => { handleFormChange('sign_type', 'digitalSignature'), handleFormChange('esignDataUrl', null) }} className="h-4 w-4 text-purple-600 cursor-pointer" /><label htmlFor="manual-sig" className="ml-2 block text-sm text-gray-700  cursor-pointer">Manual Signature</label></div>
                            <div className="flex items-center"><input id="e-sig" type="radio" name="signature" checked={purchaseFormData.sign_type === 'eSignature'} onChange={() => { handleFormChange('sign_type', 'eSignature'), handleFormChange('esignDataUrl', null) }} className="h-4 w-4 text-purple-600 cursor-pointer" /><label htmlFor="e-sig" className="ml-2 block text-sm text-gray-700  cursor-pointer">eSignature</label></div>
                        </div>

                        {/* {purchaseFormData.sign_type === 'digitalSignature' ? (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Select Signature Name <span className="text-red-500">*</span></label>
                                <SmartDropdown
                                    items={manualSignatures}
                                    value={signatureSearchInput}
                                    onChange={(value) => setSignatureSearchInput(value)}
                                    onSelect={(item) => handleFormChange('signatureId', item?.id || '')}
                                    selectedItem={manualSignatures.find(sig => sig.id === purchaseFormData.signatureId) || null}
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
                                <input name='signatureName' type="text" value={purchaseFormData.signatureName} onChange={e => handleFormChange('signatureName', e.target.value)} placeholder="Enter Signature Name" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600" />
                                {formErrors?.signatureName && <p className="text-red-500 text-xs mt-1">{formErrors.signatureName}</p>}
                                <p className="mt-2 text-sm font-medium text-gray-700 ">Draw your eSignature</p>
                                <div className="mt-2 h-20 w-48 bg-gray-100  rounded-md flex items-center justify-center cursor-pointer border-2 border-dashed border-gray-400" onClick={() => setSignatureModalOpen(true)}>
                                    {purchaseFormData.esignDataUrl ? <img src={purchaseFormData.esignDataUrl} alt="Drawn Signature" className="max-h-full max-w-full" /> : <div className="text-center text-gray-500"><Edit3 size={20} className="mx-auto mb-1" /><span className="text-xs">Draw Signature</span></div>}
                                </div>
                                {formErrors?.esignDataUrl && <p className="text-red-500 text-xs mt-1">{formErrors.esignDataUrl}</p>}
                            </div>
                        )} */}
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

                </div>

                <div className="flex justify-end mt-4 gap-3">
                    <button type='button' onClick={() => navigate('/admin/purchase-orders')} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50    cursor-pointer">Cancel</button>
                    <SubmitButton isDisabled={isSaving} isLoading={isSaving} mode='edit' />
                </div>

                <Modal isOpen={isSignatureModalOpen} onClose={() => setSignatureModalOpen(false)} title="Draw Signature">
                    <div className="p-4">
                        <div className="bg-white border border-gray-400">
                            <SignatureCanvas
                                ref={sigPadRef}
                                penColor='black'
                                canvasProps={{ className: 'w-full h-48' }}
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
            {/* Create Supplier Form */}
            <CreateSupplierForm
                isOpen={isSupplierModalOpen}
                onClose={() => setIsSupplierModalOpen(false)}
                onSuccess={(newSupplier: any) => {
                    let formattedNewSupplier = {
                        id: newSupplier.id,
                        name: newSupplier.supplier_name
                    }
                    setSuppliers([formattedNewSupplier, ...suppliers]);
                    setIsSupplierModalOpen(false);
                }}
            />
            {/* Create Product Form */}
            <CreateProductForm
                isOpen={isProductModalOpen}
                onClose={() => setIsProductModalOpen(false)}
                onSuccess={(newProduct: Product) => handleNewProductCreated(newProduct)}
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

export default EditPurchaseOrder;