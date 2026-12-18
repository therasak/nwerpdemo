import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import InvoiceStatusBadge from "@components/admin/InvoiceStatusBadge";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import Constants from "@constants/api";
import type { RootState } from "@store/index";
import axios from "axios";
import { CirclePlusIcon} from "lucide-react";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import {  useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
// import InvoicePaymentModal from "./InvoicePaymentModal";
import type { InvoicePaymentDetails } from "@models/invoice-payment";
import { hasPermission } from "@utils/hasPermission";
// import type { PermissionAction } from "@models/permissions";
import useDateFormatter from "@hooks/useDateFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
// import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import ProfileCard from "@components/admin/ProfileImage";
import NoRecords from "@components/admin/NoRecords";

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
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const WorkOrders: React.FC = () => {
    const sample = [
        {
            "workId": 1,
            "work": "WO2601",
            "invoiceNumber": "INV_000006",
            "customer": {
            "name": "Jeeva",
            "email": "jeev34@gmail.com"
            },
            "noOfStaff": 6,
            "qty": 1000,
            "status": "Pending",
            "createdAt": "2026-01-29T00:00:00.000Z"
        },
        {
            "workId": 2,
            "work": "WO2602",
            "invoiceNumber": "INV_000005",
            "customer": {
            "name": "Jeeva",
            "email": "jeev34@gmail.com"
            },
            "noOfStaff": 4,
            "qty": 550,
            "status": "Pending",
            "createdAt": "2026-01-29T00:00:00.000Z"
        },
        {
            "workId": 3,
            "work": "WO2603",
            "invoiceNumber": "INV_000004",
            "customer": {
            "name": "Jeeva",
            "email": "jeev34@gmail.com"
            },
            "noOfStaff": 7,
            "qty": 1650,
            "status": "Pending",
            "createdAt": "2026-01-29T00:00:00.000Z"
        },
        {
            "workId": 4,
            "work": "WO2604",
            "invoiceNumber": "INV_000003",
            "customer": {
            "name": "Mohan",
            "email": "mh34@gmail.com"
            },
            "noOfStaff": 3,
            "qty": 400,
            "status": "Pending",
            "createdAt": "2026-01-29T00:00:00.000Z"
        },
        {
            "workId": 5,
            "work": "WO2605",
            "invoiceNumber": "INV_000002",
            "customer": {
            "name": "Abdul Rasak.H",
            "email": "ggsdfgf@gmail.com"
            },
            "noOfStaff": 6,
            "qty": 1800,
            "status": "Pending",
            "createdAt": "2026-01-29T00:00:00.000Z"
        },
        {
            "workId": 6,
            "work": "WO2606",
            "invoiceNumber": "INV_000001",
            "customer": {
            "name": "Suzuki",
            "email": "info@suzuki.com"
            },
            "noOfStaff": 7,
            "qty": 2500,
            "status": "Progress",
            "createdAt": "2026-01-28T00:00:00.000Z"
        }
    ];

    // const navigate = useNavigate();
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const { formatDate } = useDateFormatter();
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [itemToDelete] = useState<Invoice | null>(null);
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const [_isPaymentModalOpen] = useState(false);
    const [_itemForPayment] = useState<InvoicePaymentDetails | null>(null);
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const [_nextInvoiceNo, setNextInvoiceNo] = useState<string>("");
    // const handleNewInvoiceClick = () => {
    //     if (!nextInvoiceNo) {
    //         toast.warning("Something went wrong. Please refresh the page.");
    //         return;
    //     }
    //     sessionStorage.setItem("nextInvoiceNo", nextInvoiceNo);
    //     navigate("/admin/invoices/create-invoice");
    // }

    const handleSearch = (value: string) => {
        setSearchParams({
            search: value,
            limit: String(limit),
            page: String(page)
        });
    }

    const handlePageLengthChange = (value: number) => {
        setSearchParams({
            search,
            limit: String(value),
            page: String(page)
        });
    }

    const fetchInvoices = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.GET_INVOICES_FOR_LIST_URL, {
                params: { search, limit, page },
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
    }, [search, limit, page, token]);

    const handlePageChange = (page: number) => {
        setSearchParams({
            search: search || '',
            limit: limit ? String(limit) : '10',
            page: String(page)
        });
    }

    // const handleSendMailClick = (item: Invoice) => {
    //     navigate(`/admin/invoices/email/${item.id}`);
    // }
    // const restrictedActions = ['edit', 'delete'];
    // // const getTableActions = (item: Invoice) => {
    // //     const actions = [
    // //         {
    // //             label: 'Payment',
    // //             icon: <BadgeDollarSignIcon size={14} />,
    // //             onClick: () => handlePaymentClick(item),
    // //             hideWhen: ['PAID', 'DRAFT', 'CANCELLED']
    // //         },
    // //         {
    // //             label: 'Send Email',
    // //             icon: <MailIcon size={14} />,
    // //             onClick: () => handleSendMailClick(item),
    // //         },
    // //         {
    // //             label: 'View',
    // //             icon: <LucideEye size={14} />,
    // //             onClick: () => handleViewClick(item),
    // //         },
    // //         {
    // //             label: 'Edit',
    // //             icon: <Edit size={14} />,
    // //             onClick: () => handleEditClick(item),
    // //             hideWhen: ['PAID', 'PARTIALLY_PAID']
    // //         },
    // //         {
    // //             label: 'Delete',
    // //             icon: <Trash2Icon size={14} />,
    // //             onClick: () => handleDeleteClick(item),
    // //             hideWhen: ['PAID', 'PARTIALLY_PAID']
    // //         }
    // //     ];

    // //     return actions.filter((action) => {
    // //         const actionLabel = action.label.toLowerCase();

    // //         //Hide if status matches
    // //         if (action.hideWhen?.includes(item.status)) {
    // //             return false;
    // //         }

    // //         //If restricted action, check permission
    // //         if (restrictedActions.includes(actionLabel)) {
    // //             const permissionAction: PermissionAction =
    // //                 actionLabel === 'delete' ? 'delete' : 'edit';
    // //             return hasPermission(permissions, 'invoices', permissionAction);
    // //         }

    // //         //Otherwise always allow
    // //         return true;
    // //     });
    // // };


    // const handleViewClick = (item: Invoice) => {
    //     navigate(`/admin/view-invoice/${item.id}`);
    // }
    // const handleEditClick = (item: Invoice) => {
    //     navigate(`/admin/invoices/edit-invoice/${item.id}`);
    // }
    // const handleDeleteClick = (item: Invoice) => {
    //     setItemToDelete(item);
    //     setShowDeleteModal(true);
    // }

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
    }

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Work Orders</h1>
                {hasPermission(permissions, 'invoices', 'create') && (
                    <button
                        // onClick={handleNewInvoiceClick}
                        className="bg-purple-600 hover:bg-gray-950 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <CirclePlusIcon size={14} /> New Work Order
                    </button>
                )}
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
            <Table headers={["#", "Work ID", "Customer", "Quantity", "Staff", "Status", "Created On", "Actions"]}>
                {!isLoading && invoices && sample.map((invoice, index) => (
                    <TableRow
                        key={invoice.workId}
                        index={(page - 1) * limit + index + 1}
                        row={invoice}
                        columns={[
                            <a href={`/admin/view-invoice/${invoice.workId}`} className="text-indigo-600 cursor-pointer" target="_blank">{invoice.work}</a>,
                            <ProfileCard
                                // imageUrl={invoice.customer?.image}
                                name={invoice.customer?.name}
                                email={invoice.customer?.email}
                            />,
                            <span className="font-semibold text-gray-600 ">{invoice.qty??"0"}</span>,
                            <span className="font-semibold text-gray-600 ">{invoice.noOfStaff}</span>,
                            <InvoiceStatusBadge status={invoice.status} />,
                            <span className="font-semibold text-gray-600 ">{formatDate(invoice.createdAt as string, systemSettings?.dateFormat.format || 'd-m-Y')}</span>,
                        ]}
                        // actions={getTableActions(invoice)}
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

            {/* Payment ModalComponent */}
            {/* {
                itemForPayment && <InvoicePaymentModal
                    isOpen={isPaymentModalOpen}
                    onClose={() => setIsPaymentModalOpen(false)}
                    invoiceItem={itemForPayment as InvoicePaymentDetails}
                    onSuccess={() => fetchInvoices()}
                />
            } */}
        </div>
    );
};

export default WorkOrders;