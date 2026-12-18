import { useEffect, useMemo, useState, type FC } from "react";
import { CalendarIcon, DownloadIcon, Edit, EyeIcon, PlusCircle, Trash2Icon } from "lucide-react";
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
import { hasPermission } from "@utils/hasPermission";
import type { PermissionAction } from "@models/permissions";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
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
    grnNumber: string;
    grnDate: string;
    currency: any;
    createdAt: string;
    items?: Array<{
        id: string;
        name: string;
        qty: number;
    }>;
    createdBy?: {
        id: string;
        name: string;
    }
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

interface GrnSummary {
    _id: string;
    grnNumber: string;
    grnDate: string;
    items: Array<{
        id: string;
        name: string;
        qty: number; // This is the invoice qty from GRN
    }>;
    totalQty: number;
    grnApproval?:boolean;
    createdAt: string;
    hasIIR?: boolean;
}

const GrnPendings: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const navigate = useNavigate();

    // State for the list of purchase orders and pagination
    const [purchases, setPurchases] = useState<Purchase[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    const [showGrnModal, setShowGrnModal] = useState(false);
    const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);
    const [existingGrns, setExistingGrns] = useState<GrnSummary[]>([]);
    const [coveredQuantities, setCoveredQuantities] = useState<{ [key: string]: number }>({});

    // Modal
    type ModalMode = 'create' | 'edit' | 'view' | 'delete';
    const [modalMode, setModalMode] = useState<ModalMode>('view');

    // GRN Delete
    const [showGrnDeleteModal, setShowGrnDeleteModal] = useState<boolean>(false);
    const [grnToDelete, setGrnToDelete] = useState<any>(null);
    const [isDeletingGrn, setIsDeletingGrn] = useState<boolean>(false);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    // Using URL search parameters to manage state for search, limit, and page
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const statusParam = searchParams.get('status') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isPurchaseLoading, setIsPurchaseLoading] = useState<boolean>(false);
    const [isGrnLoading, setIsGrnLoading] = useState<boolean>(false);
    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();

    // Date range parameters (default: all dates, so no pending PO is hidden)
    const [startDate, setStartDate] = useState<string>(
        searchParams.get('startDate') || ''
    );
    const [endDate, setEndDate] = useState<string>(
        searchParams.get('endDate') || ''
    );

    // Handlers for updating URL search parameters
    const handleSearch = (keyword: string) => {

        setStartDate('');
        setEndDate('');

        setSearchParams({
            search: keyword,
            status: statusParam,
            limit: String(limit),
            page: '1',
        });
    };

    // Handlers for updating URL status parameters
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
            status: statusParam,
            limit: String(newLimit),
            page: '1',
            startDate,
            endDate
        });
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({
            search,
            status: statusParam,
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
            status: statusParam,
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
            status: statusParam,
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
            status: statusParam,
            limit: String(limit),
            page: '1',
            startDate: newStartDate,
            endDate: newEndDate
        });
    };

    // Handler to clear the date range (show pending POs from any date)
    const handleAllDatesClick = () => {
        setStartDate('');
        setEndDate('');
        setSearchParams({
            search,
            status: statusParam,
            limit: String(limit),
            page: '1',
        });
    };

    // Fetch purchases whenever search, status, limit, or page changes
    useEffect(() => {
        fetchPurchases(search, statusParam, limit, page, startDate, endDate);
    }, [search, statusParam, limit, page, startDate, endDate, token]);

    const fetchPurchases = async (
        search?: string,
        status?: string,
        limit?: number,
        page?: number,
        startDate?: string,
        endDate?: string
    ) => {
        try {
            setIsPurchaseLoading(true);
            const params: any = { search, limit, page };

            if (status) {
                params.status = status
            }

            if (startDate) {
                params.startDate = startDate;
            }
            if (endDate) {
                params.endDate = endDate;
            }

            const response = await axios.get(Constants.GET_PENDING_PURCHASE_FOR_GRN, {
                params,
                headers: { 'Authorization': `Bearer ${token}` }
            });

            setPurchases(response.data.data?.purchases ?? []);
            setPagination(response.data.data.pagination ?? { total: 0, page: 1, limit: 10, totalPages: 1 });
        } catch (error) {
            console.error('Error fetching purchase orders:', error);
            toast.error('Failed to fetch purchase orders.');
        } finally {
            setIsPurchaseLoading(false);
        }
    };

    const handleEditClick = (mode: ModalMode, item: Purchase) => {
        setModalMode(mode)
        setSelectedPurchase(item);
        fetchPurchaseDetails(item.id);
    };

    const fetchPurchaseDetails = async (purchaseId: string) => {
        try {
            setIsGrnLoading(true);
            // Fetch complete purchase details with items
            const response = await axios.get(`${Constants.GET_PURCHASE_DETAILS_URL}/${purchaseId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const purchaseDetails = response.data.data;
            setSelectedPurchase(purchaseDetails);

            // Then fetch GRN history
            await fetchGrnHistory(purchaseId);
        } catch (error) {
            console.error('Error fetching purchase details:', error);
            toast.error('Failed to fetch purchase details');
            setIsGrnLoading(false);
        }
    };

    const fetchGrnHistory = async (purchaseId: string) => {
        try {
            const response = await axios.get(`${Constants.FETCH_GRNS_BY_PURCHASE_URL}/${purchaseId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const grns = response.data.data || [];
            setExistingGrns(grns);

            // Calculate covered quantities per product
            const covered: { [key: string]: number } = {};
            grns.forEach((grn: any) => {
                grn.items.forEach((item: any) => {
                    if (!covered[item.id]) {
                        covered[item.id] = 0;
                    }
                    covered[item.id] += item.qty;
                });
            });

            setCoveredQuantities(covered);
            setShowGrnModal(true);
        } catch (error) {
            console.error('Error fetching GRN history:', error);
            toast.error('Failed to fetch GRN history');
        } finally {
            setIsGrnLoading(false);
        }
    };

    const handleAddGrn = () => {
        navigate(`/admin/grn-pendings/create/${selectedPurchase?.id}`);
    };

    const handleViewGrn = (grnId: string) => {
        navigate(`/admin/grn-pendings/view/${grnId}`);
    };

    const isFullyCovered = useMemo(() => {
        if (!selectedPurchase?.items?.length) return false;

        return selectedPurchase.items.every((item) => {
            const covered = coveredQuantities[item.id] || 0;
            return covered >= item.qty;
        });
    }, [selectedPurchase, coveredQuantities]);

    const handleDeleteGrnClick = (grn: any) => {
        setGrnToDelete(grn);
        setShowGrnDeleteModal(true);
    };

    const confirmGrnDelete = async () => {
        if (!grnToDelete) return;
        try {
            setIsDeletingGrn(true);
            await axios.delete(`${Constants.DELETE_GRN_URL}/${grnToDelete._id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('GRN deleted successfully');

            // Refresh the GRN history and purchase details
            if (selectedPurchase) {
                await fetchGrnHistory(selectedPurchase.id);
                await fetchPurchaseDetails(selectedPurchase.id);
            }

            fetchPurchases(search, statusParam, limit, page, startDate, endDate);

            setShowGrnDeleteModal(false);
            setGrnToDelete(null);
        } catch (error) {
            console.error('Failed to delete GRN:', error);
            toast.error('Failed to delete GRN.');
        } finally {
            setIsDeletingGrn(false);
        }
    };

    const restrictedActions = ['edit', 'delete', 'create'];
    const getTableActions = (item: Purchase) => {
        const actions = [
            {
                label: 'Create',
                icon: <PlusCircle size={14} />,
                onClick: (item: Purchase) => { handleEditClick('create', item) },
                hideWhen: () => ['paid', 'partially_paid', 'completed'].includes(item.statusFlag)
            },
            {
                label: 'Edit',
                icon: <Edit size={14} />,
                onClick: (item: Purchase) => { handleEditClick('edit', item) },
                hideWhen: []
            },
            {
                label: 'View',
                icon: <EyeIcon size={14} />,
                onClick: (item: Purchase) => handleEditClick('view', item),
                hideWhen: []
            },
            {
                label: 'Delete',
                icon: <Trash2Icon size={14} />,
                onClick: (item: Purchase) => handleEditClick('delete', item),
                hideWhen: []
            },
        ]

        return actions.filter((action) => {
            // If hideWhen is a function, call it to determine if should hide
            if (typeof action.hideWhen === 'function' && action.hideWhen()) {
                return false;
            }

            const actionLabel = action.label.toLowerCase();

            // If restricted action, check permission
            if (restrictedActions.includes(actionLabel)) {
                const permissionAction: PermissionAction =
                    actionLabel === 'delete'
                        ? 'delete'
                        : actionLabel === 'create'
                            ? 'create'
                            : 'edit';
                return hasPermission(permissions, 'grn-pendings', permissionAction);
            }

            return true;
        });
    }

    const handleDownloadReport = async () => {
        try {
            setIsDownloading(true);

            // Build query params (same as fetch but without pagination)
            const params = new URLSearchParams({
                ...(search && { search }),
                ...(startDate && { startDate }),
                ...(endDate && { endDate }),
            });

            // Create a temporary anchor element for download
            const link = document.createElement('a');
            link.href = `${Constants.GET_GRN_DOWNLOAD_REPORT_URL}?${params.toString()}`;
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
        "#",
        "Purchase Number",
        "Purchase Date",
        "Supplier",
        "Amount",
        // "Payment Mode",
        // "Created By",
        "Created On",
        "Status",
        "Action"
    ];

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">GRN Pendings</h1>
                {hasPermission(permissions, 'grn-pendings', 'view') &&
                    <button
                        onClick={() => setShowInlineConfirm(prev => !prev)}
                        className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <DownloadIcon size={14} /> Download Report
                    </button>
                }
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
                    <button
                        onClick={handleAllDatesClick}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-3 py-2 rounded-md text-sm transition-colors"
                    >
                        All Dates
                    </button>
                </div>

                <div className="flex flex-row gap-2">
                    <select
                        value={statusParam}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All Status</option>
                        <option value="new">New</option>
                        <option value="pending">Pending</option>
                    </select>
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
            </div>

            <Table headers={tableHeaders}>
                {!isPurchaseLoading && purchases && purchases.map((purchase, index) => (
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
                            // purchase.grnNumber,
                            // formatDate(purchase.grnDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            `${purchase.currency?.symbol}${format(purchase.totalAmount || 0)}`,
                            // <PaymentModeBadge mode={purchase.payment_mode || 'cash'} />,
                            // purchase.createdBy ? purchase.createdBy.name : '-',
                            formatDate(purchase.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <StatusBadge status={purchase.statusFlag} />,
                        ]}
                        actions={getTableActions(purchase)}
                    />
                ))}

                {!isPurchaseLoading && purchases.length === 0 && (
                    <tr>
                        <td colSpan={tableHeaders.length} className="text-center py-4 text-gray-950  font-semibold">
                            No purchase orders found
                        </td>
                    </tr>
                )}

                {isPurchaseLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={tableHeaders.length}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            {/* GRN Modal */}
            <Dialog
                open={showGrnModal}
                onClose={() => setShowGrnModal(false)}
                maxWidth="md"
                fullWidth
            >
                <DialogTitle>
                    GRN History - {selectedPurchase?.purchaseId}
                </DialogTitle>
                <DialogContent dividers>
                    {isGrnLoading ? (
                        <div className="py-10 flex justify-center">
                            <LoaderSpinner />
                        </div>
                    ) : (
                        <div className="p-6">
                            {/* Purchase Summary */}
                            {selectedPurchase && (
                                <div className="mb-6 bg-gray-50 p-4 rounded-lg">
                                    <h3 className="font-semibold mb-2">Purchase Summary</h3>
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b">
                                                <th className="text-left py-2">Product</th>
                                                <th className="text-left py-2">Purchase Qty</th>
                                                <th className="text-left py-2">Covered Qty</th>
                                                <th className="text-left py-2">Remaining</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {selectedPurchase.items?.map((item: any) => {
                                                const covered = coveredQuantities[item.id] || 0;
                                                const remaining = item.qty - covered;
                                                return (
                                                    <tr key={item.id} className="border-b">
                                                        <td className="py-2">{item.name}</td>
                                                        <td className="py-2">{item.qty}</td>
                                                        <td className="py-2">{covered}</td>
                                                        <td className="py-2">
                                                            <span className={remaining > 0 ? 'text-orange-600' : 'text-green-600'}>
                                                                {remaining}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            {/* Existing GRNs */}
                            {existingGrns.length > 0 ? (
                                <>
                                    <h3 className="font-semibold mb-3">GRN History</h3>
                                    <div className="space-y-4">
                                        {existingGrns.map((grn) => {
                                            return (
                                                <div key={grn._id} className="border rounded-lg p-4">
                                                    <div className="flex justify-between items-center mb-2">
                                                        <div>
                                                            <span className="font-medium">GRN #{grn.grnNumber}</span>
                                                            <span className="text-sm text-gray-500 ml-3">
                                                                {formatDate(grn.grnDate, systemSettings?.dateFormat.format || 'd-m-Y')}
                                                            </span>
                                                            {grn.hasIIR && (
                                                                <span className="ml-3 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                                                                    IIR Done
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex gap-2">
                                                            {!grn.hasIIR && hasPermission(permissions, 'grn-pendings', 'edit') && modalMode === 'edit' && !grn.grnApproval &&(
                                                                <button
                                                                    onClick={() => navigate(`/admin/grn-pendings/edit/${grn._id}`)}
                                                                    className="text-blue-600 hover:text-blue-800 transition-colors"
                                                                    title="Edit GRN"
                                                                >
                                                                    <Edit size={18} />
                                                                </button>
                                                            )}
                                                            <button
                                                                onClick={() => handleViewGrn(grn._id)}
                                                                className="text-purple-600 hover:text-purple-800"
                                                            >
                                                                <EyeIcon size={18} />
                                                            </button>
                                                            {!grn.hasIIR && hasPermission(permissions, 'grn-pendings', 'delete') && modalMode === 'delete' && (
                                                                <button
                                                                    onClick={() => handleDeleteGrnClick(grn)}
                                                                    className="text-red-600 hover:text-red-800 transition-colors"
                                                                    title="Delete GRN"
                                                                >
                                                                    <Trash2Icon size={18} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Show warning if IIR exists */}
                                                    {grn.hasIIR && (
                                                        <div className="mb-3 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                                                            ⚠️ This GRN has an associated IIR and cannot be edited or deleted
                                                        </div>
                                                    )}

                                                    <table className="w-full text-sm">
                                                        <thead>
                                                            <tr className="bg-gray-50">
                                                                <th className="p-2 text-left">Product</th>
                                                                <th className="p-2 text-left">Invoice Qty</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {grn.items.map((item) => (
                                                                <tr key={item.id} className="border-t">
                                                                    <td className="p-2">{item.name}</td>
                                                                    <td className="p-2">{item.qty}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </>
                            ) : (
                                <div className="text-center py-8 bg-gray-50 rounded-lg">
                                    <p className="text-gray-500">No GRNs created for this purchase yet</p>
                                </div>
                            )}
                            {/* Add GRN Button - Only show if not fully covered */}
                            {!isFullyCovered && hasPermission(permissions, 'grn-pendings', 'create') && modalMode === 'create' && (
                                <div className="flex justify-center mt-6">
                                    <button
                                        onClick={handleAddGrn}
                                        className="px-6 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 flex items-center gap-2"
                                    >
                                        <PlusCircle size={16} />
                                        Create New GRN
                                    </button>
                                </div>
                            )}
                            {isFullyCovered && (
                                <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg text-center">
                                    <p className="text-green-700 font-semibold">
                                        ✓ All items have been fully covered by GRNs
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>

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

            {/* Delete GRN Modal */}
            <Dialog
                open={showGrnDeleteModal}
                onClose={() => !isDeletingGrn && setShowGrnDeleteModal(false)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle sx={{ fontWeight: 600 }}>
                    Delete GRN
                </DialogTitle>

                <DialogContent sx={{ pt: 1 }}>
                    <span className="text-gray-700">
                        Are you sure you want to delete{" "}
                        <strong>GRN #{grnToDelete?.grnNumber}</strong>?
                    </span>
                    <p className="text-sm text-red-500 mt-2">
                        This action cannot be undone.
                    </p>
                </DialogContent>

                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button
                        onClick={() => setShowGrnDeleteModal(false)}
                        variant="outlined"
                        size="small"
                        disabled={isDeletingGrn}
                    >
                        Cancel
                    </Button>

                    <Button
                        onClick={confirmGrnDelete}
                        color="error"
                        variant="contained"
                        size="small"
                        disabled={isDeletingGrn}
                    >
                        {isDeletingGrn ? "Deleting..." : "Delete"}
                    </Button>
                </DialogActions>
            </Dialog>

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
                                    {startDate ? formatDate(startDate, systemSettings?.dateFormat.format || 'd-m-Y') : 'All dates'}
                                </p>
                                <p>
                                    <span className="font-medium">To:</span>{" "}
                                    {endDate ? formatDate(endDate, systemSettings?.dateFormat.format || 'd-m-Y') : 'Today'}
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

export default GrnPendings;