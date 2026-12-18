import LoaderSpinner from "@components/admin/LoaderSpinner";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import PaymentModeBadge from "@components/admin/PaymentModeBadge";
import SmartDropdown from "@components/admin/SmartDropdown";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import Constants from "@constants/api";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import useDateFormatter from "@hooks/useDateFormatter";
import { useDebounce } from "@hooks/useDebounce";
import type { BankAccount } from "@models/bank-account";
import type { BankTransaction, TransactionOverview, TransactionSummary } from "@models/bank-transaction";
import type { OptionType, Pagination } from "@models/common";
import type { RootState } from "@store/index";
import axios from "axios";
import type React from "react";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import TransactionOverviewModal from "./TransactionOverviewModal";
import FullPageLoader from "@components/admin/FullPageLoader";
import { subMonths, format as formatDateFn } from "date-fns";
import { ArrowDownLeft, ArrowUpRight, CalendarIcon, DownloadIcon, Scale, Wallet } from "lucide-react";

interface FilterParams {
    search?: string;
    limit?: number;
    page?: number;
    bankAccountId: string | null;
    type?: string;
    startDate?: string;
    endDate?: string;
}

interface TransactionResponse {
    success: boolean;
    message: string;
    data: {
        transactions: BankTransaction[];
        summary?: TransactionSummary;
        pagination: Pagination;
    }
}

const TRANSACTION_TYPES = [
    { value: 'DEPOSIT', label: 'Deposit' },
    { value: 'WITHDRAWAL', label: 'Withdrawal' },
    { value: 'TRANSFER_IN', label: 'Transfer In' },
    { value: 'TRANSFER_OUT', label: 'Transfer Out' },
    { value: 'PAYMENT', label: 'Payment' },
    { value: 'RECEIPT', label: 'Receipt' },
];

const EMPTY_SUMMARY: TransactionSummary = { totalAmount: 0, totalCredit: 0, totalDebit: 0, netAmount: 0 };

interface BankAccountResponse {
    success: boolean;
    message: string;
    data: BankAccount[];
}

const BankTransactionList: React.FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);

    const [isLoading, setIsLoading] = useState(true);
    const [transactions, setTransactions] = useState<BankTransaction[]>([]);
    const [summary, setSummary] = useState<TransactionSummary>(EMPTY_SUMMARY);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    const [pagination, setPagination] = useState<Pagination>({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const [bankAccounts, setBankAccounts] = useState<OptionType[]>([]);
    const [bankSearchKeyword, setBankSearchKeyword] = useState('');

    const debouncedBankSearchKeyword = useDebounce(bankSearchKeyword, 1000);

    // Date range parameters (default to last 1 month)
    const [startDate, setStartDate] = useState<string>(
        formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        formatDateFn(new Date(), 'yyyy-MM-dd')
    );

    const [filterParams, setFilterParams] = useState<FilterParams>({ limit: 10, page: 1, bankAccountId: null, type: '', startDate, endDate });
    const { limit = 10, page = 1, bankAccountId = null, type = '' } = filterParams;

    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();

    const [selectedTransaction, setSelectedTransaction] = useState<BankTransaction | null>(null);
    const [details, setDetails] = useState<TransactionOverview | null>(null);
    const [isOverviewModalOpen, setIsOverviewModalOpen] = useState(false);
    const [isfetchingTransactionDetails, setIsFetchingTransactionDetails] = useState(false);

    useEffect(() => {
        fetchTransactions();
    }, [filterParams]);

    const fetchTransactions = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get<TransactionResponse>(Constants.FETCH_BANK_TRANSACTION_LIST_URL, {
                params: filterParams,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            let data = response.data.data;
            if (data.transactions) {
                setTransactions(data.transactions);
            }
            setSummary(data.summary ?? EMPTY_SUMMARY);
            if (data.pagination) {
                setPagination(data.pagination);
            }
        } catch (error) {
            toast.error('Failed to fetch transactions.');
        } finally {
            setIsLoading(false);
        }
    }

    const fetchBankAccounts = async () => {
        try {
            const response = await axios.get<BankAccountResponse>(Constants.FETCH_BANK_ACCOUNTS_WITH_SEARCH_URL, {
                params: { search: debouncedBankSearchKeyword },
                headers: { 'Authorization': `Bearer ${token}` }
            });
            let data = response.data.data;
            if (data) {
                let options = data.map((bankAccount: BankAccount) => {
                    let name = bankAccount.accountHoldername ?? "";
                    let accountNumber = bankAccount.accountNumber ?? "";
                    let bankName = bankAccount.bankName ?? "";
                    let formattedBankName = `[${accountNumber}] ${name} - ${bankName}`;
                    return {
                        id: bankAccount.id,
                        name: formattedBankName
                    }
                });
                setBankAccounts(options);
            }
        } catch (error) {
            toast.error('Failed to fetch bank accounts.');
        }
    }

    const handleSelectedBank = (item: OptionType) => {
        if (item) {
            setFilterParams({ ...filterParams, bankAccountId: item.id, page: 1 });
        } else {
            setFilterParams({ ...filterParams, bankAccountId: null, page: 1 });
        }
    }

    useEffect(() => {
        fetchBankAccounts();
    }, [debouncedBankSearchKeyword, token]);

    const handleFilterChange = (key: string, value: string | number) => {
        setFilterParams({ ...filterParams, [key]: value, page: 1 });
    }

    // Handler for date range changes
    const handleStartDateChange = (date: string) => {
        setStartDate(date);
        handleFilterChange('startDate', date);
    };
    const handleEndDateChange = (date: string) => {
        setEndDate(date);
        handleFilterChange('endDate', date);
    };

    // Handler to reset date range to last 1 month
    const handleLastMonthClick = () => {
        const newStartDate = formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd');
        const newEndDate = formatDateFn(new Date(), 'yyyy-MM-dd');
        setStartDate(newStartDate);
        setEndDate(newEndDate);
        setFilterParams({
            ...filterParams,
            startDate: newStartDate,
            endDate: newEndDate,
            page: 1
        });
    };

    const handleTransactionClick = async (transaction: BankTransaction) => {
        setSelectedTransaction(transaction);
    }

    useEffect(() => {
        const fetchTransactionDetails = async () => {
            try {

                if (selectedTransaction?.relatedType === 'PETTYCASH') {
                    const formattedData: TransactionOverview = {
                        relatedData: {
                            remarks: selectedTransaction?.remarks ?? ""
                        }
                    }
                    setDetails(formattedData);
                } else if (selectedTransaction?.relatedType === 'MANUAL' || selectedTransaction?.relatedType === 'BANK_DEPOSIT') {
                    const formattedData: TransactionOverview = {
                        relatedData: {
                            remarks: selectedTransaction?.remarks ?? ""
                        }
                    }
                    setDetails(formattedData);
                } else {
                    setIsFetchingTransactionDetails(true);
                    const response = await axios.get(`${Constants.FETCH_TRANSACTION_DETAILS_URL}/${selectedTransaction?.id}`, {
                        params: { id: selectedTransaction?.id },
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const data = response.data.data;
                    if (data) {
                        if (selectedTransaction?.relatedType === 'EXPENSE') {
                            let firstName = data?.createdBy?.firstName ?? "";
                            let lastName = data?.createdBy?.lastName ?? "";
                            let fullName = `${firstName} ${lastName}`;
                            const formattedData: TransactionOverview = {
                                relatedData: {
                                    expenseId: data.expenseId ?? '',
                                    expenseDate: data.expenseDate ?? '',
                                    paymentMode: data.paymentMode ?? '',
                                    description: data.description ?? '',
                                    attachment: data.attachment ?? '',
                                    category: data.category ?? '',
                                    user: {
                                        name: fullName,
                                        email: data?.createdBy?.email ?? '',
                                        phone: data?.createdBy?.phone ?? '',
                                        profileImage: data?.createdBy?.profileImage ?? '',
                                    }
                                }
                            }
                            setDetails(formattedData);
                        } else if (selectedTransaction?.relatedType === 'INVOICE_PAYMENT') {
                            const formattedData: TransactionOverview = {
                                relatedData: {
                                    invoiceNumber: data.invoiceId?.invoiceNumber ?? "",
                                    payment_method: data?.payment_method?.name ?? "",
                                    received_on: data?.received_on ?? "",
                                    notes: data?.notes ?? ""
                                }
                            }
                            setDetails(formattedData);
                        } else if (selectedTransaction?.relatedType === 'SUPPLIER_PAYMENT') {
                            const formattedData: TransactionOverview = {
                                relatedData: {
                                    purchaseNumber: data?.purchaseId?.purchaseId ?? "",
                                    paymentMode: data?.paymentMode?.name ?? "",
                                    notes: data?.notes ?? "",
                                    attachment: data?.attachment ?? "",
                                    supplier: {
                                        name: data?.supplierId?.name ?? "",
                                        email: data?.supplierId?.email ?? "",
                                        phone: data?.supplierId?.phone ?? "",
                                        profileImage: data?.supplierId?.profileImage ?? "",
                                    }
                                }
                            }
                            setDetails(formattedData);
                        }
                    }
                }

                setIsOverviewModalOpen(true);
            } catch (error) {
                toast.error('Failed to fetch transaction details.');
            } finally {
                setIsFetchingTransactionDetails(false);
            }
        }
        if (selectedTransaction) {
            fetchTransactionDetails();
        }
    }, [selectedTransaction]);

    const handleDownloadReport = async () => {
        try {
            setIsDownloading(true);

            // Build query params (same as fetch but without pagination)
            const params = new URLSearchParams({
                // ...(status && { status }),
                // ...(search && { search }),
                ...(bankAccountId && { bankAccountId }),
                ...(type && { type }),
                ...(startDate && { startDate }),
                ...(endDate && { endDate }),
            });

            // Create a temporary anchor element for download
            const link = document.createElement('a');
            link.href = `${Constants.GET_TRANSACTIONS_DOWNLOAD_REPORT_URL}?${params.toString()}`;
            link.setAttribute('download', '');
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            toast.success('Report download started');
            setShowInlineConfirm(false);
            setIsDownloading(false);
        } catch (error) {
            console.error('Error downloading report:', error);
            toast.error('Failed to download report');
        } finally {
            setIsDownloading(false);
            setShowInlineConfirm(false);
        }
    };

    const tableHeaders = [
        '#',
        'Bank',
        'Transaction Type',
        'Amount',
        'Payment Mode',
        'Transaction Date',
        'Balance Before',
        'Balance After'
    ];

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    const selectedTypeLabel = TRANSACTION_TYPES.find((t) => t.value === type)?.label;

    const summaryCards = [
        {
            title: selectedTypeLabel ? `Total ${selectedTypeLabel} Amount` : 'Total Amount',
            value: format(summary.totalAmount),
            subtitle: `${pagination.total} transaction${pagination.total === 1 ? '' : 's'}`,
            icon: <Wallet size={18} />,
            iconClass: 'border-purple-300 bg-purple-50 text-purple-600',
            valueClass: 'text-gray-950',
        },
        {
            title: 'Money In',
            value: format(summary.totalCredit),
            subtitle: 'Deposit, Transfer In, Receipt',
            icon: <ArrowDownLeft size={18} />,
            iconClass: 'border-green-300 bg-green-50 text-green-600',
            valueClass: 'text-green-700',
        },
        {
            title: 'Money Out',
            value: format(summary.totalDebit),
            subtitle: 'Withdrawal, Transfer Out, Payment',
            icon: <ArrowUpRight size={18} />,
            iconClass: 'border-red-300 bg-red-50 text-red-600',
            valueClass: 'text-red-700',
        },
        {
            title: 'Net (In − Out)',
            value: format(summary.netAmount),
            subtitle: 'For the selected filters',
            icon: <Scale size={18} />,
            iconClass: 'border-blue-300 bg-blue-50 text-blue-600',
            valueClass: summary.netAmount < 0 ? 'text-red-700' : 'text-green-700',
        },
    ];

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Bank Transactions</h1>
                <button
                    onClick={() => setShowInlineConfirm(prev => !prev)}
                    className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                    <DownloadIcon size={14} /> Download Report
                </button>
            </div>

            {/* Totals for the current filters (all pages) */}
            <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 transition-opacity ${isLoading ? 'opacity-50' : ''}`}>
                {summaryCards.map((card) => (
                    <div key={card.title} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                        <div className="flex justify-between items-center">
                            <h3 className="text-sm font-medium text-gray-600">{card.title}</h3>
                            <div className={`flex items-center justify-center w-9 h-9 rounded-full border ${card.iconClass}`}>
                                {card.icon}
                            </div>
                        </div>
                        <p className={`text-2xl font-bold mt-2 ${card.valueClass}`}>{card.value}</p>
                        <p className="text-xs text-gray-400 mt-1">{card.subtitle}</p>
                    </div>
                ))}
            </div>

            <div className="flex flex-wrap justify-between gap-2">
                <div className="w-1/6">
                    <SmartDropdown
                        items={bankAccounts}
                        placeholder="Type to search bank..."
                        value={bankSearchKeyword}
                        onChange={(keyword) => setBankSearchKeyword(keyword)}
                        onSelect={(item) => handleSelectedBank(item as OptionType)}
                        selectedItem={bankAccounts.find((item) => item.id === bankAccountId) as OptionType}
                    />
                </div>

                {/* Transaction Type Filter */}
                <div>
                    <select
                        value={type}
                        onChange={(e) => handleFilterChange('type', e.target.value)}
                        className="border border-gray-300 px-2 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-transparent"
                    >
                        <option value="">All Transaction Types</option>
                        {TRANSACTION_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                        ))}
                    </select>
                </div>

                {/* Date Range Filters */}
                <div className="flex flex-col md:flex-row gap-2 items-start md:items-center">
                    <div className="flex items-center gap-2">
                        <CalendarIcon size={18} className="text-gray-500" />
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => handleStartDateChange(e.target.value)}
                            className="border border-gray-300 rounded-md px-3 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                        <span className="text-gray-500">to</span>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => handleEndDateChange(e.target.value)}
                            className="border border-gray-300 rounded-md px-3 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                    <button
                        onClick={handleLastMonthClick}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-3 py-2 rounded-md text-sm transition-colors"
                    >
                        Last 1 Month
                    </button>
                </div>

                <div>
                    <select
                        value={limit}
                        onChange={(e) => handleFilterChange('limit', parseInt(e.target.value))}
                        className="border border-gray-300 px-2 py-2 rounded-md bg-white  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-transparent"
                    >
                        {[10, 25, 50].map((num) => (
                            <option className="text-gray-950 " key={num} value={num}>{num} / page</option>
                        ))}
                    </select>
                </div>
            </div>

            <Table headers={tableHeaders}>
                {!isLoading && transactions.length > 0 && transactions.map((transaction, index) => {
                    let accountHolderName = transaction.bankAccount.accountHoldername ?? '';
                    let accountNumber = transaction.bankAccount.accountNumber ?? '';
                    let bankName = transaction.bankAccount.bankName ?? '';
                    let formattedBankInfo = `[${accountNumber}] ${accountHolderName} - ${bankName}`;
                    //transaction type replace _ with space 
                    let transactionType = transaction.type.replace('_', ' ');
                    return (
                        <TableRow
                            index={index + 1}
                            row={transaction}
                            key={transaction.id}
                            columns={[
                                <div className="font-bold text-indigo-600 cursor-pointer"
                                    onClick={() => handleTransactionClick(transaction)}
                                >
                                    {formattedBankInfo}
                                </div>,
                                transactionType,
                                format(transaction.amount),
                                <PaymentModeBadge mode={transaction?.paymentMode?.name || "Not Specified"} />,
                                formatDate(transaction.transactionDate, systemSettings?.dateFormat.format ?? 'DD-MM-YYYY'),
                                format(transaction.balanceBefore),
                                format(transaction.balanceAfter),
                            ]}
                        />
                    )
                })}

                {!isLoading && transactions && transactions.length === 0 && (
                    <tr>
                        <td colSpan={8} className="text-center text-gray-800  py-2 font-semibold">No Records Found</td>
                    </tr>
                )}

                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={8}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table >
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

            {/* Overview Modal */}
            {selectedTransaction && details && (
                <TransactionOverviewModal
                    isOpen={isOverviewModalOpen}
                    onClose={() => setIsOverviewModalOpen(false)}
                    transaction={selectedTransaction}
                    overviewData={details}
                >
                </TransactionOverviewModal>
            )}

            {/* Download report modal */}
            <div className="relative">
                {showInlineConfirm && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center">
                        {/* Overlay */}
                        <div
                            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                            onClick={() => setShowInlineConfirm(false)}
                        />
                        {/* Modal Box */}
                        <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md p-5 z-10">
                            <h2 className="text-lg font-semibold text-gray-900 mb-4">
                                Download Report
                            </h2>

                            <p className="text-sm text-gray-600 mb-1">
                                Are you sure you want to download the report for this date range?
                            </p>
                            {/* Date Range */}
                            <div className="flex justify-center items-center gap-6 text-sm text-gray-800 mb-6">
                                <p>
                                    <span className="font-medium">From:</span>{" "}
                                    {formatDate(startDate, systemSettings?.dateFormat.format || 'd-m-Y')}
                                </p>
                                <p>
                                    <span className="font-medium">To:</span>{" "}
                                    {formatDate(endDate, systemSettings?.dateFormat.format || 'd-m-Y')}
                                </p>
                                {selectedTypeLabel && (
                                    <p>
                                        <span className="font-medium">Type:</span>{" "}
                                        {selectedTypeLabel}
                                    </p>
                                )}
                            </div>
                            {/* Actions */}
                            <div className="flex justify-end gap-3">
                                <button
                                    onClick={() => setShowInlineConfirm(false)}
                                    className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={() => {
                                        handleDownloadReport();
                                        setShowInlineConfirm(false);
                                    }}
                                    disabled={isDownloading}
                                    className="px-4 py-2 text-sm bg-purple-600 text-white hover:bg-purple-700 rounded-md flex items-center gap-2"
                                >
                                    <DownloadIcon size={16} />
                                    Confirm
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {isfetchingTransactionDetails && <FullPageLoader />}
        </div >
    );
}

export default BankTransactionList;