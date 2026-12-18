import React, {useEffect, useState} from 'react';
import {
    AlertTriangle,
    CalendarIcon,
    // CheckCircle2, 
    CirclePlusIcon,
    DownloadIcon,
    Edit,
    LucideEye,
    MailIcon,
    Trash2Icon,
    Info
    // XCircle 
} from 'lucide-react';
import PaginationWrapper from '@components/admin/PaginationWrapper';
import ProfileCard from '@components/admin/ProfileImage';
import Table from '@components/admin/Table';
import TableRow from '@components/admin/TableRow';
import StatusBadge from '@components/admin/StatusBadge';
import axios from 'axios';
import Constants from '@constants/api';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import type {PermissionAction} from "@models/permissions";
import {hasPermission} from "@utils/hasPermission";
import {toast} from 'react-toastify';
import DeleteConfirmationModal from '@components/admin/DeleteConfirmationModal';
import {subMonths, format as formatDateFn} from 'date-fns';
import {useCurrencyFormatter} from '@hooks/useCurrencyFormatter';
import useDateFormatter from '@hooks/useDateFormatter';

interface SaleOrder {
    id: string;
    saleOrderId: string;
    saleOrderDate: string;
    status: string;
    TotalAmount: number;
    createdAt: string;
    billTo: {
        id: string;
        name: string;
        code: string;
        email: string;
        phone: string;
        image: string | null;
    };
    invoiceId?: string
    isEligibleMRIN?: boolean;
    createdBy?: {
        id: string;
        name: string;
    };
    updatedBy?: {
        id: string;
        name: string;
    };
    currencyDetails?: any;
}

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const SalesOrder: React.FC = () => {

    const navigate = useNavigate();
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const {format} = useCurrencyFormatter();
    const {formatDate} = useDateFormatter();

    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [saleOrders, setSaleOrders] = useState<SaleOrder[]>([]);
    const [pagination, setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1
    });

    const [itemToDelete, setItemToDelete] = useState<SaleOrder | null>(null);
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    const [searchParams, setSearchParams] = useSearchParams();
    const [saleOrderStatus, setSaleOrderStatus] = useState<any[]>([]);
    const [showSOStatusModal, setShowSOStatusModal] = useState(false);
    const [loadingSOStatus, setLoadingSOStatus] = useState(false);

    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);

    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, pagination.total);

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
        fetchSaleOrders();
    }, [search, limit, page, status, startDate, endDate]);

    const fetchSaleOrders = async () => {
        try {
            setIsLoading(true);
            const params: any = {search, limit, page}

            if (status) {
                params.status = status
            }

            if (startDate) {
                params.startDate = startDate;
            }
            if (endDate) {
                params.endDate = endDate;
            }

            const response = await axios.get(
                Constants.GET_SALEORDERS_FOR_LIST_URL,
                {
                    params,
                    headers: {Authorization: `Bearer ${token}`}
                }
            );

            const data = response?.data?.data;

            setSaleOrders(data?.saleOrders || []);
            setPagination(data?.pagination || {
                total: 0,
                page: 1,
                limit: 10,
                totalPages: 1
            });

        } catch (error) {
            console.error("Error fetching sale orders:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (token) {
            fetchCurrencyStatus();
        }
    }, [token]);

    // console.log("sale orders", saleOrders);

    const handlePageChange = (newPage: number) => {
        setSearchParams({
            search,
            limit: String(limit),
            page: String(newPage),
            startDate,
            endDate
        });
    };

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchParams({
            search: e.target.value,
            limit: String(limit),
            page: '1',
            startDate,
            endDate
        });
    };

    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSearchParams({
            search,
            limit: e.target.value,
            page: '1',
            startDate,
            endDate
        });
    };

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

    const handleEditClick = (item: SaleOrder) => {
        navigate(`/admin/sale-order/edit/${item.id}`);
    }

    const handleSendMailClick = (item: SaleOrder) => {
        navigate(`/admin/sale-order/email/${item.id}`);
    }

    const handleDeleteClick = (item: SaleOrder) => {
        setItemToDelete(item);
        setShowDeleteModal(true);
    }

    const handleViewClick = (item: SaleOrder) => {
        navigate(`/admin/sale-order/view/${item.id}`);
    }

    const handleDownloadReport = async () => {
        try {
            setIsDownloading(true);

            // Build query params (same as fetch but without pagination)
            const params = new URLSearchParams({
                ...(status && {status}),
                ...(search && {search}),
                ...(startDate && {startDate}),
                ...(endDate && {endDate}),
            });

            // Create a temporary anchor element for download
            const link = document.createElement('a');
            link.href = `${Constants.GET_SALEORDER_DOWNLOAD_REPORT_URL}?${params.toString()}`;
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

    // Function for Get sale order status track

    const handleGetSOStatus = async (item: SaleOrder) => {
        console.log("SO", item);

        try {
            setLoadingSOStatus(true);

            const response = await axios.get(
                `${Constants.GET_SALEORDER_STATUS}/${item.id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            console.log("SO STATUS:", response.data);

            setSaleOrderStatus(response.data.data || []);
            setShowSOStatusModal(true);

        } catch (err) {
            console.error("Error fetching SO status:", err);
        } finally {
            setLoadingSOStatus(false);
        }
    };

    const groupedByProduct = saleOrderStatus.reduce((acc: any, mrin: any) => {
        const productId = mrin.finalGood?._id;

        if (!productId) return acc;

        if (!acc[productId]) {
            acc[productId] = {
                product: mrin.finalGood,
                mrins: [],
            };
        }

        acc[productId].mrins.push(mrin);

        return acc;
    }, {});



    const tableHeaders = [
        '#',
        'Sale Order ID',
        'Sale Order Date',
        'Customer',
        'Amount',
        "Created By",
        "Updated By",
        'Created On',
        'Status',
        'Actions'
    ];

    const restrictedActions = ['edit', 'delete'];
    const getTableActions = (item: SaleOrder) => {
        const actions = [
            {
                label: 'Send Email',
                slug: 'send-email',
                icon: <MailIcon size={14} />,
                onClick: (item: SaleOrder) => {handleSendMailClick(item)}
            },
            {
                label: 'Edit',
                slug: 'edit',
                icon: <Edit size={14} />,
                onClick: (item: SaleOrder) => {handleEditClick(item)}
            },
            {
                label: 'View',
                slug: 'view',
                icon: <LucideEye size={14} />,
                onClick: (item: SaleOrder) => {handleViewClick(item)}
            },
            {
                label: 'Delete',
                slug: 'delete',
                icon: <Trash2Icon size={14} />,
                onClick: () => {handleDeleteClick(item)}
            },
            {
                label: 'Status',
                slug: 'status',
                icon: <Info size={14} />,
                onClick: () => {handleGetSOStatus(item)}
            },
        ];

        return actions.filter((action) => {
            const actionKey = action.label.toLowerCase() as PermissionAction;
            //hide if slug convert-to-invoice & already converted to invoice
            if (action.slug === 'convert-to-invoice' && item.invoiceId) return false;
            //hide when not allowed
            // if (action.hideWhen?.includes(item.status)) {
            //     return false;
            // }
            //if restricted action, hide when not allowed
            if (action.slug === 'edit' && item.isEligibleMRIN) return false;
            if (action.slug === 'delete' && item.isEligibleMRIN) return false;
            if (restrictedActions.includes(actionKey)) {
                const permissionAction = actionKey as PermissionAction;
                return hasPermission(permissions, 'sales-order', permissionAction);
            }
            return true;
        });
    }

    const confirmDelete = async () => {
        try {
            setIsDeleting(true);
            console.log(itemToDelete)
            await axios.delete(`${Constants.DELETE_SALEORDER_URL}/${itemToDelete?.id}`, {
                headers: {Authorization: `Bearer ${token}`}
            });
            toast.success('Sale Order deleted successfully');
            setShowDeleteModal(false);
            await fetchSaleOrders();
        } catch (error) {
            console.error('Failed to delete sale Order:', error);
        } finally {
            setIsDeleting(false);
        }
    }

    return (
        <div className="space-y-4">

            {/* Header */}
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950">
                    Sale Orders
                </h1>

                <div className='flex items-center gap-3'>
                    {hasPermission(permissions, 'sales-order', 'view') &&
                        <button
                            onClick={() => setShowInlineConfirm(prev => !prev)}
                            className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                            <DownloadIcon size={14} /> Download Report
                        </button>
                    }
                    {hasPermission(permissions, 'sales-order', 'create') && isCurrencyUpToDate &&
                        <button
                            className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow flex items-center gap-2"
                            onClick={() => navigate('/admin/sale-order/new')}
                        >
                            <CirclePlusIcon size={16} />
                            New Sale Order
                        </button>
                    }
                </div>
            </div>

            {!isCurrencyUpToDate && (
                <div className="flex items-center gap-3 bg-yellow-100 border border-yellow-400 text-yellow-800 px-4 py-3 rounded-md">
                    <AlertTriangle className="w-6 h-6 mt-0.5 text-yellow-600 shrink-0" />

                    <div>
                        <p className="font-semibold">
                            Currency rates are outdated.
                        </p>
                        <p className="text-sm">
                            Please update the currency exchange rates before creating a new Sale Order.
                        </p>
                    </div>
                </div>
            )}

            {/* Search & Limit */}
            <div className="flex justify-between items-center gap-4">

                <input
                    type="text"
                    value={search}
                    onChange={handleSearchChange}
                    placeholder="Search..."
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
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

                <div className='flex gap-2'>
                    <select
                        value={status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All Status</option>
                        <option value="pending">Pending</option>
                        <option value="completed">Completed</option>
                    </select>
                    <select
                        value={limit}
                        onChange={handleLimitChange}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value={10}>10 / page</option>
                        <option value={25}>25 / page</option>
                        <option value={50}>50 / page</option>
                    </select>
                </div>
            </div>

            {/* Table */}
            <Table headers={tableHeaders}>
                {!isLoading && saleOrders && saleOrders.map((saleOrder, index) => (
                    <TableRow
                        key={saleOrder.id}
                        index={(page - 1) * limit + index + 1}
                        row={saleOrder}
                        columns={[
                            <span className="text-indigo-600 font-semibold">
                                {saleOrder.saleOrderId}
                            </span>,
                            formatDate(saleOrder.saleOrderDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <ProfileCard
                                // imageUrl={saleOrder.billTo?.image || undefined}
                                name={saleOrder.billTo?.code}
                            // email={saleOrder.billTo?.email}
                            // code={saleOrder.billTo?.code}
                            />,
                            `${saleOrder?.currencyDetails?.symbol}${format(saleOrder.TotalAmount || 0)}`,
                            saleOrder.createdBy ? saleOrder.createdBy.name : '-',
                            saleOrder.updatedBy ? saleOrder.updatedBy.name : '-',
                            formatDate(saleOrder.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                            <StatusBadge status={saleOrder.isEligibleMRIN ? "completed" : "pending"} />
                        ]}
                        actions={getTableActions(saleOrder)}
                    />
                ))}
            </Table>

            {/* Pagination */}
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

            {/* Delete Quotation */}
            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Confirm Deletion"
                message="Are you sure you want to delete this quotation?"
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

            {/* Status tack Modal */}
            {showSOStatusModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
                    onClick={() => setShowSOStatusModal(false)}
                >
                    <div
                        className="bg-white rounded-lg shadow-xl w-full max-w-5xl max-h-[90vh] overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b">
                            <div>
                                <h2 className="text-lg font-semibold text-gray-800">
                                    Sale Order Status
                                </h2>

                                <p className="text-sm text-gray-500 mt-1">
                                    Product-wise MRIN status
                                </p>
                            </div>

                            <button
                                onClick={() => setShowSOStatusModal(false)}
                                className="text-gray-400 hover:text-gray-700 text-xl"
                            >
                                ×
                            </button>
                        </div>

                        {/* Body */}
                        <div className="p-6 overflow-y-auto max-h-[75vh]">

                            {loadingSOStatus ? (
                                <div className="flex justify-center py-10">
                                    <span className="text-gray-500">
                                        Loading...
                                    </span>
                                </div>
                            ) : saleOrderStatus.length === 0 ? (
                                <div className="text-center py-10 text-gray-500">
                                    No MRIN found
                                </div>
                            ) : (
                                <div className="space-y-6">

                                    {Object.values(groupedByProduct).map(
                                        (group: any) => (
                                            <div
                                                key={group.product._id}
                                                className="border rounded-lg overflow-hidden"
                                            >
                                                {/* Product Header */}
                                                <div className="bg-gray-50 px-4 py-3 border-b">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-semibold text-gray-800">
                                                            Product:
                                                        </span>

                                                        <span className="text-gray-700">
                                                            {group.product.name}
                                                        </span>

                                                        <span className="text-gray-400">
                                                            ({group.product.code})
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* MRIN Table */}
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-sm">
                                                        <thead>
                                                            <tr className="bg-white border-b">
                                                                <th className="px-4 py-3 text-left font-semibold text-gray-600">
                                                                    MRIN
                                                                </th>

                                                                <th className="px-4 py-3 text-center font-semibold text-gray-600">
                                                                    MRIN Approved
                                                                </th>

                                                                <th className="px-4 py-3 text-center font-semibold text-gray-600">
                                                                    MRIN Proceed
                                                                </th>

                                                                <th className="px-4 py-3 text-center font-semibold text-gray-600">
                                                                    Route Card
                                                                    <br />
                                                                    Production
                                                                </th>

                                                                <th className="px-4 py-3 text-center font-semibold text-gray-600">
                                                                    Route Card
                                                                    <br />
                                                                    Testing
                                                                </th>
                                                            </tr>
                                                        </thead>

                                                        <tbody>
                                                            {group.mrins.map((mrin: any) => (
                                                                <tr
                                                                    key={mrin._id}
                                                                    className="border-b last:border-b-0 hover:bg-gray-50"
                                                                >
                                                                    {/* MRIN */}
                                                                    <td className="px-4 py-3 font-medium text-gray-700">
                                                                        {mrin.mrinNumber}
                                                                    </td>

                                                                    {/* MRIN Approved */}
                                                                    <td className="px-4 py-3 text-center">
                                                                        <StatusBadge
                                                                            status={
                                                                                mrin.isApproved
                                                                                    ? "Completed"
                                                                                    : "Pending"
                                                                            }
                                                                        />
                                                                    </td>

                                                                    {/* MRIN Proceed */}
                                                                    <td className="px-4 py-3 text-center">
                                                                        <StatusBadge
                                                                            status={
                                                                                mrin.isElligibleRouteCard
                                                                                    ? "Completed"
                                                                                    : "Pending"
                                                                            }
                                                                        />
                                                                    </td>

                                                                    {/* Route Card Production */}
                                                                    <td className="px-4 py-3 text-center">
                                                                        <StatusBadge
                                                                            status={
                                                                                mrin.productionFlow === "completed"
                                                                                    ? "Completed"
                                                                                    : "Pending"
                                                                            }
                                                                        />
                                                                    </td>

                                                                    {/* Route Card Testing */}
                                                                    <td className="px-4 py-3 text-center">
                                                                        <StatusBadge
                                                                            status={
                                                                                mrin.testingFlow === "completed"
                                                                                    ? "Completed"
                                                                                    : "Pending"
                                                                            }
                                                                        />
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        )
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="flex justify-end px-6 py-4 border-t bg-gray-50">
                            <button
                                onClick={() => setShowSOStatusModal(false)}
                                className="px-4 py-2 text-sm border rounded-md bg-white hover:bg-gray-100"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SalesOrder;
