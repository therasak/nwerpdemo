import {useEffect, useMemo, useState, type FC} from "react";
import {CalendarIcon, Edit, EyeIcon, PlusCircle, Trash2Icon} from "lucide-react";
import Table from "@components/admin/Table";
import {useNavigate, useSearchParams} from "react-router-dom";
import axios from "axios";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import Constants from "@constants/api";
import TableRow from "@components/admin/TableRow";
import {toast} from "react-toastify";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import StatusBadge from "@components/admin/StatusBadge";
import {hasPermission} from "@utils/hasPermission";
import type {PermissionAction} from "@models/permissions";
import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import {Button, Dialog, DialogActions, DialogContent, DialogTitle} from "@mui/material";
import {subMonths, format as formatDateFn} from "date-fns";

interface SparePurchase {
    id: string;
    orderNumber: string;
    orderDate: string;
    billFrom: string;
    billTo?: {
        id: string;
        supplier_name: string;
        supplier_email: string;
        supplier_phone: string;
        profileImage?: string;
    };
    totalAmount: number;
    status: string;
    grnStatus?: string;
    currency?: any;
    createdAt: string;
    spares?: Array<{
        id: string;      // spareId
        spareName: string;
        spareCode?: string;
        originalQty: number;
        qty?: number;
    }>;
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

interface SpareGrnSummary {
    _id: string;
    grnNumber: string;
    grnDate: string;
    statusFlag?: string;
    spares: Array<{
        id: string;
        spareName: string;
        qty: number; // qty received on that GRN
    }>;
    createdAt: string;
    hasIIR?: boolean;
}

const GrnSpareList: FC = () => {
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const navigate = useNavigate();

    const [sparePurchases, setSparePurchases] = useState<SparePurchase[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({total: 0, page: 1, limit: 10, totalPages: 1});

    const [showGrnModal, setShowGrnModal] = useState(false);
    const [selectedPurchase, setSelectedPurchase] = useState<SparePurchase | null>(null);
    const [existingGrns, setExistingGrns] = useState<SpareGrnSummary[]>([]);
    const [coveredQuantities, setCoveredQuantities] = useState<{[key: string]: number}>({});

    type ModalMode = 'create' | 'edit' | 'view' | 'delete';
    const [modalMode, setModalMode] = useState<ModalMode>('view');

    const [showGrnDeleteModal, setShowGrnDeleteModal] = useState<boolean>(false);
    const [grnToDelete, setGrnToDelete] = useState<any>(null);
    const [isDeletingGrn, setIsDeletingGrn] = useState<boolean>(false);

    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const statusParam = searchParams.get('status') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isPurchaseLoading, setIsPurchaseLoading] = useState<boolean>(false);
    const [isGrnLoading, setIsGrnLoading] = useState<boolean>(false);
    const {format} = useCurrencyFormatter();
    const {formatDate} = useDateFormatter();

    const [startDate, setStartDate] = useState<string>(
        searchParams.get('startDate') || formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        searchParams.get('endDate') || formatDateFn(new Date(), 'yyyy-MM-dd')
    );

    const handleSearch = (keyword: string) => {
        setStartDate('');
        setEndDate('');
        setSearchParams({search: keyword, status: statusParam, limit: String(limit), page: '1'});
    };

    const handleStatusChange = (newStatus: string) => {
        setSearchParams({search, status: newStatus, limit: String(limit), page: '1', startDate, endDate});
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({search, status: statusParam, limit: String(newLimit), page: '1', startDate, endDate});
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({search, status: statusParam, limit: String(limit), page: String(newPage), startDate, endDate});
    };

    const handleStartDateChange = (date: string) => {
        setStartDate(date);
        setSearchParams({search, status: statusParam, limit: String(limit), page: '1', startDate: date, endDate});
    };

    const handleEndDateChange = (date: string) => {
        setEndDate(date);
        setSearchParams({search, status: statusParam, limit: String(limit), page: '1', startDate, endDate: date});
    };

    const handleLastMonthClick = () => {
        const newStartDate = formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd');
        const newEndDate = formatDateFn(new Date(), 'yyyy-MM-dd');
        setStartDate(newStartDate);
        setEndDate(newEndDate);
        setSearchParams({search, status: statusParam, limit: String(limit), page: '1', startDate: newStartDate, endDate: newEndDate});
    };

    useEffect(() => {
        fetchSparePurchases(search, statusParam, limit, page, startDate, endDate);
    }, [search, statusParam, limit, page, startDate, endDate, token]);

    const fetchSparePurchases = async (
        search?: string,
        status?: string,
        limit?: number,
        page?: number,
        startDate?: string,
        endDate?: string
    ) => {
        try {
            setIsPurchaseLoading(true);
            const params: any = {search, limit, page};
            if (status) params.status = status;
            if (startDate) params.startDate = startDate;
            if (endDate) params.endDate = endDate;

            // NEW endpoint — mirrors GET_PURCHASE_FOR_GRN but for spare purchases
            const response = await axios.get(Constants.SPARE_PURCHASE_FOR_GRN, {
                params,
                headers: {'Authorization': `Bearer ${token}`}
            });

            setSparePurchases(response.data.data?.sparePurchases ?? []);
            setPagination(response.data.data?.pagination ?? {total: 0, page: 1, limit: 10, totalPages: 1});
        } catch (error) {
            console.error('Error fetching spare purchase orders:', error);
            toast.error('Failed to fetch spare purchase orders.');
        } finally {
            setIsPurchaseLoading(false);
        }
    };

    // Get next Order Number

    const handleEditClick = (mode: ModalMode, item: SparePurchase) => {
        setModalMode(mode);
        setSelectedPurchase(item);
        fetchPurchaseDetails(item.id);
    };

    const fetchPurchaseDetails = async (purchaseId: string) => {
        try {
            setIsGrnLoading(true);
            // NEW endpoint — mirrors GET_PURCHASE_DETAILS_URL, returns spares w/ remainingQty
            const response = await axios.get(`${Constants.GET_SPARE_PURCHASE_DETAILS_URL}/${purchaseId}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });

            const purchaseDetails = response.data.data;
            setSelectedPurchase(purchaseDetails);

            await fetchGrnHistory(purchaseId);
        } catch (error) {
            console.error('Error fetching spare purchase details:', error);
            toast.error('Failed to fetch purchase details');
            setIsGrnLoading(false);
        }
    };

    // Fetch History
    const fetchGrnHistory = async (purchaseId: string) => {
        try {
            // NEW endpoint — mirrors FETCH_GRNS_BY_PURCHASE_URL
            const response = await axios.get(`${Constants.FETCH_SPARE_GRNS_BY_PURCHASE_URL}/${purchaseId}`, {
                headers: {'Authorization': `Bearer ${token}`}
            });

            const grns = response.data.data || [];
            setExistingGrns(grns);

            const covered: {[key: string]: number} = {};
            grns.forEach((grn: any) => {
                grn.spares.forEach((spare: any) => {
                    if (!covered[spare.id]) covered[spare.id] = 0;
                    covered[spare.id] += spare.qty;
                });
            });

            setCoveredQuantities(covered);
            setShowGrnModal(true);
        } catch (error) {
            console.error('Error fetching spare GRN history:', error);
            toast.error('Failed to fetch GRN history');
        } finally {
            setIsGrnLoading(false);
        }
    };

    const handleAddGrn = () => {
        navigate(`/admin/spare-grn-list/create/${selectedPurchase?.id}`);
    };

    const handleViewGrn = (grnId: string) => {
        navigate(`/admin/spare-grn-list/view/${grnId}`);
    };

    const isFullyCovered = useMemo(() => {
        if (!selectedPurchase?.spares?.length) return false;
        return selectedPurchase.spares.every((spare) => {
            const covered = coveredQuantities[spare.id] || 0;
            return covered >= spare.originalQty;
        });
    }, [selectedPurchase, coveredQuantities]);

    console.log(selectedPurchase?.spares, isFullyCovered)

    const handleDeleteGrnClick = (grn: any) => {
        setGrnToDelete(grn);
        setShowGrnDeleteModal(true);
    };


    // Delete
    const confirmGrnDelete = async () => {
        if (!grnToDelete) return;
        try {
            setIsDeletingGrn(true);
            // NEW endpoint — mirrors DELETE_GRN_URL
            await axios.delete(`${Constants.DELETE_SPARE_GRN_URL}/${grnToDelete._id}`, {
                headers: {Authorization: `Bearer ${token}`}
            });
            toast.success('GRN deleted successfully');

            if (selectedPurchase) {
                await fetchGrnHistory(selectedPurchase.id);
                await fetchPurchaseDetails(selectedPurchase.id);
            }

            fetchSparePurchases(search, statusParam, limit, page, startDate, endDate);

            setShowGrnDeleteModal(false);
            setGrnToDelete(null);
        } catch (error) {
            console.error('Failed to delete spare GRN:', error);
            toast.error('Failed to delete GRN.');
        } finally {
            setIsDeletingGrn(false);
        }
    };

    const restrictedActions = ['edit', 'delete', 'create'];
    const getTableActions = (item: SparePurchase) => {
        const actions = [
            {
                label: 'Create',
                icon: <PlusCircle size={14} />,
                onClick: (item: SparePurchase) => {handleEditClick('create', item)},
                hideWhen: () => ['Received', 'Cancelled'].includes(item.status)
            },
            {
                label: 'Edit / Move Stock',
                icon: <Edit size={14} />,
                onClick: (item: SparePurchase) => {handleEditClick('edit', item)},
                hideWhen: []
            },
            {
                label: 'View',
                icon: <EyeIcon size={14} />,
                onClick: (item: SparePurchase) => handleEditClick('view', item),
                hideWhen: []
            },
            {
                label: 'Delete',
                icon: <Trash2Icon size={14} />,
                onClick: (item: SparePurchase) => handleEditClick('delete', item),
                hideWhen: []
            },
        ];

        return actions.filter((action) => {
            if (typeof action.hideWhen === 'function' && action.hideWhen()) return false;

            const actionLabel = action.label.toLowerCase();
            if (restrictedActions.includes(actionLabel)) {
                const permissionAction: PermissionAction =
                    actionLabel === 'delete' ? 'delete' : actionLabel === 'create' ? 'create' : 'edit';
                return hasPermission(permissions, 'spare-grn-list', permissionAction);
            }
            return true;
        });
    };

    const tableHeaders = [
        "#",
        "Order Number",
        "Order Date",
        "Supplier",
        "Amount",
        "Created On",
        "Status",
        "Action"
    ];

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);


    const handleMoveStock = async (grn: any) => {
        try {
            const response = await axios.put(
                `${Constants.MOVE_SPARE_TO_STOCK}/${grn._id}`,
                {},
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            console.log(response.data);

            toast.success(
                response.data?.message || 'Stock moved successfully'
            );

        } catch (err: any) {
            // console.log(err);

            const message =
                err.response?.data?.message ||
                err.message ||
                'Failed to move stock';

            toast.error(message);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950">Spare GRN</h1>
            </div>

            <div className="flex justify-between items-center">
                <input
                    type="text"
                    placeholder="Search..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                />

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
                        value={statusParam}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All Status</option>
                        <option value="Pending">Pending</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Received">Received</option>
                        <option value="Cancelled">Cancelled</option>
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
                {!isPurchaseLoading && sparePurchases && sparePurchases.map((purchase, index) => (
                    <TableRow
                        key={purchase.id}
                        index={(page - 1) * limit + index + 1}
                        row={purchase}
                        columns={[
                            <span className="text-indigo-600">{purchase.orderNumber}</span>,
                            formatDate(purchase.orderDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <ProfileCard
                                imageUrl={purchase.billTo?.profileImage}
                                name={purchase.billTo?.supplier_name || ''}
                            />,
                            `${purchase.currency?.symbol || ''}${format(purchase.totalAmount || 0)}`,
                            formatDate(purchase.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <StatusBadge status={purchase.grnStatus || 'Pending'} />,
                        ]}
                        actions={getTableActions(purchase)}
                    />
                ))}

                {!isPurchaseLoading && sparePurchases.length === 0 && (
                    <tr>
                        <td colSpan={8} className="text-center py-4 text-gray-950 font-semibold">
                            No spare purchase orders found
                        </td>
                    </tr>
                )}

                {isPurchaseLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950 font-semibold" colSpan={8}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            {/* GRN Modal */}
            <Dialog open={showGrnModal} onClose={() => setShowGrnModal(false)} maxWidth="md" fullWidth>
                <DialogTitle>
                    GRN History - {selectedPurchase?.orderNumber}
                </DialogTitle>
                <DialogContent dividers>
                    {isGrnLoading ? (
                        <div className="py-10 flex justify-center">
                            <LoaderSpinner />
                        </div>
                    ) : (
                        <div className="p-6">
                            {selectedPurchase && (
                                <div className="mb-6 bg-gray-50 p-4 rounded-lg">
                                    <h3 className="font-semibold mb-2">Purchase Summary</h3>
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b">
                                                <th className="text-left py-2">Spare</th>
                                                <th className="text-left py-2">Order Qty</th>
                                                <th className="text-left py-2">Covered Qty</th>
                                                <th className="text-left py-2">Remaining</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {selectedPurchase.spares?.map((spare) => {
                                                const covered = coveredQuantities[spare.id] || 0;
                                                const remaining = spare.originalQty - covered;
                                                return (
                                                    <tr key={spare.id} className="border-b">
                                                        <td className="py-2">{spare.spareName}</td>
                                                        <td className="py-2">{spare.originalQty}</td>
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

                            {existingGrns.length > 0 ? (
                                <>
                                    <h3 className="font-semibold mb-3">GRN History</h3>
                                    <div className="space-y-4">
                                        {existingGrns.map((grn) => (
                                            <div key={grn._id} className="border rounded-lg p-4">
                                                <div className="flex justify-between items-center mb-2">
                                                    <div>
                                                        <span className="font-medium">GRN #{grn.grnNumber}</span>
                                                        <span className="text-sm text-gray-500 ml-3">
                                                            {formatDate(grn.grnDate, systemSettings?.dateFormat.format || 'd-m-Y')}
                                                        </span>
                                                    </div>
                                                    <div className="flex gap-2">


                                                        {/* {hasPermission(permissions, 'spare-grn-list', 'edit') && modalMode === 'edit' && ( */}
                                                        <span
                                                            onClick={() => handleMoveStock(grn)}
                                                            className="text-blue-600 hover:text-blue-800 transition-colors"
                                                            title="move to store"
                                                        >
                                                            {/* <Edit size={18} /> */}Move
                                                        </span>
                                                        {/* )} */}


                                                        {/* {hasPermission(permissions, 'spare-grn-list', 'edit') && modalMode === 'edit' && ( */}
                                                        {grn.statusFlag !== 'completed' && <button
                                                            onClick={() => navigate(`/admin/spare-grn-list/edit/${grn._id}`)}
                                                            className="text-blue-600 hover:text-blue-800 transition-colors"
                                                            title="Edit GRN"
                                                        >
                                                            <Edit size={18} />
                                                        </button>}
                                                        {/* )} */}


                                                        <button
                                                            onClick={() => handleViewGrn(grn._id)}
                                                            className="text-purple-600 hover:text-purple-800"
                                                        >
                                                            <EyeIcon size={18} />
                                                        </button>
                                                        {hasPermission(permissions, 'spare-grn-list', 'delete') && modalMode === 'delete' && (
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

                                                <table className="w-full text-sm">
                                                    <thead>
                                                        <tr className="bg-gray-50">
                                                            <th className="p-2 text-left">Spare</th>
                                                            <th className="p-2 text-left">Received Qty</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {grn.spares.map((spare) => (
                                                            <tr key={spare.id} className="border-t">
                                                                <td className="p-2">{spare.spareName}</td>
                                                                <td className="p-2">{spare.qty}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <div className="text-center py-8 bg-gray-50 rounded-lg">
                                    <p className="text-gray-500">No GRNs created for this order yet</p>
                                </div>
                            )}

                            {!isFullyCovered && (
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
                            {/* {!isFullyCovered && hasPermission(permissions, 'spare-grn-list', 'create' ) && modalMode === 'create' && (
                                <div className="flex justify-center mt-6">
                                    <button
                                        onClick={handleAddGrn}
                                        className="px-6 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 flex items-center gap-2"
                                    >
                                        <PlusCircle size={16} />
                                        Create New GRN
                                    </button>
                                </div>
                            )} */}
                            {isFullyCovered && (
                                <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg text-center">
                                    <p className="text-green-700 font-semibold">
                                        ✓ All spares have been fully covered by GRNs
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>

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

            <Dialog
                open={showGrnDeleteModal}
                onClose={() => !isDeletingGrn && setShowGrnDeleteModal(false)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle sx={{fontWeight: 600}}>Delete GRN</DialogTitle>
                <DialogContent sx={{pt: 1}}>
                    <span className="text-gray-700">
                        Are you sure you want to delete <strong>GRN #{grnToDelete?.grnNumber}</strong>?
                    </span>
                    <p className="text-sm text-red-500 mt-2">This action cannot be undone.</p>
                </DialogContent>
                <DialogActions sx={{px: 3, pb: 2}}>
                    <Button onClick={() => setShowGrnDeleteModal(false)} variant="outlined" size="small" disabled={isDeletingGrn}>
                        Cancel
                    </Button>
                    <Button onClick={confirmGrnDelete} color="error" variant="contained" size="small" disabled={isDeletingGrn}>
                        {isDeletingGrn ? "Deleting..." : "Delete"}
                    </Button>
                </DialogActions>
            </Dialog>
        </div>
    );
};

export default GrnSpareList;