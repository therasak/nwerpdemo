import type { RootState } from "@store/index";
import { hasPermission } from "@utils/hasPermission";
import { CalendarIcon, CheckCircle2, CirclePlusIcon, DownloadIcon, Edit, Link, Trash2Icon, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import ExpenseFormModal from "./ExpenseFormModal";
import Constants from "@constants/api";
import axios from "axios";
import type { ExpenseListShape, ExpenseSummary } from "@models/expense";
import type { OptionType } from "@models/common";
import SmartDropdown from "@components/admin/SmartDropdown";
import { useDebounce } from "@hooks/useDebounce";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import type { PermissionAction } from "@models/permissions";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import { toast } from "react-toastify";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import useDateFormatter from "@hooks/useDateFormatter";
import InvoiceStatusBadge from "@components/admin/InvoiceStatusBadge";
import { subMonths, format as formatDateFn } from "date-fns";

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

interface ExpenseResponse {
    success: boolean;
    message: string;
    data: {
        expenses: ExpenseListShape[]
        summary?: ExpenseSummary
        pagination: Pagination
    }
}

interface FilterParams {
    search?: string;
    limit?: number;
    page?: number;
    expenseCategoryId?: string;
    startDate?: string;
    endDate?: string;
}

const EMPTY_SUMMARY: ExpenseSummary = { totalAmount: 0, paidAmount: 0 };

const ExpenseList: React.FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];

    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [expenses, setExpenses] = useState<ExpenseListShape[]>([]);
    const [summary, setSummary] = useState<ExpenseSummary>(EMPTY_SUMMARY);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    // Date range parameters (default to last 1 month)
    const [startDate, setStartDate] = useState<string>(
        formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        formatDateFn(new Date(), 'yyyy-MM-dd')
    );

    const [pagination, setPagination] = useState<Pagination>({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const [filterParams, setFilterParams] = useState<FilterParams>({ page: 1, startDate, endDate });
    const { search = '', limit = 10, page = 1, expenseCategoryId = '' } = filterParams;

    // Category filter
    const [categoryOptions, setCategoryOptions] = useState<OptionType[]>([]);
    const [categorySearchKeyword, setCategorySearchKeyword] = useState('');
    const debouncedCategorySearchKeyword = useDebounce(categorySearchKeyword, 500);
    const [selectedCategory, setSelectedCategory] = useState<OptionType | null>(null);

    const [isLoading, setIsLoading] = useState(false);

    const [itemToEdit, setEditingItem] = useState<ExpenseListShape | null>(null);

    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [deleteItem, setDeletingItem] = useState<ExpenseListShape | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        fetchExpenses();
    }, [filterParams]);

    useEffect(() => {
        const fetchExpenseCategories = async () => {
            try {
                const response = await axios.get(Constants.FETCH_EXPENSE_CATEGORIES_WITH_SEARCH_URL, {
                    params: { search: debouncedCategorySearchKeyword },
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = response.data.data ?? [];
                setCategoryOptions(data.map((item: { id: string; title: string }) => ({ id: item.id, name: item.title })));
            } catch (error) {
                toast.error('Failed to fetch expense categories.');
            }
        }
        fetchExpenseCategories();
    }, [debouncedCategorySearchKeyword, token]);

    const handleSelectedCategory = (item: OptionType | null) => {
        setSelectedCategory(item);
        setFilterParams({ ...filterParams, expenseCategoryId: item?.id ?? '', page: 1 });
    }

    const fetchExpenses = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get<ExpenseResponse>(Constants.FETCH_EXPENSES_FOR_LIST_URL, {
                params: filterParams,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.data.success && response.data.data.expenses) {
                setExpenses(response.data.data.expenses);
                setSummary(response.data.data.summary ?? EMPTY_SUMMARY);
                setPagination(response.data.data.pagination);
            }
        } catch (error) {

        } finally {
            setIsLoading(false);
        }
    }
    const handleCreateClick = () => {
        setIsModalOpen(true);
        setEditingItem(null);
    };

    const handleSuccess = () => {
        setIsModalOpen(false);
        fetchExpenses();
    }

    const handleFilterChange = (key: string, value: string | number) => {
        setFilterParams({ ...filterParams, [key]: value, page: 1 }); // Reset to page 1 when filters change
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

    const handleEditClick = (item: ExpenseListShape) => {
        setEditingItem({ ...item });
        setIsModalOpen(true);
    }

    const handleDeleteClick = (item: ExpenseListShape) => {
        setDeletingItem({ ...item });
        setDeleteModalOpen(true);
    }

    const handleDelete = async () => {
        try {
            setIsDeleting(true);
            const response = await axios.delete(`${Constants.DELETE_EXPENSE_URL}/${deleteItem?.id}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.data.success) {
                toast.success(response.data.message);
                setDeleteModalOpen(false);
                fetchExpenses();
            } else {
                toast.error(response.data.message);
            }
        } catch (error) {
            toast.error('Something went wrong');
        } finally {
            setIsDeleting(false);
        }
    }

    const handleAttachmentClick = (item: ExpenseListShape) => {
        if (item.attachment) {
            window.open(item.attachment, '_blank');
        } else {
            toast.error('No attachment found');
        }
    }

    const handleDownloadReport = async () => {
        try {
            setIsDownloading(true);

            // Build query params (same as fetch but without pagination)
            const params = new URLSearchParams({
                // ...(status && { status }),
                // ...(search && { search }),
                ...(expenseCategoryId && { expenseCategoryId }),
                ...(startDate && { startDate }),
                ...(endDate && { endDate }),
            });

            // Create a temporary anchor element for download
            const link = document.createElement('a');
            link.href = `${Constants.GET_EXPENSES_DOWNLOAD_REPORT_URL}?${params.toString()}`;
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

    const tableActions = [
        {
            label: 'Edit',
            icon: <Edit size={14} />,
            onClick: (item: ExpenseListShape) => { handleEditClick(item) }
        },
        {
            label: 'Delete',
            icon: <Trash2Icon size={14} />,
            onClick: (item: ExpenseListShape) => { handleDeleteClick(item) }
        },
        {
            label: 'View Attachment',
            icon: <Link size={14} />,
            onClick: (item: ExpenseListShape) => { handleAttachmentClick(item) }
        }
    ];

    const tableHeaders = [
        '#',
        'Expense ID',
        'Expense Date',
        'Category',
        'Amount',
        'Payment Status',
        'Created On',
        'Actions'
    ];

    const restrictedActions = ['edit', 'delete'];

    const allowedActions = tableActions.filter((action) => {
        let actionaLabel = action.label.toLowerCase();
        if (restrictedActions.includes(actionaLabel)) {
            const actionKey = actionaLabel.toLowerCase() as PermissionAction;
            return hasPermission(permissions, 'expenses', actionKey);
        }
        return true;
    });

    if (allowedActions.length === 0) tableHeaders.pop();

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    const summaryCards = [
        {
            title: selectedCategory ? `Total ${selectedCategory.name} Amount` : 'Total Amount',
            value: format(summary.totalAmount),
            subtitle: `${pagination.total} expense${pagination.total === 1 ? '' : 's'}`,
            icon: <Wallet size={18} />,
            iconClass: 'border-purple-300 bg-purple-50 text-purple-600',
            valueClass: 'text-gray-950',
        },
        {
            title: 'Paid',
            value: format(summary.paidAmount),
            subtitle: 'Payment status: Paid',
            icon: <CheckCircle2 size={18} />,
            iconClass: 'border-green-300 bg-green-50 text-green-600',
            valueClass: 'text-green-700',
        },
    ];

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Expenses</h1>
                <div className="flex items-center gap-3">
                    {hasPermission(permissions, 'expenses', 'create') &&
                        <button
                            onClick={() => setShowInlineConfirm(prev => !prev)}
                            className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                            <DownloadIcon size={14} /> Download Report
                        </button>
                    }
                    {hasPermission(permissions, 'expenses', 'create') &&
                        <button
                            onClick={() => { handleCreateClick(); }}
                            className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                            <CirclePlusIcon size={14} /> New Expense
                        </button>
                    }
                </div>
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

            {/* Search Input & PageLength */}
            <div className="flex flex-wrap justify-between items-center gap-2">
                <input
                    type="text"
                    placeholder="Search..."
                    value={search}
                    onChange={(e) => handleFilterChange('search', e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                />

                {/* Category Filter */}
                <div className="w-full md:w-56 -mt-1">
                    <SmartDropdown
                        items={categoryOptions}
                        placeholder="All categories"
                        value={categorySearchKeyword}
                        onChange={(keyword) => setCategorySearchKeyword(keyword)}
                        onSelect={(item) => handleSelectedCategory(item as OptionType | null)}
                        selectedItem={selectedCategory}
                    />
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

                <select
                    value={limit}
                    onChange={(e) => handleFilterChange('limit', parseInt(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                >
                    {[10, 25, 50].map((num) => (
                        <option className="text-gray-950 " key={num} value={num}>{num} / page</option>
                    ))}
                </select>
            </div>

            <Table headers={tableHeaders}>
                {!isLoading && expenses && expenses.map((expense, index) => (
                    <TableRow
                        key={expense.id}
                        row={expense}
                        index={index + 1}
                        columns={[
                            <span className="text-indigo-600">{expense.expenseId}</span>,
                            new Date(expense.expenseDate).toLocaleDateString('en-GB'),
                            expense.expenseCategory.title,
                            format(expense.amount),
                            <InvoiceStatusBadge status={expense.paymentStatus} />,
                            formatDate(expense.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                        ]}
                        actions={allowedActions && allowedActions.length > 0 ? allowedActions : undefined}
                    />
                ))}

                {!isLoading && expenses && expenses.length === 0 && (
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

            {/* Expense Form Modal */}
            {isModalOpen &&
                <ExpenseFormModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    onSuccess={() => handleSuccess()}
                    editItem={itemToEdit || undefined}
                />
            }

            <DeleteConfirmationModal
                isOpen={deleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={handleDelete}
                title="Delete Expense"
                message="Are you sure you want to delete this expense?"
                isDeleting={isDeleting}
            ></DeleteConfirmationModal>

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
                                {selectedCategory && (
                                    <p>
                                        <span className="font-medium">Category:</span>{" "}
                                        {selectedCategory.name}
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
        </div>
    );
};

export default ExpenseList;