import type { FC } from "react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import Constants from "@constants/api";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import {
    CalendarIcon,
    CirclePlusIcon,
    DownloadIcon,
    Edit,
    LucideEye,
    // Trash2Icon 
} from "lucide-react";
import { hasPermission } from "@utils/hasPermission";
import StatusBadge from "@components/admin/StatusBadge";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import type { PermissionAction } from "@models/permissions";
import { subMonths, format as formatDateFn } from "date-fns";
import { toast } from "react-toastify";
import useDateFormatter from "@hooks/useDateFormatter";

interface EINItem {
    productId: string;
    partDescription: string;
    partNumber: string;
    customerName: string;
    requiredQty: number;
    issueQty: number;
    price: number;
    totalValue: number;
    status?: 'pending' | 'completed' | 'scrapped';
}

interface EIN {
    _id: string;
    einNumber: string;
    einDate: string;
    items: EINItem[];
    // status: string;
    createdByName?: string;
    updatedByName?: string;
    createdAt: string;
}

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const ExcessIssueList: FC = () => {

    const navigate = useNavigate();

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];

    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();

    const [isLoading, setIsLoading] = useState(false);
    const [eins, setEins] = useState<EIN[]>([]);

    const [pagination, setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1
    });

    const [searchParams, setSearchParams] = useSearchParams();

    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";
    const limit = Number(searchParams.get("limit") || 10);
    const page = Number(searchParams.get("page") || 1);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    // Date range parameters (default to last 1 month)
    const [startDate, setStartDate] = useState<string>(
        searchParams.get('startDate') || formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        searchParams.get('endDate') || formatDateFn(new Date(), 'yyyy-MM-dd')
    );

    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, pagination.total);

    const fetchEINs = async () => {
        try {

            setIsLoading(true);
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

            const response = await axios.get(Constants.GET_EXCESS_ISSUE_URL, {
                params,
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            const data = response?.data;

            setEins(data?.data || []);

            setPagination({
                total: data?.pagination?.total || 0,
                page: data?.pagination?.page || 1,
                limit: data?.pagination?.limit || 10,
                totalPages: data?.pagination?.pages || 1
            });

        } catch (error) {
            console.error("Error fetching EIN:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchEINs();
    }, [search, limit, page, status, startDate, endDate]);

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchParams({
            search: e.target.value,
            status,
            limit: String(limit),
            page: "1",
            startDate,
            endDate
        });
    };

    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSearchParams({
            search,
            status,
            limit: e.target.value,
            page: "1",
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

    const handleNewEINClick = () => {
        navigate("/admin/excess-issues/new");
    };

    // const handleDeleteEIN = async (id: string) => {
    //     if (!window.confirm("Are you sure you want to delete this EIN?")) return;
    //     try {

    //         await axios.delete(
    //             `${Constants.DELETE_EXCESS_ISSUE_URL}/${id}`,
    //             {
    //                 headers: {
    //                     Authorization: `Bearer ${token}`
    //                 }
    //             }
    //         );
    //         fetchEINs();
    //     } catch (error) {
    //         console.error("Error deleting EIN:", error);
    //     }
    // };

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
            link.href = `${Constants.GET_EIN_DOWNLOAD_REPORT_URL}?${params.toString()}`;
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

    const getEinStatus = (item: EIN) => {
        const statuses = item.items?.map(i => i.status);

        if (statuses.every(s => s === "completed")) return "completed";
        if (statuses.every(s => s === "scrapped")) return "scrapped";
        if (statuses.some(s => s === "pending")) return "pending";

        return "pending";
    };

    const restrictedActions = ['edit', 'delete'];

    const getTableActions = (item: EIN) => {

        const einStatus = getEinStatus(item);

        const tableActions = [
            {
                label: "View",
                icon: <LucideEye size={14} />,
                onClick: () => { navigate(`/admin/excess-issues/view/${item._id}`); },
                hide: ['pending', 'scrapped'].includes(einStatus)
            },
            {
                label: 'Edit',
                icon: <Edit size={14} />,
                onClick: () => { navigate(`/admin/excess-issues/edit/${item._id}`) },
                hide: ['completed', 'scrapped'].includes(einStatus)
            },
            // {
            //     label: 'Delete',
            //     icon: <Trash2Icon size={14} />,
            //     onClick: (item: EIN) => { handleDeleteEIN(item._id) },
            //     hide: ['completed', 'cancelled'].includes(item.status)
            // }
        ];

        return tableActions.filter((action) => {
            const actionLabel = action.label.toLowerCase();
            //hide if status matches
            if (action.hide) return false;
            //if action is in restrictedActions, hide if status matches
            if (restrictedActions.includes(actionLabel)) {
                const permissionAction: PermissionAction =
                    actionLabel === 'delete' ? 'delete' : 'edit';
                return hasPermission(permissions, 'excess-issue', permissionAction);
            }
            //else, return true
            return true;
        });
    };

    const tableHeader = [
        "#",
        "EIN Number",
        "EIN Date",
        "Items",
        "Total Value",
        "Created By",
        // "Updated By",
        "Status",
        "Actions"
    ];

    return (
        <div className="space-y-4">
            {/* HEADER */}
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">
                    Excess Issue Notes
                </h1>
                <div className='flex items-center gap-3'>
                    {hasPermission(permissions, 'excess-issue', 'view') &&
                        <button
                            onClick={() => setShowInlineConfirm(prev => !prev)}
                            className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                            <DownloadIcon size={14} /> Download Report
                        </button>
                    }
                    {hasPermission(permissions, "excess-issue", "create") &&
                        <button
                            onClick={handleNewEINClick}
                            className="bg-[#2baf5a] hover:bg-green-800 text-white px-3 py-1 rounded-md shadow flex items-center gap-2"
                        >
                            <CirclePlusIcon size={14} />
                            New Excess Issue Note
                        </button>
                    }
                </div>
            </div>

            {/* SEARCH + LIMIT */}
            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search EIN..."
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

                <div className="flex flex-row gap-2">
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
                        {[10, 25, 50].map((n) => (
                            <option key={n} value={n}>
                                {n} / page
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* TABLE */}
            <Table headers={tableHeader}>
                {eins?.map((item, index) => {
                    const totalValue = item.items?.reduce(
                        (sum, i) => sum + (i.totalValue || 0),
                        0
                    );
                    return (
                        <TableRow
                            key={item._id}
                            row={item}
                            index={(page - 1) * limit + index + 1}
                            columns={[
                                item.einNumber,
                                new Date(item.einDate).toLocaleDateString('en-GB'),
                                item.items?.length || 0,
                                format(totalValue),
                                item.createdByName ? item.createdByName : '-',
                                // item.updatedByName ? item.updatedByName : '-',
                                <StatusBadge status={getEinStatus(item)} />,

                            ]}
                            actions={getTableActions(item)}
                        />
                    );
                })}
                {!isLoading && eins.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
                            No Excess Issue Notes found
                        </td>
                    </tr>
                )}
                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={tableHeader.length}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            {/* PAGINATION */}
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
};

export default ExcessIssueList;