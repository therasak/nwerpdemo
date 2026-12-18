import {useEffect, useState} from "react";
import {useSearchParams, useNavigate} from "react-router-dom";
import type {FC} from "react";
import axios from "axios";
import {useSelector} from "react-redux";
import {toast} from "react-toastify";
import {CheckCircle, Trash2Icon} from "lucide-react";

import Constants from "../../../constants/api";
import Table from "../../../components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "../../../components/admin/PaginationWrapper";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import LoaderSpinner from "@components/admin/LoaderSpinner";
// import ProfileCard from "@components/admin/ProfileImage";

import type {RootState} from "../../../store";
import type {PermissionAction} from "@models/permissions";
import {hasPermission} from "@utils/hasPermission";

/* =======================
   TYPES
======================= */

export type RequestSource = "tools" | "assets" | "machines" | "instrument";

export interface PendingRequest {
    _id: string;
    name: string;
    qty: number;
    pendingQty?: number; // for tools, to track requested qty separate from actual qty
    image?: string;
    toolType?: string;
    type?: string;
    spec?: string;
    reason?: string;
    status: string;
    source: RequestSource;
    createdBy?: {
        _id: string;
        name?: string;
        email?: string;
    };
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const SOURCE_BADGE: Record<RequestSource, string> = {
    tools: "bg-blue-100 text-blue-700",
    assets: "bg-amber-100 text-amber-700",
    machines: "bg-purple-100 text-purple-700",
    instrument: "bg-green-100 text-green-700",
};

/* =======================
   COMPONENT
======================= */

const AcceptToolsRequests: FC = () => {
    const navigate = useNavigate();

    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector(
        (state: RootState) => state.systemSettings
    );
    const permissions = systemSettings?.permissions || [];

    const [searchParams, setSearchParams] = useSearchParams();

    const [requests, setRequests] = useState<PendingRequest[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({
        total: 0, page: 1, limit: 10, totalPages: 1,
    });

    const [isLoading, setIsLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<PendingRequest | null>(null);

    const search = searchParams.get("search") || "";
    const limit = Number(searchParams.get("limit") || 10);
    const page = Number(searchParams.get("page") || 1);

    /* =======================
       FETCH
    ======================= */

    const fetchRequests = async () => {
        try {
            setIsLoading(true);
            const res = await axios.get(Constants.GET_ALL_PENDING_REQUESTS, {
                params: {search, limit, page, status: "pending"},
                headers: {Authorization: `Bearer ${token}`},
            });
            setRequests(res.data.data.requests || []);
            setPagination(res.data.data.pagination);
        } catch {
            toast.error("Failed to fetch pending requests");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchRequests();
    }, [search, limit, page]);

    /* =======================
       HANDLERS
    ======================= */

    const handleSearch = (value: string) => {
        setSearchParams({search: value, limit: String(limit), page: "1"});
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({search, limit: String(limit), page: String(newPage)});
    };

    const handleLimitChange = (newLimit: number) => {
        setSearchParams({search, limit: String(newLimit), page: "1"});
    };

    // Navigate to AcceptToolForm, passing full request data via state
    const handleAcceptClick = (item: PendingRequest) => {
        navigate("/admin/accept-tool-form", {state: {request: item}});
    };

    const handleDeleteClick = (item: PendingRequest) => {
        setItemToDelete(item);
        setDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!itemToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(
                `${Constants.DELETE_PENDING_REQUEST}/${itemToDelete._id}`,
                {
                    params: {source: itemToDelete.source},
                    headers: {Authorization: `Bearer ${token}`},
                }
            );
            toast.success("Request deleted");
            fetchRequests();
            setDeleteModalOpen(false);
        } catch {
            toast.error("Delete failed");
        } finally {
            setIsDeleting(false);
        }
    };

    /* =======================
       TABLE CONFIG
    ======================= */

    const tableHeader = ["#", "Name", "Type", "Qty", "Requested By", "Actions"];

    const tableActions = [
        {
            label: "Accept",
            slug: ["create", "edit"],
            icon: <CheckCircle size={14} />,
            onClick: (item: PendingRequest) => handleAcceptClick(item),
        },
        {
            label: "Delete",
            slug: ["delete"],
            icon: <Trash2Icon size={14} />,
            onClick: (item: PendingRequest) => handleDeleteClick(item),
        },
    ];

    const allowedActions = tableActions.filter((action) =>
        action.slug.some((slug) => 
            hasPermission(
                permissions,
                "accept-tools",
                slug as PermissionAction
            )
        )
    );

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    /* =======================
       JSX
    ======================= */

    return (
        <div className="space-y-4">

            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">Pending Requests</h1>
                <span className="text-sm text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
                    {pagination.total} pending
                </span>
            </div>

            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search by name..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
                <select
                    value={limit}
                    onChange={(e) => handleLimitChange(Number(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                >
                    {[10, 25, 50].map((n) => (
                        <option key={n} value={n}>{n} / page</option>
                    ))}
                </select>
            </div>

            <Table headers={tableHeader}>
                {!isLoading && requests.map((item, index) => (
                    <TableRow
                        key={`${item.source}-${item._id}`}
                        row={item}
                        index={index + from}
                        columns={[
                            // <ProfileCard imageUrl={item.image} name={item.name} primary />,
                            item.name,
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${SOURCE_BADGE[item.source]}`}>
                                {item.source}
                            </span>,
                            item.qty,
                            item.createdBy?.name || item.createdBy?.email || "—",
                        ]}
                        actions={allowedActions}
                    />
                ))}

                {!isLoading && requests.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-8 text-gray-400">
                            No pending requests found
                        </td>
                    </tr>
                )}

                {isLoading && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-8">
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
                onChange={(_, p) => handlePageChange(p)}
            />

            <DeleteConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Delete Request"
                message="Are you sure you want to delete this request?"
            />
        </div>
    );
};

export default AcceptToolsRequests;



