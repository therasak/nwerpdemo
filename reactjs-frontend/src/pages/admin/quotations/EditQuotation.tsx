import React, {useEffect, useState, useMemo, useRef} from 'react';
import {PlusCircle, Edit3} from 'lucide-react';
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
import {useParams} from 'react-router-dom';
import CustomerCard from '@components/admin/CustomerCard';
import AdminCard from '@components/admin/AdminCard';
import FullPageLoader from '@components/admin/FullPageLoader';
import SubmitButton from '@components/admin/SubmitButton';
import type {SignatureOptions} from '@models/signature';
import type {Product, ProductItem} from '@models/product';
import type {OptionType, SelectedAdmin} from '@models/common';
import type {Customer} from '@models/customer';
import CreateProductForm from '@components/admin/CreateProductForm';
import CreateCustomerForm from '@components/admin/CreateCustomerForm';
import CreateSignatureModal from '../invoices/CreateSignatureModal';
import CreateBankAccountModal from '../invoices/CreateBankAccountModal';
import type {BankAccountCreatedResponse} from '@models/bank-account';
import SmartDropdown from '@components/admin/SmartDropdown';
import InvoiceTableRow from '@components/admin/InvoiceTableRow';
import type {QuotationPreference} from '@models/modulesettings/quotation';

interface QuotationFormData {
    id?: string;
    userId: string;
    salesPerson: string | null;
    billFrom: string;
    billTo: string;
    quotationDate: Date | null;
    expiryDate: Date | null;
    status: string;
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


// Bom and WOkflow related interfaces

interface SupplierDetails {
    id: string;
    name: string;
    companyName: string;
    email: string;
    phone: string;
    profileImage: string | null;
}

interface MaterialDetails {
    id: string;
    name: string;
    code: string;
    unit: string;
    item_type: string;
    prices: any;
    images: any[];
}

interface RawMaterial {
    material_id: string | MaterialDetails;
    quantity: number;
    supplier?: string; // Supplier ID
    supplier_details?: SupplierDetails; // Full supplier object from backend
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

interface Workflow {
    _id: string;
    final_good: string | {
        _id: string;
        name: string;
        code: string;
        unit: string;
        id: string;
    };
    product_code: string;
    process_steps: ProcessStep[];
    createdAt?: string;
    updatedAt?: string;
}


const EditQuotation: React.FC = () => {
    const navigate = useNavigate();
    const {id} = useParams<{id: string}>();
    const {token, user} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const [adminUsers, setAdminUsers] = useState<OptionType[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [customerSearchInput, setCustomerSearchInput] = useState<string>('');
    const debouncedSearchTermCustomer = useDebounce(customerSearchInput, 500);

    const [selectedAdmin, setSelectedAdmin] = useState<OptionType | null>(null);
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [companyDetails, setCompanyDetails] = useState<SelectedAdmin | null>(null);
    const [customerDetails, setCustomerDetails] = useState<Customer | null>(null);
    const [quotationFormData, setQuotationFormData] = useState<QuotationFormData>({
        userId: user?.id || '',
        salesPerson: null,
        billFrom: '',
        billTo: '',
        quotationDate: null,
        expiryDate: null,
        status: '',
        items: [],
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

    // Edit Modal State
    const [isEditProductModalOpen, setIsEditProductModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<ProductItem | null>(null);
    const [taxes, setTaxes] = useState<taxGroup[]>([]);


    // BOM and Workflow State
    const [bomData, setBomData] = useState<BOM[]>([]);
    const [workflowData, setWorkflowData] = useState<Workflow[]>([]);

    // Extra Information State
    const [activeInfoTab, setActiveInfoTab] = useState<'notes' | 'termsAndCondition' | 'bank'>('notes');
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
    const [moduleSettings, setModuleSettings] = useState<QuotationPreference | null>(null);
    const [salesPersons, setSalesPersons] = useState<OptionType[]>([]);
    const [salesPersonSearchInput, setSalesPersonSearchInput] = useState<string>('');
    const debouncedSearchTermSalesPerson = useDebounce(salesPersonSearchInput, 500);
    const [fetchingSalesPersons, setFetchingSalesPersons] = useState(false);

    useEffect(() => {
        const fetchDropdowns = async () => {
            setIsFetching(true);
            await fetchModuleSettings();
            await fetchAdminUsers();
            await fetchTaxes();
            setIsFetching(false);
        }
        fetchDropdowns();
    }, []);

    const fetchModuleSettings = async () => {
        try {
            const response = await axios.get(Constants.GET_GENERAL_SETTINGS_URL, {
                params: {groupSlug: 'quotation'},
                headers: {'Authorization': `Bearer ${token}`}
            });
            let settings: QuotationPreference = {
                quoteCustomerNotes: '',
                quoteTermsConditions: '',
                quoteSalesPersonRole: ''
            };

            let data = response.data.data;
            if (data) {
                data.forEach((setting: any) => {
                    const key = setting.key as keyof QuotationPreference;
                    settings[key] = setting.value;
                });
                setQuotationFormData(prevState => ({
                    ...prevState,
                    termsAndCondition: settings.quoteTermsConditions,
                    notes: settings.quoteCustomerNotes
                }));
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

    const handleSalesPersonSelect = (option: OptionType) => {
        const salesPersonId = option ? option.id : '';
        setQuotationFormData(prevState => ({
            ...prevState,
            salesPerson: salesPersonId
        }));
    }

    useEffect(() => {
        const fetchQuotation = async () => {
            if (id) {
                await fetchQuotationDetails();
            }
        }
        if (id) fetchQuotation();
    }, [id]);

    const fetchQuotationDetails = async () => {
        try {
            const response = await axios.get(`${Constants.FETCH_QUOTATION_DETAILS_URL}/${id}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            if (response.data.data) {
                let data = response.data.data;
                // console.log('Fetched Quotation Data:', data);

                // Extract BOM and Workflow data from items
                const extractedBomData: BOM[] = [];
                const extractedWorkflowData: Workflow[] = [];

                const formattedItems = data.items.map((item: any) => {
                    // Extract BOM details if available
                    if (item.bom_details) {
                        const bom: BOM = {
                            _id: item.bom_details._id,
                            bom_id: item.bom_details.bom_id,
                            final_good: item.bom_details.final_good || item.productId || item.id,
                            raw_materials: (item.bom_details.raw_materials || []).map((rm: any): RawMaterial => ({
                                material_id: rm.material_id,
                                quantity: rm.quantity,
                                supplier: rm.supplier,
                                supplier_details: rm.supplier_details,
                                _id: rm._id
                            })),
                            createdAt: item.bom_details.createdAt,
                            updatedAt: item.bom_details.updatedAt
                        };
                        extractedBomData.push(bom);
                    }

                    // Extract Workflow details if available
                    console.log('Item Workflow Details:', item.work_flow_details);
                    if (item.work_flow_details) {
                        const workflow: Workflow = {
                            _id: item.work_flow_details._id,
                            final_good: item.work_flow_details.final_good || item.productId || item.id,
                            product_code: item.work_flow_details.product_code,
                            process_steps: (item.work_flow_details.processSteps || []).map((step: any): ProcessStep => ({
                                _id: step._id,
                                step: step.step,
                                description: step.description,
                                assigned_to: step.assigned_to,
                                status: step.status,
                                due_date: step.due_date,
                                completed_date: step.completed_date
                            })),
                            createdAt: item.work_flow_details.createdAt,
                            updatedAt: item.work_flow_details.updatedAt
                        };
                        extractedWorkflowData.push(workflow);
                    }

                    // Use productId as the main identifier for the product
                    return {
                        id: item.productId || item.id, // Use productId if available, otherwise use item.id
                        name: item.name,
                        unit: item.unit,
                        qty: item.qty,
                        rate: item.rate,
                        discount: item.discount,
                        tax: item.tax,
                        amount: item.amount,
                        tax_group_id: item.tax_group_id,
                        discount_type: item.discount_type,
                        discount_value: item.discount_value,
                        bom: item.bom || null,
                        work_flow_chart: item.work_flow_chart || null
                    };
                });

                setBomData(extractedBomData);
                setWorkflowData(extractedWorkflowData);

                // SET THE FORM DATA HERE
                setQuotationFormData(prev => ({
                    ...prev,
                    id: data.id,
                    userId: user?.id || '',
                    salesPerson: data.salesPerson || null,
                    billFrom: data.billFrom?.id || '',
                    billTo: data.billTo?.id || '',
                    quotationDate: data.quotationDate ? new Date(data.quotationDate) : null,
                    expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
                    status: data.status || '',
                    items: formattedItems,
                    notes: data.notes || '',
                    termsAndCondition: data.termsAndCondition || '',
                    bank: data.bank?.id || null,
                    sign_type: data.sign_type || 'digitalSignature',
                    signatureId: data.signature?.id || null,
                    signatureName: data.signature?.name || '',
                    esignDataUrl: data.signature?.image || null,
                    subTotal: data.taxableAmount || 0,
                    totalTax: data.vat || 0,
                    totalDiscount: data.totalDiscount || 0,
                    grandTotal: data.totalAmount || 0
                }));

                // Set customer and admin details
                if (data.billFrom) {
                    let _admin = {id: data.billFrom.id, name: data.billFrom.name};
                    handleAdminChange(_admin);
                }
                if (data.billTo) {
                    let _customer = {
                        id: data.billTo.id,
                        name: data.billTo.name,
                        email: data.billTo.email,
                        phone: data.billTo.phone,
                        image: data.billTo.image
                    };
                    handleCustomerChange(_customer as any);
                }
            }
        } catch (error) {
            console.error('Error fetching quotation details:', error);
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
            //set billFrom to pre formData
            setQuotationFormData(prev => ({...prev, billFrom: user.id}));
            setCompanyDetails(response.data.data);
        } catch (error) {
            setCompanyDetails(null);
            setQuotationFormData(prev => ({...prev, billFrom: ''}));
            setSelectedAdmin(null);
        } finally {
            setIsFetching(false);
        }
    };

    const handleCustomerChange = async (user: Customer) => {
        if (user) {
            setSelectedCustomer(user);
            setQuotationFormData(prev => ({...prev, billTo: user.id}));
            setCustomerDetails(user);
        } else {
            setSelectedCustomer(null);
            setQuotationFormData(prev => ({...prev, billTo: ''}));
        }
    };

    // --- ITEM & FORM HANDLERS ---
    const handleFormChange = (field: keyof QuotationFormData, value: any) => {
        setQuotationFormData(prev => ({...prev, [field]: value}));
    };

    const handleRemoveItem = (itemToRemove: ProductItem) => {
        const productIdToRemove = itemToRemove.id;

        // 1. Remove item from quotation items
        const updatedItems = quotationFormData.items.filter(item => item.id !== productIdToRemove);
        setQuotationFormData(prev => ({...prev, items: updatedItems}));

        // 2. Remove associated BOM data
        setBomData(prev => {
            const updatedBomData = prev.filter(bom => {
                const bomProductId = extractFinalGoodId(bom.final_good);
                return bomProductId !== productIdToRemove;
            });

            // Log removal for debugging
            if (prev.length !== updatedBomData.length) {
                // console.log(`Removed ${prev.length - updatedBomData.length} BOM entries`);
            }

            return updatedBomData;
        });

        // 3. Remove associated Workflow data
        setWorkflowData(prev => {
            const updatedWorkflowData = prev.filter(workflow => {
                const workflowProductId = extractFinalGoodId(workflow.final_good);
                return workflowProductId !== productIdToRemove;
            });

            // Log removal for debugging
            if (prev.length !== updatedWorkflowData.length) {
                console.log(`Removed ${prev.length - updatedWorkflowData.length} Workflow entries`);
            }

            return updatedWorkflowData;
        });

        // 4. Optional: Show success message
        // toast.success(`"${itemToRemove.name}" removed successfully`);
    };

    const handleEditItem = (itemToEdit: ProductItem) => {
        setEditingItem({...itemToEdit});
        setIsEditProductModalOpen(true);
    };

    // Helper function to extract ID from final_good (handles both string and object)
    const extractFinalGoodId = (finalGood: string | {_id?: string; id?: string; name?: string}): string => {
        if (!finalGood) return '';
        if (typeof finalGood === 'string') return finalGood;
        if (typeof finalGood === 'object') {
            return finalGood.id || finalGood._id || '';
        }
        return '';
    };

    const handleEditingItemChange = (field: keyof ProductItem, value: string | number) => {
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
            const taxRate = selectedTaxGroup?.total_tax_rate || 0;
            const taxPerUnit = (rate * taxRate) / 100;

            const totalTax = taxPerUnit * qty;

            const newAmount = discountedSubtotal + totalTax;

            return {
                ...updatedItem,
                discount: discountAmount,
                tax: totalTax,
                amount: newAmount
            };
        });
    };



    const handleUpdateItem = () => {
        if (!editingItem) return;
        const updatedItems = quotationFormData.items.map(item =>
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
        const totals = quotationFormData.items.reduce((acc, item) => {
            acc.subTotal += item.rate * item.qty;
            acc.totalDiscount += Number(item.discount) || 0; // Ensure it's a number
            acc.totalTax += Number(item.tax) || 0;
            return acc;
        }, {subTotal: 0, totalTax: 0, totalDiscount: 0});

        let grand_total = totals.subTotal - totals.totalDiscount + totals.totalTax;
        const grandTotalInteger = Math.round(grand_total);

        setQuotationFormData(prev => ({
            ...prev,
            subTotal: totals.subTotal,
            totalTax: totals.totalTax,
            totalDiscount: totals.totalDiscount, // This should be a number
            grandTotal: grandTotalInteger
        }));

        return {...totals, grandTotal: grandTotalInteger};
    }, [quotationFormData.items]);

    const totalInWords = useMemo(() => {
        if (grandTotal <= 0) return 'Zero';
        const grandTotalInteger = Math.round(grandTotal);
        return numberToWords(grandTotalInteger);
    }, [grandTotal]);

    const selectedManualSignatureImage = useMemo(() => {
        return manualSignatures.find(sig => sig.id === quotationFormData.signatureId)?.imageUrl || null;
    }, [quotationFormData.signatureId, manualSignatures]);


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

    const handleInLineItemChange = (product: ProductItem, rowId: string) => {
        //do calculations
        const {qty, rate, discount_value, discount_type, tax_group_id} = product;
        const subtotal = qty * rate;

        const discountAmount = discount_type === 'Percentage'
            ? (subtotal * (discount_value || 0)) / 100
            : (discount_value || 0);

        const discountedSubtotal = subtotal - discountAmount;

        const selectedTaxGroup = taxes.find(t => String(t._id) === String(tax_group_id));
        const taxRate = selectedTaxGroup?.total_tax_rate || 0;
        const taxPerUnit = (rate * taxRate) / 100;

        const totalTax = taxPerUnit * qty;

        const newAmount = discountedSubtotal + totalTax;
        const updatedProduct = {...product, discount: discountAmount, tax: totalTax, amount: newAmount};
        setQuotationFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => item.id === rowId ? updatedProduct : item)
        }));
    }

    const handleNewProductCreated = (product: Product) => {
        const discount_type = product.discount?.type;
        const discount_value = product.discount?.value;
        const subtotal = product.prices?.selling ?? 0;
        const rate = product.prices?.selling ?? 0;
        const discountAmount = discount_type === 'Percentage'
            ? (subtotal * (discount_value || 0)) / 100
            : (discount_value || 0);
        const taxRate = product.tax?.total_rate ?? 0;
        const taxPerUnit = (rate * taxRate) / 100;

        const totalTax = taxPerUnit * 1;
        const discountedSubtotal = subtotal - discountAmount;
        const newAmount = discountedSubtotal + totalTax;

        let updated = false;
        setQuotationFormData((prev) => ({
            ...prev,
            items: prev.items.map(item => {
                if (!updated && item.name === "") {
                    updated = true;
                    return {
                        ...item,
                        id: product.id,
                        name: product.name,
                        unit: product.unit?.name ?? '',
                        qty: 1,
                        rate: product.prices?.selling ?? 0,
                        amount: newAmount,
                        discount: discountAmount,
                        tax: totalTax,
                        tax_group_id: product.tax?.group_id,
                        discount_type: product.discount?.type,
                        discount_value: product.discount?.value,
                    }
                }
                return item;
            })
        }));
        setIsProductModalOpen(false);
    }
    const handleNewRow = () => {
        setQuotationFormData((prev) => ({
            ...prev,
            items: [...prev.items, {
                id: crypto.randomUUID(),
                name: '',
                unit: '',
                qty: 1,
                rate: 0,
                discount: 0,
                tax: 0,
                amount: 0
            }]
        }));
    }
    const validateQuotationData = () => {
        // Add your validation logic here
        const newErrors: {[key: string]: string} = {};
        //order date required
        if (!quotationFormData.quotationDate) newErrors.quotationDate = 'Quotation date is required.';
        //billFrom required
        if (!quotationFormData.billFrom.trim()) newErrors.billFrom = 'Bill from is required.';
        //billTo required
        if (!quotationFormData.billTo.trim()) newErrors.billTo = 'Bill to is required.';
        //atleast 1 item required
        const hasItemPopulated = quotationFormData.items.some(item => item.name.trim() !== '');
        if (!hasItemPopulated) newErrors.items = 'At least one item is required.';
        //sign_type if manual then signatureId required
        if (quotationFormData.sign_type === 'digitalSignature' && !quotationFormData.signatureId) newErrors.signatureId = 'Manual signature is required.';
        //sign_type if esignature then signatureName required
        if (quotationFormData.sign_type === 'eSignature' && !quotationFormData.signatureName.trim()) newErrors.signatureName = 'Esignature name is required.';
        if (quotationFormData.sign_type === 'eSignature' && !quotationFormData.esignDataUrl) newErrors.esignDataUrl = 'Esignature is required.';
        setFormErrors(newErrors);
        return newErrors;
    }


    const saveQuotation = async (e: React.FormEvent) => {
        e.preventDefault();

        const errors = validateQuotationData();
        if (Object.keys(errors).length > 0) {
            const firstErrorField = Object.keys(errors)[0];
            const firstErrorElement = document.querySelector(`[name="${firstErrorField}"]`) as HTMLInputElement | null;
            firstErrorElement?.focus();
            return;
        }

        const formData = new FormData();

        // Debug: Log the data before sending
        // console.log('Quotation Form Data:', quotationFormData);
        // console.log('BOM Data:', bomData);
        // console.log('Workflow Data:', workflowData);
        // console.log('Calculated Totals:', {subTotal, totalTax, totalDiscount, grandTotal});

        // Add BOM and Workflow IDs to items
        const itemsWithBomWorkflow = quotationFormData.items.map((item, _index) => {
            // Find BOM and Workflow for this product
            const bomForItem = bomData.find(bom => {
                const finalGoodId = typeof bom.final_good === 'string'
                    ? bom.final_good
                    : bom.final_good?._id || bom.final_good?.id;
                return finalGoodId === item.id;
            });

            const workflowForItem = workflowData.find(workflow => {
                const wFinalGoodId = typeof workflow.final_good === 'string'
                    ? workflow.final_good
                    : workflow.final_good?._id || workflow.final_good?.id;
                return wFinalGoodId === item.id;
            });

            return {
                ...item,
                bom: bomForItem?._id || item.bom || '',
                work_flow_chart: workflowForItem?._id || item.work_flow_chart || '',
            };
        });

        // Add basic form data
        for (const [key, value] of Object.entries(quotationFormData)) {
            // Skip items as we'll handle them separately
            if (key === 'items') continue;

            // Skip total calculation fields as we'll send them with proper names
            if (['subTotal', 'totalTax', 'totalDiscount', 'grandTotal'].includes(key)) continue;

            if (key === 'esignDataUrl' && quotationFormData.sign_type === 'eSignature') {
                const file = await dataURLtoFile(value, 'signature.png');
                if (file) formData.append('signatureImage', file);
            } else if (value instanceof Date) {
                const year = value.getFullYear();
                const month = String(value.getMonth() + 1).padStart(2, "0");
                const day = String(value.getDate()).padStart(2, "0");
                formData.append(key, `${year}-${month}-${day}`);
            } else if (typeof value !== 'object' && value !== undefined && value !== null) {
                formData.append(key, String(value));
            }
        }

        // Add items with BOM and Workflow
        itemsWithBomWorkflow.forEach((item, index) => {
            Object.entries(item).forEach(([itemKey, itemValue]) => {
                if (itemValue !== undefined && itemValue !== null) {
                    // Skip empty BOM/Workflow IDs
                    if (itemKey === 'bom' || itemKey === 'work_flow_chart') {
                        if (itemValue !== '') {
                            formData.append(`items[${index}][${itemKey}]`, String(itemValue));
                        }
                    } else {
                        formData.append(`items[${index}][${itemKey}]`, String(itemValue));
                    }
                }
            });
        });

        // Add total calculations with proper field names
        // Backend expects: taxableAmount, totalDiscount, TotalAmount, vat
        formData.append('taxableAmount', String(subTotal || 0));
        formData.append('totalDiscount', String(totalDiscount || 0)); // Make sure it's a number, not array
        formData.append('TotalAmount', String(grandTotal || 0));
        formData.append('vat', String(totalTax || 0));

        // Also add alternative field names for compatibility
        formData.append('subTotal', String(subTotal || 0));
        formData.append('grandTotal', String(grandTotal || 0));

        // Log FormData for debugging
        // console.log('FormData entries:');
        // for (let [key, value] of formData.entries()) {
        //     console.log(`${key}:`, value);
        // }

        try {
            // for (let [key, value] of formData.entries()) {
            //     console.log(`${key}:`, value);
            // }
            setIsSaving(true);
            await axios.put(`${Constants.UPDATE_QUOTATION_URL}/${id}`, formData, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data',
                },
            });

            // console.log('Update successful:', response.data);
            toast.success('Quotation updated successfully.');
            navigate('/admin/quotations');
        } catch (error: any) {
            console.error('Update error:', error);
            console.error('Error response:', error.response?.data);

            if (error.response?.data?.errors) {
                setFormErrors(error.response.data.errors);
                toast.error(error.response.data.message || 'Validation error');
            } else {
                toast.error(error.response?.data?.message || 'An unexpected error occurred.');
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
        // Handle BOM
        if (bom) {
            setBomData(prev => {
                const existingIndex = prev.findIndex(b => {
                    const bFinalGoodId = typeof b.final_good === 'string'
                        ? b.final_good
                        : b.final_good?._id || b.final_good?.id;
                    return bFinalGoodId === productId;
                });

                if (existingIndex !== -1) {
                    const newData = [...prev];
                    newData[existingIndex] = bom;
                    return newData;
                } else {
                    return [...prev, bom];
                }
            });
        }

        // Handle Workflow
        if (workflow) {
            setWorkflowData(prev => {
                const existingIndex = prev.findIndex(w => {
                    const wFinalGoodId = typeof w.final_good === 'string'
                        ? w.final_good
                        : w.final_good?._id || w.final_good?.id;
                    return wFinalGoodId === productId;
                });

                if (existingIndex !== -1) {
                    const newData = [...prev];
                    newData[existingIndex] = workflow;
                    return newData;
                } else {
                    return [...prev, workflow];
                }
            });
        }
    };
    return (
        <div className="md:p-4 bg-white-50 min-h-screen border border-gray-200  rounded">
            <form onSubmit={saveQuotation}>
                <div className="max-w-7xl mx-auto space-y-4">

                    {/* Header */}
                    <div className="flex justify-between items-center mb-2">
                        <h1 className="text-2xl font-bold text-gray-950 ">Edit Quotation</h1>
                        <img src={systemSettings?.company.siteLogo} alt="" className='w-32' />
                    </div>
                    {/* Top Section: PO Details & Logo */}
                    <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full">
                            <div className="w-full">
                                <DateInput
                                    label="Quotation Date"
                                    value={quotationFormData.quotationDate || null}
                                    onChange={(newDate) => handleFormChange('quotationDate', newDate)}
                                    isRequired
                                />
                                {formErrors?.quotationDate && <span className="text-red-500 text-sm">{formErrors.quotationDate}</span>}
                            </div>
                            <div className="w-full">
                                <DateInput
                                    label="Expiry Date"
                                    value={quotationFormData.expiryDate || null}
                                    onChange={(newDate) => handleFormChange('expiryDate', newDate)}
                                />
                                {formErrors?.quotationDate && <span className="text-red-500 text-sm">{formErrors.quotationDate}</span>}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Sales Person</label>
                                <SmartDropdown
                                    items={salesPersons}
                                    value={salesPersonSearchInput}
                                    onChange={(keyword) => setSalesPersonSearchInput(keyword)}
                                    onSelect={(staff) => handleSalesPersonSelect(staff as OptionType)}
                                    placeholder='Search and select'
                                    selectedItem={salesPersons.find(staff => staff.id === quotationFormData.salesPerson) || null}
                                    loading={fetchingSalesPersons}
                                />
                            </div>
                        </div>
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
                                {!selectedAdmin && <p className="mt-2 text-xs text-gray-500  p-2 bg-gray-50  rounded-md font-semibold">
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
                                {!selectedCustomer && <p className="mt-2 text-xs text-gray-500  p-2 bg-gray-50  rounded-md font-semibold">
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
                                        <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Name</th>
                                        <th className="p-3 text-left text-sm font-semibold">Items</th>
                                        <th className="p-3 text-left text-sm font-semibold">HSN Code</th>
                                        <th className="p-3 text-left text-sm font-semibold">Unit</th>
                                        <th className="p-3 text-left text-sm font-semibold">Quantity</th>
                                        <th className="p-3 text-left text-sm font-semibold">Rate</th>
                                        <th className="p-3 text-left text-sm font-semibold">Discount</th>
                                        <th className="p-3 text-left text-sm font-semibold">Tax</th>
                                        <th className="p-3 text-left text-sm font-semibold">Amount</th>
                                        <th className="p-3 text-left text-sm font-semibold rounded-tr-md">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {quotationFormData.items.map((item) => (
                                        <InvoiceTableRow
                                            page='quatation'
                                            key={item.id}
                                            item={item}
                                            currencySymbol={systemSettings?.currency.symbol ?? '$'}
                                            onInLineItemChange={(updatedItem) => handleInLineItemChange(updatedItem, item.id)}
                                            onEditItem={handleEditItem}
                                            onDeleteItem={handleRemoveItem}
                                            availableItems={quotationFormData.items}
                                            addNewProduct={handleNewProductClick}
                                            onBomWorkflowFetched={handleBomWorkflowFetched}
                                        />
                                    ))}
                                    {quotationFormData.items.length === 0 && (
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




                    <table className="w-full border-separate border-spacing-0 pl-4 pr-4 overflow-x-auto">
                        <thead className="bg-black text-white">
                            <tr>
                                <th className="p-3 text-left text-sm font-semibold rounded-tl-md">
                                    BOM
                                </th>
                                <th className="p-3 text-left text-sm font-semibold rounded-tr-md">
                                    Workflow
                                </th>
                            </tr>
                        </thead>

                        <tbody>
                            {bomData.length === 0 ? (
                                <tr>
                                    <td colSpan={2} className="p-3 text-center text-gray-500">
                                        No BOM data available
                                    </td>
                                </tr>
                            ) : (
                                bomData.map((bom, bomIndex) => {
                                    // Get the actual final_good ID - handle both object and string
                                    let finalGoodId: string;
                                    if (typeof bom.final_good === 'string') {
                                        finalGoodId = bom.final_good;
                                    } else if (bom.final_good && typeof bom.final_good === 'object') {
                                        finalGoodId = bom.final_good.id || bom.final_good._id;
                                    } else {
                                        finalGoodId = '';
                                    }

                                    // Find matching workflow
                                    const workflow = workflowData.find(w => {
                                        let wFinalGoodId: string;
                                        if (typeof w.final_good === 'string') {
                                            wFinalGoodId = w.final_good;
                                        } else if (w.final_good && typeof w.final_good === 'object') {
                                            wFinalGoodId = w.final_good.id || w.final_good._id;
                                        } else {
                                            wFinalGoodId = '';
                                        }
                                        return wFinalGoodId === finalGoodId;
                                    });

                                    // Get product name - try to match by productId
                                    const productItem = quotationFormData.items.find(item => item.id === finalGoodId);
                                    const productName = productItem?.name ||
                                        (typeof bom.final_good === 'object' ? bom.final_good?.name : `Product ${bomIndex + 1}`);

                                    const bomRows = bom.raw_materials?.length || 0;
                                    const workflowRows = workflow?.process_steps?.length || 0;
                                    const maxRows = Math.max(bomRows, workflowRows);

                                    return (
                                        <React.Fragment key={bom._id || finalGoodId || bomIndex}>
                                            {/* PRODUCT HEADER */}
                                            <tr className="bg-gray-100 font-semibold">
                                                <td colSpan={2} className="p-3">
                                                    {productName}
                                                </td>
                                            </tr>

                                            {maxRows === 0 ? (
                                                <tr>
                                                    <td colSpan={2} className="p-3 text-center text-gray-500">
                                                        No data available for this product
                                                    </td>
                                                </tr>
                                            ) : (
                                                Array.from({length: maxRows}).map((_, rowIndex) => (
                                                    <tr key={rowIndex} className="bg-white text-gray-950 border-b border-gray-200">
                                                        {/* BOM Column */}
                                                        <td className="p-3 text-sm align-top border-r border-gray-200">
                                                            {rowIndex < bomRows ? (
                                                                (() => {
                                                                    const bomItem = bom.raw_materials[rowIndex];
                                                                    const materialId = bomItem.material_id;
                                                                    let materialName = 'N/A';
                                                                    let materialCode = '';

                                                                    // Handle material_id which could be string or object
                                                                    if (materialId) {
                                                                        if (typeof materialId === 'object' && materialId !== null) {
                                                                            materialName = materialId.name || 'Unnamed Material';
                                                                            materialCode = materialId.code || '';
                                                                        } else {
                                                                            materialName = String(materialId);
                                                                        }
                                                                    }

                                                                    return (
                                                                        <div>
                                                                            <div className="font-medium">{materialName}</div>
                                                                            {materialCode && (
                                                                                <div className="text-xs text-gray-600">
                                                                                    Code: {materialCode}
                                                                                </div>
                                                                            )}
                                                                            <div className="text-xs text-gray-600">
                                                                                Quantity: {bomItem.quantity}
                                                                            </div>
                                                                            {/* Check if supplier_details exists before accessing */}
                                                                            {bomItem.supplier_details && (
                                                                                <div className="text-xs text-gray-500 mt-1">
                                                                                    <div>Supplier: {bomItem.supplier_details.name}</div>
                                                                                    {bomItem.supplier_details.companyName && (
                                                                                        <div>Company: {bomItem.supplier_details.companyName}</div>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })()
                                                            ) : (
                                                                <div className="text-center text-gray-400">—</div>
                                                            )}
                                                        </td>

                                                        {/* Workflow Column */}
                                                        <td className="p-3 text-sm align-top">
                                                            {rowIndex < workflowRows ? (
                                                                <div>
                                                                    <span className="font-medium">
                                                                        {workflow?.process_steps[rowIndex]?.step || 'No Workflow Step'}
                                                                    </span>
                                                                    {workflow?.process_steps[rowIndex]?.description && (
                                                                        <div className="text-xs text-gray-600 mt-1">
                                                                            {workflow.process_steps[rowIndex].description}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <div className="text-center text-gray-400">No Workflow Step</div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </React.Fragment>
                                    );
                                })
                            )}
                        </tbody>
                    </table>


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
                                <label htmlFor="edit-rate" className="block text-sm font-medium text-gray-700 ">Rate ({systemSettings?.currency.symbol})</label>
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
                                    <option value="Percentage">Percentage</option>
                                    <option value="Fixed">Fixed</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="edit-discount" className="block text-sm font-medium text-gray-700 ">Discount Amount ({systemSettings?.currency.symbol})</label>
                                <input
                                    type="number"
                                    id="edit-discount"
                                    min="0"
                                    value={editingItem.discount_value}
                                    onChange={(e) => handleEditingItemChange('discount_value', e.target.value)}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label htmlFor="edit-tax-select" className="block text-sm font-medium text-gray-700 ">Apply Tax Group</label>
                                <select
                                    id="edit-tax-select"
                                    data-tax-group={editingItem.tax_group_id}
                                    className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    value={editingItem.tax_group_id || ''}
                                    onChange={(e) => {
                                        const selectedTaxGroup = taxes.find(t => t._id === e.target.value);
                                        if (selectedTaxGroup) {
                                            const newTaxAmount = (editingItem.rate * selectedTaxGroup.total_tax_rate) / 100;
                                            handleEditingItemChange('tax', newTaxAmount);
                                            handleEditingItemChange('tax_group_id', String(selectedTaxGroup._id));
                                        } else {
                                            handleEditingItemChange('tax', 0);
                                            handleEditingItemChange('tax_group_id', '');
                                        }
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
                                    New Amount: {systemSettings?.currency.symbol}{editingItem.amount.toFixed(2)}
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
                                <textarea value={quotationFormData.notes} onChange={(e) => handleFormChange('notes', e.target.value)} rows={4} placeholder="Enter Notes" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
                            </div>
                        )}
                        {activeInfoTab === 'termsAndCondition' && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Terms & Conditions</label>
                                <textarea value={quotationFormData.termsAndCondition} onChange={(e) => handleFormChange('termsAndCondition', e.target.value)} rows={4} placeholder="Enter Terms & Conditions" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"></textarea>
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
                                    selectedItem={bankAccounts.find(item => item.id === quotationFormData.bank)}
                                    addNewLabel='New Bank Account'
                                    placeholder='Type to search Bank Account...'
                                />
                            </div>
                        )}
                    </div>

                    {/* Right Side: Totals & Signature */}
                    <div className="bg-white  p-4 rounded-lg border border-gray-200  space-y-3">
                        <div className="flex justify-between text-sm text-gray-600 "><span>Amount</span><span>{systemSettings?.currency.symbol}{subTotal.toFixed(2)}</span></div>
                        <div className="flex justify-between text-sm text-gray-600 "><span>Tax</span><span>{systemSettings?.currency.symbol}{totalTax.toFixed(2)}</span></div>
                        <div className="flex justify-between text-sm text-gray-600 "><span>Discount</span><span>- {systemSettings?.currency.symbol}{totalDiscount.toFixed(2)}</span></div>
                        <hr className="border-gray-200 " />
                        <div className="flex justify-between font-bold text-gray-950 "><span>Total <small className='text-xs text-gray-500 font-medium'>(Rounded)</small></span><span>{systemSettings?.currency.symbol}{grandTotal.toFixed(2)}</span></div>
                        <p className="text-sm text-gray-500  capitalize">{totalInWords}</p>

                        <div className="flex items-center gap-4 pt-4">
                            <div className="flex items-center"><input id="manual-sig" type="radio" name="signature" checked={quotationFormData.sign_type === 'digitalSignature'} onChange={() => handleFormChange('sign_type', 'digitalSignature')} className="h-4 w-4 text-purple-600 cursor-pointer" /><label htmlFor="manual-sig" className="ml-2 block text-sm text-gray-700  cursor-pointer">Manual Signature</label></div>
                            <div className="flex items-center"><input id="e-sig" type="radio" name="signature" checked={quotationFormData.sign_type === 'eSignature'} onChange={() => handleFormChange('sign_type', 'eSignature')} className="h-4 w-4 text-purple-600 cursor-pointer" /><label htmlFor="e-sig" className="ml-2 block text-sm text-gray-700  cursor-pointer">eSignature</label></div>
                        </div>

                        {quotationFormData.sign_type === 'digitalSignature' ? (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 ">Select Signature Name <span className="text-red-500">*</span></label>
                                <SmartDropdown
                                    items={manualSignatures}
                                    value={signatureSearchInput}
                                    onChange={(value) => setSignatureSearchInput(value)}
                                    onSelect={(item) => handleFormChange('signatureId', item?.id || '')}
                                    selectedItem={manualSignatures.find(sig => sig.id === quotationFormData.signatureId) || null}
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
                                <input name='signatureName' type="text" value={quotationFormData.signatureName} onChange={e => handleFormChange('signatureName', e.target.value)} placeholder="Enter Signature Name" className="border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600" />
                                {formErrors?.signatureName && <p className="text-red-500 text-xs mt-1">{formErrors.signatureName}</p>}
                                <p className="mt-2 text-sm font-medium text-gray-700 ">Draw your eSignature</p>
                                <div className="mt-2 h-20 w-48 bg-gray-100  rounded-md flex items-center justify-center cursor-pointer border-2 border-dashed border-gray-400" onClick={() => setSignatureModalOpen(true)}>
                                    {quotationFormData.esignDataUrl ? <img src={quotationFormData.esignDataUrl} alt="Drawn Signature" className="max-h-full max-w-full" /> : <div className="text-center text-gray-500"><Edit3 size={20} className="mx-auto mb-1" /><span className="text-xs">Draw Signature</span></div>}
                                </div>
                                {formErrors?.esignDataUrl && <p className="text-red-500 text-xs mt-1">{formErrors.esignDataUrl}</p>}
                            </div>
                        )}
                    </div>
                </div>
                <div className="flex justify-end mt-4 gap-3">
                    <button type='button' onClick={() => navigate('/admin/quotations')} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50    cursor-pointer">Cancel</button>
                    <SubmitButton isDisabled={isSaving} isLoading={isSaving} mode='edit' />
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

export default EditQuotation;