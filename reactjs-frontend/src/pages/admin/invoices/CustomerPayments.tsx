import InvoiceStatusBadge from "@components/admin/InvoiceStatusBadge";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import Constants from "@constants/api";
import type { RootState } from "@store/index";
import axios from "axios";
import { BadgeDollarSignIcon, CalendarIcon, DownloadIcon, HistoryIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import InvoicePaymentModal from "./InvoicePaymentModal";
import type { InvoicePaymentDetails } from "@models/invoice-payment";
import { hasPermission } from "@utils/hasPermission";
import type { PermissionAction } from "@models/permissions";
import useDateFormatter from "@hooks/useDateFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import NoRecords from "@components/admin/NoRecords";
import { subMonths, format as formatDateFn } from 'date-fns';
import CustomerPaymentHistoryModal from "./CustomerPaymentHistoryModal";

interface Invoice {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string | null;
    referenceNo: string;
    name: string;
    status: string;
    createdAt: string;
    paymentTerms: string;
    taxableAmount: number;
    totalDiscount: number;
    vat: number;
    TotalAmount: number;
    totalPaid: number | null;
    payment_method: string;
    billFrom: string;
    billTo: {
        id: string;
        name: string;
        email: string;
        phone: string;
        image: string | null;
        billingAddress?: {
            name: string;
            addressLine1: string;
            addressLine2: string;
            city: string;
            state: string;
            country: string;
            pincode: string;
        }
    };
    notes: string;
    sign_type: string;
    signature?: {
        id: string;
        name: string;

    };
    createdBy?: {
        id: string;
        name: string;
    };
    updatedBy?: {
        id: string;
        name: string;
    };
    currency?: any;
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const CustomerPayments: React.FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];

    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();

    const [invoices, setInvoices] = useState<Invoice[]>([]);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    const [searchParams, setSearchParams] = useSearchParams();
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [itemForPayment, setItemForPayment] = useState<InvoicePaymentDetails | null>(null);

    // Add state for history modal
    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [selectedInvoiceForHistory, setSelectedInvoiceForHistory] = useState<Invoice | null>(null);

    const search = searchParams.get('search') || '';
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

    const handleSearch = (value: string) => {
        setSearchParams({
            search: value,
            limit: String(limit),
            page: String(page),
            startDate,
            endDate
        });
    }

    const handlePageLengthChange = (value: number) => {
        setSearchParams({
            search,
            limit: String(value),
            page: String(page),
            startDate,
            endDate
        });
    }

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

    const fetchInvoices = async () => {
        try {
            setIsLoading(true);
            let params: any = { search, limit, page }

            if (startDate) {
                params.startDate = startDate;
            }
            if (endDate) {
                params.endDate = endDate;
            }

            const response = await axios.get(Constants.GET_ALL_INVOICES_FOR_PAYMENT_URL, {
                params,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            let data = response.data.data;
            if (data.invoices.length > 0) {
                setInvoices(data.invoices);
            } else {
                setInvoices([]);
            }

            if (data.pagination) {
                setPagination(data.pagination);
            }

        } catch (error) {
            console.error("Error fetching invoices:", error);
        } finally {
            setIsLoading(false);
        }
    }

    useEffect(() => {
        fetchInvoices();
    }, [search, limit, page, token, startDate, endDate]);

    const handlePageChange = (page: number) => {
        setSearchParams({
            search: search || '',
            limit: limit ? String(limit) : '10',
            page: String(page)
        });
    }

    // Add handler for history click
    const handleHistoryClick = (invoice: Invoice) => {
        setSelectedInvoiceForHistory(invoice);
        setShowHistoryModal(true);
    };


    const restrictedActions = ['edit', 'delete'];
    const getTableActions = (item: Invoice) => {
        const actions = [
            {
                label: 'Payment',
                icon: <BadgeDollarSignIcon size={14} />,
                onClick: () => handlePaymentClick(item),
                hideWhen: ['PAID', 'DRAFT', 'CANCELLED']
            },
            {
                label: 'History',
                icon: <HistoryIcon size={14} />,
                onClick: () => handleHistoryClick(item),
            },
        ];

        return actions.filter((action) => {
            const actionLabel = action.label.toLowerCase();

            // Always show history button
            if (actionLabel === 'history') {
                return true;
            }

            //Hide if status matches
            if (action.hideWhen?.includes(item.status)) {
                return false;
            }

            //If restricted action, check permission
            if (restrictedActions.includes(actionLabel)) {
                const permissionAction: PermissionAction =
                    actionLabel === 'delete' ? 'delete' : 'edit';
                return hasPermission(permissions, 'invoices', permissionAction);
            }

            //Otherwise always allow
            return true;
        });
    };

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
            link.href = `${Constants.GET_INVOICE_DOWNLOAD_REPORT_URL}?${params.toString()}`;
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

    const handlePaymentClick = async (item: Invoice) => {
        try {
            const response = await axios.get(`${Constants.GET_INVOICE_PAYMENT_DETAILS_WITH_VOUCHER_URL}/${item.id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (response.data.data) {
                setIsPaymentModalOpen(true);
                setItemForPayment(response.data.data);
            }
        } catch (error) {
            console.error('Failed to delete invoice:', error);
        }
    }

    const tableHeaders = [
        "#",
        "Invoice ID",
        "Customer",
        "Amount",
        "Paid",
        "Created By",
        // "Updated By", 
        "Created On",
        "Status",
        "Actions"
    ]

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Customer Payment</h1>
                {/* <div className='flex items-center gap-3'>
                    {hasPermission(permissions, 'purchase-list', 'create') &&
                        <button
                            onClick={() => setShowInlineConfirm(prev => !prev)}
                            className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                            <DownloadIcon size={14} /> Download Report
                        </button>
                    }
                </div> */}
            </div>

            {/* Search Input & PageLength */}
            <div className="flex justify-between items-center mb-4">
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
            {/* Invoice Table */}
            <Table headers={tableHeaders}>
                {!isLoading && invoices && invoices.map((invoice, index) => (
                    <TableRow
                        key={invoice.id}
                        index={(page - 1) * limit + index + 1}
                        row={invoice}
                        columns={[
                            <a href={`/admin/view-invoice/${invoice.id}`} className="text-indigo-600 cursor-pointer" target="_blank">{invoice.invoiceNumber}</a>,
                            <ProfileCard
                                imageUrl={invoice.billTo?.image}
                                name={invoice.billTo?.name}
                                email={invoice.billTo?.email}
                            />,
                            <span className="font-semibold text-gray-600">{invoice?.currency?.symbol}{format(invoice.TotalAmount || 0)}</span>,
                            <span className="font-semibold text-gray-600">{invoice?.currency?.symbol}{format(invoice.totalPaid as number) ?? "0"}</span>,
                            <span className="font-semibold text-gray-600">{invoice.createdBy ? invoice.createdBy.name : '-'}</span>,
                            // <span className="font-semibold text-gray-600">{invoice.updatedBy ? invoice.updatedBy.name : '-'}</span>,
                            <span className="font-semibold text-gray-600">{formatDate(invoice.createdAt as string, systemSettings?.dateFormat.format || 'd-m-Y')}</span>,
                            <InvoiceStatusBadge status={invoice.status} />,
                        ]}
                        actions={getTableActions(invoice)}
                    />
                ))}
                {!isLoading && invoices.length === 0 && (
                    <NoRecords message="No records found" colSpan={10} />
                )}

                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={10}>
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

            {/* Payment ModalComponent */}
            {itemForPayment &&
                <InvoicePaymentModal
                    isOpen={isPaymentModalOpen}
                    onClose={() => setIsPaymentModalOpen(false)}
                    invoiceItem={itemForPayment as InvoicePaymentDetails}
                    onSuccess={() => fetchInvoices()}
                />
            }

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

            {/* Payment History Modal */}
            {showHistoryModal && selectedInvoiceForHistory && (
                <CustomerPaymentHistoryModal
                    isOpen={showHistoryModal}
                    onClose={() => {
                        setShowHistoryModal(false);
                        setSelectedInvoiceForHistory(null);
                    }}
                    invoiceId={selectedInvoiceForHistory.id}
                    invoiceNumber={selectedInvoiceForHistory.invoiceNumber}
                    customerName={selectedInvoiceForHistory.billTo?.name}
                />
            )}
        </div>
    );
};

export default CustomerPayments;