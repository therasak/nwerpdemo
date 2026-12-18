import {useEffect, useState} from "react";
import {useSearchParams} from "react-router-dom";
import type {FC} from "react";
import axios from "axios";
import {useSelector} from "react-redux";
import {toast} from "react-toastify";
import {CheckCircle} from "lucide-react";

import Constants from "../../../constants/api";
import Table from "../../../components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "../../../components/admin/PaginationWrapper";
// import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import LoaderSpinner from "@components/admin/LoaderSpinner";
// import ProfileCard from "@components/admin/ProfileImage";

import type {RootState} from "../../../store";
import type {PermissionAction} from "@models/permissions";
import {hasPermission} from "@utils/hasPermission";

/* =======================
   TYPES
======================= */

export type RequestSource = "tools" | "assets" | "machines" | "instrument";

export interface CompleteRequest {
    _id: string;
    name: string;
    qty: number;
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

interface IssueToolData {
    _id: string;
    toolType?: string;
    name: string;
    issueQty?: number;
    issueDepartment?: string;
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

const IssueTools: FC = () => {
    // const navigate = useNavigate();

    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector(
        (state: RootState) => state.systemSettings
    );
    const permissions = systemSettings?.permissions || [];

    const [searchParams, setSearchParams] = useSearchParams();

    const [requests, setRequests] = useState<CompleteRequest[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({
        total: 0, page: 1, limit: 10, totalPages: 1,
    });

    const [isLoading, setIsLoading] = useState(false);
    // const [isDeleting, setIsDeleting] = useState(false);
    // const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
    // const [itemToDelete, setItemToDelete] = useState<CompleteRequest | null>(null);

    const search = searchParams.get("search") || "";
    const limit = Number(searchParams.get("limit") || 10);
    const page = Number(searchParams.get("page") || 1);
    const [issuePopupOpen, setIssuePopupOpen] = useState(false);

    const [issueToolData, setIssueToolData] = useState<IssueToolData | null>(null);
    const [issueData, setIssueData] = useState<IssueToolData>({
        _id: "",
        name: "",
        toolType: "",
        issueQty: 0,
        issueDepartment: ""
    });

    /* =======================
       FETCH
    ======================= */

    const fetchRequests = async () => {
        try {
            setIsLoading(true);
            const res = await axios.get(Constants.GET_ALL_COMPLETED_REQUESTS, {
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
    const handleAcceptClick = (item: IssueToolData) => {
        setIssuePopupOpen(true);
        setIssueToolData(item);
        // navigate("/admin/accept-tool-form", {state: {request: item}});
    };

    // const handleDeleteClick = (item: CompleteRequest) => {
    //     setItemToDelete(item);
    //     setDeleteModalOpen(true);
    // };

    // const confirmDelete = async () => {
    //     if (!itemToDelete) return;
    //     try {
    //         setIsDeleting(true);
    //         await axios.delete(
    //             `${Constants.DELETE_PENDING_REQUEST}/${itemToDelete._id}`,
    //             {
    //                 params: {source: itemToDelete.source},
    //                 headers: {Authorization: `Bearer ${token}`},
    //             }
    //         );
    //         toast.success("Request deleted");
    //         fetchRequests();
    //         setDeleteModalOpen(false);
    //     } catch {
    //         toast.error("Delete failed");
    //     } finally {
    //         setIsDeleting(false);
    //     }
    // };

    /* =======================
       TABLE CONFIG
    ======================= */

    const tableHeader = ["#", "Name", "Type", "Qty", "Requested By", "Actions"];

    const tableActions = [
        {
            label: "Issue",
            slug: ["create", "edit"],
            icon: <CheckCircle size={14} />,
            onClick: (item: IssueToolData) => handleAcceptClick(item),
        },

    ];

    const allowedActions = tableActions.filter((action) =>
        action.slug.some((slug) => 
            hasPermission(
                permissions,
                "issue-tools",
                slug as PermissionAction
            )
        )
    );

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    const handleChangeIssueQty = (e: React.ChangeEvent<HTMLInputElement>) => {
        const {name, value} = e.target;
        setIssueData((prev) => ({
            ...prev,
            _id: issueToolData?._id || "",
            toolType: issueToolData?.toolType || "",
            [name]: name === "issueQty" ? Number(value) : value
        }));
    };
    console.log("issueData", issueData)
    console.log("tool", issueToolData)

    const handleIssueTool = async () => {
        if (!issueToolData) return;
        try {
            await axios.post(Constants.ISSUE_TOOL_MACHINE, issueData, {
                headers: {Authorization: `Bearer ${token}`},
            });
            setIssuePopupOpen(false);
            toast.success("Tool issued successfully");
            setIssuePopupOpen(false);
            fetchRequests();
        } catch (er: any) {
            toast.error(er.response?.data?.message || "Failed to issue tool");
        }
    }

    /* =======================
       JSX
    ======================= */

    return (
        <div className="space-y-4">

            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">Issue Tools / Machines</h1>
                {/* <span className="text-sm text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
                    {pagination.total} pending
                </span> */}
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
                        index={index + 1}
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

            {/* <DeleteConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Delete Request"
                message="Are you sure you want to delete this request?"
            /> */}

            {issuePopupOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">

                    <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl animate-fadeIn">

                        {/* Header */}
                        <h2 className="text-2xl font-semibold text-gray-800 mb-4">
                            Issue Tool
                        </h2>

                        {/* Tool Name */}
                        <div className="mb-4">
                            <p className="text-sm "> Name : {issueToolData?.name}</p>

                        </div>

                        {/* Input Field */}
                        <div className="mb-6">
                            <label className="block text-sm font-medium  mb-2">
                                Issue Quantity
                            </label>
                            <input
                                type="number"
                                name="issueQty"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
                                placeholder="Enter quantity"
                                onChange={handleChangeIssueQty}
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <div className="mb-6">
                            <label className="block text-sm font-medium  mb-2">
                                Issue Department
                            </label>
                            <input
                                type="text"
                                name="issueDepartment"
                                placeholder="Enter Department"
                                onChange={handleChangeIssueQty}
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        {/* Buttons */}
                        <div className="flex justify-end gap-3">

                            <button
                                onClick={() => setIssuePopupOpen(false)}
                                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100"
                            >
                                Cancel
                            </button>

                            <button
                                onClick={handleIssueTool}
                                className="px-4 py-2 rounded-lg bg-blue-500 text-white hover:bg-blue-600"
                            >
                                Issue
                            </button>

                        </div>

                    </div>
                </div>
            )}
        </div>
    );
};

export default IssueTools;



