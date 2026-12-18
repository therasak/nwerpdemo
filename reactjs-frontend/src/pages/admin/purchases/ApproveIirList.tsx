import { useEffect, useState, type FC } from "react";
import {
    CalendarIcon,
    CheckCheck,
    // Trash2Icon 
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
import LoaderSpinner from "@components/admin/LoaderSpinner";
import StatusBadge from "@components/admin/StatusBadge";
import { subMonths, format as formatDateFn } from 'date-fns';

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

interface IIR {
    id: string;
    iirNumber: string;
    purchaseOrderId: string;
    createdBy: string;
    acceptedQty: number;
    rejectedQty: number;
    approvalStatus: string;
    lotStatus: string;
    iirDate: string;
    grn?: {
        id: string;
        grnNumber: string;
    };
    product?: {
        id: string;
        name: string;
    };
}

const ApproveIirList: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const navigate = useNavigate()

    // State for the list of iir orders and pagination
    const [iirs, setIirs] = useState<IIR[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    // Using URL search parameters to manage state for search, limit, and page
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    // const statusParam = searchParams.get('status') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isLoading, setIsLoading] = useState<boolean>(false);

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
            limit: String(limit),
            page: '1',
        });
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({
            search,
            limit: String(newLimit),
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
            // status: statusParam,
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
            // status: statusParam,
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
            // status: statusParam,
            limit: String(limit),
            page: '1',
            startDate: newStartDate,
            endDate: newEndDate
        });
    };

    // Fetch iirs whenever search, limit, or page changes
    useEffect(() => {
        fetchIirs(search, limit, page, startDate, endDate);
    }, [search, limit, page, startDate, endDate, token]);

    const fetchIirs = async (
        search?: string,
        limit?: number,
        page?: number,
        startDate?: string,
        endDate?: string,
    ) => {
        try {
            setIsLoading(true);

            const params: any = {
                search,
                limit,
                page,
            };

            if (startDate) {
                params.startDate = startDate;
            }

            if (endDate) {
                params.endDate = endDate;
            }

            const response = await axios.get(Constants.GET_IIR_PENDING_URL, {
                params,
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            setIirs(response.data.data.iirs || []);
            setPagination(
                response.data.data.pagination || {
                    total: 0,
                    page: 1,
                    limit: 10,
                    totalPages: 1,
                }
            );
        } catch (error) {
            console.error(error);
            toast.error("Failed to fetch IIRs");
        } finally {
            setIsLoading(false);
        }
    };

    const handleViewClick = (item: IIR) => {
        navigate(`/admin/iir-approve/approve/${item.grn?.id}?itemId=${item.product?.id}`);
    };

    const getTableActions = (iir: IIR) => [
        {
            label: "Approve",
            icon: <CheckCheck size={14}/>,
            onClick: () => handleViewClick(iir),
            className:
                "bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded",
        },
    ];

    const tableHeaders = [
        "#",
        "IIR No",
        "GRN No",
        "PO No",
        // "Product",
        "Prepared By",
        // "Lot Status",
        // "Accepted Qty",
        // "Rejected Qty",
        "Approval Status",
        "Date",
        "Actions",
    ];

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">IIR Approval</h1>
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
                    {/* <select
                        value={statusParam}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All Status</option>
                        <option value="new">New</option>
                        <option value="pending">Pending</option>
                        <option value="completed">Completed</option>
                    </select> */}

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
                {!isLoading && iirs && iirs.map((iir, index) => (
                    <TableRow
                        key={iir.id}
                        index={(page - 1) * limit + index + 1}
                        row={iir}
                        columns={[
                            <span className="text-indigo-600">{iir.iirNumber}</span>,

                            <span className="text-indigo-600">
                                {iir.grn?.grnNumber || "-"}
                            </span>,

                            <span>{iir.purchaseOrderId || "-"}</span>,

                            // <span>{iir.product?.name || "-"}</span>,

                            iir.createdBy || "-",

                            // <StatusBadge status={iir.lotStatus} />,

                            // iir.acceptedQty,

                            // iir.rejectedQty,

                            <StatusBadge status={iir.approvalStatus} />,

                            iir.iirDate,
                        ]}
                        actions={getTableActions(iir)}
                    />
                ))}

                {!isLoading && iirs.length === 0 && (
                    <tr>
                        <td colSpan={8} className="text-center py-4 text-gray-950  font-semibold">
                            No IIR found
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
        </div>
    );
}

export default ApproveIirList;