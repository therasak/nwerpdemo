import {useEffect, useState} from "react";
import type {FC, ChangeEvent} from "react";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import axios from "axios";
import Constants from "@constants/api";
import type {RootState} from "@store/index";
import {useSelector} from "react-redux";
import {DownloadIcon} from "lucide-react";
import {toast} from "react-toastify";


interface Spare {
    _id: string;
    spareName: string;
    spareCode: string;
    price: number;
    color: string;
    quantity: number;
    spareImage?: string;
    description?: string;
    minimumQty: number;
    leadTime: number;
}

interface SpareStockResponse {
    _id: string;
    spare: {
        _id: string;
        spareName: string;
        spareCode: string;
        spareImage?: string;
        price: number;
        color?: string;
        description?: string;
        minimumQty?: number;
        leadTime?: number;
    };
    quantity: number;
    unit?: {
        _id: string;
        name?: string;
        code?: string;
    };
}

interface SpareResponse {
    data: SpareStockResponse[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const StockList: FC = () => {

    const {token} = useSelector((state: RootState) => state.auth);
    const [spares, setSpares] = useState<Spare[]>([]);
    const [search, setSearch] = useState("");
    const [limit, setLimit] = useState(10);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const {format} = useCurrencyFormatter();
    const [showInventoryModal, setShowInventoryModal] = useState(false);
    const [selectedSpare, setSelectedSpare] = useState<Spare | null>(null);
    const [inventoryLogs, setInventoryLogs] = useState<any[]>([]);
    const [inventoryLoading, setInventoryLoading] = useState(false);
    const tableHeaders = [
        "#",
        "Spare Name",
        "Spare Code",
        "Price",
        "Quantity",
        "Lead Time",
        "Actions",
    ];

    const fetchSpares = async () => {
        if (!token) return;

        try {
            setLoading(true);

            const response = await axios.get<SpareResponse>(
                Constants.GET_ALL_SPARE_INVENTORY,
                {
                    params: {
                        search,
                        page,
                        limit,
                    },
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            const stockData = response.data.data;

            const formattedSpares: Spare[] = stockData.map(
                (item) => ({
                    _id: item.spare._id,
                    spareName: item.spare.spareName,
                    spareCode: item.spare.spareCode,
                    price: item.spare.price,
                    color: item.spare.color || "",
                    quantity: item.quantity,
                    spareImage: item.spare.spareImage,
                    description: item.spare.description,
                    minimumQty: item.spare.minimumQty || 0,
                    leadTime: item.spare.leadTime || 0,
                })
            );

            setSpares(formattedSpares);
            setTotal(response.data.total);
            setTotalPages(response.data.totalPages);

        } catch (error) {
            console.error(
                "Error fetching spare inventory:",
                error
            );
        } finally {
            setLoading(false);
        }
    };

    const fetchInventoryLogs = async (spare: Spare) => {
        if (!token) return;

        try {
            setInventoryLoading(true);
            setSelectedSpare(spare);
            setShowInventoryModal(true);

            const response = await axios.get(
                `${Constants.GET_SPARE_STOCK_TRANSACTIONS}/${spare._id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            setInventoryLogs(response.data.data || []);

        } catch (error) {
            console.error(
                "Error fetching inventory logs:",
                error
            );

            setInventoryLogs([]);
        } finally {
            setInventoryLoading(false);
        }
    };

    // FETCH WHEN SEARCH / PAGE / LIMIT CHANGES
    useEffect(() => {
        fetchSpares();
    }, [token, search, page, limit,]);

    // SEARCH
    const handleSearch = (value: string) => {setSearch(value); setPage(1);};

    // EXCEL DOWNLOAD (table columns, all rows matching current search)
    const handleDownloadExcel = async () => {
        if (!token) return;
        try {
            setIsDownloading(true);
            const response = await axios.get(Constants.DOWNLOAD_SPARE_INVENTORY, {
                params: {search},
                headers: {Authorization: `Bearer ${token}`},
                responseType: "blob",
            });

            let filename = `spare-stock-${new Date().toISOString().split("T")[0]}.xlsx`;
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

            toast.success("Spare stock downloaded successfully.");
        } catch (error) {
            console.error("Error downloading spare stock:", error);
            toast.error("Failed to download spare stock.");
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

                    {/* EXCEL DOWNLOAD */}
                    <button
                        onClick={handleDownloadExcel}
                        disabled={isDownloading || total === 0}
                        title={total === 0 ? "No spares to download" : "Download stock list as Excel"}
                        className="flex items-center gap-2 rounded bg-blue-600 px-3 py-1.5 text-white shadow-sm transition-colors duration-200 hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
                    >
                        <DownloadIcon size={14} />
                        {isDownloading ? "Downloading..." : "Download Excel"}
                    </button>
                </div>
            </div>

            <Table
                headers={tableHeaders}
            >
                {loading ? (
                    <tr>
                        <td
                            colSpan={7}
                            className="py-6 text-center"
                        >
                            Loading spares...
                        </td>
                    </tr>
                ) : spares.length === 0 ? (
                    <tr>
                        <td
                            colSpan={7}
                            className="py-6 text-center">
                            No spares found.
                        </td>
                    </tr>
                ) : (
                    spares.map((spare, index) => {
                        const isLowStock = spare.quantity <= spare.minimumQty;

                        return (
                        <TableRow
                            key={spare._id}
                            index={(page - 1) * limit + index + 1}
                            row={spare}
                            columns={[
                                spare.spareName,
                                spare.spareCode,
                                format(spare.price),
                                isLowStock ? (
                                    <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                                        {spare.quantity}
                                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                                            Low Stock
                                        </span>
                                    </span>
                                ) : (
                                    spare.quantity
                                ),
                                spare.leadTime ? `${spare.leadTime} day(s)` : "-",
                                <span
                                    onClick={() => fetchInventoryLogs(spare)}
                                    className="inline-flex cursor-pointer items-center rounded-full bg-blue-100 px-2.5 py-1 text-xs font-medium text-blue-700 transition hover:bg-blue-200"
                                >
                                    Inventory Log
                                </span>
                            ]}
                        />
                        );
                    })
                )}
            </Table>

            {/* Inventory log Modal */}
            {showInventoryModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
                    onClick={() => setShowInventoryModal(false)}
                >
                    <div
                        className="w-full max-w-4xl rounded-lg bg-white shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* HEADER */}
                        <div className="flex items-center justify-between border-b px-6 py-4">
                            <div>
                                <h2 className="text-lg font-semibold text-gray-900">
                                    Inventory Log
                                </h2>

                                {selectedSpare && (
                                    <p className="mt-1 text-sm text-gray-500">
                                        {selectedSpare.spareName}
                                        {" · "}
                                        {selectedSpare.spareCode}
                                    </p>
                                )}
                            </div>

                            <button
                                onClick={() => setShowInventoryModal(false)}
                                className="rounded-md px-2 py-1 text-xl text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                            >
                                ×
                            </button>
                        </div>

                        {/* BODY */}
                        <div className="max-h-[500px] overflow-y-auto p-6">

                            {inventoryLoading ? (
                                <div className="py-10 text-center text-gray-500">
                                    Loading inventory logs...
                                </div>
                            ) : inventoryLogs.length === 0 ? (
                                <div className="py-10 text-center text-gray-500">
                                    No inventory transactions found.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b bg-gray-50 text-left">
                                                <th className="px-4 py-3 font-medium text-gray-600">
                                                    #
                                                </th>

                                                <th className="px-4 py-3 font-medium text-gray-600">
                                                    Type
                                                </th>

                                                <th className="px-4 py-3 font-medium text-gray-600">
                                                    Quantity
                                                </th>

                                                <th className="px-4 py-3 font-medium text-gray-600">
                                                    Previous
                                                </th>

                                                <th className="px-4 py-3 font-medium text-gray-600">
                                                    New Stock
                                                </th>

                                                <th className="px-4 py-3 font-medium text-gray-600">
                                                    Reference
                                                </th>

                                                <th className="px-4 py-3 font-medium text-gray-600">
                                                    Date
                                                </th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {inventoryLogs.map(
                                                (log, index) => (
                                                    <tr
                                                        key={log._id}
                                                        className="border-b last:border-0 hover:bg-gray-50"
                                                    >
                                                        <td className="px-4 py-3">
                                                            {index + 1}
                                                        </td>

                                                        <td className="px-4 py-3">
                                                            <span
                                                                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${log.transactionType ===
                                                                        "IN"
                                                                        ? "bg-green-100 text-green-700"
                                                                        : log.transactionType ===
                                                                            "OUT"
                                                                            ? "bg-red-100 text-red-700"
                                                                            : "bg-yellow-100 text-yellow-700"
                                                                    }`}
                                                            >
                                                                {
                                                                    log.transactionType
                                                                }
                                                            </span>
                                                        </td>

                                                        <td className="px-4 py-3 font-medium">
                                                            {log.quantity}
                                                        </td>

                                                        <td className="px-4 py-3">
                                                            {
                                                                log.previousQuantity
                                                            }
                                                        </td>

                                                        <td className="px-4 py-3 font-medium">
                                                            {
                                                                log.newQuantity
                                                            }
                                                        </td>

                                                        <td className="px-4 py-3">
                                                            <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-1 text-xs font-medium text-blue-700">
                                                                {
                                                                    log.referenceType
                                                                }
                                                            </span>
                                                        </td>

                                                        <td className="px-4 py-3 text-gray-500">
                                                            {new Date(
                                                                log.transactionDate
                                                            ).toLocaleString()}
                                                        </td>
                                                    </tr>
                                                )
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        {/* FOOTER */}
                        <div className="flex justify-end border-t px-6 py-4">
                            <button
                                onClick={() =>
                                    setShowInventoryModal(false)
                                }
                                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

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
        </div>
    );
};


export default StockList;