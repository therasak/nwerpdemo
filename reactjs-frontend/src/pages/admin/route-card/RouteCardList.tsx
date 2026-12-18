import type {FC} from "react";
import {useEffect, useState} from "react";
import {useNavigate, useSearchParams} from "react-router-dom";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import Constants from "@constants/api";
import axios from "axios";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import PaginationWrapper from "@components/admin/PaginationWrapper";
// import ProfileCard from "@components/admin/ProfileImage";
import {Edit, LucideEye} from "lucide-react";
import StatusBadge from "@components/admin/StatusBadge";
// import type {PermissionAction} from "@models/permissions";
// import {hasPermission} from "@utils/hasPermission";


interface MRINItem {
    id: string;
    productId: string;
    name: string;
    description?: string;
    code?: string;
    customer?: string;
}

interface MRIN {
    id: string;
    mrinNumber: string;
    saleOrderNumber: string;
    items?: MRINItem[];
    finalGood?: {
        name?: string;
        id?: string;
        code?: string;
    }
    billTo?: {
        name?: string
        email?: string;
        code?: string;
        image?: string;
    }
    fromInsufficient: boolean;
    createdAt: string;
    isEligibleStock?: boolean;
    testingFlow?: string;
    productionFlow?: string;
}

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const MRINProductionList: FC = () => {
    const navigate = useNavigate();
    const [_isLoading, setIsLoading] = useState<boolean>(false);
    const [pagination, setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1
    });
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, pagination.total);
    const {token} = useSelector((state: RootState) => state.auth);
    const [saleOrders, setSaleOrders] = useState<MRIN[]>([])

    const getTableActions = (item: MRIN) => {

        const actions = [
            {
                label: 'View',
                slug: 'view',
                icon: <LucideEye size={14} />,
                onClick: () => {
                    navigate(`/admin/route-card/edit/${item.id}`, {
                        state: {isView: true}
                    });
                }
            },
            {
                label: 'Edit',
                slug: 'edit',
                icon: <Edit size={14} />,
                onClick: () => {
                    navigate(`/admin/route-card/edit/${item.id}`);
                }
            },
        ];

        return actions.filter((action) => {
            if (action.slug === 'edit' && item.productionFlow === 'completed') return false;
            return true;
        });
    }

    const fetchSaleOrders = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(
                Constants.CREATE_ROUTE_CARD,
                {
                    params: {search, limit, page},
                    headers: {Authorization: `Bearer ${token}`}
                }
            );
            const data = response?.data?.data;
            setSaleOrders(response?.data?.data?.mrins || [])
            setPagination(data?.pagination || {
                total: 0,
                page: 1,
                limit: 10,
                totalPages: 1
            });
        } catch (error) {
            console.error("Error fetching sale orders:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchSaleOrders();
    }, [search, limit, page]);

    const tableHeader = ["#", "MRIN Number", "Sale order Number", "FG Part Number ", "Date", "From Insufficient", "Status", "Actions"];

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchParams({
            search: e.target.value,
            limit: String(limit),
            page: '1'
        });
    };

    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSearchParams({
            search,
            limit: e.target.value,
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

    return (
        <div className="space-y-4">
            {/* HEADER */}
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">
                    Route Card Production flow
                </h1>
            </div>

            {/* SEARCH + LIMIT */}
            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search MRIN..."
                    value={search}
                    onChange={handleSearchChange}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />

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

            {/* TABLE */}
            <Table headers={tableHeader}>
                {saleOrders?.map((item, index) => (
                    <TableRow
                        key={item.id}
                        row={item}
                        index={(page - 1) * limit + index + 1}
                        columns={[
                            item.mrinNumber,
                            item.saleOrderNumber,
                            // <ProfileCard
                            //     // imageUrl={item.billTo?.image || undefined}
                            //     name={item.billTo?.code || ''}
                            //     // email={item.billTo?.email || ''}
                            // />,
                            item?.finalGood?.code,
                            new Date(item.createdAt).toLocaleDateString(),
                            item.fromInsufficient ? 'Yes' : 'No',
                            <StatusBadge status={item?.productionFlow || "Pending"} />

                        ]}
                        actions={getTableActions(item)}
                    />
                ))}

                {saleOrders.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
                            No MRIN found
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
                onChange={(_, newPage) => handlePageChange(newPage)}
                paginationVariant="outlined"
                paginationShape="rounded"
            />
        </div>
    );
};

export default MRINProductionList;