import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import {useEffect, useMemo, useState, type FC} from "react";
import axios, {AxiosError} from "axios";
import Constants from "@constants/api";
import {toast} from "react-toastify";
import Modal from "@components/admin/Modal";
import DateInput from "@components/admin/DateInput";
import SubmitButton from "@components/admin/SubmitButton";
import type {OptionType} from "@models/common";
import {useDebounce} from "@hooks/useDebounce";
// import type {PendingPurchase} from "@models/purchase";
import SmartDropdown from "@components/admin/SmartDropdown";

// A saved payment, as the payment history returns it
export interface EditPaymentData {
    _id: string;
    paymentId: string;
    referenceNumber?: string;
    paymentDate: string;
    sourceType: 'BANK' | 'PETTY_CASH' | 'VOUCHER';
    bankId?: string | null;
    paymentMode?: {_id: string} | null;
    paidAmount: number;
    purchaseValue: number;
    notes?: string;
}

interface PaymentFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    // Set to edit this payment instead of adding a new one
    editPayment?: EditPaymentData;
    initialGRN?: {
        id: string;
        grnNumber: string;
        purchaseId?: string;
        totalAmount: number;
        paidAmount: number;
        dueAmount: number;
        balanceAmount: number;
        vendor?: {
            id: string;
            supplier_name?: string;
            name?: string;
        };
        billTo?: {
            id: string;
            supplier_name?: string;
        };
        currency?: {
            id: string;
            name: string;
            symbol: string;
            amount?: number;
        };
        payment?: {
            amount: number;
            paidAmount: number;
            dueAmount: number;
            paymentDate: string | null;
        };
    };
}

interface PaymentFormData {
    id?: string;
    grnId: string;
    supplierId: string;
    referenceNumber: string;
    paymentDate: Date | null;
    sourceType: 'BANK' | 'PETTY_CASH' | 'VOUCHER' | null;
    bankId: string | null;
    amount: number;
    paidAmount: number;
    dueAmount: number;
    purchaseValue: number;
    paymentMode: string | null;
    notes: string;
    attachment: File | null;
}

const initialFormData: PaymentFormData = {
    grnId: '',
    supplierId: '',
    referenceNumber: '',
    paymentDate: new Date(),
    sourceType: null,
    bankId: null,
    amount: 0,
    paidAmount: 0,
    dueAmount: 0,
    purchaseValue: 0,
    paymentMode: null,
    notes: '',
    attachment: null
};

const PaymentFormModal: FC<PaymentFormModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    editPayment,
    initialGRN
}) => {
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    const [formData, setFormData] = useState<PaymentFormData>(initialFormData);
    const [errors, setErrors] = useState<{[key: string]: string}>({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [grnSearchKeyword, setGrnSearchKeyword] = useState('');
    const debouncedGrnSearch = useDebounce(grnSearchKeyword, 700);

    const [grns, setGrns] = useState<any[]>([]);
    const [grnOptions, setGrnOptions] = useState<OptionType[]>([]);
    const [selectedGRN, setSelectedGRN] = useState<OptionType | null>(null);

    const [sourceSearchKeyword, setSourceSearchKeyword] = useState('');
    const [bankSearchKeyword, setBankSearchKeyword] = useState('');
    const debouncedSearchTermBankAccount = useDebounce(bankSearchKeyword, 500);

    const [bankAccountOptions, setBankAccountOptions] = useState<OptionType[]>([]);
    const [paymentModeOptions, setPaymentModeOptions] = useState<OptionType[]>([]);
    const [paymentModeSearchKeyword, setPaymentModeSearchKeyword] = useState('');
    const [isInitializing, _setIsInitializing] = useState(false);

    const [grnCurrency, setGrnCurrency] = useState<{
        id: string;
        name: string;
        symbol: string;
        amount?: number;
    } | null>(null);

    // Voucher states
    const [useVoucher, setUseVoucher] = useState<boolean>(false);
    const [voucherAmount, setVoucherAmount] = useState<number>(0);
    const [availableVoucher, setAvailableVoucher] = useState<number>(0);
    const [voucherApplied, setVoucherApplied] = useState<boolean>(false);
    const [voucherPaymentAmount, setVoucherPaymentAmount] = useState<number>(0);

    const paymentSourceSoptions: OptionType[] = [
        {id: 'PETTY_CASH', name: 'Petty Cash'},
        {id: 'BANK', name: 'Bank Transfer'},
    ];

    const round4 = (num: any) => Math.round(num * 10000) / 10000;

    // Get the purchase's currency
    // const selectedGRNData = grns.find(
    //     grn => grn.id === formData.grnId
    // );

    // const grnCurrency = selectedGRNData?.currency;

    // --- DYNAMIC CALCULATION FOR PURCHASE VALUE ---
    const purchaseValue = useMemo(() => {
        const paidAmount = Number(formData.paidAmount) || 0;

        // Calculate purchase value in base currency
        if (grnCurrency?.amount && grnCurrency.amount !== 1) {
            return Number((paidAmount * grnCurrency.amount).toFixed(4));
        }

        // Otherwise, amount is already in system currency
        return Number(paidAmount.toFixed(4));
    }, [formData.paidAmount, grnCurrency]);

    // Update purchaseValue in form data whenever it changes
    useEffect(() => {
        if (purchaseValue > 0 || purchaseValue === 0) {
            setFormData(prev => ({
                ...prev,
                purchaseValue: purchaseValue
            }));
        }
    }, [purchaseValue]);


    // Initialize form with initialPurchase data
    useEffect(() => {
        if (isOpen && initialGRN && editPayment) {
            const dueAmount = Number(initialGRN.dueAmount ?? 0);
            // This payment's own amount is payable again on top of what is still due
            const pendingAmount = round4(dueAmount + editPayment.paidAmount);
            const currency = initialGRN.currency;

            // Keep the exchange rate the payment was made at (the server does the same).
            // Voucher payments have no purchase value to take a rate from.
            setGrnCurrency(currency && editPayment.purchaseValue && editPayment.paidAmount
                ? {...currency, amount: editPayment.purchaseValue / editPayment.paidAmount}
                : currency ?? null);

            setFormData({
                id: editPayment._id,
                grnId: initialGRN.id,
                supplierId: initialGRN.billTo?.id || initialGRN.vendor?.id || '',
                referenceNumber: editPayment.referenceNumber || '',
                paymentDate: new Date(editPayment.paymentDate),
                sourceType: editPayment.sourceType,
                bankId: editPayment.bankId || null,
                amount: pendingAmount,
                paidAmount: editPayment.paidAmount,
                dueAmount: round4(pendingAmount - editPayment.paidAmount),
                purchaseValue: editPayment.purchaseValue,
                paymentMode: editPayment.paymentMode?._id || null,
                notes: editPayment.notes || '',
                attachment: null
            });

            setSelectedGRN({id: initialGRN.id, name: initialGRN.grnNumber});
            setGrnSearchKeyword(initialGRN.grnNumber);
            setErrors({});
        } else if (isOpen && initialGRN) {
            const dueAmount = Number(
                initialGRN.payment?.dueAmount ?? initialGRN.dueAmount ?? initialGRN.balanceAmount ?? 0
            );
            const currency = initialGRN.currency;
            setGrnCurrency(currency ?? null);

            const initialPurchaseValue = currency?.amount && currency.amount !== 1
                ? Number((dueAmount * currency.amount).toFixed(4))
                : Number(dueAmount.toFixed(4));

            setFormData({
                grnId: initialGRN.id,
                supplierId: initialGRN.billTo?.id || initialGRN.vendor?.id || '',
                referenceNumber: '',
                paymentDate: new Date(),
                sourceType: null,
                bankId: null,
                amount: dueAmount,
                paidAmount: dueAmount,
                dueAmount: 0,
                purchaseValue: initialPurchaseValue,
                paymentMode: null,
                notes: '',
                attachment: null
            });

            setSelectedGRN({id: initialGRN.id, name: initialGRN.grnNumber});
            setGrnSearchKeyword(initialGRN.grnNumber);
        } else if (isOpen && !initialGRN) {
            setFormData(initialFormData);
            setSelectedGRN(null);
            setGrnSearchKeyword('');
            setErrors({});
            setGrnCurrency(null);
        }

        if (isOpen) {
            // Reset voucher UI state whenever the modal (re)opens
            setUseVoucher(false);
            setVoucherAmount(0);
            setAvailableVoucher(0);
            setVoucherApplied(false);
            setVoucherPaymentAmount(0);
        }
    }, [isOpen, initialGRN, editPayment]);   // <-- no more grns, no more token needed here

    // Fetch the supplier's voucher balance whenever the selected supplier changes
    useEffect(() => {
        const fetchVoucherBalance = async (supplierId: string) => {
            try {
                const response = await axios.get(
                    `${Constants.GET_SUPPLIER_VOUCHER_URL}/${supplierId}`,
                    {headers: {Authorization: `Bearer ${token}`}}
                );
                setAvailableVoucher(response.data.data?.voucherBalance || 0);
            } catch (error) {
                console.error('Error fetching supplier voucher balance:', error);
                setAvailableVoucher(0);
            }
        };

        if (isOpen && formData.supplierId) {
            fetchVoucherBalance(formData.supplierId);
        } else {
            setAvailableVoucher(0);
        }
    }, [isOpen, formData.supplierId, token]);

    useEffect(() => {
        if (isOpen) {
            fetchPaymentModes();
        }
    }, [isOpen]);

    const fetchPaymentModes = async () => {
        try {
            const response = await axios.get(Constants.GET_ALL_PAYMENT_MODES_URL, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            setPaymentModeOptions(response.data.data);
        } catch (error) {
            console.error('Error fetching payment modes:', error);
        }
    }

    useEffect(() => {
        const fetchBankAccounts = async () => {
            try {
                const response = await axios.get(Constants.FETCH_BANK_ACCOUNTS_WITH_SEARCH_URL, {
                    params: {search: debouncedSearchTermBankAccount},
                    headers: {'Authorization': `Bearer ${token}`}
                });
                if (response.data.data.length > 0) {
                    const formattedBankAccounts = response.data.data.map((item: any) => {
                        let accountNumber = item.accountNumber ?? "";
                        let name = item.accountHoldername ?? "";
                        let bankName = item.bankName ?? "";
                        let formattedBankName = `[${accountNumber}] ${name} - ${bankName}`;
                        return {
                            id: item.id,
                            name: formattedBankName
                        }
                    });
                    setBankAccountOptions(formattedBankAccounts);
                } else {
                    setBankAccountOptions([]);
                }
            } catch (error) {
                console.error("Error fetching bank accounts:", error);
            }
        }
        fetchBankAccounts();
    }, [debouncedSearchTermBankAccount, token]);

    useEffect(() => {
        const fetchPendingGRNs = async () => {
            try {
                const response = await axios.get(
                    Constants.GET_ALL_PENDING_GRNS_URL,
                    {
                        params: {
                            search: debouncedGrnSearch
                        },
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                const data = response.data.data?.grns || [];

                const formattedOptions = data.map((grn: any) => ({
                    id: grn.id,
                    name: grn.grnNumber
                }));

                setGrnOptions(formattedOptions);
                setGrns(data);

            } catch (error) {
                console.error('Error fetching pending GRNs:', error);
                toast.error('Failed to fetch pending GRNs.');
            }
        };

        fetchPendingGRNs();
    }, [debouncedGrnSearch, token]);

    const handleGRNSelect = (option: OptionType) => {
        if (!option) {
            setSelectedGRN(null);
            setGrnCurrency(null);
            setFormData(prev => ({
                ...prev,
                grnId: '',
                supplierId: '',
                amount: 0,
                paidAmount: 0,
                dueAmount: 0,
                purchaseValue: 0
            }));

            return;
        }

        const selectedGRNData = grns.find(
            grn => grn.id === option.id
        );

        if (!selectedGRNData) return;

        const balanceAmount = Number(
            selectedGRNData.balanceAmount || 0
        );

        const currency = selectedGRNData.currency;

        const purchaseValue =
            currency?.amount && currency.amount !== 1
                ? Number(
                    (balanceAmount * currency.amount).toFixed(4)
                )
                : Number(balanceAmount.toFixed(4));

        setSelectedGRN(option);
        setGrnCurrency(selectedGRNData.currency ?? null);
        setFormData(prev => ({
            ...prev,
            grnId: option.id,
            supplierId: selectedGRNData.billTo?.id || selectedGRNData.vendor?.id || '',
            amount: balanceAmount,
            paidAmount: balanceAmount,
            dueAmount: 0,
            purchaseValue
        }));
    };


    const handlePaymentSourceSelect = (item: OptionType) => {
        if (item) {
            handleFormChange('sourceType', item.id);
        } else {
            handleFormChange('sourceType', null);
        }
    }

    const handleBankAccountSelect = (item: OptionType) => {
        if (item) {
            handleFormChange('bankId', item.id);
        } else {
            handleFormChange('bankId', null);
        }
    }

    const handlePaymentModeSelect = (item: OptionType) => {
        if (item) {
            handleFormChange('paymentMode', item.id);
        } else {
            handleFormChange('paymentMode', null);
        }
    }

    const handleFormChange = (field: keyof PaymentFormData, value: any) => {
        let newFormData = {...formData, [field]: value};

        if (field === 'grnId') {
            const selectedGRNData = grns.find(
                grn => grn.id === value
            );

            if (selectedGRNData) {
                let dueAmount = Number(selectedGRNData.payment?.dueAmount ?? selectedGRNData.balanceAmount ?? 0);

                newFormData.amount = dueAmount;

                newFormData.supplierId =
                    selectedGRNData.billTo?.id || selectedGRNData.vendor?.id || '';

                newFormData.paidAmount = dueAmount;

                newFormData.dueAmount = 0;
                setGrnCurrency(selectedGRNData.currency ?? null);
                const currency = selectedGRNData.currency;

                if (currency?.amount && currency.amount !== 1) {
                    newFormData.purchaseValue = Number(
                        (dueAmount * currency.amount).toFixed(4)
                    );
                } else {
                    newFormData.purchaseValue =
                        Number(dueAmount.toFixed(4));
                }
            }
        }
        if (field === 'paidAmount') {

            const paidAmount = Number(value) || 0;

            if (paidAmount > newFormData.amount) {
                setErrors(prev => ({
                    ...prev,
                    paidAmount:
                        'Paid amount cannot exceed due amount.'
                }));
            } else if (paidAmount < 1) {
                setErrors(prev => ({
                    ...prev,
                    paidAmount:
                        'Paid amount must be greater than 0.'
                }));
            } else {
                const newErrors = {...errors};
                delete newErrors.paidAmount;
                setErrors(newErrors);
            }

            newFormData.dueAmount = round4(
                newFormData.amount - paidAmount
            );

            const selectedGRNData = grns.find(
                grn => grn.id === newFormData.grnId
            );

            const currency = selectedGRNData?.currency;

            if (currency?.amount && currency.amount !== 1) {
                newFormData.purchaseValue = Number(
                    (paidAmount * currency.amount).toFixed(4)
                );
            } else {
                newFormData.purchaseValue =
                    Number(paidAmount.toFixed(4));
            }
        }

        setFormData(newFormData);
    };

    // Whether the "Use Voucher Balance" section should be offered at all (not when editing a payment)
    const canUseVoucher = !editPayment && formData.supplierId && availableVoucher > 0 && formData.amount > 0;

    // Editing a voucher payment: it stays one, only the amount drawn from the voucher changes
    const isVoucherEdit = editPayment?.sourceType === 'VOUCHER';
    const maxVoucherEditAmount = isVoucherEdit
        ? Math.min(formData.amount, round4(availableVoucher + (editPayment?.paidAmount ?? 0)))
        : 0;

    // Stage (fully or partially) the supplier's voucher balance against this payment.
    // Nothing is charged here — the voucher is only sent to the server when the
    // form is submitted, so the due amounts below reflect the pending voucher usage.
    const handleVoucherPayment = () => {
        if (!formData.grnId || !formData.supplierId) {
            toast.error('Select a GRN first');
            return;
        }

        if (voucherAmount <= 0) {
            toast.error('Please enter a valid voucher amount');
            return;
        }

        const maxVoucherAmount = Math.min(formData.amount, availableVoucher);
        if (voucherAmount > maxVoucherAmount) {
            toast.error(`Voucher amount cannot exceed ${maxVoucherAmount.toFixed(2)}`);
            return;
        }

        const newDue = round4(formData.amount - voucherAmount);

        setVoucherApplied(true);
        setVoucherPaymentAmount(prev => round4(prev + voucherAmount));
        setAvailableVoucher(prev => round4(prev - voucherAmount));
        setUseVoucher(false);
        setVoucherAmount(0);

        setFormData(prev => ({
            ...prev,
            amount: newDue,
            paidAmount: newDue,
            dueAmount: 0
        }));

        if (newDue > 0) {
            toast.info(`Voucher of ${voucherAmount.toFixed(2)} added. Remaining balance: ${newDue.toFixed(2)}. Click Create to confirm the payment.`);
        } else {
            toast.info(`Voucher of ${voucherAmount.toFixed(2)} covers this GRN in full. Click Create to confirm the payment.`);
        }
    };

    const validateForm = (): boolean => {
        const newErrors: {[key: string]: string} = {};
        if (!formData.grnId) newErrors.grnId = 'GRN is required.';
        if (!formData.paymentDate) newErrors.paymentDate = 'Payment date is required.';
        if (formData.paidAmount <= 0) newErrors.paidAmount = 'Paid amount must be greater than 0.';
        if (formData.paidAmount > formData.amount) newErrors.paidAmount = 'Paid amount cannot exceed due amount.';
        else if (isVoucherEdit && formData.paidAmount > maxVoucherEditAmount) newErrors.paidAmount = `The voucher balance only covers up to ${maxVoucherEditAmount.toFixed(2)}.`;
        if (formData.sourceType === null) newErrors.sourceType = 'Payment source is required.';
        if (formData.sourceType === 'BANK' && formData.bankId === null) newErrors.bankId = 'Bank account is required.';
        if (formData.sourceType === 'BANK' && formData.paymentMode === null) newErrors.paymentMode = 'Payment mode is required.';
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // A staged voucher can cover the GRN in full — then there is nothing left
        // to pay from a bank account or petty cash, so those fields aren't required.
        const needsAdditionalPayment = formData.amount > 0;

        if (!needsAdditionalPayment && voucherPaymentAmount <= 0) {
            toast.error('There is nothing left to pay on this GRN.');
            return;
        }

        if (needsAdditionalPayment) {
            if (!validateForm()) return;
        } else {
            const newErrors: {[key: string]: string} = {};
            if (!formData.grnId) newErrors.grnId = 'GRN is required.';
            if (!formData.paymentDate) newErrors.paymentDate = 'Payment date is required.';
            setErrors(newErrors);
            if (Object.keys(newErrors).length > 0) return;
        }

        try {
            setIsSubmitting(true);

            if (voucherPaymentAmount > 0) {
                const voucherResponse = await axios.post(
                    Constants.USE_SUPPLIER_VOUCHER_PAYMENT_URL,
                    {
                        grnId: formData.grnId,
                        supplierId: formData.supplierId,
                        amount: voucherPaymentAmount
                    },
                    {headers: {Authorization: `Bearer ${token}`}}
                );

                if (!voucherResponse.data.success) {
                    throw new Error(voucherResponse.data.message || 'Failed to apply voucher');
                }

                // The voucher is charged now, so clear it — if the payment below fails,
                // a retry must not deduct the voucher balance a second time.
                setVoucherPaymentAmount(0);

                const newDue = round4(voucherResponse.data.data.grnRemainingBalance);
                setFormData(prev => ({...prev, amount: newDue, paidAmount: newDue, dueAmount: 0}));

                if (newDue <= 0) {
                    toast.success('Payment created successfully');
                    onConfirm();
                    return;
                }
            }

            if (needsAdditionalPayment) {
                const apiData = new FormData();

                apiData.append('grnId', formData.grnId);
                apiData.append('supplierId', formData.supplierId);
                apiData.append('dueAmount', String(formData.dueAmount));
                apiData.append('referenceNumber', formData.referenceNumber);
                if (formData.paymentDate instanceof Date) {
                    const year = formData.paymentDate.getFullYear();
                    const month = String(formData.paymentDate.getMonth() + 1).padStart(2, "0");
                    const day = String(formData.paymentDate.getDate()).padStart(2, "0");

                    apiData.append("paymentDate", `${year}-${month}-${day}`);
                }

                apiData.append('amount', String(formData.amount));
                apiData.append('paidAmount', String(formData.paidAmount));
                apiData.append('purchaseValue', String(formData.purchaseValue));

                apiData.append('sourceType', formData.sourceType || '');
                if (formData.sourceType === 'BANK') {
                    if (formData.paymentMode) {
                        apiData.append('paymentMode', formData.paymentMode);
                    }
                    if (formData.bankId) {
                        apiData.append('bankId', formData.bankId);
                    }
                }
                apiData.append('notes', formData.notes);
                if (formData.attachment) {
                    apiData.append('attachment', formData.attachment);
                }

                const config = {
                    headers: {'Authorization': `Bearer ${token}`, 'Content-Type': 'multipart/form-data'}
                };
                if (editPayment) {
                    await axios.put(`${Constants.UPDATE_SUPPLIER_PAYMENT_URL}/${editPayment._id}`, apiData, config);
                } else {
                    await axios.post(Constants.CREATE_SUPPLIER_PAYMENT_URL, apiData, config);
                }
            }

            toast.success(editPayment ? 'Payment updated successfully' : 'Payment created successfully');
            onConfirm();
        } catch (error: any | AxiosError) {
            const errorResponse = error as AxiosError<{errors: {[key: string]: string}; message: string}>;
            if (errorResponse.response?.data?.errors) {
                setErrors(errorResponse.response.data.errors);
            } else {
                toast.error(errorResponse.response?.data?.message || error?.message || (editPayment ? 'Failed to update payment' : 'Failed to create payment'));
            }
        } finally {
            setIsSubmitting(false);
        }
    };


    console.log("INITAL",initialGRN)

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={editPayment ? `Edit Payment #${editPayment.paymentId}` : 'Add New Payment'} size="3xl">
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Purchase ID */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 ">Purchase ID <span className="text-red-500">*</span></label>
                        <SmartDropdown
                            items={grnOptions}
                            value={grnSearchKeyword}
                            onChange={setGrnSearchKeyword}
                            onSelect={(item) =>
                                handleGRNSelect(item as OptionType)
                            }
                            placeholder="Search or select GRN number"
                            selectedItem={selectedGRN}
                            disabled={!!initialGRN || isInitializing}
                        />
                        {isInitializing && (
                            <span className="text-xs text-gray-500">Loading Grn details...</span>
                        )}
                        {errors.grnId && <span className="text-red-500 text-xs">{errors.purchaseId}</span>}
                    </div>

                    {/* Payment Date */}
                    <div>
                        <DateInput
                            label="Payment Date"
                            value={formData.paymentDate}
                            onChange={(newDate) => handleFormChange('paymentDate', newDate)}
                            isRequired
                        />
                        {errors.paymentDate && <span className="text-red-500 text-xs">{errors.paymentDate}</span>}
                    </div>

                    {/* Reference Number */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 ">Reference Number</label>
                        <input
                            type="text"
                            value={formData.referenceNumber}
                            onChange={(e) => handleFormChange('referenceNumber', e.target.value)}
                            className="mt-1 border border-gray-300 rounded-md px-3 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                    </div>

                    {/* Pending Amount */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 ">Pending Amount</label>
                        <input
                            type="text"
                            value={`${grnCurrency?.symbol || ''}${formData.amount}`}
                            readOnly
                            className="mt-1 border border-gray-300 rounded-md px-3 py-2 w-full read-only:bg-gray-100 text-gray-950"
                        />
                        {errors.amount && <span className="text-red-500 text-xs">{errors.amount}</span>}
                    </div>

                    {/* Paid Amount */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 ">
                            Paid Amount <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="number"
                            value={formData.paidAmount}
                            onChange={(e) => handleFormChange('paidAmount', e.target.value)}
                            className="mt-1 border border-gray-300 rounded-md px-3 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                        {errors.paidAmount && <span className="text-red-500 text-xs">{errors.paidAmount}</span>}
                    </div>

                    {/* New Due Amount */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 ">New Due Amount</label>
                        <input
                            type="number"
                            value={formData.dueAmount}
                            readOnly
                            className="mt-1 border border-gray-300 rounded-md px-3 py-2 w-full read-only:bg-gray-100 text-gray-950"
                        />
                    </div>

                    {/* Voucher Section */}
                    {(canUseVoucher || voucherApplied) && (
                        <div className="md:col-span-3 border-t pt-4">
                            {canUseVoucher && (
                                <div className="flex items-center justify-between mb-3">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            id="useSupplierVoucher"
                                            checked={useVoucher}
                                            onChange={(e) => {
                                                setUseVoucher(e.target.checked);
                                                if (e.target.checked) {
                                                    setVoucherAmount(Math.min(formData.amount, availableVoucher));
                                                } else {
                                                    setVoucherAmount(0);
                                                }
                                            }}
                                            className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                                        />
                                        <label htmlFor="useSupplierVoucher" className="text-sm font-medium text-gray-700">
                                            Use Voucher Balance
                                        </label>
                                    </div>
                                    <div className="text-sm text-gray-600">
                                        Available: <span className="font-semibold text-purple-600">{grnCurrency?.symbol || ''}{availableVoucher.toFixed(2)}</span>
                                    </div>
                                </div>
                            )}

                            {useVoucher && canUseVoucher && (
                                <div className="bg-blue-50 rounded-md p-3 border border-blue-200">
                                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                        <div className="w-full sm:w-auto">
                                            <div className="text-sm text-gray-600 mb-1">Voucher Amount to Use</div>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0.01"
                                                max={Math.min(formData.amount, availableVoucher)}
                                                value={voucherAmount}
                                                onChange={(e) => setVoucherAmount(parseFloat(e.target.value) || 0)}
                                                className="w-full sm:w-48 border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleVoucherPayment}
                                            disabled={voucherAmount <= 0}
                                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                                        >
                                            Apply Voucher
                                        </button>
                                    </div>
                                    <div className="text-xs text-gray-500 mt-2">
                                        Max: {grnCurrency?.symbol || ''}{Math.min(formData.amount, availableVoucher).toFixed(2)}
                                    </div>
                                </div>
                            )}

                            {voucherApplied && (
                                <div className="bg-green-50 rounded-md p-3 border border-green-200 mt-2">
                                    <div className="flex justify-between items-center flex-wrap gap-2">
                                        <span className="text-sm text-green-700 font-medium">
                                            Voucher of {grnCurrency?.symbol || ''}{voucherPaymentAmount.toFixed(2)} will be used when you click Create
                                        </span>
                                        <span className="text-xs text-green-600">
                                            {formData.amount > 0
                                                ? `Remaining due: ${grnCurrency?.symbol || ''}${formData.amount.toFixed(2)}`
                                                : 'Covers this GRN in full'}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {isVoucherEdit && (
                        <div className="md:col-span-3 bg-blue-50 rounded-md p-3 border border-blue-200 text-sm text-gray-700">
                            Paid from the supplier's voucher balance. You can pay up to{' '}
                            <span className="font-semibold text-purple-600">{grnCurrency?.symbol || ''}{maxVoucherEditAmount.toFixed(2)}</span>{' '}
                            from it. The voucher balance is adjusted by the difference when you save.
                        </div>
                    )}

                    {formData.amount > 0 && !isVoucherEdit && (
                        <>
                            {/* Payment Source */}
                            <div>
                                <label htmlFor="sourceType" className="block text-sm font-medium text-gray-700">Payment Source <em className="text-red-500">*</em></label>
                                <SmartDropdown
                                    items={paymentSourceSoptions}
                                    value={sourceSearchKeyword}
                                    placeholder="Search or Select Payment Source"
                                    onChange={(keyword) => setSourceSearchKeyword(keyword)}
                                    onSelect={(item) => handlePaymentSourceSelect(item as OptionType)}
                                    selectedItem={paymentSourceSoptions.find(source => source.id === formData.sourceType) || null}
                                    serverside={false}
                                />
                                {errors.sourceType && <p className="text-red-500 text-sm">{errors.sourceType}</p>}
                            </div>

                            {/* Bank account */}
                            <div className={`${formData.sourceType === 'BANK' ? '' : 'hidden'}`}>
                                <label htmlFor="bankId" className="block text-sm font-medium text-gray-700">Debit From <em className="text-red-500">*</em></label>
                                <SmartDropdown
                                    items={bankAccountOptions}
                                    value={bankSearchKeyword}
                                    placeholder="Search or Select Bank Account"
                                    onChange={(keyword) => setBankSearchKeyword(keyword)}
                                    onSelect={(item) => handleBankAccountSelect(item as OptionType)}
                                    selectedItem={bankAccountOptions.find(bank => bank.id === formData.bankId) || null}
                                />
                                {errors.bankId && <p className="text-red-500 text-sm">{errors.bankId}</p>}
                            </div>

                            {/* Payment Mode */}
                            <div className={`${formData.sourceType === 'BANK' ? '' : 'hidden'}`}>
                                <label className="block text-sm font-medium text-gray-700 ">Payment Mode <em className="text-red-500">*</em></label>
                                <SmartDropdown
                                    items={paymentModeOptions}
                                    value={paymentModeSearchKeyword}
                                    placeholder="Search or Select Payment Mode"
                                    onChange={(keyword) => setPaymentModeSearchKeyword(keyword)}
                                    onSelect={(item) => handlePaymentModeSelect(item as OptionType)}
                                    selectedItem={paymentModeOptions.find(paymentMode => paymentMode.id === formData.paymentMode) || null}
                                    serverside={false}
                                />
                                {errors.paymentMode && <p className="text-red-500 text-sm">{errors.paymentMode}</p>}
                            </div>
                        </>
                    )}

                    {/* Notes */}
                    <div className="md:col-span-3">
                        <label className="block text-sm font-medium text-gray-700 ">Notes</label>
                        <textarea
                            value={formData.notes}
                            onChange={(e) => handleFormChange('notes', e.target.value)}
                            rows={2}
                            className="mt-1 border border-gray-300 rounded-md px-3 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                        >
                        </textarea>
                    </div>

                    {/* Attachment */}
                    <div className="md:col-span-3">
                        <label className="block text-sm font-medium text-gray-700 ">Attachment</label>
                        <div className="mt-1 flex justify-center px-4 pt-5 pb-4 border-2 border-gray-300  border-dashed rounded-md">
                            <div className="space-y-1 text-center">
                                <div className="flex text-sm text-gray-600 ">
                                    <label htmlFor="attachment" className="relative cursor-pointer bg-white  rounded-md font-medium text-purple-600 hover:text-purple-600">
                                        <span>Browse files</span>
                                        <input
                                            id="attachment"
                                            name="attachment"
                                            type="file"
                                            className="sr-only"
                                            onChange={(e) => handleFormChange('attachment', e.target.files ? e.target.files[0] : null)}
                                        />
                                    </label>
                                </div>
                                <p className="text-xs text-gray-500 ">Max size: 5MB</p>
                            </div>
                        </div>
                        {formData.attachment && <p className="mt-2 text-sm text-gray-500 ">Selected: {formData.attachment.name}</p>}
                    </div>

                    {/* Purchase Value Display (a voucher payment has none: that money left the bank when the voucher was added) */}
                    {!isVoucherEdit && (
                        <div className="md:col-span-3">
                            <div className="flex gap-2 text-sm font-semibold text-gray-500 bg-gray-50 p-3 rounded-md">
                                <p>Purchase Value (For display purpose only): </p>
                                <span>{systemSettings?.currency?.symbol}{formData.purchaseValue.toFixed(4)}</span>
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex justify-end items-center px-4 pb-4 pt-4 gap-3">
                    <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700  hover:bg-gray-50  cursor-pointer">Cancel</button>
                    <SubmitButton isDisabled={isSubmitting} isLoading={isSubmitting} mode={editPayment ? 'edit' : 'create'} />
                </div>
            </form>
        </Modal>
    );
};

export default PaymentFormModal;