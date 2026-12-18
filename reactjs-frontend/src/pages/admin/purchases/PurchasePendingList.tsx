import { useEffect, useState, type FC } from "react";
import { AlertTriangle, CirclePlusIcon, Edit, RefreshCcwIcon, Trash2Icon } from "lucide-react";
import Table from '@components/admin/Table';
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from '@store/index';
import Constants from '@constants/api';
import TableRow from '@components/admin/TableRow';
import { toast } from "react-toastify";
import PaginationWrapper from '@components/admin/PaginationWrapper';
import StatusBadge from '@components/admin/StatusBadge';
// import PaymentModeBadge from '@components/admin/PaymentModeBadge';
import DeleteConfirmationModal from '@components/admin/DeleteConfirmationModal';
import { hasPermission } from "@utils/hasPermission";
import type { PermissionAction } from "@models/permissions";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import ProfileCard from "@components/admin/ProfileImage";

interface PurchaseOrder {
    id: string;
    purchaseOrderId: string;
    purchaseOrderDate: string;
    billFrom: string;
    billTo?: {
        id: string;
        supplier_name: string;
        supplier_email: string;
        supplier_phone: string;
        profileImage: string;
    };
    TotalAmount: number;
    convertedToPurchase: boolean;
    payment_mode: string;
    status: string;
    createdAt: string;
    createdBy: {
        id: string;
        name: string;
    };
    updatedBy: {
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

const PurchasePendingList: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const navigate = useNavigate();
    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();
    // State for the list of purchase orders and pagination
    const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    // State for the delete confirmation modal
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [itemToDelete, setItemToDelete] = useState<PurchaseOrder | null>(null);

    // Using URL search parameters to manage state for search, limit, and page
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const [isConvertConfirmationModalOpen, setIsConvertConfirmationModalOpen] = useState<boolean>(false);
    const [itemToConvert, setItemToConvert] = useState<PurchaseOrder | null>(null);
    const [isConverting, setIsConverting] = useState<boolean>(false);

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
        setSearchParams({ search: keyword, limit: String(limit), page: '1' });
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({ search, limit: String(newLimit), page: '1' });
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({ search, limit: String(limit), page: String(newPage) });
    };

    // Handler to navigate to the 'new purchase order' page
    const handleNewPoClick = () => {
        navigate("/admin/purchase-orders/new");
    };

    // Fetch purchase orders whenever search, limit, or page changes
    useEffect(() => {
        fetchPurchaseOrders(search, limit, page);
    }, [search, limit, page, token]);

    const fetchPurchaseOrders = async (search?: string, limit?: number, page?: number) => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.FETCH_PURCHASE_PENDINGS_URL, {
                params: { search, limit, page },
                headers: { 'Authorization': `Bearer ${token}` }
            });
            //set nextPurchaseOrderId to sessionStorage
            if (response.data.data.nextPurchaseOrderId) sessionStorage.setItem('nextPurchaseOrderId', response.data.data.nextPurchaseOrderId);
            setPurchaseOrders(response.data.data.purchaseOrders ?? []);
            setPagination(response.data.data.pagination ?? { total: 0, page: 1, limit: 10, totalPages: 1 });
        } catch (error) {
            console.error('Error fetching purchase orders:', error);
            toast.error('Failed to fetch purchase orders.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleEditClick = (item: PurchaseOrder) => {
        navigate(`/admin/purchase-orders/edit/${item.id}`);
    };

    const handleDeleteClick = (item: PurchaseOrder) => {
        setItemToDelete(item);
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!itemToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_PURCHASE_ORDER_URL}/${itemToDelete.id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Purchase order deleted successfully');
            fetchPurchaseOrders(search, limit, page);
            setShowDeleteModal(false);
            setItemToDelete(null);
        } catch (error) {
            console.error('Failed to delete purchase order:', error);
            toast.error('Failed to delete purchase order.');
        } finally {
            setIsDeleting(false);
        }
    };
    const restrictedActions = ['edit', 'delete'];

    const getTableActions = (item: PurchaseOrder) => {
        const tableActions = [
            {
                label: 'Convert to Purchase',
                icon: <RefreshCcwIcon size={14} />,
                onClick: (item: PurchaseOrder) => { handleConvertToPurchaseClick(item) },
                hide: (item.status !== 'new')
            },
            {
                label: 'Edit',
                icon: <Edit size={14} />,
                onClick: (item: PurchaseOrder) => { handleEditClick(item) }
            },
            {
                label: 'Delete',
                icon: <Trash2Icon size={14} />,
                onClick: (item: PurchaseOrder) => { handleDeleteClick(item) }
            }
        ];

        return tableActions.filter((action) => {
            const actionLabel = action.label.toLowerCase();
            //hide if status matches
            if (action.hide) return false;
            //if action is in restrictedActions, hide if status matches
            if (restrictedActions.includes(actionLabel)) {
                const permissionAction: PermissionAction =
                    actionLabel === 'delete' ? 'delete' : 'edit';
                return hasPermission(permissions, 'purchases-pendings', permissionAction);
            }
            //else, return true
            return true;
        });
    }
    const tableHeaders = [
        "#",
        "Order Number",
        "Order Date",
        "Supplier",
        "Amount",
        // "Payment Mode",
        "Created By",
        "Updated By",
        "Created On",
        "Status",
        "Action"
    ];
    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    const handleConvertToPurchaseClick = (item: PurchaseOrder) => {
        setItemToConvert(item);
        setIsConvertConfirmationModalOpen(true);
    }

    const handleConvertToPurchase = async () => {
        try {
            setIsConverting(true);
            await axios.post(Constants.CONVERT_PO_TO_PURCHASE_URL, { purchaseOrderId: itemToConvert?.id },
                {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
            toast.success('Purchase order converted to purchase successfully.');
            fetchPurchaseOrders(search, limit, page);
            setIsConvertConfirmationModalOpen(false);
            setItemToConvert(null);
        } catch (error) {
            toast.error('Failed to convert purchase order to purchase.');
        } finally {
            setIsConverting(false);
        }
    }
    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Purchase Pendings</h1>
                {hasPermission(permissions, 'purchase-orders', 'create') && isCurrencyUpToDate &&
                    <button
                        onClick={handleNewPoClick}
                        className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <CirclePlusIcon size={14} /> New Purchase Order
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
                            Please update the currency exchange rates before creating a new Purchase Order.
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
                {!isLoading && purchaseOrders && purchaseOrders.map((purchaseOrder, index) => (
                    <TableRow
                        key={purchaseOrder.id}
                        index={(page - 1) * limit + index + 1}
                        row={purchaseOrder}
                        columns={[
                            <span className="text-indigo-600">{purchaseOrder.purchaseOrderId}</span>,
                            formatDate(purchaseOrder.purchaseOrderDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <ProfileCard
                                imageUrl={purchaseOrder.billTo?.profileImage}
                                name={purchaseOrder.billTo?.supplier_name || ""}
                                // email={purchaseOrder.billTo?.supplier_email || ''}
                            />,
                            format(purchaseOrder.TotalAmount),
                            // <PaymentModeBadge mode={purchaseOrder.payment_mode || "cash"} />,
                            purchaseOrder.createdBy ? purchaseOrder.createdBy.name : '-',
                            purchaseOrder.updatedBy ? purchaseOrder.updatedBy.name : '-',
                            formatDate(purchaseOrder.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <StatusBadge status={purchaseOrder.status} />,
                        ]}
                        actions={getTableActions(purchaseOrder)}
                    />
                ))}

                {!isLoading && purchaseOrders.length === 0 && (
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

            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Confirm Deletion"
                message={`Are you sure you want to delete the purchase order ${itemToDelete?.purchaseOrderId}? This action cannot be undone.`}
            >
            </DeleteConfirmationModal>

            {/* Convert to Purchase Confirmation */}
            <DeleteConfirmationModal
                isOpen={isConvertConfirmationModalOpen}
                onClose={() => setIsConvertConfirmationModalOpen(false)}
                onConfirm={handleConvertToPurchase}
                isDeleting={isConverting}
                title="Confirm Conversion"
                message={`Are you sure you want to convert the purchase order ${itemToConvert?.purchaseOrderId} to a purchase? This action cannot be undone.`}
            />
        </div>
    );
}

export default PurchasePendingList;