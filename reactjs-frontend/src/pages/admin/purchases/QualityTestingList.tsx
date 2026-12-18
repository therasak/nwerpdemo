import { useEffect, useState, type FC } from "react";
import { 
    // CirclePlusIcon, 
    BadgeCheck, 
    HistoryIcon, 
    Trash2Icon 
} from "lucide-react";
import Table from "@components/admin/Table";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import Constants from "@constants/api";
import TableRow from "@components/admin/TableRow";
import { toast } from "react-toastify";
import PaginationWrapper from "@components/admin/PaginationWrapper";
// import StatusBadge from "@components/admin/StatusBadge";
import PaymentModeBadge from "@components/admin/PaymentModeBadge";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import { hasPermission } from "@utils/hasPermission";
import type { PermissionAction } from "@models/permissions";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import QualityHistoryModal from "./QualityHistoryModal";

interface Purchase {
    id: string;
    purchaseOrderId: string;
    purchaseId: string;
    purchaseDate: string;
    grnNumber: string;
    grnDate: string;
    billFrom: string;
    billTo?: {
        id: string;
        name: string;
        email: string;
        phone: string;
        profileImage: string;
    };
    totalAmount: number;
    payment_mode: string;
    status: string;
    createdAt: string;
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const QualityTestingList: FC = () => {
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

    // Using URL search parameters to manage state for search, limit, and page
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();

    // For History
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [qualityHistory, setQualityHistory] = useState<any | null>(null);


    // Handlers for updating URL search parameters
    const handleSearch = (keyword: string) => {
        setSearchParams({ search: keyword, limit: String(limit), page: '1' });
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({ search, limit: String(newLimit), page: '1' });
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({ search, limit: String(limit), page: String(newPage) });
    };

    // Fetch purchases whenever search, limit, or page changes
    useEffect(() => {
        fetchPurchases(search, limit, page);
    }, [search, limit, page, token]);

    const fetchPurchases = async (search?: string, limit?: number, page?: number) => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.GET_QUALITY_TESTING_URL, {
                params: { search, limit, page },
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

    const fetchQualityHistory = async (purchaseId: string) => {
        setHistoryLoading(true);
        setQualityHistory(null);

        try {
            const res = await axios.get(`${Constants.GET_QUALITY_TESTING_HISTORY_URL}/${purchaseId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            setQualityHistory(res.data.data);
            setIsHistoryOpen(true);
        } catch (err) {
            console.error(err);
            toast.error("Failed to load quality test history");
        } finally {
            setHistoryLoading(false);
        }
    };

    const handleViewClick = (purchase: Purchase) => {
        console.log(purchase.id)
        fetchQualityHistory(purchase.id);
    };

    const handleTestClick = (item: Purchase) => {
        navigate(`/admin/quality-testing/test/${item.id}`);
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
            fetchPurchases(search, limit, page);
            setShowDeleteModal(false);
            setItemToDelete(null);
        } catch (error) {
            console.error('Failed to delete purchase:', error);
            toast.error('Failed to delete purchase.');
        } finally {
            setIsDeleting(false);
        }
    };

    const getTableActions = (item: Purchase) => {
        const actions = [
            {
                label: 'Test',
                icon: <BadgeCheck size={14} />,
                onClick: (item: Purchase) => { handleTestClick(item) },
                hideWhen: ['paid', 'partially_paid', 'completed']
            },
            {
                label: 'History',
                icon: <HistoryIcon size={14} />,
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
            if (action.hideWhen?.includes(item.status)) {
                return false;
            }

            //If restricted action, check permission
            if (restrictedActions.includes(actionLabel)) {
                const permissionAction: PermissionAction =
                    actionLabel === 'delete' ? 'delete' : 'test';
                return hasPermission(permissions, 'purchase-list', permissionAction);
            }

            //Otherwise always allow
            return true;
        });
    }

    const tableHeaders = ["#", "Purchase Number", "Purchase Date", "GRN Number", "GRN Date", "Supplier", "Amount", "Payment Mode", "Created On", "Action"];
    const restrictedActions = ['test', 'delete'];

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Quality Testing</h1>
                {/* {hasPermission(permissions, 'purchase-list', 'create') &&
                    <button
                        onClick={handleNewPurchaseClick}
                        className="bg-purple-600 hover:bg-gray-950 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <CirclePlusIcon size={14} /> New Purchase
                    </button>
                } */}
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
                <select
                    value={limit}
                    onChange={(e) => handlePageLengthChange(Number(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                >
                    {[10, 25, 50].map((num) => (
                        <option className="text-gray-950 " key={num} value={num}>{num} / page</option>
                    ))}
                </select>
            </div>

            <Table headers={tableHeaders}>
                {!isLoading && purchases && purchases.map((purchase, index) => (
                    <TableRow
                        key={purchase.id}
                        index={(page - 1) * limit + index + 1}
                        row={purchase}
                        columns={[
                            <span className="text-indigo-600">{purchase.purchaseOrderId}</span>,
                            formatDate(purchase.purchaseDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <span className="text-indigo-600">{purchase.grnNumber}</span>,
                            formatDate(purchase.grnDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <ProfileCard
                                imageUrl={purchase.billTo?.profileImage}
                                name={purchase.billTo?.name || ''}
                            />,
                            format(purchase.totalAmount),
                            <PaymentModeBadge mode={purchase.payment_mode || 'cash'} />,
                            formatDate(purchase.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                            // <StatusBadge status={purchase.status} />,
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

                {/* Quality History Modal */}
            <QualityHistoryModal
                isOpen={isHistoryOpen}
                onClose={() => setIsHistoryOpen(false)}
                data={qualityHistory}
                loading={historyLoading}
            />

        </div>
    );
}

export default QualityTestingList;