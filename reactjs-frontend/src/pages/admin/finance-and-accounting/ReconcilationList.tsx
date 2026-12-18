import { DateRangePicker } from "@components/admin/DateRangePicker";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import Modal from "@components/admin/Modal";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import PaymentModeBadge from "@components/admin/PaymentModeBadge";
import SmartDropdown from "@components/admin/SmartDropdown";
import SubmitButton from "@components/admin/SubmitButton";
import Switch from "@components/admin/Switch";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import TransactionTypeBadge from "@components/admin/TransactionTypeBadge";
import Constants from "@constants/api";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import useDateFormatter from "@hooks/useDateFormatter";
import type { BankAccount } from "@models/bank-account";
import type { OptionType, Pagination } from "@models/common";
import type { RootState } from "@store/index";
import { formatLocalDateTime } from "@utils/converters";
import axios from "axios";
import { AlertCircle, CheckCircle, ChevronDown, DownloadIcon, LandmarkIcon, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";

interface Transaction {
    id: string;
    bankAccount: {
        id: string;
        accountHoldername: string;
        bankName: string;
        accountNumber: string;
    },
    transactionDate: string;
    type: string;
    amount: number;
    balanceBefore: number;
    balanceAfter: number;
    paymentMode: {
        id: string;
        name: string;
        slug: string;
    } | null;
    referenceNo: string | null;
    remarks: string | null;
    relatedType: string | null;
    relatedId: string | null;
    isReconciled: boolean;
    reconciliationDate: string | null;
    reconciliationNote: string | null;
}

interface FilterParams {
    search?: string;
    limit?: number;
    page?: number;
    bankAccountId: string | null;
    startDate: string | null;
    endDate: string | null;
    type: string | null;
    isReconciled: string | null;
}

const ReconcilationList: React.FC = () => {
    const bankId = useParams().bankId;

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();

    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [pagination, setPagination] = useState<Pagination>({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const [isLoading, setIsLoading] = useState<boolean>(false);

    const [isModalOpen, setIsModalOpen] = useState(false);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    const [itemToUpdate, setItemToUpdate] = useState<Transaction | null>(null);
    const [note, setNote] = useState<string>('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [filterParams, setFilterParams] = useState<FilterParams>({
        limit: 10, page: 1, bankAccountId: bankId ?? null,
        startDate: null, endDate: null,
        type: null,
        isReconciled: null
    });
    const { limit = 10, page = 1 } = filterParams;
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
    const [selectedBank, setSelectedBank] = useState<BankAccount | null>(null);
    const [accountBalance, setAccountBalance] = useState<number>(0);
    const [dateRange, setDateRange] = useState<{ startDate: Date | null, endDate: Date | null }>({
        startDate: null,
        endDate: null,
    });
    const [dateRangeError, setDateRangeError] = useState<string | null>(null);
    const [typeSearchKeyword, setTypeSearchKeyword] = useState<string>('');
    const [reconciledTypeSearchKeyword, setReconciledTypeSearchKeyword] = useState<string>('');
    const transactionTypeOptions = [
        { id: 'deposit', name: 'Deposit' },
        { id: 'withdrawal', name: 'Withdrawal' },
        { id: 'transfer_in', name: 'Transfer In' },
        { id: 'transfer_out', name: 'Transfer Out' },
    ];
    const reconciledTypeOptions = [
        { id: 'true', name: 'Matched' },
        { id: 'false', name: 'Not Matched' },
    ];

    useEffect(() => {
        const now = new Date();

        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const end = new Date();

        setDateRange({
            startDate: start,
            endDate: end
        });

        const startDateString = formatLocalDateTime(start, 'start', true);
        const endDateString = formatLocalDateTime(end, 'end', true);

        setFilterParams(prev => ({
            ...prev,
            startDate: startDateString,
            endDate: endDateString
        }));
    }, []);

    useEffect(() => {
        fetchTransactions();
    }, [filterParams]);

    useEffect(() => {
        fetchBankAccounts();
    }, []);

    useEffect(() => {
        if (selectedBank) {
            setAccountBalance(selectedBank.currentBalance || 0);
        }
    }, [selectedBank]);

    const fetchBankAccounts = async () => {
        try {
            const response = await axios.get(Constants.FETCH_BANK_ACCOUNT_WITH_BALANCE_URL, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            let data = response.data.data;
            setBankAccounts(data.bankDetails ?? []);

            // Set initial selected bank if bankId is provided
            if (bankId && data.bankDetails) {
                const initialBank = data.bankDetails.find((bank: BankAccount) => bank.id === bankId);
                if (initialBank) {
                    setSelectedBank(initialBank);
                    setAccountBalance(initialBank.balance || 0);
                }
            }
        } catch (error) {
            toast.error('Something went wrong');
        }
    }

    const dropdownRef = useRef<HTMLDivElement>(null);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleBankSelect = (bankId: string) => {
        const selected = bankAccounts.find(bank => bank.id === bankId) ?? null;
        setSelectedBank(selected);
        setFilterParams({ ...filterParams, bankAccountId: bankId, page: 1 }); // Reset to page 1 when bank changes
        setIsDropdownOpen(false);
    }

    const handleTypeSelect = (type: OptionType) => {
        if (type) {
            setFilterParams({ ...filterParams, type: type.id, page: 1 });
        } else {
            setFilterParams({ ...filterParams, type: null, page: 1 });
        }
    }

    const handleReconciledTypeSelect = (type: OptionType) => {
        if (type) {
            setFilterParams({ ...filterParams, isReconciled: type.id, page: 1 });
        } else {
            setFilterParams({ ...filterParams, isReconciled: null, page: 1 });
        }
    }
    const fetchTransactions = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.FETCH_TRANSACTIONS_FOR_RECONCILIATION_URL, {
                params: filterParams,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            let data = response.data.data;
            setTransactions(data.transactions ?? []);
            setPagination(data.pagination ?? { total: 0, page: 1, limit: 10, totalPages: 1 });

        } catch (error) {
            toast.error('Something went wrong');
        } finally {
            setIsLoading(false);
        }
    }

    const tableHeaders = ["#", "Transaction Date", "Type", "Amount", "Payment Mode", "Is Reconciled", "Action"];

    const handleCloseClick = () => {
        setIsModalOpen(false);
        setItemToUpdate(null);
    }

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const response = await axios.post(`${Constants.RECONCILE_TRANSACTION_URL}/${itemToUpdate?.id}`, {
                transactionId: itemToUpdate?.id,
                isReconciled: !itemToUpdate?.isReconciled,
                reconciliationNote: note
            }, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.status === 200) {
                fetchTransactions();
                toast.success('Transaction reconciled successfully');
                handleCloseClick();
            }
        } catch (error) {
            toast.error('Something went wrong');
        } finally {
            setIsSubmitting(false);
        }
    }

    const handleFilterChange = (key: string, value: string | number) => {
        setFilterParams({ ...filterParams, [key]: value });
    }

    const handleClearFilters = () => {
        setDateRange({ startDate: null, endDate: null });
        setFilterParams({ ...filterParams, startDate: null, endDate: null, type: null, isReconciled: null });
    }
    const handleRangeInputChange = (range: { startDate: Date | null, endDate: Date | null }) => {
        setDateRange(range);
        if (range.startDate && range.endDate) {
            setDateRangeError(null);
            let startDateString = formatLocalDateTime(range.startDate, 'start', true);
            let endDateString = formatLocalDateTime(range.endDate, 'end', true);
            setFilterParams({ ...filterParams, startDate: startDateString, endDate: endDateString });
        } else {
            setDateRangeError('Please select start date and end date');
        }
    }

    const handleReconcileChange = (transaction: Transaction) => {
        setItemToUpdate(transaction);
        setNote(transaction.reconciliationNote ?? '');
        setIsModalOpen(true);
    }

    const handleDownloadReport = async () => {
        try {
            setIsDownloading(true);

            // Build query params using the same filters as your transaction list
            const params: Record<string, string> = {};

            if (filterParams.bankAccountId) {
                params.bankAccountId = filterParams.bankAccountId;
            }
            if (filterParams.startDate) {
                params.startDate = filterParams.startDate;
            }
            if (filterParams.endDate) {
                params.endDate = filterParams.endDate;
            }
            if (filterParams.type) {
                params.type = filterParams.type;
            }
            if (filterParams.isReconciled) {
                params.isReconciled = filterParams.isReconciled;
            }

            // Add search if you have a search field (you might want to add one)
            // if (filterParams.search) {
            //     params.search = filterParams.search;
            // }

            // Create query string
            const queryString = new URLSearchParams(params).toString();
            const url = `${Constants.FETCH_TRANSACTIONS_FOR_RECONCILIATION_DOWNLOAD_URL}?${queryString}`;

            // Fetch the file with authentication
            const response = await axios.get(url, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' // or appropriate content type
                },
                responseType: 'blob' // Important for file download
            });

            // Create blob and download
            const blob = new Blob([response.data], {
                type: response.headers['content-type'] || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            const link = document.createElement('a');
            const downloadUrl = window.URL.createObjectURL(blob);
            link.href = downloadUrl;

            // Generate filename with date
            const date = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
            link.setAttribute('download', `reconciliation_report_${date}.xlsx`);

            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            // Clean up
            window.URL.revokeObjectURL(downloadUrl);

            toast.success('Report downloaded successfully');
            setShowInlineConfirm(false);
        } catch (error: any) {
            console.error('Error downloading report:', error);
            toast.error(error.response?.data?.message || 'Failed to download report');
        } finally {
            setIsDownloading(false);
            setShowInlineConfirm(false);
        }
    };

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <div className="flex items-center gap-4">
                        <div className="relative" ref={dropdownRef}>
                            <button
                                className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer min-w-70 justify-between"
                                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                            >
                                <div className="text-left">
                                    <div className="font-semibold text-gray-900 text-sm">
                                        {selectedBank ? `${selectedBank.accountHoldername} - ${selectedBank.bankName}` : 'Select Bank Account'}
                                    </div>
                                    <div className="text-xs text-gray-500">
                                        Account Number: {selectedBank ? `xxxx${selectedBank.accountNumber?.slice(-4)}` : 'xxxxxxxx'}
                                    </div>
                                </div>
                                <ChevronDown
                                    size={16}
                                    className={`text-gray-500 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
                                />
                            </button>
                            {isDropdownOpen && (
                                <div className="absolute top-full left-0 mt-1 w-full max-w-md bg-white border border-gray-300 rounded-lg shadow-lg z-50 max-h-60 overflow-y-auto">
                                    {bankAccounts && bankAccounts.length > 0 ? (
                                        bankAccounts.map((account) => {
                                            const formattedBankName = `${account.accountHoldername} - ${account.bankName}`;
                                            return (
                                                <div
                                                    key={account.id}
                                                    onClick={() => handleBankSelect(account.id)}
                                                    className="px-4 py-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0"
                                                >
                                                    <div className="font-medium text-gray-900 text-sm">
                                                        {formattedBankName}
                                                    </div>
                                                    <div className="text-xs text-gray-500">
                                                        Account: xxxx{account.accountNumber?.slice(-4)}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <div className="px-4 py-3 text-gray-500 text-sm">
                                            No bank accounts found
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-4 p-4 bg-white">
                            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-linear-to-tr from-purple-500/5 to-purple-600/5 text-purple-600 shadow-inner border border-gray-300">
                                <LandmarkIcon className="w-6 h-6" />
                            </div>
                            <div className="flex flex-col items-start">
                                <span className="text-sm font-medium text-gray-500 tracking-wide">
                                    Current Balance
                                </span>
                                <span
                                    className={`text-xl font-semibold ${accountBalance < 0 ? "text-red-600" : "text-green-600"
                                        }`}
                                >
                                    {format(accountBalance)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <button
                    onClick={() => setShowInlineConfirm(prev => !prev)}
                    className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                    <DownloadIcon size={14} /> Download Report
                </button>

            </div>

            {/* Filters */}
            <div className="flex gap-4">
                <div>
                    <DateRangePicker
                        value={dateRange}
                        onChange={handleRangeInputChange}
                    />
                    {dateRangeError && <p className="text-red-500 text-sm">{dateRangeError}</p>}
                </div>
                <div>
                    <SmartDropdown
                        items={transactionTypeOptions}
                        value={typeSearchKeyword}
                        onChange={(keyword) => setTypeSearchKeyword(keyword)}
                        onSelect={(item) => handleTypeSelect(item as OptionType)}
                        placeholder="Select Transaction Type"
                        serverside={false}
                        selectedItem={transactionTypeOptions.find(item => item.id === filterParams.type) || null}
                    />
                </div>
                <div>
                    <SmartDropdown
                        items={reconciledTypeOptions}
                        value={reconciledTypeSearchKeyword}
                        onChange={(keyword) => setReconciledTypeSearchKeyword(keyword)}
                        onSelect={(item) => handleReconciledTypeSelect(item as OptionType)}
                        placeholder="Select Reconciled Type"
                        serverside={false}
                        selectedItem={reconciledTypeOptions.find(item => item.id === filterParams.isReconciled) || null}
                    />
                </div>
                {/* clear button */}
                <div>
                    <button
                        onClick={handleClearFilters}
                        className="flex items-center border border-gray-300 rounded-md px-4 py-2 mt-1 text-gray-950 cursor-pointer"
                    >
                        Clear Filters <X className="w-4 h-4 ml-2" />
                    </button>
                </div>
                <div className="ml-auto">
                    <select
                        value={limit}
                        onChange={(e) => handleFilterChange('limit', e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                    >
                        {[10, 25, 50].map((num) => (
                            <option className="text-gray-950 " key={num} value={num}>{num} / page</option>
                        ))}
                    </select>
                </div>
            </div>
            {/* Table */}
            <Table headers={tableHeaders}>
                {!isLoading && transactions.length > 0 && transactions.map((transaction, index) => {
                    return (
                        <TableRow
                            key={transaction.id}
                            index={from + index}
                            row={transaction}
                            columns={[
                                <div>
                                    <span className="text-indigo-600">{formatDate(transaction.transactionDate, systemSettings?.dateFormat.format ?? 'dd/mm/yyyy')}</span>
                                </div>,
                                <TransactionTypeBadge type={transaction.type} />,
                                format(transaction.amount),
                                <PaymentModeBadge mode={transaction?.paymentMode?.name ?? ''} />,
                                transaction.isReconciled ? 'Matched' : 'Not Matched',
                                <Switch name={`status-${transaction.id}`} checked={transaction.isReconciled} onChange={() => handleReconcileChange(transaction)} />,
                            ]}
                        />
                    )
                })}

                {!isLoading && transactions.length === 0 && (
                    <tr>
                        <td colSpan={8} className="text-center py-4 text-gray-900 font-semibold">
                            No transactions found
                        </td>
                    </tr>
                )}

                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-900 font-semibold" colSpan={8}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            {/* Pagination Component */}
            <PaginationWrapper
                count={pagination.totalPages}
                page={page}
                from={from}
                to={to}
                total={pagination.total}
                onChange={(_, newPage) => handleFilterChange('page', newPage)}
                paginationVariant="outlined"
                paginationShape="rounded"
            />

            {/* Reconcile Modal */}
            {isModalOpen && itemToUpdate && (
                <Modal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    title="Reconcile Transaction"
                >
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {/* Status Message */}
                        <div className="text-center">
                            {itemToUpdate.isReconciled ? (
                                <div className="space-y-2">
                                    <div className="w-12 h-12 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-2">
                                        <AlertCircle className="w-6 h-6 text-yellow-600" />
                                    </div>
                                    <h4 className="text-lg font-semibold text-gray-900">Unreconcile Transaction</h4>
                                    <p className="text-gray-600">This transaction is currently reconciled. Are you sure you want to mark it as unreconciled?</p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-2">
                                        <CheckCircle className="w-6 h-6 text-blue-600" />
                                    </div>
                                    <h4 className="text-lg font-semibold text-gray-900">Acknowledge Reconciliation</h4>
                                    <p className="text-gray-600">Are you sure you want to mark this transaction as reconciled?</p>
                                </div>
                            )}
                        </div>

                        {/* Note */}
                        <div className="space-y-2">
                            <label htmlFor="note" className="block text-sm font-medium text-gray-700">
                                Add a note (optional)
                            </label>
                            <textarea
                                id="note"
                                name="note"
                                placeholder="Enter any additional notes..."
                                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                rows={3}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                            ></textarea>
                        </div>

                        {/* Actions */}
                        <div className="flex justify-end gap-3 pt-4">
                            <button
                                type="button"
                                onClick={handleCloseClick}
                                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <SubmitButton
                                isDisabled={isSubmitting}
                                isLoading={isSubmitting}
                                mode={itemToUpdate.isReconciled ? "edit" : "create"}
                            />
                        </div>
                    </form>
                </Modal>
            )}

            {/* Download report modal */}
            <div className="relative">
                {/* Download report modal */}
                {showInlineConfirm && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center">
                        {/* Backdrop */}
                        <div
                            className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
                            onClick={() => setShowInlineConfirm(false)}
                        />

                        {/* Modal */}
                        <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md mx-4 p-6 z-10 transform transition-all">
                            <div className="flex justify-between items-center mb-4">
                                <h2 className="text-xl font-semibold text-gray-900">
                                    Download Report
                                </h2>
                                <button
                                    onClick={() => setShowInlineConfirm(false)}
                                    className="text-gray-400 hover:text-gray-600 transition-colors"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="space-y-4">
                                <p className="text-sm text-gray-600">
                                    Are you sure you want to download the reconciliation report?
                                </p>

                                {/* Date Range Display */}
                                {(filterParams.startDate || filterParams.endDate) && (
                                    <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                                        <p className="text-sm font-medium text-gray-700">Selected Filters:</p>
                                        <div className="flex justify-between items-center text-sm">
                                            <span className="text-gray-600">From:</span>
                                            <span className="font-medium text-gray-900">
                                                {filterParams.startDate
                                                    ? formatDate(filterParams.startDate, systemSettings?.dateFormat.format || 'dd/MM/yyyy')
                                                    : 'Not selected'}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center text-sm">
                                            <span className="text-gray-600">To:</span>
                                            <span className="font-medium text-gray-900">
                                                {filterParams.endDate
                                                    ? formatDate(filterParams.endDate, systemSettings?.dateFormat.format || 'dd/MM/yyyy')
                                                    : 'Not selected'}
                                            </span>
                                        </div>
                                        {filterParams.type && (
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-gray-600">Transaction Type:</span>
                                                <span className="font-medium text-gray-900 capitalize">
                                                    {filterParams.type.replace('_', ' ')}
                                                </span>
                                            </div>
                                        )}
                                        {filterParams.isReconciled && (
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-gray-600">Status:</span>
                                                <span className="font-medium text-gray-900">
                                                    {filterParams.isReconciled === 'true' ? 'Matched' : 'Not Matched'}
                                                </span>
                                            </div>
                                        )}
                                        {selectedBank && (
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-gray-600">Bank Account:</span>
                                                <span className="font-medium text-gray-900">
                                                    {selectedBank.accountHoldername} - {selectedBank.bankName}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <p className="text-xs text-gray-500">
                                    The report will be downloaded in Excel format based on your current filter selections.
                                </p>
                            </div>

                            {/* Actions */}
                            <div className="flex justify-end gap-3 mt-6 pt-4 border-t">
                                <button
                                    type="button"
                                    onClick={() => setShowInlineConfirm(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 transition-colors"
                                    disabled={isDownloading}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDownloadReport}
                                    disabled={isDownloading}
                                    className="px-4 py-2 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-md hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                                >
                                    {isDownloading ? (
                                        <>
                                            <LoaderSpinner />
                                            Downloading...
                                        </>
                                    ) : (
                                        <>
                                            <DownloadIcon size={16} />
                                            Download Report
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default ReconcilationList;