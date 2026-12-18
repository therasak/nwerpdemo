import type {FC} from "react";
import {useEffect, useState} from "react";
import {useNavigate, useSearchParams} from "react-router-dom";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import Constants from "@constants/api";
import axios from "axios";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import { Edit} from "lucide-react";
import {hasPermission} from "@utils/hasPermission";
import StatusBadge from "@components/admin/StatusBadge";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import type {PermissionAction} from "@models/permissions";

interface PGRNItem {
    _id: string;
    woDate: string;
    productId: string;
    productName: string;
    shopOrderNo: number;
    returnQty: number;
    uom: string;
    packingCondition: string;
    remark: string;
}

interface PGRN {
    _id: string;
    pgrnNumber: string;
    pgrnDate: string;
    product: PGRNItem[];
    status: string;
    createdAt: string;
}

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const PgrnPending: FC = () => {
    const navigate = useNavigate();
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];

    const [isLoading, setIsLoading] = useState(false);
    const [pgrns, setPgrns] = useState<PGRN[]>([]);
    const [pagination, setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1  
    });

    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";
    const limit = Number(searchParams.get("limit") || 10);
    const page = Number(searchParams.get("page") || 1);

    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, pagination.total);

    const tableHeader = ["#", "PGRN NO", "Date", "Items", "Status", "Actions"];

    const fetchPgrn = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.GET_PENDING_PGRN, {
                params: {search, page, limit, status},
                headers: {Authorization: `Bearer ${token}`}
            });

            const data = response.data;
            setPgrns(data.data);
            setPagination({
                total: data.pagination.total || 0,
                page: data.pagination.page || 1,
                limit: data.pagination.limit || 10,
                totalPages: data.pagination.pages || 1
            });
        } catch (error) {
            console.error("Error fetching PGRNs:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchPgrn();
    }, [search, limit, page, status]);

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchParams({search: e.target.value, limit: String(limit), page: "1"});
    };

    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSearchParams({search, limit: e.target.value, page: "1"});
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({search, limit: String(limit), page: String(newPage)});
    };

    const restrictedActions = ["edit", "delete","view"];

    const getTableActions = (item: PGRN) => {
        const tableActions = [
            // {
            //     label: "View",
            //     icon: <LucideEye size={14} />,
            //     onClick: () => {navigate(`/admin/pgrn-list/view/${item._id}`);},
            //     hide: false
            // },
            {
                label: "Edit",
                icon: <Edit size={14} />,
                onClick: () => {navigate(`/admin/pgrn-pending/accept/${item._id}`);},
                hide: ["completed", "cancelled"].includes(item.status)
            }
        ];

        return tableActions.filter((action) => {
            const actionLabel = action.label.toLowerCase();
            if (action.hide) return false;
            if (restrictedActions.includes(actionLabel)) {
                const permissionAction: PermissionAction =
                    actionLabel === "delete" ? "delete" : "edit";
                return hasPermission(permissions, "pgrn-list", permissionAction);
            }
            return true;
        });
    };

    return (
        <div className="space-y-4">
            {/* HEADER */}
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">PGRN Pending List</h1>
                
            </div>

            {/* SEARCH + FILTERS */}
            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search PGRN..."
                    value={search}
                    onChange={handleSearchChange}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
                <div className="flex flex-row gap-2">
                    <select
                        value={limit}
                        onChange={handleLimitChange}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        {[10, 25, 50].map((n) => (
                            <option key={n} value={n}>
                                {n} / page
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* TABLE */}
            <Table headers={tableHeader}>
                {pgrns?.map((item, index) => (
                    <TableRow
                        key={item._id}
                        row={item}
                        index={(page - 1) * limit + index + 1}
                        columns={[
                            item.pgrnNumber,
                            new Date(item.pgrnDate).toLocaleDateString("en-IN"),
                            item.product?.length || 0,
                            <StatusBadge status={item.status} />
                        ]}
                        actions={getTableActions(item)}
                    />
                ))}
                {!isLoading && pgrns.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
                            No PGRNs found
                        </td>
                    </tr>
                )}
                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950 font-semibold" colSpan={tableHeader.length}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            {/* PAGINATION */}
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
        </div>
    );
};

export default PgrnPending;