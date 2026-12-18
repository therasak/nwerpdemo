import { useEffect, useState, type FC } from "react";
import { CirclePlusIcon, Trash2Icon, EyeIcon, CalendarIcon } from "lucide-react";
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
import PaymentModeBadge from "@components/admin/PaymentModeBadge";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import type { PermissionAction } from "@models/permissions";
import { hasPermission } from "@utils/hasPermission";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import { subMonths, format as formatDateFn } from "date-fns";

interface DebitNoteList {
    id: string;
    debitNoteId: string;
    referenceNo: string;
    vendor: {
        id: string;
        name: string;
        email: string;
        phone: string;
        profileImage: string | null;
    };
    billTo: {
        id: string;
        supplier_name: string;
        supplier_email: string;
        supplier_phone: string;
        profileImage: string | null;
    };
    purchase: {
        id: string;
        purchaseId: string;
        purchaseDate: string;
        totalAmount: number;
    };
    paymentMode?: {
        id: string;
        name: string;
        slug: string;
    };
    debitNoteDate: string;
    status: string;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
    sign_type: string;
    signatureName: string | null;
    signatureImage: string | null;
    notes: string;
    createdBy: {
        id: string;
        name: string;
    };
    approvedBy?: {
        id: string;
        name: string;
    };
    createdAt: string;
    updatedAt: string;
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const DebitNoteList: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const navigate = useNavigate();
    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();
    // State for the list of purchase orders and pagination
    const [debitNotes, setDebitNotes] = useState<DebitNoteList[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    // State for the delete confirmation modal
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [itemToDelete, setItemToDelete] = useState<DebitNoteList | null>(null);

    // Using URL search parameters to manage state for search, limit, and page
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);

    // Date range parameters (default to last 1 month)
    const [startDate, setStartDate] = useState<string>(
        searchParams.get('startDate') || formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        searchParams.get('endDate') || formatDateFn(new Date(), 'yyyy-MM-dd')
    );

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

    // Handlers for updating URL search parameters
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
    const handleNewDebitNoteClick = () => {
        navigate("/admin/debit-notes/new");
    };

    // Fetch debitNotes whenever search, limit, or page changes
    useEffect(() => {
        fetchDebitNotes(search, status, limit, page, startDate, endDate);
    }, [search, status, limit, page, startDate, endDate, token]);

    const fetchDebitNotes = async (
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

            const response = await axios.get(Constants.FETCH_FOR_DEBIT_NOTE_LIST_URL, {
                params,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            setDebitNotes(response.data.data?.debitNotes ?? []);
            setPagination(response.data.data.pagination ?? { total: 0, page: 1, limit: 10, totalPages: 1 });
        } catch (error) {
            console.error('Error fetching purchase orders:', error);
            toast.error('Failed to fetch purchase orders.');
        } finally {
            setIsLoading(false);
        }
    };

    // const handleEditClick = (item: DebitNoteList) => {
    //     navigate(`/admin/purchase-orders/edit/${item.id}`);
    // };

    const handleViewClick = (item: DebitNoteList) => {
        navigate(`/admin/debit-notes/view/${item.id}`);
    }

    const handleDeleteClick = (item: DebitNoteList) => {
        setItemToDelete(item);
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!itemToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_DEBIT_NOTE_URL}/${itemToDelete.id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Debit note deleted successfully');
            fetchDebitNotes(search, status, limit, page, startDate, endDate);
            setShowDeleteModal(false);
            setItemToDelete(null);
        } catch (error) {
            console.error('Failed to delete debit note:', error);
            toast.error('Failed to delete debit note.');
        } finally {
            setIsDeleting(false);
        }
    };

    const tableActions = [
        // {
        //     label: 'Edit',
        //     icon: <Edit size={14} />,
        //     onClick: (item: DebitNoteList) => { handleEditClick(item) }
        // },
        {
            label: 'View',
            icon: <EyeIcon size={14} />,
            onClick: (item: DebitNoteList) => { handleViewClick(item) },
            hideWhen: []
        },
        {
            label: 'Delete',
            icon: <Trash2Icon size={14} />,
            onClick: (item: DebitNoteList) => { handleDeleteClick(item) }
        }
    ];

    const tableHeaders = [
        "#",
        "Debit Note ID",
        "Purchase ID",
        "Debit Note Date",
        "Supplier",
        "Amount",
        "Payment Mode",
        "Created On",
        "Status",
        "Action"
    ];

    const restrictedActions = ['edit', 'delete'];
    const allowedActions = tableActions.filter((action) => {
        const actionLabel = action.label.toLowerCase() as PermissionAction;
        if (!restrictedActions.includes(actionLabel)) {
            return true;
        }
        return hasPermission(permissions, 'debit-notes', actionLabel);
    });

    if (allowedActions.length === 0) {
        tableHeaders.pop();
    }
    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Debit Notes (Purchase Returns)</h1>
                {hasPermission(permissions, 'debit-notes', 'create') && (
                    <button
                        onClick={handleNewDebitNoteClick}
                        className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <CirclePlusIcon size={14} /> New Debit Note
                    </button>
                )}
            </div>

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

                <div className="flex flex-row gap-2">
                    <select
                        value={status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All Status</option>
                        <option value="new">New</option>
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="partially_paid">Partially Paid</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                    </select>
                    <select
                        value={limit}
                        onChange={(e) => handlePageLengthChange(Number(e.target.value))}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                    >
                        {[10, 25, 50].map((num) => (
                            <option className="text-gray-950 " key={num} value={num}>{num} / page</option>
                        ))}
                    </select>
                </div>
            </div>

            <Table headers={tableHeaders}>
                {!isLoading && debitNotes && debitNotes.map((debitNote, index) => (
                    <TableRow
                        key={debitNote.id}
                        index={(page - 1) * limit + index + 1}
                        row={debitNote}
                        columns={[
                            <span className="text-indigo-600">{debitNote.debitNoteId}</span>,
                            debitNote.purchase?.purchaseId || "",
                            formatDate(debitNote.debitNoteDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <ProfileCard
                                imageUrl={debitNote.billTo?.profileImage}
                                name={debitNote.billTo?.supplier_name}
                                // email={debitNote.billTo?.supplier_email || ''}
                            />,
                            format(debitNote.totalAmount),
                            <PaymentModeBadge mode={debitNote.paymentMode?.name ?? "NA"} />,
                            formatDate(debitNote.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <StatusBadge status={debitNote.status} />,
                        ]}
                        actions={allowedActions.length > 0 ? allowedActions : undefined}
                    />
                ))}

                {!isLoading && debitNotes.length === 0 && (
                    <tr>
                        <td colSpan={8} className="text-center py-4 text-gray-950  font-semibold">
                            No debit notes found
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
                message="Are you sure you want to delete this debit note?"
            >
            </DeleteConfirmationModal>
        </div>
    );
}

export default DebitNoteList;