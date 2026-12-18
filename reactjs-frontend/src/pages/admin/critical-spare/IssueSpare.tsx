import {useEffect, useState} from "react";
import type {FC, ChangeEvent} from "react";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import {CirclePlusIcon, Edit, Eye} from "lucide-react";
// import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import {useNavigate} from "react-router-dom";
import axios from "axios";
import Constants from "@constants/api";
import type {RootState} from "@store/index";
import {useSelector} from "react-redux";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import {toast} from 'react-toastify'
import StatusBadge from "@components/admin/StatusBadge";
import IssueSpareModal from "../critical-spare/IssueSpareModal";
import IssueLogModal from "../critical-spare/IssueLogModal";
import {hasPermission} from "@utils/hasPermission";


interface SpareRequests {
    _id: string;
    req_number: string;
    department: string;
    request_date: string;
    status: number;
    reason: string;
}


// interface SpareResponse {
//     data: Spare[];
//     total: number;
//     page: number;
//     limit: number;
//     totalPages: number;
// }



const IssueSpare: FC = () => {

    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const [spares, setSpares] = useState<SpareRequests[]>([]);
    const [search, setSearch] = useState("");
    const [limit, setLimit] = useState(10);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(false);
    // const {format} = useCurrencyFormatter();
    const navigate = useNavigate();
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [selectedSpare, setSelectedSpare] = useState<SpareRequests | null>()
    const [isDeleting, setIsDeleting] = useState<boolean>(false)
    const [issueModalOpen, setIssueModalOpen] = useState(false);
    const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
    const [logModalOpen, setLogModalOpen] = useState(false);
    const [logRequest, setLogRequest] = useState<SpareRequests | null>(null);
    const tableHeaders = [
        "#",
        'Request Number',
        "Department",
        "Req Date",
        "Reason",
        "Status",
        // "Color",
        "Actions",
    ];

    const fetchRequests = async () => {
        if (!token) return;
        try {
            setLoading(true);
            const response =
                await axios.get(
                    Constants.SPARE_REQUEST_CONTROLLER,
                    {
                        params: {search, page, limit, },
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    });
            setSpares(response.data.data);
            setTotal(response.data.total);
            setTotalPages(response.data.totalPages);

        } catch (error) {
            console.error("Error fetching spares:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRequests();
    }, [token, search, page, limit,]);

    // TABLE ACTIONS
    const tableActions = [
        {
            label: "Issue",
            icon: <Edit size={14} />,
            onClick: (item: SpareRequests) => {
                setSelectedRequestId(item._id);
                setIssueModalOpen(true);
            },
            hideWhen: () => !hasPermission(permissions, "spare-issue-list", "edit"),
        },
        {
            label: "View Log",
            icon: <Eye size={14} />, // import Eye from lucide-react
            onClick: (item: SpareRequests) => {
                setLogRequest(item);
                setLogModalOpen(true);
            },
        },
    ].filter((action) => !(typeof action.hideWhen === "function" && action.hideWhen()));

    // SEARCH
    const handleSearch = (value: string) => {setSearch(value); setPage(1);};

    // LIMIT
    const handlePageLengthChange = (newLimit: number) => {setLimit(newLimit); setPage(1);};

    // PAGE
    const handlePageChange = (newPage: number) => {setPage(newPage);};

    // FROM / TO
    const from = total === 0 ? 0 : (page - 1) * limit + 1;
    const to = Math.min(page * limit, total);

    const confirmDelete = async () => {
        if (!selectedSpare?._id) {
            toast.error("Spare not selected.");
            return;
        }

        try {
            setIsDeleting(true);

            await axios.delete(
                `${Constants.SPARE_REQUEST_CONTROLLER}/${selectedSpare._id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            toast.success(
                `"${selectedSpare.req_number}" has been deleted successfully.`
            );

            // Close delete confirmation modal
            setShowDeleteModal(false);

            // Clear selected spare
            setSelectedSpare(null);

            fetchRequests()

        } catch (error) {
            console.error(
                "Error deleting spare:",
                error
            );

            toast.error(
                "Failed to delete the spare. Please try again."
            );

        } finally {
            setIsDeleting(false);
        }
    };

    return (

        <div className="space-y-4 overflow-hidden">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-gray-950">
                    Spares Request List
                </h1>

            </div>

            <div className="flex flex-col justify-between gap-4 md:flex-row">
                {/* SEARCH */}
                <input
                    type="text"
                    placeholder="Search by Request number, code..."
                    value={search}
                    onChange={(
                        e: ChangeEvent<HTMLInputElement>
                    ) =>
                        handleSearch(
                            e.target.value
                        )
                    }
                    className="w-full rounded-md border border-gray-300 px-4 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600 md:w-1/3"
                />
                <div className="flex items-center gap-4">
                    {/* ROW LIMIT */}
                    <select
                        value={limit}
                        onChange={(
                            e: ChangeEvent<HTMLSelectElement>
                        ) =>
                            handlePageLengthChange(
                                Number(
                                    e.target.value
                                )
                            )
                        }
                        className="rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        {[5, 10, 25, 50].map(
                            (num) => (
                                <option
                                    key={num}
                                    value={num}
                                >
                                    {num} / page
                                </option>
                            )
                        )}
                    </select>

                    {/* ADD */}
                    {hasPermission(permissions, "spare-request", "create") && (
                        <button
                            onClick={() =>
                                navigate(
                                    "/admin/spare-requestForm"
                                )
                            }
                            className="flex items-center gap-2 rounded bg-[#509a6e] px-3 py-1.5 text-white shadow-sm transition-colors duration-200 hover:bg-green-800"
                        >
                            <CirclePlusIcon
                                size={14}
                            />
                            Request Spare
                        </button>
                    )}
                </div>
            </div>


            {/* ================================= */}
            {/* TABLE */}
            {/* ================================= */}

            <Table
                headers={tableHeaders}
            >
                {loading ? (
                    <tr>
                        <td
                            colSpan={6}
                            className="py-6 text-center"
                        >
                            Loading spares...
                        </td>
                    </tr>
                ) : spares.length === 0 ? (
                    <tr>
                        <td
                            colSpan={6}
                            className="py-6 text-center">
                            No spares found.
                        </td>
                    </tr>
                ) : (
                    spares.map(
                        (spare, index) => (

                            <TableRow
                                key={spare._id}
                                index={(page - 1) * limit + index + 1}
                                row={spare}
                                columns={[
                                    spare.req_number,
                                    spare.department,
                                    spare.request_date,
                                    spare.reason,
                                    <StatusBadge status={spare.status} />
                                ]}
                                actions={
                                    tableActions
                                }
                            />
                        )
                    )
                )}
            </Table>


            {/* ================================= */}
            {/* PAGINATION */}
            {/* ================================= */}

            <PaginationWrapper
                count={totalPages}
                page={page}
                from={from}
                to={to}
                total={total}
                onChange={(
                    _,
                    newPage
                ) =>
                    handlePageChange(
                        newPage
                    )
                }
                paginationVariant="outlined"
                paginationShape="rounded"
            />
            <IssueSpareModal
                isOpen={issueModalOpen}
                onClose={() => setIssueModalOpen(false)}
                requestId={selectedRequestId}
                onSuccess={fetchRequests}
            />
            <IssueLogModal
                isOpen={logModalOpen}
                onClose={() => setLogModalOpen(false)}
                requestId={logRequest?._id ?? null}
                reqNumber={logRequest?.req_number}
            />

            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Confirm Deletion"
                message="Are you sure you want to delete this quotation?"
            >
            </DeleteConfirmationModal>

        </div>
    );
};


export default IssueSpare;