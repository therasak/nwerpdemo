import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
// import InvoiceStatusBadge from "@components/admin/InvoiceStatusBadge";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import Constants from "@constants/api";
import type { RootState } from "@store/index";
import axios from "axios";
import {
    AlertTriangle,
    // BadgeDollarSignIcon,
    CalendarIcon,
    CirclePlusIcon,
    DownloadIcon,
    // Edit,
    LucideEye,
    MailIcon,
    TruckIcon,
    Trash2Icon
} from "lucide-react";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
// import InvoicePaymentModal from "./InvoicePaymentModal";
// import type { InvoicePaymentDetails } from "@models/invoice-payment";
import { hasPermission } from "@utils/hasPermission";
import type { PermissionAction } from "@models/permissions";
import useDateFormatter from "@hooks/useDateFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import NoRecords from "@components/admin/NoRecords";
import { subMonths, format as formatDateFn } from 'date-fns';
import EwayBillModal from "./EwayBillModal";
import SmartDropdown from "@components/admin/SmartDropdown";
import { useDebounce } from "@hooks/useDebounce";

interface CustomerOption {
    id: string;
    name: string;
    subLabel?: string;
}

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
    isEligibleEWB?: boolean;
    ewayBill?: {
        ewayBillNumber: string;
        status: 'ACT' | 'CNL';
        validUpto?: string | null;
    } | null;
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

const InvoiceList: React.FC = () => {
    const navigate = useNavigate();
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];

    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();

    const [invoices, setInvoices] = useState<Invoice[]>([]);

    const [itemToDelete, setItemToDelete] = useState<Invoice | null>(null);
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);

    const [itemForEwayBill, setItemForEwayBill] = useState<Invoice | null>(null);
    const [showEwayBillModal, setShowEwayBillModal] = useState<boolean>(false);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);

    const [searchParams, setSearchParams] = useSearchParams();
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    // const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    // const [itemForPayment, setItemForPayment] = useState<InvoicePaymentDetails | null>(null);

    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const customerId = searchParams.get('customer') || '';

    // Customer filter
    const [customerOptions, setCustomerOptions] = useState<CustomerOption[]>([]);
    const [customerSearchKeyword, setCustomerSearchKeyword] = useState('');
    const debouncedCustomerSearchKeyword = useDebounce(customerSearchKeyword, 500);
    const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);

    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const [nextInvoiceNo, setNextInvoiceNo] = useState<string>("");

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
        if (token) {
            fetchCurrencyStatus();
        }
    }, [token]);

    const handleNewInvoiceClick = () => {
        if (!nextInvoiceNo) {
            toast.warning("Something went wrong. Please refresh the page.");
            return;
        }
        sessionStorage.setItem("nextInvoiceNo", nextInvoiceNo);
        navigate("/admin/invoices/create-invoice");
    }

    // Update some URL filters while keeping the rest (empty values are dropped)
    const updateParams = (changes: Record<string, string>) => {
        const next: Record<string, string> = {
            search,
            limit: String(limit),
            page: String(page),
            startDate,
            endDate,
            customer: customerId,
            ...changes
        };
        setSearchParams(Object.fromEntries(Object.entries(next).filter(([, value]) => value !== '')));
    }

    const handleSearch = (value: string) => {
        updateParams({ search: value, page: '1' });
    }

    const handlePageLengthChange = (value: number) => {
        updateParams({ limit: String(value), page: '1' });
    }

    const handleSelectedCustomer = (item: CustomerOption | null) => {
        setSelectedCustomer(item);
        updateParams({ customer: item?.id ?? '', page: '1' });
    }

    // Handler for date range changes
    const handleStartDateChange = (date: string) => {
        setStartDate(date);
        updateParams({ startDate: date, page: '1' });
    };
    const handleEndDateChange = (date: string) => {
        setEndDate(date);
        updateParams({ endDate: date, page: '1' });
    };

    // Handler to reset date range to last 1 month
    const handleLastMonthClick = () => {
        const newStartDate = formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd');
        const newEndDate = formatDateFn(new Date(), 'yyyy-MM-dd');
        setStartDate(newStartDate);
        setEndDate(newEndDate);
        updateParams({ startDate: newStartDate, endDate: newEndDate, page: '1' });
    };

    useEffect(() => {
        const fetchCustomers = async () => {
            try {
                const response = await axios.get(Constants.GET_CUSTOMERS_WITH_SEARCH_URL, {
                    params: { search: debouncedCustomerSearchKeyword },
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const customers = response.data.data?.customers ?? [];
                const options: CustomerOption[] = customers.map((customer: { id: string; name: string; code?: string; email?: string }) => ({
                    id: customer.id,
                    name: customer.name,
                    subLabel: customer.code || customer.email || undefined
                }));
                setCustomerOptions(options);
            } catch (error) {
                console.error('Error fetching customers:', error);
            }
        }
        if (token) {
            fetchCustomers();
        }
    }, [debouncedCustomerSearchKeyword, token]);

    // Keep the dropdown in sync with ?customer=<id> (page refresh, browser back/forward)
    useEffect(() => {
        if (!customerId) {
            setSelectedCustomer(null);
        } else if (selectedCustomer?.id !== customerId) {
            const match = customerOptions.find((option) => option.id === customerId);
            if (match) setSelectedCustomer(match);
        }
    }, [customerId, customerOptions]);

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
            if (customerId) {
                params.billTo = customerId;
            }

            const response = await axios.get(Constants.GET_INVOICES_FOR_LIST_URL, {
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
            if (data.nextInvoiceNumber) {
                setNextInvoiceNo(data.nextInvoiceNumber);
            }
        } catch (error) {
            console.error("Error fetching invoices:", error);
        } finally {
            setIsLoading(false);
        }
    }

    useEffect(() => {
        fetchInvoices();
    }, [search, limit, page, token, startDate, endDate, customerId]);

    const handlePageChange = (page: number) => {
        updateParams({ page: String(page) });
    }

    const handleSendMailClick = (item: Invoice) => {
        navigate(`/admin/invoices/email/${item.id}`);
    }

    const restrictedActions = ['edit', 'delete'];
    const getTableActions = (item: Invoice) => {
        const actions = [
            // {
            //     label: 'Payment',
            //     icon: <BadgeDollarSignIcon size={14} />,
            //     onClick: () => handlePaymentClick(item),
            //     hideWhen: ['PAID', 'DRAFT', 'CANCELLED']
            // },
            {
                label: 'Send Email',
                icon: <MailIcon size={14} />,
                onClick: () => handleSendMailClick(item),
                hideWhen: ['PAID', 'PARTIALLY_PAID', 'SENT']
            },
            {
                label: 'View',
                icon: <LucideEye size={14} />,
                onClick: () => handleViewClick(item),
            },
            {
                label: 'Generate E-Way Bill',
                icon: <TruckIcon size={14} />,
                onClick: () => handleGenerateEwayBillClick(item),
                // hideWhen: ['DRAFT', 'CANCELLED'],
                hide: !(item.isEligibleEWB ?? (item.TotalAmount || 0) >= 50000)
            },
            // {
            //     label: 'Edit',
            //     icon: <Edit size={14} />,
            //     onClick: () => handleEditClick(item),
            //     hideWhen: ['PAID', 'PARTIALLY_PAID', 'SENT']
            // },
            {
                label: 'Delete',
                icon: <Trash2Icon size={14} />,
                onClick: () => handleDeleteClick(item),
                hideWhen: ['PAID', 'PARTIALLY_PAID', 'SENT']
            }
        ];

        return actions.filter((action) => {
            const actionLabel = action.label.toLowerCase();

            //Hide if explicitly flagged
            if (action.hide) {
                return false;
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

    const handleViewClick = (item: Invoice) => {
        navigate(`/admin/view-invoice/${item.id}`);
    }

    // const handleEditClick = (item: Invoice) => {
    //     navigate(`/admin/invoices/edit-invoice/${item.id}`);
    // }

    const handleDeleteClick = (item: Invoice) => {
        setItemToDelete(item);
        setShowDeleteModal(true);
    }

    const handleGenerateEwayBillClick = (item: Invoice) => {
        setItemForEwayBill(item);
        setShowEwayBillModal(true);
    }

    const handleDownloadReport = async () => {
        try {
            setIsDownloading(true);

            // Build query params (same as fetch but without pagination)
            const params = new URLSearchParams({
                ...(search && { search }),
                ...(customerId && { billTo: customerId }),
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

    // const handlePaymentClick = async (item: Invoice) => {
    //     try {
    //         const response = await axios.get(`${Constants.FETCH_INVOICE_PAYMENT_DETAILS_URL}/${item.id}`, {
    //             headers: { Authorization: `Bearer ${token}` }
    //         });
    //         if (response.data.data) {
    //             setIsPaymentModalOpen(true);
    //             setItemForPayment(response.data.data);
    //         }
    //     } catch (error) {
    //         console.error('Failed to delete invoice:', error);
    //     }
    // }

    const confirmDelete = async () => {
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_INVOICE_URL}/${itemToDelete?.id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Invoice deleted successfully');
            setShowDeleteModal(false);
            await fetchInvoices();
        } catch (error) {
            console.error('Failed to delete invoice:', error);
        } finally {
            setIsDeleting(false);
        }
    };

    const tableHeaders = [
        "#",
        "Invoice ID",
        "Customer",
        "Amount",
        // "Paid",
        "Created By",
        // "Updated By",
        "Created On",
        // "Status",
        "E-Way Bill",
        "Actions"
    ]

    // Eligibility mirrors the backend's own check (isEligibleEWB, falling
    // back to the ₹50,000 threshold if that flag isn't present).
    const isEwbEligible = (invoice: Invoice) => invoice.isEligibleEWB ?? (invoice.TotalAmount || 0) >= 50000;

    const renderEwayBillCell = (invoice: Invoice) => {
        if (!isEwbEligible(invoice)) {
            return <span className="text-xs font-medium text-gray-400">N/A</span>;
        }

        if (!invoice.ewayBill) {
            return (
                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">
                    Not Generated
                </span>
            );
        }

        const isActive = invoice.ewayBill.status === 'ACT';
        return (
            <div className="flex flex-col gap-0.5">
                <span className={`inline-flex w-fit items-center px-2 py-1 rounded-full text-xs font-semibold ${isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {isActive ? 'Active' : 'Cancelled'}
                </span>
                <span className="text-xs text-gray-500">{invoice.ewayBill.ewayBillNumber}</span>
            </div>
        );
    };

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Invoices</h1>
                <div className='flex items-center gap-3'>
                    {hasPermission(permissions, 'purchase-list', 'create') &&
                        <button
                            onClick={() => setShowInlineConfirm(prev => !prev)}
                            className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                            <DownloadIcon size={14} /> Download Report
                        </button>
                    }
                    {hasPermission(permissions, 'invoices', 'create') && isCurrencyUpToDate && (
                        <button
                            onClick={handleNewInvoiceClick}
                            className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                            <CirclePlusIcon size={14} /> New Invoice
                        </button>
                    )}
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
                            Please update the currency exchange rates before creating a new Purchase Order.
                        </p>
                    </div>
                </div>
            )}

            {/* Search Input & PageLength */}
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                <input
                    type="text"
                    placeholder="Search..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                />

                {/* Customer Filter */}
                <div className="w-full md:w-64 -mt-1">
                    <SmartDropdown
                        items={customerOptions}
                        placeholder="All customers"
                        value={customerSearchKeyword}
                        onChange={(keyword) => setCustomerSearchKeyword(keyword)}
                        onSelect={(item) => handleSelectedCustomer(item as CustomerOption | null)}
                        selectedItem={selectedCustomer}
                    />
                </div>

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
                            // <span className="font-semibold text-gray-600">{format(invoice.totalPaid as number) ?? "0"}</span>,
                            <span className="font-semibold text-gray-600">{invoice.createdBy ? invoice.createdBy.name : '-'}</span>,
                            // <span className="font-semibold text-gray-600">{invoice.updatedBy ? invoice.updatedBy.name : '-'}</span>,
                            <span className="font-semibold text-gray-600">{formatDate(invoice.createdAt as string, systemSettings?.dateFormat.format || 'd-m-Y')}</span>,
                            // <InvoiceStatusBadge status={invoice.status} />,
                            renderEwayBillCell(invoice),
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
            {/* Delete Invoice */}
            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Confirm Deletion"
                message="Are you sure you want to delete this invoice?"
            >
            </DeleteConfirmationModal>

            {/* Generate E-Way Bill Modal */}
            {itemForEwayBill && (
                <EwayBillModal
                    isOpen={showEwayBillModal}
                    onClose={() => setShowEwayBillModal(false)}
                    invoiceId={itemForEwayBill.id}
                    invoiceNumber={itemForEwayBill.invoiceNumber}
                    totalAmount={itemForEwayBill.TotalAmount}
                    onSuccess={() => fetchInvoices()}
                />
            )}

            {/* Payment ModalComponent */}
            {/* {
                itemForPayment && <InvoicePaymentModal
                    isOpen={isPaymentModalOpen}
                    onClose={() => setIsPaymentModalOpen(false)}
                    invoiceItem={itemForPayment as InvoicePaymentDetails}
                    onSuccess={() => fetchInvoices()}
                />
            } */}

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
                                {selectedCustomer && (
                                    <p>
                                        <span className="font-medium">Customer:</span>{" "}
                                        {selectedCustomer.name}
                                    </p>
                                )}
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

export default InvoiceList;