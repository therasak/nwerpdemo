import { useEffect, useState, type FC } from "react";
import { AlertTriangle, CalendarIcon, DownloadIcon, Edit, EyeIcon, MailIcon, Trash2Icon } from "lucide-react";
import Table from "@components/admin/Table";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import Constants from "@constants/api";
import TableRow from "@components/admin/TableRow";
import { toast } from "react-toastify";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import StatusBadge from "@components/admin/StatusBadge";
// import PaymentModeBadge from "@components/admin/PaymentModeBadge";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import { hasPermission } from "@utils/hasPermission";
import type { PermissionAction } from "@models/permissions";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import { subMonths, format as formatDateFn } from "date-fns";

interface Purchase {
    id: string;
    purchaseOrderId: string;
    purchaseId: string;
    purchaseDate: string;
    billFrom: string;
    billTo?: {
        id: string;
        supplier_name: string;
        supplier_email: string;
        supplier_phone: string;
        profileImage: string;
    };
    totalAmount: number;
    payment_mode: string;
    statusFlag: string;
    currency: any;
    createdAt: string;
    createdBy?: {
        id: string;
        name: string;
    };
    updatedBy?: {
        id: string;
        name: string;
    };
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const PurchaseList: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const navigate = useNavigate();

    // State for the list of purchase orders and pagination
    const [purchases, setPurchases] = useState<Purchase[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    // State for the delete confirmation modal
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [itemToDelete, setItemToDelete] = useState<Purchase | null>(null);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    // Using URL search parameters to manage state for search, limit, and page
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();

    // Date range parameters (default to last 1 month)
    const [startDate, setStartDate] = useState<string>(
        searchParams.get('startDate') || formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        searchParams.get('endDate') || formatDateFn(new Date(), 'yyyy-MM-dd')
    );

    const [isCurrencyUpToDate, setIsCurrencyUpToDate] = useState(true);

    const fetchCurrencyStatus = async () => {
        try {
            const response = await axios.get(
                Constants.GET_CURRENCY_UPDATE_STATUS_URL,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            setIsCurrencyUpToDate(
                response.data.data.isCurrencyUpToDate
            );
        } catch (error) {
            console.error(error);
        }
    };

    useEffect(() => {
        if (token) {
            fetchCurrencyStatus();
        }
    }, [token]);

    // Handlers for updating URL search parameters
    const handleSearch = (keyword: string) => {

        setStartDate('');
        setEndDate('');

        setSearchParams({
            search: keyword,
            status: status,
            limit: String(limit),
            page: '1',
        });
    };

    // Handler for status change
    const handleStatusChange = (newStatus: string) => {
        setSearchParams({
            search,
            status: newStatus,
            limit: String(limit),
            page: '1',
            startDate,
            endDate
        });
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({
            search,
            status,
            limit: String(newLimit),
            page: '1',
            startDate,
            endDate
        });
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({
            search,
            status,
            limit: String(limit),
            page: String(newPage),
            startDate,
            endDate
        });
    };

    // Handler for date range changes
    const handleStartDateChange = (date: string) => {
        setStartDate(date);
        setSearchParams({
            search,
            status,
            limit: String(limit),
            page: '1',
            startDate: date,
            endDate
        });
    };
    const handleEndDateChange = (date: string) => {
        setEndDate(date);
        setSearchParams({
            search,
            status,
            limit: String(limit),
            page: '1',
            startDate,
            endDate: date
        });
    };

    // Handler to reset date range to last 1 month
    const handleLastMonthClick = () => {
        const newStartDate = formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd');
        const newEndDate = formatDateFn(new Date(), 'yyyy-MM-dd');
        setStartDate(newStartDate);
        setEndDate(newEndDate);
        setSearchParams({
            search,
            status,
            limit: String(limit),
            page: '1',
            startDate: newStartDate,
            endDate: newEndDate
        });
    };

    // Handler to navigate to the 'new purchase order' page
    // const handleNewPurchaseClick = () => {
    //     navigate("/admin/purchases/new");
    // };

    const fetchPurchases = async (
        search?: string,
        status?: string,
        limit?: number,
        page?: number,
        startDate?: string,
        endDate?: string
    ) => {
        try {
            setIsLoading(true);
            const params: any = { search, limit, page };

            if (status) {
                params.status = status;
            }

            if (startDate) {
                params.startDate = startDate;
            }
            if (endDate) {
                params.endDate = endDate;
            }

            const response = await axios.get(Constants.GET_PURCHASE_URL, {
                params,
                headers: { 'Authorization': `Bearer ${token}` }
            });

            setPurchases(response.data.data?.purchases ?? []);
            setPagination(response.data.data.pagination ?? { total: 0, page: 1, limit: 10, totalPages: 1 });
        } catch (error) {
            console.error('Error fetching purchase orders:', error);
            toast.error('Failed to fetch purchase orders.');
        } finally {
            setIsLoading(false);
        }
    };

    // Fetch purchase whenever search, status and page change
    useEffect(() => {
        fetchPurchases(search, status, limit, page, startDate, endDate);
    }, [search, status, limit, page, startDate, endDate, token]);

    const handleEditClick = (item: Purchase) => {
        navigate(`/admin/purchases/edit/${item.id}`);
    };

    const handleDeleteClick = (item: Purchase) => {
        setItemToDelete(item);
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!itemToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_PURCHASE_URL}/${itemToDelete.id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Purchase deleted successfully');
            fetchPurchases(search, status, limit, page);
            setShowDeleteModal(false);
            setItemToDelete(null);
        } catch (error) {
            console.error('Failed to delete purchase:', error);
            toast.error('Failed to delete purchase.');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleSendMailClick = (item: Purchase) => {
        navigate(`/admin/purchases/email/${item.id}`);
    }

    const handleViewClick = (item: Purchase) => {
        navigate(`/admin/purchases/view/${item.id}`);
    }

    const handleDownloadReport = async () => {
        try {
            setIsDownloading(true);

            // Build query params (same as fetch but without pagination)
            const params = new URLSearchParams({
                ...(status && { status }),
                ...(search && { search }),
                ...(startDate && { startDate }),
                ...(endDate && { endDate }),
            });

            // Create a temporary anchor element for download
            const link = document.createElement('a');
            link.href = `${Constants.GET_PURCHASE_DOWNLOAD_REPORT_URL}?${params.toString()}`;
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

    const getTableActions = (item: Purchase) => {
        const actions = [
            {
                label: 'Send Email',
                slug: 'send-email',
                icon: <MailIcon size={14} />,
                onClick: (item: Purchase) => { handleSendMailClick(item) }
            },
            {
                label: 'Edit',
                icon: <Edit size={14} />,
                onClick: (item: Purchase) => { handleEditClick(item) },
                hideWhen: ['paid', 'partially_paid', 'completed', 'pending']
            },
            {
                label: 'View',
                icon: <EyeIcon size={14} />,
                onClick: (item: Purchase) => { handleViewClick(item) },
                hideWhen: []
            },
            {
                label: 'Delete',
                icon: <Trash2Icon size={14} />,
                onClick: (item: Purchase) => { handleDeleteClick(item) },
                hideWhen: ['paid', 'partially_paid', 'completed']
            }
        ]

        return actions.filter((action) => {
            const actionLabel = action.label.toLowerCase();

            //Hide if status matches
            if (action.hideWhen?.includes(item.statusFlag)) {
                return false;
            }

            //If restricted action, check permission
            if (restrictedActions.includes(actionLabel)) {

                // Only allow when statusFlag is 0
                if (item.statusFlag !== 'pending') {
                    return false;
                }

                const permissionAction: PermissionAction =
                    actionLabel === 'delete' ? 'delete' : 'edit';
                return hasPermission(permissions, 'purchase-list', permissionAction);
            }

            //Otherwise always allow
            return true;
        });
    }

    const tableHeaders = [
        "#",
        "Purchase Number",
        "Purchase Date",
        "Supplier",
        "Amount",
        // "Payment Mode",
        "Created By",
        "Updated By",
        "Created On",
        "Status",
        "Action"
    ];
    const restrictedActions = ['edit', 'delete'];

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Purchases</h1>
                {/* {hasPermission(permissions, 'purchase-list', 'create') &&
                    <button
                        onClick={handleNewPurchaseClick}
                        className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <CirclePlusIcon size={14} /> New Purchase
                    </button>
                } */}
                {hasPermission(permissions, 'purchase-list', 'view') &&
                    <button
                        onClick={() => setShowInlineConfirm(prev => !prev)}
                        className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <DownloadIcon size={14} /> Download Report
                    </button>
                }
            </div>

            {!isCurrencyUpToDate && (
                <div className="flex items-center gap-3 bg-yellow-100 border border-yellow-400 text-yellow-800 px-4 py-3 rounded-md">
                    <AlertTriangle className="w-6 h-6 mt-0.5 text-yellow-600 shrink-0" />

                    <div>
                        <p className="font-semibold">
                            Currency rates are outdated.
                        </p>
                        <p className="text-sm">
                            Please update the currency exchange rates before Editing a Purchase.
                        </p>
                    </div>
                </div>
            )}

            {/* Search Input & PageLength */}
            <div className="flex justify-between items-center">
                <input
                    type="text"
                    placeholder="Search..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                />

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

                {/* Status Filter */}
                <div className="flex flex-row gap-2">
                    <select
                        value={status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All Status</option>
                        <option value="new">New</option>
                        <option value="pending">Pending</option>
                        {/* <option value="paid">Paid</option> */}
                        {/* <option value="partially_paid">Partially Paid</option> */}
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                    </select>
                    <select
                        value={limit}
                        onChange={(e) => handlePageLengthChange(Number(e.target.value))}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                    >
                        {[10, 25, 50].map((num) => (
                            <option className="text-gray-950" key={num} value={num}>{num} / page</option>
                        ))}
                    </select>
                </div>
            </div>

            <Table headers={tableHeaders}>
                {!isLoading && purchases && purchases.map((purchase, index) => (
                    <TableRow
                        key={purchase.id}
                        index={(page - 1) * limit + index + 1}
                        row={purchase}
                        columns={[
                            <span className="text-indigo-600">{purchase.purchaseId}</span>,
                            formatDate(purchase.purchaseDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <ProfileCard
                                imageUrl={purchase.billTo?.profileImage}
                                name={purchase.billTo?.supplier_name || ''}
                                // email={purchase.billTo?.supplier_email || ''}
                            />,

                            `${purchase?.currency?.symbol}${format(purchase.totalAmount || 0)}`,
                            // <PaymentModeBadge mode={purchase.payment_mode || 'cash'} />,
                            purchase.createdBy ? purchase.createdBy.name : '-',
                            purchase.updatedBy ? purchase.updatedBy.name : '-',
                            formatDate(purchase.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),

                            <StatusBadge status={purchase.statusFlag} />,
                        ]}
                        actions={getTableActions(purchase)}
                    />
                ))}

                {!isLoading && purchases.length === 0 && (
                    <tr>
                        <td colSpan={8} className="text-center py-4 text-gray-950  font-semibold">
                            No purchase orders found
                        </td>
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
                onChange={(_, newPage) => handlePageChange(newPage)}
                paginationVariant="outlined"
                paginationShape="rounded"
            />

            {/* Delete Confirmation Modal */}
            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Confirm Deletion"
                message={`Are you sure you want to delete the purchase ${itemToDelete?.purchaseId}?`}
            >
            </DeleteConfirmationModal>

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
}

export default PurchaseList;