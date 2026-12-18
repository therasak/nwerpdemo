import DateInput from "@components/admin/DateInput";
import Modal from "@components/admin/Modal";
import SmartDropdown from "@components/admin/SmartDropdown";
import SubmitButton from "@components/admin/SubmitButton";
import Constants from "@constants/api";
import { useDebounce } from "@hooks/useDebounce";
import type { OptionType } from "@models/common";
import type { InvoicePaymentDetails, InvoicePaymentFormData } from "@models/invoice-payment";
import type { RootState } from "@store/index";
import axios, { AxiosError } from "axios";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";

interface PaymentModalProps {
    isOpen: boolean;
    onClose: () => void;
    invoiceItem: InvoicePaymentDetails;
    onSuccess: () => void;
}

const initialFormData: InvoicePaymentFormData = {
    invoiceId: '',
    received_on: new Date(),
    amount: '',
    payment_method: null,
    payValue: 0,
    bankId: null,
    notes: ''
};

const InvoicePaymentModal: React.FC<PaymentModalProps> = ({ isOpen, onClose, invoiceItem, onSuccess }) => {
    let paymentMethodOptions: OptionType[] = [];

    useEffect(() => {
        if (isOpen && invoiceItem) {
            setPaymentFormData({
                ...initialFormData,
                invoiceId: invoiceItem.id,
            });
            setFormErrors({});
            // Reset voucher states when modal opens
            setUseVoucher(false);
            setVoucherAmount(0);
            if (invoiceItem.customer?.id) {
                // /details-with-voucher already returned this balance. Seed from it
                // so the voucher section renders immediately and still renders if
                // the refresh call below fails.
                setAvailableVoucher(invoiceItem.customer.voucherBalance ?? 0);
                fetchVoucherBalance(invoiceItem.customer.id);
            } else {
                setAvailableVoucher(0);
            }
        }
    }, [isOpen, invoiceItem]);

    if (invoiceItem.paymentMethods) {
        paymentMethodOptions = invoiceItem.paymentMethods.map((method) => ({
            id: method.id,
            name: method.name
        }));
    }

    const [paymentFormData, setPaymentFormData] = useState<InvoicePaymentFormData>({} as InvoicePaymentFormData);
    const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);

    const [isSaving, setIsSaving] = useState(false);
    const [bankAccountOptions, setBankAccountOptions] = useState<OptionType[]>([]);
    const [bankSearchKeyword, setBankSearchKeyword] = useState('');
    const debouncedSearchTermBankAccount = useDebounce(bankSearchKeyword, 500);
    const [paymentModeSearchKeyword, setPaymentModeSearchKeyword] = useState('');

    // Voucher states
    const [useVoucher, setUseVoucher] = useState<boolean>(false);
    const [voucherAmount, setVoucherAmount] = useState<number>(0);
    const [availableVoucher, setAvailableVoucher] = useState<number>(0);
    const [isVoucherProcessing, setIsVoucherProcessing] = useState<boolean>(false);
    const [voucherApplied, setVoucherApplied] = useState<boolean>(false);
    const [voucherPaymentAmount, setVoucherPaymentAmount] = useState<number>(0);

    // Get the invoice's currency
    const invoiceCurrency = invoiceItem?.currency;

    // Fetch voucher balance
    const fetchVoucherBalance = async (customerId: string) => {
        try {
            const response = await axios.get(
                `${Constants.GET_CUSTOMER_VOUCHER_URL}/${customerId}`,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setAvailableVoucher(response.data.data?.voucherBalance ?? 0);
        } catch (error: any) {
            console.error('Error fetching voucher balance:', error);
            // Don't zero the balance we already have from the invoice details —
            // that silently hides the whole voucher section. Say what went wrong
            // and keep the seeded value.
            toast.error(
                error.response?.data?.message ||
                error.response?.data?.error ||
                error.message ||
                'Failed to fetch voucher balance'
            );
        }
    };

    // --- DYNAMIC CALCULATION FOR PAY VALUE ---
    const payValue = useMemo(() => {
        const amount = Number(paymentFormData.amount) || 0;

        // Calculate pay value in base currency
        if (invoiceCurrency?.amount && invoiceCurrency.amount !== 1) {
            return Number((amount * invoiceCurrency.amount).toFixed(4));
        }

        // Otherwise, amount is already in system currency
        return Number(amount.toFixed(4));
    }, [paymentFormData.amount, invoiceCurrency]);

    // Update payValue in form data whenever it changes
    useEffect(() => {
        if (payValue > 0) {
            setPaymentFormData(prev => ({
                ...prev,
                payValue: payValue
            }));
        }
    }, [payValue]);

    useEffect(() => {
        const fetchBankAccounts = async () => {
            try {
                const response = await axios.get(Constants.FETCH_BANK_ACCOUNTS_WITH_SEARCH_URL, {
                    params: { search: debouncedSearchTermBankAccount },
                    headers: { 'Authorization': `Bearer ${token}` }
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
                        };
                    });
                    setBankAccountOptions(formattedBankAccounts);
                } else {
                    setBankAccountOptions([]);
                }
            } catch (error) {
                console.error("Error fetching bank accounts:", error);
            }
        };
        fetchBankAccounts();
    }, [debouncedSearchTermBankAccount, token]);

    const handleBankAccountSelect = (item: OptionType) => {
        if (item) {
            handleFormChange('bankId', item.id);
        } else {
            handleFormChange('bankId', null);
        }
    };

    const handlePaymentModeSelect = (item: OptionType) => {
        if (item) {
            handleFormChange('payment_method', item.id);
        } else {
            handleFormChange('payment_method', null);
        }
    };

    const handleOnClose = () => {
        // Reset voucher states on close
        setUseVoucher(false);
        setVoucherAmount(0);
        setVoucherApplied(false);
        setVoucherPaymentAmount(0);
        onClose();
    };

    const handleFormChange = (field: keyof InvoicePaymentFormData, value: any) => {
        setPaymentFormData(prev => ({ ...prev, [field]: value }));
    };

    const validateForm = (): boolean => {
        const newErrors: { [key: string]: string } = {};

        if (!paymentFormData.received_on) {
            newErrors.received_on = 'Please select a date.';
        }

        const amount = Number(paymentFormData.amount);

        if (!paymentFormData.amount) {
            newErrors.amount = 'Please enter an amount.';
        } else {
            if (amount < 0) {
                newErrors.amount = 'Amount cannot be negative.';
            }
            // If voucher is used, check against remaining after voucher
            const remainingAfterVoucher = invoiceItem.payment.remaining - (voucherApplied ? voucherPaymentAmount : 0);
            if (amount > remainingAfterVoucher) {
                newErrors.amount = `Amount cannot exceed remaining amount (${remainingAfterVoucher.toFixed(2)})`;
            }
        }

        if (!paymentFormData.payment_method) {
            newErrors.payment_method = 'Please select a payment method.';
        }

        if (!paymentFormData.bankId) {
            newErrors.bankId = 'Please select a bank account.';
        }

        if (Object.keys(newErrors).length > 0) {
            setFormErrors(newErrors);
            return false;
        }

        setFormErrors({});
        return true;
    };

    // Handle voucher payment
    const handleVoucherPayment = async () => {
        if (!invoiceItem || !invoiceItem.customer?.id) {
            toast.error('Customer information not available');
            return;
        }

        if (voucherAmount <= 0) {
            toast.error('Please enter a valid voucher amount');
            return;
        }

        const maxVoucherAmount = Math.min(
            invoiceItem.payment.remaining,
            availableVoucher
        );

        if (voucherAmount > maxVoucherAmount) {
            toast.error(`Voucher amount cannot exceed ${maxVoucherAmount.toFixed(2)}`);
            return;
        }

        try {
            setIsVoucherProcessing(true);
            const response = await axios.post(
                Constants.USE_VOUCHER_PAYMENT_URL,
                {
                    invoiceId: invoiceItem.id,
                    customerId: invoiceItem.customer.id,
                    amount: voucherAmount
                },
                { headers: { Authorization: `Bearer ${token}` } }
            );

            if (response.data.success) {
                const data = response.data.data;
                toast.success(`Voucher of ₹${voucherAmount.toFixed(2)} applied successfully`);

                // Store the payment record ID for reference
                setVoucherApplied(true);
                setVoucherPaymentAmount(voucherAmount);
                setAvailableVoucher(prev => prev - voucherAmount);
                setUseVoucher(false);
                setVoucherAmount(0);

                // Update the invoice item with new remaining balance
                invoiceItem.payment.remaining = data.invoiceRemainingBalance;
                invoiceItem.payment.totalPaid = data.totalPaid;
                invoiceItem.status = data.invoiceStatus;

                // Refresh the invoice data to show the new payment in history
                onSuccess();

                // Show remaining balance message
                if (data.invoiceRemainingBalance > 0) {
                    toast.info(`Remaining balance: ₹${data.invoiceRemainingBalance.toFixed(2)}. Please pay the remaining amount.`);
                    // Don't close modal, let user pay remaining balance with other payment methods
                } else {
                    toast.success('Invoice fully paid!');
                    // Close modal after successful voucher application
                    setTimeout(() => {
                        handleOnClose();
                    }, 1500);
                }
            }
        } catch (error: any) {
            console.error('Error applying voucher:', error);
            toast.error(error.response?.data?.message || 'Failed to apply voucher');
        } finally {
            setIsVoucherProcessing(false);
        }
    };

    const handleSubmit = async () => {
        // If voucher is applied, we don't need to create a separate payment
        if (voucherApplied) {
            toast.info('Voucher already applied to this invoice');
            handleOnClose();
            return;
        }

        if (!validateForm()) {
            return;
        }

        paymentFormData.invoiceId = invoiceItem.id;
        try {
            setIsSaving(true);

            const payload = {
                ...paymentFormData,
                amount: Number(paymentFormData.amount),
                payValue: payValue
            };

            const response = await axios.post(Constants.CREATE_INVOICE_PAYMENT_URL, payload, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.data.data) {
                toast.success('Invoice payment created successfully.');
                handleOnClose();
                onSuccess();
            }
        } catch (error) {
            const axiosError = error as AxiosError as any;
            if (axiosError.response?.data?.error) {
                console.log('error', axiosError.response.data.errors);
                toast.error(axiosError.response.data.error);
            }
        } finally {
            setIsSaving(false);
        }
    };

    // Check if voucher can be used
    const canUseVoucher = useMemo(() => {
        return invoiceItem?.customer?.id &&
            availableVoucher > 0 &&
            invoiceItem.payment.remaining > 0 &&
            !voucherApplied;
    }, [invoiceItem, availableVoucher, voucherApplied]);

    return (
        <Modal isOpen={isOpen} onClose={() => handleOnClose()} title="Invoice Payment">
            <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}>
                {/* Invoice Number & Amount */}
                <div className="grid grid-cols-2 gap-4">
                    <div className="form-control">
                        <label htmlFor="invoiceNumber" className="block text-sm font-medium text-gray-700">
                            Invoice Number
                        </label>
                        <input
                            type="text"
                            id="invoiceNumber"
                            className="border border-gray-300 bg-gray-100 cursor-not-allowed mt-1 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            value={invoiceItem.invoiceNumber}
                            readOnly
                        />
                    </div>
                    <div className="form-control">
                        <label htmlFor="invoiceAmount" className="block text-sm font-medium text-gray-700">
                            Invoice Amount
                        </label>
                        <input
                            type="text"
                            id="invoiceAmount"
                            className="border border-gray-300 mt-1 bg-gray-100 cursor-not-allowed rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            value={`${invoiceItem?.currency?.symbol || ''}${invoiceItem?.totalAmount || ''}`}
                            readOnly
                        />
                    </div>
                </div>

                {/* Balance amount & Received Date */}
                <div className="grid grid-cols-2 gap-4 mt-4">
                    {/* Balance amount - Show updated balance */}
                    <div className="form-control">
                        <label
                            htmlFor="balanceAmount"
                            className="block text-sm font-medium text-gray-700"
                        >
                            Balance Amount
                        </label>
                        <input
                            type="text"
                            id="balanceAmount"
                            className="border border-gray-300 mt-1 bg-gray-100 cursor-not-allowed rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            value={`${invoiceItem?.currency?.symbol || ''}${Number(invoiceItem.payment.remaining || 0).toFixed(4)}`}
                            readOnly
                        />
                        {voucherApplied && (
                            <div className="mt-1">
                                <p className="text-green-600 text-xs">
                                    ✓ Voucher of ₹{voucherPaymentAmount.toFixed(2)} applied
                                </p>
                                {invoiceItem.payment.remaining > 0 && (
                                    <p className="text-blue-600 text-xs">
                                        Remaining balance: ₹{invoiceItem.payment.remaining.toFixed(2)} - Please enter payment amount below
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="form-control">
                        <DateInput
                            label="Received Date"
                            onChange={(newDate) => handleFormChange('received_on', newDate)}
                            value={paymentFormData.received_on || null}
                            minDate={invoiceItem.invoiceDate ? new Date(invoiceItem.invoiceDate) : undefined}
                            isRequired
                        />
                        {formErrors.received_on && <p className="text-red-500 text-xs mt-1">{formErrors.received_on}</p>}
                    </div>
                    {/* Payment Amount */}
                    <div>
                        <label
                            htmlFor="paymentAmount"
                            className="block text-sm font-medium text-gray-700"
                        >
                            Payment Amount <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="text"
                            inputMode="decimal"
                            id="paymentAmount"
                            disabled={voucherApplied}
                            onChange={(e) => handleFormChange('amount', e.target.value)}
                            className={`border border-gray-300 mt-1 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 ${voucherApplied ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                        />
                        {formErrors.amount && <p className="text-red-500 text-xs mt-1">{formErrors.amount}</p>}
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">
                            Payment Method <em className="text-red-500">*</em>
                        </label>
                        <SmartDropdown
                            items={paymentMethodOptions}
                            value={paymentModeSearchKeyword}
                            onChange={setPaymentModeSearchKeyword}
                            onSelect={(item) => handlePaymentModeSelect(item as OptionType)}
                            selectedItem={paymentMethodOptions.find(mode => mode.id === paymentFormData.payment_method) || null}
                            placeholder="Search or Select Payment Method"
                            serverside={false}
                            disabled={voucherApplied}
                        />
                        {formErrors.payment_method && <p className="text-red-500 text-xs mt-1">{formErrors.payment_method}</p>}
                    </div>
                </div>

                {/* Payment Method Dropdown */}
                <div className='mt-4'>
                    <label htmlFor="bankId" className="block text-sm font-medium text-gray-700">
                        Deposit To <em className="text-red-500">*</em>
                    </label>
                    <SmartDropdown
                        items={bankAccountOptions}
                        value={bankSearchKeyword}
                        placeholder="Search or Select Bank Account"
                        onChange={(keyword) => setBankSearchKeyword(keyword)}
                        onSelect={(item) => handleBankAccountSelect(item as OptionType)}
                        selectedItem={bankAccountOptions.find(bank => bank.id === paymentFormData.bankId) || null}
                        disabled={voucherApplied}
                    />
                    {formErrors.bankId && <p className="text-red-500 text-sm">{formErrors.bankId}</p>}
                </div>

                {/* Voucher Section */}
                {canUseVoucher && (
                    <div className="mt-4 border-t pt-4">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    id="useVoucher"
                                    checked={useVoucher}
                                    onChange={(e) => {
                                        setUseVoucher(e.target.checked);
                                        if (e.target.checked) {
                                            const maxAmount = Math.min(
                                                invoiceItem.payment.remaining,
                                                availableVoucher
                                            );
                                            setVoucherAmount(maxAmount);
                                        } else {
                                            setVoucherAmount(0);
                                        }
                                    }}
                                    className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                                />
                                <label htmlFor="useVoucher" className="text-sm font-medium text-gray-700">
                                    Use Voucher Balance
                                </label>
                            </div>
                            <div className="text-sm text-gray-600">
                                Available: <span className="font-semibold text-purple-600">₹{availableVoucher.toFixed(2)}</span>
                            </div>
                        </div>

                        {useVoucher && (
                            <div className="bg-blue-50 rounded-md p-3 border border-blue-200">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                    <div className="w-full sm:w-auto">
                                        <div className="text-sm text-gray-600 mb-1">Voucher Amount to Use</div>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0.01"
                                            max={Math.min(invoiceItem.payment.remaining, availableVoucher)}
                                            value={voucherAmount}
                                            onChange={(e) => setVoucherAmount(parseFloat(e.target.value) || 0)}
                                            className="w-full sm:w-48 border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                                            disabled={isVoucherProcessing}
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleVoucherPayment}
                                        disabled={isVoucherProcessing || voucherAmount <= 0}
                                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                                    >
                                        {isVoucherProcessing ? 'Processing...' : 'Apply Voucher'}
                                    </button>
                                </div>
                                <div className="text-xs text-gray-500 mt-2">
                                    Max: ₹{Math.min(invoiceItem.payment.remaining, availableVoucher).toFixed(2)}
                                </div>
                            </div>
                        )}

                        {voucherApplied && (
                            <div className="bg-green-50 rounded-md p-3 border border-green-200 mt-2">
                                <div className="flex justify-between items-center">
                                    <span className="text-sm text-green-700 font-medium">
                                        ✓ Voucher of ₹{voucherPaymentAmount.toFixed(2)} applied successfully
                                    </span>
                                    <span className="text-xs text-green-600">
                                        Remaining balance: ₹{(invoiceItem.payment.remaining - voucherPaymentAmount).toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Payment Note */}
                <div className="form-control mt-4">
                    <label
                        htmlFor="paymentNote"
                        className="block text-sm font-medium text-gray-700"
                    >
                        Payment Note (optional)
                    </label>
                    <textarea
                        id="paymentNote"
                        disabled={voucherApplied}
                        onChange={(e) => handleFormChange('notes', e.target.value)}
                        className={`border border-gray-300 mt-1 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 ${voucherApplied ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    />
                </div>

                <div className='flex gap-2 text-sm font-semibold text-gray-500 mt-4'>
                    <p>Pay Value <span className='text-xs'>(For display purpose only): </span></p>
                    <span>
                        {systemSettings?.currency?.symbol}
                        {payValue.toFixed(4)}
                    </span>
                </div>

                {/* Cancel & Save */}
                <div className="flex justify-end mt-4">
                    <button
                        type="button"
                        onClick={() => handleOnClose()}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-950 font-bold py-2 px-4 rounded mr-2 cursor-pointer"
                    >
                        Cancel
                    </button>
                    {!voucherApplied && (
                        <SubmitButton isDisabled={isSaving || voucherApplied} isLoading={isSaving} mode="create" />
                    )}
                    {voucherApplied && (
                        <button
                            type="button"
                            onClick={handleOnClose}
                            className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded cursor-pointer"
                        >
                            Close
                        </button>
                    )}
                </div>
            </form>
        </Modal>
    );
};

export default InvoicePaymentModal;