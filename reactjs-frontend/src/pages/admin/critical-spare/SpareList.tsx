import {useEffect, useState} from "react";
import type {FC, ChangeEvent} from "react";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import {CirclePlusIcon, DownloadIcon, Edit, Trash2Icon} from "lucide-react";
import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import {useNavigate} from "react-router-dom";
import axios from "axios";
import Constants from "@constants/api";
import type {RootState} from "@store/index";
import {useSelector} from "react-redux";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import {toast} from 'react-toastify'
import {hasPermission} from "@utils/hasPermission";


interface Spare {
    _id: string;
    spareName: string;
    spareCode: string;
    price: number;
    color: string;
    category?: string;
}

// Same options as SpareCreate / SpareEdit
const SPARE_CATEGORIES = [
    "Instruments",
    "Machines",
    "Assets",
    "Jig/Fixture",
    "Applicator",
    "Equipment",
    "Packing Items",
];


interface SpareResponse {
    data: Spare[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}


const SpareList: FC = () => {

    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const [spares, setSpares] = useState<Spare[]>([]);
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [isDownloading, setIsDownloading] = useState(false);
    const [limit, setLimit] = useState(10);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(false);
    const {format} = useCurrencyFormatter();
    const navigate = useNavigate();
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [selectedSpare, setSelectedSpare] = useState<Spare | null>()
    const [isDeleting, setIsDeleting] = useState<boolean>(false)
    const tableHeaders = [
        "#",
        "Spare Name",
        "Spare Code",
        "Category",
        "Price",
        "Color",
        "Actions",
    ];


    const fetchSpares = async () => {
        if (!token) return;
        try {
            setLoading(true);
            const response =
                await axios.get<SpareResponse>(
                    Constants.SPARE_CONTROLLERS,
                    {
                        params: {search, category, page, limit},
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

    // FETCH WHEN SEARCH / CATEGORY / PAGE / LIMIT CHANGES
    useEffect(() => {
        fetchSpares();
    }, [token, search, category, page, limit]);

    // TABLE ACTIONS
  const tableActions = [
    {
        label: "Edit",
        icon: <Edit size={14} />,
        onClick: (item: Spare) => {
            navigate(
                `/admin/critical-spare/edit/${item._id}`
            );
        },
        hideWhen: () => !hasPermission(permissions, "spare-list", "edit"),
    },
    {
        label: "Delete",
        icon: <Trash2Icon size={14} />,
        onClick: (item: Spare) => {
            console.log("Delete clicked:", item);
            setSelectedSpare(item);
            setShowDeleteModal(true);
        },
        hideWhen: () => !hasPermission(permissions, "spare-list", "delete"),
    },
].filter((action) => !(typeof action.hideWhen === "function" && action.hideWhen()));

    // SEARCH
    const handleSearch = (value: string) => {setSearch(value); setPage(1);};

    // CATEGORY
    const handleCategoryChange = (value: string) => {setCategory(value); setPage(1);};

    // EXCEL DOWNLOAD (all rows matching current search + category)
    const handleDownloadExcel = async () => {
        if (!token) return;
        try {
            setIsDownloading(true);
            const response = await axios.get(Constants.SPARE_DOWNLOAD, {
                params: {search, category},
                headers: {Authorization: `Bearer ${token}`},
                responseType: "blob",
            });

            let filename = `spare-list-${new Date().toISOString().split("T")[0]}.xlsx`;
            const disposition = response.headers["content-disposition"];
            const match = disposition?.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
            if (match?.[1]) filename = match[1].replace(/['"]/g, "");

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", filename);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);

            toast.success("Spare list downloaded successfully.");
        } catch (error) {
            console.error("Error downloading spare list:", error);
            toast.error("Failed to download spare list.");
        } finally {
            setIsDownloading(false);
        }
    };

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
                `${Constants.SPARE_CONTROLLERS}/${selectedSpare._id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            toast.success(
                `"${selectedSpare.spareName}" has been deleted successfully.`
            );

            // Close delete confirmation modal
            setShowDeleteModal(false);

            // Clear selected spare
            setSelectedSpare(null);

            fetchSpares();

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
                    Spares List
                </h1>

            </div>

            <div className="flex flex-col justify-between gap-4 md:flex-row">
                {/* SEARCH */}
                <input
                    type="text"
                    placeholder="Search by spare name, code..."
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
                <div className="flex flex-wrap items-center gap-4">
                    {/* CATEGORY FILTER */}
                    <select
                        value={category}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                            handleCategoryChange(e.target.value)
                        }
                        className="rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All Categories</option>
                        {SPARE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                                {cat}
                            </option>
                        ))}
                    </select>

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

                    {/* EXCEL DOWNLOAD */}
                    <button
                        onClick={handleDownloadExcel}
                        disabled={isDownloading || total === 0}
                        title={total === 0 ? "No spares to download" : "Download filtered spares as Excel"}
                        className="flex items-center gap-2 rounded bg-blue-600 px-3 py-1.5 text-white shadow-sm transition-colors duration-200 hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
                    >
                        <DownloadIcon size={14} />
                        {isDownloading ? "Downloading..." : "Download Excel"}
                    </button>

                    {/* ADD */}
                    {hasPermission(permissions, "spare-list", "create") && (
                        <button
                            onClick={() =>
                                navigate(
                                    "/admin/critical-spare/create"
                                )
                            }
                            className="flex items-center gap-2 rounded bg-[#509a6e] px-3 py-1.5 text-white shadow-sm transition-colors duration-200 hover:bg-green-800"
                        >
                            <CirclePlusIcon
                                size={14}
                            />
                            Add New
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
                            colSpan={tableHeaders.length}
                            className="py-6 text-center"
                        >
                            Loading spares...
                        </td>
                    </tr>
                ) : spares.length === 0 ? (
                    <tr>
                        <td
                            colSpan={tableHeaders.length}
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
                                    spare.spareName,
                                    spare.spareCode,
                                    spare.category || "-",
                                    format(
                                        spare.price
                                    ),
                                    spare.color,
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


export default SpareList;