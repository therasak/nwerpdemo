import type { FC } from "react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import Constants from "@constants/api";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import { Edit } from "lucide-react";
// import { hasPermission } from "@utils/hasPermission";
import StatusBadge from "@components/admin/StatusBadge";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";

interface EINItem {
    productId: string;
    partDescription: string;
    partNumber: string;
    customerName: string;
    requiredQty: number;
    issueQty: number;
    price: number;
    totalValue: number;
    status?: 'pending' | 'completed' | 'scrapped';
}

interface EIN {
    _id: string;
    einNumber: string;
    einDate: string;
    items: EINItem[];
    createdAt: string;
}

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const ShowStoreEIN: FC = () => {

    const navigate = useNavigate();

    const { token } = useSelector((state: RootState) => state.auth);
    // const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    // const permissions = systemSettings?.permissions || [];
    const { format } = useCurrencyFormatter();

    const [isLoading, setIsLoading] = useState(false);
    const [eins, setEins] = useState<EIN[]>([]);

    const [pagination, setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1
    });

    const [searchParams, setSearchParams] = useSearchParams();

    const search = searchParams.get("search") || "";
    const limit = Number(searchParams.get("limit") || 10);
    const page = Number(searchParams.get("page") || 1);

    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, pagination.total);

    const tableHeader = [
        "#",
        "EIN Number",
        "Items",
        "Total Value",
        "Date",
        "Status",
        "Actions"
    ];

    const fetchEINs = async () => {
        try {

            setIsLoading(true);

            const response = await axios.get(
                Constants.GET_EXCESS_ISSUE_PENDINGS_URL,
                {
                    params: { search, limit, page },
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = response?.data;

            setEins(data?.data || []);

            setPagination({
                ...data.pagination,
                totalPages: data.pagination.pages
            });

        } catch (error) {
            console.error("Error fetching EIN:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchEINs();
    }, [search, limit, page]);

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchParams({
            search: e.target.value,
            limit: String(limit),
            page: "1"
        });
    };

    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSearchParams({
            search,
            limit: e.target.value,
            page: "1"
        });
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({
            search,
            limit: String(limit),
            page: String(newPage)
        });
    };

    const getTableActions = (item: EIN) => {
        return [
            {
                label: "Edit",
                slug: "edit",
                icon: <Edit size={14} />,
                onClick: () => {
                    navigate(`/admin/store/edit/${item._id}`);
                }
            }
        ];
    };

    return (
        <div className="space-y-4">
            {/* HEADER */}
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">
                    Store
                </h1>
            </div>

            {/* SEARCH + LIMIT */}
            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search EIN..."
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
                {eins?.map((item, index) => {
                    const totalValue = item.items?.reduce(
                        (sum, i) => sum + (i.totalValue || 0),
                        0
                    );
                    return (
                        <TableRow
                            key={item._id}
                            row={item}
                            index={(page - 1) * limit + index + 1}
                            columns={[
                                item.einNumber,
                                item.items?.length || 0,
                                format(totalValue),
                                new Date(item.einDate).toLocaleDateString('en-GB'),
                                <StatusBadge status='pending' />,

                            ]}
                            actions={getTableActions(item)}
                        />
                    );
                })}
                {!isLoading && eins.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
                            No Excess Issue Notes found
                        </td>
                    </tr>
                )}
                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={tableHeader.length}>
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

export default ShowStoreEIN;