import type { FC } from "react";
import { useEffect, useState } from "react";
import {
    CalendarIcon, Edit,
    // Trash2Icon
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";

import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import Constants from "@constants/api";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import ProfileCard from "@components/admin/ProfileImage";
// import StatsCard from "@components/admin/StatsCard";
import StatusBadge from "@components/admin/StatusBadge";
import { subMonths, format as formatDateFn } from "date-fns";
import { hasPermission } from "@utils/hasPermission";
import type { PermissionAction } from "@models/permissions";

//    TYPES
interface Customer {
    id: string;
    name: string;
}

interface MRINItem {
    id: string;
    productId: string;
    name: string;
    description?: string;
    code?: string;
    customer?: string;
    remainingQty?: number;
}

interface MRIN {
    id: string;
    saleOrderNumber: string;
    saleOrderDate: string;
    mrinCompleted?: boolean;
    billTo?: {
        name?: string;
        code?: string;
        email?: string;
        image?: string;
    }
    items?: MRINItem[];

}

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

//    COMPONENT

const MRINList: FC = () => {
    const navigate = useNavigate();
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];

    const [showItemsModal, setShowItemsModal] = useState(false);
    const [_selectedMRIN, _setSelectedMRIN] = useState<MRIN | null>(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
    const [selectedSaleOrder, setSelectedSaleOrder] = useState<string>("");
    const [isDeleting, _setIsDeleting] = useState(false);
    const [isView, setIsView] = useState<boolean>(false);
    const [customerData, setCustomerData] = useState<Customer[]>([])
    const [_isLoading, setIsLoading] = useState<boolean>(false);
    const [pagination, setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1
    });

    const [searchParams, setSearchParams] = useSearchParams();

    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);

    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, pagination.total);
    const { token } = useSelector((state: RootState) => state.auth);

    const [saleOrders, setSaleOrders] = useState<MRIN[]>([])
    const [saleOrderItems, setSaleOrderItems] = useState<MRINItem[]>([])

    // Date range parameters (default to last 1 month)
    const [startDate, setStartDate] = useState<string>(
        searchParams.get('startDate') || formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        searchParams.get('endDate') || formatDateFn(new Date(), 'yyyy-MM-dd')
    );

    const fetchSaleOrders = async () => {
        try {
            setIsLoading(true);
            const params: any = { search, limit, page }

            if (startDate) {
                params.startDate = startDate
            }
            if (endDate) {
                params.endDate = endDate
            }

            const response = await axios.get(
                Constants.GET_ALL_SALEORDER_MRIN,
                {
                    params,
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            const data = response?.data?.data;
            console.log("SALE", data)

            setSaleOrders(response?.data?.data?.saleOrders)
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
        fetchSaleOrders();
    }, [search, limit, page, startDate, endDate]);


    // Handle function for view sales order items 
    const handleViewSalesItems = async (rowId: string) => {
        setShowItemsModal(true);
        setSelectedSaleOrder(rowId)

        try {
            const response = await axios.get(`${Constants.GET_SALEORDERITEM_BYID_MRIN}/${rowId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            setSaleOrderItems(response?.data?.data?.items)
            setCustomerData(response?.data?.data?.customer)
        } catch (err) {

        }

    }

    //    TABLE CONFIG

    const tableHeader = ["#", "Sale order Id", "Customer", "Date", 'Status', "Actions"];

    const tableActions = [
        {
            label: "Edit",
            icon: <Edit size={14} />,
            onClick: (row: MRIN) => {
                handleViewSalesItems(row.id);
            },
        },
    ];
    const restrictedActions = ['edit', 'delete'];
    const allowedActions = tableActions.filter((action) => {
        const actionKey = action.label.toLowerCase() as PermissionAction;

        if (!restrictedActions.includes(actionKey)) {
            return true;
        }

        return hasPermission(permissions, 'mrin-list', actionKey);
    });
    if (allowedActions.length === 0) {
        tableHeader.pop();
    }

    //    HANDLERS
    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSearchParams({
            search,
            limit: e.target.value,
            page: '1',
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


    const handlePageChange = (newPage: number) => {
        setSearchParams({
            search,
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
            limit: String(limit),
            page: '1',
            startDate: newStartDate,
            endDate: newEndDate
        });
    };


    const confirmDelete = async () => {
        // if (!itemToDelete) return;

        // try {
        //     setIsDeleting(true);
        //     await axios.delete(
        //         `${Constants.DELETE_INSTRUMENT_URL}/${itemToDelete._id}`,
        //         {headers: {Authorization: `Bearer ${token}`}}
        //     );

        //     toast.success("Instrument deleted");
        //     fetchInstruments();
        //     setDeleteModalOpen(false);
        // } catch {
        //     toast.error("Delete failed");
        // } finally {
        //     setIsDeleting(false);
        // }
    };

    /* =======================
       JSX
    ======================= */


    // console.log("sales ord", saleOrders)

    return (
        <div className="space-y-4">
            {/* HEADER */}
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">
                    Material Request / Issue Note
                </h1>
            </div>

            {/* SEARCH + LIMIT */}
            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search MRIN..."
                    value={search}
                    onChange={handleSearchChange}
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

                <select
                    value={limit}
                    onChange={handleLimitChange}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                >
                    {[10, 25, 50].map((n) => (
                        <option key={n} value={n} >
                            {n} / page
                        </option>
                    ))}
                </select>
            </div>

            {/* TABLE */}
            <Table headers={tableHeader}>
                {saleOrders?.map((item, index) => (
                    <TableRow
                        key={item.id}
                        row={item}
                        index={(page - 1) * limit + index + 1}
                        columns={[item.saleOrderNumber,
                        <ProfileCard
                            // imageUrl={item.billTo?.image || undefined}
                            name={item.billTo?.code || ''}
                            // email={item.billTo?.email || ''}
                        />
                            , item.saleOrderDate,
                        <StatusBadge status={item.mrinCompleted ? "completed" : "pending"} />
                        ]}
                        actions={allowedActions.length > 0 ? allowedActions : undefined}
                    />
                ))}

                {saleOrders.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
                            No MRIN found
                        </td>
                    </tr>
                )}
            </Table>

            {/* SELECT ITEM MODAL */}

            {showItemsModal && (
                <>
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 z-40 h-screen bg-black/50 backdrop-blur-sm transition-opacity"
                        onClick={() => setShowItemsModal(false)}
                    />

                    {/* Modal */}
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        <div
                            className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-gray-200 animate-[fadeIn_.2s_ease]"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Header */}
                            <div className="flex items-center justify-between px-6 py-4 border-b bg-gray-50 rounded-t-xl">
                                <h2 className="text-lg font-semibold text-gray-700">
                                    Select MRIN Item
                                </h2>

                                <button
                                    onClick={() => {
                                        setShowItemsModal(false)
                                        setIsView(false)
                                    }}
                                    className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-gray-200 text-gray-500 transition"
                                >
                                    ✕
                                </button>
                            </div>

                            {/* Body */}
                            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-3">
                                {saleOrderItems?.length ? (
                                    saleOrderItems.map((itm) => (
                                        <div
                                            key={itm.id}
                                            className="flex items-center justify-between p-4 border rounded-lg hover:shadow-md hover:border-gray-300 transition bg-white"
                                        >
                                            {/* Left Info */}
                                            <div>
                                                <p className="font-semibold text-gray-800">
                                                    {itm.name}
                                                </p>

                                                <p className="text-sm text-gray-500">
                                                    Code: {itm.code}
                                                </p>
                                            </div>

                                            {/* Status */}
                                            <StatusBadge
                                                status={
                                                    itm.remainingQty === 0
                                                        ? "completed"
                                                        : "pending"
                                                }
                                            />

                                            {/* Action */}
                                            <button
                                                onClick={() => {
                                                    isView
                                                        ? navigate(
                                                            `/admin/mrin-list/view/${itm.productId}`,
                                                            { state: { item: itm } }
                                                        )
                                                        : navigate(
                                                            `/admin/mrin-list/edit/${itm.productId}`,
                                                            {
                                                                state: {
                                                                    customerData,
                                                                    saleOrderNumber: selectedSaleOrder
                                                                }
                                                            }
                                                        )

                                                    setShowItemsModal(false)
                                                }}
                                                className="px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition"
                                            >
                                                {isView ? "View" : "Edit"}
                                            </button>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-center text-gray-400 py-6">
                                        No items found
                                    </p>
                                )}
                            </div>

                            {/* Footer */}
                            <div className="flex justify-end px-6 py-4 border-t bg-gray-50 rounded-b-xl">
                                <button
                                    onClick={() => {
                                        setShowItemsModal(false)
                                        setIsView(false)
                                    }}
                                    className="px-4 py-2 text-sm font-medium text-gray-600 border rounded-md hover:bg-gray-100 transition"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </>
            )}


            <DeleteConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Delete Instrument"
                message="Are you sure you want to delete this instrument?"
            />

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
        </div>
    );
};

export default MRINList;
