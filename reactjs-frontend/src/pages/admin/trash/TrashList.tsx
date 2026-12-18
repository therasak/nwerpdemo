import {Trash2Icon} from "lucide-react";
import {useSearchParams} from "react-router-dom";
import Table from "@components/admin/Table";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import Constants from "@constants/api";
import {useEffect, useState} from "react";
import {toast} from "react-toastify";
import axios from "axios";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import {hasPermission} from "@utils/hasPermission";
import type {PermissionAction} from "@models/permissions";
// import useDateFormatter from "@hooks/useDateFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
// import ProfileCard from "@components/admin/ProfileImage";
// import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import NoRecords from "@components/admin/NoRecords";

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

// interface CustomerList {
//     id: number;
//     name: string;
//     email: string;
//     phone: string;
//     totalInvoiceCount: number;
//     balanceAmount: number;
//     createdAt: string;
// }

interface TrashList {
    mrin: {
        id: string,
        mrinNumber: string
    },
    invoice: {
        id: string,
        invoiceNumber: string
    },
}

const TrashList: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    // const [customers, setTrashList] = useState<CustomerList[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({total: 0, page: 1, limit: 10, totalPages: 1});
    const [isDeleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
    const [deleteItem, setDeleteItem] = useState<any>(null);
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    // const navigate = useNavigate();
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    // const {formatDate} = useDateFormatter();
    // const {format} = useCurrencyFormatter();
    const [isLoading, setIsLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [trashList, setTrashList] = useState<any>([])
    // const handleCreateClick = () => {
    //     navigate('/admin/customers/new');
    // };

    const tableActions = [
        // {
        //     label: 'Edit',
        //     icon: <Edit size={14} />,
        //     // onClick: (item: TrashList) => {handleEditClick(item)}
        // },
        {
            label: 'Delete',
            icon: <Trash2Icon size={14} />,
            onClick: (item: TrashList) => {handleDeleteClick(item)}
        }
    ];

    const tableHeaders = ['#', 'MRIN', 'Invoice', 'Product Code', 'Delivery challan', 'Qty', 'Actions'];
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
        fetchTrash(search, limit, page);
    }, [search, limit, page]);

    const fetchTrash = async (search?: string, limit?: number, page?: number) => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.GET_ALL_TRASH, {
                params: {search, limit, page},
                headers: {'Authorization': `Bearer ${token}`}
            });

            console.log(response)
            setTrashList(response.data.data.trash || []);
            setPagination(response.data.data.pagination);
        } catch (error) {
            console.error("Error fetching customers:", error);
            toast.error("Failed to fetch customers.");
        } finally {
            setIsLoading(false);
        }
    };

    // const handleEditClick = (item: TrashList) => {
    //     navigate(`/admin/customers/edit/${item.id}`);
    // }
    const handleSearch = (keyword: string) => {
        setSearchParams({search: keyword, limit: String(limit), page: '1'});
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({search, limit: String(newLimit), page: '1'});
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({search, limit: String(limit), page: String(newPage)});
    };

    const handleDeleteClick = async (item: any) => {
        console.log('id', item)
        setDeleteItem(item._id);
        console.log(deleteItem)  // ← still shows old value here, state hasn't updated yet
        setDeleteModalOpen(true);
    }

    const handleConfirmDelete = async () => {
        if (deleteItem) {
            console.log(deleteItem)
            try {
                setIsDeleting(true);
                await axios.delete(`${Constants.DELETE_TRASH}/${deleteItem}`, {
                    headers: {'Authorization': `Bearer ${token}`}
                });
                toast.success("Customer deleted successfully.");
                fetchTrash(search, limit, page);
                setDeleteModalOpen(false);
            } catch (error) {
                console.error("Error deleting customer:", error);
                toast.error("Failed to delete customer.");
            } finally {
                setIsDeleting(false);
            }
        }
    }
    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-800 ">Trash List </h1>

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
                {!isLoading && trashList && trashList.map((trash: any, index: number) => (
                    <TableRow
                        key={trash.id}
                        index={index + 1}
                        row={trash}
                        columns={[
                            trash.mrin?.mrinNumber,
                            trash.invoice?.invoiceNumber,
                            trash.productId?.code,
                            trash.delivery_challan?.challanNumber,
                            trash.qty

                        ]}
                        actions={allowedActions.length > 0 ? allowedActions : undefined}
                    >

                    </TableRow>
                ))}
                {!isLoading && !trashList.length &&
                    <NoRecords colSpan={8} message="No trashList found" />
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
        </div>
    );
}

export default TrashList;