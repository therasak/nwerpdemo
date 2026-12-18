import { CirclePlusIcon, DownloadIcon, Edit, Trash2Icon } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Table from "@components/admin/Table";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import Constants from "@constants/api";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import axios from "axios";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import { hasPermission } from "@utils/hasPermission";
import type { PermissionAction } from "@models/permissions";
import useDateFormatter from "@hooks/useDateFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import ProfileCard from "@components/admin/ProfileImage";
// import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import NoRecords from "@components/admin/NoRecords";
import { format as formatDateFn } from "date-fns";

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

interface CustomerList {
    id: number;
    name: string;
    code: string;
    email: string;
    phone: string;
    totalInvoiceCount: number;
    balanceAmount: number;
    createdAt: string;
}

const CustomerList: React.FC = () => {
    const [customers, setCustomers] = useState<CustomerList[]>([]);
    const [searchParams, setSearchParams] = useSearchParams();
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    const [isDeleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
    const [deleteItem, setDeleteItem] = useState<CustomerList | null>(null);

    // State for the download report modal
    const [showInlineConfirm, setShowInlineConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);
    const [selectedCustomer, setSelectedCustomer] = useState<CustomerList | null>(null);

    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);

    const navigate = useNavigate();
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];

    const { formatDate } = useDateFormatter();
    // const { format } = useCurrencyFormatter();

    const [isLoading, setIsLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const handleCreateClick = () => {
        navigate('/admin/customers/new');
    };

    const tableActions = [
        {
            label: 'Edit',
            icon: <Edit size={14} />,
            onClick: (item: CustomerList) => { handleEditClick(item) }
        },
        {
            label: 'Report',
            icon: <DownloadIcon size={14} />,
            onClick: (item: CustomerList) => {
                setSelectedCustomer(item);       // store customer
                setShowInlineConfirm(true);      // open modal
            }
        },
        {
            label: 'Delete',
            icon: <Trash2Icon size={14} />,
            onClick: (item: CustomerList) => { handleDeleteClick(item) }
        }
    ];

    const tableHeaders = [
        '#', 
        'Customer','Code', 
        'Phone', 
        // 'Balance', 
        'Total Invoice', 
        'Created On', 
        'Status', 
        'Actions'
    ];
    const restrictedActions = ['edit', 'delete'];
    const allowedActions = tableActions.filter((action) => {
        const actionLabel = action.label.toLowerCase() as PermissionAction;

        if (!restrictedActions.includes(actionLabel)) {
            return true;
        }

        return hasPermission(permissions, 'customers', actionLabel);
    });

    if (allowedActions.length === 0) {
        tableHeaders.pop();
    }

    useEffect(() => {
        fetchCustomers(search, limit, page);
    }, [search, limit, page]);

    const fetchCustomers = async (
        search?: string,
        limit?: number,
        page?: number
    ) => {
        try {
            setIsLoading(true);
            const params: any = { search, limit, page };

            const response = await axios.get(Constants.GET_CUSTOMERS_FOR_LIST_URL, {
                params,
                headers: { 'Authorization': `Bearer ${token}` }
            });

            setCustomers(response.data.data.customers || []);
            setPagination(response.data.data.pagination);
        } catch (error) {
            console.error("Error fetching customers:", error);
            toast.error("Failed to fetch customers.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleEditClick = (item: CustomerList) => {
        navigate(`/admin/customers/edit/${item.id}`);
    }

    const handleSearch = (keyword: string) => {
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
            page: '1'
        });
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({
            search,
            limit: String(limit),
            page: String(newPage)
        });
    };

    const handleDeleteClick = async (item: CustomerList) => {
        setDeleteItem(item);
        setDeleteModalOpen(true);
    }

    const handleConfirmDelete = async () => {
        if (deleteItem) {
            try {
                setIsDeleting(true);
                await axios.delete(`${Constants.DELETE_CUSTOMER_URL}/${deleteItem.id}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                toast.success("Customer deleted successfully.");
                fetchCustomers(search, limit, page);
                setDeleteModalOpen(false);
            } catch (error) {
                console.error("Error deleting customer:", error);
                toast.error("Failed to delete customer.");
            } finally {
                setIsDeleting(false);
            }
        }
    }

    const downloadCustomerSaleOrdersReport = async (customerId: number, customerName: string) => {
        let toastId: any;
        try {
            setIsDownloading(true);
            toastId = toast.loading('Generating sale orders report...');

            const params: any = {
                customerId: customerId,
            };

            const response = await axios.get(Constants.GET_CUSTOMER_DOWNLOAD_REPORT_URL, {
                params,
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                },
                responseType: 'blob' // Important for file download
            });

            // Create download link
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;

            // Set filename from Content-Disposition header or use default
            const contentDisposition = response.headers['content-disposition'];
            let filename = `customer-sale-orders-${customerName}-${formatDateFn(new Date(), 'yyyy-MM-dd')}.xlsx`;

            if (contentDisposition) {
                const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
                if (filenameMatch && filenameMatch[1]) {
                    filename = filenameMatch[1].replace(/['"]/g, '');
                }
            }

            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);

            // Update toast
            toast.update(toastId, {
                render: 'Sale orders report downloaded successfully',
                type: 'success',
                isLoading: false,
                autoClose: 3000
            });
            setIsDownloading(false);

        } catch (error: any) {
            console.error('Failed to download report:', error);
            setIsDownloading(false);

            let errorMessage = 'Failed to download report';

            if (error.response?.data instanceof Blob) {
                const text = await error.response.data.text();
                try {
                    const errorData = JSON.parse(text);
                    errorMessage = errorData.message || errorMessage;
                } catch { }
            } else {
                errorMessage = error.response?.data?.message || errorMessage;
            }

            toast.update(toastId, {
                render: errorMessage,
                type: 'error',
                isLoading: false,
                autoClose: 3000
            });
        }
    };

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-800 ">Customer</h1>
                {hasPermission(permissions, 'customers', 'create') &&
                    <button
                        onClick={() => { handleCreateClick(); }}
                        className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <CirclePlusIcon size={14} /> New Customer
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
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-800  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                />

                <select
                    value={limit}
                    onChange={(e) => handlePageLengthChange(Number(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-800  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                >
                    {[10, 25, 50].map((num) => (
                        <option className="text-gray-800 " key={num} value={num}>{num} / page</option>
                    ))}
                </select>
            </div>
            {/* Table */}
            <Table headers={tableHeaders}>
                {!isLoading && customers && customers.map((customer: any, index: number) => (
                    <TableRow
                        key={customer.id}
                        index={index + 1}
                        row={customer}
                        columns={[
                            <ProfileCard
                                imageUrl={customer.imageUrl}
                                name={customer.name}
                                email={customer.email}
                            />,
                            customer.code,
                            customer.phone,
                            // format(customer.balanceAmount || 0),
                            customer.totalInvoiceCount || 0,
                            formatDate(customer.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                            customer.status
                        ]}
                        actions={allowedActions.length > 0 ? allowedActions : undefined}
                    >

                    </TableRow>
                ))}
                {!isLoading && !customers.length &&
                    <NoRecords colSpan={8} message="No customers found" />
                }

                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-1 text-gray-950  font-semibold" colSpan={8}>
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
                isOpen={isDeleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={handleConfirmDelete}
                isDeleting={isDeleting}
                title="Delete Customer"
                message="Are you sure you want to delete this customer? This action cannot be undone."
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

                            <p className="text-sm text-gray-600 mb-4">
                                Are you sure you want to download the report for:
                            </p>

                            <div className="bg-gray-100 p-3 rounded-md text-center mb-6">
                                <p className="text-base font-semibold text-gray-900">
                                    {selectedCustomer?.name}
                                </p>
                                <p className="text-sm text-gray-600">
                                    {selectedCustomer?.email}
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
                                        if (selectedCustomer) {
                                            downloadCustomerSaleOrdersReport(
                                                selectedCustomer.id,
                                                selectedCustomer.name
                                            );
                                        }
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

export default CustomerList;