import { useEffect, useState, type FC } from "react";
import { CalendarIcon, DownloadIcon, Edit, EyeIcon, Trash2Icon } from "lucide-react";
import Table from "@components/admin/Table";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import Constants from "@constants/api";
import TableRow from "@components/admin/TableRow";
import { toast } from "react-toastify";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import { hasPermission } from "@utils/hasPermission";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { subMonths, format as formatDateFn } from "date-fns";

// One row per GRN created (GET /admin/grn-list)
interface GrnRow {
    id: string;
    grnNumber: string;
    grnDate: string;
    purchaseId: string;
    purchaseNumber: string | null;
    purchaseOrderId: string | null;
    invoiceNumber: string | null;
    totalAmount: number;
    itemsCount: number;
    grnApproval: boolean;
    hasIIR: boolean;
    billTo?: {
        id: string;
        supplier_name: string;
        supplier_email: string;
        supplier_phone: string;
        profileImage: string;
    } | null;
    currency?: {
        id: string;
        name: string;
        symbol: string;
    } | null;
    createdAt: string;
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const GrnList: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const navigate = useNavigate();
    const dateFormat = systemSettings?.dateFormat?.format || 'd-m-Y';

    const [grns, setGrns] = useState<GrnRow[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const [isLoading, setIsLoading] = useState<boolean>(false);

    // GRN Delete
    const [grnToDelete, setGrnToDelete] = useState<GrnRow | null>(null);
    const [isDeletingGrn, setIsDeletingGrn] = useState<boolean>(false);

    // Download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    // URL search parameters: search, approval, limit, page
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const approval = searchParams.get('approval') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();

    // Date range parameters (default to last 1 month, on GRN date)
    const [startDate, setStartDate] = useState<string>(
        searchParams.get('startDate') || formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        searchParams.get('endDate') || formatDateFn(new Date(), 'yyyy-MM-dd')
    );

    const updateParams = (changes: Record<string, string>) => {
        const next: Record<string, string> = {
            search,
            approval,
            limit: String(limit),
            page: '1',
            startDate,
            endDate,
            ...changes,
        };
        // Keep the URL tidy: drop empty values
        Object.keys(next).forEach((key) => { if (!next[key]) delete next[key]; });
        setSearchParams(next);
    };

    // Searching looks across all dates, like the previous GRN page
    const handleSearch = (keyword: string) => {
        setStartDate('');
        setEndDate('');
        updateParams({ search: keyword, startDate: '', endDate: '' });
    };

    const handleApprovalChange = (value: string) => updateParams({ approval: value });
    const handlePageLengthChange = (newLimit: number) => updateParams({ limit: String(newLimit) });
    const handlePageChange = (newPage: number) => updateParams({ page: String(newPage) });

    const handleStartDateChange = (date: string) => {
        setStartDate(date);
        updateParams({ startDate: date });
    };
    const handleEndDateChange = (date: string) => {
        setEndDate(date);
        updateParams({ endDate: date });
    };

    const handleLastMonthClick = () => {
        const newStartDate = formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd');
        const newEndDate = formatDateFn(new Date(), 'yyyy-MM-dd');
        setStartDate(newStartDate);
        setEndDate(newEndDate);
        updateParams({ startDate: newStartDate, endDate: newEndDate });
    };

    const fetchGrns = async () => {
        if (!token) return;
        try {
            setIsLoading(true);
            const params: Record<string, string | number> = { search, limit, page };
            if (approval) params.approval = approval;
            if (startDate) params.startDate = startDate;
            if (endDate) params.endDate = endDate;

            const response = await axios.get(Constants.GET_ALL_GRN_LIST, {
                params,
                headers: { Authorization: `Bearer ${token}` }
            });

            setGrns(response.data.data?.grns ?? []);
            setPagination(response.data.data?.pagination ?? { total: 0, page: 1, limit: 10, totalPages: 1 });
        } catch (error) {
            console.error('Error fetching GRNs:', error);
            toast.error('Failed to fetch GRNs.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchGrns();
    }, [search, approval, limit, page, startDate, endDate, token]);

    const confirmGrnDelete = async () => {
        if (!grnToDelete) return;
        try {
            setIsDeletingGrn(true);
            await axios.delete(`${Constants.DELETE_GRN_URL}/${grnToDelete.id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('GRN deleted successfully');
            setGrnToDelete(null);
            fetchGrns();
        } catch (error: any) {
            console.error('Failed to delete GRN:', error);
            toast.error(error?.response?.data?.message || 'Failed to delete GRN.');
        } finally {
            setIsDeletingGrn(false);
        }
    };

    // Same rules as the old GRN history modal: no edit once approved or inspected, no delete once inspected
    const getTableActions = (grn: GrnRow) => [
        {
            label: 'View',
            icon: <EyeIcon size={14} />,
            onClick: (item: GrnRow) => navigate(`/admin/grn/view/${item.id}`),
            show: true,
        },
        {
            label: 'Edit',
            icon: <Edit size={14} />,
            onClick: (item: GrnRow) => navigate(`/admin/grn/edit/${item.id}`),
            show: !grn.hasIIR && !grn.grnApproval && hasPermission(permissions, 'grn-list', 'edit'),
        },
        {
            label: 'Delete',
            icon: <Trash2Icon size={14} />,
            onClick: (item: GrnRow) => setGrnToDelete(item),
            show: !grn.hasIIR && hasPermission(permissions, 'grn-list', 'delete'),
        },
    ].filter((action) => action.show);

    const handleDownloadReport = () => {
        try {
            setIsDownloading(true);
            const params = new URLSearchParams({
                ...(search && { search }),
                ...(approval && { approval }),
                ...(startDate && { startDate }),
                ...(endDate && { endDate }),
            });

            const link = document.createElement('a');
            link.href = `${Constants.GET_GRN_DOWNLOAD_REPORT_URL}?${params.toString()}`;
            link.setAttribute('download', '');
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            toast.success('Report download started');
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
        "GRN Number",
        "GRN Date",
        "Purchase Number",
        "Invoice Number",
        "Supplier",
        "Amount",
        "Approval",
        "Action"
    ];

    const from = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">GRN</h1>
                {hasPermission(permissions, 'grn-list', 'view') &&
                    <button
                        onClick={() => setShowInlineConfirm(prev => !prev)}
                        className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <DownloadIcon size={14} /> Download Report
                    </button>
                }
            </div>

            {/* Search, Date Range, Approval & PageLength */}
            <div className="flex justify-between items-center">
                <input
                    type="text"
                    placeholder="Search GRN, PO, invoice, supplier..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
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
                        value={approval}
                        onChange={(e) => handleApprovalChange(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All GRNs</option>
                        <option value="pending">Pending Approval</option>
                        <option value="approved">Approved</option>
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
                {!isLoading && grns.map((grn, index) => (
                    <TableRow
                        key={grn.id}
                        index={(page - 1) * limit + index + 1}
                        row={grn}
                        columns={[
                            <span className="inline-flex items-center gap-2">
                                <span className="text-indigo-600">{grn.grnNumber}</span>
                                {grn.hasIIR && (
                                    <span className="whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium bg-red-100 text-red-800">
                                        IIR Done
                                    </span>
                                )}
                            </span>,
                            formatDate(grn.grnDate, dateFormat),
                            grn.purchaseNumber || grn.purchaseOrderId || '-',
                            grn.invoiceNumber || '-',
                            <ProfileCard
                                imageUrl={grn.billTo?.profileImage}
                                name={grn.billTo?.supplier_name || ''}
                            />,
                            `${grn.currency?.symbol ?? ''}${format(grn.totalAmount || 0)}`,
                            grn.grnApproval ? (
                                <span className="inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium bg-green-100 text-green-700">
                                    Approved
                                </span>
                            ) : (
                                <span className="inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium bg-yellow-100 text-yellow-700">
                                    Pending Approval
                                </span>
                            ),
                        ]}
                        actions={getTableActions(grn)}
                    />
                ))}

                {!isLoading && grns.length === 0 && (
                    <tr>
                        <td colSpan={tableHeaders.length} className="text-center py-4 text-gray-950  font-semibold">
                            No GRNs found
                        </td>
                    </tr>
                )}

                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={tableHeaders.length}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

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
                open={!!grnToDelete}
                onClose={() => !isDeletingGrn && setGrnToDelete(null)}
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
                        This action cannot be undone. The purchase will go back to pending for these quantities.
                    </p>
                </DialogContent>

                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button
                        onClick={() => setGrnToDelete(null)}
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
            {showInlineConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                    <div
                        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                        onClick={() => setShowInlineConfirm(false)}
                    />
                    <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md p-5 z-10">
                        <h2 className="text-lg font-semibold text-gray-900 mb-4">
                            Download Report
                        </h2>

                        <p className="text-sm text-gray-600 mb-1">
                            Are you sure you want to download the GRN report for this date range?
                        </p>
                        <div className="flex justify-center items-center gap-6 text-sm text-gray-800 mb-6">
                            <p>
                                <span className="font-medium">From:</span>{" "}
                                {startDate ? formatDate(startDate, dateFormat) : 'All dates'}
                            </p>
                            <p>
                                <span className="font-medium">To:</span>{" "}
                                {endDate ? formatDate(endDate, dateFormat) : 'Today'}
                            </p>
                        </div>
                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => setShowInlineConfirm(false)}
                                className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDownloadReport}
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
    );
}

export default GrnList;
